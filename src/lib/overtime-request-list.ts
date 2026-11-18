import { overtimeToday, validOvertimeDate, nextOvertimeDay, type OvertimeRecord } from "./overtime";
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
export type DailyOvertimeGroup = ReturnType<typeof dailyOvertimeGroups>[number];
const overtimeDecisionOrder = { pending: 0, rejected: 1, approved: 2 };
export function dailyOvertimeEntries(group: DailyOvertimeGroup) {
  return group.records.flatMap(record => record.rows.map(row => ({ key: `${record.id}--${row.id}`, record, row }))).sort((a, b) =>
    overtimeDecisionOrder[a.row.decision] - overtimeDecisionOrder[b.row.decision] || compareOvertimePersonnel(a.row, b.row) || (a.row.date || '').localeCompare(b.row.date || '') || (a.row.start || '').localeCompare(b.row.start || '') || (a.record.createdAt || '').localeCompare(b.record.createdAt || '') || a.key.localeCompare(b.key));
}
export function groupDailyOvertimeRequests(groups: DailyOvertimeGroup[], status = 'all', search = '') {
  const query = overtimeNameKey(search);
  const buckets = [
    { id: 'pending', label: 'Onay Bekleyenler', rows: [] as DailyOvertimeGroup[] },
    { id: 'rejected', label: 'Reddedilenler', rows: [] as DailyOvertimeGroup[] },
    { id: 'approved', label: 'Onaylananlar', rows: [] as DailyOvertimeGroup[] },
  ];
  for (const group of groups) {
    const ordered = groupOvertimeRequests(group.records);
    for (const bucket of buckets) {
      const records = ordered.find(result => result.id === bucket.id)?.rows || [];
      if ((status !== 'all' && status !== bucket.id) || !records.length ||
        (query && !records.some(record => overtimeNameKey(`${record.number} ${record.department} ${record.createdByName} ${record.rows.map(row => `${row.name} ${row.department}`).join(' ')}`).includes(query)))) continue;
      bucket.rows.push({ ...group, key: `${group.key}:${bucket.id}`, records });
    }
  }
  return buckets.filter(bucket => bucket.rows.length);
}

export type OvertimeListChoice = { key?: string; recordId?: string };

/** Keep a chosen list open when its last pending request changes status. */
export function pickDailyOvertimeList(groups: { rows: DailyOvertimeGroup[] }[], choice: OvertimeListChoice) {
  const lists = groups.flatMap(group => group.rows);
  return lists.find(list => list.key === choice.key)
    ?? (choice.recordId ? lists.find(list => list.records.some(record => record.id === choice.recordId)) : undefined)
    ?? lists[0];
}

export function dailyOvertimeReport(group: ReturnType<typeof dailyOvertimeGroups>[number]): OvertimeRecord {
  const first = group.records[0];
  if (!first) throw new Error('Günlük mesai listesi boş.');
  return { ...first, id: `daily-${first.id}`, number: `MS-${group.date.replaceAll('-', '')}`, department: [...new Set(group.records.map(record => record.department))].join(' / '),
    reason: [...new Set(group.records.map(record => record.reason).filter(Boolean))].join('\n'),
    startDate: group.records.map(record => record.startDate).sort()[0],
    endDate: group.records.map(record => record.endDate).sort().at(-1)!,
    rows: dailyOvertimeEntries(group).map(entry => ({ ...entry.row, id: entry.key })) };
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
