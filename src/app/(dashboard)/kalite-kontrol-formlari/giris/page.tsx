"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { collection, doc, getDocs, query, setDoc, where } from "firebase/firestore";
import { CheckCircle2, ClipboardCheck, FileText, Loader2, Save } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { QualityControlGrid } from "@/components/quality-control-grid";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/firebase/config";
import { type QCMeasurements, type QCRecord, type QCTemplate, QC_SHIFTS, compareQCTemplates, isMasterParameter, localDateValue, mergeMeasurements, normalizeMeasurementValue, normalizeTemplate, qcRecordId, recordStats, shiftHours } from "@/lib/quality-control";
import { assignQCInspector, autofillQCMeasurements } from "@/lib/quality-control-entry";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Beklenmeyen bir hata oluştu.";

export default function QualityControlDataEntry() {
  const { currentUser, hasPermission, dataLoaded, fetchUsers } = useStore();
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
  const [recordReady, setRecordReady] = React.useState(false);
  const saveLock = React.useRef(false);

  const canEnter = hasPermission("add_qc_record");
  const activeTemplate = React.useMemo(() => templates.find(item => item.id === selectedTemplateId) || null, [templates, selectedTemplateId]);
  const hours = React.useMemo(() => shiftHours(activeTemplate, selectedShift), [activeTemplate, selectedShift]);
  const stats = React.useMemo(() => activeTemplate ? recordStats(activeTemplate, hours, measurements) : { expected: 0, filled: 0, missing: 0, nonconforming: 0, nonconformingParameterIds: [], completionRate: 0 }, [activeTemplate, hours, measurements]);
  const editable = canEnter && recordReady && !loading && !saving;

  React.useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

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
      setRecordReady(false);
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
        setRecordReady(true);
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
    if (saveLock.current || loading) return;
    if (dirty && !window.confirm("Kaydedilmemiş değişiklikler var. Yine de başka forma geçilsin mi?")) return;
    setDirty(false);
    setRecordReady(false);
    change();
  };

  const updateMeasurement = (hour: string, parameterId: string, field: "min" | "max", value: string) => {
    if (!editable || !hours.includes(hour)) return;
    setMeasurements(previous => ({ ...previous, [hour]: { ...previous[hour], [parameterId]: { ...previous[hour]?.[parameterId], [field]: normalizeMeasurementValue(value) } } }));
    setDirty(true);
  };

  const setMasterValue = (hour: string, parameterId: string, value: "OK" | "REJ" | "") => {
    if (!editable || !hours.includes(hour)) return;
    setMeasurements(previous => ({ ...previous, [hour]: { ...previous[hour], [parameterId]: { min: value, max: value } } }));
    setDirty(true);
  };

  const assignInspector = (hour: string) => {
    if (!editable || !activeTemplate || !hours.includes(hour)) return;
    try {
      const nextInspectors = assignQCInspector(inspectors, hour, currentUser?.name || currentUser?.email || "");
      setActiveHour(hour);
      setInspectors(nextInspectors);
      setDirty(true);
      toast({ title: `${hour} · Kontrol eden`, description: nextInspectors[hour] });
    } catch (error) {
      toast({ title: "Kontrol eden atanamadı", description: errorMessage(error), variant: "destructive" });
    }
  };

  const autofillMeasurements = (hour: string) => {
    if (!editable || !activeTemplate || !hours.includes(hour)) return;
    try {
      const generated = autofillQCMeasurements(activeTemplate, measurements, hour);
      setActiveHour(hour);
      setMeasurements(generated.measurements);
      setDirty(true);
      const actions = [
        generated.generatedMeasurements ? `${generated.generatedMeasurements} ölçüm yenilendi` : "",
        generated.confirmedMasters ? `${generated.confirmedMasters} mastar OK işaretlendi` : "",
      ].filter(Boolean);
      toast({ title: `${hour} · Otomatik doldurma`, description: actions.join(" · ") || "Korunması gereken uygunsuz değerler değiştirilmedi." });
    } catch (error) {
      toast({ title: "Değerler doldurulamadı", description: errorMessage(error), variant: "destructive" });
    }
  };

  const updateNote = (parameterId: string, note: string) => {
    if (!editable) return;
    setParamNotes(previous => ({ ...previous, [parameterId]: note }));
    setDirty(true);
  };

  const saveRecord = async (status: "Taslak" | "Tamamlandı") => {
    if (!activeTemplate || !editable || saveLock.current) return;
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
        const missingHour = hours.find(hour => recordStats(activeTemplate, [hour], measurements).missing > 0);
        if (missingHour) setActiveHour(missingHour);
        return;
      }
      const missingInspector = hours.find(hour => !inspectors[hour]?.trim());
      if (missingInspector) {
        toast({ title: "Kontrol eden personel eksik", description: `${missingInspector} başlığındaki kontrol eden simgesine dokunun.`, variant: "destructive" });
        setActiveHour(missingInspector);
        return;
      }
    }

    saveLock.current = true;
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
    } finally { saveLock.current = false; setSaving(null); }
  };

  if (loading && !activeTemplate) return <div className="flex min-h-[55vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;

  return (
    <div className="min-w-0 space-y-4 pb-40 sm:pb-28">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Kalite Veri Girişi</h1>
        <Button asChild variant="outline" className="min-h-11"><Link href="/kalite-kontrol-formlari/kayitlar"><FileText className="mr-2 h-4 w-4" />Form Kayıtları</Link></Button>
      </div>

      {templates.length === 0 ? (
        <Card className="border-dashed"><CardContent className="flex min-h-64 flex-col items-center justify-center text-center">
          <ClipboardCheck className="h-10 w-10 text-muted-foreground" /><h2 className="mt-3 font-semibold">Aktif kalite şablonu bulunmuyor</h2>
          {hasPermission("qc_define_template") && <Button asChild className="mt-4"><Link href="/kalite-kontrol-formlari/tanimlama">Şablon Tanımlama</Link></Button>}
        </CardContent></Card>
      ) : <>
        <Card className="shadow-sm"><CardContent className="space-y-3 p-3 sm:p-4">
          <Field label="Form">
            <div role="group" aria-label="Form seçimi" className="flex gap-2 overflow-x-auto pb-1 xl:flex-wrap xl:overflow-visible">
              {templates.map(template => <Button key={template.id} type="button" aria-pressed={template.id === selectedTemplateId} variant={template.id === selectedTemplateId ? "default" : "outline"} disabled={loading || !!saving} className="h-11 shrink-0 px-3 text-left leading-snug" onClick={() => { if (template.id !== selectedTemplateId) confirmContextChange(() => setSelectedTemplateId(template.id)); }}>{template.name}</Button>)}
            </div>
          </Field>
          <div className="grid grid-cols-[minmax(130px,1fr)_minmax(0,1fr)] gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
            <Field label="Tarih"><Input aria-label="Kontrol tarihi" type="date" className="h-11 min-w-0 px-2 text-base" disabled={loading || !!saving} value={selectedDate} onChange={event => { if (event.target.value && event.target.value !== selectedDate) confirmContextChange(() => setSelectedDate(event.target.value)); }} /></Field>
            <Field label="Vardiya">
              <div role="group" aria-label="Vardiya seçimi" className="grid grid-cols-3 gap-2">
                {QC_SHIFTS.map((shift, index) => <Button key={shift.value} type="button" aria-label={`${shift.label} ${shift.range}`} title={`${shift.label} ${shift.range}`} aria-pressed={selectedShift === shift.value} variant={selectedShift === shift.value ? "default" : "outline"} disabled={loading || !!saving} className="h-11 flex-col gap-0.5 px-1 py-1" onClick={() => { if (selectedShift !== shift.value) confirmContextChange(() => setSelectedShift(shift.value)); }}><span className="sm:hidden">{index + 1}</span><span className="hidden sm:inline">{shift.label}</span><span className="hidden text-[10px] font-normal opacity-80 sm:inline">{shift.range}</span></Button>)}
              </div>
            </Field>
          </div>
        </CardContent></Card>

        {activeTemplate && <Card className="min-w-0 overflow-hidden shadow-sm">
          <CardHeader className="gap-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm">{activeTemplate.name}</CardTitle>
              <Badge className={cn("border-0", recordStatus === "Tamamlandı" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800")}>{existingDocId ? recordStatus : "Yeni Form"}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
              <span>Tamamlanan <strong>{stats.filled}/{stats.expected}</strong></span>
              <span className="text-amber-700">Eksik <strong>{stats.missing}</strong></span>
              <span className={stats.nonconforming ? "text-red-700" : "text-muted-foreground"}>Tolerans dışı <strong>{stats.nonconforming}</strong></span>
            </div>
            <div role="group" aria-label="Saat sütununa git" className="flex flex-wrap gap-1 sm:hidden">
              {hours.map(hour => <Button key={hour} type="button" size="sm" className="h-9 px-3 font-mono text-xs" variant={activeHour === hour ? "secondary" : "ghost"} onClick={() => setActiveHour(hour)}>{hour}</Button>)}
            </div>
          </CardHeader>
          {loading && <div role="status" className="flex items-center gap-2 px-3 pb-3 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Kayıt yükleniyor</div>}
          {!loading && !recordReady && <div role="alert" className="m-3 rounded-lg border border-destructive p-3 text-sm">Kayıt yüklenemedi. Verileri korumak için düzenleme kapalı.<Button type="button" variant="outline" className="ml-2 min-h-11" onClick={() => window.location.reload()}>Yeniden Dene</Button></div>}
          <QualityControlGrid key={`${selectedTemplateId}-${selectedDate}-${selectedShift}`} template={activeTemplate} hours={hours} measurements={measurements} inspectors={inspectors} notes={paramNotes} activeHour={activeHour} disabled={!editable} canEnter={canEnter} onHourChange={setActiveHour} onMeasurementChange={updateMeasurement} onMasterChange={setMasterValue} onAssignInspector={assignInspector} onAutofillMeasurements={autofillMeasurements} onNoteChange={updateNote} />
        </Card>}
      </>}

      {activeTemplate && canEnter && <div className="fixed inset-x-2 bottom-2 z-30 mx-auto flex max-w-3xl flex-col gap-2 rounded-2xl border bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0"><div className="text-xs font-semibold">{dirty ? "Kaydedilmemiş değişiklikler var" : lastSavedAt ? `Son kayıt: ${new Date(lastSavedAt).toLocaleString("tr-TR")}` : "Yeni kalite formu"}</div><Progress value={stats.completionRate} className="mt-2 h-1.5 w-full sm:w-56" /></div>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" className="min-h-12 px-2 sm:px-4" variant="outline" disabled={!editable} onClick={() => saveRecord("Taslak")}>{saving === "Taslak" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}Taslağı Kaydet</Button>
          <Button type="button" className="min-h-12 px-2 sm:px-4" disabled={!editable} onClick={() => saveRecord("Tamamlandı")}>{saving === "Tamamlandı" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-4 w-4" />}Kontrolü Tamamla</Button>
        </div>
      </div>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0 space-y-1.5"><div className="text-xs font-semibold">{label}</div>{children}</div>;
}
