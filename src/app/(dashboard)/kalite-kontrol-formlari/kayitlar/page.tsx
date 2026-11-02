"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { collection, deleteDoc, doc, getDocs, query, where, type QuerySnapshot, type DocumentData } from "firebase/firestore";
import { AlertTriangle, CheckCircle2, ClipboardList, CloudUpload, Download, Eye, EyeOff, FileText, Loader2, Pencil, Printer, RefreshCw, Search, Trash2 } from "lucide-react";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { auth, db } from "@/lib/firebase/config";
import { QC_BACKUP_PDF_LIMIT, qcBackupSnapshot, qcReportEntries } from "@/lib/quality-control-backup";
import { type QCRecord, type QCTemplate, QC_SHIFTS, compareQCTemplates, formatQCDate, isMasterParameter, isValueWithinTolerance, qcProductionContext, normalizeQCRecord, shiftQCDate, normalizeTemplate, recordStats, shiftHours, templateForRecord } from "@/lib/quality-control";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { QCMeasurementInspector, QCPointInspectors } from "@/components/qc-measurement-inspector";
import { QCMeasurementTime } from "@/components/qc-measurement-time";
import { QCRecordPhotos } from "@/components/qc-record-photos";
import { printQCRecord } from "@/lib/quality-control-print";
import { createReadCoalescer } from "@/lib/scoped-reader";

const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Beklenmeyen bir hata oluştu.";

export default function QualityControlRecords() {
  const { hasPermission, dataLoaded, fetchUsers, currentUser, updateUserReportConfig } = useStore();
  const { toast } = useToast();
  const router = useRouter();
  const [templates, setTemplates] = React.useState<QCTemplate[]>([]);
  const [records, setRecords] = React.useState<QCRecord[]>([]);
  const [selectedId, setSelectedId] = React.useState("");
  const [selectedDate, setSelectedDate] = React.useState(() => qcProductionContext().date);
  const [exportingPdf, setExportingPdf] = React.useState(false);
  const [bulkAction, setBulkAction] = React.useState<"pdf" | "backup" | null>(null);
  const bulkLock = React.useRef(false);
  const [backupUrl, setBackupUrl] = React.useState("");
  const loadSequence = React.useRef(0);
  const concurrentReads = React.useRef(createReadCoalescer<QuerySnapshot<DocumentData>>());
  const [templateFilter, setTemplateFilter] = React.useState("all");
  const [shiftFilter, setShiftFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [search, setSearch] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [deleting, setDeleting] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [savingTimePreference, setSavingTimePreference] = React.useState(false);
  const timePreferenceLock = React.useRef(false);
  const canViewMeasurementTimes = hasPermission('view_qc_measurement_times');
  const showMeasurementTimes = canViewMeasurementTimes && currentUser?.reportConfigs?.['qc-records']?.showMeasurementTimes !== false;
  const toggleMeasurementTimes = async () => {
    if (!canViewMeasurementTimes || !currentUser?.id || timePreferenceLock.current) return;
    timePreferenceLock.current = true; setSavingTimePreference(true);
    try {
      await updateUserReportConfig({ 'qc-records': { ...currentUser.reportConfigs?.['qc-records'], visibleColumns: currentUser.reportConfigs?.['qc-records']?.visibleColumns || [], showMeasurementTimes: !showMeasurementTimes } });
    } catch (error) {
      toast({ title: 'Görünüm tercihi kaydedilemedi', description: errorMessage(error), variant: 'destructive' });
    } finally { timePreferenceLock.current = false; setSavingTimePreference(false); }
  };

  React.useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  React.useEffect(() => {
    if (dataLoaded.users && !hasPermission("view_qc_records")) {
      toast({ title: "Yetkisiz Erişim", description: "Kalite form kayıtlarını görüntüleme yetkiniz bulunmuyor.", variant: "destructive" });
      router.replace("/dashboard");
    }
  }, [dataLoaded.users, hasPermission, router, toast]);

  const loadData = React.useCallback(async () => {
    if (!selectedDate) return;
    const sequence = ++loadSequence.current;
    setLoading(true);
    try {
      const [templateSnapshot, recordSnapshot] = await Promise.all([
        concurrentReads.current('templates', () => getDocs(query(collection(db, "qualityControlTemplates")))),
        concurrentReads.current(`records:${selectedDate}`, () => getDocs(query(collection(db, "qualityControlRecords"), where("date", "in", [selectedDate, shiftQCDate(selectedDate, 1)])))),
      ]);
      if (sequence !== loadSequence.current) return;
      const loadedTemplates = templateSnapshot.docs.map(item => normalizeTemplate({ id: item.id, ...item.data() } as QCTemplate)).sort(compareQCTemplates);
      const loadedRecords = recordSnapshot.docs.map(item => normalizeQCRecord({ id: item.id, ...item.data() } as QCRecord)).filter(item => item.date === selectedDate).sort((a, b) => `${b.date}${b.updatedAt || b.createdAt || ""}`.localeCompare(`${a.date}${a.updatedAt || a.createdAt || ""}`));
      setTemplates(loadedTemplates);
      setRecords(loadedRecords);
      setSelectedId(previous => loadedRecords.some(item => item.id === previous) ? previous : loadedRecords[0]?.id || "");
    } catch (error) {
      toast({ title: "Kayıtlar yüklenemedi", description: errorMessage(error), variant: "destructive" });
    } finally { if (sequence === loadSequence.current) setLoading(false); }
  }, [selectedDate, toast]);

  React.useEffect(() => { loadData(); }, [loadData]);
  React.useEffect(() => { setBackupUrl(""); }, [selectedDate]);

  const filteredRecords = React.useMemo(() => records.filter(record => {
    if (templateFilter !== "all" && record.templateId !== templateFilter) return false;
    if (shiftFilter !== "all" && record.shift !== shiftFilter) return false;
    if (statusFilter !== "all" && (record.status || "Tamamlandı") !== statusFilter && record.result !== statusFilter) return false;
    const term = search.trim().toLocaleLowerCase("tr-TR");
    return !term || [record.templateName, record.updatedByName, record.updatedBy, record.createdBy].some(value => value?.toLocaleLowerCase("tr-TR").includes(term));
  }), [records, templateFilter, shiftFilter, statusFilter, search]);

  React.useEffect(() => {
    if (filteredRecords.length && !filteredRecords.some(item => item.id === selectedId)) setSelectedId(filteredRecords[0].id);
  }, [filteredRecords, selectedId]);

  const selected = filteredRecords.find(item => item.id === selectedId) || null;
  const currentTemplate = selected ? templates.find(item => item.id === selected.templateId) : null;
  const detailTemplate = selected ? templateForRecord(selected, currentTemplate) : null;
  const detailHours = selected && detailTemplate ? shiftHours(detailTemplate, selected.shift) : [];
  const detailStats = selected && detailTemplate ? recordStats(detailTemplate, detailHours, selected.measurements || {}) : null;
  const totals = React.useMemo(() => ({
    all: filteredRecords.length,
    completed: filteredRecords.filter(item => (item.status || "Tamamlandı") === "Tamamlandı").length,
    drafts: filteredRecords.filter(item => item.status === "Taslak").length,
    issues: filteredRecords.filter(item => item.result === "Uygunsuzluk Var").length,
  }), [filteredRecords]);

  const deleteRecord = async () => {
    if (!selected || !hasPermission("delete_qc_record")) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, "qualityControlRecords", selected.id));
      setDeleteOpen(false);
      toast({ title: "Kalite formu silindi" });
      await loadData();
    } catch (error) {
      toast({ title: "Kayıt silinemedi", description: errorMessage(error), variant: "destructive" });
    } finally { setDeleting(false); }
  };

  const exportExcel = async () => {
    if (!selected || !detailTemplate) return;
    const XLSX = await import("xlsx");
    const rows: Array<Array<string | number>> = [
      ["MEDEF DEFENCE - KALİTE KONTROL FORMU"],
      ["Şablon", selected.templateName, "Tarih", formatQCDate(selected.date), "Vardiya", selected.shift],
      ["Durum", selected.status || "Tamamlandı", "Sonuç", selected.result || (detailStats?.nonconforming ? "Uygunsuzluk Var" : "Uygun")],
      [],
      ["Kontrol Noktası", "Makine", "Hat", "Tolerans", "Ölçüm Cihazı", ...detailHours.flatMap(hour => [`${hour} Min`, `${hour} Max`]), "Açıklama"],
      ...detailTemplate.parameters.map(parameter => [
        parameter.name, parameter.machineNo, parameter.hatNo || "", parameter.tolerance, parameter.equipment,
        ...detailHours.flatMap(hour => {
          const value = selected.measurements?.[hour]?.[parameter.id] || { min: "", max: "" };
          return isMasterParameter(parameter) ? [value.min, value.min] : [value.min, value.max];
        }),
        selected.paramNotes?.[parameter.id] || "",
      ]),
      [],
      ["Kontrol Eden Personel", "", "", "", "", ...detailHours.flatMap(hour => [selected.inspectors?.[hour] || "", ""]), ""],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    worksheet["!cols"] = [{ wch: 28 }, { wch: 10 }, { wch: 8 }, { wch: 18 }, { wch: 18 }, ...detailHours.flatMap(() => [{ wch: 11 }, { wch: 11 }]), { wch: 32 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Kalite Formu");
    XLSX.writeFile(workbook, `${selected.templateName}-${selected.date}-${selected.shift}.xlsx`.replace(/[/\\?%*:|"<>]/g, "-"));
  };

  const exportPdf = async () => {
    if (!selected || !detailTemplate || exportingPdf || bulkLock.current) return;
    setExportingPdf(true);
    try { const { downloadQCReport } = await import("@/lib/quality-control-pdf"); const { warnings } = await downloadQCReport(selected, detailTemplate, detailHours); if (warnings.length) toast({ title: "PDF indirildi; bazı görseller okunamadı", description: warnings.join(", "), variant: "destructive" }); }
    catch (error) { toast({ title: "PDF oluşturulamadı", description: errorMessage(error), variant: "destructive" }); }
    finally { setExportingPdf(false); }
  };

  const exportAll = async (mode: "pdf" | "backup") => {
    if (bulkLock.current || loading || exportingPdf || !hasPermission("view_qc_records")) return;
    bulkLock.current = true; setBulkAction(mode); setBackupUrl("");
    const date = selectedDate;
    try {
      const [recordSnapshot, templateSnapshot] = await Promise.all([
        getDocs(query(collection(db, "qualityControlRecords"), where("date", "in", [date, shiftQCDate(date, 1)]))),
        getDocs(collection(db, "qualityControlTemplates")),
      ]);
      const allRecords = recordSnapshot.docs.map(item => normalizeQCRecord({ ...item.data(), id: item.id } as QCRecord)).filter(item => item.date === date);
      const allTemplates = templateSnapshot.docs.map(item => normalizeTemplate({ ...item.data(), id: item.id } as QCTemplate));
      const entries = qcReportEntries(allRecords, allTemplates);
      if (!entries.length) throw new Error("Seçilen tarihte kalite formu bulunamadı.");
      const { createQCReportsPdf } = await import("@/lib/quality-control-pdf");
      const { pdf, warnings } = await createQCReportsPdf(entries);
      if (mode === "pdf") {
        pdf.save(`Tum-Hatlar-Kalite-${date}.pdf`);
        toast({ title: `${entries.length} form tek PDF olarak indirildi`, ...(warnings.length ? { description: `Okunamayan görseller: ${warnings.join(", ")}`, variant: "destructive" as const } : {}) });
        return;
      }
      if (warnings.length) throw new Error(`Eksik görseller nedeniyle yedekleme yapılmadı: ${warnings.join(", ")}`);
      const user = auth.currentUser;
      if (!user) throw new Error("Yedekleme için tekrar giriş yapın.");
      const blob = pdf.output("blob");
      if (blob.size > QC_BACKUP_PDF_LIMIT) throw new Error("Toplu PDF 50 MB sınırını aşıyor.");
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(qcBackupSnapshot(allRecords, allTemplates)));
      const signature = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      const form = new FormData(); form.set("date", date); form.set("signature", signature); form.set("pdf", blob, `Tum-Hatlar-${date}.pdf`);
      const response = await fetch("/api/quality-control/backup", { method: "POST", headers: { Authorization: `Bearer ${await user.getIdToken()}` }, body: form, signal: AbortSignal.timeout(300000) });
      if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("Yedekleme servisine ulaşılamadı. PDF dosyası sunucu sınırını aşmış olabilir.");
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Yedekleme tamamlanamadı.");
      setBackupUrl(result.folderUrl);
      toast({ title: "Drive yedeklemesi tamamlandı", description: `${result.count} formun toplu PDF ve veri yedeği kaydedildi.` });
    } catch (error) { toast({ title: mode === "backup" ? "Yedekleme tamamlanamadı" : "Toplu PDF oluşturulamadı", description: errorMessage(error), variant: "destructive" }); }
    finally { bulkLock.current = false; setBulkAction(null); }
  };

  return (
    <div className="space-y-5 qc-record-page">
      <style jsx global>{`@media print{body *{visibility:hidden}.qc-print-area,.qc-print-area *{visibility:visible}.qc-print-area{position:absolute;inset:0;width:100%;padding:0!important;border:0!important;box-shadow:none!important}.qc-no-print{display:none!important}@page{size:A4 landscape;margin:8mm}}`}</style>
      <div className="qc-no-print flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between"><div><div className="flex items-center gap-2 text-sm font-semibold text-primary"><ClipboardList className="h-4 w-4" />Kalite Kontrol Formları</div><h1 className="mt-1 text-2xl font-bold tracking-tight">Kalite Form Kayıtları</h1><p className="mt-1 text-sm text-muted-foreground">Geçmiş kontrolleri bulun, inceleyin ve dışa aktarın.</p></div><Button asChild><Link href="/kalite-kontrol-formlari/giris"><Pencil className="mr-2 h-4 w-4" />Yeni Veri Girişi</Link></Button></div>

      <div className="qc-no-print grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Summary label="Kayıt" value={totals.all} tone="blue" /><Summary label="Tamamlandı" value={totals.completed} tone="green" /><Summary label="Taslak" value={totals.drafts} tone="amber" /><Summary label="Uygunsuzluk" value={totals.issues} tone="red" /></div>

      <Card className="qc-no-print shadow-sm"><CardContent className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-[160px_1fr_190px_180px_1fr_auto]"><Field label="Üretim Tarihi"><Input type="date" value={selectedDate} onChange={event => { if (event.target.value) setSelectedDate(event.target.value); }} /></Field><Field label="Şablon"><Select value={templateFilter} onValueChange={setTemplateFilter}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Tüm şablonlar</SelectItem>{templates.map(template => <SelectItem key={template.id} value={template.id}>{template.name}</SelectItem>)}</SelectContent></Select></Field><Field label="Vardiya"><Select value={shiftFilter} onValueChange={setShiftFilter}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Tüm vardiyalar</SelectItem>{QC_SHIFTS.map(shift => <SelectItem key={shift.value} value={shift.value}>{shift.label}</SelectItem>)}</SelectContent></Select></Field><Field label="Durum / Sonuç"><Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Tümü</SelectItem><SelectItem value="Tamamlandı">Tamamlandı</SelectItem><SelectItem value="Taslak">Taslak</SelectItem><SelectItem value="Uygunsuzluk Var">Uygunsuzluk Var</SelectItem><SelectItem value="Uygun">Uygun</SelectItem></SelectContent></Select></Field><Field label="Ara"><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" value={search} onChange={event => setSearch(event.target.value)} placeholder="Şablon veya personel" /></div></Field><div className="flex items-end"><Button variant="outline" size="icon" onClick={loadData} title="Yenile"><RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} /></Button></div></CardContent></Card>

      {hasPermission("view_qc_records") && <div className="qc-no-print flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
        <span className="mr-auto text-sm font-semibold">{formatQCDate(selectedDate)} · Tüm hatlar ve vardiyalar</span>
        {canViewMeasurementTimes && <Button variant="outline" size="icon" disabled={savingTimePreference} aria-pressed={showMeasurementTimes} aria-label={showMeasurementTimes ? 'Giriş saatlerini gizle' : 'Giriş saatlerini göster'} title={showMeasurementTimes ? 'Giriş saatlerini gizle' : 'Giriş saatlerini göster'} onClick={toggleMeasurementTimes}>{savingTimePreference ? <Loader2 className="h-4 w-4 animate-spin" /> : showMeasurementTimes ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>}
        <Button variant="outline" disabled={loading || exportingPdf || !!bulkAction || !records.length} onClick={() => exportAll("pdf")}>{bulkAction === "pdf" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}Tüm Hatlar · PDF</Button>
        <Button disabled={loading || exportingPdf || !!bulkAction || !records.length} onClick={() => exportAll("backup")}>{bulkAction === "backup" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CloudUpload className="mr-2 h-4 w-4" />}Drive’a Yedekle</Button>
        {backupUrl && <a className="text-sm font-medium text-primary underline" href={backupUrl} target="_blank" rel="noreferrer">Yedeği aç</a>}
      </div>}

      <div className="grid min-h-[620px] gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Card className="qc-no-print overflow-hidden shadow-sm"><CardHeader className="border-b bg-muted/20 p-4"><CardTitle className="text-sm">Bulunan Kayıtlar · {filteredRecords.length}</CardTitle>
          <div role="group" aria-label="Kayıt vardiyası" className="grid grid-cols-2 gap-2 pt-2">
            {[{ value: "all", label: "Tümü" }, ...QC_SHIFTS].map(item => (
              <Button key={item.value} type="button" variant={shiftFilter === item.value ? "default" : "outline"} aria-pressed={shiftFilter === item.value} className="min-h-11 text-sm" onClick={() => setShiftFilter(item.value)}>
                {item.value === "all" ? item.label : item.value}
              </Button>
            ))}
          </div>
        </CardHeader><ScrollArea className="h-[620px]"><div className="space-y-2 p-3">{loading ? <div className="flex h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div> : filteredRecords.length === 0 ? <Empty /> : filteredRecords.map(record => <button key={record.id} type="button" onClick={() => setSelectedId(record.id)} className={cn("w-full rounded-xl border p-3 text-left transition hover:border-primary/40", selectedId === record.id && "border-primary bg-primary/5 shadow-sm")}><div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="truncate font-semibold">{record.templateName}</div><div className="mt-1 text-xs text-muted-foreground">{formatQCDate(record.date)} · {record.shift}</div></div><StatusBadge record={record} /></div><div className="mt-3 flex items-center justify-between border-t pt-2 text-[11px] text-muted-foreground"><span className="truncate">{record.updatedByName || record.updatedBy || record.createdBy || "—"}</span><span>{record.updatedAt ? new Date(record.updatedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : "—"}</span></div></button>)}</div></ScrollArea></Card>

        {!selected || !detailTemplate ? <Card className="flex items-center justify-center border-dashed"><Empty /></Card> : <Card className="qc-print-area min-w-0 overflow-hidden shadow-sm"><CardHeader className="qc-no-print border-b p-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle className="text-base">{selected.templateName}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{formatQCDate(selected.date)} · {selected.shift}</p></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={exportExcel}><Download className="mr-2 h-4 w-4" />Excel</Button><Button size="sm" variant="outline" disabled={exportingPdf} onClick={exportPdf}>{exportingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}PDF İndir</Button><Button size="sm" variant="outline" onClick={() => { const source = document.querySelector<HTMLElement>("[data-qc-record]"); if (source) { try { printQCRecord(source); } catch (error) { toast({ title: "Yazdırma açılamadı", description: errorMessage(error), variant: "destructive" }); } } }}><Printer className="mr-2 h-4 w-4" />Yazdır</Button>{hasPermission("add_qc_record") && <Button size="sm" asChild><Link href={`/kalite-kontrol-formlari/giris?templateId=${encodeURIComponent(selected.templateId)}&date=${selected.date}&shift=${encodeURIComponent(selected.shift)}`}><Pencil className="mr-2 h-4 w-4" />Düzenle</Link></Button>}{hasPermission("delete_qc_record") && <Button size="sm" variant="destructive" onClick={() => setDeleteOpen(true)}><Trash2 className="h-4 w-4" /></Button>}</div></div></CardHeader><CardContent className="p-4"><PrintableRecord record={selected} template={detailTemplate} hours={detailHours} /></CardContent></Card>}
      </div>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Kalite formu silinsin mi?</AlertDialogTitle><AlertDialogDescription>{selected?.templateName} · {selected ? formatQCDate(selected.date) : ""} · {selected?.shift} kaydı kalıcı olarak silinecektir.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Vazgeç</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={deleting} onClick={event => { event.preventDefault(); deleteRecord(); }}>{deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kaydı Sil</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </div>
  );
}

function PrintableRecord({ record, template, hours }: { record: QCRecord; template: QCTemplate; hours: string[] }) {
  const { hasPermission, currentUser } = useStore();
  const showMeasurementTimes = hasPermission('view_qc_measurement_times') && currentUser?.reportConfigs?.['qc-records']?.showMeasurementTimes !== false;
  const stats = recordStats(template, hours, record.measurements || {});
  return <div data-qc-record className="bg-white text-slate-950"><div className="mb-4 grid grid-cols-[150px_1fr_220px] items-stretch border-2 border-slate-900"><div className="flex items-center justify-center border-r-2 p-3"><img src="/MEDEF_LOGO.png" alt="MEDEF" className="max-h-12" /></div><div className="flex flex-col items-center justify-center border-r-2 p-3 text-center"><h2 className="text-lg font-black">KALİTE KONTROL FORMU</h2><div className="mt-1 text-sm font-semibold">{template.name}</div></div><div className="grid grid-cols-[75px_1fr] content-center gap-x-2 p-3 text-[10px]"><strong>Tarih</strong><span>{formatQCDate(record.date)}</span><strong>Vardiya</strong><span>{record.shift}</span><strong>Durum</strong><span>{record.status || "Tamamlandı"}</span><strong>Sonuç</strong><span>{record.result || (stats.nonconforming ? "Uygunsuzluk Var" : "Uygun")}</span></div></div><div className="overflow-x-auto"><table className="w-full min-w-[920px] border-collapse border-2 border-slate-900 text-[10px]"><thead><tr className="bg-slate-900 text-white"><th className="border-r p-2 text-left">Kontrol Noktası</th><th className="border-r p-2">Makine</th><th className="border-r p-2">Hat</th><th className="border-r p-2">Tolerans</th><th className="border-r p-2">Cihaz</th>{hours.map(hour => <th key={hour} colSpan={2} className="border-r p-2">{hour}</th>)}<th className="p-2">Açıklama</th></tr><tr className="border-b bg-slate-100">{["", "", "", "", ""].map((_, index) => <th key={index} />)}{hours.map(hour => <React.Fragment key={hour}><th className="border-r p-1">Min</th><th className="border-r p-1">Max</th></React.Fragment>)}<th /></tr></thead><tbody>{template.parameters.map(parameter => <tr key={parameter.id} className="border-b"><td className="border-r p-2 font-semibold">{parameter.name}<QCPointInspectors measurements={record.measurements || {}} hours={hours} parameterId={parameter.id} inspectors={record.inspectors} /></td><td className="border-r p-2 text-center">{parameter.machineNo || "—"}</td><td className="border-r p-2 text-center">{parameter.hatNo || "—"}</td><td className="border-r p-2 text-center font-mono">{parameter.tolerance || "—"}</td><td className="border-r p-2">{parameter.equipment || "—"}</td>{hours.map(hour => {
    const value = record.measurements?.[hour]?.[parameter.id] || { min: "", max: "" };
    if (isMasterParameter(parameter)) return <td key={hour} colSpan={2} className={cn("border-r p-2 text-center font-bold", value.min === "RED" ? "bg-red-100 text-red-800" : value.min ? "bg-emerald-50 text-emerald-800" : "")}>{value.min === "OK" ? "UYGUN" : value.min || "—"}<QCMeasurementTime recordedAt={value.minRecordedAt} visible={showMeasurementTimes && !!value.min} /><QCMeasurementInspector measurement={value} fallbackInspector={record.inspectors?.[hour]} /></td>;
    return <React.Fragment key={hour}><ResultCell value={value.min} tolerance={parameter.tolerance} inspector={value.inspector} fallbackInspector={record.inspectors?.[hour]} recordedAt={showMeasurementTimes ? value.minRecordedAt : undefined} /><ResultCell value={value.max} tolerance={parameter.tolerance} inspector={value.inspector} fallbackInspector={record.inspectors?.[hour]} recordedAt={showMeasurementTimes ? value.maxRecordedAt : undefined} /></React.Fragment>;
  })}<td className="p-2">{record.paramNotes?.[parameter.id] || "—"}</td></tr>)}</tbody></table></div><QCRecordPhotos record={record} /></div>;
}

function ResultCell({ value, tolerance, inspector, fallbackInspector, recordedAt }: { value: string; tolerance: string; inspector?: string; fallbackInspector?: string; recordedAt?: string }) { const valid = isValueWithinTolerance(value, tolerance); return <td className={cn("border-r p-2 text-center font-semibold", value && valid && "bg-emerald-50 text-emerald-800", value && !valid && "bg-red-100 text-red-800")}>{value || "—"}<QCMeasurementTime recordedAt={recordedAt} visible={!!value} /><QCMeasurementInspector measurement={{ min: value, max: "", inspector }} fallbackInspector={fallbackInspector} /></td>; }
function StatusBadge({ record }: { record: QCRecord }) { if (record.result === "Uygunsuzluk Var") return <Badge className="border-0 bg-red-100 text-red-800">Uygunsuz</Badge>; if (record.status === "Taslak") return <Badge className="border-0 bg-amber-100 text-amber-800">Taslak</Badge>; return <Badge className="border-0 bg-emerald-100 text-emerald-800">Tamamlandı</Badge>; }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-1.5"><Label className="text-xs font-semibold">{label}</Label>{children}</div>; }
function Summary({ label, value, tone }: { label: string; value: number; tone: "blue" | "green" | "amber" | "red" }) { const colors = { blue: "bg-blue-50 text-blue-700", green: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-700", red: "bg-red-50 text-red-700" }; return <Card className="shadow-sm"><CardContent className="flex items-center justify-between p-4"><span className="text-sm text-muted-foreground">{label}</span><span className={cn("rounded-xl px-3 py-1 text-xl font-bold", colors[tone])}>{value}</span></CardContent></Card>; }
function Empty() { return <div className="flex min-h-52 flex-col items-center justify-center p-6 text-center"><FileText className="h-9 w-9 text-muted-foreground" /><div className="mt-3 font-semibold">Kayıt bulunamadı</div><p className="mt-1 text-xs text-muted-foreground">Seçilen filtrelere uygun kalite formu bulunmuyor.</p></div>; }
