"use client";
import * as React from "react";
import Link from "next/link";
import {
  AlertCircle, Calendar, CheckCircle2, Clock, Cpu, ExternalLink,
  Loader2, Plus, RotateCcw, Save, Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  computedFillingLineValue,
  fillingLineValuesTotal,
  parseFillingLineNumber,
  type FillingLineField,
  type FillingLineProcess,
} from "@/lib/filling-line";
import { fieldsForMachine, resolveFieldMetric } from "@/lib/metric-synchronization";
import { localDateValue } from "@/lib/quality-control";
import type { Machine, MetricDefinition } from "@/lib/store";
import { cn } from "@/lib/utils";

const numberFormat = new Intl.NumberFormat("tr-TR");

function yesterdayDateValue() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return localDateValue(d);
}

type FieldItem = {
  field: FillingLineField;
  metric?: MetricDefinition;
};

type Props = {
  processLabel: string;
  processType: FillingLineProcess;
  workOrderNumber: string;
  departmentName?: string;
  fields: FillingLineField[];
  entryMachines: Machine[];
  draftMachineName: string;
  setDraftMachineName: (name: string) => void;
  draftValues: Record<string, string>;
  setDraftValues: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  entryDate: string;
  setEntryDate: (value: string) => void;
  entryShift: string;
  setEntryShift: (value: string) => void;
  shiftOptions: string[];
  onShiftSettings: () => void;
  saving: boolean;
  canManage: boolean;
  alignmentError?: string;
  onCreate: () => void;
};

export function FillingLineQuickEntry({
  processLabel,
  processType,
  workOrderNumber,
  departmentName,
  fields,
  entryMachines,
  draftMachineName,
  setDraftMachineName,
  draftValues,
  setDraftValues,
  entryDate,
  setEntryDate,
  entryShift,
  setEntryShift,
  shiftOptions,
  onShiftSettings,
  saving,
  canManage,
  alignmentError,
  onCreate,
}: Props) {
  const formRef = React.useRef<HTMLFormElement>(null);

  const selectedMachine = React.useMemo(
    () => entryMachines.find(m => m.name === draftMachineName) || null,
    [entryMachines, draftMachineName],
  );

  // Selected machine's relevant fields paired with their live MetricDefinition from Makineler page
  const machineFieldItems = React.useMemo<FieldItem[]>(() => {
    const relevant = selectedMachine ? fieldsForMachine(fields, selectedMachine) : fields;
    return relevant.map(field => ({
      field,
      metric: selectedMachine ? resolveFieldMetric(field, selectedMachine) : undefined,
    }));
  }, [fields, selectedMachine]);

  const editableItems = React.useMemo(
    () => machineFieldItems.filter(item => !item.field.computed),
    [machineFieldItems],
  );

  const computedItems = React.useMemo(
    () => machineFieldItems.filter(item => item.field.computed),
    [machineFieldItems],
  );

  const groups = React.useMemo(() => {
    const production = editableItems.filter(i => i.field.group === "production");
    const secondQuality = editableItems.filter(i => i.field.group === "secondQuality");
    const scrap = editableItems.filter(i => i.field.group === "scrap");
    const info = editableItems.filter(i => !i.field.group);
    return [
      { key: "production", title: "Üretim / Paketleme", tone: "blue" as const, items: production },
      { key: "secondQuality", title: "B Kalite", tone: "amber" as const, items: secondQuality },
      { key: "scrap", title: "Hurda", tone: "red" as const, items: scrap },
      { key: "info", title: "Diğer Bilgiler & Notlar", tone: "slate" as const, items: info },
    ].filter(g => g.items.length > 0);
  }, [editableItems]);

  const relevantFields = React.useMemo(() => machineFieldItems.map(i => i.field), [machineFieldItems]);
  const liveProduction = fillingLineValuesTotal(relevantFields, draftValues, "production");
  const liveSecondQuality = fillingLineValuesTotal(relevantFields, draftValues, "secondQuality");
  const liveScrap = fillingLineValuesTotal(relevantFields, draftValues, "scrap");
  const hasAnyValue = editableItems.some(i => String(draftValues[i.field.key] || "").trim().length > 0);

  const today = localDateValue();
  const yesterday = yesterdayDateValue();

  const clearDraft = () => {
    setDraftValues(Object.fromEntries(fields.filter(f => !f.computed).map(f => [f.key, ""])));
  };

  // Enter key moves to next input field cleanly
  const handleEnterNext = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const container = formRef.current;
    if (!container) return;
    const focusables = Array.from(
      container.querySelectorAll<HTMLElement>('input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), button[data-submit-entry="true"]'),
    );
    const idx = focusables.indexOf(event.currentTarget);
    if (idx >= 0 && idx + 1 < focusables.length) {
      focusables[idx + 1].focus();
    }
  };

  if (!canManage) return null;

  return (
    <Card className="overflow-hidden border-blue-200/80 shadow-sm dark:border-blue-900/50">
      <CardHeader className="border-b bg-gradient-to-r from-blue-50/80 via-background to-background px-4 py-3.5 sm:px-5 dark:from-blue-950/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Sparkles className="size-4" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold tracking-tight">Hızlı Veri Girişi</CardTitle>
              <p className="text-xs text-muted-foreground">
                {processLabel} · İş Emri <strong className="text-foreground">{workOrderNumber}</strong>
                {departmentName ? ` · Bölüm: ${departmentName}` : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {selectedMachine && (
              <Badge variant="secondary" className="gap-1.5 text-xs font-medium">
                <Cpu className="size-3.5 text-blue-600" />
                {selectedMachine.metricDefinitions.length} makine metriği
              </Badge>
            )}
            <Button asChild size="sm" variant="ghost" className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground">
              <Link href="/machines">
                Makineler <ExternalLink className="size-3" />
              </Link>
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-5">
        {alignmentError && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">Makine metrik uyumsuzluğu</p>
              <p className="mt-0.5">{alignmentError}</p>
            </div>
          </div>
        )}

        {entryMachines.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-muted/20 px-4 py-8 text-center">
            <Cpu className="size-8 text-muted-foreground/50" />
            <p className="text-sm font-medium text-foreground">Bu bölümde tanımlı makine bulunamadı</p>
            <p className="max-w-md text-xs text-muted-foreground">
              Giriş alanları Makineler sayfasındaki metrik tanımlarından otomatik alınır. Önce ilgili bölüme makine ve metriklerini ekleyin.
            </p>
            <Button asChild size="sm" variant="outline" className="mt-1 gap-1.5">
              <Link href="/machines">Makineler Sayfasına Git <ExternalLink className="size-3.5" /></Link>
            </Button>
          </div>
        ) : (
          <form
            ref={formRef}
            onSubmit={e => { e.preventDefault(); onCreate(); }}
            className="space-y-5"
          >
            {/* 1. Satır: Makine Seçimi + Tarih + Vardiya */}
            <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Cpu className="size-3.5" /> 1. Makine Seçin *
                </Label>
                <div className="flex flex-wrap gap-2">
                  {entryMachines.map(machine => {
                    const active = machine.name === draftMachineName;
                    return (
                      <button
                        key={machine.id}
                        type="button"
                        disabled={saving}
                        onClick={() => setDraftMachineName(machine.name)}
                        className={cn(
                          "flex items-center gap-2 rounded-xl border px-3.5 py-2 text-left text-xs font-semibold transition-all",
                          active
                            ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                            : "bg-background text-foreground hover:border-blue-300 hover:bg-blue-50/50 dark:hover:bg-blue-950/30",
                        )}
                      >
                        <span className={cn("size-2 rounded-full", active ? "bg-white" : "bg-emerald-500")} />
                        <span>{machine.name}</span>
                        <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] tabular-nums", active ? "bg-white/20 text-white" : "bg-muted text-muted-foreground")}>
                          {machine.metricDefinitions.length}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <Calendar className="size-3.5" /> Tarih
                    </Label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEntryDate(today)}
                        className={cn("rounded px-1.5 py-0.5 text-[10px] font-medium transition", entryDate === today ? "bg-blue-600 text-white" : "bg-muted text-muted-foreground hover:text-foreground")}
                      >
                        Bugün
                      </button>
                      <button
                        type="button"
                        onClick={() => setEntryDate(yesterday)}
                        className={cn("rounded px-1.5 py-0.5 text-[10px] font-medium transition", entryDate === yesterday ? "bg-blue-600 text-white" : "bg-muted text-muted-foreground hover:text-foreground")}
                      >
                        Dün
                      </button>
                    </div>
                  </div>
                  <Input
                    type="date"
                    aria-label="Yeni kayıt tarihi"
                    value={entryDate}
                    disabled={saving}
                    onChange={e => setEntryDate(e.target.value)}
                    className="h-10 bg-background"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <Clock className="size-3.5" /> Vardiya
                    </Label>
                    <button
                      type="button"
                      onClick={onShiftSettings}
                      disabled={saving}
                      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400"
                    >
                      <Plus className="size-3" /> Yeni
                    </button>
                  </div>
                  <Select value={entryShift} disabled={saving} onValueChange={setEntryShift}>
                    <SelectTrigger aria-label="Yeni kayıt vardiyası" className="h-10 bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {shiftOptions.map(shift => (
                        <SelectItem key={shift} value={shift}>{shift}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* 2. Bölüm: Seçili Makinenin Metrik Giriş Alanları */}
            {!selectedMachine ? (
              <div className="rounded-xl border border-dashed bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                Veri giriş alanlarını görmek için yukarıdan bir makine seçin.
              </div>
            ) : (
              <div className="space-y-4">
                {groups.map(group => {
                  const toneStyles = {
                    blue: "border-blue-200/80 bg-blue-50/40 dark:border-blue-900/50 dark:bg-blue-950/20",
                    amber: "border-amber-200/80 bg-amber-50/40 dark:border-amber-900/50 dark:bg-amber-950/20",
                    red: "border-red-200/80 bg-red-50/40 dark:border-red-900/50 dark:bg-red-950/20",
                    slate: "border-border bg-muted/20",
                  }[group.tone];
                  const headerStyles = {
                    blue: "text-blue-800 dark:text-blue-300",
                    amber: "text-amber-800 dark:text-amber-300",
                    red: "text-red-800 dark:text-red-300",
                    slate: "text-foreground",
                  }[group.tone];

                  return (
                    <div key={group.key} className={cn("rounded-xl border p-3.5", toneStyles)}>
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className={cn("text-xs font-bold uppercase tracking-wider", headerStyles)}>
                          {group.title}
                        </h3>
                        <span className="text-[11px] text-muted-foreground">{group.items.length} alan</span>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {group.items.map(({ field, metric }) => {
                          const rawValue = draftValues[field.key] || "";
                          const isSelect = metric?.type === "select" && (metric.options?.filter(Boolean).length ?? 0) > 0;
                          const isTextarea = metric?.type === "textarea";
                          const isNumber = field.type === "number" || metric?.type === "number";
                          const multiplier = metric?.unitMultiplier && metric.unitMultiplier > 1 ? metric.unitMultiplier : 1;
                          const parsed = isNumber && rawValue.trim() ? parseFillingLineNumber(rawValue) : NaN;
                          const hasMultiplied = multiplier > 1 && Number.isFinite(parsed) && parsed > 0;

                          return (
                            <div
                              key={field.key}
                              className={cn("space-y-1", isTextarea && "sm:col-span-2 lg:col-span-3 xl:col-span-4")}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <Label htmlFor={`quick-${field.key}`} className="truncate text-xs font-medium text-foreground" title={field.label}>
                                  {field.label}
                                  {(field.required || metric?.required) && <span className="ml-0.5 text-red-500">*</span>}
                                </Label>
                                {multiplier > 1 && (
                                  <span className="shrink-0 rounded bg-background/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground ring-1 ring-border">
                                    ×{numberFormat.format(multiplier)}
                                  </span>
                                )}
                              </div>

                              {isSelect ? (
                                <Select
                                  value={rawValue || "__empty__"}
                                  disabled={saving}
                                  onValueChange={val => setDraftValues(prev => ({ ...prev, [field.key]: val === "__empty__" ? "" : val }))}
                                >
                                  <SelectTrigger id={`quick-${field.key}`} className="h-10 bg-background text-sm">
                                    <SelectValue placeholder="Seçin…" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="__empty__">— Seçilmedi —</SelectItem>
                                    {(metric?.options || []).filter(Boolean).map(opt => (
                                      <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              ) : isTextarea ? (
                                <Textarea
                                  id={`quick-${field.key}`}
                                  rows={2}
                                  disabled={saving}
                                  value={rawValue}
                                  onChange={e => setDraftValues(prev => ({ ...prev, [field.key]: e.target.value }))}
                                  placeholder={`${field.label} yazın…`}
                                  className="bg-background text-sm"
                                />
                              ) : (
                                <Input
                                  id={`quick-${field.key}`}
                                  type="text"
                                  inputMode={isNumber ? "numeric" : "text"}
                                  autoComplete="off"
                                  disabled={saving}
                                  value={rawValue}
                                  onKeyDown={handleEnterNext}
                                  onChange={e => setDraftValues(prev => ({ ...prev, [field.key]: e.target.value }))}
                                  placeholder={isNumber ? "0" : `${field.label}…`}
                                  className={cn(
                                    "h-10 bg-background text-sm",
                                    isNumber && "text-right font-mono text-base font-semibold tabular-nums",
                                  )}
                                />
                              )}

                              {hasMultiplied && (
                                <p className="text-right font-mono text-[11px] font-medium text-blue-600 dark:text-blue-400">
                                  = {numberFormat.format(parsed * multiplier)} adet
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* 3. Alt Canlı Özet + Kaydet Çubuğu */}
                <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/80 px-2.5 py-1 font-semibold text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300">
                      Üretim: <span className="font-mono tabular-nums">{numberFormat.format(liveProduction)}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1 font-semibold text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
                      B Kalite: <span className="font-mono tabular-nums">{numberFormat.format(liveSecondQuality)}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/80 px-2.5 py-1 font-semibold text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                      Hurda: <span className="font-mono tabular-nums">{numberFormat.format(liveScrap)}</span>
                    </span>
                    {computedItems.map(({ field }) => {
                      const val = computedFillingLineValue(processType, field, draftValues, relevantFields);
                      const num = val ? parseFillingLineNumber(val) : 0;
                      return (
                        <span key={field.key} className="inline-flex items-center gap-1 rounded-lg border bg-background px-2.5 py-1 font-medium text-muted-foreground">
                          {field.label}: <strong className="font-mono tabular-nums text-foreground">{Number.isFinite(num) ? numberFormat.format(num) : "0"}</strong>
                        </span>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    {hasAnyValue && (
                      <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={clearDraft} className="h-10 gap-1.5 text-xs">
                        <RotateCcw className="size-3.5" /> Temizle
                      </Button>
                    )}
                    <Button
                      type="submit"
                      data-submit-entry="true"
                      disabled={saving || !draftMachineName || Boolean(alignmentError)}
                      className="h-10 min-w-[160px] gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
                    >
                      {saving ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                      {saving ? "Kaydediliyor…" : "Kaydı Ekle"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </form>
        )}
      </CardContent>
    </Card>
  );
}
