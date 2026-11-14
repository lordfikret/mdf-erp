import { overtimeMinutes, validOvertimeDate } from "./overtime";
import type { OwnOvertimeRecord } from "./overtime-own";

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
) {
  const entries = records
    .flatMap((record) =>
      record.rows
        .filter((row) => row.date.slice(0, 7) === month)
        .map((row) => ({
          key: `${record.id}-${row.id}`,
          number: record.number,
          reason: record.reason,
          department: row.department || record.department,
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
  let invalidCount = 0;
  for (const { row } of entries) {
    try {
      minutes[row.decision] += overtimeMinutes(row);
    } catch {
      invalidCount++;
    }
  }
  return { entries, minutes, invalidCount };
}
