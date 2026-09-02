"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { collection, doc, getDocs, query, setDoc, where } from "firebase/firestore";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, Clock3, FileText, Loader2, Save, UserCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/firebase/config";
import { type QCMeasurements, type QCRecord, type QCTemplate, QC_SHIFTS, compareQCTemplates, isMasterParameter, isValueWithinTolerance, localDateValue, mergeMeasurements, normalizeMeasurementValue, normalizeTemplate, qcRecordId, recordStats, shiftHours } from "@/lib/quality-control";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Beklenmeyen bir hata oluştu.";

export default function QualityControlDataEntry() {
  const { currentUser, hasPermission, dataLoaded } = useStore();
  const { toast } = useToast();
  const router = useRouter();
  const [templates, setTemplates] = React.useState<QCTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = React.useState("");
  const [selectedDate, setSelectedDate] = React.useState(localDateValue());
  const [selectedShift, setSelectedShift] = React.useState("Vardiya 1");
  const [activeHour, setActiveHour] = React.useState("");
  const [measurements, setMeasurements] = React.useState<QCMeasurements>({});
  const [inspectors, setInspectors] = React.useState<Record<string, string>>({});
  const [paramNotes, setParamNotes] = React.useState<Record<string, string>>({});
  const [existingDocId, setExistingDocId] = React.useState("");
  const [recordStatus, setRecordStatus] = React.useState<QCRecord["status"]>("Taslak");
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState<"Taslak" | "Tamamlandı" | null>(null);
  const [dirty, setDirty] = React.useState(false);
  const [lastSavedAt, setLastSavedAt] = React.useState("");
  const [recordCreatedAt, setRecordCreatedAt] = React.useState("");
  const [recordCreatedBy, setRecordCreatedBy] = React.useState("");
  const [selectedGroupKey, setSelectedGroupKey] = React.useState("");

  const canEnter = hasPermission("add_qc_record");
  const activeTemplate = React.useMemo(() => templates.find(item => item.id === selectedTemplateId) || null, [templates, selectedTemplateId]);
  const hours = React.useMemo(() => shiftHours(activeTemplate, selectedShift), [activeTemplate, selectedShift]);
  const controlGroups = React.useMemo(() => {
    const groups = new Map<string, { key: string; label: string; parameters: QCTemplate["parameters"] }>();
    for (const parameter of activeTemplate?.parameters || []) {
      const machineNo = parameter.machineNo?.trim() || "";
      const lineNo = parameter.hatNo?.trim() || "";
      const key = `${machineNo.toLocaleLowerCase("tr-TR")}::${lineNo.toLocaleLowerCase("tr-TR")}`;
      const existing = groups.get(key);
      if (existing) existing.parameters.push(parameter);
      else groups.set(key, { key, label: controlGroupLabel(machineNo, lineNo), parameters: [parameter] });
    }
    return Array.from(groups.values());
  }, [activeTemplate]);
  const activeGroupIndex = Math.max(0, controlGroups.findIndex(group => group.key === selectedGroupKey));
  const activeGroup = controlGroups[activeGroupIndex] || null;
  const visibleParameters = activeGroup?.parameters || activeTemplate?.parameters || [];
  const stats = React.useMemo(() => activeTemplate ? recordStats(activeTemplate, hours, measurements) : { expected: 0, filled: 0, missing: 0, nonconforming: 0, nonconformingParameterIds: [], completionRate: 0 }, [activeTemplate, hours, measurements]);
  const activeGroupStats = React.useMemo(() => activeTemplate && activeGroup ? recordStats({ ...activeTemplate, parameters: activeGroup.parameters }, [activeHour], measurements) : null, [activeGroup, activeHour, activeTemplate, measurements]);
  const activeHourIndex = Math.max(0, hours.indexOf(activeHour));

  React.useEffect(() => {
    if (!controlGroups.length) {
      setSelectedGroupKey("");
      return;
    }
    if (!controlGroups.some(group => group.key === selectedGroupKey)) setSelectedGroupKey(controlGroups[0].key);
  }, [controlGroups, selectedGroupKey]);

  React.useEffect(() => {
    if (dataLoaded.users && !hasPermission("view_qc_records") && !hasPermission("add_qc_record")) {
      toast({ title: "Yetkisiz Erişim", description: "Kalite kontrol veri girişi yetkiniz bulunmuyor.", variant: "destructive" });
      router.replace("/dashboard");
    }
  }, [dataLoaded.users, hasPermission, router, toast]);

  React.useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const snapshot = await getDocs(query(collection(db, "qualityControlTemplates")));
        const list = snapshot.docs.map(item => normalizeTemplate({ id: item.id, ...item.data() } as QCTemplate)).filter(item => item.isActive !== false).sort(compareQCTemplates);
        if (cancelled) return;
        setTemplates(list);
        const params = new URLSearchParams(window.location.search);
        const requested = params.get("templateId");
        setSelectedTemplateId(list.some(item => item.id === requested) ? requested! : list[0]?.id || "");
        setSelectedDate(params.get("date") || localDateValue());
        const requestedShift = params.get("shift");
        if (QC_SHIFTS.some(item => item.value === requestedShift)) setSelectedShift(requestedShift!);
      } catch (error) {
        toast({ title: "Şablonlar yüklenemedi", description: errorMessage(error), variant: "destructive" });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [toast]);

  React.useEffect(() => {
    if (!activeTemplate) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const snapshot = await getDocs(query(collection(db, "qualityControlRecords"), where("templateId", "==", activeTemplate.id), where("date", "==", selectedDate), where("shift", "==", selectedShift)));
        if (cancelled) return;
        const records = snapshot.docs.map(item => ({ id: item.id, ...item.data() } as QCRecord)).sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""));
        const saved = records[0];
        setMeasurements(mergeMeasurements(activeTemplate, hours, saved?.measurements));
        setInspectors(Object.fromEntries(hours.map(hour => [hour, saved?.inspectors?.[hour] || ""])));
        setParamNotes(Object.fromEntries(activeTemplate.parameters.map(parameter => [parameter.id, saved?.paramNotes?.[parameter.id] || ""])));
        setExistingDocId(saved?.id || "");
        setRecordStatus(saved?.status || (saved ? "Tamamlandı" : "Taslak"));
        setLastSavedAt(saved?.updatedAt || saved?.createdAt || "");
        setRecordCreatedAt(saved?.createdAt || "");
        setRecordCreatedBy(saved?.createdBy || "");
        setActiveHour(hours[0] || "");
        setDirty(false);
      } catch (error) {
        toast({ title: "Kayıt yüklenemedi", description: errorMessage(error), variant: "destructive" });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [activeTemplate, selectedDate, selectedShift, hours, toast]);

  const confirmContextChange = (change: () => void) => {
    if (dirty && !window.confirm("Kaydedilmemiş değişiklikler var. Yine de başka forma geçilsin mi?")) return;
    setDirty(false);
    change();
  };

  const updateMeasurement = (parameterId: string, field: "min" | "max", value: string) => {
    setMeasurements(previous => ({ ...previous, [activeHour]: { ...previous[activeHour], [parameterId]: { ...previous[activeHour]?.[parameterId], [field]: normalizeMeasurementValue(value) } } }));
    setDirty(true);
  };

  const setMasterValue = (parameterId: string, value: "OK" | "REJ" | "") => {
    setMeasurements(previous => ({ ...previous, [activeHour]: { ...previous[activeHour], [parameterId]: { min: value, max: value } } }));
    setDirty(true);
  };

  const setInspector = (hour: string, name: string) => { setInspectors(previous => ({ ...previous, [hour]: name })); setDirty(true); };

  const saveRecord = async (status: "Taslak" | "Tamamlandı") => {
    if (!activeTemplate || !canEnter || saving) return;
    if (status === "Tamamlandı") {
      const invalidMeasurement = hours.find(hour => activeTemplate.parameters.some(parameter => {
        if (isMasterParameter(parameter)) return false;
        const value = measurements[hour]?.[parameter.id] || { min: "", max: "" };
        if (!value.min.trim() || !value.max.trim()) return false;
        const minimum = Number(value.min.replace(',', '.'));
        const maximum = Number(value.max.replace(',', '.'));
        return !Number.isFinite(minimum) || !Number.isFinite(maximum) || minimum > maximum;
      }));
      if (invalidMeasurement) {
        toast({ title: "Geçersiz ölçüm değeri", description: `${invalidMeasurement} kontrolünde sayısal olmayan veya minimumdan küçük bir maksimum değer var.`, variant: "destructive" });
        setActiveHour(invalidMeasurement);
        return;
      }
      if (stats.missing > 0) {
        toast({ title: "Eksik ölçümler var", description: `${stats.missing} ölçüm alanı tamamlanmadan form kapatılamaz.`, variant: "destructive" });
        return;
      }
      const missingInspector = hours.find(hour => !inspectors[hour]?.trim());
      if (missingInspector) {
        toast({ title: "Kontrol eden personel eksik", description: `${missingInspector} kontrol saati için personel adı seçilmelidir.`, variant: "destructive" });
        setActiveHour(missingInspector);
        return;
      }
      const missingNote = stats.nonconformingParameterIds.find(parameterId => !paramNotes[parameterId]?.trim());
      if (missingNote) {
        const parameter = activeTemplate.parameters.find(item => item.id === missingNote);
        toast({ title: "Uygunsuzluk açıklaması gerekli", description: `${parameter?.name || "Parametre"} için açıklama yazılmalıdır.`, variant: "destructive" });
        return;
      }
    }

    setSaving(status);
    try {
      const now = new Date().toISOString();
      const { id: _templateId, ...templateSnapshot } = activeTemplate;
      const id = existingDocId || qcRecordId(activeTemplate.id, selectedDate, selectedShift);
      const data = {
        templateId: activeTemplate.id, templateName: activeTemplate.name, sheetName: activeTemplate.process || activeTemplate.name, templateSnapshot,
        date: selectedDate, shift: selectedShift, measurements, inspectors, paramNotes, status,
        result: stats.missing ? "Eksik" : stats.nonconforming ? "Uygunsuzluk Var" : "Uygun",
        createdAt: recordCreatedAt || now, createdBy: recordCreatedBy || currentUser?.email || "", updatedAt: now, updatedBy: currentUser?.email || "", updatedByName: currentUser?.name || "",
        completedAt: status === "Tamamlandı" ? now : null, completedBy: status === "Tamamlandı" ? currentUser?.name || currentUser?.email || "" : null,
      } satisfies Omit<QCRecord, "id">;
      await setDoc(doc(db, "qualityControlRecords", id), data, { merge: true });
      setExistingDocId(id); setRecordStatus(status); setLastSavedAt(now); setRecordCreatedAt(previous => previous || now); setRecordCreatedBy(previous => previous || currentUser?.email || ""); setDirty(false);
      toast({ title: status === "Tamamlandı" ? "Kontrol tamamlandı" : "Taslak kaydedildi", description: stats.nonconforming ? `${stats.nonconforming} tolerans dışı ölçüm kaydedildi.` : "Kalite formu güvenle kaydedildi." });
    } catch (error) {
      toast({ title: "Kayıt tamamlanamadı", description: errorMessage(error), variant: "destructive" });
    } finally { setSaving(null); }
  };

  if (loading && !activeTemplate) return <div className="flex min-h-[55vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-5 pb-24">
      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between"><div><div className="flex items-center gap-2 text-sm font-semibold text-primary"><ClipboardCheck className="h-4 w-4" />Kalite Kontrol Formları</div><h1 className="mt-1 text-2xl font-bold tracking-tight">Kalite Veri Girişi</h1><p className="mt-1 text-sm text-muted-foreground">Ölçüm saatini seçin, sonuçları girin ve kontrolü kaydedin.</p></div><Button asChild variant="outline"><Link href="/kalite-kontrol-formlari/kayitlar"><FileText className="mr-2 h-4 w-4" />Form Kayıtları</Link></Button></div>

      {templates.length === 0 ? <Card className="border-dashed"><CardContent className="flex min-h-64 flex-col items-center justify-center text-center"><ClipboardCheck className="h-10 w-10 text-muted-foreground" /><h2 className="mt-3 font-semibold">Aktif kalite şablonu bulunmuyor</h2><p className="mt-1 text-sm text-muted-foreground">Veri girişi için önce bir kalite form şablonu oluşturulmalıdır.</p>{hasPermission("qc_define_template") && <Button asChild className="mt-4"><Link href="/kalite-kontrol-formlari/tanimlama">Şablon Tanımlama</Link></Button>}</CardContent></Card> : <>
        <Card className="shadow-sm"><CardContent className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-[minmax(220px,1.4fr)_180px_210px_auto] xl:items-end"><Field label="Form Şablonu"><Select value={selectedTemplateId} onValueChange={value => confirmContextChange(() => setSelectedTemplateId(value))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{templates.map(template => <SelectItem key={template.id} value={template.id}>{template.name}</SelectItem>)}</SelectContent></Select></Field><Field label="Tarih"><Input type="date" value={selectedDate} onChange={event => confirmContextChange(() => setSelectedDate(event.target.value))} /></Field><Field label="Vardiya"><Select value={selectedShift} onValueChange={value => confirmContextChange(() => setSelectedShift(value))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{QC_SHIFTS.map(shift => <SelectItem key={shift.value} value={shift.value}>{shift.label} · {shift.range}</SelectItem>)}</SelectContent></Select></Field><div className="flex items-center gap-2 pb-1"><Badge className={cn("border-0", recordStatus === "Tamamlandı" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800")}>{existingDocId ? recordStatus : "Yeni Form"}</Badge>{dirty && <Badge variant="outline">Kaydedilmedi</Badge>}</div></CardContent></Card>

        {activeTemplate && <><div className="grid gap-3 sm:grid-cols-3"><Summary label="Tamamlanan" value={`${stats.filled}/${stats.expected}`} detail={`%${stats.completionRate}`} tone="blue" /><Summary label="Eksik Ölçüm" value={String(stats.missing)} detail={stats.missing ? "Tamamlanmalı" : "Eksik yok"} tone={stats.missing ? "amber" : "green"} /><Summary label="Tolerans Dışı" value={String(stats.nonconforming)} detail={stats.nonconforming ? "Açıklama gerekli" : "Uygun"} tone={stats.nonconforming ? "red" : "green"} /></div>

          <Card className="overflow-hidden shadow-sm"><CardHeader className="border-b bg-muted/20 p-4"><div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"><div><CardTitle className="text-base">{activeTemplate.name}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{activeTemplate.parameters.length} kontrol noktası · {controlGroups.length} makine/hat grubu · {hours.length} kontrol saati</p></div><div className="flex flex-wrap gap-2">{hours.map(hour => { const hourStats = recordStats(activeTemplate, [hour], measurements); return <button key={hour} type="button" onClick={() => setActiveHour(hour)} className={cn("min-w-[92px] rounded-xl border px-3 py-2 text-left transition", activeHour === hour ? "border-primary bg-primary text-primary-foreground shadow-sm" : "bg-background hover:border-primary/50")}><div className="flex items-center justify-between"><span className="font-mono text-sm font-bold">{hour}</span>{inspectors[hour] && <UserCheck className="h-3.5 w-3.5" />}</div><div className={cn("mt-1 text-[10px]", activeHour === hour ? "text-primary-foreground/75" : "text-muted-foreground")}>{hourStats.filled}/{hourStats.expected} ölçüm</div></button>; })}</div></div></CardHeader>
            <CardContent className="p-4"><div className="mb-4 flex flex-col gap-3 rounded-xl border bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex items-center gap-2 font-semibold"><Clock3 className="h-4 w-4 text-primary" />{activeHour} Kontrolü</div><div className="mt-1 text-xs text-muted-foreground">Kontrol eden: {inspectors[activeHour] || "Henüz seçilmedi"}</div></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => setInspector(activeHour, currentUser?.name || currentUser?.email || "")}><UserCheck className="mr-2 h-4 w-4" />Kontrol Eden Benim</Button><Button size="sm" variant="ghost" onClick={() => { const name = currentUser?.name || currentUser?.email || ""; setInspectors(Object.fromEntries(hours.map(hour => [hour, name]))); setDirty(true); }}>Tüm Saatlere Uygula</Button></div></div>

              {activeGroup && <div className="mb-4 grid gap-3 rounded-xl border bg-background p-3 sm:grid-cols-[auto_minmax(210px,360px)_1fr_auto] sm:items-end">
                <Button type="button" variant="outline" size="icon" className="hidden sm:inline-flex" aria-label="Önceki makine veya hat" disabled={activeGroupIndex === 0} onClick={() => setSelectedGroupKey(controlGroups[activeGroupIndex - 1].key)}><ChevronLeft className="h-4 w-4" /></Button>
                <Field label="Makine / Hat"><Select value={activeGroup.key} onValueChange={setSelectedGroupKey}><SelectTrigger className="h-10"><SelectValue /></SelectTrigger><SelectContent>{controlGroups.map(group => { const groupStats = recordStats({ ...activeTemplate, parameters: group.parameters }, [activeHour], measurements); return <SelectItem key={group.key} value={group.key}>{group.label} · {groupStats.filled}/{groupStats.expected}</SelectItem>; })}</SelectContent></Select></Field>
                <div className="flex items-center justify-between gap-3 sm:pb-1"><div><div className="text-sm font-semibold">{activeGroup.label}</div><div className="text-xs text-muted-foreground">{activeGroup.parameters.length} kontrol · {activeGroupStats?.filled || 0}/{activeGroupStats?.expected || 0} tamamlandı</div></div><Badge className={cn("border-0", activeGroupStats?.missing ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800")}>{activeGroupStats?.missing ? `${activeGroupStats.missing} eksik` : "Tamam"}</Badge></div>
                <div className="grid grid-cols-2 gap-2 sm:block"><Button type="button" variant="outline" size="sm" className="sm:hidden" disabled={activeGroupIndex === 0} onClick={() => setSelectedGroupKey(controlGroups[activeGroupIndex - 1].key)}><ChevronLeft className="mr-1.5 h-4 w-4" />Önceki</Button><Button type="button" variant="outline" size="sm" className="w-full sm:h-10 sm:w-10 sm:px-0" aria-label="Sonraki makine veya hat" disabled={activeGroupIndex >= controlGroups.length - 1} onClick={() => setSelectedGroupKey(controlGroups[activeGroupIndex + 1].key)}><span className="sm:hidden">Sonraki</span><ChevronRight className="ml-1.5 h-4 w-4 sm:ml-0" /></Button></div>
              </div>}

              <div className="overflow-hidden rounded-xl border">
                <div className="hidden grid-cols-[38px_minmax(210px,1.5fr)_minmax(145px,1fr)_230px_minmax(190px,1.2fr)] items-center gap-3 border-b bg-muted/50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground xl:grid">
                  <span>No</span><span>Kontrol Noktası</span><span>Tolerans / Cihaz</span><span>Ölçüm</span><span>Açıklama</span>
                </div>
                <div className="divide-y">
                  {visibleParameters.map((parameter, index) => {
                    const value = measurements[activeHour]?.[parameter.id] || { min: "", max: "" };
                    const master = isMasterParameter(parameter);
                    const minOk = isValueWithinTolerance(value.min, parameter.tolerance, master);
                    const maxOk = master || isValueWithinTolerance(value.max, parameter.tolerance, false);
                    const hasIssue = !minOk || !maxOk;
                    return (
                      <div key={parameter.id} className={cn("grid grid-cols-[32px_minmax(0,1fr)] gap-x-3 gap-y-2 px-3 py-3 transition-colors hover:bg-muted/20 xl:grid-cols-[38px_minmax(210px,1.5fr)_minmax(145px,1fr)_230px_minmax(190px,1.2fr)] xl:items-center", hasIssue && "bg-red-50/70 hover:bg-red-50 dark:bg-red-950/10")}>
                        <span className={cn("flex h-7 w-7 items-center justify-center rounded-full bg-muted text-[11px] font-bold", hasIssue && "bg-red-100 text-red-700")}>{index + 1}</span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2"><span className="truncate text-sm font-semibold">{parameter.name}</span>{hasIssue && <Badge className="shrink-0 border-0 bg-red-100 px-1.5 py-0 text-[10px] text-red-800">Uygunsuz</Badge>}</div>
                        </div>
                        <div className="col-start-2 min-w-0 text-xs xl:col-start-auto"><div className="truncate font-mono font-semibold text-primary">{parameter.tolerance || "—"}</div><div className="truncate text-[11px] text-muted-foreground">{parameter.equipment || "—"}</div></div>
                        <div className="col-start-2 grid grid-cols-2 gap-2 xl:col-start-auto">
                          {master ? <><Button type="button" size="sm" className={cn("h-9", value.min === "OK" && "bg-emerald-600 hover:bg-emerald-700")} variant={value.min === "OK" ? "default" : "outline"} onClick={() => setMasterValue(parameter.id, "OK")}><CheckCircle2 className="mr-1.5 h-4 w-4" />Uygun</Button><Button type="button" size="sm" className="h-9" variant={value.min === "REJ" ? "destructive" : "outline"} onClick={() => setMasterValue(parameter.id, value.min === "REJ" ? "" : "REJ")}><AlertTriangle className="mr-1.5 h-4 w-4" />{value.min === "REJ" ? "Seçimi Kaldır" : "Red"}</Button></> : <><MeasurementField label="Minimum" value={value.min} valid={minOk} onChange={next => updateMeasurement(parameter.id, "min", next)} /><MeasurementField label="Maksimum" value={value.max} valid={maxOk} onChange={next => updateMeasurement(parameter.id, "max", next)} /></>}
                        </div>
                        <div className="col-start-2 xl:col-start-auto"><Label className={cn("text-[11px] xl:sr-only", hasIssue && "font-semibold text-red-700")}>Açıklama {hasIssue && "*"}</Label><Textarea className="mt-1 h-9 min-h-9 resize-y py-2 text-xs focus:min-h-20 xl:mt-0" value={paramNotes[parameter.id] || ""} onChange={event => { setParamNotes(previous => ({ ...previous, [parameter.id]: event.target.value })); setDirty(true); }} placeholder={hasIssue ? "Uygunsuzluk açıklaması *" : "Açıklama"} /></div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t pt-4"><Button variant="outline" disabled={activeHourIndex === 0} onClick={() => setActiveHour(hours[activeHourIndex - 1])}><ChevronLeft className="mr-2 h-4 w-4" />Önceki Saat</Button><span className="text-xs text-muted-foreground">{activeHourIndex + 1} / {hours.length}</span><Button variant="outline" disabled={activeHourIndex >= hours.length - 1} onClick={() => setActiveHour(hours[activeHourIndex + 1])}>Sonraki Saat<ChevronRight className="ml-2 h-4 w-4" /></Button></div>
            </CardContent></Card></>}
      </>}

      {activeTemplate && canEnter && <div className="fixed inset-x-3 bottom-3 z-30 mx-auto flex max-w-3xl flex-col gap-3 rounded-2xl border bg-background/95 p-3 shadow-2xl backdrop-blur sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><div className="text-sm font-semibold">{dirty ? "Kaydedilmemiş değişiklikler var" : lastSavedAt ? `Son kayıt: ${new Date(lastSavedAt).toLocaleString("tr-TR")}` : "Yeni kalite formu"}</div><Progress value={stats.completionRate} className="mt-2 h-1.5 w-full sm:w-56" /></div><div className="grid grid-cols-2 gap-2"><Button variant="outline" disabled={!!saving || loading} onClick={() => saveRecord("Taslak")}>{saving === "Taslak" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Taslağı Kaydet</Button><Button disabled={!!saving || loading} onClick={() => saveRecord("Tamamlandı")}>{saving === "Tamamlandı" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}Kontrolü Tamamla</Button></div></div>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-1.5"><Label className="text-xs font-semibold">{label}</Label>{children}</div>; }
function controlGroupLabel(machineNo: string, lineNo: string) {
  if (!machineNo && !lineNo) return "Genel Kontroller";
  const machine = machineNo ? (/^(makine|machine)\b/i.test(machineNo) ? machineNo : `Makine ${machineNo}`) : "Genel";
  const line = lineNo ? (/^hat\b/i.test(lineNo) ? lineNo : `Hat ${lineNo}`) : "";
  return [machine, line].filter(Boolean).join(" · ");
}
function MeasurementField({ label, value, valid, onChange }: { label: string; value: string; valid: boolean; onChange: (value: string) => void }) { return <div><Label className="text-[11px] text-muted-foreground xl:sr-only">{label}</Label><div className="relative mt-1 xl:mt-0"><Input inputMode="decimal" aria-label={label} value={value} onChange={event => onChange(event.target.value)} className={cn("h-9 pr-8 text-center font-mono text-sm font-semibold", value && valid && "border-emerald-400 bg-emerald-50 text-emerald-800", value && !valid && "border-red-400 bg-red-50 text-red-800")} placeholder={label === "Minimum" ? "Min" : "Maks"} />{value && (valid ? <CheckCircle2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-emerald-600" /> : <AlertTriangle className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-red-600" />)}</div></div>; }
function Summary({ label, value, detail, tone }: { label: string; value: string; detail: string; tone: "blue" | "green" | "amber" | "red" }) { const colors = { blue: "bg-blue-50 text-blue-700", green: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-700", red: "bg-red-50 text-red-700" }; return <Card className="shadow-sm"><CardContent className="flex items-center justify-between p-4"><div><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 text-2xl font-bold">{value}</div></div><Badge className={cn("border-0", colors[tone])}>{detail}</Badge></CardContent></Card>; }
