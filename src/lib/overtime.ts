export type OvertimePerson = {
  id: string;
  name: string;
  department: string;
  section?: string;
  code: string;
  job?: string;
  active: boolean;
  deleted?: boolean;
  deletedAt?: string;
  updatedAt?: string;
  userId?: string;
  linkedAt?: string;
  linkedBy?: string;
  linkedByName?: string;
};
export type OvertimeRow = {
  id: string;
  personId: string;
  name: string;
  department: string;
  section?: string;
  /** Absent on historical rows, whose entered hours already represented overtime. */
  regularMinutes?: number;
  code: string;
  job?: string;
  date: string;
  start: string;
  end: string;
  endDate: string;
  breakMinutes: number;
  note: string;
  decision: "pending" | "approved" | "rejected";
  decisionNote: string;
  reviewedBy: string;
  reviewedAt: string;
  actualMinutes: number | null;
};
export type OvertimeDraft = {
  department: string;
  reason: string;
  overtimeType?: "Fazla Mesai";
  rows: OvertimeRow[];
};
export type OvertimeRecord = OvertimeDraft & {
  id: string;
  number: string;
  revision: number;
  startDate: string;
  endDate: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
};
export type OvertimeEvent = {
  id: string;
  action: string;
  actorName: string;
  at: string;
  detail: string;
};
export const overtimeStatuses = {
  pending: "Onay Bekliyor",
  approved: "Onaylandı",
  rejected: "Reddedildi",
  partial: "Kısmi Onay",
  completed: "Gerçekleşti",
} as const;
export function overtimeToday(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Famagusta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export function validOvertimeDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
  );
}
export function nextOvertimeDay(value: string) {
  return new Date(Date.parse(`${value}T00:00:00Z`) + 86400000)
    .toISOString()
    .slice(0, 10);
}
export function isOvertimeSunday(value: string) {
  return validOvertimeDate(value) && new Date(`${value}T12:00:00Z`).getUTCDay() === 0;
}
export function overtimeMinutes(
  row: Pick<OvertimeRow, "date" | "endDate" | "start" | "end" | "breakMinutes" | "regularMinutes">,
) {
  if (
    !validOvertimeDate(row.date) ||
    !validOvertimeDate(row.endDate) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.start) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.end)
  )
    throw new Error("Tarih ve saatleri kontrol edin.");
  const minutes =
    (Date.parse(`${row.endDate}T${row.end}:00Z`) -
      Date.parse(`${row.date}T${row.start}:00Z`)) /
    60000;
  if (
    !Number.isInteger(row.breakMinutes) ||
    row.breakMinutes < 0 ||
    minutes <= 0 ||
    minutes > 1440 ||
    row.breakMinutes >= minutes
  )
    throw new Error(
      "Mesai süresi 0–24 saat arasında, mola süresi mesaiden kısa olmalıdır.",
    );
  if (isOvertimeSunday(row.date)) return Math.max(0, minutes - (row.breakMinutes > 0 ? row.breakMinutes : 30));
  const regular = row.regularMinutes ?? 0;
  if (!Number.isInteger(regular) || regular < 0 || regular > 1440) throw new Error('Normal çalışma süresini kontrol edin.');
  return Math.max(0, minutes - row.breakMinutes - regular);
}
export function overtimeDuration(minutes: number) {
  return `${Math.floor(minutes / 60)} sa${minutes % 60 ? ` ${minutes % 60} dk` : ""}`;
}
export function summarizeOvertimeMinutes(rows: OvertimeRow[]) {
  let minutes = 0,
    invalidCount = 0;
  for (const row of rows) {
    try {
      minutes += overtimeMinutes(row);
    } catch {
      invalidCount++;
    }
  }
  return { minutes, invalidCount };
}
export function overtimeStatus(
  rows: OvertimeRow[],
): keyof typeof overtimeStatuses {
  if (!rows.length || rows.some((row) => row.decision === "pending"))
    return "pending";
  const approved = rows.filter((row) => row.decision === "approved");
  if (!approved.length) return "rejected";
  if (
    approved.every(
      (row) =>
        typeof row.actualMinutes === "number" &&
        Number.isFinite(row.actualMinutes) &&
        row.actualMinutes >= 0,
    )
  )
    return "completed";
  return approved.length === rows.length ? "approved" : "partial";
}
export function validateOvertimeDraft(draft: OvertimeDraft): OvertimeDraft {
  if (
    !draft.department.trim() ||
    draft.department.length > 120 ||
    draft.reason.length > 2000 ||
    !draft.rows.length ||
    draft.rows.length > 100
  )
    throw new Error("Bölüm ve 1–100 personel satırı gerekli.");
  const ids = new Set<string>();
  const rows = draft.rows.map((row) => {
    if (
      !/^[\w-]{1,100}$/.test(row.id) ||
      ids.has(row.id) ||
      !/^[\w-]{1,200}$/.test(row.personId) ||
      !row.name.trim() ||
      row.name.length > 150 ||
      (row.section || '').length > 120 ||
      row.note.length > 500
    )
      throw new Error("Personel veya satır bilgileri geçersiz.");
    ids.add(row.id);
    overtimeMinutes(row);
    return {
      id: row.id,
      personId: row.personId,
      name: row.name.trim(),
      department: row.department,
      section: (row.section || '').trim(),
      ...(row.regularMinutes !== undefined ? { regularMinutes: row.regularMinutes } : {}),
      code: row.code,
      job: row.job || "",
      date: row.date,
      start: row.start,
      end: row.end,
      endDate: row.endDate,
      breakMinutes: row.breakMinutes,
      note: row.note.trim(),
      decision: "pending" as const,
      decisionNote: "",
      reviewedBy: "",
      reviewedAt: "",
      actualMinutes: null,
    };
  });
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i],
        b = rows[j];
      if (
        a.personId === b.personId &&
        `${a.date}T${a.start}` < `${b.endDate}T${b.end}` &&
        `${b.date}T${b.start}` < `${a.endDate}T${a.end}`
      )
        throw new Error(`${a.name} için çakışan mesai satırları var.`);
    }
  return {
    department: draft.department.trim(),
    reason: draft.reason.trim(),
    overtimeType: "Fazla Mesai",
    rows,
  };
}
export function decideOvertimeRows(
  rows: OvertimeRow[],
  ids: string[],
  decision: "approved" | "rejected",
  note: string,
  actor: string,
  at: string,
) {
  if (
    !ids.length ||
    ids.some((id) => !rows.some((row) => row.id === id)) ||
    !["approved", "rejected"].includes(decision)
  )
    throw new Error("Onaylanacak satırları seçin.");
  if (note.length > 1000) throw new Error("Karar açıklaması en fazla 1.000 karakter olabilir.");
  if (rows.some((row) => ids.includes(row.id) && row.decision !== "pending"))
    throw new Error(
      "Yalnızca bekleyen satırlar için karar verilebilir. Önce önceki kararı geri alın.",
    );
  return rows.map((row) =>
    ids.includes(row.id)
      ? {
          ...row,
          decision,
          decisionNote: note.trim(),
          reviewedBy: actor,
          reviewedAt: at,
        }
      : row,
  );
}
export function undoOvertimeDecision(rows: OvertimeRow[], id: string) {
  const previous = rows.find(row => row.id === id);
  if (!previous || !["approved", "rejected"].includes(previous.decision)) {
    throw new Error("Geri alınacak onay veya red bulunamadı.");
  }
  if (previous.actualMinutes != null) {
    throw new Error("Gerçekleşen mesai süresi girilmiş bir karar geri alınamaz.");
  }
  return {
    previous,
    rows: rows.map(row => row.id === id ? {
      ...row, decision: "pending" as const, decisionNote: "", reviewedBy: "", reviewedAt: "",
    } : row),
  };
}
export function actualOvertimeRows(
  rows: OvertimeRow[],
  values: Record<string, number | null>,
) {
  if (
    Object.keys(values).some(
      (id) => !rows.some((row) => row.id === id && row.decision === "approved"),
    )
  )
    throw new Error("Yalnızca onaylı satırlara gerçekleşen süre girilebilir.");
  return rows.map((row) => {
    if (!(row.id in values)) return row;
    const value = values[row.id];
    if (
      value !== null &&
      (!Number.isInteger(value) || value < 0 || value > 1440)
    )
      throw new Error("Gerçekleşen süre dakika olarak 0–1440 arasında olmalı.");
    return { ...row, actualMinutes: value };
  });
}
