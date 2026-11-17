import { overtimeToday, type OvertimeRecord } from "./overtime";
import { compareOvertimePersonnel } from './overtime-personnel';

export function dailyOvertimeGroups(records: OvertimeRecord[]) {
  const groups = new Map<string, { key: string; date: string; creator: string; records: OvertimeRecord[] }>();
  for (const record of records) {
    if (record.deleted) continue;
    const key = JSON.stringify([record.startDate, record.createdBy]);
    const group = groups.get(key) || { key, date: record.startDate, creator: record.createdByName, records: [] };
    group.records.push(record); groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date) || (a.creator || '').localeCompare(b.creator || '', 'tr'));
}
export function dailyOvertimeReport(group: ReturnType<typeof dailyOvertimeGroups>[number]): OvertimeRecord {
  const first = group.records[0];
  if (!first) throw new Error('Günlük mesai listesi boş.');
  return { ...first, id: `daily-${first.id}`, number: `MS-${group.date.replaceAll('-', '')}`, department: [...new Set(group.records.map(record => record.department))].join(' / '),
    reason: [...new Set(group.records.map(record => record.reason).filter(Boolean))].join('\n'),
    endDate: group.records.map(record => record.endDate).sort().at(-1)!,
    rows: group.records.flatMap(record => record.rows.map(row => ({ ...row, id: `${record.id}--${row.id}` }))).sort(compareOvertimePersonnel) };
}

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
