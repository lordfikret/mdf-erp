"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, setDoc, updateDoc, where, writeBatch } from "firebase/firestore";
import { ArrowDown, ArrowUp, CalendarRange, Check, FileDown, FileSpreadsheet, Link2, Loader2, Plus, Printer, RefreshCw, Save, Settings2, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/firebase/config";
import {
  computedFillingLineValue,
  defaultFillingLineConfiguration,
  fillingLineProcessConfigs,
  fillingLineValuesTotal,
  type FillingLineConfiguration,
  type FillingLineField,
  type FillingLineLine,
  type FillingLineProcess,
  type FillingLineRecord,
} from "@/lib/filling-line";
import { localDateValue } from "@/lib/quality-control";
import { useStore, type Machine } from "@/lib/store";
import { cn } from "@/lib/utils";

const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Beklenmeyen bir hata oluştu.";
const numberFormat = new Intl.NumberFormat("tr-TR");

const parseNumericValue = (value: string) => {
  const parsed = Number(String(value || "").replace(/\s/g, "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizedName = (value: string) => value.toLocaleLowerCase("tr-TR").replace(/[^a-z0-9çğıöşü]/g, "");
const productionTimestamp = (date: string) => { const [year, month, day] = date.split("-"); return `${day}.${month}.${year} ${new Date().toLocaleTimeString("tr-TR", { hour12: false })}`; };
const productionQueryTimestamp = (date: string) => { const now = new Date(); const [year, month, day] = date.split("-").map(Number); return new Date(year, month - 1, day, now.getHours(), now.getMinutes(), now.getSeconds()).toISOString(); };

const buildProductionMetrics = (machine: Machine, fields: FillingLineField[], values: Record<string, string>, shift: string) => {
  const production = fillingLineValuesTotal(fields, values, "production");
  const scrap = fillingLineValuesTotal(fields, values, "scrap");
  const secondQuality = fillingLineValuesTotal(fields, values, "secondQuality");
  let productionAssigned = false;
  let scrapAssigned = false;
  let secondQualityAssigned = false;
  return Object.fromEntries((machine.metricDefinitions || []).map(metric => {
    const metricName = normalizedName(metric.name);
    const matchingField = fields.find(field => normalizedName(field.label) === metricName || normalizedName(field.key) === metricName);
    if (matchingField && values[matchingField.key]?.trim()) return [metric.name, metric.type === "number" ? parseNumericValue(values[matchingField.key]) : values[matchingField.key]];
    if ((metric.role === "primary" || metric.role === "secondary" || metric.role === "Toplam") && !productionAssigned) { productionAssigned = true; return [metric.name, production]; }
    if (metric.role === "scrap" && !scrapAssigned) { scrapAssigned = true; return [metric.name, scrap]; }
    if (metric.role === "secondary_scrap" && !secondQualityAssigned) { secondQualityAssigned = true; return [metric.name, secondQuality]; }
    if (metric.type === "text" && (metricName === "vardiya" || metricName === "shift")) return [metric.name, shift];
    return [metric.name, metric.type === "number" ? 0 : "-"];
  }));
};

const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>'"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character] || character);

export default function FillingLineDataPage() {
  const { currentUser, workOrders, machines, departments, fetchWorkOrders, fetchMachines, fetchDepartments, fetchHats, fetchUsers, dataLoaded, hasPermission, addProductionEntry, updateProductionEntry, deleteProductionEntry } = useStore();
  const { toast } = useToast();
  const router = useRouter();
  const [line, setLine] = React.useState<FillingLineLine>("9mm");
  const [processType, setProcessType] = React.useState<FillingLineProcess>("packaging");
  const [configuration, setConfiguration] = React.useState<FillingLineConfiguration>(() => defaultFillingLineConfiguration("packaging"));
  const [availableConfigurations, setAvailableConfigurations] = React.useState<FillingLineConfiguration[]>(() => Object.keys(fillingLineProcessConfigs).map(defaultFillingLineConfiguration));
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [selectedWorkOrderId, setSelectedWorkOrderId] = React.useState("");
  const [entryDate, setEntryDate] = React.useState(localDateValue());
  const [entryShift, setEntryShift] = React.useState("Y");
  const [fromDate, setFromDate] = React.useState(localDateValue());
  const [toDate, setToDate] = React.useState(localDateValue());
  const [appliedRange, setAppliedRange] = React.useState({ from: localDateValue(), to: localDateValue() });
  const [records, setRecords] = React.useState<FillingLineRecord[]>([]);
  const [draftValues, setDraftValues] = React.useState<Record<string, string>>({});
  const [editedRows, setEditedRows] = React.useState<Record<string, Record<string, string>>>({});
  const [loading, setLoading] = React.useState(false);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [queryError, setQueryError] = React.useState("");
  const saveLock = React.useRef(false);

  const canView = hasPermission("view_filling_line_records");
  const canManage = hasPermission("manage_filling_line_records");
  const canDelete = hasPermission("delete_filling_line_records");
  const canConfigure = hasPermission("manage_filling_line_settings");
  const baseConfig = { label: configuration.processName, shortLabel: configuration.shortLabel, description: configuration.description || "" };
  const fields = configuration.fields;
  const selectedWorkOrder = workOrders.find(order => order.id === selectedWorkOrderId);
  const linkedMachine = machines.find(machine => machine.name === configuration.productionMachineName);

  React.useEffect(() => { void fetchUsers(); void fetchWorkOrders(undefined, 300); void fetchMachines(); void fetchDepartments(); void fetchHats(); }, [fetchDepartments, fetchHats, fetchMachines, fetchUsers, fetchWorkOrders]);
  React.useEffect(() => { if (dataLoaded.users && !canView) { toast({ title: "Yetkisiz Erişim", description: "Dolum hattı verilerini görüntüleme yetkiniz bulunmuyor.", variant: "destructive" }); router.replace("/dashboard"); } }, [canView, dataLoaded.users, router, toast]);
  React.useEffect(() => { const params = new URLSearchParams(window.location.search); const requestedWorkOrder = params.get("workOrderId"); const requestedProcess = params.get("process") as FillingLineProcess | null; if (requestedWorkOrder) setSelectedWorkOrderId(requestedWorkOrder); if (requestedProcess && fillingLineProcessConfigs[requestedProcess]) { setProcessType(requestedProcess); setLine(requestedProcess === "sorting" || requestedProcess === "optical" ? "5.56" : "9mm"); } }, []);

  React.useEffect(() => onSnapshot(collection(db, "fillingLineConfigurations"), snapshot => {
    const configurationMap = new Map<string, FillingLineConfiguration>(Object.keys(fillingLineProcessConfigs).map(process => [process, defaultFillingLineConfiguration(process)]));
    snapshot.docs.forEach(item => {
      const saved = item.data() as FillingLineConfiguration;
      const fallback = defaultFillingLineConfiguration(saved.processType || item.id);
      configurationMap.set(item.id, { ...fallback, ...saved, processType: saved.processType || item.id, fields: saved.fields?.length ? saved.fields : fallback.fields });
    });
    setAvailableConfigurations([...configurationMap.values()]);
  }), []);

  React.useEffect(() => {
    const fallback = defaultFillingLineConfiguration(processType);
    setConfiguration(fallback); setDraftValues(Object.fromEntries(fallback.fields.filter(field => !field.computed).map(field => [field.key, ""]))); setEditedRows({});
    return onSnapshot(doc(db, "fillingLineConfigurations", processType), snapshot => {
      if (!snapshot.exists()) return;
      const saved = snapshot.data() as FillingLineConfiguration;
      const next = { ...fallback, ...saved, fields: saved.fields?.length ? saved.fields : fallback.fields };
      setConfiguration(next); setDraftValues(Object.fromEntries(next.fields.filter(field => !field.computed).map(field => [field.key, ""])));
    });
  }, [processType]);

  React.useEffect(() => {
    if (!canView || !selectedWorkOrderId) { setRecords([]); setLoading(false); return; }
    setLoading(true); setQueryError("");
    const recordsQuery = query(collection(db, "fillingLineRecords"), where("date", ">=", appliedRange.from), where("date", "<=", appliedRange.to), orderBy("date", "desc"), limit(500));
    return onSnapshot(recordsQuery, snapshot => { setRecords(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as FillingLineRecord)).sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""))); setLoading(false); }, error => { setQueryError(errorMessage(error)); setLoading(false); });
  }, [appliedRange, canView, selectedWorkOrderId]);

  const visibleRecords = React.useMemo(() => records.filter(record => record.processType === processType && record.workOrderId === selectedWorkOrderId), [processType, records, selectedWorkOrderId]);
  const productionTotal = visibleRecords.reduce((sum, record) => sum + fillingLineValuesTotal(fields, record.values || {}, "production"), 0);
  const scrapTotal = visibleRecords.reduce((sum, record) => sum + fillingLineValuesTotal(fields, record.values || {}, "scrap"), 0);
  const secondQualityTotal = visibleRecords.reduce((sum, record) => sum + fillingLineValuesTotal(fields, record.values || {}, "secondQuality"), 0);

  const availableLines = React.useMemo(() => [...new Set(availableConfigurations.map(item => item.line))], [availableConfigurations]);
  const processesForLine = React.useMemo(() => availableConfigurations.filter(item => item.line === line), [availableConfigurations, line]);
  const changeLine = (nextLine: FillingLineLine) => { const firstProcess = availableConfigurations.find(item => item.line === nextLine); if (!firstProcess) return; setLine(nextLine); setProcessType(firstProcess.processType); };
  const applyDateRange = () => { if (!fromDate || !toDate || fromDate > toDate) return toast({ title: "Geçersiz tarih aralığı", description: "Başlangıç tarihi bitiş tarihinden sonra olamaz.", variant: "destructive" }); setAppliedRange({ from: fromDate, to: toDate }); };
  const validateValues = (values: Record<string, string>) => { const missing = fields.find(field => field.required && !field.computed && !values[field.key]?.trim()); if (missing) { toast({ title: "Eksik bilgi", description: `${missing.label} alanını doldurun.`, variant: "destructive" }); return false; } return true; };
  const productionPayload = (values: Record<string, string>, date: string, shift: string, productionEntryId: string) => {
    if (!linkedMachine) throw new Error("Bu tablo için Üretim Girişi bağlantı makinesi seçilmemiş. Tablo Yapılandırması bölümünden makine seçin.");
    return { machine: linkedMachine.name, metrics: buildProductionMetrics(linkedMachine, fields, values, shift), workOrderId: selectedWorkOrderId, entryDateString: productionTimestamp(date), entryQueryTimestamp: productionQueryTimestamp(date), submissionId: productionEntryId };
  };

  const createRecord = async () => {
    if (!canManage || saveLock.current) return;
    if (!selectedWorkOrder) return toast({ title: "İş emri seçin", description: "Veri girişi için iş emri seçmek zorunludur.", variant: "destructive" });
    if (!linkedMachine) return toast({ title: "Bağlantı makinesi eksik", description: "Yetkili kullanıcı Tablo Yapılandırması bölümünden bu süreç için bir Üretim Girişi makinesi seçmelidir.", variant: "destructive" });
    if (!validateValues(draftValues)) return;
    saveLock.current = true; setSavingId("new");
    const recordRef = doc(collection(db, "fillingLineRecords")); const productionEntryId = `filling-line-${recordRef.id}`;
    try {
      await addProductionEntry(productionPayload(draftValues, entryDate, entryShift, productionEntryId));
      const now = new Date().toISOString();
      await setDoc(recordRef, { processType, date: entryDate, shift: entryShift.trim(), workOrderId: selectedWorkOrder.id, workOrderNumber: selectedWorkOrder.id_custom, values: draftValues, productionEntryId, syncStatus: "synced", syncError: "", createdAt: now, createdBy: currentUser?.email || "", createdByName: currentUser?.name || "", updatedAt: now, updatedBy: currentUser?.email || "", updatedByName: currentUser?.name || "" });
      setDraftValues(Object.fromEntries(fields.filter(field => !field.computed).map(field => [field.key, ""])));
      toast({ title: "Satır kaydedildi", description: `${baseConfig.shortLabel} verisi Üretim Girişi ile birlikte kaydedildi.` });
    } catch (error) { try { await deleteProductionEntry(productionEntryId); } catch { /* rollback best effort */ } toast({ title: "Kayıt eklenemedi", description: errorMessage(error), variant: "destructive" }); }
    finally { saveLock.current = false; setSavingId(null); }
  };

  const updateRowValue = (record: FillingLineRecord, key: string, value: string) => setEditedRows(previous => ({ ...previous, [record.id]: { ...(previous[record.id] || record.values), [key]: value } }));
  const saveRow = async (record: FillingLineRecord) => {
    const values = editedRows[record.id] || record.values; if (!canManage || savingId || !validateValues(values)) return;
    setSavingId(record.id); const productionEntryId = record.productionEntryId || `filling-line-${record.id}`;
    try {
      const payload = productionPayload(values, record.date, record.shift, productionEntryId);
      if (record.productionEntryId) await updateProductionEntry(productionEntryId, { metrics: payload.metrics, timestamp: payload.entryDateString, queryTimestamp: payload.entryQueryTimestamp }); else await addProductionEntry(payload);
      await updateDoc(doc(db, "fillingLineRecords", record.id), { values, productionEntryId, syncStatus: "synced", syncError: "", updatedAt: new Date().toISOString(), updatedBy: currentUser?.email || "", updatedByName: currentUser?.name || "" });
      setEditedRows(previous => { const next = { ...previous }; delete next[record.id]; return next; }); toast({ title: "Satır güncellendi", description: "Bağlı Üretim Girişi kaydı da güncellendi." });
    } catch (error) { await updateDoc(doc(db, "fillingLineRecords", record.id), { syncStatus: "failed", syncError: errorMessage(error) }).catch(() => undefined); toast({ title: "Senkronizasyon tamamlanamadı", description: errorMessage(error), variant: "destructive" }); }
    finally { setSavingId(null); }
  };
  const removeRow = async (record: FillingLineRecord) => {
    if (!canDelete || savingId || !window.confirm(`${record.workOrderNumber} iş emrine ait bu satır ve bağlı Üretim Girişi kaydı silinsin mi?`)) return;
    setSavingId(record.id);
    try { if (record.productionEntryId) await deleteProductionEntry(record.productionEntryId); await deleteDoc(doc(db, "fillingLineRecords", record.id)); toast({ title: "Satır silindi", description: "Bağlı Üretim Girişi kaydı da kaldırıldı." }); }
    catch (error) { toast({ title: "Satır silinemedi", description: errorMessage(error), variant: "destructive" }); }
    finally { setSavingId(null); }
  };

  const exportExcel = async () => {
    if (!visibleRecords.length) return toast({ title: "Aktarılacak kayıt yok" });
    const XLSX = await import("xlsx");
    const rows = visibleRecords.map(record => Object.fromEntries([["Tarih", record.date], ["Vardiya", record.shift], ["İş Emri", record.workOrderNumber], ...fields.map(field => [field.label, computedFillingLineValue(processType, field, record.values || {}, fields)])]));
    const worksheet = XLSX.utils.json_to_sheet(rows); worksheet["!cols"] = [{ wch: 12 }, { wch: 10 }, { wch: 14 }, ...fields.map(field => ({ wch: Math.max(12, Math.min(28, Math.round((field.width || 140) / 7))) }))];
    const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, worksheet, baseConfig.shortLabel.slice(0, 31)); XLSX.writeFile(workbook, `${selectedWorkOrder?.id_custom}_${baseConfig.shortLabel.replace(/\s/g, "-")}_${appliedRange.from}_${appliedRange.to}.xlsx`);
  };
  const printRecords = () => {
    if (!visibleRecords.length) return toast({ title: "Yazdırılacak kayıt yok" });
    const printWindow = window.open("", "_blank", "noopener,noreferrer"); if (!printWindow) return toast({ title: "Yazdırma penceresi açılamadı", description: "Tarayıcı açılır pencere iznini kontrol edin.", variant: "destructive" });
    const headers = ["Tarih", "Vardiya", "İş Emri", ...fields.map(field => field.label)]; const body = visibleRecords.map(record => `<tr>${[record.date, record.shift, record.workOrderNumber, ...fields.map(field => computedFillingLineValue(processType, field, record.values || {}, fields))].map(value => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`).join("");
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(baseConfig.label)}</title><style>@page{size:landscape;margin:8mm}body{font-family:Arial,sans-serif;color:#111}h1{font-size:16px;margin:0 0 4px}p{font-size:10px;margin:0 0 10px}table{border-collapse:collapse;width:100%;font-size:8px}th,td{border:1px solid #333;padding:3px;text-align:left;white-space:nowrap}th{background:#e5e7eb}</style></head><body><h1>${escapeHtml(baseConfig.label)}</h1><p>İş Emri: ${escapeHtml(selectedWorkOrder?.id_custom)} · ${escapeHtml(appliedRange.from)} / ${escapeHtml(appliedRange.to)}</p><table><thead><tr>${headers.map(header => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table><script>window.onload=()=>window.print();<\/script></body></html>`); printWindow.document.close();
  };

  return <div className="min-w-0 space-y-4 pb-12">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-bold tracking-tight sm:text-2xl">Dolum Hattı Veri Girişi</h1><div className="flex flex-wrap gap-2">{canConfigure && <Button type="button" variant="outline" className="h-10" onClick={() => setSettingsOpen(true)}><Settings2 className="mr-2 h-4 w-4" />Tablo Yapılandırması</Button>}<Button type="button" variant="outline" className="h-10" disabled={!visibleRecords.length} onClick={exportExcel}><FileDown className="mr-2 h-4 w-4" />Excel</Button><Button type="button" variant="outline" className="h-10" disabled={!visibleRecords.length} onClick={printRecords}><Printer className="mr-2 h-4 w-4" />Yazdır</Button><Badge variant="outline" className="h-10 px-3"><FileSpreadsheet className="mr-2 h-4 w-4" />{visibleRecords.length} kayıt</Badge></div></div>
    <Card><CardContent className="space-y-4 p-3 sm:p-4"><div className="flex flex-wrap gap-2">{availableLines.map(item => <Button key={item} type="button" className="h-12 min-w-36 text-base" variant={line === item ? "default" : "outline"} onClick={() => changeLine(item)}>{item}</Button>)}</div><div className="flex gap-2 overflow-x-auto pb-1">{processesForLine.map(process => <Button key={process.processType} type="button" variant={processType === process.processType ? "secondary" : "ghost"} className="h-10 shrink-0" onClick={() => setProcessType(process.processType)}>{process.shortLabel}</Button>)}</div><div className="grid gap-3 lg:grid-cols-[minmax(260px,1.4fr)_140px_110px_minmax(340px,1.3fr)]"><Field label="İş Emri *"><Select value={selectedWorkOrderId} onValueChange={setSelectedWorkOrderId}><SelectTrigger className={cn("h-11", !selectedWorkOrderId && "border-amber-500")}><SelectValue placeholder="İş emri seçmeden devam edilemez" /></SelectTrigger><SelectContent>{workOrders.map(order => <SelectItem key={order.id} value={order.id}>{order.id_custom} · {order.description || order.urun || order.hat}</SelectItem>)}</SelectContent></Select></Field><Field label="Yeni Kayıt Tarihi"><Input type="date" className="h-11" disabled={!selectedWorkOrderId} value={entryDate} onChange={event => setEntryDate(event.target.value)} /></Field><Field label="Vardiya"><Input className="h-11" disabled={!selectedWorkOrderId} value={entryShift} onChange={event => setEntryShift(event.target.value)} placeholder="X / Y" /></Field><Field label="Gösterilecek Tarihler"><div className="grid grid-cols-[1fr_1fr_auto] gap-2"><Input aria-label="Başlangıç tarihi" type="date" className="h-11" value={fromDate} onChange={event => setFromDate(event.target.value)} /><Input aria-label="Bitiş tarihi" type="date" className="h-11" value={toDate} onChange={event => setToDate(event.target.value)} /><Button type="button" variant="outline" className="h-11 px-3" onClick={applyDateRange}><CalendarRange className="h-4 w-4" /><span className="sr-only">Tarihleri uygula</span></Button></div></Field></div>{selectedWorkOrderId && <div className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-xs", linkedMachine ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900")}><Link2 className="h-4 w-4 shrink-0" />{linkedMachine ? `ERP bağlantısı: ${configuration.departmentName || linkedMachine.department} · ${linkedMachine.name}` : "Üretim Girişi bağlantı makinesi seçilmedi. Yetkili kullanıcı Tablo Yapılandırması bölümünden seçmelidir."}</div>}</CardContent></Card>
    {!selectedWorkOrderId ? <Card className="border-dashed"><CardContent className="flex min-h-52 flex-col items-center justify-center text-center"><FileSpreadsheet className="h-10 w-10 text-muted-foreground" /><h2 className="mt-3 font-semibold">İş emri seçin</h2><p className="mt-1 text-sm text-muted-foreground">Kayıt girişi ve geçmiş veriler iş emri seçildikten sonra açılır.</p></CardContent></Card> : <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><SummaryCard label="Kayıt" value={numberFormat.format(visibleRecords.length)} /><SummaryCard label="Üretim / Paketleme" value={numberFormat.format(productionTotal)} tone="blue" /><SummaryCard label="Hurda" value={numberFormat.format(scrapTotal)} tone="red" /><SummaryCard label="2. Kalite" value={numberFormat.format(secondQualityTotal)} tone="amber" /></div><RecordGrid baseConfig={baseConfig} fields={fields} processType={processType} records={visibleRecords} draftValues={draftValues} setDraftValues={setDraftValues} editedRows={editedRows} loading={loading} queryError={queryError} savingId={savingId} entryDate={entryDate} entryShift={entryShift} workOrderNumber={selectedWorkOrder?.id_custom || ""} linkedMachine={!!linkedMachine} canManage={canManage} canDelete={canDelete} onCreate={createRecord} onEdit={updateRowValue} onSave={saveRow} onDelete={removeRow} onRetry={() => setAppliedRange(previous => ({ ...previous }))} /></>}
    <ColumnSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} configuration={configuration} configurations={availableConfigurations} machines={machines} departments={departments.map(item => item.name)} currentUserEmail={currentUser?.email || ""} onSaved={next => { setConfiguration(next); setLine(next.line); setProcessType(next.processType); }} />
  </div>;
}

type GridProps = { baseConfig: { label: string; description: string }; fields: FillingLineField[]; processType: FillingLineProcess; records: FillingLineRecord[]; draftValues: Record<string, string>; setDraftValues: React.Dispatch<React.SetStateAction<Record<string, string>>>; editedRows: Record<string, Record<string, string>>; loading: boolean; queryError: string; savingId: string | null; entryDate: string; entryShift: string; workOrderNumber: string; linkedMachine: boolean; canManage: boolean; canDelete: boolean; onCreate: () => void; onEdit: (record: FillingLineRecord, key: string, value: string) => void; onSave: (record: FillingLineRecord) => void; onDelete: (record: FillingLineRecord) => void; onRetry: () => void };
function RecordGrid({ baseConfig, fields, processType, records, draftValues, setDraftValues, editedRows, loading, queryError, savingId, entryDate, entryShift, workOrderNumber, linkedMachine, canManage, canDelete, onCreate, onEdit, onSave, onDelete, onRetry }: GridProps) {
  return <Card className="min-w-0 overflow-hidden"><CardHeader className="border-b p-3 sm:p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><CardTitle className="text-base">{baseConfig.label}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{baseConfig.description}</p></div>{loading && <span className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Kayıtlar yükleniyor</span>}</div></CardHeader><CardContent className="p-0">{queryError && <div className="m-3 flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"><span>Kayıtlar yüklenemedi: {queryError}</span><Button variant="outline" size="sm" onClick={onRetry}><RefreshCw className="mr-2 h-4 w-4" />Yeniden Dene</Button></div>}<div className="max-h-[68dvh] min-h-56 overflow-auto overscroll-contain"><table className="w-max min-w-full border-separate border-spacing-0 text-xs"><thead className="sticky top-0 z-20 bg-muted"><tr><th className="sticky left-0 z-30 w-[104px] border-b border-r bg-muted px-2 py-2 text-left">İşlem</th><th className="w-[112px] border-b border-r px-2 py-2 text-left">Tarih</th><th className="w-[76px] border-b border-r px-2 py-2 text-left">Vardiya</th><th className="w-[120px] border-b border-r px-2 py-2 text-left">İş Emri</th>{fields.map(field => <th key={field.key} style={{ width: field.width, minWidth: field.width }} className={cn("border-b border-r px-2 py-2 text-left leading-tight", field.group === "scrap" && "bg-red-50 text-red-800", field.group === "secondQuality" && "bg-amber-50 text-amber-800", field.group === "production" && "bg-blue-50 text-blue-800")}>{field.label}{field.required && <span className="text-red-500"> *</span>}</th>)}</tr></thead><tbody>{canManage && <tr className="bg-blue-50/60"><td className="sticky left-0 z-10 border-b border-r bg-blue-50 p-1"><Button type="button" size="sm" className="h-9 w-full px-2" disabled={savingId === "new" || !linkedMachine} onClick={onCreate}>{savingId === "new" ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Plus className="mr-1 h-4 w-4" />Ekle</>}</Button></td><td className="border-b border-r px-2 font-mono">{entryDate}</td><td className="border-b border-r px-2 font-semibold">{entryShift || "—"}</td><td className="border-b border-r px-2 font-semibold">{workOrderNumber}</td>{fields.map(field => <EditableCell key={field.key} field={field} allFields={fields} processType={processType} values={draftValues} disabled={field.computed || savingId === "new"} onChange={value => setDraftValues(previous => ({ ...previous, [field.key]: value }))} />)}</tr>}{!loading && records.length === 0 && <tr><td colSpan={fields.length + 4} className="h-36 text-center text-sm text-muted-foreground">Seçilen iş emri ve tarih aralığında kayıt bulunamadı.</td></tr>}{records.map(record => { const values = editedRows[record.id] || record.values || {}; const dirty = !!editedRows[record.id]; return <tr key={record.id} className={cn("odd:bg-background even:bg-muted/20", record.syncStatus === "failed" && "bg-red-50")}><td className="sticky left-0 z-10 border-b border-r bg-inherit p-1"><div className="flex gap-1">{canManage && <Button type="button" size="icon" variant={dirty || record.syncStatus === "failed" ? "default" : "ghost"} className="h-8 w-8" disabled={(!dirty && record.syncStatus !== "failed") || !!savingId} title={record.syncStatus === "failed" ? "Üretim Girişi bağlantısını yeniden dene" : "Değişiklikleri kaydet"} onClick={() => onSave(record)}>{savingId === record.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : dirty || record.syncStatus === "failed" ? <Save className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5 text-emerald-600" />}</Button>}{canDelete && <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-destructive" disabled={!!savingId} title="Satırı sil" onClick={() => onDelete(record)}><Trash2 className="h-3.5 w-3.5" /></Button>}</div></td><td className="border-b border-r px-2 font-mono">{record.date}</td><td className="border-b border-r px-2">{record.shift || "—"}</td><td className="border-b border-r px-2 font-semibold">{record.workOrderNumber}</td>{fields.map(field => <EditableCell key={field.key} field={field} allFields={fields} processType={processType} values={values} disabled={!canManage || field.computed || !!savingId} onChange={value => onEdit(record, field.key, value)} />)}</tr>; })}</tbody></table></div></CardContent></Card>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="min-w-0 space-y-1.5"><Label className="text-xs">{label}</Label>{children}</div>; }
function SummaryCard({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "blue" | "red" | "amber" }) { return <Card className={cn(tone === "blue" && "border-blue-200", tone === "red" && "border-red-200", tone === "amber" && "border-amber-200")}><CardContent className="p-4"><div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</div><div className={cn("mt-1 text-2xl font-bold tabular-nums", tone === "blue" && "text-blue-700", tone === "red" && "text-red-700", tone === "amber" && "text-amber-700")}>{value}</div></CardContent></Card>; }
function EditableCell({ field, allFields, processType, values, disabled, onChange }: { field: FillingLineField; allFields: FillingLineField[]; processType: FillingLineProcess; values: Record<string, string>; disabled: boolean; onChange: (value: string) => void }) { const value = computedFillingLineValue(processType, field, values, allFields); if (field.computed) return <td className="border-b border-r bg-muted/50 px-2 text-right font-bold tabular-nums">{value ? numberFormat.format(parseNumericValue(value)) : "—"}</td>; return <td className="border-b border-r p-0"><Input aria-label={field.label} disabled={disabled} inputMode={field.type === "number" ? "numeric" : "text"} autoComplete="off" value={values[field.key] || ""} onChange={event => onChange(event.target.value)} className={cn("h-10 rounded-none border-0 bg-transparent px-2 text-xs shadow-none focus-visible:ring-inset", field.type === "number" && "text-right font-mono tabular-nums")} /></td>; }

function LegacyColumnSettingsDialog({ open, onOpenChange, configuration, machines, currentUserEmail, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; configuration: FillingLineConfiguration; machines: Machine[]; currentUserEmail: string; onSaved: (configuration: FillingLineConfiguration) => void }) {
  const { toast } = useToast(); const [fields, setFields] = React.useState<FillingLineField[]>(configuration.fields); const [machineName, setMachineName] = React.useState(configuration.productionMachineName || ""); const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (open) { setFields(configuration.fields.map(field => ({ ...field }))); setMachineName(configuration.productionMachineName || ""); } }, [configuration, open]);
  const updateField = (index: number, updates: Partial<FillingLineField>) => setFields(previous => previous.map((field, fieldIndex) => fieldIndex === index ? { ...field, ...updates } : field));
  const moveField = (index: number, direction: -1 | 1) => setFields(previous => { const next = [...previous]; const target = index + direction; if (target < 0 || target >= next.length) return previous; [next[index], next[target]] = [next[target], next[index]]; return next; });
  const addField = () => setFields(previous => [...previous, { key: `custom_${Date.now()}_${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}`, label: "Yeni Sütun", type: "text", width: 140 }]);
  const save = async () => { if (!machineName) return toast({ title: "Makine seçin", description: "Üretim Girişi entegrasyonu için bağlantı makinesi zorunludur.", variant: "destructive" }); if (fields.some(field => !field.label.trim())) return toast({ title: "Boş sütun adı var", variant: "destructive" }); setSaving(true); try { const next: FillingLineConfiguration = { ...configuration, fields: fields.map(field => ({ ...field, label: field.label.trim() })), productionMachineName: machineName, updatedAt: new Date().toISOString(), updatedBy: currentUserEmail }; await setDoc(doc(db, "fillingLineConfigurations", configuration.processType), next, { merge: true }); onSaved(next); onOpenChange(false); toast({ title: "Tablo yapılandırması kaydedildi" }); } catch (error) { toast({ title: "Yapılandırma kaydedilemedi", description: errorMessage(error), variant: "destructive" }); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90dvh] max-w-5xl overflow-hidden"><DialogHeader><DialogTitle>Tablo Yapılandırması</DialogTitle><DialogDescription>Sütun adlarını, sırasını, veri tipini ve Üretim Girişi bağlantı makinesini yönetin.</DialogDescription></DialogHeader><div className="space-y-4 overflow-y-auto pr-1"><Field label="Bağlı Üretim Girişi Makinesi *"><Select value={machineName} onValueChange={setMachineName}><SelectTrigger><SelectValue placeholder="Makine seçin" /></SelectTrigger><SelectContent>{machines.map(machine => <SelectItem key={machine.id} value={machine.name}>{machine.name} · {machine.department}</SelectItem>)}</SelectContent></Select></Field><div className="space-y-2">{fields.map((field, index) => <div key={field.key} className="grid items-end gap-2 rounded-lg border p-2 md:grid-cols-[1.6fr_120px_150px_90px_auto]"><Field label="Sütun Adı"><Input value={field.label} onChange={event => updateField(index, { label: event.target.value })} /></Field><Field label="Veri Tipi"><Select value={field.type || "text"} disabled={field.computed} onValueChange={value => updateField(index, { type: value as "text" | "number" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="text">Metin</SelectItem><SelectItem value="number">Sayı</SelectItem></SelectContent></Select></Field><Field label="Toplam Grubu"><Select value={field.group || "none"} disabled={field.computed} onValueChange={value => updateField(index, { group: value === "none" ? undefined : value as FillingLineField["group"] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Toplama</SelectItem><SelectItem value="production">Üretim</SelectItem><SelectItem value="scrap">Hurda</SelectItem><SelectItem value="secondQuality">2. Kalite</SelectItem></SelectContent></Select></Field><label className="flex h-10 items-center gap-2 rounded-md border px-2 text-xs"><Switch checked={!!field.required} disabled={field.computed} onCheckedChange={checked => updateField(index, { required: checked })} />Zorunlu</label><div className="flex"><Button size="icon" variant="ghost" disabled={index === 0} onClick={() => moveField(index, -1)}><ArrowUp className="h-4 w-4" /></Button><Button size="icon" variant="ghost" disabled={index === fields.length - 1} onClick={() => moveField(index, 1)}><ArrowDown className="h-4 w-4" /></Button><Button size="icon" variant="ghost" className="text-destructive" onClick={() => setFields(previous => previous.filter((_, fieldIndex) => fieldIndex !== index))}><Trash2 className="h-4 w-4" /></Button></div></div>)}</div><Button type="button" variant="outline" onClick={addField}><Plus className="mr-2 h-4 w-4" />Sütun Ekle</Button></div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button><Button onClick={save} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kaydet</Button></DialogFooter></DialogContent></Dialog>;
}

function ColumnSettingsDialog({ open, onOpenChange, configuration, configurations, machines, departments, currentUserEmail, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; configuration: FillingLineConfiguration; configurations: FillingLineConfiguration[]; machines: Machine[]; departments: string[]; currentUserEmail: string; onSaved: (configuration: FillingLineConfiguration) => void }) {
  const { toast } = useToast();
  const [fields, setFields] = React.useState<FillingLineField[]>(configuration.fields);
  const [lineName, setLineName] = React.useState(configuration.line);
  const [processName, setProcessName] = React.useState(configuration.processName);
  const [description, setDescription] = React.useState(configuration.description || "");
  const [departmentName, setDepartmentName] = React.useState(configuration.departmentName || "");
  const [machineName, setMachineName] = React.useState(configuration.productionMachineName || "");
  const [editingProcessId, setEditingProcessId] = React.useState(configuration.processType);
  const [isNew, setIsNew] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const loadConfiguration = React.useCallback((source: FillingLineConfiguration) => {
    setFields(source.fields.map(field => ({ ...field })));
    setLineName(source.line);
    setProcessName(source.processName);
    setDescription(source.description || "");
    setDepartmentName(source.departmentName || "");
    setMachineName(source.productionMachineName || "");
    setEditingProcessId(source.processType);
    setIsNew(false);
  }, []);

  React.useEffect(() => { if (open) loadConfiguration(configuration); }, [configuration, loadConfiguration, open]);
  const filteredMachines = departmentName ? machines.filter(machine => machine.department === departmentName) : machines;
  const updateField = (index: number, updates: Partial<FillingLineField>) => setFields(previous => previous.map((field, fieldIndex) => fieldIndex === index ? { ...field, ...updates } : field));
  const moveField = (index: number, direction: -1 | 1) => setFields(previous => { const next = [...previous]; const target = index + direction; if (target < 0 || target >= next.length) return previous; [next[index], next[target]] = [next[target], next[index]]; return next; });
  const addField = () => setFields(previous => [...previous, { key: `custom_${Date.now()}_${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}`, label: "Yeni Sütun", type: "text", width: 140 }]);
  const startNew = () => {
    const processId = `custom_${Date.now()}_${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}`;
    const fresh = defaultFillingLineConfiguration(processId);
    setFields(fresh.fields.map(field => ({ ...field })));
    setLineName(configuration.line);
    setProcessName("Yeni Bölüm");
    setDescription("");
    setDepartmentName("");
    setMachineName("");
    setEditingProcessId(processId);
    setIsNew(true);
  };
  const save = async () => {
    if (!lineName.trim() || !processName.trim()) return toast({ title: "Hat ve bölüm adı zorunludur", variant: "destructive" });
    if (!departmentName) return toast({ title: "ERP bölümü seçin", variant: "destructive" });
    if (!machineName) return toast({ title: "Makine seçin", description: "Üretim Girişi entegrasyonu için bağlantı makinesi zorunludur.", variant: "destructive" });
    if (fields.some(field => !field.label.trim())) return toast({ title: "Boş sütun adı var", variant: "destructive" });
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const next: FillingLineConfiguration = {
        processType: editingProcessId,
        line: lineName.trim(),
        processName: processName.trim(),
        shortLabel: processName.trim(),
        description: description.trim(),
        fields: fields.map(field => ({ ...field, label: field.label.trim() })),
        departmentName,
        productionMachineName: machineName,
        updatedAt: now,
        updatedBy: currentUserEmail,
      };
      const batch = writeBatch(db);
      if (!isNew && lineName.trim() !== configuration.line) {
        configurations.filter(item => item.line === configuration.line).forEach(item => batch.set(doc(db, "fillingLineConfigurations", item.processType), { ...item, line: lineName.trim(), updatedAt: now, updatedBy: currentUserEmail }, { merge: true }));
      }
      batch.set(doc(db, "fillingLineConfigurations", editingProcessId), next, { merge: true });
      await batch.commit();
      onSaved(next);
      onOpenChange(false);
      toast({ title: isNew ? "Yeni hat/bölüm eklendi" : "Tablo yapılandırması kaydedildi" });
    } catch (error) {
      toast({ title: "Yapılandırma kaydedilemedi", description: errorMessage(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="flex max-h-[90dvh] max-w-5xl flex-col overflow-hidden p-0">
      <DialogHeader className="shrink-0 border-b p-5 pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3 pr-8">
          <div><DialogTitle>{isNew ? "Yeni Hat / Bölüm" : "Tablo Yapılandırması"}</DialogTitle><DialogDescription>Hat, bölüm, ERP bağlantısı ve tablo sütunlarını yönetin.</DialogDescription></div>
          <Button type="button" variant="outline" size="sm" onClick={startNew}><Plus className="mr-2 h-4 w-4" />Yeni Hat / Bölüm Ekle</Button>
        </div>
      </DialogHeader>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Hat Adı *"><Input value={lineName} onChange={event => setLineName(event.target.value)} placeholder="Örn. 9mm Hattı" /></Field>
          <Field label="Bölüm / Süreç Adı *"><Input value={processName} onChange={event => setProcessName(event.target.value)} placeholder="Örn. Dolum" /></Field>
          <Field label="ERP Bölümü *"><Select value={departmentName} onValueChange={value => { setDepartmentName(value); setMachineName(""); }}><SelectTrigger><SelectValue placeholder="Bölüm seçin" /></SelectTrigger><SelectContent>{departments.map(department => <SelectItem key={department} value={department}>{department}</SelectItem>)}</SelectContent></Select></Field>
          <Field label="Bağlı Üretim Makinesi *"><Select value={machineName} onValueChange={setMachineName} disabled={!departmentName}><SelectTrigger><SelectValue placeholder={departmentName ? "Makine seçin" : "Önce bölüm seçin"} /></SelectTrigger><SelectContent>{filteredMachines.map(machine => <SelectItem key={machine.id} value={machine.name}>{machine.name}</SelectItem>)}</SelectContent></Select></Field>
        </div>
        <Field label="Açıklama"><Input value={description} onChange={event => setDescription(event.target.value)} placeholder="Bu bölümde tutulacak verilerin kısa açıklaması" /></Field>
        <div className="space-y-2">
          <div className="text-sm font-semibold">Tablo Sütunları</div>
          {fields.map((field, index) => <div key={field.key} className="grid items-end gap-2 rounded-lg border p-2 md:grid-cols-[1.6fr_120px_150px_90px_auto]">
            <Field label="Sütun Adı"><Input value={field.label} onChange={event => updateField(index, { label: event.target.value })} /></Field>
            <Field label="Veri Tipi"><Select value={field.type || "text"} disabled={field.computed} onValueChange={value => updateField(index, { type: value as "text" | "number" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="text">Metin</SelectItem><SelectItem value="number">Sayı</SelectItem></SelectContent></Select></Field>
            <Field label="Toplam Grubu"><Select value={field.group || "none"} disabled={field.computed} onValueChange={value => updateField(index, { group: value === "none" ? undefined : value as FillingLineField["group"] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Toplama</SelectItem><SelectItem value="production">Üretim</SelectItem><SelectItem value="scrap">Hurda</SelectItem><SelectItem value="secondQuality">2. Kalite</SelectItem></SelectContent></Select></Field>
            <label className="flex h-10 items-center gap-2 rounded-md border px-2 text-xs"><Switch checked={!!field.required} disabled={field.computed} onCheckedChange={checked => updateField(index, { required: checked })} />Zorunlu</label>
            <div className="flex"><Button size="icon" variant="ghost" disabled={index === 0} onClick={() => moveField(index, -1)}><ArrowUp className="h-4 w-4" /></Button><Button size="icon" variant="ghost" disabled={index === fields.length - 1} onClick={() => moveField(index, 1)}><ArrowDown className="h-4 w-4" /></Button><Button size="icon" variant="ghost" className="text-destructive" onClick={() => setFields(previous => previous.filter((_, fieldIndex) => fieldIndex !== index))}><Trash2 className="h-4 w-4" /></Button></div>
          </div>)}
        </div>
        <Button type="button" variant="outline" onClick={addField}><Plus className="mr-2 h-4 w-4" />Sütun Ekle</Button>
      </div>
      <DialogFooter className="shrink-0 border-t bg-background p-4"><Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button><Button onClick={save} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kaydet</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
