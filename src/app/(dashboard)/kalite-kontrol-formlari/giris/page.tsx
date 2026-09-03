"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { collection, doc, getDocs, query, setDoc, where } from "firebase/firestore";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, Clock3, FileText, Loader2, MessageSquare, Save, UserCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/firebase/config";
import { type QCMeasurements, type QCRecord, type QCTemplate, QC_SHIFTS, compareQCTemplates, isMasterParameter, isValueWithinTolerance, localDateValue, mergeMeasurements, normalizeMeasurementValue, normalizeTemplate, qcRecordId, recordStats, shiftHours } from "@/lib/quality-control";
import { confirmQCInspection } from "@/lib/quality-control-entry";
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
  const [expandedNotes, setExpandedNotes] = React.useState<Record<string, boolean>>({});
  const [recordReady, setRecordReady] = React.useState(false);
  const saveLock = React.useRef(false);

  const canEnter = hasPermission("add_qc_record");
  const activeTemplate = React.useMemo(() => templates.find(item => item.id === selectedTemplateId) || null, [templates, selectedTemplateId]);
  const hours = React.useMemo(() => shiftHours(activeTemplate, selectedShift), [activeTemplate, selectedShift]);
  const stats = React.useMemo(() => activeTemplate ? recordStats(activeTemplate, hours, measurements) : { expected: 0, filled: 0, missing: 0, nonconforming: 0, nonconformingParameterIds: [], completionRate: 0 }, [activeTemplate, hours, measurements]);
  const activeHourIndex = Math.max(0, hours.indexOf(activeHour));
  const editable = canEnter && recordReady && !loading && !saving;
  const blankMasters = activeTemplate?.parameters.filter(parameter => {
    const value = measurements[activeHour]?.[parameter.id];
    return isMasterParameter(parameter) && !value?.min?.trim() && !value?.max?.trim();
  }).length || 0;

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
        setExpandedNotes({});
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

  const updateMeasurement = (parameterId: string, field: "min" | "max", value: string) => {
    if (!editable) return;
    setMeasurements(previous => ({ ...previous, [activeHour]: { ...previous[activeHour], [parameterId]: { ...previous[activeHour]?.[parameterId], [field]: normalizeMeasurementValue(value) } } }));
    setDirty(true);
  };

  const setMasterValue = (parameterId: string, value: "OK" | "REJ" | "") => {
    if (!editable) return;
    setMeasurements(previous => ({ ...previous, [activeHour]: { ...previous[activeHour], [parameterId]: { min: value, max: value } } }));
    setDirty(true);
  };

  const confirmInspection = () => {
    if (!editable || !activeTemplate || !hours.includes(activeHour)) return;
    try {
      const confirmed = confirmQCInspection(activeTemplate, measurements, inspectors, activeHour, currentUser?.name || currentUser?.email || "");
      setMeasurements(confirmed.measurements);
      setInspectors(confirmed.inspectors);
      setDirty(true);
      toast({ title: `${activeHour} · Kontrol eden atandı`, description: confirmed.confirmedMasters ? `${confirmed.confirmedMasters} boş mastar OK işaretlendi. Sayısal ölçümler ve mevcut sonuçlar değiştirilmedi.` : "Mevcut ölçümler ve mastar sonuçları değiştirilmedi." });
    } catch (error) {
      toast({ title: "Kontrol eden atanamadı", description: errorMessage(error), variant: "destructive" });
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
        toast({ title: "Kontrol eden personel eksik", description: `${missingInspector} kontrolünde “Kontrol Eden Benim” butonuna basılmalıdır.`, variant: "destructive" });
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
        <Card className="shadow-sm"><CardContent className="space-y-4 p-3 sm:p-4">
          <Field label="Form">
            <div role="group" aria-label="Form seçimi" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {templates.map(template => <Button key={template.id} type="button" aria-pressed={template.id === selectedTemplateId} variant={template.id === selectedTemplateId ? "default" : "outline"} disabled={loading || !!saving} className="h-auto min-h-12 whitespace-normal break-words px-3 py-2 text-left leading-snug sm:min-w-36" onClick={() => { if (template.id !== selectedTemplateId) confirmContextChange(() => setSelectedTemplateId(template.id)); }}>{template.name}</Button>)}
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
            <Field label="Tarih"><Input aria-label="Kontrol tarihi" type="date" className="h-12 min-w-0 text-base" disabled={loading || !!saving} value={selectedDate} onChange={event => { if (event.target.value && event.target.value !== selectedDate) confirmContextChange(() => setSelectedDate(event.target.value)); }} /></Field>
            <Field label="Vardiya">
              <div role="group" aria-label="Vardiya seçimi" className="grid grid-cols-3 gap-2">
                {QC_SHIFTS.map(shift => <Button key={shift.value} type="button" aria-pressed={selectedShift === shift.value} variant={selectedShift === shift.value ? "default" : "outline"} disabled={loading || !!saving} className="h-auto min-h-12 flex-col gap-0.5 px-1 py-2" onClick={() => { if (selectedShift !== shift.value) confirmContextChange(() => setSelectedShift(shift.value)); }}><span>{shift.label}</span><span className="text-[11px] font-normal opacity-80">{shift.range}</span></Button>)}
              </div>
            </Field>
          </div>
        </CardContent></Card>

        {activeTemplate && <>
          <div className="grid grid-cols-3 gap-2">
            <Summary label="Tamamlanan" value={`${stats.filled}/${stats.expected}`} tone="blue" />
            <Summary label="Eksik Ölçüm" value={String(stats.missing)} tone={stats.missing ? "amber" : "green"} />
            <Summary label="Tolerans Dışı" value={String(stats.nonconforming)} tone={stats.nonconforming ? "red" : "green"} />
          </div>

          <Card className="overflow-hidden shadow-sm">
            <CardHeader className="gap-3 border-b bg-muted/20 p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">{activeTemplate.name}</CardTitle>
                <Badge className={cn("border-0", recordStatus === "Tamamlandı" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800")}>{existingDocId ? recordStatus : "Yeni Form"}</Badge>
              </div>
              <div role="group" aria-label="Kontrol saati" className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap">
                {hours.map(hour => {
                  const hourStats = recordStats(activeTemplate, [hour], measurements);
                  return <Button key={hour} type="button" aria-pressed={activeHour === hour} aria-label={`${hour} kontrolü, ${hourStats.filled}/${hourStats.expected} ölçüm`} disabled={loading || !!saving} onClick={() => setActiveHour(hour)} variant={activeHour === hour ? "default" : "outline"} className="h-auto min-h-14 flex-col gap-1 px-1 py-2 sm:min-w-24">
                    <span className="flex items-center gap-1 font-mono font-bold">{hour}{inspectors[hour] && <UserCheck className="h-3.5 w-3.5" />}</span>
                    <span className="text-[10px] font-normal opacity-80">{hourStats.filled}/{hourStats.expected}</span>
                  </Button>;
                })}
              </div>
            </CardHeader>
            <CardContent className="p-3 sm:p-4">
              {loading && <div role="status" className="mb-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Kayıt yükleniyor</div>}
              {!loading && !recordReady && <div role="alert" className="mb-3 rounded-lg border border-destructive p-3 text-sm">Kayıt yüklenemedi. Verileri korumak için düzenleme kapalı.<Button type="button" variant="outline" className="ml-2 min-h-11" onClick={() => window.location.reload()}>Yeniden Dene</Button></div>}
              <div className="mb-3 flex flex-col gap-3 rounded-xl border bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold"><Clock3 className="h-4 w-4 text-primary" />{activeHour} Kontrolü</div>
                  <div className="mt-1 break-words text-xs text-muted-foreground">{inspectors[activeHour] || "Kontrol eden atanmadı"}</div>
                </div>
                {canEnter && <div className="shrink-0">
                  <Button type="button" disabled={!editable || !currentUser} className="min-h-12 w-full sm:w-auto" onClick={confirmInspection}><UserCheck className="mr-2 h-4 w-4" />Kontrol Eden Benim</Button>
                  {blankMasters > 0 && <p className="mt-1.5 text-center text-xs text-muted-foreground">Bu saatteki {blankMasters} boş mastarı OK onaylar</p>}
                </div>}
              </div>

              <fieldset disabled={!editable} className="min-w-0">
                <legend className="sr-only">{activeHour} kontrol sonuçları</legend>
                <div className="grid gap-3 lg:grid-cols-2">
                  {activeTemplate.parameters.map((parameter, index) => {
                    const value = measurements[activeHour]?.[parameter.id] || { min: "", max: "" };
                    const master = isMasterParameter(parameter);
                    const minOk = isValueWithinTolerance(value.min, parameter.tolerance, master);
                    const maxOk = master || isValueWithinTolerance(value.max, parameter.tolerance, false);
                    const hasIssue = !minOk || !maxOk;
                    const filled = master ? !!value.min : !!value.min && !!value.max;
                    const note = paramNotes[parameter.id] || "";
                    const notesOpen = expandedNotes[parameter.id] ?? !!note;
                    const context = controlContext(parameter.machineNo, parameter.hatNo || "");
                    return (
                      <section key={parameter.id} aria-label={`${parameter.name}${context ? ` · ${context}` : ""}`} className={cn("min-w-0 rounded-xl border p-3", hasIssue ? "border-red-200 bg-red-50/60 dark:border-red-900 dark:bg-red-950/10" : "bg-background")}>
                        <div className="flex items-start gap-2.5">
                          <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-bold", hasIssue && "bg-red-100 text-red-700", filled && !hasIssue && "bg-emerald-100 text-emerald-700")}>{index + 1}</span>
                          <div className="min-w-0 flex-1">
                            <h3 className="break-words text-sm font-semibold leading-5">{parameter.name}</h3>
                            {context && <p className="mt-0.5 text-xs text-muted-foreground">{context}</p>}
                          </div>
                          {hasIssue && <Badge className="shrink-0 border-0 bg-red-100 text-[10px] text-red-800">Uygunsuz</Badge>}
                          {filled && !hasIssue && <CheckCircle2 aria-label="Uygun" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />}
                        </div>
                        <div className="my-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <span className="break-words font-mono font-semibold">Tolerans: {parameter.tolerance || "—"}</span>
                          {parameter.equipment && <span className="text-muted-foreground">{parameter.equipment}</span>}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {master ? <>
                            <Button type="button" aria-pressed={value.min === "OK"} className={cn("min-h-12", value.min === "OK" && "bg-emerald-600 hover:bg-emerald-700")} variant={value.min === "OK" ? "default" : "outline"} onClick={() => setMasterValue(parameter.id, value.min === "OK" ? "" : "OK")}><CheckCircle2 className="mr-1.5 h-4 w-4" />OK · Uygun</Button>
                            <Button type="button" aria-pressed={value.min === "REJ"} className="min-h-12" variant={value.min === "REJ" ? "destructive" : "outline"} onClick={() => setMasterValue(parameter.id, value.min === "REJ" ? "" : "REJ")}><AlertTriangle className="mr-1.5 h-4 w-4" />Red</Button>
                          </> : <>
                            <MeasurementField id={`${parameter.id}-min`} label="Minimum" value={value.min} valid={minOk} onChange={next => updateMeasurement(parameter.id, "min", next)} />
                            <MeasurementField id={`${parameter.id}-max`} label="Maksimum" value={value.max} valid={maxOk} onChange={next => updateMeasurement(parameter.id, "max", next)} />
                          </>}
                        </div>
                        <Button type="button" variant="ghost" size="sm" className="mt-1 min-h-11 px-0 text-xs text-muted-foreground" aria-expanded={!!notesOpen} aria-controls={`note-${parameter.id}`} onClick={() => setExpandedNotes(previous => ({ ...previous, [parameter.id]: !notesOpen }))}><MessageSquare className="mr-1.5 h-3.5 w-3.5" />{notesOpen ? "Açıklama (isteğe bağlı)" : "Not ekle"}</Button>
                        {notesOpen && <div id={`note-${parameter.id}`} className="space-y-2">
                          <div className="flex flex-wrap gap-2" role="group" aria-label="Hazır açıklamalar">
                            {(hasIssue ? ["Tolerans dışı", "Mastar uygun değil", "Tekrar kontrol gerekli"] : ["Kontrol edildi", "Tekrar kontrol edildi"]).map(text => <Button key={text} type="button" variant={note === text ? "secondary" : "outline"} aria-pressed={note === text} size="sm" className="min-h-11 whitespace-normal text-xs" onClick={() => updateNote(parameter.id, note === text ? "" : text)}>{text}</Button>)}
                          </div>
                          <Textarea aria-label={`${parameter.name} açıklaması (isteğe bağlı)`} className="min-h-16 text-base" value={note} onChange={event => updateNote(parameter.id, event.target.value)} placeholder="Açıklama (isteğe bağlı)" />
                        </div>}
                      </section>
                    );
                  })}
                </div>
              </fieldset>

              <div className="mt-4 flex items-center justify-between gap-2 border-t pt-4">
                <Button type="button" variant="outline" className="min-h-11 px-2 sm:px-4" disabled={activeHourIndex === 0 || loading || !!saving} onClick={() => setActiveHour(hours[activeHourIndex - 1])}><ChevronLeft className="mr-1 h-4 w-4" />Önceki Saat</Button>
                <span className="text-xs text-muted-foreground">{activeHourIndex + 1} / {hours.length}</span>
                <Button type="button" variant="outline" className="min-h-11 px-2 sm:px-4" disabled={activeHourIndex >= hours.length - 1 || loading || !!saving} onClick={() => setActiveHour(hours[activeHourIndex + 1])}>Sonraki Saat<ChevronRight className="ml-1 h-4 w-4" /></Button>
              </div>
            </CardContent>
          </Card>
        </>}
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

function controlContext(machineNo: string, lineNo: string) {
  const machine = machineNo?.trim() || "";
  const line = lineNo?.trim() || "";
  return [machine ? (/^(makine|machine)\b/i.test(machine) ? machine : `Makine ${machine}`) : "", line ? (/^hat\b/i.test(line) ? line : `Hat ${line}`) : ""].filter(Boolean).join(" · ");
}

function MeasurementField({ id, label, value, valid, onChange }: { id: string; label: string; value: string; valid: boolean; onChange: (value: string) => void }) {
  return <div className="min-w-0">
    <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
    <div className="relative mt-1">
      <Input id={id} inputMode="decimal" autoComplete="off" value={value} onChange={event => onChange(event.target.value)} className={cn("h-12 min-w-0 pr-8 text-center font-mono text-base font-semibold", value && valid && "border-emerald-400 bg-emerald-50 text-emerald-800", value && !valid && "border-red-400 bg-red-50 text-red-800")} placeholder="Ölçüm" />
      {value && (valid ? <CheckCircle2 className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-emerald-600" /> : <AlertTriangle className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-red-600" />)}
    </div>
  </div>;
}

function Summary({ label, value, tone }: { label: string; value: string; tone: "blue" | "green" | "amber" | "red" }) {
  const colors = { blue: "text-blue-700", green: "text-emerald-700", amber: "text-amber-700", red: "text-red-700" };
  return <div className="min-w-0 rounded-xl border bg-card p-2.5 sm:p-3"><div className="text-[11px] text-muted-foreground sm:text-xs">{label}</div><div className={cn("mt-1 break-words text-lg font-bold tabular-nums sm:text-xl", colors[tone])}>{value}</div></div>;
}
