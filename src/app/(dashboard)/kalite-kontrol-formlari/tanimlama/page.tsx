"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDoc, collection, deleteDoc, doc, getDocs, limit, query, setDoc, where, writeBatch } from "firebase/firestore";
import { ArrowDown, ArrowUp, ClipboardCheck, Copy, Eye, FileInput, Loader2, Plus, Save, Search, Settings2, Trash2 } from "lucide-react";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/firebase/config";
import { type QCParameter, type QCTemplate, QC_SHIFTS, baseControlHours, compareQCTemplates, normalizeTemplate, shiftHours } from "@/lib/quality-control";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Beklenmeyen bir hata oluştu.";
const newParameter = (): QCParameter => ({ id: `param_${Date.now()}_${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}`, name: "", machineNo: "", hatNo: "", tolerance: "", equipment: "", isMaster: false });
const validHour = (value: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

export default function QualityControlTemplateDefinition() {
  const { currentUser, hasPermission, dataLoaded, fetchUsers } = useStore();
  const { toast } = useToast();
  const router = useRouter();
  const [templates, setTemplates] = React.useState<QCTemplate[]>([]);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [name, setName] = React.useState("");
  const [process, setProcess] = React.useState("");
  const [hours, setHours] = React.useState(["09:30", "11:30", "14:00", "15:30"]);
  const [parameters, setParameters] = React.useState<QCParameter[]>([]);
  const [isActive, setIsActive] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<QCTemplate | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  React.useEffect(() => {
    if (dataLoaded.users && !hasPermission("qc_define_template")) {
      toast({ title: "Yetkisiz Erişim", description: "Kalite form şablonlarını yönetme yetkiniz bulunmuyor.", variant: "destructive" });
      router.replace("/dashboard");
    }
  }, [dataLoaded.users, hasPermission, router, toast]);

  const loadTemplates = React.useCallback(async (preferredId?: string) => {
    setLoading(true);
    try {
      const snapshot = await getDocs(query(collection(db, "qualityControlTemplates")));
      const list = snapshot.docs.map(item => normalizeTemplate({ id: item.id, ...item.data() } as QCTemplate)).sort(compareQCTemplates);
      setTemplates(list);
      if (preferredId) {
        const saved = list.find(item => item.id === preferredId);
        if (saved) {
          setSelectedId(saved.id);
          setName(saved.name);
          setProcess(saved.process || "");
          setHours(baseControlHours(saved));
          setParameters((saved.parameters || []).map(parameter => ({ ...parameter })));
          setIsActive(saved.isActive !== false);
        }
      }
    } catch (error) {
      toast({ title: "Şablonlar yüklenemedi", description: errorMessage(error), variant: "destructive" });
    } finally { setLoading(false); }
  }, [toast]);

  React.useEffect(() => { loadTemplates(); }, [loadTemplates]);

  const selected = templates.find(item => item.id === selectedId) || null;
  const filteredTemplates = React.useMemo(() => {
    const term = search.trim().toLocaleLowerCase("tr-TR");
    return templates.filter(template => !term || [template.name, template.process].some(value => value?.toLocaleLowerCase("tr-TR").includes(term)));
  }, [templates, search]);

  const resetEditor = React.useCallback(() => {
    setSelectedId(null); setName(""); setProcess(""); setHours(["09:30", "11:30", "14:00", "15:30"]); setParameters([]); setIsActive(true);
  }, []);

  const selectTemplate = (template: QCTemplate) => {
    setSelectedId(template.id); setName(template.name); setProcess(template.process || ""); setHours(baseControlHours(template)); setParameters((template.parameters || []).map(parameter => ({ ...parameter }))); setIsActive(template.isActive !== false);
  };

  const updateParameter = (id: string, key: keyof QCParameter, value: string | boolean) => setParameters(previous => previous.map(parameter => parameter.id === id ? { ...parameter, [key]: value } : parameter));
  const moveParameter = (index: number, direction: -1 | 1) => setParameters(previous => { const target = index + direction; if (target < 0 || target >= previous.length) return previous; const copy = [...previous]; [copy[index], copy[target]] = [copy[target], copy[index]]; return copy; });

  const saveTemplate = async () => {
    const cleanName = name.trim();
    const cleanHours = [...new Set(hours.map(hour => hour.trim()).filter(Boolean))];
    if (!cleanName) return toast({ title: "Şablon adı zorunludur", variant: "destructive" });
    if (!cleanHours.length || cleanHours.some(hour => !validHour(hour))) return toast({ title: "Kontrol saatleri geçersiz", description: "Saatleri 09:30 biçiminde girin.", variant: "destructive" });
    if (!parameters.length) return toast({ title: "En az bir kontrol noktası ekleyin", variant: "destructive" });
    const invalidParameter = parameters.find(parameter => !parameter.name.trim() || (!parameter.isMaster && !parameter.tolerance.trim()));
    if (invalidParameter) return toast({ title: "Eksik kontrol noktası bilgisi", description: "Her kontrol noktasının adı ve ölçüm tipleri için toleransı bulunmalıdır.", variant: "destructive" });

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const cleanParameters = parameters.map(parameter => ({ ...parameter, name: parameter.name.trim(), machineNo: parameter.machineNo.trim(), hatNo: parameter.hatNo?.trim() || "", tolerance: parameter.isMaster ? "Mastar Kontrolü" : parameter.tolerance.trim(), equipment: parameter.isMaster ? "Mastar" : parameter.equipment.trim() }));
      const templateData = { name: cleanName, process: process.trim(), controlHours: cleanHours, parameters: cleanParameters, isActive, sortOrder: selected?.sortOrder ?? templates.length + 1, createdAt: selected?.createdAt || now, createdBy: selected?.createdBy || currentUser?.email || "", updatedAt: now, updatedBy: currentUser?.email || "" };
      let id = selectedId;
      if (id) await setDoc(doc(db, "qualityControlTemplates", id), templateData);
      else {
        const created = await addDoc(collection(db, "qualityControlTemplates"), templateData);
        id = created.id;
      }
      toast({ title: selected ? "Şablon güncellendi" : "Şablon oluşturuldu", description: cleanName });
      await loadTemplates(id || undefined);
    } catch (error) {
      toast({ title: "Şablon kaydedilemedi", description: errorMessage(error), variant: "destructive" });
    } finally { setSaving(false); }
  };

  const duplicateTemplate = async (template: QCTemplate) => {
    try {
      const now = new Date().toISOString();
      const { id: _sourceId, ...sourceData } = template;
      const duplicateName = `${template.name} - Kopya`;
      const duplicateParameters = template.parameters.map(parameter => ({ ...parameter, id: newParameter().id }));
      const created = await addDoc(collection(db, "qualityControlTemplates"), { ...sourceData, name: duplicateName, controlHours: baseControlHours(template), parameters: duplicateParameters, sortOrder: templates.length + 1, isActive: false, createdAt: now, createdBy: currentUser?.email || "", updatedAt: now, updatedBy: currentUser?.email || "" });
      toast({ title: "Şablon kopyalandı", description: "Kopya pasif olarak oluşturuldu." });
      await loadTemplates(created.id);
      setName(duplicateName); setProcess(template.process || ""); setHours(baseControlHours(template)); setParameters(duplicateParameters); setIsActive(false);
    } catch (error) { toast({ title: "Şablon kopyalanamadı", description: errorMessage(error), variant: "destructive" }); }
  };

  const moveTemplate = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= templates.length) return;
    const ordered = [...templates];
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    const normalized = ordered.map((template, position) => ({ ...template, sortOrder: position + 1 }));
    setTemplates(normalized);
    try {
      const batch = writeBatch(db);
      normalized.forEach(template => batch.set(doc(db, "qualityControlTemplates", template.id), { sortOrder: template.sortOrder }, { merge: true }));
      await batch.commit();
    } catch (error) {
      toast({ title: "Sıralama kaydedilemedi", description: errorMessage(error), variant: "destructive" });
      await loadTemplates();
    }
  };

  const deleteTemplate = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const records = await getDocs(query(collection(db, "qualityControlRecords"), where("templateId", "==", deleteTarget.id), limit(1)));
      if (!records.empty) {
        toast({ title: "Şablon silinemez", description: "Bu şablonla oluşturulmuş kalite kayıtları var. Şablonu pasif duruma getirebilirsiniz.", variant: "destructive" });
        setDeleteTarget(null);
        return;
      }
      await deleteDoc(doc(db, "qualityControlTemplates", deleteTarget.id));
      if (selectedId === deleteTarget.id) resetEditor();
      setDeleteTarget(null);
      toast({ title: "Şablon silindi" });
      await loadTemplates();
    } catch (error) { toast({ title: "Şablon silinemedi", description: errorMessage(error), variant: "destructive" }); }
    finally { setDeleting(false); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between"><div><div className="flex items-center gap-2 text-sm font-semibold text-primary"><Settings2 className="h-4 w-4" />Kalite Kontrol Formları</div><h1 className="mt-1 text-2xl font-bold tracking-tight">Şablon Tanımlama</h1><p className="mt-1 text-sm text-muted-foreground">Kontrol saatlerini ve ölçüm noktalarını yönetin.</p></div><div className="flex gap-2"><Button asChild variant="outline"><Link href="/kalite-kontrol-formlari/giris"><FileInput className="mr-2 h-4 w-4" />Veri Girişine Git</Link></Button><Button onClick={resetEditor}><Plus className="mr-2 h-4 w-4" />Yeni Şablon</Button></div></div>

      <div className="grid min-h-[700px] gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Card className="overflow-hidden shadow-sm"><CardHeader className="border-b bg-muted/20 p-4"><CardTitle className="text-sm">Kayıtlı Şablonlar · {templates.length}</CardTitle><div className="relative mt-3"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" value={search} onChange={event => setSearch(event.target.value)} placeholder="Şablon ara" /></div></CardHeader><ScrollArea className="h-[630px]"><div className="space-y-2 p-3">{loading ? <div className="flex h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div> : filteredTemplates.length === 0 ? <div className="py-12 text-center text-sm text-muted-foreground">Şablon bulunamadı</div> : filteredTemplates.map(template => { const actualIndex = templates.findIndex(item => item.id === template.id); return <div key={template.id} role="button" tabIndex={0} onClick={() => selectTemplate(template)} onKeyDown={event => { if (event.target !== event.currentTarget) return; if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectTemplate(template); } }} className={cn("w-full cursor-pointer rounded-xl border p-3 text-left transition hover:border-primary/40", selectedId === template.id && "border-primary bg-primary/5 shadow-sm")}><div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="truncate font-semibold">{template.name}</div><div className="mt-1 truncate text-xs text-muted-foreground">{template.process || "Proses belirtilmedi"}</div></div><Badge className={cn("shrink-0 border-0", template.isActive === false ? "bg-slate-100 text-slate-600" : "bg-emerald-100 text-emerald-800")}>{template.isActive === false ? "Pasif" : "Aktif"}</Badge></div><div className="mt-3 flex items-center justify-between border-t pt-2"><span className="text-[11px] text-muted-foreground">{template.parameters?.length || 0} nokta · {baseControlHours(template).length} saat</span><div className="flex" onClick={event => event.stopPropagation()}><Button size="icon" variant="ghost" className="h-7 w-7" disabled={actualIndex === 0} onClick={() => moveTemplate(actualIndex, -1)}><ArrowUp className="h-3.5 w-3.5" /></Button><Button size="icon" variant="ghost" className="h-7 w-7" disabled={actualIndex === templates.length - 1} onClick={() => moveTemplate(actualIndex, 1)}><ArrowDown className="h-3.5 w-3.5" /></Button><Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => duplicateTemplate(template)} title="Kopyala"><Copy className="h-3.5 w-3.5" /></Button></div></div></div>; })}</div></ScrollArea></Card>

        <div className="min-w-0 space-y-4"><Card className="shadow-sm"><CardHeader className="border-b bg-muted/20 p-4"><div className="flex items-center justify-between"><div><CardTitle className="text-base">{selected ? "Şablonu Düzenle" : "Yeni Şablon"}</CardTitle>{selected && <p className="mt-1 text-xs text-muted-foreground">Son güncelleme: {selected.updatedAt ? new Date(selected.updatedAt).toLocaleString("tr-TR") : "—"}</p>}</div><div className="flex gap-2">{selected && <Button size="sm" variant="outline" onClick={() => setPreviewOpen(true)}><Eye className="mr-2 h-4 w-4" />Önizle</Button>}{selected && <Button size="sm" variant="destructive" onClick={() => setDeleteTarget(selected)}><Trash2 className="h-4 w-4" /></Button>}</div></div></CardHeader><CardContent className="grid gap-4 p-4 md:grid-cols-2"><Field label="Şablon Adı *"><Input value={name} onChange={event => setName(event.target.value)} placeholder="Örn. 9 mm Kovan Optik Kontrol" /></Field><Field label="Proses / Ürün Grubu"><Input value={process} onChange={event => setProcess(event.target.value)} placeholder="Örn. Kovan Optik" /></Field><div className="flex items-center justify-between rounded-xl border p-3 md:col-span-2"><div><div className="text-sm font-semibold">Veri girişinde kullanılsın</div><p className="mt-1 text-xs text-muted-foreground">Pasif şablonlar yeni veri girişinde görünmez; eski kayıtlar korunur.</p></div><Switch checked={isActive} onCheckedChange={setIsActive} /></div></CardContent></Card>

          <Card className="shadow-sm"><CardHeader className="border-b bg-muted/20 p-4"><div className="flex items-center justify-between"><div><CardTitle className="text-base">Kontrol Saatleri</CardTitle><p className="mt-1 text-xs text-muted-foreground">1. vardiya saatlerini girin; diğer vardiyalar 8 saat kaydırılarak hesaplanır.</p></div><Button size="sm" variant="outline" onClick={() => setHours(previous => [...previous, ""])}><Plus className="mr-2 h-4 w-4" />Saat Ekle</Button></div></CardHeader><CardContent className="space-y-4 p-4"><div className="flex flex-wrap gap-2">{hours.map((hour, index) => <div key={index} className="flex items-center gap-1 rounded-lg border bg-muted/20 p-1"><Input className={cn("h-8 w-24 font-mono", hour && !validHour(hour) && "border-red-400")} value={hour} onChange={event => setHours(previous => previous.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} placeholder="09:30" /><Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" disabled={hours.length === 1} onClick={() => setHours(previous => previous.filter((_, itemIndex) => itemIndex !== index))}><Trash2 className="h-3.5 w-3.5" /></Button></div>)}</div><div className="grid gap-2 sm:grid-cols-3">{QC_SHIFTS.map(shift => <div key={shift.value} className="rounded-lg bg-muted/40 p-3"><div className="text-xs font-semibold">{shift.label} · {shift.range}</div><div className="mt-1 font-mono text-xs text-muted-foreground">{shiftHours({ controlHours: hours.filter(validHour) }, shift.value).join(" · ") || "—"}</div></div>)}</div></CardContent></Card>

          <Card className="shadow-sm"><CardHeader className="border-b bg-muted/20 p-4"><div className="flex items-center justify-between"><div><CardTitle className="text-base">Kontrol Noktaları · {parameters.length}</CardTitle><p className="mt-1 text-xs text-muted-foreground">Veri girişinde aşağıdaki sırayla gösterilir.</p></div><Button size="sm" onClick={() => setParameters(previous => [...previous, newParameter()])}><Plus className="mr-2 h-4 w-4" />Kontrol Noktası</Button></div></CardHeader><CardContent className="space-y-3 p-4">{parameters.length === 0 ? <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed text-center"><ClipboardCheck className="h-8 w-8 text-muted-foreground" /><div className="mt-2 text-sm font-semibold">Kontrol noktası eklenmedi</div></div> : parameters.map((parameter, index) => <div key={parameter.id} className="rounded-xl border bg-card p-3"><div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{index + 1}</span><span className="text-sm font-semibold">{parameter.name || "Yeni kontrol noktası"}</span></div><div className="flex"><Button size="icon" variant="ghost" className="h-8 w-8" disabled={index === 0} onClick={() => moveParameter(index, -1)}><ArrowUp className="h-4 w-4" /></Button><Button size="icon" variant="ghost" className="h-8 w-8" disabled={index === parameters.length - 1} onClick={() => moveParameter(index, 1)}><ArrowDown className="h-4 w-4" /></Button><Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => setParameters(previous => previous.filter(item => item.id !== parameter.id))}><Trash2 className="h-4 w-4" /></Button></div></div><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[2fr_.7fr_.7fr_1.2fr_1.2fr_auto]"><Field label="Kontrol Noktası *"><Input value={parameter.name} onChange={event => updateParameter(parameter.id, "name", event.target.value)} placeholder="Örn. Çap" /></Field><Field label="Makine"><Input value={parameter.machineNo} onChange={event => updateParameter(parameter.id, "machineNo", event.target.value)} /></Field><Field label="Hat"><Input value={parameter.hatNo || ""} onChange={event => updateParameter(parameter.id, "hatNo", event.target.value)} /></Field><Field label="Tolerans *"><Input disabled={parameter.isMaster} className="font-mono" value={parameter.isMaster ? "Mastar Kontrolü" : parameter.tolerance} onChange={event => updateParameter(parameter.id, "tolerance", event.target.value)} placeholder="7,96 - 8,10" /></Field><Field label="Ölçüm Cihazı"><Input disabled={parameter.isMaster} value={parameter.isMaster ? "Mastar" : parameter.equipment} onChange={event => updateParameter(parameter.id, "equipment", event.target.value)} /></Field><div className="flex items-end"><label className="flex h-10 items-center gap-2 rounded-lg border px-3 text-xs font-semibold"><Switch checked={!!parameter.isMaster} onCheckedChange={checked => updateParameter(parameter.id, "isMaster", checked)} />Mastar</label></div></div></div>)}</CardContent></Card>

          <div className="sticky bottom-3 z-20 flex items-center justify-between rounded-2xl border bg-background/95 p-3 shadow-xl backdrop-blur"><div className="text-sm text-muted-foreground">{selected ? "Mevcut şablonu güncelliyorsunuz" : "Yeni şablon oluşturuyorsunuz"}</div><Button size="lg" onClick={saveTemplate} disabled={saving}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Şablonu Kaydet</Button></div>
        </div>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}><DialogContent className="max-w-4xl"><DialogHeader><DialogTitle>Şablon Önizleme</DialogTitle><DialogDescription>{name || "Adsız şablon"} veri girişinde bu sırayla gösterilir.</DialogDescription></DialogHeader><div className="max-h-[65vh] overflow-auto rounded-xl border"><table className="w-full text-sm"><thead className="sticky top-0 bg-muted"><tr><th className="p-3 text-left">Kontrol Noktası</th><th className="p-3">Makine</th><th className="p-3">Hat</th><th className="p-3">Tolerans</th><th className="p-3 text-left">Cihaz</th></tr></thead><tbody>{parameters.map(parameter => <tr key={parameter.id} className="border-t"><td className="p-3 font-semibold">{parameter.name || "—"}</td><td className="p-3 text-center">{parameter.machineNo || "—"}</td><td className="p-3 text-center">{parameter.hatNo || "—"}</td><td className="p-3 text-center font-mono">{parameter.isMaster ? "Uygun / Red" : parameter.tolerance || "—"}</td><td className="p-3">{parameter.isMaster ? "Mastar" : parameter.equipment || "—"}</td></tr>)}</tbody></table></div><DialogFooter><Button onClick={() => setPreviewOpen(false)}>Kapat</Button></DialogFooter></DialogContent></Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={open => !open && setDeleteTarget(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Şablon silinsin mi?</AlertDialogTitle><AlertDialogDescription>“{deleteTarget?.name}” yalnızca bu şablona bağlı kalite kaydı yoksa silinebilir.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Vazgeç</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={deleting} onClick={event => { event.preventDefault(); deleteTemplate(); }}>{deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Şablonu Sil</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-1.5"><Label className="text-xs font-semibold">{label}</Label>{children}</div>; }
