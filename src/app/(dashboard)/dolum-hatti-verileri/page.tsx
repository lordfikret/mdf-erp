"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { collection, deleteDoc, doc, getDoc, onSnapshot, query, setDoc, updateDoc, where, runTransaction } from "firebase/firestore";
import { ArrowDown, ArrowUp, Check, Factory, FileDown, FileSpreadsheet, Loader2, Plus, Printer, RefreshCw, Save, Settings2, Trash2, Upload } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { FillingLineExcelImport } from "@/components/filling-line-excel-import";
import { fillingImportFingerprint, importDate, type FillingImportRow } from "@/lib/filling-line-import";
import { buildFillingProductionMetrics, isFillingMetricCompatible } from "@/lib/filling-line-production";
import { completeFillingMachineMetrics } from "@/lib/filling-line-metric-binding";
import { alignFieldsToMachines, fieldsForMachine, withMetricIds } from "@/lib/metric-synchronization";
import { parseFillingLineNumber } from "@/lib/filling-line";
import { isPackagingMachine, metricDisplayName, metricIdentity } from "@/lib/machine-metric-contract";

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
  ensurePackagingReportFields,
  fillingLineForProcess,
  fillingLineProcessConfigs,
  fillingLineValuesTotal,
  isPackagingProcess,
  packagingReportSummary,
  type FillingLineConfiguration,
  type FillingLineField,
  type FillingLineLine,
  type PackagingReportSummary,
  type FillingLineProcess,
  type FillingLineRecord,
} from "@/lib/filling-line";
import { localDateValue } from "@/lib/quality-control";
import { useStore, type Machine } from "@/lib/store";
import { cn, removeUndefinedFields } from "@/lib/utils";

const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Beklenmeyen bir hata oluştu.";
const numberFormat = new Intl.NumberFormat("tr-TR");

const parseNumericValue = (value: string) => {
  const parsed = parseFillingLineNumber(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const defaultShifts = ["08:00-16:00", "08:00-20:00", "08:00-00:00", "16:00-00:00", "20:00-08:00"];
const automaticShift = (date = new Date()) => {
  const hour = date.getHours();
  if (hour >= 8 && hour < 16) return "08:00-16:00";
  if (hour >= 16) return "16:00-00:00";
  return "20:00-08:00";
};

const normalizedName = (value: string) => value.toLocaleLowerCase("tr-TR").replace(/[^a-z0-9çğıöşü]/g, "");
const bQualityLabel = (value: string) => value.replace(/2\.\s*kalite/gi, "B Kalite").replace(/ikinci kalite/gi, "B Kalite");
const normalizeConfiguration = (configuration: FillingLineConfiguration): FillingLineConfiguration => ({
  ...configuration,
  description: bQualityLabel(configuration.description || ""),
  fields: (configuration.legacyFields ? configuration.fields.filter(field => field.key !== "machine") : ensurePackagingReportFields(configuration.processType, configuration.fields.filter(field => field.key !== "machine")))
    .map(field => ({ ...field, label: bQualityLabel(field.label) })),
});
const productionTimestamp = (date: string) => { const [year, month, day] = date.split("-"); return `${day}.${month}.${year} ${new Date().toLocaleTimeString("tr-TR", { hour12: false })}`; };
const productionQueryTimestamp = (date: string) => { const now = new Date(); const [year, month, day] = date.split("-").map(Number); return new Date(year, month - 1, day, now.getHours(), now.getMinutes(), now.getSeconds()).toISOString(); };
const buildProductionMetrics = buildFillingProductionMetrics;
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
  const [importOpen, setImportOpen] = React.useState(false);
  const [selectedWorkOrderId, setSelectedWorkOrderId] = React.useState("");
  const [entryDate, setEntryDate] = React.useState(localDateValue());
  const [entryShift, setEntryShift] = React.useState(() => automaticShift());
  const [shiftManuallyEdited, setShiftManuallyEdited] = React.useState(false);
  const [extraShifts, setExtraShifts] = React.useState<string[]>([]);
  const [shiftDialogOpen, setShiftDialogOpen] = React.useState(false);
  const [newShiftStart, setNewShiftStart] = React.useState("08:00");
  const [newShiftEnd, setNewShiftEnd] = React.useState("16:00");
  const [draftMachineName, setDraftMachineName] = React.useState("");
  const [queryRevision, setQueryRevision] = React.useState(0);
  const [records, setRecords] = React.useState<FillingLineRecord[]>([]);
  const [draftValues, setDraftValues] = React.useState<Record<string, string>>({});
  const [editedRows, setEditedRows] = React.useState<Record<string, Record<string, string>>>({});
  const [loading, setLoading] = React.useState(false);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [queryError, setQueryError] = React.useState("");
  const saveLock = React.useRef(false);
  const pendingSubmission = React.useRef<{ fingerprint: string; id: string } | null>(null);

  const canView = hasPermission("view_filling_line_records");
  const canManage = hasPermission("manage_filling_line_records");
  const canDelete = hasPermission("delete_filling_line_records");
  const canConfigure = hasPermission("manage_filling_line_settings");
  const shiftOptions = [...new Set([...defaultShifts, ...extraShifts, entryShift])];
  const addShift = () => {
    const end = newShiftEnd === "24:00" ? "00:00" : newShiftEnd.trim();
    const start = newShiftStart.trim();
    const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (!validTime.test(start) || !validTime.test(end) || start === end) {
      toast({ title: "Geçerli saat aralığı girin", description: "Saatleri 08:00 gibi yazın. Başlangıç ve bitiş farklı olmalıdır.", variant: "destructive" });
      return;
    }
    const nextShift = `${start}-${end}`;
    if (!defaultShifts.includes(nextShift)) setExtraShifts(previous => [...new Set([...previous, nextShift])]);
    setEntryShift(nextShift);
    setShiftManuallyEdited(true);
    setShiftDialogOpen(false);
  };
  const removeShift = (shift: string) => {
    setExtraShifts(previous => previous.filter(item => item !== shift));
    if (entryShift === shift) {
      setEntryShift(automaticShift());
      setShiftManuallyEdited(false);
    }
  };
  const baseConfig = { label: configuration.processName, shortLabel: configuration.shortLabel, description: configuration.description || "" };
  const selectedWorkOrder = workOrders.find(order => order.id === selectedWorkOrderId);
  const entryMachines = React.useMemo(() => configuration.departmentName ? machines.filter(machine => machine.department === configuration.departmentName) : [], [configuration.departmentName, machines]);
  const metricAlignment = React.useMemo(() => {
    try { return { fields: alignFieldsToMachines(configuration.fields, entryMachines), error: '' }; }
    catch (error) { return { fields: configuration.fields, error: errorMessage(error) }; }
  }, [configuration.fields, entryMachines]);
  const fields = metricAlignment.fields;
  const fillingWorkOrders = React.useMemo(() => {
    const lineConfigurations = availableConfigurations.filter(item => item.line === line);
    const departmentNames = new Set(lineConfigurations.map(item => item.departmentName).filter(Boolean));
    const hatNames = new Set(departments.filter(item => departmentNames.has(item.name)).map(item => item.hat));
    const normalizedLine = normalizedName(line);
    return workOrders.filter(order => {
      if (hatNames.has(order.hat)) return true;
      if ((order.activeDepartments || []).some(department => departmentNames.has(department))) return true;
      return normalizedName(`${order.hat} ${order.description || ""} ${order.urun || ""}`).includes(normalizedLine);
    });
  }, [availableConfigurations, departments, line, workOrders]);

  React.useEffect(() => { void fetchUsers(); void fetchWorkOrders(undefined, 300); void fetchMachines(); void fetchDepartments(); void fetchHats(); }, [fetchDepartments, fetchHats, fetchMachines, fetchUsers, fetchWorkOrders]);
  React.useEffect(() => {
    if (shiftManuallyEdited) return;
    const updateShift = () => setEntryShift(automaticShift());
    updateShift();
    const timer = window.setInterval(updateShift, 60_000);
    return () => window.clearInterval(timer);
  }, [shiftManuallyEdited]);
  React.useEffect(() => { if (dataLoaded.users && !canView) { toast({ title: "Yetkisiz Erişim", description: "Dolum hattı verilerini görüntüleme yetkiniz bulunmuyor.", variant: "destructive" }); router.replace("/dashboard"); } }, [canView, dataLoaded.users, router, toast]);
  React.useEffect(() => { const params = new URLSearchParams(window.location.search); const requestedWorkOrder = params.get("workOrderId"); const requestedProcess = params.get("process") as FillingLineProcess | null; if (requestedWorkOrder) setSelectedWorkOrderId(requestedWorkOrder); if (requestedProcess && fillingLineProcessConfigs[requestedProcess]) { setProcessType(requestedProcess); setLine(fillingLineForProcess(requestedProcess)); } }, []);

  React.useEffect(() => onSnapshot(collection(db, "fillingLineConfigurations"), snapshot => {
    const configurationMap = new Map<string, FillingLineConfiguration>(Object.keys(fillingLineProcessConfigs).map(process => [process, defaultFillingLineConfiguration(process)]));
    snapshot.docs.forEach(item => {
      const saved = item.data() as FillingLineConfiguration;
      const fallback = defaultFillingLineConfiguration(saved.processType || item.id);
      configurationMap.set(item.id, normalizeConfiguration({ ...fallback, ...saved, processType: saved.processType || item.id, fields: saved.fields?.length ? saved.fields : fallback.fields }));
    });
    setAvailableConfigurations([...configurationMap.values()]);
  }), []);

  React.useEffect(() => {
    const fallback = normalizeConfiguration(defaultFillingLineConfiguration(processType));
    setConfiguration(fallback); setDraftValues(Object.fromEntries(fallback.fields.filter(field => !field.computed).map(field => [field.key, ""]))); setDraftMachineName(""); setEditedRows({});
    return onSnapshot(doc(db, "fillingLineConfigurations", processType), snapshot => {
      if (!snapshot.exists()) return;
      const saved = snapshot.data() as FillingLineConfiguration;
      const next = normalizeConfiguration({ ...fallback, ...saved, fields: saved.fields?.length ? saved.fields : fallback.fields });
      setConfiguration(next); setDraftValues(Object.fromEntries(next.fields.filter(field => !field.computed).map(field => [field.key, ""])));
    });
  }, [processType]);

  React.useEffect(() => {
    if (!canView || !selectedWorkOrderId) { setRecords([]); setLoading(false); return; }
    setLoading(true); setQueryError("");
    const recordsQuery = query(collection(db, "fillingLineRecords"), where("workOrderId", "==", selectedWorkOrderId));
    return onSnapshot(recordsQuery, snapshot => { setRecords(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as FillingLineRecord)).sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""))); setLoading(false); }, error => { setQueryError(errorMessage(error)); setLoading(false); });
  }, [canView, queryRevision, selectedWorkOrderId]);

  const visibleRecords = React.useMemo(() => records.filter(record => record.processType === processType && record.workOrderId === selectedWorkOrderId).map(record => ({ ...record, fieldsSnapshot: record.fieldsSnapshot || configuration.legacyFields || configuration.fields })), [processType, records, selectedWorkOrderId, configuration.legacyFields, configuration.fields]);
  const productionTotal = visibleRecords.reduce((sum, record) => sum + fillingLineValuesTotal(record.fieldsSnapshot || fields, record.values || {}, "production"), 0);
  const scrapTotal = visibleRecords.reduce((sum, record) => sum + fillingLineValuesTotal(record.fieldsSnapshot || fields, record.values || {}, "scrap"), 0);
  const secondQualityTotal = visibleRecords.reduce((sum, record) => sum + fillingLineValuesTotal(record.fieldsSnapshot || fields, record.values || {}, "secondQuality"), 0);
  const packagingSummary = React.useMemo(
    () => isPackagingProcess(processType) ? packagingReportSummary(fields, visibleRecords) : null,
    [fields, processType, visibleRecords],
  );

  const availableLines = React.useMemo(() => [...new Set(availableConfigurations.map(item => item.line))], [availableConfigurations]);
  const processesForLine = React.useMemo(() => availableConfigurations.filter(item => item.line === line), [availableConfigurations, line]);
  const changeLine = (nextLine: FillingLineLine) => { const firstProcess = availableConfigurations.find(item => item.line === nextLine); if (!firstProcess) return; setLine(nextLine); setProcessType(firstProcess.processType); setSelectedWorkOrderId(""); };
  const validateValues = (values: Record<string, string>, machineName = draftMachineName, sourceFields = fields) => { const machine = machines.find(machine => machine.name === machineName); const relevant = machine ? fieldsForMachine(sourceFields, machine) : sourceFields; const missing = relevant.find(field => field.required && !field.computed && !String(values[field.key] || "").trim()); if (missing) { toast({ title: "Eksik bilgi", description: `${missing.label} alanını doldurun.`, variant: "destructive" }); return false; } return true; };
  const productionPayload = (machineName: string, values: Record<string, string>, date: string, shift: string, productionEntryId: string, sourceFields = fields, snapshot?: Machine['metricDefinitions']) => {
    if (!snapshot && metricAlignment.error) throw new Error(metricAlignment.error);
    const current = machines.find(item => item.name === machineName);
    if (!current) throw new Error("Kayıt için geçerli bir makine seçin.");
    const machine = snapshot ? withMetricIds({ ...current, metricDefinitions: snapshot }) : current;
    const fields = fieldsForMachine(sourceFields, machine);
    const unavailable = sourceFields.find(field => field.machineScoped && !field.metricIds?.[machine.id] && field.type === 'number' && !field.computed && String(values[field.key] || '').trim() && parseFillingLineNumber(values[field.key]) !== 0);
    if (unavailable) throw new Error(`${unavailable.label} seçilen makineye ait değil. Değeri temizleyin veya doğru makineyi seçin.`);
    return { machine: machine.name, metrics: buildProductionMetrics(machine, fields, values, shift), metricDefinitionsSnapshot: machine.metricDefinitions, fillingLineTotals: { production: fillingLineValuesTotal(fields, values, 'production'), scrap: fillingLineValuesTotal(fields, values, 'scrap'), bQuality: fillingLineValuesTotal(fields, values, 'secondQuality') }, workOrderId: selectedWorkOrderId, entryDateString: productionTimestamp(date), entryQueryTimestamp: productionQueryTimestamp(date), submissionId: productionEntryId };
  };

  const createRecord = async () => {
    if (!canManage || saveLock.current) return;
    if (!selectedWorkOrder) return toast({ title: "İş emri seçin", description: "Veri girişi için iş emri seçmek zorunludur.", variant: "destructive" });
    if (!draftMachineName) return toast({ title: "Makine seçin", description: "Kaydı eklemeden önce İşlem sütunundan makineyi seçin.", variant: "destructive" });
    if (!importDate(entryDate) || !entryShift.trim()) return toast({ title: "Tarih ve vardiya seçin", variant: "destructive" });
    if (!validateValues(draftValues)) return;
    saveLock.current = true; setSavingId("new");
    const fingerprint = JSON.stringify([selectedWorkOrderId, processType, draftMachineName, entryDate, entryShift, draftValues]);
    if (pendingSubmission.current?.fingerprint !== fingerprint) pendingSubmission.current = { fingerprint, id: doc(collection(db, "fillingLineRecords")).id };
    const recordRef = doc(db, "fillingLineRecords", pendingSubmission.current.id); const productionEntryId = `filling-line-${recordRef.id}`;
    try {
      const now = new Date().toISOString();
      await addProductionEntry({ ...productionPayload(draftMachineName, draftValues, entryDate, entryShift, productionEntryId), fillingLineRecord: { id: recordRef.id, data: { fieldsSnapshot: fieldsForMachine(fields, machines.find(machine => machine.name === draftMachineName)!), metricDefinitionsSnapshot: machines.find(machine => machine.name === draftMachineName)!.metricDefinitions, processType, date: entryDate, shift: entryShift.trim(), workOrderId: selectedWorkOrder.id, workOrderNumber: selectedWorkOrder.id_custom, machineName: draftMachineName, values: draftValues, productionEntryId, syncStatus: "synced", syncError: "", createdAt: now, createdBy: currentUser?.email || "", createdByName: currentUser?.name || "", updatedAt: now, updatedBy: currentUser?.email || "", updatedByName: currentUser?.name || "" } } });
      setDraftValues(Object.fromEntries(fields.filter(field => !field.computed).map(field => [field.key, ""])));
      pendingSubmission.current = null;
      toast({ title: "Satır kaydedildi", description: `${baseConfig.shortLabel} verisi Üretim Girişi ile birlikte kaydedildi.` });
    } catch (error) { toast({ title: "Kayıt eklenemedi", description: errorMessage(error), variant: "destructive" }); }
    finally { saveLock.current = false; setSavingId(null); }
  };

  const updateRowValue = (record: FillingLineRecord, key: string, value: string) => setEditedRows(previous => ({ ...previous, [record.id]: { ...(previous[record.id] || record.values), [key]: value } }));
  const saveRow = async (record: FillingLineRecord) => {
    const values = editedRows[record.id] || record.values; if (!canManage || saveLock.current || !validateValues(values, record.machineName || configuration.productionMachineName || "", record.fieldsSnapshot || configuration.legacyFields || fields)) return;
    const historicalFields = record.fieldsSnapshot || configuration.legacyFields || fields;
    const unsupportedEdit = Object.keys(values).find(key => !historicalFields.some(field => field.key === key) && values[key] !== record.values[key]);
    if (unsupportedEdit) return toast({ title: 'Bu sütun eski kaydın metriklerinde bulunmuyor', description: 'Yeni eklenen metrikler yeni kayıtlarda kullanılabilir.', variant: 'destructive' });
    saveLock.current = true; setSavingId(record.id); const productionEntryId = record.productionEntryId || `filling-line-${record.id}`;
    try {
      const machineName = record.machineName || configuration.productionMachineName || record.values?.machine || "";
      const linked = record.productionEntryId ? await getDoc(doc(db, 'productionEntries', record.productionEntryId)) : null;
      const payload = productionPayload(machineName, values, record.date, record.shift, productionEntryId, record.fieldsSnapshot || configuration.legacyFields || fields, record.metricDefinitionsSnapshot || linked?.data()?.metricDefinitionsSnapshot);
      const fillingLineRecord = { id: record.id, data: { fieldsSnapshot: record.fieldsSnapshot || configuration.legacyFields || fieldsForMachine(fields, machines.find(machine => machine.name === machineName)!), metricDefinitionsSnapshot: payload.metricDefinitionsSnapshot, values, productionEntryId, syncStatus: "synced", syncError: "", updatedAt: new Date().toISOString(), updatedBy: currentUser?.email || "", updatedByName: currentUser?.name || "" } };
      if (record.productionEntryId) await updateProductionEntry(productionEntryId, { metrics: payload.metrics, fillingLineTotals: payload.fillingLineTotals, metricDefinitionsSnapshot: payload.metricDefinitionsSnapshot }, fillingLineRecord);
      else await addProductionEntry({ ...payload, fillingLineRecord: { id: record.id, data: { ...record, ...fillingLineRecord.data } } });
      setEditedRows(previous => { const next = { ...previous }; delete next[record.id]; return next; }); toast({ title: "Satır güncellendi", description: "Bağlı Üretim Girişi kaydı da güncellendi." });
    } catch (error) { await updateDoc(doc(db, "fillingLineRecords", record.id), { syncStatus: "failed", syncError: errorMessage(error) }).catch(() => undefined); toast({ title: "Senkronizasyon tamamlanamadı", description: errorMessage(error), variant: "destructive" }); }
    finally { saveLock.current = false; setSavingId(null); }
  };
  const removeRow = async (record: FillingLineRecord) => {
    if (!canDelete || saveLock.current || !window.confirm(`${record.workOrderNumber} iş emrine ait bu satır ve bağlı Üretim Girişi kaydı silinsin mi?`)) return;
    saveLock.current = true; setSavingId(record.id);
    try { if (record.productionEntryId) await deleteProductionEntry(record.productionEntryId); else await deleteDoc(doc(db, "fillingLineRecords", record.id)); toast({ title: "Satır silindi", description: "Bağlı Üretim Girişi kaydı da kaldırıldı." }); }
    catch (error) { toast({ title: "Satır silinemedi", description: errorMessage(error), variant: "destructive" }); }
    finally { saveLock.current = false; setSavingId(null); }
  };

  const importRows = async (rows: FillingImportRow[], onProgress: (rowNumber: number, error?: string) => void) => {
    if (!canManage || saveLock.current || !selectedWorkOrder) throw new Error("Aktarım için iş emri ve kayıt yetkisi gereklidir.");
    saveLock.current = true;
    setSavingId("import");
    try {
      for (const row of rows) {
        try {
          const fingerprint = JSON.stringify([selectedWorkOrder.id, processType, fillingImportFingerprint(row, fields)]);
          const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(fingerprint));
          const recordId = `excel-${Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, "0")).join("")}`;
          const recordRef = doc(db, "fillingLineRecords", recordId);
          const existing = await getDoc(recordRef);
          if (existing.exists() && existing.data().syncStatus === "synced") {
            const production = await getDoc(doc(db, "productionEntries", existing.data().productionEntryId || `filling-line-${recordId}`));
            if (production.exists()) { onProgress(row.rowNumber); continue; }
          }
          const productionEntryId = `filling-line-${recordId}`;
          const now = new Date().toISOString();
          await addProductionEntry({ ...productionPayload(row.machineName, row.values, row.date, row.shift, productionEntryId), fillingLineRecord: { id: recordId, data: { fieldsSnapshot: fieldsForMachine(fields, machines.find(machine => machine.name === row.machineName)!), metricDefinitionsSnapshot: machines.find(machine => machine.name === row.machineName)!.metricDefinitions, processType, date: row.date, shift: row.shift, workOrderId: selectedWorkOrder.id, workOrderNumber: selectedWorkOrder.id_custom, machineName: row.machineName, values: row.values, productionEntryId, syncStatus: "synced", syncError: "", createdAt: existing.data()?.createdAt || now, createdBy: currentUser?.email || "", createdByName: currentUser?.name || "", updatedAt: now, updatedBy: currentUser?.email || "", updatedByName: currentUser?.name || "" } } });
          onProgress(row.rowNumber);
        } catch (error) { onProgress(row.rowNumber, errorMessage(error)); }
      }
    } finally { saveLock.current = false; setSavingId(null); }
  };

  const exportExcel = async () => {
    if (!visibleRecords.length) return toast({ title: "Aktarılacak kayıt yok" });
    const XLSX = await import("xlsx");
    const rows = visibleRecords.map(record => Object.fromEntries([["Tarih", record.date], ["Vardiya", record.shift], ["İş Emri", record.workOrderNumber], ["Makine", record.machineName || configuration.productionMachineName || record.values?.machine || ""], ...fields.map(field => [field.label, computedFillingLineValue(processType, field, record.values || {}, fields)])]));
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const baseWidths = [{ wch: 12 }, { wch: 10 }, { wch: 14 }, { wch: 20 }, ...fields.map(field => ({ wch: Math.max(12, Math.min(28, Math.round((field.width || 140) / 7))) }))];
    if (packagingSummary) {
      const summaryColumn = fields.length + 5;
      const percentage = (value: number) => value / 100;
      const summaryRows: (string | number)[][] = [
        ["PAKETLEME ÖZETİ", "ADET", "ORAN"],
        ["B KALİTE", packagingSummary.secondQuality, percentage(packagingSummary.secondQualityRate)],
        ["HURDA", packagingSummary.scrap, percentage(packagingSummary.scrapRate)],
        ["A KALİTE", packagingSummary.aQuality, percentage(packagingSummary.aQualityRate)],
        ["ŞAHİT NUMUNE", packagingSummary.witnessSample, percentage(packagingSummary.witnessSampleRate)],
        ["TOPLAM ÜRETİM", packagingSummary.totalProduction, packagingSummary.totalProduction ? 1 : 0],
        [],
        ["B KALİTE DETAYI", "ADET", "ORAN"],
        ...packagingSummary.secondQualityDetails.map(item => [item.label, item.quantity, percentage(item.rate)]),
        [],
        ["HURDA DETAYI", "ADET", "ORAN"],
        ...packagingSummary.scrapDetails.map(item => [item.label, item.quantity, percentage(item.rate)]),
      ];
      XLSX.utils.sheet_add_aoa(worksheet, summaryRows, { origin: { r: 0, c: summaryColumn } });
      for (let row = 1; row < summaryRows.length; row += 1) {
        if (summaryRows[row].length < 3) continue;
        const cell = worksheet[XLSX.utils.encode_cell({ r: row, c: summaryColumn + 2 })];
        if (cell) cell.z = "0.00%";
      }
      worksheet["!cols"] = [...baseWidths, { wch: 3 }, { wch: 30 }, { wch: 14 }, { wch: 12 }];
    } else worksheet["!cols"] = baseWidths;
    const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, worksheet, baseConfig.shortLabel.slice(0, 31)); XLSX.writeFile(workbook, `${selectedWorkOrder?.id_custom}_${baseConfig.shortLabel.replace(/\s/g, "-")}.xlsx`);
  };
  const printRecords = () => {
    if (!visibleRecords.length) return toast({ title: "Yazdırılacak kayıt yok" });
    const printWindow = window.open("", "_blank", "noopener,noreferrer"); if (!printWindow) return toast({ title: "Yazdırma penceresi açılamadı", description: "Tarayıcı açılır pencere iznini kontrol edin.", variant: "destructive" });
    const headers = ["Tarih", "Vardiya", "İş Emri", "Makine", ...fields.map(field => field.label)]; const body = visibleRecords.map(record => `<tr>${[record.date, record.shift, record.workOrderNumber, record.machineName || configuration.productionMachineName || record.values?.machine || "", ...fields.map(field => computedFillingLineValue(processType, field, record.values || {}, fields))].map(value => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`).join("");
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(baseConfig.label)}</title><style>@page{size:landscape;margin:8mm}body{font-family:Arial,sans-serif;color:#111}h1{font-size:16px;margin:0 0 4px}p{font-size:10px;margin:0 0 10px}table{border-collapse:collapse;width:100%;font-size:8px}th,td{border:1px solid #333;padding:3px;text-align:left;white-space:nowrap}th{background:#e5e7eb}</style></head><body><h1>${escapeHtml(baseConfig.label)}</h1><p>İş Emri: ${escapeHtml(selectedWorkOrder?.id_custom)}</p><table><thead><tr>${headers.map(header => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table><script>window.onload=()=>window.print();<\/script></body></html>`); printWindow.document.close();
  };

  return <div className="min-w-0 space-y-4 pb-12">
    <FillingLineExcelImport open={importOpen} onOpenChange={setImportOpen} fields={fields} workOrderNumber={selectedWorkOrder?.id_custom || ""} processName={baseConfig.label} machineNames={entryMachines.map(machine => machine.name)} records={visibleRecords} onImport={importRows} />
    <Dialog open={shiftDialogOpen} onOpenChange={setShiftDialogOpen}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Vardiya Seçenekleri</DialogTitle><DialogDescription>Yeni saat aralığı ekleyin veya eklediklerinizi kaldırın.</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-3"><Field label="Başlangıç"><Input value={newShiftStart} maxLength={5} inputMode="numeric" placeholder="08:00" onChange={event => setNewShiftStart(event.target.value)} /></Field><Field label="Bitiş"><Input value={newShiftEnd} maxLength={5} inputMode="numeric" placeholder="20:00" onChange={event => setNewShiftEnd(event.target.value)} /></Field></div>
        {extraShifts.length > 0 && <div className="max-h-60 space-y-2 overflow-y-auto border-t pt-3"><Label>Eklenen Vardiyalar</Label>{extraShifts.map(shift => <div key={shift} className="flex items-center justify-between rounded-lg border px-3 py-1"><span className="text-sm font-medium tabular-nums">{shift}</span><Button type="button" variant="ghost" size="icon" className="h-10 w-10 text-destructive" title={`${shift} vardiyasını sil`} aria-label={`${shift} vardiyasını sil`} onClick={() => removeShift(shift)}><Trash2 className="h-4 w-4" /></Button></div>)}</div>}
        <DialogFooter><Button variant="outline" onClick={() => setShiftDialogOpen(false)}>Vazgeç</Button><Button onClick={addShift}>Ekle</Button></DialogFooter>
      </DialogContent>
    </Dialog>
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-bold tracking-tight sm:text-2xl">Dolum Hattı Veri Girişi</h1><div className="flex flex-wrap gap-2">{canConfigure && <Button type="button" variant="outline" className="h-10" onClick={() => setSettingsOpen(true)}><Settings2 className="mr-2 h-4 w-4" />Tablo Yapılandırması</Button>}<Button type="button" variant="outline" className="h-10" disabled={!visibleRecords.length} onClick={printRecords}><Printer className="mr-2 h-4 w-4" />Yazdır</Button><Badge variant="outline" className="h-10 px-3"><FileSpreadsheet className="mr-2 h-4 w-4" />{visibleRecords.length} kayıt</Badge></div></div>
    <Card className="overflow-hidden border-slate-200 shadow-sm"><CardContent className="space-y-4 p-3 sm:p-4"><div className="flex flex-col gap-3 border-b pb-4 lg:flex-row lg:items-center"><div className="flex w-fit items-center gap-1 rounded-xl bg-slate-100 p-1"><Factory className="mx-2 h-4 w-4 text-slate-500" />{availableLines.map(item => <button key={item} type="button" className={cn("min-w-24 rounded-lg px-4 py-2 text-sm font-bold transition-all", line === item ? "bg-white text-blue-700 shadow-sm ring-1 ring-slate-200" : "text-slate-600 hover:bg-white/70 hover:text-slate-900")} onClick={() => changeLine(item)}>{item}</button>)}</div><div className="flex min-w-0 gap-1 overflow-x-auto rounded-xl border bg-background p-1">{processesForLine.map(process => <button key={process.processType} type="button" className={cn("shrink-0 rounded-lg px-4 py-2 text-sm font-semibold transition-colors", processType === process.processType ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950")} onClick={() => setProcessType(process.processType)}>{process.shortLabel}</button>)}</div></div><div className="max-w-xl"><Field label="İş Emri *"><Select value={selectedWorkOrderId} onValueChange={setSelectedWorkOrderId}><SelectTrigger className={cn("h-11", !selectedWorkOrderId && "border-amber-500")}><SelectValue placeholder="İş emri seçin" /></SelectTrigger><SelectContent>{fillingWorkOrders.map(order => <SelectItem key={order.id} value={order.id}>{order.id_custom} · {order.description || order.urun || order.hat}</SelectItem>)}</SelectContent></Select></Field></div></CardContent></Card>
    {!selectedWorkOrderId ? <Card className="border-dashed"><CardContent className="flex min-h-52 flex-col items-center justify-center text-center"><FileSpreadsheet className="h-10 w-10 text-muted-foreground" /><h2 className="mt-3 font-semibold">İş emri seçin</h2><p className="mt-1 text-sm text-muted-foreground">Kayıt girişi ve geçmiş veriler iş emri seçildikten sonra açılır.</p></CardContent></Card> : <><div className="grid gap-3 xl:grid-cols-[1fr_340px]"><div className="grid gap-3 sm:grid-cols-2"><SummaryCard label="Kayıt" value={numberFormat.format(visibleRecords.length)} /><SummaryCard label="Üretim / Paketleme" value={numberFormat.format(productionTotal)} tone="blue" /><SummaryCard label="Hurda" value={numberFormat.format(scrapTotal)} tone="red" /><SummaryCard label="B Kalite" value={numberFormat.format(secondQualityTotal)} tone="amber" /></div><ProductionDistribution production={productionTotal} scrap={scrapTotal} bQuality={secondQualityTotal} witness={packagingSummary?.witnessSample || 0} packaging={!!packagingSummary} /></div>{packagingSummary && <PackagingSummary summary={packagingSummary} />}<RecordGrid baseConfig={baseConfig} fields={fields} processType={processType} records={visibleRecords} draftValues={draftValues} setDraftValues={setDraftValues} draftMachineName={draftMachineName} setDraftMachineName={setDraftMachineName} entryMachines={entryMachines} editedRows={editedRows} loading={loading} queryError={queryError} savingId={savingId} entryDate={entryDate} entryShift={entryShift} setEntryDate={setEntryDate} setEntryShift={value => { setEntryShift(value); setShiftManuallyEdited(true); }} shiftOptions={shiftOptions} onShiftSettings={() => setShiftDialogOpen(true)} onImport={() => setImportOpen(true)} workOrderNumber={selectedWorkOrder?.id_custom || ""} canManage={canManage} canDelete={canDelete} onCreate={createRecord} onEdit={updateRowValue} onSave={saveRow} onDelete={removeRow} onRetry={() => setQueryRevision(previous => previous + 1)} onExport={exportExcel} /></>}
    <ColumnSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} configuration={configuration} configurations={availableConfigurations} departments={departments.map(item => item.name)} currentUserEmail={currentUser?.email || ""} onSaved={next => { setConfiguration(next); setLine(next.line); setProcessType(next.processType); }} />
  </div>;
}

type GridProps = { baseConfig: { label: string; description: string }; fields: FillingLineField[]; processType: FillingLineProcess; records: FillingLineRecord[]; draftValues: Record<string, string>; setDraftValues: React.Dispatch<React.SetStateAction<Record<string, string>>>; draftMachineName: string; setDraftMachineName: (value: string) => void; entryMachines: Machine[]; editedRows: Record<string, Record<string, string>>; loading: boolean; queryError: string; savingId: string | null; entryDate: string; entryShift: string; setEntryDate: (value: string) => void; setEntryShift: (value: string) => void; shiftOptions: string[]; onShiftSettings: () => void; onImport: () => void; workOrderNumber: string; canManage: boolean; canDelete: boolean; onCreate: () => void; onEdit: (record: FillingLineRecord, key: string, value: string) => void; onSave: (record: FillingLineRecord) => void; onDelete: (record: FillingLineRecord) => void; onRetry: () => void; onExport: () => void };
function RecordGrid({ baseConfig, fields, processType, records, draftValues, setDraftValues, draftMachineName, setDraftMachineName, entryMachines, editedRows, loading, queryError, savingId, entryDate, entryShift, setEntryDate, setEntryShift, shiftOptions, onShiftSettings, onImport, workOrderNumber, canManage, canDelete, onCreate, onEdit, onSave, onDelete, onRetry, onExport }: GridProps) {
  return <Card className="min-w-0 overflow-hidden"><CardHeader className="border-b p-3 sm:p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><CardTitle className="text-base">{baseConfig.label}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{baseConfig.description}</p></div><div className="flex items-center gap-2">{loading && <span className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Kayıtlar yükleniyor</span>}{canManage && <Button type="button" variant="outline" size="sm" disabled={!!savingId || loading || !!queryError} onClick={onImport}><Upload className="mr-2 h-4 w-4" />Excel’den Aktar</Button>}<Button type="button" variant="outline" size="sm" disabled={!records.length} onClick={onExport}><FileDown className="mr-2 h-4 w-4" />Bu Tabloyu Excel'e Aktar</Button></div></div></CardHeader><CardContent className="p-0">{queryError && <div className="m-3 flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"><span>Kayıtlar yüklenemedi: {queryError}</span><Button variant="outline" size="sm" onClick={onRetry}><RefreshCw className="mr-2 h-4 w-4" />Yeniden Dene</Button></div>}<div className="max-h-[68dvh] min-h-56 overflow-auto overscroll-contain"><table className="w-max min-w-full border-separate border-spacing-0 text-xs"><thead className="sticky top-0 z-20 bg-muted"><tr><th className="sticky left-0 z-30 w-[190px] min-w-[190px] border-b border-r bg-muted px-2 py-2 text-left">İşlem / Makine</th><th className="min-w-[155px] border-b border-r px-2 py-2 text-left">Tarih</th><th className="min-w-[210px] border-b border-r px-2 py-2 text-left">Vardiya</th><th className="w-[120px] border-b border-r px-2 py-2 text-left">İş Emri</th>{fields.map(field => <th key={field.key} style={{ width: field.width, minWidth: field.width }} className={cn("border-b border-r px-2 py-2 text-left leading-tight", field.group === "scrap" && "bg-red-50 text-red-800", field.group === "secondQuality" && "bg-amber-50 text-amber-800", field.group === "production" && "bg-blue-50 text-blue-800")}>{field.label}{field.required && <span className="text-red-500"> *</span>}</th>)}</tr></thead><tbody>{canManage && <tr className="bg-blue-50/60"><td className="sticky left-0 z-10 space-y-1 border-b border-r bg-blue-50 p-1"><Select value={draftMachineName} onValueChange={setDraftMachineName}><SelectTrigger className="h-9 bg-background"><SelectValue placeholder="Makine seçin" /></SelectTrigger><SelectContent>{entryMachines.map(machine => <SelectItem key={machine.id} value={machine.name}>{machine.name}</SelectItem>)}</SelectContent></Select><Button type="button" size="sm" className="h-9 w-full px-2" disabled={!!savingId || !draftMachineName} onClick={onCreate}>{savingId === "new" ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Plus className="mr-1 h-4 w-4" />Ekle</>}</Button></td><td className="border-b border-r p-1"><Input type="date" aria-label="Yeni kayıt tarihi" className="h-10 min-w-[150px] bg-background" value={entryDate} disabled={!!savingId} onChange={event => setEntryDate(event.target.value)} /></td><td className="border-b border-r p-1"><div className="flex gap-1"><Select value={entryShift} disabled={!!savingId} onValueChange={setEntryShift}><SelectTrigger aria-label="Yeni kayıt vardiyası" className="h-10 min-w-[155px] bg-background"><SelectValue /></SelectTrigger><SelectContent>{shiftOptions.map(shift => <SelectItem key={shift} value={shift}>{shift}</SelectItem>)}</SelectContent></Select><Button type="button" size="icon" variant="outline" disabled={!!savingId} className="h-10 w-10 shrink-0" aria-label="Vardiya seçeneklerini düzenle" onClick={onShiftSettings}><Plus className="h-4 w-4" /></Button></div></td><td className="border-b border-r px-2 font-semibold">{workOrderNumber}</td>{fields.map(field => <EditableCell key={field.key} field={field} allFields={fields} processType={processType} values={draftValues} disabled={field.computed || !!savingId || (!!field.machineScoped && !field.metricIds?.[entryMachines.find(machine => machine.name === draftMachineName)?.id || ""])} onChange={value => setDraftValues(previous => ({ ...previous, [field.key]: value }))} />)}</tr>}{!loading && records.length === 0 && <tr><td colSpan={fields.length + 4} className="h-36 text-center text-sm text-muted-foreground">Seçilen iş emrine ait kayıt bulunamadı.</td></tr>}{records.map(record => { const values = editedRows[record.id] || record.values || {}; const dirty = !!editedRows[record.id]; return <tr key={record.id} className={cn("odd:bg-background even:bg-muted/20", record.syncStatus === "failed" && "bg-red-50")}><td className="sticky left-0 z-10 border-b border-r bg-inherit p-1"><div className="mb-1 truncate px-1 text-[11px] font-semibold" title={record.machineName || record.values?.machine || ""}>{record.machineName || record.values?.machine || "Makine bilgisi yok"}</div><div className="flex gap-1">{canManage && <Button type="button" size="icon" variant={dirty || record.syncStatus === "failed" ? "default" : "ghost"} className="h-8 w-8" disabled={(!dirty && record.syncStatus !== "failed") || !!savingId} title={record.syncStatus === "failed" ? "Üretim Girişi bağlantısını yeniden dene" : "Değişiklikleri kaydet"} onClick={() => onSave(record)}>{savingId === record.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : dirty || record.syncStatus === "failed" ? <Save className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5 text-emerald-600" />}</Button>}{canDelete && <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-destructive" disabled={!!savingId} title="Satırı sil" onClick={() => onDelete(record)}><Trash2 className="h-3.5 w-3.5" /></Button>}</div></td><td className="border-b border-r px-2 font-mono">{record.date}</td><td className="border-b border-r px-2">{record.shift || "—"}</td><td className="border-b border-r px-2 font-semibold">{record.workOrderNumber}</td>{fields.map(field => <EditableCell key={field.key} field={record.fieldsSnapshot?.find(item => item.key === field.key) || field} allFields={record.fieldsSnapshot || fields} processType={processType} values={values} disabled={!canManage || field.computed || !!savingId || (!!field.machineScoped && !field.metricIds?.[entryMachines.find(machine => machine.name === record.machineName)?.id || ""])} onChange={value => onEdit(record, field.key, value)} />)}</tr>; })}</tbody></table></div></CardContent></Card>;
}

function ProductionDistribution({ production, scrap, bQuality, witness, packaging }: { production: number; scrap: number; bQuality: number; witness: number; packaging: boolean }) {
  const data = [
    { name: packaging ? "A Kalite" : "Üretim", value: production, color: "#2563eb" },
    { name: "Hurda", value: scrap, color: "#dc2626" },
    { name: "B Kalite", value: bQuality, color: "#d97706" },
    ...(packaging ? [{ name: "Şahit Numune", value: witness, color: "#7c3aed" }] : []),
  ];
  const total = data.reduce((sum, item) => sum + item.value, 0);
  return <Card><CardHeader className="px-4 pb-1 pt-3"><CardTitle className="text-sm">Üretim Dağılımı</CardTitle></CardHeader><CardContent className="flex items-center gap-2 p-3"><div className="h-40 w-40 shrink-0" role="img" aria-label={data.map(item => `${item.name}: ${numberFormat.format(item.value)}`).join(', ')}>{total > 0 ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.filter(item => item.value > 0)} dataKey="value" nameKey="name" innerRadius={42} outerRadius={65} paddingAngle={1} isAnimationActive={false}>{data.filter(item => item.value > 0).map(item => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip formatter={(value: number) => [numberFormat.format(value), "Adet"]} /></PieChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center text-xs text-muted-foreground">Kayıt bulunmuyor</div>}</div><div className="min-w-0 flex-1 space-y-2">{data.map(item => <div key={item.name} className="text-xs"><div className="flex items-center gap-1.5"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />{item.name}</div><div className="mt-0.5 font-semibold tabular-nums">{numberFormat.format(item.value)} <span className="font-normal text-muted-foreground">· %{(total ? item.value / total * 100 : 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 })}</span></div></div>)}</div></CardContent></Card>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="min-w-0 space-y-1.5"><Label className="text-xs">{label}</Label>{children}</div>; }
function SummaryCard({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "blue" | "red" | "amber" }) { return <Card className={cn(tone === "blue" && "border-blue-200", tone === "red" && "border-red-200", tone === "amber" && "border-amber-200")}><CardContent className="p-4"><div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</div><div className={cn("mt-1 text-2xl font-bold tabular-nums", tone === "blue" && "text-blue-700", tone === "red" && "text-red-700", tone === "amber" && "text-amber-700")}>{value}</div></CardContent></Card>; }
const percentageFormat = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function PackagingSummary({ summary }: { summary: PackagingReportSummary }) {
  const totals = [
    { label: "B Kalite", value: summary.secondQuality, rate: summary.secondQualityRate, tone: "text-amber-700" },
    { label: "Hurda", value: summary.scrap, rate: summary.scrapRate, tone: "text-red-700" },
    { label: "A Kalite", value: summary.aQuality, rate: summary.aQualityRate, tone: "text-emerald-700" },
    { label: "Şahit Numune", value: summary.witnessSample, rate: summary.witnessSampleRate, tone: "text-violet-700" },
    { label: "Toplam Üretim", value: summary.totalProduction, rate: summary.totalProduction ? 100 : 0, tone: "text-blue-700" },
  ];
  const detailTable = (title: string, details: PackagingReportSummary["scrapDetails"], tone: string) => <div className="overflow-hidden rounded-lg border"><div className={cn("border-b px-3 py-2 text-sm font-bold", tone)}>{title}</div><table className="w-full text-sm"><thead className="bg-muted/60 text-xs uppercase text-muted-foreground"><tr><th className="px-3 py-2 text-left">Kontrol sonucu</th><th className="px-3 py-2 text-right">Adet</th><th className="px-3 py-2 text-right">Oran</th></tr></thead><tbody>{details.map(item => <tr key={item.key} className="border-t"><td className="px-3 py-2">{item.label}</td><td className="px-3 py-2 text-right font-semibold tabular-nums">{numberFormat.format(item.quantity)}</td><td className="px-3 py-2 text-right tabular-nums text-muted-foreground">%{percentageFormat.format(item.rate)}</td></tr>)}</tbody></table></div>;
  return <Card><CardHeader className="border-b p-4"><CardTitle className="text-base">Paketleme Sonuçları</CardTitle></CardHeader><CardContent className="space-y-4 p-4"><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">{totals.map(item => <div key={item.label} className="rounded-lg border bg-muted/20 p-3"><div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{item.label}</div><div className={cn("mt-1 text-xl font-bold tabular-nums", item.tone)}>{numberFormat.format(item.value)}</div><div className="text-xs tabular-nums text-muted-foreground">%{percentageFormat.format(item.rate)}</div></div>)}</div><div className="grid gap-4 xl:grid-cols-2">{detailTable("B Kalite", summary.secondQualityDetails, "bg-amber-50 text-amber-900")}{detailTable("Hurda", summary.scrapDetails, "bg-red-50 text-red-900")}</div></CardContent></Card>;
}
function EditableCell({ field, allFields, processType, values, disabled, onChange }: { field: FillingLineField; allFields: FillingLineField[]; processType: FillingLineProcess; values: Record<string, string>; disabled: boolean; onChange: (value: string) => void }) { const value = computedFillingLineValue(processType, field, values, allFields); if (field.computed) return <td className="border-b border-r bg-muted/50 px-2 text-right font-bold tabular-nums">{value ? numberFormat.format(parseNumericValue(value)) : "—"}</td>; return <td className="border-b border-r p-0"><Input aria-label={field.label} disabled={disabled} inputMode={field.type === "number" ? "numeric" : "text"} autoComplete="off" value={values[field.key] || ""} onChange={event => onChange(event.target.value)} className={cn("h-10 rounded-none border-0 bg-transparent px-2 text-xs shadow-none focus-visible:ring-inset", field.type === "number" && "text-right font-mono tabular-nums")} /></td>; }

function ColumnSettingsDialog({ open, onOpenChange, configuration, configurations, departments, currentUserEmail, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; configuration: FillingLineConfiguration; configurations: FillingLineConfiguration[]; departments: string[]; currentUserEmail: string; onSaved: (configuration: FillingLineConfiguration) => void }) {
  const { toast } = useToast();
  const { machines, hasPermission } = useStore();
  const [fields, setFields] = React.useState<FillingLineField[]>(configuration.fields);
  const [lineName, setLineName] = React.useState(configuration.line);
  const [processName, setProcessName] = React.useState(configuration.processName);
  const [description, setDescription] = React.useState(configuration.description || "");
  const [departmentName, setDepartmentName] = React.useState(configuration.departmentName || "");
  const [editingProcessId, setEditingProcessId] = React.useState(configuration.processType);
  const [isNew, setIsNew] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const linkedMachines = React.useMemo(() => machines.filter(machine => machine.department === departmentName), [machines, departmentName]);
  const metricOptions = React.useMemo(() => [...new Map(linkedMachines.flatMap(machine => machine.metricDefinitions.map(definition => [definition.name, { ...definition, label: metricDisplayName(definition, isPackagingMachine(machine)) }] as const))).values()], [linkedMachines]);

  const loadConfiguration = React.useCallback((source: FillingLineConfiguration) => {
    setFields(source.fields.map(field => ({ ...field })));
    setLineName(source.line);
    setProcessName(source.processName);
    setDescription(source.description || "");
    setDepartmentName(source.departmentName || "");
    setEditingProcessId(source.processType);
    setIsNew(false);
  }, []);

  React.useEffect(() => { if (open) loadConfiguration(configuration); }, [configuration, loadConfiguration, open]);
  const updateField = (index: number, updates: Partial<FillingLineField>) => {
    try {
      const next = { ...fields[index], ...updates };
      const aligned = updates.metricName ? alignFieldsToMachines([next], linkedMachines)[0] : next;
      setFields(previous => previous.map((field, fieldIndex) => fieldIndex === index ? aligned : field));
    } catch (error) { toast({ title: 'Metrik bağlantısı kurulamadı', description: errorMessage(error), variant: 'destructive' }); }
  };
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
    setEditingProcessId(processId);
    setIsNew(true);
  };
  const save = async () => {
    if (!lineName.trim() || !processName.trim()) return toast({ title: "Hat ve bölüm adı zorunludur", variant: "destructive" });
    if (!departmentName) return toast({ title: "ERP bölümü seçin", variant: "destructive" });
    if (!linkedMachines.length) return toast({ title: "Seçilen bölümde makine bulunamadı", description: "Önce Makineler sayfasından bu bölüme makine ekleyin.", variant: "destructive" });
    if (fields.some(field => !field.label.trim())) return toast({ title: "Boş sütun adı var", variant: "destructive" });
    if (fields.some(field => field.metricName && !metricOptions.some(metric => metricIdentity(metric.name) === metricIdentity(field.metricName!)))) return toast({ title: 'Makine metriği bulunamadı', description: 'Seçili ERP bölümünden bir metrik seçin.', variant: 'destructive' });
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
        productionMachineName: configuration.productionMachineName || "",
        updatedAt: now,
        updatedBy: currentUserEmail,
      };
      let saved = next;
      await runTransaction(db, async transaction => {
        const machineRefs = linkedMachines.map(machine => doc(db, 'machines', machine.id));
        const snapshots = await Promise.all(machineRefs.map(ref => transaction.get(ref)));
        const existingConfig = await transaction.get(doc(db, 'fillingLineConfigurations', editingProcessId));
        const otherConfigurations = configurations.filter(item => item.processType !== editingProcessId && item.departmentName === departmentName);
        const otherRefs = otherConfigurations.map(item => doc(db, 'fillingLineConfigurations', item.processType));
        const otherSnapshots = await Promise.all(otherRefs.map(ref => transaction.get(ref)));
        if (!isNew && existingConfig.data()?.updatedAt !== configuration.updatedAt) throw new Error('Tablo yapılandırması başka bir işlemde değişti. Kapatıp yeniden açın.');
        const completedMachines: Machine[] = [];
        const changes = snapshots.map((snapshot, index) => {
          if (!snapshot.exists() || snapshot.data().department !== departmentName) throw new Error('Bağlı makine değişti. Yenileyip tekrar deneyin.');
          const machine = withMetricIds({ ...snapshot.data(), id: linkedMachines[index].id } as Machine);
          const completed = withMetricIds(completeFillingMachineMetrics(machine, next.fields));
          completedMachines.push(completed);
          const changed = JSON.stringify(machine.metricDefinitions) !== JSON.stringify(completed.metricDefinitions);
          if (changed && !hasPermission('edit_machine')) throw new Error('Eksik metrikler var. Makine düzenleme yetkisi olan bir kullanıcı tablo yapılandırmasını kaydetmelidir.');
          return changed ? completed.metricDefinitions : null;
        });
        if (!isNew && lineName.trim() !== configuration.line) {
          configurations.filter(item => item.line === configuration.line).forEach(item => transaction.set(doc(db, 'fillingLineConfigurations', item.processType), { line: lineName.trim(), updatedAt: now, updatedBy: currentUserEmail }, { merge: true }));
        }
        saved = { ...next, fields: alignFieldsToMachines(next.fields, completedMachines), legacyFields: existingConfig.data()?.legacyFields || existingConfig.data()?.fields || next.fields };
        const otherUpdates = otherSnapshots.map((snapshot, index) => {
          const source = snapshot.exists() ? snapshot.data() as FillingLineConfiguration : otherConfigurations[index];
          if (source.departmentName !== departmentName) throw new Error('Bağlı tablo bölümü değişti. Yenileyin.');
          return { ...source, ...(!isNew && source.line === configuration.line ? { line: lineName.trim() } : {}), fields: alignFieldsToMachines(source.fields, completedMachines), legacyFields: source.legacyFields || source.fields, updatedAt: now, updatedBy: currentUserEmail };
        });
        transaction.set(doc(db, 'fillingLineConfigurations', editingProcessId), removeUndefinedFields(saved), { merge: true });
        otherUpdates.forEach((item, index) => transaction.set(otherRefs[index], removeUndefinedFields(item), { merge: true }));
        changes.forEach((definitions, index) => { if (definitions) transaction.update(machineRefs[index], { metricDefinitions: definitions, metricSchemaRevision: (snapshots[index].data()?.metricSchemaRevision || 0) + 1 }); });
      });
      onSaved(saved);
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
          <div><DialogTitle>{isNew ? "Yeni Hat / Bölüm" : "Tablo Yapılandırması"}</DialogTitle><DialogDescription>Hat, bölüm, ERP bölüm bağlantısı ve tablo sütunlarını yönetin.</DialogDescription></div>
          <Button type="button" variant="outline" size="sm" onClick={startNew}><Plus className="mr-2 h-4 w-4" />Yeni Hat / Bölüm Ekle</Button>
        </div>
      </DialogHeader>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Hat Adı *"><Input value={lineName} onChange={event => setLineName(event.target.value)} placeholder="Örn. 9mm Hattı" /></Field>
          <Field label="Bölüm / Süreç Adı *"><Input value={processName} onChange={event => setProcessName(event.target.value)} placeholder="Örn. Dolum" /></Field>
          <Field label="ERP Bölümü *"><Select value={departmentName} onValueChange={setDepartmentName}><SelectTrigger><SelectValue placeholder="Bölüm seçin" /></SelectTrigger><SelectContent>{departments.map(department => <SelectItem key={department} value={department}>{department}</SelectItem>)}</SelectContent></Select></Field>
        </div>
        <Field label="Açıklama"><Input value={description} onChange={event => setDescription(event.target.value)} placeholder="Bu bölümde tutulacak verilerin kısa açıklaması" /></Field>
        <div className="space-y-2">
          <div className="text-sm font-semibold">Tablo Sütunları</div>
          {fields.map((field, index) => <div key={field.key} className="grid items-end gap-2 rounded-lg border p-2 md:grid-cols-[1.2fr_1.2fr_100px_130px_90px_auto]">
            <Field label="Sütun Adı"><Input value={field.label} disabled={!!field.metricName || Object.keys(field.metricIds || {}).length > 0} onChange={event => updateField(index, { label: event.target.value })} /></Field>
            <Field label="Makine Metriği"><Select value={field.metricName || '__auto__'} onValueChange={value => updateField(index, { metricName: value === '__auto__' ? '' : value, metricIds: {}, machineScoped: false })}><SelectTrigger><SelectValue placeholder="Otomatik" /></SelectTrigger><SelectContent><SelectItem value="__auto__">{field.key === 'secondQualityTotal' ? 'B Kalite · otomatik' : 'Otomatik eşleştirme'}</SelectItem>{metricOptions.filter(metric => isFillingMetricCompatible(field, metric)).map(metric => <SelectItem key={metric.name} value={metric.name}>{metric.label}{(metric.unitMultiplier || 1) > 1 ? ` · ×${metric.unitMultiplier}` : ''}</SelectItem>)}{field.metricName && !metricOptions.some(metric => metric.name === field.metricName) && <SelectItem value={field.metricName}>{field.metricName} · bulunamadı</SelectItem>}</SelectContent></Select></Field>
            <Field label="Veri Tipi"><Select value={field.type || "text"} disabled={field.computed || !!field.metricName || Object.keys(field.metricIds || {}).length > 0} onValueChange={value => updateField(index, { type: value as "text" | "number" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="text">Metin</SelectItem><SelectItem value="number">Sayı</SelectItem></SelectContent></Select></Field>
            <Field label="Toplam Grubu"><Select value={field.group || "none"} disabled={field.computed || !!field.metricName || Object.keys(field.metricIds || {}).length > 0} onValueChange={value => updateField(index, { group: value === "none" ? undefined : value as FillingLineField["group"] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Toplama</SelectItem><SelectItem value="production">Üretim</SelectItem><SelectItem value="scrap">Hurda</SelectItem><SelectItem value="secondQuality">B Kalite</SelectItem></SelectContent></Select></Field>
            <label className="flex h-10 items-center gap-2 rounded-md border px-2 text-xs"><Switch checked={!!field.required} disabled={field.computed || !!field.metricName || Object.keys(field.metricIds || {}).length > 0} onCheckedChange={checked => updateField(index, { required: checked })} />Zorunlu</label>
            <div className="flex"><Button size="icon" variant="ghost" disabled={index === 0} onClick={() => moveField(index, -1)}><ArrowUp className="h-4 w-4" /></Button><Button size="icon" variant="ghost" disabled={index === fields.length - 1} onClick={() => moveField(index, 1)}><ArrowDown className="h-4 w-4" /></Button><Button size="icon" variant="ghost" className="text-destructive" onClick={() => setFields(previous => previous.filter((_, fieldIndex) => fieldIndex !== index))}><Trash2 className="h-4 w-4" /></Button></div>
          </div>)}
        </div>
        <Button type="button" variant="outline" onClick={addField}><Plus className="mr-2 h-4 w-4" />Sütun Ekle</Button>
      </div>
      <DialogFooter className="shrink-0 border-t bg-background p-4"><Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button><Button onClick={save} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kaydet</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
