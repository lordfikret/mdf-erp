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
import { OvertimeRequestRows } from '@/components/overtime-request-rows';
import { OvertimeAutomaticMailStatusPanel } from '@/components/overtime-automatic-mail-status';
import { automaticOvertimeMailRequest } from '@/lib/overtime-mail-client';
import type { OvertimeAutomaticMailStatus } from '@/lib/overtime-mail';
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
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
  overtimeNameKey,
  selectableOvertimePersonnel,
  activeOvertimeDepartments,
  activeOvertimeSections,
  compareOvertimePersonnel,
  type OvertimeRosterPerson,
} from "@/lib/overtime-personnel";
import { OvertimePersonnelRowEditor } from "@/components/overtime-personnel-row-editor";
import { purgeOvertimePerson } from "@/lib/overtime-personnel-purge-client";
import { overtimeMonthRange } from "@/lib/overtime-monthly-view";
import {
  recentOvertimeRange,
  groupOvertimeRequests,
  dailyOvertimeGroups,
  dailyOvertimeReport,
} from "@/lib/overtime-request-list";

const panel = "rounded-xl border bg-card shadow-sm";
const control = "h-9 rounded-md border bg-background px-2 text-sm";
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
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid min-w-0 gap-1.5 text-xs font-medium">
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

function MesaiEditor({
  record,
  people,
  canSave,
  busy,
  save,
  cancel,
}: {
  record: OvertimeRecord | null;
  people: OvertimeRosterPerson[];
  canSave: boolean;
  busy: boolean;
  save: (draft: OvertimeDraft, id: string) => Promise<void>;
  cancel: () => void;
}) {
  const [id] = React.useState(() => record?.id || newOvertimeId());
  const [date, setDate] = React.useState(record?.startDate || overtimeToday());
  const [department, setDepartment] = React.useState(record?.department || "");
  const [reason, setReason] = React.useState(record?.reason || "");
  const [rows, setRows] = React.useState<OvertimeRow[]>(
    record?.rows.map((row) => ({ ...row })) || [],
  );
  const [start, setStart] = React.useState("08:00"),
    [end, setEnd] = React.useState("20:00");
  const [search, setSearch] = React.useState(""),
    [personDepartment, setPersonDepartment] = React.useState(""),
    [personSection, setPersonSection] = React.useState('');
  const [error, setError] = React.useState("");
  const locked = React.useRef(false);
  const availablePeople = selectableOvertimePersonnel(people).sort(compareOvertimePersonnel);
  const departments = activeOvertimeDepartments(people);
  const sections = activeOvertimeSections(people, personDepartment);
  const applyHours = (nextStart: string, nextEnd: string) => {
    setStart(nextStart); setEnd(nextEnd);
    if (!date) return;
    setRows(old => old.map(row => ({ ...row, date, start: nextStart, end: nextEnd, regularMinutes: 480, endDate: nextEnd <= nextStart ? nextOvertimeDay(date) : date })));
  };
  React.useEffect(() => { if (personSection && !sections.includes(personSection)) setPersonSection(''); }, [personSection, sections.join('\0')]);
  React.useEffect(() => {
    if (personDepartment && !departments.includes(personDepartment))
      setPersonDepartment("");
  }, [personDepartment, departments.join("\0")]);
  const selectPerson = (person: OvertimePerson, checked: boolean) => {
    if (busy) return;
    if (!checked) {
      setRows((old) => old.filter((row) => row.personId !== person.id));
      return;
    }
    if (rows.length >= 100) {
      setError("Bir talepte en fazla 100 personel olabilir.");
      return;
    }
    if (person.deleted || person.active === false) return;
    setRows((old) =>
      old.some((row) => row.personId === person.id) || old.length >= 100
        ? old
        : [
            ...old,
            {
              id: crypto.randomUUID(),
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
              breakMinutes: 30,
              regularMinutes: 480,
              note: "",
              decision: "pending",
              decisionNote: "",
              reviewedBy: "",
              reviewedAt: "",
              actualMinutes: null,
            },
          ],
    );
  };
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
  return (
    <form
      className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]"
      onSubmit={async (e) => {
        e.preventDefault();
        if (locked.current) return;
        locked.current = true;
        setError("");
        try {
          validateOvertimeDraft(draft);
          await save(draft, id);
        } catch (error) {
          setError(message(error));
        } finally {
          locked.current = false;
        }
      }}
    >
      <section className={panel}>
        <h2 className="border-b px-3 py-2.5 font-semibold">
          {record ? "Mesai Talebini Düzenle" : "Mesai Talebi Oluştur"}
        </h2>
        <div className="grid gap-2.5 p-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Tarih">
              <Input
                type="date"
                required
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  if (e.target.value)
                    setRows((old) =>
                      old.map((row) => ({
                        ...row,
                        date: e.target.value,
                        endDate:
                          row.end <= row.start
                            ? nextOvertimeDay(e.target.value)
                            : e.target.value,
                      })),
                    );
                }}
              />
            </Field>
            <Field label="Hat/Departman">
              <Input
                required
                maxLength={120}
                list="mesai-departments"
                value={department}
                onChange={(e) => { setDepartment(e.target.value); setPersonDepartment(departments.includes(e.target.value) ? e.target.value : ''); setPersonSection(''); }}
                placeholder="Hat/Departman seçin veya yazın"
              />
              <datalist id="mesai-departments">
                {departments.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            </Field>
            <Field label="Mesai Türü">
              <select
                className={control}
                aria-label="Mesai türü"
                defaultValue="Fazla Mesai"
              >
                <option>Fazla Mesai</option>
              </select>
            </Field>
          </div>
          <Field label="Açıklama">
            <Textarea
              rows={1}
              className="h-12 min-h-12 resize-y"
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <div className="flex flex-wrap items-end gap-2 rounded-lg bg-muted/40 p-2">
            <Field label="İş Başlangıç Saati">
              <Input
                type="time"
                required
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </Field>
            <Field label="İş Bitiş Saati">
              <Input
                type="time"
                required
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </Field>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!rows.length || busy || !date}
              onClick={() =>
                setRows((old) =>
                  old.map((row) => ({
                    ...row,
                    start,
                    end,
                    date,
                    regularMinutes: 480,
                    endDate: end <= start ? nextOvertimeDay(date) : date,
                  })),
                )
              }
            >
              Saatleri Tümüne Uygula
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => applyHours('08:00', '20:00')}>Sabah Mesai</Button>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => applyHours('20:00', '08:00')}>Akşam Mesai</Button>
          </div>
          <p className="text-xs text-muted-foreground">Yeni kayıtlarda iş süresinden 8 saat normal çalışma ve seçili mola düşülür.</p>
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
                placeholder="Ad, kısım veya görev ara…"
                className="sm:col-span-2"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                className={control}
                aria-label="Personel hat veya departmanı"
                value={personDepartment}
                onChange={(e) => { setPersonDepartment(e.target.value); setPersonSection(''); if (e.target.value) setDepartment(e.target.value); }}
              >
                <option value="">Tüm Hat/Departmanlar</option>
                {departments.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
              <select className={control} aria-label="Personel kısmı" value={personSection} onChange={event => setPersonSection(event.target.value)}>
                <option value="">Tüm Kısımlar</option>
                {sections.map(value => <option key={value}>{value}</option>)}
              </select>
            </div>
            <div className="max-h-[380px] overflow-auto rounded-lg border">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    {["", "Ad Soyad", "Hat/Departman", "Kısım", "Görev"].map((x, i) => (
                      <th key={i} className="px-2 py-2">
                        {x}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {availablePeople
                    .filter(
                      (person) =>
                        (!personDepartment ||
                          (person.department || "").trim() ===
                            personDepartment) &&
                        (!personSection || (person.section || '').trim() === personSection) &&
                        normalized(`${person.name} ${person.section || ''} ${person.job}`).includes(
                          normalized(search),
                        ),
                    )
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
                        <td className="px-2 py-2">{person.section || '—'}</td>
                        <td className="px-2 py-2">{person.job || "—"}</td>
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
            <h3 className="mb-3 text-sm font-semibold">
              Seçili Personeller ({rows.length})
            </h3>
            <div className="grid max-h-[520px] gap-2 overflow-y-auto">
              {[...rows].sort(compareOvertimePersonnel).map((row) => (
                <article key={row.id} className="rounded-lg border p-2">
                  <div className="flex items-center justify-between gap-1">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{row.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {[row.department, row.section, row.job].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      aria-label={`${row.name} kaldır`}
                      onClick={() =>
                        setRows((old) =>
                          old.filter((item) => item.id !== row.id),
                        )
                      }
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Field label="İş Başlangıcı">
                      <Input
                        type="time"
                        required
                        value={row.start}
                        onChange={(e) =>
                          update(row.id, {
                            start: e.target.value,
                            endDate:
                              row.end <= e.target.value
                                ? nextOvertimeDay(row.date)
                                : row.date,
                          })
                        }
                      />
                    </Field>
                    <Field label="İş Bitişi">
                      <Input
                        type="time"
                        required
                        value={row.end}
                        onChange={(e) =>
                          update(row.id, {
                            end: e.target.value,
                            endDate:
                              e.target.value <= row.start
                                ? nextOvertimeDay(row.date)
                                : row.date,
                          })
                        }
                      />
                    </Field>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={row.breakMinutes > 0}
                        disabled={busy}
                        onChange={(e) =>
                          update(row.id, {
                            breakMinutes: e.target.checked ? 30 : 0,
                          })
                        }
                      />
                      Mola (30 dk)
                    </label>
                    <strong>{safeDuration(row)}</strong>
                  </div>
                  {row.endDate !== row.date && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Bitiş: {day(row.endDate)}
                    </p>
                  )}
                  <Input
                    className="mt-2 h-8 text-xs"
                    aria-label={`${row.name} açıklama`}
                    placeholder="Kişiye özel açıklama"
                    maxLength={500}
                    value={row.note}
                    onChange={(e) => update(row.id, { note: e.target.value })}
                  />
                </article>
              ))}
            </div>
            {!rows.length && (
              <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
                Listeden personel seçin.
              </p>
            )}
            <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm font-semibold text-blue-950">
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
        <div className="flex flex-wrap justify-end gap-2 border-t p-3">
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
            className="bg-emerald-700 text-white hover:bg-emerald-800"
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
      <aside className="grid gap-3">
        <section className={panel}>
          <h3 className="border-b p-3 text-sm font-semibold">
            Form Önizlemesi
          </h3>
          <div className="p-3 text-xs">
            <div className="mb-3 flex items-center gap-2">
              <img
                src="/MEDEF_LOGO.png"
                alt="Medef"
                className="h-10 w-20 object-contain"
              />
              <strong>FAZLA MESAİ ONAY FORMU</strong>
            </div>
            <p>Tarih: {day(date)}</p>
            <p className="mt-1">Hat/Departman: {department || "—"}</p>
            <p className="mt-1">Tür: Fazla Mesai</p>
            <p className="my-2 whitespace-pre-wrap break-words">{reason}</p>
            <div className="divide-y rounded border">
              {rows.slice(0, 8).map((row) => (
                <div key={row.id} className="flex justify-between gap-2 p-2">
                  <span>{row.name}</span>
                  <span className="whitespace-nowrap">{safeDuration(row)}</span>
                </div>
              ))}
            </div>
            {rows.length > 8 && (
              <p className="mt-1">+{rows.length - 8} personel</p>
            )}
            <p className="mt-3 font-semibold">
              Toplam: {valid ? overtimeDuration(total) : "—"}
            </p>
          </div>
        </section>
        <section className={cn(panel, "p-3 text-xs")}>
          <h3 className="mb-2 font-semibold">Onay Akışı</h3>
          <p>Hazırlayan → Üretim Direktörü / Yetkili Onaycı</p>
          <p className="mt-2 text-muted-foreground">
            Onaylanmış mesai düzenlenemez. Silmek için özel yetki gerekir.
          </p>
        </section>
      </aside>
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
    <section className={cn(panel, "grid gap-4 p-3 sm:p-4")}>
      <h2 className="font-semibold">Personel Listesi</h2>
      <p className="text-xs text-muted-foreground">
        Buradan çıkarılan kişi yalnızca mesai listesinde pasife alınır; ERP
        kullanıcı hesabı silinmez. Aynı isim listede bir kez gösterilir.
      </p>
      <form
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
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
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-muted">
            <tr>
              {["Ad Soyad", "Hat/Departman", "Kısım", "Görev", "Durum", "İşlem"].map((x) => (
                <th key={x} className="p-2">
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
              .sort(compareOvertimePersonnel)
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
                      <td className="p-2 font-medium">
                        {item.name}
                        <RosterOrigin person={item} />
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
                      <td className="p-2 text-xs">
                        {item.department || "—"}
                      </td>
                      <td className="p-2 text-xs">{item.section || '—'}</td>
                      <td className="p-2 text-xs">{item.job || '—'}</td>
                      <td className="p-2 text-xs">
                        {item.deleted
                          ? "Silindi"
                          : item.active
                            ? "Aktif"
                            : "Listeden çıkarıldı"}
                      </td>
                      <td className="p-2">
                        <div className="flex gap-1">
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
  const [defaultRange] = React.useState(recentOvertimeRange);
  const [tab, setTab] = React.useState("new"),
    [edit, setEdit] = React.useState<OvertimeRecord | null>(null),
    [formKey, setFormKey] = React.useState(0);
  const [people, setPeople] = React.useState<OvertimeRosterPerson[]>([]),
    [peopleReady, setPeopleReady] = React.useState(false),
    [peopleBusy, setPeopleBusy] = React.useState(false),
    [error, setError] = React.useState("");
  const [records, setRecords] = React.useState<OvertimeRecord[]>([]),
    [selected, setSelected] = React.useState<OvertimeRecord | null>(null),
    [from, setFrom] = React.useState(defaultRange.from),
    [to, setTo] = React.useState(defaultRange.to),
    [range, setRange] = React.useState({ from, to }),
    [cursor, setCursor] = React.useState<QueryDocumentSnapshot>(),
    [more, setMore] = React.useState(false),
    [loading, setLoading] = React.useState(false);
  const [search, setSearch] = React.useState(""),
    [picked, setPicked] = React.useState<string[]>([]),
    [reviewNote, setReviewNote] = React.useState(""),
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
  const [busy, setBusy] = React.useState(false);
  const [automaticMail, setAutomaticMail] = React.useState<Record<string, OvertimeAutomaticMailStatus>>({});
  const mailLocks = React.useRef(new Set<string>());
  React.useEffect(() => { setAutomaticMail({}); }, [currentUser?.id]);
  const [reportSearch, setReportSearch] = React.useState("");
  const [requestStatus, setRequestStatus] = React.useState("all");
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
        const result = await listOvertime(bounds.from, bounds.to, after);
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
    setSelected(null);
    setApproved([]);
    setReportMonth("");
    setReportPerson("");
    setReportSearch("");
    setApprovedCursor(undefined);
    setApprovedMore(false);
    setEdit(null);
    setTab(hasPermission("create_overtime") ? "new" : "requests");
    setFormKey((x) => x + 1);
    if (canView) {
      void loadPeople();
      void load({ from, to });
    }
    return () => {
      sequence.current++;
      peopleSequence.current++;
      approvedSequence.current++;
    };
  }, [currentUser?.id, canView, loadPeople, load]);
  React.useEffect(() => {
    setPicked([]);
    setReviewNote("");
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
        setSelected({ ...snap.data(), id: snap.id } as OvertimeRecord); setTab('requests');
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
    if (owner.current === actor)
      setSelected(
        snap.exists() && !snap.data().deleted
          ? ({ ...snap.data(), id: snap.id } as OvertimeRecord)
          : null,
      );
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
      } else await refreshSelected(record.id);
      await load(range);
      toast({ title: "Mesai işlemi kaydedildi" });
      await mailDelivery;
    }).catch(() => {});
  };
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
    if (!/^\d{4}-\d{2}$/.test(month)) return;
    const actor = owner.current,
      chosen = month;
    const version = ++approvedSequence.current;
    if (append && reportMonth !== month) {
      setError("Ay değişti; önce Getir düğmesine basın.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const bounds = overtimeMonthRange(month);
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
  const monthlyRows = approved
    .filter((item) => !reportPerson || item.row.personId === reportPerson)
    .filter((item) =>
      overtimeNameKey(item.row.name).includes(overtimeNameKey(reportSearch)),
    )
    .map((item) => ({
      ...item.row,
      id: item.id,
      note: [item.reason, item.row.note].filter(Boolean).join(" · "),
    }));
  const monthlyRecord: OvertimeRecord = {
    id: "monthly",
    number: `MESAİ-${reportMonth}${reportPerson || reportSearch.trim() ? "-PERSONEL" : ""}`,
    revision: 1,
    department: reportPerson
      ? monthlyRows[0]?.department || "Tüm Birimler"
      : "Tüm Birimler",
    reason: `${reportMonth} onaylanan mesai raporu${reportSearch.trim() ? ` · Ad Soyad Filtresi: ${reportSearch.trim()}` : ""}`,
    rows: monthlyRows,
    startDate: monthlyRows.map((row) => row.date).sort()[0] || `${month}-01`,
    endDate:
      monthlyRows
        .map((row) => row.endDate)
        .sort()
        .at(-1) || `${month}-01`,
    createdBy: currentUser?.id || "",
    createdByName: currentUser?.name || "",
    createdAt: new Date().toISOString(),
    updatedAt: "",
    deleted: false,
  };
  const monthlySummary = summarizeOvertimeMinutes(monthlyRows);
  const reportReady =
    reportMonth === month &&
    !loading &&
    !error &&
    !approvedMore &&
    !monthlySummary.invalidCount;
  const filteredRequests = records.filter(
    (record) =>
      (requestStatus === "all" ||
        record.rows.some((row) => row.decision === requestStatus)) &&
      normalized(
        `${record.number} ${record.department} ${record.createdByName} ${record.rows.map((row) => `${row.name} ${row.department} ${row.section || ''} ${row.job || ''}`).join(" ")}`,
      ).includes(normalized(search)),
  );
  const tabs = [
    ...(can("create_overtime") || edit
      ? [["new", edit ? "Talebi Düzenle" : "Yeni Mesai Talebi"]]
      : []),
    ["requests", "Mesai Talepleri"],
    ["approved", "Onaylananlar / Raporlar"],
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
        <h1 className="text-2xl font-semibold">Mesai Talepleri</h1>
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
        className="flex flex-wrap gap-1 border-b pb-2"
        aria-label="Mesai sayfaları"
      >
        {tabs.map(([value, label]) => (
          <Button
            key={value}
            variant={tab === value ? "default" : "ghost"}
            size="sm"
            disabled={busy}
            onClick={() => {
              setTab(value);
              setError("");
              if (value === "new") {
                setEdit(null);
                setFormKey((x) => x + 1);
              }
              if (value === "approved" && !reportMonth) void loadApproved();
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
              people={people}
              busy={busy || peopleBusy}
              canSave={edit ? can("edit_overtime") : can("create_overtime")}
              cancel={() => {
                setEdit(null);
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
                  await refreshSelected(id);
                  const savedDate = draft.rows.map((row) => row.date).sort()[0];
                  setFrom(savedDate);
                  setTo(savedDate);
                  await load({ from: savedDate, to: savedDate });
                  setEdit(null);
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
          <section className={cn(panel, "p-3")}>
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setSelected(null);
                void load({ from, to });
              }}
            >
              <Field label="Başlangıç Tarihi">
                <Input
                  type="date"
                  required
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </Field>
              <Field label="Bitiş Tarihi">
                <Input
                  type="date"
                  required
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </Field>
              <Button type="submit" size="sm" disabled={loading || busy}>
                <RefreshCw
                  className={cn("mr-1 size-4", loading && "animate-spin")}
                />
                Getir
              </Button>
              <Input
                className="h-9 min-w-[180px] flex-1"
                placeholder="Personel, hat/departman veya kısım ara…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Field label="Durum">
                <select
                  aria-label="Mesai talebi durumu"
                  className={control}
                  value={requestStatus}
                  onChange={(e) => {
                    setRequestStatus(e.target.value);
                    setSelected(null);
                  }}
                >
                  <option value="all">Tüm Talepler</option>
                  <option value="pending">Onay Bekleyenler</option>
                  <option value="approved">Onaylananlar</option>
                  <option value="rejected">Reddedilenler</option>
                </select>
              </Field>
            </form>
            <p className="mt-2 text-xs text-muted-foreground">
              Talep başlangıç tarihi: {day(range.from)} – {day(range.to)} ·{" "}
              {records.length} kayıt yüklendi
            </p>
          </section>
          <div className="grid items-start gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
            <section className={cn(panel, "grid gap-2 p-2")}>
              <div className="grid max-h-64 gap-2 overflow-y-auto xl:max-h-[65dvh]">
                {groupOvertimeRequests(filteredRequests).map((group, index) => (
                  <section
                    key={group.id}
                    aria-label={group.label}
                    className={cn(
                      "grid gap-2",
                      index > 0 && "mt-2 border-t-2 border-border pt-3",
                    )}
                  >
                    <h3
                      className={cn(
                        "px-1 text-xs font-semibold",
                        group.id === "pending"
                          ? "text-amber-700"
                          : group.id === "approved"
                            ? "text-emerald-700"
                            : "text-muted-foreground",
                      )}
                    >
                      {group.label} ({dailyOvertimeGroups(group.rows).length} günlük liste)
                    </h3>
                    {dailyOvertimeGroups(group.rows).map(daily => (
                      <details key={daily.key} className="rounded-lg border bg-background" open={daily.records.some(record => record.id === selected?.id) || undefined}>
                        <summary className="cursor-pointer list-none px-3 py-2 hover:bg-muted/50">
                          <div className="flex items-center justify-between gap-2"><strong className="text-sm">{day(daily.date)}</strong><span className="text-xs text-muted-foreground">{daily.records.reduce((n, record) => n + record.rows.length, 0)} kişi satırı</span></div>
                          <p className="mt-1 text-xs">{daily.creator || 'Hazırlayan belirtilmemiş'}</p>
                          <p className="mt-1 text-[11px] text-muted-foreground">{daily.records.length} talep · Ayrıntıları göster</p>
                        </summary>
                        <div className="grid gap-1 border-t p-2">
                          {daily.records.map(record => <button key={record.id} type="button" disabled={busy} className={cn('rounded-md border px-2 py-2 text-left hover:bg-muted', selected?.id === record.id && 'border-primary bg-primary/5')} onClick={() => setSelected(record)}>
                            <div className="flex flex-wrap items-center justify-between gap-1"><strong className="text-xs">{record.number}</strong><Status rows={record.rows} /></div>
                            <p className="mt-1 text-xs text-muted-foreground">{record.department} · {record.rows.length} kişi</p>
                          </button>)}
                          {can('export_overtime') && <div className="flex gap-1 pt-1"><Button size="sm" variant="outline" disabled={busy || more} onClick={() => exportRecord(dailyOvertimeReport(daily), 'pdf')}><Download className="mr-1 size-3" />Günlük PDF</Button><Button size="sm" variant="ghost" disabled={busy || more} onClick={() => exportRecord(dailyOvertimeReport(daily), 'print')}><Printer className="mr-1 size-3" />Yazdır</Button></div>}
                        </div>
                      </details>
                    ))}
                  </section>
                ))}
              </div>
              {!filteredRequests.length && (
                <p className="p-3 text-sm text-muted-foreground">
                  {loading
                    ? "Yükleniyor…"
                    : "Yüklenen taleplerde bu filtreye uyan kayıt yok."}
                </p>
              )}
              {more && (
                <div className="grid gap-1">
                  <p className="text-xs text-muted-foreground">
                    Gruplama yüklenen kayıtlara göredir. Günlük rapor için kalan kayıtları da yükleyin.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={loading}
                    onClick={() => void load(range, cursor)}
                  >
                    Sonraki 50 Kayıt
                  </Button>
                </div>
              )}
            </section>
            {selected ? (
              <div className="grid min-w-0 gap-3">
                <OvertimeAutomaticMailStatusPanel key={`${currentUser?.id}-${selected.id}`} sourceId={selected.id} revision={selected.revision} status={automaticMail[selected.id]} onStatus={updateAutomaticMail} canRetry={can('approve_overtime') || can('send_overtime_email')} onRetry={() => void sendAutomaticMail(selected.id)} />
                <section className={panel}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
                    <div>
                      <h2 className="font-semibold">{selected.number}</h2>
                      <p className="text-xs text-muted-foreground">
                        {selected.department} · Hazırlayan:{" "}
                        {selected.createdByName}
                      </p>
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
                  <OvertimeRequestRows rows={selected.rows} busy={busy} canApprove={can('approve_overtime')} picked={picked} onPick={(id, checked) => setPicked(old => checked ? [...new Set([...old, id])] : old.filter(value => value !== id))} />
                  <div className="flex flex-wrap justify-between gap-2 border-t bg-muted/30 p-3 text-sm">
                    <span>{selected.rows.length} personel satırı</span>
                    <strong>
                      Toplam:{" "}
                      {overtimeDuration(
                        selected.rows.reduce(
                          (sum, row) => sum + overtimeMinutes(row),
                          0,
                        ),
                      )}
                    </strong>
                  </div>
                  <p className="whitespace-pre-wrap break-words p-3 text-sm">
                    {selected.reason || "Açıklama girilmemiş."}
                  </p>
                </section>
                {can("approve_overtime") &&
                  selected.rows.some((row) => row.decision === "pending") && (
                    <section className={cn(panel, "p-3")}>
                      <h3 className="mb-2 font-semibold">Onay İşlemleri</h3>
                      <Textarea
                        rows={2}
                        maxLength={1000}
                        placeholder="Onay / red açıklaması (red için zorunlu)"
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                      />
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <Button
                          className="bg-emerald-700 text-white hover:bg-emerald-800"
                          disabled={busy}
                          onClick={() => {
                            const ids = picked.length
                              ? picked
                              : selected.rows
                                  .filter((row) => row.decision === "pending")
                                  .map((row) => row.id);
                            if (
                              window.confirm(
                                `${ids.length} satır onaylansın mı? Onaydan sonra değiştirilemez.`,
                              )
                            )
                              mutate({
                                kind: "review",
                                ids,
                                decision: "approved",
                                note: reviewNote,
                              });
                          }}
                        >
                          Onayla
                        </Button>
                        <Button
                          variant="destructive"
                          disabled={busy || !reviewNote.trim()}
                          onClick={() => {
                            const ids = picked.length
                              ? picked
                              : selected.rows
                                  .filter((row) => row.decision === "pending")
                                  .map((row) => row.id);
                            if (
                              window.confirm(
                                `${ids.length} satır reddedilsin mi?`,
                              )
                            )
                              mutate({
                                kind: "review",
                                ids,
                                decision: "rejected",
                                note: reviewNote,
                              });
                          }}
                        >
                          Reddet
                        </Button>
                        <span className="text-xs text-muted-foreground">
                          {picked.length
                            ? `${picked.length} seçili satır`
                            : "Bekleyen tüm satırlar"}{" "}
                          · {currentUser?.name}
                        </span>
                      </div>
                    </section>
                  )}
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
            ) : (
              <section
                className={cn(
                  panel,
                  "p-6 text-center text-sm text-muted-foreground",
                )}
              >
                Listeden bir mesai talebi seçin.
              </section>
            )}
          </div>
        </>
      )}
      {tab === "approved" && (
        <section className={cn(panel, "grid gap-4 p-3 sm:p-4")}>
          <OvertimeMailPanel month={reportMonth || month} personId={reportPerson} search={reportSearch} ready={reportReady && monthlyRows.length > 0} />
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Yıl / Ay">
              <Input
                type="month"
                value={month}
                disabled={busy || loading}
                onChange={(e) => {
                  setMonth(e.target.value);
                  invalidateApprovedReport();
                  setReportPerson("");
                }}
              />
            </Field>
            <Button
              size="sm"
              disabled={loading}
              onClick={() => {
                setReportPerson("");
                void loadApproved();
              }}
            >
              Getir
            </Button>
            <Field label="Personel Adı / Soyadı Ara">
              <Input
                aria-label="Onaylanan mesailerde personel ara"
                placeholder="Ad veya soyad yazın…"
                value={reportSearch}
                onChange={(event) => setReportSearch(event.target.value)}
              />
            </Field>
            <Field label="Personel">
              <select
                className={control}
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
            {can("export_overtime") && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || !monthlyRows.length || !reportReady}
                  onClick={() => exportRecord(monthlyRecord, "pdf")}
                >
                  <Download className="mr-1 size-4" />
                  PDF Rapor
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || !monthlyRows.length || !reportReady}
                  onClick={() => exportRecord(monthlyRecord, "print")}
                >
                  <Printer className="mr-1 size-4" />
                  Yazdır
                </Button>
              </>
            )}
          </div>
          <p className="text-sm font-medium">
            {reportMonth || "Ay seçin"} · {monthlyRows.length} onaylı mesai ·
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
              Aylık rapor henüz tamamlanmadı. PDF için kalan satırları getirin.{" "}
              Arama getirilen kayıtlarda yapılır.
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
          <div className="overflow-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  {[
                    "Personel",
                    "Hat/Departman",
                    "Kısım",
                    "Görev",
                    "Tarih",
                    "Saat",
                    "Mola",
                    "Fazla Mesai",
                    "Onaylayan",
                  ].map((x) => (
                    <th className="whitespace-nowrap p-2" key={x}>
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {[...monthlyRows].sort(compareOvertimePersonnel).map((row) => (
                  <tr key={row.id}>
                    <td className="p-2">{row.name}</td>
                    <td className="p-2 text-xs">
                      {row.department}
                    </td>
                    <td className="p-2 text-xs">{row.section || '-'}</td>
                    <td className="p-2 text-xs">{row.job || '-'}</td>
                    <td className="whitespace-nowrap p-2 text-xs">
                      {day(row.date)}
                    </td>
                    <td className="whitespace-nowrap p-2 text-xs">
                      {row.start} – {row.end}
                    </td>
                    <td className="p-2 text-xs">{row.breakMinutes} dk</td>
                    <td className="whitespace-nowrap p-2 font-medium">
                      {safeDuration(row)}
                    </td>
                    <td className="p-2 text-xs">{row.reviewedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!monthlyRows.length && (
              <p className="p-5 text-sm text-muted-foreground">
                {loading
                  ? "Yükleniyor…"
                  : reportSearch.trim() || reportPerson
                    ? "Aramaya uyan onaylı mesai bulunamadı."
                    : "Bu ay için onaylı mesai yok."}
              </p>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
