import { overtimeToday, type OvertimeRecord } from "./overtime";

/** Today and the preceding three calendar days in KKTC local time. */
export function recentOvertimeRange(now = new Date()) {
  const to = overtimeToday(now);
  const from = new Date(Date.parse(`${to}T00:00:00Z`) - 3 * 86400000)
    .toISOString()
    .slice(0, 10);
  return { from, to };
}

export function groupOvertimeRequests(records: OvertimeRecord[]) {
  const pending: OvertimeRecord[] = [],
    rejected: OvertimeRecord[] = [],
    approved: OvertimeRecord[] = [];
  for (const record of records) {
    if (record.deleted) continue;
    if (
      !record.rows.length ||
      record.rows.some((row) => row.decision === "pending")
    )
      pending.push(record);
    else if (record.rows.some((row) => row.decision === "approved"))
      approved.push(record);
    else rejected.push(record);
  }
  const latestFirst = (a: OvertimeRecord, b: OvertimeRecord) =>
    b.startDate.localeCompare(a.startDate) ||
    (b.createdAt || "").localeCompare(a.createdAt || "") ||
    a.id.localeCompare(b.id);
  return [
    {
      id: "pending",
      label: "Onay Bekleyenler",
      rows: pending.sort(latestFirst),
    },
    {
      id: "rejected",
      label: "Reddedilenler",
      rows: rejected.sort(latestFirst),
    },
    { id: "approved", label: "Onaylananlar", rows: approved.sort(latestFirst) },
  ].filter((group) => group.rows.length);
}
