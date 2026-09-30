"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { addDoc, collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, updateDoc, where } from "firebase/firestore";
import { CalendarRange, Check, FileSpreadsheet, Loader2, Plus, RefreshCw, Save, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/firebase/config";
import {
  computedFillingLineValue,
  emptyFillingLineValues,
  fillingLineProcessConfigs,
  fillingLineRecordTotal,
  type FillingLineField,
  type FillingLineProcess,
  type FillingLineRecord,
} from "@/lib/filling-line";
import { localDateValue } from "@/lib/quality-control";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const processOrder = Object.keys(fillingLineProcessConfigs) as FillingLineProcess[];
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Beklenmeyen bir hata oluştu.";
const numberFormat = new Intl.NumberFormat("tr-TR");

const parseNumericValue = (value: string) => {
  const parsed = Number(String(value || "").replace(/\s/g, "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
};

export default function FillingLineDataPage() {
  const { currentUser, workOrders, fetchWorkOrders, fetchUsers, dataLoaded, hasPermission } = useStore();
  const { toast } = useToast();
  const router = useRouter();
  const [processType, setProcessType] = React.useState<FillingLineProcess>("packaging");
  const [selectedWorkOrderId, setSelectedWorkOrderId] = React.useState("all");
  const [entryDate, setEntryDate] = React.useState(localDateValue());
  const [entryShift, setEntryShift] = React.useState("Y");
  const [fromDate, setFromDate] = React.useState(localDateValue());
  const [toDate, setToDate] = React.useState(localDateValue());
  const [appliedRange, setAppliedRange] = React.useState({ from: localDateValue(), to: localDateValue() });
  const [records, setRecords] = React.useState<FillingLineRecord[]>([]);
  const [draftValues, setDraftValues] = React.useState<Record<string, string>>(() => emptyFillingLineValues("packaging"));
  const [editedRows, setEditedRows] = React.useState<Record<string, Record<string, string>>>({});
  const [loading, setLoading] = React.useState(true);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [queryError, setQueryError] = React.useState("");
  const saveLock = React.useRef(false);

  const canView = hasPermission("view_filling_line_records");
  const canManage = hasPermission("manage_filling_line_records");
  const canDelete = hasPermission("delete_filling_line_records");
  const config = fillingLineProcessConfigs[processType];

  React.useEffect(() => {
    void fetchUsers();
    void fetchWorkOrders(undefined, 300);
  }, [fetchUsers, fetchWorkOrders]);

  React.useEffect(() => {
    if (dataLoaded.users && !canView) {
      toast({ title: "Yetkisiz Erişim", description: "Dolum hattı verilerini görüntüleme yetkiniz bulunmuyor.", variant: "destructive" });
      router.replace("/dashboard");
    }
  }, [canView, dataLoaded.users, router, toast]);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedWorkOrder = params.get("workOrderId");
    const requestedProcess = params.get("process") as FillingLineProcess | null;
    if (requestedWorkOrder) setSelectedWorkOrderId(requestedWorkOrder);
    if (requestedProcess && fillingLineProcessConfigs[requestedProcess]) setProcessType(requestedProcess);
  }, []);

  React.useEffect(() => {
    setDraftValues(emptyFillingLineValues(processType));
    setEditedRows({});
  }, [processType]);

  React.useEffect(() => {
    if (!canView) return;
    setLoading(true);
    setQueryError("");
    const recordsQuery = query(
      collection(db, "fillingLineRecords"),
      where("date", ">=", appliedRange.from),
      where("date", "<=", appliedRange.to),
      orderBy("date", "desc"),
      limit(500),
    );
    return onSnapshot(recordsQuery, snapshot => {
      const loaded = snapshot.docs.map(item => ({ id: item.id, ...item.data() } as FillingLineRecord));
      setRecords(loaded.sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || "")));
      setLoading(false);
    }, error => {
      setQueryError(errorMessage(error));
      setLoading(false);
    });
  }, [appliedRange, canView]);

  const visibleRecords = React.useMemo(() => records.filter(record => record.processType === processType
    && (selectedWorkOrderId === "all" || record.workOrderId === selectedWorkOrderId)), [processType, records, selectedWorkOrderId]);
  const selectedWorkOrder = workOrders.find(order => order.id === selectedWorkOrderId);
  const productionTotal = fillingLineRecordTotal(processType, visibleRecords, "production");
  const scrapTotal = fillingLineRecordTotal(processType, visibleRecords, "scrap");
  const secondQualityTotal = fillingLineRecordTotal(processType, visibleRecords, "secondQuality");

  const applyDateRange = () => {
    if (!fromDate || !toDate || fromDate > toDate) {
      toast({ title: "Geçersiz tarih aralığı", description: "Başlangıç tarihi bitiş tarihinden sonra olamaz.", variant: "destructive" });
      return;
    }
    setAppliedRange({ from: fromDate, to: toDate });
  };

  const validateValues = (values: Record<string, string>) => {
    const missing = config.fields.find(field => field.required && !field.computed && !values[field.key]?.trim());
    if (missing) {
      toast({ title: "Eksik bilgi", description: `${missing.label} alanını doldurun.`, variant: "destructive" });
      return false;
    }
    return true;
  };

  const createRecord = async () => {
    if (!canManage || saveLock.current) return;
    if (!selectedWorkOrder || selectedWorkOrderId === "all") {
      toast({ title: "İş emri seçin", description: "Yeni satırı kaydetmeden önce bir iş emri seçmelisiniz.", variant: "destructive" });
      return;
    }
    if (!validateValues(draftValues)) return;

    saveLock.current = true;
    setSavingId("new");
    try {
      const now = new Date().toISOString();
      await addDoc(collection(db, "fillingLineRecords"), {
        processType,
        date: entryDate,
        shift: entryShift.trim(),
        workOrderId: selectedWorkOrder.id,
        workOrderNumber: selectedWorkOrder.id_custom,
        values: draftValues,
        createdAt: now,
        createdBy: currentUser?.email || "",
        createdByName: currentUser?.name || "",
        updatedAt: now,
        updatedBy: currentUser?.email || "",
        updatedByName: currentUser?.name || "",
      });
      setDraftValues(emptyFillingLineValues(processType));
      toast({ title: "Satır kaydedildi", description: `${config.shortLabel} verisi listeye eklendi.` });
    } catch (error) {
      toast({ title: "Kayıt eklenemedi", description: errorMessage(error), variant: "destructive" });
    } finally {
      saveLock.current = false;
      setSavingId(null);
    }
  };

  const updateRowValue = (record: FillingLineRecord, key: string, value: string) => {
    setEditedRows(previous => ({
      ...previous,
      [record.id]: { ...(previous[record.id] || record.values), [key]: value },
    }));
  };

  const saveRow = async (record: FillingLineRecord) => {
    const values = editedRows[record.id];
    if (!canManage || !values || savingId || !validateValues(values)) return;
    setSavingId(record.id);
    try {
      await updateDoc(doc(db, "fillingLineRecords", record.id), {
        values,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.email || "",
        updatedByName: currentUser?.name || "",
      });
      setEditedRows(previous => { const next = { ...previous }; delete next[record.id]; return next; });
      toast({ title: "Satır güncellendi" });
    } catch (error) {
      toast({ title: "Satır güncellenemedi", description: errorMessage(error), variant: "destructive" });
    } finally {
      setSavingId(null);
    }
  };

  const removeRow = async (record: FillingLineRecord) => {
    if (!canDelete || savingId || !window.confirm(`${record.workOrderNumber} iş emrine ait bu satır silinsin mi?`)) return;
    setSavingId(record.id);
    try {
      await deleteDoc(doc(db, "fillingLineRecords", record.id));
      toast({ title: "Satır silindi" });
    } catch (error) {
      toast({ title: "Satır silinemedi", description: errorMessage(error), variant: "destructive" });
    } finally {
      setSavingId(null);
    }
  };

  return <div className="min-w-0 space-y-4 pb-12">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Dolum Hattı Veri Girişi</h1>
        <p className="text-sm text-muted-foreground">Satır ekleyin, hücreleri düzenleyin ve kayıtları iş emrine göre izleyin.</p>
      </div>
      <Badge variant="outline" className="h-9 px-3"><FileSpreadsheet className="mr-2 h-4 w-4" />{visibleRecords.length} kayıt</Badge>
    </div>

    <Card>
      <CardContent className="space-y-4 p-3 sm:p-4">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {processOrder.map(process => <Button key={process} type="button" variant={processType === process ? "default" : "outline"} className="h-11 shrink-0" onClick={() => setProcessType(process)}>{fillingLineProcessConfigs[process].shortLabel}</Button>)}
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(240px,1.4fr)_140px_120px_minmax(340px,1.3fr)]">
          <Field label="İş Emri">
            <Select value={selectedWorkOrderId} onValueChange={setSelectedWorkOrderId}>
              <SelectTrigger className="h-11"><SelectValue placeholder="İş emri seçin" /></SelectTrigger>
              <SelectContent><SelectItem value="all">Tüm iş emirleri</SelectItem>{workOrders.map(order => <SelectItem key={order.id} value={order.id}>{order.id_custom} · {order.description || order.urun || order.hat}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Yeni Kayıt Tarihi"><Input type="date" className="h-11" value={entryDate} onChange={event => setEntryDate(event.target.value)} /></Field>
          <Field label="Vardiya"><Input className="h-11" value={entryShift} onChange={event => setEntryShift(event.target.value)} placeholder="X / Y" /></Field>
          <Field label="Gösterilecek Tarihler">
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2"><Input aria-label="Başlangıç tarihi" type="date" className="h-11" value={fromDate} onChange={event => setFromDate(event.target.value)} /><Input aria-label="Bitiş tarihi" type="date" className="h-11" value={toDate} onChange={event => setToDate(event.target.value)} /><Button type="button" variant="outline" className="h-11 px-3" onClick={applyDateRange}><CalendarRange className="h-4 w-4" /><span className="sr-only">Tarihleri uygula</span></Button></div>
          </Field>
        </div>
      </CardContent>
    </Card>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <SummaryCard label="Kayıt" value={numberFormat.format(visibleRecords.length)} />
      <SummaryCard label="Üretim / Paketleme" value={numberFormat.format(productionTotal)} tone="blue" />
      <SummaryCard label="Hurda" value={numberFormat.format(scrapTotal)} tone="red" />
      <SummaryCard label="2. Kalite" value={numberFormat.format(secondQualityTotal)} tone="amber" />
    </div>

    <Card className="min-w-0 overflow-hidden">
      <CardHeader className="border-b p-3 sm:p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><CardTitle className="text-base">{config.label}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{config.description}</p></div>{loading && <span className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Kayıtlar yükleniyor</span>}</div></CardHeader>
      <CardContent className="p-0">
        {queryError && <div className="m-3 flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"><span>Kayıtlar yüklenemedi: {queryError}</span><Button variant="outline" size="sm" onClick={() => setAppliedRange(previous => ({ ...previous }))}><RefreshCw className="mr-2 h-4 w-4" />Yeniden Dene</Button></div>}
        <div className="max-h-[68dvh] min-h-56 overflow-auto overscroll-contain">
          <table className="w-max min-w-full border-separate border-spacing-0 text-xs">
            <thead className="sticky top-0 z-20 bg-muted">
              <tr>
                <th className="sticky left-0 z-30 w-[96px] border-b border-r bg-muted px-2 py-2 text-left">İşlem</th>
                <th className="w-[112px] border-b border-r px-2 py-2 text-left">Tarih</th>
                <th className="w-[76px] border-b border-r px-2 py-2 text-left">Vardiya</th>
                <th className="w-[120px] border-b border-r px-2 py-2 text-left">İş Emri</th>
                {config.fields.map(field => <th key={field.key} style={{ width: field.width, minWidth: field.width }} className={cn("border-b border-r px-2 py-2 text-left leading-tight", field.group === "scrap" && "bg-red-50 text-red-800", field.group === "secondQuality" && "bg-amber-50 text-amber-800", field.group === "production" && "bg-blue-50 text-blue-800")}>{field.label}{field.required && <span className="text-red-500"> *</span>}</th>)}
              </tr>
            </thead>
            <tbody>
              {canManage && <tr className="bg-blue-50/60">
                <td className="sticky left-0 z-10 border-b border-r bg-blue-50 p-1"><Button type="button" size="sm" className="h-9 w-full px-2" disabled={savingId === "new" || selectedWorkOrderId === "all"} onClick={createRecord}>{savingId === "new" ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Plus className="mr-1 h-4 w-4" />Ekle</>}</Button></td>
                <td className="border-b border-r px-2 font-mono">{entryDate}</td><td className="border-b border-r px-2 font-semibold">{entryShift || "—"}</td><td className="border-b border-r px-2 font-semibold">{selectedWorkOrder?.id_custom || "İş emri seçin"}</td>
                {config.fields.map(field => <EditableCell key={field.key} field={field} processType={processType} values={draftValues} disabled={field.computed || savingId === "new"} onChange={value => setDraftValues(previous => ({ ...previous, [field.key]: value }))} />)}
              </tr>}
              {!loading && visibleRecords.length === 0 && <tr><td colSpan={config.fields.length + 4} className="h-36 text-center text-sm text-muted-foreground">Seçilen kapsamda kayıt bulunamadı.</td></tr>}
              {visibleRecords.map(record => {
                const values = editedRows[record.id] || record.values || {};
                const dirty = !!editedRows[record.id];
                return <tr key={record.id} className="odd:bg-background even:bg-muted/20">
                  <td className="sticky left-0 z-10 border-b border-r bg-inherit p-1"><div className="flex gap-1">{canManage && <Button type="button" size="icon" variant={dirty ? "default" : "ghost"} className="h-8 w-8" disabled={!dirty || !!savingId} title="Değişiklikleri kaydet" onClick={() => saveRow(record)}>{savingId === record.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : dirty ? <Save className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5 text-emerald-600" />}</Button>}{canDelete && <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-destructive" disabled={!!savingId} title="Satırı sil" onClick={() => removeRow(record)}><Trash2 className="h-3.5 w-3.5" /></Button>}</div></td>
                  <td className="border-b border-r px-2 font-mono">{record.date}</td><td className="border-b border-r px-2">{record.shift || "—"}</td><td className="border-b border-r px-2 font-semibold">{record.workOrderNumber}</td>
                  {config.fields.map(field => <EditableCell key={field.key} field={field} processType={processType} values={values} disabled={!canManage || field.computed || !!savingId} onChange={value => updateRowValue(record, field.key, value)} />)}
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  </div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0 space-y-1.5"><Label className="text-xs">{label}</Label>{children}</div>;
}

function SummaryCard({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "blue" | "red" | "amber" }) {
  return <Card className={cn(tone === "blue" && "border-blue-200", tone === "red" && "border-red-200", tone === "amber" && "border-amber-200")}><CardContent className="p-4"><div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</div><div className={cn("mt-1 text-2xl font-bold tabular-nums", tone === "blue" && "text-blue-700", tone === "red" && "text-red-700", tone === "amber" && "text-amber-700")}>{value}</div></CardContent></Card>;
}

function EditableCell({ field, processType, values, disabled, onChange }: { field: FillingLineField; processType: FillingLineProcess; values: Record<string, string>; disabled: boolean; onChange: (value: string) => void }) {
  const value = computedFillingLineValue(processType, field, values);
  if (field.computed) return <td className="border-b border-r bg-muted/50 px-2 text-right font-bold tabular-nums">{value ? numberFormat.format(parseNumericValue(value)) : "—"}</td>;
  return <td className="border-b border-r p-0"><Input aria-label={field.label} disabled={disabled} inputMode={field.type === "number" ? "numeric" : "text"} autoComplete="off" value={values[field.key] || ""} onChange={event => onChange(event.target.value)} className={cn("h-10 rounded-none border-0 bg-transparent px-2 text-xs shadow-none focus-visible:ring-inset", field.type === "number" && "text-right font-mono tabular-nums")} /></td>;
}
