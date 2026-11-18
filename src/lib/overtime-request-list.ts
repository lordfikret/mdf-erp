import { overtimeToday, validOvertimeDate, nextOvertimeDay, type OvertimeRecord, type OvertimeRow } from "./overtime";
import { compareOvertimePersonnel, overtimeNameKey } from './overtime-personnel';

export function overtimeCreationRange(from: string, to: string) {
  if (!validOvertimeDate(from) || !validOvertimeDate(to) || from > to) throw new Error('Tarih aralığını kontrol edin.');
  const midnight = (day: string) => {
    const target = Date.parse(`${day}T00:00:00Z`); let instant = target;
    const formatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Famagusta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    for (let i = 0; i < 3; i++) {
      const parts = formatter.formatToParts(new Date(instant));
      const get = (key: string) => parts.find(part => part.type === key)!.value;
      instant += target - Date.parse(`${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}Z`);
    }
    return new Date(instant).toISOString();
  };
  return { from: midnight(from), until: midnight(nextOvertimeDay(to)) };
}

export function dailyOvertimeGroups(records: OvertimeRecord[]) {
  const groups = new Map<string, { key: string; date: string; creator: string; records: OvertimeRecord[] }>();
  for (const record of records) {
    if (record.deleted) continue;
    const created = new Date(record.createdAt);
    const date = Number.isFinite(created.getTime()) ? overtimeToday(created) : record.startDate;
    const key = JSON.stringify([date, record.createdBy || `record:${record.id}`]);
    const group = groups.get(key) || { key, date, creator: record.createdByName, records: [] };
    group.records.push(record); groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date) || (a.creator || '').localeCompare(b.creator || '', 'tr'));
}
export type DailyOvertimeGroup = ReturnType<typeof dailyOvertimeGroups>[number] & { decision?: OvertimeRow['decision'] };
const overtimeDecisionOrder = { pending: 0, rejected: 1, approved: 2 };
export function dailyOvertimeEntries(group: DailyOvertimeGroup) {
  return group.records.flatMap(record => record.rows.filter(row => !group.decision || row.decision === group.decision).map(row => ({ key: `${record.id}--${row.id}`, record, row }))).sort((a, b) =>
    overtimeDecisionOrder[a.row.decision] - overtimeDecisionOrder[b.row.decision] || compareOvertimePersonnel(a.row, b.row) || (a.row.date || '').localeCompare(b.row.date || '') || (a.row.start || '').localeCompare(b.row.start || '') || (a.record.createdAt || '').localeCompare(b.record.createdAt || '') || a.key.localeCompare(b.key));
}
export function groupDailyOvertimeRequests(groups: DailyOvertimeGroup[], status = 'all', search = '') {
  const query = overtimeNameKey(search);
  const buckets = [
    { id: 'pending' as const, label: 'Onay Bekleyenler', rows: [] as DailyOvertimeGroup[] },
    { id: 'rejected' as const, label: 'Reddedilenler', rows: [] as DailyOvertimeGroup[] },
    { id: 'approved' as const, label: 'Onaylananlar', rows: [] as DailyOvertimeGroup[] },
  ];
  for (const group of groups) {
    for (const bucket of buckets) {
      if (status !== 'all' && status !== bucket.id) continue;
      const records = group.records.filter(record => !record.deleted && record.rows.some(row => row.decision === bucket.id))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || a.id.localeCompare(b.id));
      if (!records.length || (query && !records.some(record => {
        const names = record.rows.filter(row => row.decision === bucket.id).map(row => `${row.name} ${row.department}`).join(' ');
        return overtimeNameKey(`${record.number} ${record.department} ${record.createdByName} ${names}`).includes(query);
      }))) continue;
      bucket.rows.push({ ...group, key: `${group.key}:${bucket.id}`, decision: bucket.id, records });
    }
  }
  return buckets.filter(bucket => bucket.rows.length);
}
export function dailyOvertimeReport(group: DailyOvertimeGroup): OvertimeRecord {
  const first = group.records[0];
  if (!first) throw new Error('Günlük mesai listesi boş.');
  const rows = dailyOvertimeEntries(group).map(entry => ({ ...entry.row, id: entry.key }));
  const starts = group.decision ? rows.map(row => row.date) : group.records.map(record => record.startDate);
  const ends = group.decision ? rows.map(row => row.endDate) : group.records.map(record => record.endDate);
  return { ...first, id: `daily-${first.id}`, number: `MS-${group.date.replaceAll('-', '')}`, department: [...new Set(group.records.map(record => record.department))].join(' / '),
    reason: [...new Set(group.records.map(record => record.reason).filter(Boolean))].join('\n'),
    startDate: starts.filter(Boolean).sort()[0] || first.startDate,
    endDate: ends.filter(Boolean).sort().at(-1) || first.endDate,
    rows };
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
