import { overtimeMinutes, validOvertimeDate } from "./overtime";
import type { OwnOvertimeRecord } from "./overtime-own";

export function overtimeDayType(
  date: string,
): "weekday" | "weekend" | "unknown" {
  if (!validOvertimeDate(date)) return "unknown";
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6 ? "weekend" : "weekday";
}
export const overtimeDayName = (date: string) =>
  overtimeDayType(date) === "unknown"
    ? "—"
    : [
        "Pazar",
        "Pazartesi",
        "Salı",
        "Çarşamba",
        "Perşembe",
        "Cuma",
        "Cumartesi",
      ][new Date(`${date}T00:00:00Z`).getUTCDay()];
export const overtimeClock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export function overtimeMonthRange(month: string) {
  const from = `${month}-01`;
  if (!/^\d{4}-\d{2}$/.test(month) || !validOvertimeDate(from))
    throw new Error("Geçerli bir ay seçin.");
  const end = new Date(`${from}T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return { from, to: end.toISOString().slice(0, 10) };
}

export function ownOvertimeMonthlyView(
  records: OwnOvertimeRecord[],
  month: string,
  range?: { from: string; to: string },
) {
  const entries = records
    .flatMap((record) =>
      record.rows
        .filter((row) => range ? row.date >= range.from && row.date <= range.to : row.date.slice(0, 7) === month)
        .map((row) => ({
          key: `${record.id}-${row.id}`,
          number: record.number,
          reason: record.reason,
          department: row.department || record.department,
          dayType: overtimeDayType(row.date),
          row,
        })),
    )
    .sort(
      (a, b) =>
        a.row.date.localeCompare(b.row.date) ||
        a.row.start.localeCompare(b.row.start) ||
        a.key.localeCompare(b.key),
    );
  const minutes = { approved: 0, pending: 0, rejected: 0 };
  const byDay = {
    weekday: { approved: 0, pending: 0, rejected: 0 },
    weekend: { approved: 0, pending: 0, rejected: 0 },
  };
  let invalidCount = 0;
  for (const { row, dayType } of entries) {
    try {
      const net = overtimeMinutes(row);
      minutes[row.decision] += net;
      if (dayType !== "unknown") byDay[dayType][row.decision] += net;
    } catch {
      invalidCount++;
    }
  }
  return { entries, minutes, byDay, invalidCount };
}
