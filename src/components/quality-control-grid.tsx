"use client";

import * as React from "react";
import { MessageSquare, Sparkles, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isMasterParameter, isValueWithinTolerance, type QCMeasurements, type QCTemplate } from "@/lib/quality-control";
import { cn } from "@/lib/utils";

type Props = {
  template: QCTemplate;
  hours: string[];
  measurements: QCMeasurements;
  inspectors: Record<string, string>;
  notes: Record<string, string>;
  activeHour: string;
  disabled: boolean;
  canEnter: boolean;
  canAutofill: boolean;
  autoFilledHours: string[];
  currentUserName: string;
  onInspectorChange: (hour: string, value: string) => void;
  onHourChange: (hour: string) => void;
  onMeasurementChange: (hour: string, parameterId: string, field: "min" | "max", value: string) => void;
  onMasterChange: (hour: string, parameterId: string, value: "OK" | "REJ" | "") => void;
  onAssignInspector: (hour: string) => void;
  onAutofillMeasurements: (hour: string) => void;
  onNoteChange: (parameterId: string, note: string) => void;
};

export function QualityControlGrid({ template, hours, measurements, inspectors, notes, activeHour, disabled, canEnter, canAutofill, autoFilledHours, currentUserName, onInspectorChange, onHourChange, onMeasurementChange, onMasterChange, onAssignInspector, onAutofillMeasurements, onNoteChange }: Props) {
  const [noteId, setNoteId] = React.useState<string | null>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const hourRefs = React.useRef<Record<string, HTMLTableCellElement | null>>({});
  const noteTitleRef = React.useRef<HTMLHeadingElement>(null);
  const noteParameter = template.parameters.find(parameter => parameter.id === noteId);

  // Bring the selected hour into view without scrolling the entire page.
  React.useEffect(() => {
    const scroller = scrollRef.current;
    const header = hourRefs.current[activeHour];
    if (!scroller || !header) return;
    const fixedWidth = scroller.querySelector("th")?.getBoundingClientRect().width || 0;
    const offset = header.getBoundingClientRect().left - scroller.getBoundingClientRect().left;
    if (offset < fixedWidth || offset + header.offsetWidth > scroller.clientWidth) {
      scroller.scrollTo({ left: Math.max(0, scroller.scrollLeft + offset - fixedWidth), behavior: "auto" });
    }
  }, [activeHour, template.id]);

  const moveCell = (event: React.KeyboardEvent<HTMLInputElement>, row: number, column: number) => {
    if (!["Enter", "ArrowDown", "ArrowUp"].includes(event.key) || event.nativeEvent.isComposing) return;
    event.preventDefault();
    const nextRow = row + (event.key === "ArrowUp" || (event.key === "Enter" && event.shiftKey) ? -1 : 1);
    const next = scrollRef.current?.querySelector<HTMLInputElement | HTMLButtonElement>(`[data-row="${nextRow}"][data-column="${column}"]`);
    next?.focus();
    if (next instanceof HTMLInputElement) next.select();
  };

  return <>
    <div ref={scrollRef} role="region" aria-label="Kalite ölçüm tablosu" tabIndex={0} className="max-h-[65dvh] min-h-48 w-full overflow-auto overscroll-x-contain overscroll-y-auto border-t focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
      <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
        <caption className="sr-only">{template.name} — satırlarda kontrol noktaları, sütunlarda saatlere göre minimum ve maksimum ölçümler</caption>
        <colgroup>
          <col className="w-[170px] sm:w-[240px]" />
          {hours.map(hour => <col key={hour} className="w-[152px] sm:w-[170px]" />)}
          <col className="w-12" />
        </colgroup>
        <thead className="sticky top-0 z-20">
          <tr>
            <th scope="col" className="sticky left-0 z-30 border-b border-r bg-muted px-2 py-2 text-left font-semibold">Kontrol Noktası<div className="mt-1 text-xs font-normal text-muted-foreground">Tolerans / Makine · Hat</div></th>
            {hours.map(hour => {
              const inspector = inspectors[hour];
              return <th key={hour} ref={element => { hourRefs.current[hour] = element; }} scope="col" className={cn("border-b border-r bg-muted px-1 py-1 font-normal", activeHour === hour && "bg-blue-100 dark:bg-blue-950")}>
                <div className="flex items-center justify-center gap-1">
                  <button type="button" onClick={() => onHourChange(hour)} className="min-h-9 px-1 font-mono text-sm font-bold" aria-pressed={hour === activeHour} aria-label={`${hour} sütununa git`}>{hour}</button>
                  {canAutofill && <Button type="button" size="icon" variant={autoFilledHours.includes(hour) ? "secondary" : "ghost"} disabled={disabled} aria-pressed={autoFilledHours.includes(hour)} aria-label={`${hour} · ${autoFilledHours.includes(hour) ? "Otomatik değerleri geri al" : "Değerleri otomatik doldur"}`} title={autoFilledHours.includes(hour) ? "Otomatik değerleri geri al; elle değiştirilenler korunur" : "Değerleri otomatik doldur"} className="h-9 w-9 shrink-0 text-blue-700 dark:text-blue-400" onClick={() => onAutofillMeasurements(hour)}><Sparkles className="h-4 w-4" /></Button>}
                </div>
                <div className="flex items-center gap-1"><Input aria-label={`${hour} kontrol eden personel`} value={inspector ?? currentUserName} disabled={disabled} onChange={event => onInspectorChange(hour, event.target.value)} className="h-10 min-w-0 px-1 text-sm" />{canEnter && <Button type="button" size="icon" variant="ghost" disabled={disabled} className="h-9 w-8 shrink-0" title="Hesap sahibini kontrole ekle" aria-label={`${hour} hesabımı kontrole ekle`} onClick={() => onAssignInspector(hour)}><UserPlus className="h-4 w-4" /></Button>}</div>
                <div className="mt-1 grid grid-cols-2 text-xs text-muted-foreground"><span>Min</span><span>Maks</span></div>
              </th>;
            })}
            <th scope="col" className="border-b bg-muted text-center">Not</th>
          </tr>
        </thead>
        <tbody>
          {template.parameters.map((parameter, row) => {
            const master = isMasterParameter(parameter);
            const machine = parameter.machineNo?.trim() || "";
            const line = parameter.hatNo?.trim() || "";
            const context = [machine && (/^(makine|machine)\b/i.test(machine) ? machine : `Makine ${machine}`), line && (/^hat\b/i.test(line) ? line : `Hat ${line}`)].filter(Boolean).join(" · ");
            const stripe = row % 2 ? "bg-slate-50 dark:bg-slate-900" : "bg-background";
            const pointInspectors = [...new Set(hours.map(hour => {
              const value = measurements[hour]?.[parameter.id];
              return value && (value.min || value.max) ? value.inspector : undefined;
            }).filter(Boolean))].join(" / ");
            return <tr key={parameter.id} className={stripe}>
              <th scope="row" title={[parameter.name, parameter.tolerance, context, parameter.equipment].filter(Boolean).join(" · ")} className={cn("sticky left-0 z-10 border-b border-r px-2 py-1.5 text-left font-normal", stripe)}>
                <div className="flex items-start gap-1.5"><span className="pt-0.5 text-xs tabular-nums text-muted-foreground">{row + 1}</span><span className="break-words text-sm font-semibold leading-5 sm:text-base">{parameter.name}</span></div>
                <div className="mt-1 break-words font-mono text-xs leading-4 text-primary">{parameter.tolerance || "—"}</div>
                {context && <div className="mt-1 break-words text-xs leading-4 text-muted-foreground">{context}</div>}
                {pointInspectors && <div aria-label={`${parameter.name} kontrol eden`} className="mt-1 break-words text-xs font-medium leading-4 text-emerald-700 dark:text-emerald-400">{pointInspectors}</div>}
              </th>
              {hours.map((hour, column) => {
                const value = measurements[hour]?.[parameter.id] || { min: "", max: "" };
                return <td key={hour} className={cn("border-b border-r p-0 align-middle", activeHour === hour && "bg-blue-50/50 dark:bg-blue-950/20")}>
                  {master ? <div className="grid grid-cols-2 gap-1 px-1">
                    <Button type="button" data-row={row} data-column={column * 2} disabled={disabled} aria-label={`${parameter.name} · ${context} · ${hour} · OK`} aria-pressed={value.min === "OK"} variant={value.min === "OK" ? "default" : "outline"} className={cn("h-11 rounded px-1 text-xs sm:h-8", value.min === "OK" && "bg-emerald-600 hover:bg-emerald-700")} onFocus={() => onHourChange(hour)} onClick={() => onMasterChange(hour, parameter.id, value.min === "OK" ? "" : "OK")}>OK</Button>
                    <Button type="button" data-row={row} data-column={column * 2 + 1} disabled={disabled} aria-label={`${parameter.name} · ${context} · ${hour} · Red`} aria-pressed={value.min === "REJ"} variant={value.min === "REJ" ? "destructive" : "outline"} className="h-11 rounded px-1 text-xs sm:h-8" onFocus={() => onHourChange(hour)} onClick={() => onMasterChange(hour, parameter.id, value.min === "REJ" ? "" : "REJ")}>Red</Button>
                  </div> : <div className="grid grid-cols-2 divide-x">
                    {(["min", "max"] as const).map((field, fieldIndex) => {
                      const valid = isValueWithinTolerance(value[field], parameter.tolerance, false);
                      const label = `${parameter.name} · ${context} · ${hour} · ${field === "min" ? "Minimum" : "Maksimum"}`;
                      return <Input key={field} data-row={row} data-column={column * 2 + fieldIndex} aria-label={label} aria-invalid={!!value[field] && !valid} title={`${label} | Tolerans: ${parameter.tolerance || "—"}`} disabled={disabled} inputMode="decimal" autoComplete="off" value={value[field] ?? ""} placeholder="—" onFocus={() => onHourChange(hour)} onChange={event => onMeasurementChange(hour, parameter.id, field, event.target.value)} onKeyDown={event => moveCell(event, row, column * 2 + fieldIndex)} className={cn("h-11 min-w-0 rounded-none border-0 bg-transparent px-1 text-center font-mono text-base shadow-none focus-visible:ring-inset", value[field] && valid && "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200", value[field] && !valid && "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200")} />;
                    })}
                  </div>}
                  {value.inspector && (value.min || value.max) && <div className="break-words px-1 pb-1 text-center text-[11px] text-muted-foreground">{value.inspector}</div>}
                </td>;
              })}
              <td className="border-b text-center"><Button type="button" variant="ghost" size="icon" className={cn("h-11 w-11 sm:h-9 sm:w-9", notes[parameter.id] && "text-primary")} title={notes[parameter.id] || "Not ekle"} aria-label={`${parameter.name} · Açıklama${notes[parameter.id] ? " (kayıtlı not var)" : ""}`} onClick={() => setNoteId(parameter.id)}><MessageSquare className="h-3.5 w-3.5" /></Button></td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
    <Dialog open={!!noteParameter} onOpenChange={open => { if (!open) setNoteId(null); }}>
      <DialogContent className="max-w-[calc(100vw-1rem)] rounded-xl sm:max-w-md" onOpenAutoFocus={event => { event.preventDefault(); noteTitleRef.current?.focus(); }}>
        <DialogHeader><DialogTitle ref={noteTitleRef} tabIndex={-1} className="pr-5 text-base outline-none">{noteParameter?.name}</DialogTitle><DialogDescription>Açıklama · İsteğe bağlı</DialogDescription></DialogHeader>
        {noteParameter && <>
          <div className="flex flex-wrap gap-2">{["Kontrol edildi", "Tolerans dışı", "Tekrar kontrol gerekli"].map(note => <Button key={note} type="button" variant={notes[noteParameter.id] === note ? "secondary" : "outline"} disabled={disabled} className="min-h-11 text-xs" onClick={() => onNoteChange(noteParameter.id, notes[noteParameter.id] === note ? "" : note)}>{note}</Button>)}</div>
          <Textarea disabled={disabled} aria-label="Açıklama (isteğe bağlı)" className="text-base" value={notes[noteParameter.id] || ""} onChange={event => onNoteChange(noteParameter.id, event.target.value)} />
          <Button type="button" className="min-h-11" onClick={() => setNoteId(null)}>Tamam</Button>
        </>}
      </DialogContent>
    </Dialog>
  </>;
}
