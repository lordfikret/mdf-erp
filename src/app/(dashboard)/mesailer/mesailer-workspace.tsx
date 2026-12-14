"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import {
  doc,
  getDocFromServer,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import {
  CalendarDays,
  Check,
  ChevronDown,
  Copy,
  Download,
  History,
  Loader2,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { db } from "@/lib/firebase/config";
import { useStore } from "@/lib/store";
import { OvertimeMailPanel } from '@/components/overtime-mail-panel';
import { OvertimeDailyList, type OvertimeReviewItem } from '@/components/overtime-daily-list';
import { defaultOvertimeWeek, overtimeDateLabel, overtimeHalfHours, overtimeReportRange } from '@/lib/overtime-sheet';
import { canViewOvertimeReports } from '@/lib/overtime-access';
import { OvertimeAutomaticMailStatusPanel } from '@/components/overtime-automatic-mail-status';
import { automaticOvertimeMailRequest } from '@/lib/overtime-mail-client';
import { overtimeAutomaticMailLabel, type OvertimeAutomaticMailStatus } from '@/lib/overtime-mail';
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { Permission } from "@/lib/permissions";
import {
  overtimeToday,
  overtimeMinutes,
  overtimeDuration,
  summarizeOvertimeMinutes,
  overtimeStatus,
  overtimeStatuses,
  nextOvertimeDay,
  isOvertimeSunday,
  validateOvertimeDraft,
  type OvertimeDraft,
  type OvertimeRow,
  type OvertimeRecord,
  type OvertimePerson,
  type OvertimeEvent,
} from "@/lib/overtime";
import {
  createOvertime,
  newOvertimeId,
  changeOvertime,
  listOvertime,
  listPendingOvertime,
  listOvertimePersonnel,
  saveOvertimePerson,
  setOvertimePersonDeleted,
  linkOvertimeAccount,
  importOvertimePersonnel,
  overtimeHistory,
  listApprovedOvertime,
  type ApprovedOvertimeRow,
} from "@/lib/overtime-repository";
import {
  parseOvertimePersonnel,
  type OvertimeImportMatch,
} from "@/lib/overtime-personnel-import";
import {
  selectableOvertimePersonnel,
  activeOvertimeDepartments,
  compareOvertimePersonnel,
  overtimeDepartmentFromRows,
  overtimeReportDepartment,
  matchesOvertimeReportFilters,
  selectVisibleOvertimePersonnel,
  type OvertimeRosterPerson,
} from "@/lib/overtime-personnel";
import { OvertimePersonnelRowEditor } from "@/components/overtime-personnel-row-editor";
import { purgeOvertimePerson } from "@/lib/overtime-personnel-purge-client";
import { overtimeMonthRange } from "@/lib/overtime-monthly-view";
import {
  recentOvertimeRange,
  dailyOvertimeGroups,
  groupOvertimeByDecision,
  groupApprovedOvertimeRows,
  dailyOvertimeReport,
  pickOvertimeDecisionList,
  type OvertimeListChoice,
} from "@/lib/overtime-request-list";

const panel = "rounded-xl border bg-card shadow-sm";
const control = "h-9 rounded-md border bg-background px-2 text-sm";
const filterControl = "h-7 min-w-0 px-1.5 text-xs";
const day = (value: string) => value.split("-").reverse().join(".");
const normalized = (value: string) =>
  value
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const message = (error: unknown) =>
  error instanceof Error ? error.message : "İşlem tamamlanamadı.";
const blankPerson: OvertimePerson = {
  id: "",
  name: "",
  department: "",
  section: '',
  job: "",
  code: "",
  active: true,
};
function RosterOrigin({ person }: { person: OvertimeRosterPerson }) {
  return (
    <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
      {person.userId || person.accountCount
        ? "ERP hesabı var"
        : "Yalnızca mesai listesinde"}
      {(person.duplicateCount || 0) > 1 ? " · Tekilleştirildi" : ""}
    </span>
  );
}
function Field({
  label,
  children,
  compact,
}: {
  label: string;
  children: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <label className={cn("grid min-w-0 gap-1.5 text-xs font-medium", compact && "gap-0.5 text-[11px] sm:gap-1.5 sm:text-xs")}>
      <span>{label}</span>
      {children}
    </label>
  );
}
function Status({ rows }: { rows: OvertimeRow[] }) {
  const status = overtimeStatus(rows);
  return (
    <Badge
      variant="outline"
      className={cn(
        "whitespace-nowrap",
        status === "pending"
          ? "border-amber-300 bg-amber-50 text-amber-900"
          : status === "rejected"
            ? "border-red-300 bg-red-50 text-red-800"
            : "border-emerald-300 bg-emerald-50 text-emerald-800",
      )}
    >
      {overtimeStatuses[status]}
    </Badge>
  );
}
function safeDuration(row: OvertimeRow) {
  try {
    return overtimeDuration(overtimeMinutes(row));
  } catch {
    return "Saati kontrol edin";
  }
}

function HalfHourSelect({ value, onChange, disabled, compactLabel, className }: { value: string; onChange: (value: string) => void; disabled?: boolean; compactLabel?: string; className?: string }) {
  return <select aria-label={compactLabel} className={cn(control, 'w-full min-w-0 tabular-nums', compactLabel && 'h-8 appearance-none px-0.5 text-center text-xs sm:px-1', className)} value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
    {!overtimeHalfHours.includes(value) && <option value={value}>{value} (mevcut)</option>}
    {overtimeHalfHours.map(time => <option key={time}>{time}</option>)}
  </select>;
}

const compactScheduleGrid = "grid grid-cols-[minmax(0,1fr)_3rem_3rem_4rem] items-center gap-1";
const editableScheduleGrid = "grid grid-cols-[minmax(0,1fr)_2.625rem_2.625rem_3.75rem_1.5rem] items-center gap-0.5 sm:grid-cols-[minmax(0,1fr)_3rem_3rem_4rem_1.75rem] sm:gap-1";

function ScheduleName({ row, date }: { row: OvertimeRow; date?: boolean }) {
  const name = `${row.name}${row.department ? ` (${row.department})` : ''}${date ? ` · ${overtimeDateLabel(row.date)}` : ''}`;
  return <span title={name} className="min-w-0 truncate text-[11px] sm:text-xs"><strong className="font-medium">{row.name}</strong>{row.department && <span className="text-[10px] text-muted-foreground sm:text-xs"> ({row.department})</span>}{date && ` · ${overtimeDateLabel(row.date)}`}</span>;
}

function MesaiEditor({
  record,
  duplicateSource,
  people,
  canSave,
  busy,
  save,
  cancel,
}: {
  record: OvertimeRecord | null;
  duplicateSource?: OvertimeRecord | null;
  people: OvertimeRosterPerson[];
  canSave: boolean;
  busy: boolean;
  save: (draft: OvertimeDraft, id: string) => Promise<void>;
  cancel: () => void;
}) {
  const [id] = React.useState(() => record?.id || newOvertimeId());
  const [date, setDate] = React.useState(record?.startDate || overtimeToday());
  const [reason, setReason] = React.useState(record?.reason || duplicateSource?.reason || "");
  const [rows, setRows] = React.useState<OvertimeRow[]>(() => {
    if (record) return record.rows.map((row) => ({ ...row }));
    if (duplicateSource) {
      const today = overtimeToday();
      const todaySunday = isOvertimeSunday(today);
      const sourceRows = duplicateSource.rows.filter((row) => row.decision !== "rejected");
      const list = sourceRows.length ? sourceRows : duplicateSource.rows;
      return list.map((row, idx) => ({
        ...row,
        id:
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
        date: today,
        endDate: row.end <= row.start ? nextOvertimeDay(today) : today,
        breakMinutes: 30,
        regularMinutes: todaySunday ? 0 : 480,
        decision: "pending",
        decisionNote: "",
        reviewedBy: "",
        reviewedAt: "",
        actualMinutes: null,
      }));
    }
    return [];
  });
  const [start, setStart] = React.useState(record?.rows[0]?.start || duplicateSource?.rows[0]?.start || "08:00"),
    [end, setEnd] = React.useState(record?.rows[0]?.end || duplicateSource?.rows[0]?.end || "20:00");
  const [noBreak, setNoBreak] = React.useState(() =>
    Boolean(record?.rows.length && record.rows.every(r => r.breakMinutes === 0))
  );
  const isSunday = isOvertimeSunday(date);
  const effectiveRegularMinutes = isSunday ? 0 : 480;
  const effectiveBreakMinutes = noBreak ? 0 : 30;
  const [search, setSearch] = React.useState(""),
    [personDepartment, setPersonDepartment] = React.useState("");
  const [error, setError] = React.useState("");
  const [preview, setPreview] = React.useState<OvertimeDraft | null>(null);
  const locked = React.useRef(false);
  const availablePeople = selectableOvertimePersonnel(people).sort(compareOvertimePersonnel);
  const departments = activeOvertimeDepartments(people);
  const visiblePeople = availablePeople.filter(person => (!personDepartment || (person.department || '').trim() === personDepartment) && normalized(`${person.name} ${person.job || ''}`).includes(normalized(search)));
  const selectedIds = new Set(rows.map(row => row.personId));
  const allSelected = visiblePeople.length > 0 && visiblePeople.every(person => selectedIds.has(person.id));
  const someSelected = !allSelected && visiblePeople.some(person => selectedIds.has(person.id));
  const selectAllRef = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => { if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected; }, [someSelected]);
  const department = overtimeDepartmentFromRows(rows);
  const applyHours = (nextStart: string, nextEnd: string) => {
    setStart(nextStart); setEnd(nextEnd);
    if (!date) return;
    setRows(old => old.map(row => ({ ...row, date, start: nextStart, end: nextEnd, breakMinutes: effectiveBreakMinutes, regularMinutes: effectiveRegularMinutes, endDate: nextEnd <= nextStart ? nextOvertimeDay(date) : date })));
  };
  React.useEffect(() => {
    if (personDepartment && !departments.includes(personDepartment))
      setPersonDepartment("");
  }, [personDepartment, departments.join("\0")]);
  const makePersonRow = (person: OvertimePerson): OvertimeRow => ({
              id: typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
                ? crypto.randomUUID()
                : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
              personId: person.id,
              name: person.name,
              code: person.code,
              department: person.department,
              section: person.section || '',
              job: person.job || "",
              date,
              start,
              end,
              endDate: end <= start ? nextOvertimeDay(date) : date,
              breakMinutes: effectiveBreakMinutes,
              regularMinutes: effectiveRegularMinutes,
              note: "",
              decision: "pending",
              decisionNote: "",
              reviewedBy: "",
              reviewedAt: "",
              actualMinutes: null,
  });
  const selectPeople = (people: OvertimePerson[], checked: boolean) => {
    if (busy) return;
    try { setRows(selectVisibleOvertimePersonnel(rows, people, checked, makePersonRow)); setError(''); }
    catch (error) { setError(message(error)); }
  };
  const selectPerson = (person: OvertimePerson, checked: boolean) => selectPeople([person], checked);
  const update = (id: string, patch: Partial<OvertimeRow>) =>
    setRows((old) =>
      old.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  const draft = { department, reason, rows };
  let total = 0;
  let valid = true;
  for (const row of rows) {
    try {
      total += overtimeMinutes(row);
    } catch {
      valid = false;
    }
  }
  const orderedRows = rows;
  const submitPreview = async () => {
    if (!preview || busy || !canSave || locked.current) return;
    locked.current = true;
    setError("");
    try {
      await save(preview, id);
      setPreview(null);
    } catch (error) {
      setError(message(error));
    } finally {
      locked.current = false;
    }
  };
  return (
    <form
      className="min-w-0 pb-[calc(4.25rem+env(safe-area-inset-bottom))] sm:pb-0"
      onSubmit={(e) => {
        e.preventDefault();
        if (locked.current || busy || !canSave) return;
        setError("");
        try {
          validateOvertimeDraft(draft);
          setPreview({ ...draft, rows: orderedRows });
        } catch (error) {
          setError(message(error));
        }
      }}
    >
      <section className={panel}>
        {duplicateSource && !record && (
          <div className="flex items-center gap-2 border-b bg-primary/5 px-3 py-2 text-xs text-primary">
            <Copy className="size-3.5 shrink-0" />
            <span>
              <strong>{duplicateSource.number}</strong> talebinden kopyalandı — tarih bugün olarak ayarlandı, istediğiniz düzenlemeyi yapıp onaya gönderebilirsiniz.
            </span>
          </div>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 border-b px-3 py-2 sm:grid-cols-1 sm:gap-0 sm:border-0 sm:p-0">
          <h2 className="text-sm font-semibold sm:border-b sm:px-3 sm:py-2.5 sm:text-base">
            {record ? "Mesai Talebini Düzenle" : "Mesai Talebi Oluştur"}
          </h2>
          <label className="grid min-w-0 gap-1.5 text-xs font-medium sm:ml-3 sm:w-[180px] sm:pt-3">
            <span className="sr-only sm:not-sr-only">Tarih</span>
            <Input
              className="h-8 w-[7.5rem] min-w-0 px-1.5 text-xs sm:h-9 sm:w-full sm:px-2 sm:text-sm"
              type="date"
              required
              value={date}
              onChange={(e) => {
                const nextDate = e.target.value;
                setDate(nextDate);
                if (nextDate) {
                  const nextSunday = isOvertimeSunday(nextDate);
                  setRows((old) =>
                    old.map((row) => ({
                      ...row,
                      date: nextDate,
                      regularMinutes: nextSunday ? 0 : 480,
                      breakMinutes: row.breakMinutes,
                      endDate:
                        row.end <= row.start
                          ? nextOvertimeDay(nextDate)
                          : nextDate,
                    })),
                  );
                }
              }}
            />
          </label>
        </div>
        <div className="grid gap-2.5 p-3">
          <Field label="Mesai Gereği">
            <Textarea
              rows={1}
              className="h-12 min-h-12 resize-y"
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-1.5 rounded-lg bg-muted/40 p-1.5 sm:flex sm:flex-wrap sm:gap-2 sm:p-2">
            <Field label="Başlangıç" compact><HalfHourSelect value={start} onChange={setStart} disabled={busy} className="h-8 appearance-none px-0.5 text-center text-xs sm:h-9 sm:appearance-auto sm:px-2 sm:text-left sm:text-sm" /></Field>
            <Field label="Bitiş" compact><HalfHourSelect value={end} onChange={setEnd} disabled={busy} className="h-8 appearance-none px-0.5 text-center text-xs sm:h-9 sm:appearance-auto sm:px-2 sm:text-left sm:text-sm" /></Field>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Saatleri Tümüne Uygula"
              title="Saatleri Tümüne Uygula"
              className="size-8 p-0 sm:h-9 sm:w-auto sm:px-3"
              disabled={!rows.length || busy || !date}
              onClick={() =>
                setRows((old) =>
                  old.map((row) => ({
                    ...row,
                    start,
                    end,
                    date,
                    breakMinutes: effectiveBreakMinutes,
                    regularMinutes: effectiveRegularMinutes,
                    endDate: end <= start ? nextOvertimeDay(date) : date,
                  })),
                )
              }
            >
              <Check className="size-4 sm:hidden" aria-hidden="true" />
              <span className="hidden sm:inline">Saatleri Tümüne Uygula</span>
            </Button>
            <Button
              type="button"
              variant={noBreak ? "default" : "outline"}
              size="sm"
              disabled={busy}
              aria-pressed={noBreak}
              title="Seçilirse 30 dakika mola süresi düşülmez"
              className={cn(
                "col-span-3 h-8 text-xs sm:col-span-1 sm:h-9",
                noBreak
                  ? "bg-amber-600 text-white hover:bg-amber-700"
                  : "border-dashed text-muted-foreground hover:text-foreground",
              )}
              onClick={() => {
                const next = !noBreak;
                setNoBreak(next);
                const nextBreak = next ? 0 : 30;
                setRows(old => old.map(row => ({ ...row, breakMinutes: nextBreak })));
              }}
            >
              {noBreak && <Check className="mr-1.5 size-3.5" aria-hidden="true" />}
              Mola Çıkılmamıştır {noBreak ? "(0 dk)" : "(-30 dk)"}
            </Button>
          </div>
        </div>
        <div className="grid border-t lg:grid-cols-2">
          <section className="min-w-0 border-b p-3 lg:border-b-0 lg:border-r">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Users className="size-4" />
              Personel Seçimi
            </h3>
            <div className="mb-2 grid gap-2 sm:grid-cols-2">
              <Input
                aria-label="Personel ara"
                placeholder="Ad veya görev ara…"
                className="sm:col-span-2"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                className={control}
                aria-label="Personel hat veya departmanı"
                value={personDepartment}
                onChange={(e) => setPersonDepartment(e.target.value)}
              >
                <option value="">Tüm Hat/Departmanlar</option>
                {departments.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </div>
            <div className="max-h-[380px] overflow-auto rounded-lg border">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    <th className="px-2 py-2"><input ref={selectAllRef} type="checkbox" aria-label="Görünen tüm personelleri seç" title="Tümünü seç" aria-checked={someSelected ? 'mixed' : allSelected} checked={allSelected} disabled={busy || !visiblePeople.length} onChange={event => selectPeople(visiblePeople, event.target.checked)} /></th>
                    {["Ad Soyad", "Hat/Departman", "Görev"].map((x, i) => (
                      <th key={i} className={cn("px-2 py-2", i === 2 && "hidden sm:table-cell")}>
                        {x}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {visiblePeople
                    .map((person) => (
                      <tr
                        key={person.id}
                        onClick={(event) => {
                          if (
                            busy ||
                            (event.target as HTMLElement).closest("input")
                          )
                            return;
                          selectPerson(
                            person,
                            !rows.some((row) => row.personId === person.id),
                          );
                        }}
                        className={cn(
                          "cursor-pointer hover:bg-primary/10",
                          busy && "cursor-not-allowed opacity-60",
                          rows.some((row) => row.personId === person.id)
                            ? "bg-primary/5"
                            : "",
                        )}
                      >
                        <td className="px-2 py-2">
                          <input
                            aria-label={`${person.name} seç`}
                            type="checkbox"
                            checked={rows.some(
                              (row) => row.personId === person.id,
                            )}
                            disabled={busy}
                            onChange={(e) =>
                              selectPerson(person, e.target.checked)
                            }
                          />
                        </td>
                        <td className="px-2 py-2 font-medium">
                          {person.name}
                          <RosterOrigin person={person} />
                        </td>
                        <td className="px-2 py-2">
                          {person.department || "—"}
                        </td>
                        <td className="hidden px-2 py-2 sm:table-cell">{person.job || "—"}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
              {!people.some((person) => person.active) && (
                <p className="p-3 text-sm text-muted-foreground">
                  Önce Personeller sekmesinden liste ekleyin.
                </p>
              )}
            </div>
          </section>
          <section className="min-w-0 p-3">
            <h3 className="mb-2 text-sm font-semibold">Seçili Personeller ({rows.length})</h3>
            {!!rows.length && <div className="overflow-hidden rounded-lg border">
              <div className={cn(editableScheduleGrid, "bg-muted/50 px-1.5 py-1 text-[10px] text-muted-foreground")}>
                <span>Ad Soyad</span><span className="text-center">Başlangıç</span><span className="text-center">Bitiş</span><span className="text-right">Mesai</span>
              </div>
              <div className="divide-y sm:max-h-[520px] sm:overflow-y-auto">
                {orderedRows.map(row => <div key={row.id} className="px-1.5 py-1">
                  <div className={cn(editableScheduleGrid)}>
                    <ScheduleName row={row} />
                    <HalfHourSelect compactLabel={`${row.name} iş başlangıcı`} value={row.start} disabled={busy} onChange={start => update(row.id, { start, endDate: row.end <= start ? nextOvertimeDay(row.date) : row.date })} />
                    <HalfHourSelect compactLabel={`${row.name} iş bitişi${row.endDate !== row.date ? ' (ertesi gün)' : ''}`} value={row.end} disabled={busy} onChange={end => update(row.id, { end, endDate: end <= row.start ? nextOvertimeDay(row.date) : row.date })} />
                    <strong title={safeDuration(row)} className="truncate whitespace-nowrap text-right text-[11px] tabular-nums">{safeDuration(row)}</strong>
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-6 sm:w-7" disabled={busy} aria-label={`${row.name} kaldır`} onClick={() => setRows(old => old.filter(item => item.id !== row.id))}><X className="size-3.5" /></Button>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      aria-pressed={row.breakMinutes === 0}
                      title="Mola çıkılmamıştır (seçilirse 30 dk düşülmez)"
                      onClick={() => update(row.id, { breakMinutes: row.breakMinutes === 0 ? 30 : 0 })}
                      className={cn(
                        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2 text-[10px] font-semibold transition-all disabled:opacity-50",
                        row.breakMinutes === 0
                          ? "border-amber-600 bg-amber-600 text-white shadow-xs"
                          : "border-dashed border-amber-400/70 bg-amber-50/50 text-amber-800 hover:bg-amber-100/70 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-300",
                      )}
                    >
                      {row.breakMinutes === 0 ? (
                        <Check className="size-3" aria-hidden="true" />
                      ) : (
                        <span className="size-1.5 rounded-full bg-amber-500/70" aria-hidden="true" />
                      )}
                      Molasız
                    </button>
                    <input
                      type="text"
                      aria-label={`${row.name} kişi açıklaması`}
                      placeholder="Kişi açıklaması (isteğe bağlı)…"
                      maxLength={200}
                      value={row.note || ''}
                      disabled={busy}
                      onChange={event => update(row.id, { note: event.target.value })}
                      className="h-6 min-w-[120px] flex-1 rounded border border-transparent bg-muted/40 px-1.5 text-[11px] text-foreground placeholder:text-muted-foreground/70 focus:border-input focus:bg-background focus:outline-none"
                    />
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        title={`${row.name} için 08:00 - 20:00`}
                        onClick={() => update(row.id, { start: '08:00', end: '20:00', endDate: row.date })}
                        className={cn(
                          "h-5 rounded border px-1.5 text-[10px] font-medium tabular-nums transition-colors disabled:opacity-50",
                          row.start === '08:00' && row.end === '20:00'
                            ? "border-primary/50 bg-primary/10 text-primary"
                            : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        08–20
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        title={`${row.name} için 20:00 - 08:00`}
                        onClick={() => update(row.id, { start: '20:00', end: '08:00', endDate: nextOvertimeDay(row.date) })}
                        className={cn(
                          "h-5 rounded border px-1.5 text-[10px] font-medium tabular-nums transition-colors disabled:opacity-50",
                          row.start === '20:00' && row.end === '08:00'
                            ? "border-primary/50 bg-primary/10 text-primary"
                            : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        20–08
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        title={`${row.name} için 16:00 - 08:00`}
                        onClick={() => update(row.id, { start: '16:00', end: '08:00', endDate: nextOvertimeDay(row.date) })}
                        className={cn(
                          "h-5 rounded border px-1.5 text-[10px] font-medium tabular-nums transition-colors disabled:opacity-50",
                          row.start === '16:00' && row.end === '08:00'
                            ? "border-primary/50 bg-primary/10 text-primary"
                            : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        16–08
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        title={`${row.name} için 08:00 - 00:00`}
                        onClick={() => update(row.id, { start: '08:00', end: '00:00', endDate: nextOvertimeDay(row.date) })}
                        className={cn(
                          "h-5 rounded border px-1.5 text-[10px] font-medium tabular-nums transition-colors disabled:opacity-50",
                          row.start === '08:00' && row.end === '00:00'
                            ? "border-primary/50 bg-primary/10 text-primary"
                            : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        08–00
                      </button>
                    </div>
                  </div>
                </div>)}
              </div>
            </div>}
            {!rows.length && (
              <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
                Listeden personel seçin.
              </p>
            )}
            <div className="mt-2 rounded-lg border bg-muted/35 px-2 py-1.5 text-xs font-semibold">
              Fazla Mesai Süresi:{" "}
              {valid ? overtimeDuration(total) : "Saatleri kontrol edin"}
            </div>
          </section>
        </div>
        {error && (
          <p role="alert" className="px-4 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className={cn("fixed inset-x-0 bottom-0 z-40 flex justify-end gap-2 border-t bg-background p-2 pb-[calc(.5rem+env(safe-area-inset-bottom))] sm:static sm:z-auto sm:p-3", preview && "invisible")}>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={cancel}
          >
            Vazgeç
          </Button>
          <Button
            type="submit"
            disabled={busy || !canSave || !rows.length || !valid}
            className="flex-1 bg-emerald-700 text-white hover:bg-emerald-800 sm:flex-none"
          >
            {busy ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Check className="mr-2 size-4" />
            )}
            Onaya Gönder
          </Button>
        </div>
      </section>
      <Dialog open={!!preview} onOpenChange={open => { if (!open && !busy) setPreview(null); }}>
        <DialogContent className="flex max-h-[94dvh] w-[calc(100%_-_1rem)] max-w-lg flex-col gap-2 rounded-xl p-3 pt-5 sm:p-5" onOpenAutoFocus={event => event.preventDefault()}>
          <DialogTitle>Mesai Talebi Önizlemesi</DialogTitle>
          <DialogDescription>{day(date)} · {preview?.rows.length} personel · {overtimeDuration(total)}</DialogDescription>
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            {preview?.reason.trim() && <p className="mb-2 whitespace-pre-wrap break-words text-xs text-muted-foreground">{preview.reason}</p>}
            <div className="overflow-hidden rounded-lg border">
              <div className={cn(compactScheduleGrid, "bg-muted/50 px-2 py-1 text-[10px] text-muted-foreground")}><span>Ad Soyad</span><span className="text-center">Başlangıç</span><span className="text-center">Bitiş</span><span className="text-right">Mesai</span></div>
              <div className="divide-y">
                {preview?.rows.map(row => <div key={row.id} className="px-2 py-1.5 text-[11px] tabular-nums">
                  <div className={cn(compactScheduleGrid)}><ScheduleName row={row} date={row.date !== date} /><span className="text-center">{row.start}</span><span className="text-center">{row.end}</span><strong className="whitespace-nowrap text-right">{safeDuration(row)}</strong></div>
                  {row.note?.trim() && <p className="mt-0.5 break-words text-[10px] text-muted-foreground">{row.note.trim()}</p>}
                </div>)}
              </div>
            </div>
          </div>
          {error && <p role="alert" className="break-words text-xs text-destructive">{error}</p>}
          <div className="flex shrink-0 justify-end gap-2 border-t pt-2">
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => { setError(''); setPreview(null); }}>Düzenlemeye Dön</Button>
            <Button type="button" size="sm" disabled={busy || !canSave} onClick={() => void submitPreview()}>{busy ? 'Gönderiliyor…' : 'Onaya Gönder'}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </form>
  );
}

function Personnel({
  people,
  busy,
  save,
  link,
  remove,
  purge,
  importRows,
}: {
  people: OvertimeRosterPerson[];
  busy: boolean;
  save: (person: OvertimePerson, expected?: OvertimePerson) => Promise<void>;
  link: (personId: string, userId: string) => Promise<void>;
  remove: (person: OvertimeRosterPerson, deleted: boolean) => Promise<void>;
  purge?: (person: OvertimeRosterPerson) => Promise<void>;
  importRows: (
    rows: OvertimePerson[],
    matches: OvertimeImportMatch[],
  ) => Promise<void>;
}) {
  const [person, setPerson] = React.useState({ ...blankPerson }),
    [search, setSearch] = React.useState(""),
    [error, setError] = React.useState("");
  const [preview, setPreview] = React.useState<{
    rows: OvertimePerson[];
    warnings: string[];
    matches: OvertimeImportMatch[];
  } | null>(null);
  const [approvedMatches, setApprovedMatches] = React.useState<number[]>([]);
  const [editingPersonId, setEditingPersonId] = React.useState<string | null>(
    null,
  );
  const previewMatches = preview?.matches || [];
  const [reading, setReading] = React.useState(false);
  const [showDeleted, setShowDeleted] = React.useState(false);
  const locked = React.useRef(false);
  return (
    <section className={cn(panel, "grid min-w-0 gap-3 p-3 sm:gap-4 sm:p-4")}>
      <h2 className="font-semibold">Personel Listesi</h2>
      <p className="text-xs text-muted-foreground">
        Buradan çıkarılan kişi yalnızca mesai listesinde pasife alınır; ERP
        kullanıcı hesabı silinmez. Aynı isim listede bir kez gösterilir.
      </p>
      <form
        className="grid grid-cols-2 gap-2 xl:grid-cols-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (locked.current) return;
          locked.current = true;
          setError("");
          try {
            await save(person);
            setPerson({ ...blankPerson });
          } catch (error) {
            setError(message(error));
          } finally {
            locked.current = false;
          }
        }}
      >
        <Field label="Ad Soyad">
          <Input
            required
            maxLength={150}
            value={person.name}
            onChange={(e) => setPerson({ ...person, name: e.target.value })}
          />
        </Field>
        <Field label="Hat/Departman">
          <Input
            maxLength={120}
            value={person.department}
            onChange={(e) =>
              setPerson({ ...person, department: e.target.value })
            }
          />
        </Field>
        <Field label="Kısım">
          <Input maxLength={120} value={person.section || ''} onChange={e => setPerson({ ...person, section: e.target.value })} />
        </Field>
        <Field label="Görev">
          <Input
            maxLength={120}
            value={person.job || ""}
            onChange={(e) => setPerson({ ...person, job: e.target.value })}
          />
        </Field>
        <div className="flex items-end gap-1">
          <Button disabled={busy || reading} type="submit">
            {person.id ? "Güncelle" : "Personel Ekle"}
          </Button>
          {person.id && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setPerson({ ...blankPerson })}
            >
              İptal
            </Button>
          )}
        </div>
      </form>
      <div className="grid gap-2 rounded-lg border bg-muted/20 p-3">
        <div className="flex justify-end">
          <Button type="button" variant="outline" size="sm" asChild>
            <a
              href="/templates/mesai-personel-sablonu.xlsx"
              download="Mesai-Personel-Bos-Sablon.xlsx"
            >
              <Download className="mr-2 size-4" />
              Boş Şablon İndir
            </a>
          </Button>
        </div>
        <Field label="Excel / CSV İsim Listesi Yükle (en fazla 5 MB)">
          <Input
            type="file"
            accept=".xlsx,.xls,.csv"
            disabled={busy || reading}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setReading(true);
              setError("");
              setPreview(null);
              setApprovedMatches([]);
              try {
                if (file.size > 5 * 1024 * 1024)
                  throw new Error("Dosya 5 MB sınırını aşıyor.");
                const XLSX = await import("xlsx");
                const book = XLSX.read(await file.arrayBuffer(), {
                  type: "array",
                  cellDates: false,
                });
                if (!book.SheetNames.length)
                  throw new Error("Çalışma sayfası yok.");
                const table = XLSX.utils.sheet_to_json<unknown[]>(
                  book.Sheets[book.SheetNames[0]],
                  { header: 1, raw: false, defval: "" },
                );
                setPreview(parseOvertimePersonnel(table, people));
              } catch (error) {
                setError(message(error));
              } finally {
                setReading(false);
              }
            }}
          />
        </Field>
        <p className="text-xs text-muted-foreground">
          Başlıklar: Ad Soyad · Hat/Departman · Kısım · Görev. ERP hesabı açılmaz.
        </p>
        {reading && <Loader2 className="size-4 animate-spin" />}
        {preview && (
          <>
            <p className="text-sm font-medium">
              {preview.rows.length} yeni personel önizlemede
              {previewMatches.length > 0 &&
                ` · ${previewMatches.length} ad soyad eşleşmesi onay bekliyor`}
            </p>
            {!!previewMatches.length && (
              <section className="grid gap-2 rounded-lg border border-amber-300 bg-amber-50/50 p-3">
                <h3 className="text-sm font-semibold">
                  Aynı Ad Soyad Bulunan Kayıtlar
                </h3>
                <p className="text-xs text-muted-foreground">
                  Yalnızca işaretlediğiniz kişilerin mesai listesindeki
                  hat/departman, kısım ve görev bilgileri güncellenir. İşaretlenmeyenler atlanır;
                  yeni kopya veya kullanıcı hesabı oluşturulmaz. Boş Excel
                  alanları mevcut bilgileri silmez.
                </p>
                {previewMatches.map((match, index) => (
                  <label
                    key={match.sourceRow}
                    className="flex items-start gap-2 rounded-md border bg-background p-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={approvedMatches.includes(index)}
                      disabled={busy}
                      onChange={(e) =>
                        setApprovedMatches((old) =>
                          e.target.checked
                            ? [...old, index]
                            : old.filter((x) => x !== index),
                        )
                      }
                    />
                    <span>
                      <strong>{match.incoming.name}</strong>
                      <span className="block">
                        Mevcut: {match.existing.name} ·{" "}
                        {match.existing.department || "Hat/Departman yok"} ·{" "}
                        {match.existing.section || 'Kısım yok'} ·{' '}
                        {match.existing.job || "Görev yok"}
                      </span>
                      <span className="block">
                        Excel: {match.incoming.department || "Değişmeyecek"} ·{" "}
                        {match.incoming.section || 'Değişmeyecek'} ·{' '}
                        {match.incoming.job || "Değişmeyecek"}
                      </span>
                      <span className="block text-muted-foreground">
                        Mevcut mesai kaydını güncelle
                        {match.existing.active === false
                          ? " · Pasif kalacak"
                          : ""}
                      </span>
                    </span>
                  </label>
                ))}
              </section>
            )}
            <div className="max-h-52 overflow-auto rounded border">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted">
                  <tr>
                    {["Ad Soyad", "Hat/Departman", "Kısım", "Görev"].map((x) => (
                      <th className="p-2" key={x}>
                        {x}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row, i) => (
                    <tr key={i} className="border-t">
                      <td className="p-2">{row.name}</td>
                      <td>{row.department}</td>
                      <td>{row.section || '—'}</td>
                      <td>{row.job}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!!preview.warnings.length && (
              <details className="text-xs">
                <summary>{preview.warnings.length} satır alınmadı</summary>
                {preview.warnings.map((x, i) => (
                  <p key={i}>{x}</p>
                ))}
              </details>
            )}
            <div className="flex gap-2">
              <Button
                disabled={
                  busy || (!preview.rows.length && !approvedMatches.length)
                }
                onClick={async () => {
                  if (locked.current) return;
                  locked.current = true;
                  try {
                    await importRows(
                      preview.rows,
                      previewMatches.filter((_, index) =>
                        approvedMatches.includes(index),
                      ),
                    );
                    setPreview(null);
                  } catch (error) {
                    setError(message(error));
                  } finally {
                    locked.current = false;
                  }
                }}
              >
                Seçilen İşlemleri Onayla
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setPreview(null)}
              >
                İptal
              </Button>
            </div>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Input
        placeholder="Personel, hat/departman, kısım veya görev ara…"
        aria-label="Personel listesinde ara"
        disabled={busy || editingPersonId !== null}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <label className="flex w-fit items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={showDeleted}
          disabled={busy || editingPersonId !== null}
          onChange={(event) => setShowDeleted(event.target.checked)}
        />
        Silinenleri Göster
      </label>
      <div className="max-h-[55dvh] overflow-auto rounded-lg border">
        <table className="w-full table-fixed text-left text-xs sm:table-auto sm:text-sm">
          <thead className="sticky top-0 bg-muted">
            <tr>
              {["Ad Soyad", "Hat/Departman", "Kısım", "Görev", "Durum", "İşlem"].map((x, i) => (
                <th key={x} className={cn("p-2", i > 0 && i < 5 && "hidden sm:table-cell", i === 5 && "w-28 sm:w-auto")}>
                  {x}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {people
              .filter((person) => !!person.deleted === showDeleted)
              .filter((person) =>
                normalized(
                  `${person.name} ${person.department} ${person.section || ''} ${person.job}`,
                ).includes(normalized(search)),
              )
              .sort((a, b) => a.name.localeCompare(b.name, 'tr'))
              .map((item) => (
                <tr key={item.id}>
                  {editingPersonId === item.id ? (
                    <td colSpan={6} className="p-2">
                      <OvertimePersonnelRowEditor
                        key={item.id}
                        person={item}
                        busy={busy}
                        save={save}
                        cancel={() => setEditingPersonId(null)}
                      />
                    </td>
                  ) : (
                    <>
                      <td className="break-words p-2 font-medium">
                        {item.name}
                        <RosterOrigin person={item} />
                        <p className="text-[11px] font-normal text-muted-foreground sm:hidden">{[item.department, item.job, item.deleted ? 'Silindi' : !item.active ? 'Listeden çıkarıldı' : ''].filter(Boolean).join(' · ')}</p>
                        {!item.deleted && !!item.accountCandidates?.length && (
                          <div className="mt-1 grid gap-1 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs font-normal text-amber-950">
                            <span>
                              Aynı ad-soyadda ERP hesabı bulundu. Geçmiş
                              mesaileri koruyarak eşleştirin.
                            </span>
                            {item.accountCandidates.map((account) => (
                              <Button
                                key={account.id}
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-auto min-h-8 whitespace-normal break-all py-1 text-left"
                                disabled={busy || editingPersonId !== null}
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `${item.name} personeli, ${account.name} ERP hesabıyla (${account.id}) eşleştirilsin mi? Geçmiş mesai kayıtları korunur; bu hesap kendi mesailerini görebilir.`,
                                    )
                                  )
                                    void link(item.id, account.id).catch(
                                      (error) => setError(message(error)),
                                    );
                                }}
                              >
                                Hesapla Eşleştir · {account.name} ({account.id})
                              </Button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="hidden p-2 text-xs sm:table-cell">
                        {item.department || "—"}
                      </td>
                      <td className="hidden p-2 text-xs sm:table-cell">{item.section || '—'}</td>
                      <td className="hidden p-2 text-xs sm:table-cell">{item.job || '—'}</td>
                      <td className="hidden p-2 text-xs sm:table-cell">
                        {item.deleted
                          ? "Silindi"
                          : item.active
                            ? "Aktif"
                            : "Listeden çıkarıldı"}
                      </td>
                      <td className="px-1 py-2 sm:p-2">
                        <div className="flex flex-wrap items-center justify-end gap-0.5 sm:justify-start sm:gap-1">
                          {!item.deleted && (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                aria-label={`${item.name} düzenle`}
                                disabled={busy || editingPersonId !== null}
                                onClick={() => setEditingPersonId(item.id)}
                              >
                                <Pencil className="size-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy || editingPersonId !== null}
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `${item.name} ${item.active ? "listeden çıkarılsın" : "yeniden aktifleştirilsin"} mı?`,
                                    )
                                  )
                                    void save(
                                      {
                                        ...item,
                                        active: !item.active,
                                      },
                                      item,
                                    ).catch((error) =>
                                      setError(message(error)),
                                    );
                                }}
                              >
                                {item.active ? "Çıkar" : "Aktifleştir"}
                              </Button>
                            </>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant={item.deleted ? "outline" : "ghost"}
                            className={
                              item.deleted
                                ? ""
                                : "text-destructive hover:text-destructive"
                            }
                            disabled={busy || editingPersonId !== null}
                            onClick={() => {
                              if (
                                window.confirm(
                                  item.deleted
                                    ? `${item.name} personel listesine geri yüklensin mi?`
                                    : `${item.name} mesai personel listesinden silinsin mi? ERP kullanıcı hesabı, geçmiş mesailer ve hesap eşleştirmesi korunur. Silinenleri Göster alanından geri yükleyebilirsiniz.`,
                                )
                              )
                                void remove(item, !item.deleted).catch(
                                  (error) => setError(message(error)),
                                );
                            }}
                          >
                            {item.deleted ? (
                              "Geri Yükle"
                            ) : (
                              <>
                                <Trash2 className="mr-1 size-3.5" />
                                Sil
                              </>
                            )}
                          </Button>
                          {item.deleted && purge && (
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disabled={
                                busy ||
                                editingPersonId !== null ||
                                !!item.userId ||
                                !!item.accountCount ||
                                !!item.linkedAt
                              }
                              title={
                                item.userId ||
                                item.accountCount ||
                                item.linkedAt
                                  ? "ERP hesabı veya eşleştirmesi olan personel kalıcı silinemez."
                                  : "Yalnızca hiç mesai işlemi yapılmamış deneme kayıtları silinebilir."
                              }
                              onClick={() => {
                                const confirmation = window.prompt(
                                  `${item.name} kalıcı silinecek. Bu işlem geri alınamaz. ERP hesabı, eşleştirmesi veya geçmiş mesaisi varsa engellenir. Onaylamak için KALICI SİL yazın.`,
                                );
                                if (confirmation === "KALICI SİL")
                                  void purge(item).catch((error) =>
                                    setError(message(error)),
                                  );
                              }}
                            >
                              Kalıcı Sil
                            </Button>
                          )}
                        </div>
                      </td>
                    </>
                  )}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function MesailerWorkspace() {
  const { hasPermission, isLoading } = useStore();
  const router = useRouter();
  const canManageView = hasPermission("view_overtime"),
    canOwnView = hasPermission("view_own_overtime");
  React.useEffect(() => {
    if (!isLoading && !canManageView && canOwnView)
      router.replace("/mesailerim");
  }, [isLoading, canManageView, canOwnView, router]);
  if (isLoading) return <Loader2 className="m-6 size-6 animate-spin" />;
  if (canManageView) return <OvertimeManagement />;
  if (canOwnView) return <Loader2 className="m-6 size-6 animate-spin" />;
  return (
    <p className="p-6">Mesailer sayfasını görüntüleme yetkiniz bulunmuyor.</p>
  );
}

function OvertimeManagement() {
  const { currentUser, hasPermission, isLoading } = useStore();
  const { toast } = useToast();
  const canView = hasPermission("view_overtime");
  const can = (p: Permission) => canView && hasPermission(p);
  const canViewReports = canViewOvertimeReports(hasPermission);
  const needsPeople = can('create_overtime') || can('edit_overtime') || can('manage_overtime_personnel');
  const canManageRequests = !can('approve_overtime') || canViewReports || can('edit_overtime') || can('delete_overtime') || can('delete_approved_overtime');
  const [defaultRange] = React.useState(recentOvertimeRange);
  const [tab, setTab] = React.useState("new"),
    [edit, setEdit] = React.useState<OvertimeRecord | null>(null),
    [formKey, setFormKey] = React.useState(0);
  const [people, setPeople] = React.useState<OvertimeRosterPerson[]>([]),
    [peopleReady, setPeopleReady] = React.useState(false),
    [peopleBusy, setPeopleBusy] = React.useState(false),
    [error, setError] = React.useState("");
  const [records, setRecords] = React.useState<OvertimeRecord[]>([]),
    [pendingRecords, setPendingRecords] = React.useState<OvertimeRecord[]>([]),
    [selected, setSelected] = React.useState<OvertimeRecord | null>(null),
    [from, setFrom] = React.useState(defaultRange.from),
    [to, setTo] = React.useState(defaultRange.to),
    [range, setRange] = React.useState({ from, to }),
    [cursor, setCursor] = React.useState<QueryDocumentSnapshot>(),
    [more, setMore] = React.useState(false),
    [loading, setLoading] = React.useState(false);
  const [linkedRecord, setLinkedRecord] = React.useState<OvertimeRecord | null>(null);
  const [duplicateSource, setDuplicateSource] = React.useState<OvertimeRecord | null>(null);
  const [listChoice, setListChoice] = React.useState<OvertimeListChoice>({});
  const requestDetailRef = React.useRef<HTMLElement>(null);
  const [bulkRequestKey, setBulkRequestKey] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState(""),
    [history, setHistory] = React.useState<OvertimeEvent[] | null>(null),
    [historyCursor, setHistoryCursor] = React.useState<QueryDocumentSnapshot>(),
    [moreHistory, setMoreHistory] = React.useState(false),
    [historyBusy, setHistoryBusy] = React.useState(false);
  const [month, setMonth] = React.useState(() => overtimeToday().slice(0, 7)),
    [approved, setApproved] = React.useState<ApprovedOvertimeRow[]>([]),
    [approvedCursor, setApprovedCursor] =
      React.useState<QueryDocumentSnapshot>(),
    [approvedMore, setApprovedMore] = React.useState(false),
    [reportMonth, setReportMonth] = React.useState(""),
    [reportPerson, setReportPerson] = React.useState("");
  const [reportMode, setReportMode] = React.useState<'month' | 'week'>('month');
  const [week, setWeek] = React.useState(defaultOvertimeWeek);
  const reportSelection = reportMode === 'month' ? month : `${week.from}/${week.to}`;
  const [busy, setBusy] = React.useState(false);
  const [automaticMail, setAutomaticMail] = React.useState<Record<string, OvertimeAutomaticMailStatus>>({});
  const mailLocks = React.useRef(new Set<string>());
  React.useEffect(() => { setAutomaticMail({}); }, [currentUser?.id]);
  const [reportSearch, setReportSearch] = React.useState("");
  const [reportDepartment, setReportDepartment] = React.useState("");
  const [undoing, setUndoing] = React.useState<string | null>(null);
  const lock = React.useRef(false),
    sequence = React.useRef(0),
    peopleSequence = React.useRef(0),
    approvedSequence = React.useRef(0),
    owner = React.useRef(currentUser?.id),
    selection = React.useRef(selected?.id);
  owner.current = currentUser?.id;
  selection.current = selected?.id;
  const notify = (error: unknown) =>
    toast({
      title: "İşlem tamamlanamadı",
      description: message(error),
      variant: "destructive",
    });
  const execute = async (job: () => Promise<void>) => {
    if (lock.current) throw new Error("Devam eden işlemin bitmesini bekleyin.");
    lock.current = true;
    setBusy(true);
    try {
      await job();
    } catch (error) {
      notify(error);
      throw error;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const loadPeople = React.useCallback(async () => {
    if (!canView || !currentUser) return;
    const id = currentUser.id,
      version = ++peopleSequence.current;
    setPeopleBusy(true);
    try {
      const result = await listOvertimePersonnel();
      if (owner.current !== id || version !== peopleSequence.current) return;
      setPeople(result.rows);
      setPeopleReady(true);
      if (result.capped) setError("İlk 2.000 personel / kullanıcı yüklendi.");
    } catch (error) {
      if (owner.current === id && version === peopleSequence.current)
        setError(message(error));
    } finally {
      if (owner.current === id && version === peopleSequence.current)
        setPeopleBusy(false);
    }
  }, [currentUser?.id, canView]);
  const load = React.useCallback(
    async (
      bounds: { from: string; to: string },
      after?: QueryDocumentSnapshot,
    ) => {
      if (!canView || !currentUser) return;
      const id = currentUser.id,
        version = ++sequence.current;
      setLoading(true);
      setError("");
      try {
        const [result, pending] = after
          ? [await listOvertime(bounds.from, bounds.to, after), null]
          : await Promise.all([listOvertime(bounds.from, bounds.to), listPendingOvertime()]);
        if (owner.current !== id || version !== sequence.current) return;
        setRecords((old) =>
          after
            ? [
                ...old,
                ...result.rows.filter(
                  (row) => !old.some((x) => x.id === row.id),
                ),
              ]
            : result.rows,
        );
        if (pending !== null) setPendingRecords(pending);
        setCursor(result.cursor);
        setMore(result.more);
        setRange(bounds);
      } catch (error) {
        if (owner.current === id && version === sequence.current)
          setError(message(error));
      } finally {
        if (version === sequence.current) setLoading(false);
      }
    },
    [currentUser?.id, canView],
  );
  React.useEffect(() => {
    setPeople([]);
    setPeopleReady(false);
    setRecords([]);
    setPendingRecords([]);
    setSelected(null);
    setLinkedRecord(null);
    setListChoice({});
    setBulkRequestKey(null);
    setApproved([]);
    setReportMonth("");
    setReportPerson("");
    setReportSearch("");
    setApprovedCursor(undefined);
    setApprovedMore(false);
    setEdit(null);
    setDuplicateSource(null);
    const personnelShortcut = new URLSearchParams(window.location.search).get('tab') === 'personnel' && hasPermission('manage_overtime_personnel');
    setTab(personnelShortcut ? 'personnel' : hasPermission("create_overtime") ? "new" : "requests");
    setFormKey((x) => x + 1);
    if (canView) {
      if (needsPeople) void loadPeople();
      void load({ from, to });
    }
    return () => {
      sequence.current++;
      peopleSequence.current++;
      approvedSequence.current++;
    };
  }, [currentUser?.id, canView, needsPeople, loadPeople, load]);
  React.useEffect(() => {
    setHistory(null);
    setHistoryCursor(undefined);
    setMoreHistory(false);
  }, [selected?.id, selected?.revision]);
  React.useEffect(() => {
    if (!canView || !currentUser) return;
    let active = true;
    const open = async (id: string) => {
      if (!/^[\w-]{1,128}$/.test(id)) return;
      const actor = currentUser.id;
      try {
        const snap = await getDocFromServer(doc(db, 'overtimeRequests', id));
        if (!active || owner.current !== actor) return;
        if (!snap.exists() || snap.data().deleted) { setError('Bildirimdeki mesai talebi bulunamadı.'); return; }
        setSearch('');
        const record = { ...snap.data(), id: snap.id } as OvertimeRecord;
        setListChoice({ recordId: id });
        setLinkedRecord(record); setTab('requests');
      } catch { if (active) setError('Mesai bildiriminin kaydı açılamadı.'); }
    };
    const fromUrl = () => void open(new URLSearchParams(window.location.search).get('notificationRecord') || '');
    const fromEvent = (event: Event) => void open((event as CustomEvent<string>).detail);
    fromUrl(); window.addEventListener('popstate', fromUrl); window.addEventListener('medef:open-overtime', fromEvent);
    return () => { active = false; window.removeEventListener('popstate', fromUrl); window.removeEventListener('medef:open-overtime', fromEvent); };
  }, [canView, currentUser?.id]);
  const refreshSelected = async (id: string) => {
    const actor = owner.current;
    const snap = await getDocFromServer(doc(db, "overtimeRequests", id));
    const record = snap.exists() && !snap.data().deleted ? ({ ...snap.data(), id: snap.id } as OvertimeRecord) : null;
    if (owner.current === actor) setSelected(record);
    return record;
  };
  const invalidateApprovedReport = () => {
    approvedSequence.current++;
    setApproved([]);
    setReportMonth("");
    setApprovedCursor(undefined);
    setApprovedMore(false);
    setLoading(false);
  };
  const updateAutomaticMail = React.useCallback((id: string, value: OvertimeAutomaticMailStatus) => {
    setAutomaticMail(old => ({ ...old, [id]: value }));
  }, []);
  const sendAutomaticMail = async (id: string) => {
    if (!currentUser || mailLocks.current.has(id)) return;
    const actor = currentUser.id;
    mailLocks.current.add(id);
    updateAutomaticMail(id, { state: 'sending' });
    try {
      const result = await automaticOvertimeMailRequest(id, true);
      if (owner.current === actor) updateAutomaticMail(id, result);
    } catch (error) {
      // The approval has already committed. Never report it as a failed save or
      // ask the user to approve twice because SMTP/network acknowledgement failed.
      if (owner.current !== actor) return;
      try {
        const saved = await automaticOvertimeMailRequest(id);
        if (owner.current === actor) updateAutomaticMail(id, saved.state === 'sent' ? saved : { ...saved, error: (error as Error).message });
      } catch {
        if (owner.current === actor) updateAutomaticMail(id, { state: 'unknown', error: (error as Error).message });
      }
    } finally { mailLocks.current.delete(id); }
  };
  const mutate = (change: Parameters<typeof changeOvertime>[2]) => {
    if (!currentUser || !selected) return;
    const record = selected,
      actor = currentUser.id;
    void execute(async () => {
      await changeOvertime(actor, record, change);
      if (owner.current !== actor) return;
      // Independent of push permissions, browser notification capabilities and
      // the fire-and-forget notification outbox. Both paths share one mail key.
      const mailDelivery = change.kind === 'review' ? sendAutomaticMail(record.id) : undefined;
      invalidateApprovedReport();
      if (change.kind === "delete") {
        setSelected(null);
        setLinkedRecord(old => old?.id === record.id ? null : old);
      } else await refreshSelected(record.id);
      await load(range);
      toast({ title: "Mesai işlemi kaydedildi" });
      await mailDelivery;
    }).catch(() => {});
  };
  const applyRequest = (record: OvertimeRecord) => {
    setRecords(old => old.map(value => value.id === record.id ? record : value));
    setPendingRecords(old => old.map(value => value.id === record.id ? record : value).filter(value => !value.deleted && value.rows.some(row => row.decision === 'pending')));
    setLinkedRecord(old => old?.id === record.id ? record : old);
  };
  const undoRow = (record: OvertimeRecord, row: OvertimeRow) => {
    if (!can('approve_overtime') || !currentUser || lock.current || row.decision === 'pending' || row.actualMinutes != null) return;
    const previous = row.decision === 'approved' ? 'onay' : 'red';
    if (!window.confirm(`${row.name} için ${previous} kararı geri alınsın mı? Mesai yeniden onay bekleyecek.`)) return;
    const actor = currentUser.id;
    void execute(async () => {
      setUndoing(`${record.id}--${row.id}`);
      try {
        const saved = await changeOvertime(actor, record, { kind: 'undo_decision', id: row.id });
        if (owner.current !== actor) return;
        applyRequest(saved);
        invalidateApprovedReport();
        setAutomaticMail(old => {
          const next = { ...old };
          delete next[record.id];
          return next;
        });
        setListChoice({ key: 'status-pending' });
        toast({ title: 'Karar geri alındı', description: `${row.name} yeniden onay bekliyor.` });
      } finally {
        if (owner.current === actor) setUndoing(null);
      }
    }).catch(() => {});
  };
  const [confirmApproveAllOpen, setConfirmApproveAllOpen] = React.useState(false);
  const reviewRows = (items: OvertimeReviewItem[], decision: 'approved' | 'rejected', note: string) => execute(async () => {
    if (!currentUser || !can('approve_overtime')) throw new Error('Mesai onay yetkiniz yok.');
    if (activeDaily && items.length) setListChoice({ key: activeDaily.key });
    if (decision === 'approved') {
      for (const item of items) for (const row of item.record.rows) {
        if (item.ids.includes(row.id)) overtimeMinutes(row);
      }
    }
    const actor = currentUser.id;
    const saved: OvertimeRecord[] = [];
    let count = 0;
    try {
      for (const item of items) {
        if (owner.current !== actor) return;
        const record = await changeOvertime(actor, item.record, { kind: 'review', ids: item.ids, decision, note });
        if (owner.current !== actor) return;
        saved.push(record); count += item.ids.length;
        applyRequest(record);
      }
    } catch (error) {
      const failed = items[saved.length]?.record;
      if (failed && owner.current === actor) {
        try {
          const snap = await getDocFromServer(doc(db, 'overtimeRequests', failed.id));
          if (owner.current === actor) {
            if (snap.exists() && !snap.data().deleted) applyRequest({ ...snap.data(), id: snap.id } as OvertimeRecord);
            else {
              setRecords(old => old.filter(record => record.id !== failed.id));
              setPendingRecords(old => old.filter(record => record.id !== failed.id));
              setLinkedRecord(old => old?.id === failed.id ? null : old);
            }
          }
        } catch { /* The next refresh can recover connectivity. */ }
      }
      throw new Error(`${count} kayıt kaydedildi, ${items.reduce((sum, item) => sum + item.ids.length, 0) - count} kayıt işlenemedi. ${message(error)}`);
    } finally {
      if (saved.length && owner.current === actor) {
        invalidateApprovedReport();
        for (const record of saved) {
          if (!record.rows.some(row => row.decision === 'pending') && record.rows.some(row => row.decision === 'approved')) void sendAutomaticMail(record.id);
        }
      }
    }
    toast({ title: decision === 'approved' ? `${count} mesai onaylandı` : `${count} mesai reddedildi` });
  });
  const showHistory = async (append = false) => {
    if (!selected || historyBusy) return;
    const id = selected.id,
      actor = owner.current;
    setHistoryBusy(true);
    try {
      const result = await overtimeHistory(
        id,
        append ? historyCursor : undefined,
      );
      if (owner.current !== actor || selection.current !== id) return;
      setHistory((old) =>
        append ? [...(old || []), ...result.rows] : result.rows,
      );
      setHistoryCursor(result.cursor);
      setMoreHistory(result.more);
    } catch (error) {
      notify(error);
    } finally {
      setHistoryBusy(false);
    }
  };
  const loadApproved = async (append = false) => {
    if (!canViewReports) return;
    const actor = owner.current,
      chosen = reportSelection;
    const version = ++approvedSequence.current;
    if (append && reportMonth !== chosen) {
      setError("Tarih değişti; önce Getir düğmesine basın.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const bounds = reportMode === 'month' ? overtimeMonthRange(month) : overtimeReportRange(week.from, week.to);
      const result = await listApprovedOvertime(
        bounds.from,
        bounds.to,
        append ? approvedCursor : undefined,
      );
      if (owner.current !== actor || version !== approvedSequence.current)
        return;
      setApproved((old) =>
        append
          ? [
              ...old,
              ...result.rows.filter((row) => !old.some((x) => x.id === row.id)),
            ]
          : result.rows,
      );
      setApprovedCursor(result.cursor);
      setApprovedMore(result.more);
      setReportMonth(chosen);
    } catch (error) {
      if (version === approvedSequence.current) setError(message(error));
    } finally {
      if (version === approvedSequence.current) setLoading(false);
    }
  };
  const exportRecord = (record: OvertimeRecord, mode: "pdf" | "print") =>
    void execute(async () => {
      const { exportOvertimeReport } = await import("@/lib/overtime-report");
      await exportOvertimeReport(record, mode);
    }).catch(() => {});
  const reportDepartments = [...new Set(approved.map(item => overtimeReportDepartment(item.row)).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'tr'));
  const approvedForReport = approved.filter(item => matchesOvertimeReportFilters(item.row, {
    personId: reportPerson,
    search: reportSearch,
    department: reportDepartment,
  }));
  const monthlyRows = approvedForReport.map((item) => ({ ...item.row, id: item.id }));
  const approvedReportLists = groupApprovedOvertimeRows(approvedForReport);
  const reportReasons = [...new Set(approvedForReport.map(item => item.reason?.trim()).filter(Boolean))];
  const monthlyRecord: OvertimeRecord = {
    id: "monthly",
    number: `MESAİ-${reportMonth.replace('/', '_')}${reportPerson || reportSearch.trim() ? "-PERSONEL" : ""}`,
    revision: 1,
    department: reportDepartment || (reportPerson
      ? monthlyRows[0]?.department || "Tüm Birimler"
      : "Tüm Birimler"),
    reason: reportReasons.length
      ? reportReasons.join(' · ')
      : `${reportMode === 'week' ? 'Haftalık' : 'Aylık'} onaylanan mesailer${reportSearch.trim() ? ` · ${reportSearch.trim()}` : ""}`,
    rows: monthlyRows,
    startDate: reportMode === 'week' ? week.from : `${month}-01`,
    endDate: reportMode === 'week' ? week.to : /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? overtimeMonthRange(month).to : '',
    createdBy: currentUser?.id || "",
    createdByName: currentUser?.name || "",
    createdAt: new Date().toISOString(),
    updatedAt: "",
    deleted: false,
  };
  const monthlySummary = summarizeOvertimeMinutes(monthlyRows);
  const reportReady =
    reportMonth === reportSelection &&
    !loading &&
    !error &&
    !approvedMore &&
    !monthlySummary.invalidCount;
  const visibleRequests = linkedRecord && !records.some(record => record.id === linkedRecord.id) ? [linkedRecord, ...records] : records;
  const requestGroups = groupOvertimeByDecision(visibleRequests, search, pendingRecords);
  const activeDaily = pickOvertimeDecisionList(requestGroups, listChoice.key, listChoice.recordId);
  const activeRequestList = activeDaily?.rows.find(list => list.records[0]?.id === listChoice.recordId) || activeDaily?.rows[0] || null;
  const tabs = [
    ...(can("create_overtime") || edit
      ? [["new", edit ? "Talebi Düzenle" : "Yeni Mesai Talebi"]]
      : []),
    ["requests", "Mesai Talepleri"],
    ...(canViewReports ? [["approved", "Onaylananlar / Raporlar"]] : []),
    ...(can("manage_overtime_personnel") ? [["personnel", "Personeller"]] : []),
  ];
  if (isLoading) return <Loader2 className="m-6 size-6 animate-spin" />;
  if (!canView)
    return (
      <p className="p-6">Mesailer sayfasını görüntüleme yetkiniz bulunmuyor.</p>
    );
  return (
    <main className="grid w-full min-w-0 gap-3">
      <header className="flex items-center gap-2">
        <CalendarDays className="size-7" />
        <h1 className="text-lg font-semibold sm:text-2xl">Mesai Talepleri</h1>
        {["new", "personnel"].includes(tab) && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="ml-auto"
            disabled={busy || peopleBusy}
            onClick={() => void loadPeople()}
          >
            <RefreshCw
              className={cn("mr-1 size-3.5", peopleBusy && "animate-spin")}
            />
            Personel Yenile
          </Button>
        )}
      </header>
      <nav
        className="flex flex-wrap gap-0.5 border-b pb-1 sm:gap-1 sm:pb-2"
        aria-label="Mesai sayfaları"
      >
        {tabs.map(([value, label]) => (
          <Button
            key={value}
            variant={tab === value ? "default" : "ghost"}
            size="sm"
            className="h-7 px-2 text-xs sm:h-9 sm:px-3 sm:text-sm"
            disabled={busy}
            onClick={() => {
              setTab(value);
              setError("");
              if (value === "new") {
                setEdit(null);
                setFormKey((x) => x + 1);
              }
              if (value === "approved" && reportMode === 'month' && !reportMonth) void loadApproved();
            }}
          >
            {label}
          </Button>
        ))}
      </nav>
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-lg border border-red-200 p-3 text-sm text-destructive"
        >
          {error}
          {!peopleReady && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void loadPeople()}
            >
              Tekrar Dene
            </Button>
          )}
        </div>
      )}
      {tab === "new" &&
        (peopleBusy && !peopleReady ? (
          <Loader2 className="size-5 animate-spin" />
        ) : (
          peopleReady && (
            <MesaiEditor
              key={formKey}
              record={edit}
              duplicateSource={duplicateSource}
              people={people}
              busy={busy || peopleBusy}
              canSave={edit ? can("edit_overtime") : can("create_overtime")}
              cancel={() => {
                setEdit(null);
                setDuplicateSource(null);
                setTab("requests");
              }}
              save={(draft, id) =>
                execute(async () => {
                  const actor = currentUser!.id;
                  if (edit)
                    await changeOvertime(actor, edit, { kind: "edit", draft });
                  else await createOvertime(actor, id, draft);
                  if (owner.current !== actor) return;
                  invalidateApprovedReport();
                  const saved = await refreshSelected(id);
                  if (owner.current !== actor) return;
                  const savedDate = saved?.startDate || overtimeToday();
                  setSelected(null);
                  setLinkedRecord(null);
                  setListChoice({ recordId: id });
                  setFrom(savedDate);
                  setTo(savedDate);
                  await load({ from: savedDate, to: savedDate });
                  if (owner.current !== actor) return;
                  setEdit(null);
                  setDuplicateSource(null);
                  setFormKey((x) => x + 1);
                  setTab("requests");
                  toast({ title: "Mesai talebi onaya gönderildi" });
                })
              }
            />
          )
        ))}
      {tab === "personnel" &&
        can("manage_overtime_personnel") &&
        (peopleBusy && !peopleReady ? (
          <Loader2 className="size-5 animate-spin" />
        ) : (
          <Personnel
            people={people}
            busy={busy}
            purge={
              can("purge_overtime_personnel")
                ? (person) =>
                    execute(async () => {
                      await purgeOvertimePerson(person);
                      await loadPeople();
                      toast({
                        title: "Kullanılmamış deneme personeli kalıcı silindi",
                      });
                    })
                : undefined
            }
            remove={(person, deleted) =>
              execute(async () => {
                await setOvertimePersonDeleted(
                  currentUser!.id,
                  person,
                  deleted,
                );
                await loadPeople();
                toast({
                  title: deleted
                    ? "Personel listeden silindi; geçmiş mesailer ve ERP hesabı korundu"
                    : "Personel geri yüklendi",
                });
              })
            }
            link={(personId, userId) =>
              execute(async () => {
                await linkOvertimeAccount(currentUser!.id, personId, userId);
                await loadPeople();
                toast({
                  title: "ERP hesabı eşleştirildi; geçmiş mesailer korundu",
                });
              })
            }
            save={(person, expected) =>
              execute(async () => {
                await saveOvertimePerson(currentUser!.id, person, expected);
                await loadPeople();
                toast({ title: "Personel listesi güncellendi" });
              })
            }
            importRows={(rows, matches) =>
              execute(async () => {
                for (const match of matches) {
                  await saveOvertimePerson(
                    currentUser!.id,
                    {
                      ...match.existing,
                      department:
                        match.incoming.department || match.existing.department,
                      section: match.incoming.section || match.existing.section || '',
                      job: match.incoming.job || match.existing.job,
                    },
                    match.existing,
                  );
                }
                const count = rows.length
                  ? await importOvertimePersonnel(currentUser!.id, rows)
                  : 0;
                await loadPeople();
                toast({
                  title: `${count} yeni personel eklendi · ${matches.length} eşleşme işlendi`,
                });
              })
            }
          />
        ))}
      {tab === "requests" && (
        <>
          <section className={cn(panel, "p-2 sm:p-3")}>
            <form
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-1 sm:flex sm:flex-wrap sm:gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (busy || loading) return;
                setSelected(null);
                setLinkedRecord(null);
                void load({ from, to });
              }}
            >
              <Field label="İlk Tarih" compact>
                <Input
                  type="date"
                  className={cn(filterControl, "w-full sm:h-9 sm:w-auto sm:px-2 sm:text-sm")}
                  required
                  value={from}
                  disabled={busy}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </Field>
              <Field label="Son Tarih" compact>
                <Input
                  type="date"
                  className={cn(filterControl, "w-full sm:h-9 sm:w-auto sm:px-2 sm:text-sm")}
                  required
                  value={to}
                  disabled={busy}
                  onChange={(e) => setTo(e.target.value)}
                />
              </Field>
              <Button type="submit" size="sm" className="h-7 px-2 text-xs sm:h-9 sm:px-3 sm:text-sm" disabled={loading || busy}>
                <RefreshCw
                  className={cn("mr-1 hidden size-4 sm:inline", loading && "animate-spin")}
                />
                Getir
              </Button>
              <Input
                className={cn(filterControl, "col-span-3 flex-1 sm:h-9 sm:min-w-[180px] sm:px-2 sm:text-sm")}
                placeholder="Personel veya hat ara"
                value={search}
                disabled={busy}
                onChange={(e) => setSearch(e.target.value)}
              />
            </form>
            <p className="mt-1 text-[11px] text-muted-foreground sm:mt-2 sm:text-xs">
              Mesai tarihi: {overtimeDateLabel(range.from)} – {overtimeDateLabel(range.to)} ·{" "}
              {records.length} kayıt yüklendi · Bekleyenler tarihten bağımsız listelenir
            </p>
          </section>
          <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-4">
            <aside className={cn(panel, 'min-w-0 space-y-2.5 p-2.5 lg:p-3')}>
              <nav aria-label="Mesai durumu listeleri" className="grid grid-cols-3 gap-1">
                {requestGroups.map(group => {
                  const key = group.key;
                  const active = key === activeDaily?.key;
                  const tone = group.id === 'pending' ? 'text-amber-800 dark:text-amber-300' : group.id === 'approved' ? 'text-emerald-800 dark:text-emerald-300' : 'text-red-800 dark:text-red-300';
                  const shortLabel = group.id === 'pending' ? 'Bekleyen' : group.id === 'approved' ? 'Onaylanan' : 'Reddedilen';
                  return <button key={key} type="button" aria-pressed={active} disabled={busy} title={group.label} onClick={() => { setBulkRequestKey(null); setListChoice({ key }); }}
                    className={cn('flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-1.5 text-center text-[11px] font-semibold leading-tight hover:bg-muted disabled:opacity-60', tone,
                      active ? group.id === 'pending' ? 'border-amber-500/60 bg-amber-500/10' : group.id === 'approved' ? 'border-emerald-500/60 bg-emerald-500/10' : 'border-red-500/60 bg-red-500/10' : 'border-border')}>
                    <span className="truncate">{shortLabel}</span>
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums">{group.rows.length}</span>
                  </button>;
                })}
              </nav>

              <div className="border-t pt-2">
                <div className="mb-1.5 flex items-center justify-between gap-2 px-1 text-[11px] font-medium text-muted-foreground">
                  <span>{activeDaily?.label || 'Mesai Talepleri'}</span>
                  <span className="tabular-nums">{activeDaily?.rows.length || 0} talep</span>
                </div>
                {activeDaily?.id === 'pending' && can('approve_overtime') && activeDaily.rows.length > 0 && (() => {
                  const totalPendingRows = activeDaily.rows.reduce((sum, list) => {
                    const req = list.records[0];
                    const rows = list.shownRows?.get(req.id) ?? req.rows;
                    return sum + rows.filter(r => r.decision === 'pending').length;
                  }, 0);
                  if (totalPendingRows === 0) return null;
                  return (
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy || loading}
                      onClick={() => setConfirmApproveAllOpen(true)}
                      className="mb-2 h-8 w-full bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1.5 h-3.5 w-3.5" />}
                      Tümünü Onayla ({activeDaily.rows.length} talep)
                    </Button>
                  );
                })()}
                {loading && !records.length ? (
                  <p className="px-1 py-3 text-xs text-muted-foreground">Yükleniyor…</p>
                ) : !activeDaily?.rows.length ? (
                  <p className="px-1 py-3 text-xs text-muted-foreground">Bu durumda mesai talebi yok.</p>
                ) : (
                  <nav aria-label="Mesai talepleri listesi" className="max-h-[42vh] space-y-1.5 overflow-y-auto pr-0.5 lg:max-h-[65vh]">
                    {activeDaily.rows.map(list => {
                      const request = list.records[0];
                      const selectedItem = activeRequestList?.key === list.key;
                      const visibleRows = list.shownRows?.get(request.id) ?? request.rows;
                      const entryCount = visibleRows.length;
                      const departmentNames = [...new Set(visibleRows.map(row => row.department?.trim()).filter(Boolean))].join(', ')
                        || (request.department && request.department !== 'Birden Fazla Hat/Departman' ? request.department : '');
                      const cardSummary = [departmentNames, request.reason?.trim()].filter(Boolean).join(' / ');
                      const activeBorder = activeDaily.id === 'pending'
                        ? 'border-amber-500/60 bg-amber-500/10'
                        : activeDaily.id === 'approved'
                          ? 'border-emerald-500/60 bg-emerald-500/10'
                          : 'border-red-500/60 bg-red-500/10';
                      return (
                        <button
                          key={list.key}
                          type="button"
                          aria-pressed={selectedItem}
                          disabled={busy}
                          onClick={() => {
                            setBulkRequestKey(null);
                            setListChoice({ key: activeDaily.key, recordId: request.id });
                            if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                              window.requestAnimationFrame(() => requestDetailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
                            }
                          }}
                          className={cn(
                            'w-full rounded-lg border px-2.5 py-2 text-left transition-colors hover:bg-muted/60 disabled:opacity-60',
                            selectedItem ? activeBorder : 'border-border bg-background/60',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="min-w-0 truncate text-xs font-semibold text-foreground">
                              {list.label || 'Mesai Talebi'}
                            </span>
                            <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
                              {entryCount} kişi
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span className="min-w-0 truncate">{list.creator || '—'}</span>
                            <span className="shrink-0 tabular-nums">{overtimeDateLabel(list.date)}</span>
                          </div>
                          {cardSummary && (
                            <p className="mt-1 whitespace-pre-wrap break-words text-[10px] leading-snug text-muted-foreground/85">
                              {cardSummary}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </nav>
                )}
              </div>

              {more && <Button size="sm" variant="outline" className="w-full" disabled={loading || busy} onClick={() => void load(range, cursor)}>Sonraki 50 Kayıt</Button>}
            </aside>
            {loading && !records.length ? <p className="p-3 text-sm text-muted-foreground">Yükleniyor…</p> : activeDaily && <section ref={requestDetailRef} className="grid min-w-0 scroll-mt-4 gap-3" aria-label={activeDaily.label}>
              {!activeRequestList ? (
                <p className={cn(panel, 'p-4 text-sm text-muted-foreground')}>Bu listede mesai yok.</p>
              ) : (() => {
                const list = activeRequestList;
                const request = list.records[0];
                const mailState = activeDaily.id === 'approved' && request.rows.every(row => row.decision !== 'pending') ? automaticMail[request.id]?.state : undefined;
                return <OvertimeDailyList key={list.key} group={list} busy={busy} canApprove={can('approve_overtime')} canExport={can('export_overtime')} complete
                  onManage={canManageRequests ? setSelected : undefined}
                  onDuplicate={(activeDaily.id === 'approved' || activeDaily.id === 'pending') && can('create_overtime') ? (source) => {
                    setEdit(null);
                    setDuplicateSource(source);
                    setFormKey(x => x + 1);
                    setTab('new');
                    if (!peopleReady) void loadPeople();
                    toast({ title: `${source.number} kopyalandı`, description: 'Düzenleme ekranına aktarıldı.' });
                  } : undefined}
                  onReview={reviewRows} onUndo={can('approve_overtime') ? undoRow : undefined}
                  undoing={undoing} selectionActive={bulkRequestKey === list.key} onActivateSelection={() => setBulkRequestKey(list.key)}
                  onReport={mode => exportRecord(dailyOvertimeReport(list), mode)}
                  mailStatus={mailState && mailState !== 'not_final' ? [overtimeAutomaticMailLabel(mailState)] : []} />;
              })()}
            </section>}
          </div>
          <Dialog open={confirmApproveAllOpen} onOpenChange={open => { if (!busy) setConfirmApproveAllOpen(open); }}>
            <DialogContent className="max-w-md rounded-lg p-5">
              <DialogTitle>Tüm Bekleyen Talepleri Onayla</DialogTitle>
              <DialogDescription>
                {(() => {
                  const pendingLists = activeDaily?.id === 'pending' ? activeDaily.rows : [];
                  const totalRows = pendingLists.reduce((sum, list) => {
                    const req = list.records[0];
                    const rows = list.shownRows?.get(req.id) ?? req.rows;
                    return sum + rows.filter(r => r.decision === 'pending').length;
                  }, 0);
                  return `Listelenen ${pendingLists.length} talepteki toplam ${totalRows} bekleyen personel mesaisini toplu olarak onaylamak istediğinize emin misiniz?`;
                })()}
              </DialogDescription>
              <div className="mt-4 flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setConfirmApproveAllOpen(false)}>
                  İptal
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                  onClick={() => {
                    const pendingLists = activeDaily?.id === 'pending' ? activeDaily.rows : [];
                    const items: OvertimeReviewItem[] = pendingLists
                      .map(list => {
                        const req = list.records[0];
                        const rows = list.shownRows?.get(req.id) ?? req.rows;
                        const ids = rows.filter(r => r.decision === 'pending').map(r => r.id);
                        return { record: req, ids };
                      })
                      .filter(item => item.ids.length > 0);
                    setConfirmApproveAllOpen(false);
                    if (items.length > 0) void reviewRows(items, 'approved', '');
                  }}
                >
                  {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1.5 h-3.5 w-3.5" />}
                  Evet, Tümünü Onayla
                </Button>
              </div>
            </DialogContent>
          </Dialog>
          <Dialog open={!!selected} onOpenChange={open => { if (!open && !busy) setSelected(null); }}>
            <DialogContent className="max-h-[90dvh] w-[calc(100%_-_1rem)] overflow-y-auto rounded-lg p-3 pt-5">
              <DialogTitle>Talep İşlemleri</DialogTitle>
              <DialogDescription>{selected?.number}</DialogDescription>
            {selected ? (
              <div className="grid min-w-0 gap-3">
                <OvertimeAutomaticMailStatusPanel key={`${currentUser?.id}-${selected.id}`} sourceId={selected.id} revision={selected.revision} status={automaticMail[selected.id]} onStatus={updateAutomaticMail} canRetry={can('approve_overtime') || can('send_overtime_email')} onRetry={() => void sendAutomaticMail(selected.id)} />
                <section className={panel}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
                    <div>
                      <h2 className="font-semibold">{selected.number}</h2>
                      <p className="text-xs text-muted-foreground">
                        {selected.department} · Mesai Talep Eden:{" "}
                        {selected.createdByName}
                      </p>
                      {selected.reason && <p className="mt-1 whitespace-pre-wrap break-words text-xs">{selected.reason}</p>}
                    </div>
                    <Status rows={selected.rows} />
                  </div>
                  <div className="flex flex-wrap gap-2 p-3">
                    {can("edit_overtime") &&
                      !selected.rows.some(
                        (row) => row.decision === "approved",
                      ) && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setEdit(selected);
                            setFormKey((x) => x + 1);
                            setTab("new");
                          }}
                        >
                          <Pencil className="mr-1 size-4" />
                          Düzenle
                        </Button>
                      )}
                    {(selected.rows.some((row) => row.decision === "approved")
                      ? can("delete_approved_overtime")
                      : can("delete_overtime")) && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              selected.rows.some(
                                (row) => row.decision === "approved",
                              )
                                ? `${selected.number} ONAYLANMIŞ mesai talebi listeden ve aylık rapordan kaldırılsın mı? İşlem geçmişi korunur.`
                                : "Mesai talebi listeden kaldırılsın mı?",
                            )
                          )
                            mutate({ kind: "delete" });
                        }}
                      >
                        <Trash2 className="mr-1 size-4" />
                        Sil
                      </Button>
                    )}
                    {can("export_overtime") && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => exportRecord(selected, "pdf")}
                        >
                          <Download className="mr-1 size-4" />
                          PDF İndir
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => exportRecord(selected, "print")}
                        >
                          <Printer className="mr-1 size-4" />
                          Yazdır
                        </Button>
                      </>
                    )}
                    {selected.rows.some(
                      (row) => row.decision === "approved",
                    ) && (
                      <span className="self-center text-xs text-emerald-700">
                        Onaylı kayıt · Düzenlemeye kapalı
                      </span>
                    )}
                  </div>
                </section>
                <section className={cn(panel, "p-3")}>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={historyBusy}
                    onClick={() =>
                      history === null ? void showHistory() : setHistory(null)
                    }
                  >
                    <History className="mr-1 size-4" />
                    İşlem Geçmişi
                  </Button>
                  {history && (
                    <div className="mt-2 grid max-h-56 gap-3 overflow-y-auto">
                      {history.map((event) => (
                        <div key={event.id} className="border-l-2 pl-2 text-xs">
                          <strong>{event.action}</strong>
                          <p>
                            {event.actorName} ·{" "}
                            {new Date(event.at).toLocaleString("tr-TR", {
                              timeZone: "Asia/Famagusta",
                            })}
                          </p>
                          <p className="whitespace-pre-wrap break-words text-muted-foreground">
                            {event.detail}
                          </p>
                        </div>
                      ))}
                      {moreHistory && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={historyBusy}
                          onClick={() => void showHistory(true)}
                        >
                          Önceki 10 İşlem
                        </Button>
                      )}
                    </div>
                  )}
                </section>
              </div>
            ) : null}
            </DialogContent>
          </Dialog>
        </>
      )}
      {tab === "approved" && canViewReports && (
        <section className={cn(panel, "grid min-w-0 gap-2 p-2 sm:p-3")}>
          <div className="flex flex-wrap gap-1.5">
            {(['month', 'week'] as const).map(mode => <Button key={mode} size="sm" className="h-7 px-2 text-xs" aria-pressed={reportMode === mode} disabled={busy} variant={reportMode === mode ? 'default' : 'outline'} onClick={() => {
              if (reportMode === mode) return;
              setReportMode(mode); setReportPerson(''); setError(''); invalidateApprovedReport();
            }}>{mode === 'month' ? 'Aylık Rapor' : 'Haftalık Rapor'}</Button>)}
          </div>
          <div className="flex flex-wrap items-end gap-1.5">
            {reportMode === 'week' ? (['from', 'to'] as const).map(key => <Field key={key} label={key === 'from' ? 'İlk Tarih' : 'Son Tarih'} compact>
              <Input type="date" className={cn(filterControl, "w-[7.25rem] sm:w-[8rem]")} value={week[key]} disabled={busy || loading} onChange={event => { setWeek({ ...week, [key]: event.target.value }); setReportPerson(''); invalidateApprovedReport(); }} />
            </Field>) : <Field label="Yıl / Ay" compact>
              <Input
                type="month"
                className={cn(filterControl, "w-36 sm:w-40")}
                value={month}
                disabled={busy || loading}
                onChange={(e) => {
                  setMonth(e.target.value);
                  invalidateApprovedReport();
                  setReportPerson("");
                }}
              />
            </Field>}
            <Button
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={loading}
              onClick={() => {
                setReportPerson("");
                void loadApproved();
              }}
            >
              Getir
            </Button>
            <Field label="Ad Soyad Ara" compact>
              <Input
                className={cn(filterControl, "w-32 sm:w-40")}
                aria-label="Onaylanan mesailerde personel ara"
                placeholder="Ad veya soyad yazın…"
                value={reportSearch}
                onChange={(event) => setReportSearch(event.target.value)}
              />
            </Field>
            <Field label="Hat/Departman" compact>
              <select
                aria-label="Onaylanan mesailerde hat/departman"
                className={cn(control, filterControl, "w-36 sm:w-44")}
                value={reportDepartment}
                onChange={(event) => setReportDepartment(event.target.value)}
              >
                <option value="">Tüm hat/departmanlar</option>
                {reportDepartment && !reportDepartments.includes(reportDepartment) && <option value={reportDepartment}>{reportDepartment}</option>}
                {reportDepartments.map(department => <option key={department} value={department}>{department}</option>)}
              </select>
            </Field>
            <Field label="Personel" compact>
              <select
                className={cn(control, filterControl, "w-32 sm:w-40")}
                value={reportPerson}
                onChange={(e) => setReportPerson(e.target.value)}
              >
                <option value="">Tüm personeller</option>
                {Array.from(
                  new Map(
                    approved.map((item) => [item.row.personId, item.row.name]),
                  ).entries(),
                )
                  .sort((a, b) => a[1].localeCompare(b[1], "tr"))
                  .map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
              </select>
            </Field>
          </div>
          {(can("export_overtime") || reportMode === 'month' && can('send_overtime_email')) && <div className="flex flex-wrap gap-1.5">
            {can("export_overtime") && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={busy || !monthlyRows.length || !reportReady}
                  onClick={() => exportRecord(monthlyRecord, "pdf")}
                >
                  <Download className="mr-1 size-4" />
                  PDF Rapor
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={busy || !monthlyRows.length || !reportReady}
                  onClick={() => exportRecord(monthlyRecord, "print")}
                >
                  <Printer className="mr-1 size-4" />
                  Yazdır
                </Button>
              </>
            )}
            {reportMode === 'month' && can('send_overtime_email') && <OvertimeMailPanel mode="send" month={reportMonth || month} personId={reportPerson} search={reportSearch} department={reportDepartment} ready={reportReady && monthlyRows.length > 0} />}
          </div>}
          <p className="text-xs font-medium">
            {reportMonth ? reportMode === 'week' ? `${day(week.from)} - ${day(week.to)}` : reportMonth : "Rapor dönemi seçin"} · {approvedReportLists.length} talep · {monthlyRows.length} onaylı mesai ·
            Toplam{" "}
            {monthlySummary.invalidCount
              ? "Saatleri kontrol edin"
              : overtimeDuration(monthlySummary.minutes)}
          </p>
          {!!monthlySummary.invalidCount && (
            <p role="alert" className="text-sm text-destructive">
              {monthlySummary.invalidCount} kaydın tarih/saat bilgisi hatalı.
              Düzeltilmeden rapor alınamaz.
            </p>
          )}
          {approvedMore && (
            <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              PDF için kalan satırları getirin.{" "}
              Filtreler getirilen kayıtlara uygulanır.
              <Button
                variant="outline"
                size="sm"
                className="ml-2"
                disabled={loading}
                onClick={() => void loadApproved(true)}
              >
                Sonraki 100 Satır
              </Button>
            </div>
          )}
          <div className="grid min-w-0 gap-2">
            {approvedReportLists.map(list => {
              const summary = summarizeOvertimeMinutes(list.rows);
              return <details key={list.key} className="group min-w-0 overflow-hidden rounded-lg border bg-card" aria-label={list.number}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 select-none transition-colors hover:bg-muted/40 sm:px-4 [&::-webkit-details-marker]:hidden">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h3 className="break-words text-sm font-semibold">{list.number}</h3>
                      {list.creator && <span className="truncate text-xs text-muted-foreground">· {list.creator}</span>}
                    </div>
                    {list.reason && <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{list.reason}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <p className="text-right text-xs text-muted-foreground">
                      <span className="hidden sm:inline">{list.rows.length} kayıt · </span>
                      <span className="sm:hidden">{list.rows.length} kişi · </span>
                      <strong className="text-foreground">{summary.invalidCount ? 'Saatleri kontrol edin' : overtimeDuration(summary.minutes)}</strong>
                    </p>
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
                  </div>
                </summary>
                <div className="border-t">
                  {list.reason && (
                    <p className="border-b bg-muted/20 px-3 py-1.5 text-xs text-muted-foreground whitespace-pre-wrap break-words sm:px-4">
                      <strong className="font-medium text-foreground">Mesai Gereği:</strong> {list.reason}
                    </p>
                  )}
                  <table className="w-full table-fixed text-left text-xs">
                    <thead className="bg-muted">
                      <tr>
                        <th className="px-2 py-1.5">Ad Soyad</th>
                        <th className="w-[100px] px-1 py-1.5 sm:w-44">Tarih / Saat</th>
                        <th className="w-[69px] px-1 py-1.5 text-right sm:w-24">Fazla Mesai</th>
                        <th className="hidden w-36 px-2 py-1.5 sm:table-cell">Onaylayan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {list.rows.map(row => <tr key={row.id}>
                        <td className="break-words px-2 py-1.5">
                          {row.name}
                          {row.department && <span className="block text-[10px] text-muted-foreground">{row.department}</span>}
                          {row.note?.trim() && <span className="block text-[10px] italic text-muted-foreground">{row.note.trim()}</span>}
                          {row.reviewedBy && <span className="block text-[10px] text-muted-foreground sm:hidden">Onay: {row.reviewedBy}</span>}
                        </td>
                        <td className="px-1 py-1.5 text-[11px] tabular-nums">
                          <time dateTime={row.date} className="block sm:inline sm:pr-1">{overtimeDateLabel(row.date)}</time>
                          {row.start}–{row.end}
                        </td>
                        <td className="px-1 py-1.5 text-right font-medium">{safeDuration(row)}</td>
                        <td className="hidden break-words px-2 py-1.5 sm:table-cell">{row.reviewedBy}</td>
                      </tr>)}
                    </tbody>
                  </table>
                </div>
              </details>;
            })}
            {!approvedReportLists.length && <p className="rounded-lg border p-4 text-sm text-muted-foreground">
              {loading ? 'Yükleniyor…' : reportSearch.trim() || reportPerson || reportDepartment
                ? 'Filtrelere uyan onaylı mesai bulunamadı.' : 'Seçilen dönemde onaylı mesai yok.'}
            </p>}
          </div>
        </section>
      )}
    </main>
  );
}
