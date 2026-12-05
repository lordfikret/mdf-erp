import { overtimeToday, validOvertimeDate, nextOvertimeDay, type OvertimeRecord, type OvertimeRow } from "./overtime";
import { compareOvertimePersonnel, overtimeNameKey } from './overtime-personnel';
import type { ApprovedOvertimeRow } from './overtime-repository';

export function groupApprovedOvertimeRows(items: ApprovedOvertimeRow[]) {
  const groups = new Map<string, { key: string; number: string; creator: string; reason: string; latestDate: string; rows: OvertimeRow[] }>();
  for (const item of items) {
    const key = item.requestId || item.id;
    const group = groups.get(key) || { key, number: item.number || 'Mesai Talebi', creator: item.createdByName || '', reason: item.reason?.trim() || '', latestDate: '', rows: [] };
    if (!group.reason && item.reason?.trim()) group.reason = item.reason.trim();
    group.rows.push({ ...item.row, id: item.id });
    if (item.row.date > group.latestDate) group.latestDate = item.row.date;
    groups.set(key, group);
  }
  return [...groups.values()]
    .sort((a, b) => b.latestDate.localeCompare(a.latestDate) || a.number.localeCompare(b.number, 'tr', { numeric: true }) || a.key.localeCompare(b.key))
    .map(group => ({ ...group, rows: group.rows.sort(compareOvertimePersonnel) }));
}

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
export type DailyOvertimeGroup = ReturnType<typeof dailyOvertimeGroups>[number] & {
  workDate?: string;
  decision?: OvertimeRow['decision'];
  label?: string;
  requestList?: boolean;
  shownRows?: ReadonlyMap<string, OvertimeRow[]>;
};

const workDay = (rowDate: string, startDate: string) => validOvertimeDate(rowDate) ? rowDate : startDate || '';

export function dailyOvertimeRows(group: DailyOvertimeGroup, record: OvertimeRecord) {
  if (group.shownRows) return group.shownRows.get(record.id) || [];
  return group.workDate !== undefined ? record.rows.filter(row => workDay(row.date, record.startDate) === group.workDate) : record.rows;
}

export function groupOvertimeByDecision(records: OvertimeRecord[], search = '', pendingRecords?: OvertimeRecord[]) {
  const query = overtimeNameKey(search);
  const sections = [
    { id: 'pending' as const, label: 'Onay Bekleyenler' },
    { id: 'approved' as const, label: 'Onaylananlar' },
    { id: 'rejected' as const, label: 'Reddedilenler' },
  ];
  const pendingSource = pendingRecords?.length
    ? [
        ...records,
        ...pendingRecords.filter(extra => !records.some(existing => existing.id === extra.id)),
      ]
    : records;
  return sections.map(({id, label}) => {
    const lists: DailyOvertimeGroup[] = [];
    let count = 0;
    const source = id === 'pending' ? pendingSource : records;
    for (const record of source) {
      if (record.deleted) continue;
      const headerMatch = !query || overtimeNameKey(`${record.number} ${record.createdByName}`).includes(query);
      const rows = record.rows.filter(row => row.decision === id &&
        (headerMatch || overtimeNameKey(`${row.name} ${row.department || record.department}`).includes(query)));
      if (!rows.length) continue;
      lists.push({
        key: `status-${id}:${record.id}`, date: record.startDate, creator: record.createdByName,
        decision: id, label: record.number || 'Mesai Talebi', requestList: true,
        records: [record], shownRows: new Map([[record.id, rows]]),
      });
      count += rows.length;
    }
    lists.sort((a, b) => (b.records[0].createdAt || '').localeCompare(a.records[0].createdAt || '') || a.key.localeCompare(b.key));
    return { key: `status-${id}`, id, label, count, rows: lists };
  });
}

/** The request stays whole; only the list view is split by the actual work day. */
export function groupOvertimeByWorkDate(records: OvertimeRecord[]) {
  const groups = new Map<string, DailyOvertimeGroup>();
  for (const record of records) {
    if (record.deleted) continue;
    for (const date of new Set(record.rows.map(row => workDay(row.date, record.startDate)))) {
      const key = JSON.stringify([date, record.createdBy || `record:${record.id}`]);
      const group = groups.get(key) || { key, date, workDate: date, creator: record.createdByName, records: [] };
      group.records.push(record);
      groups.set(key, group);
    }
  }
  return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date) || (a.creator || '').localeCompare(b.creator || '', 'tr'));
}

const overtimeDecisionOrder = { pending: 0, rejected: 1, approved: 2 };
export function dailyOvertimeEntries(group: DailyOvertimeGroup) {
  return group.records.flatMap(record => dailyOvertimeRows(group, record).map(row => ({ key: `${record.id}--${row.id}`, record, row }))).sort((a, b) =>
    (group.decision ? (b.row.date || '').localeCompare(a.row.date || '') : 0) || overtimeDecisionOrder[a.row.decision] - overtimeDecisionOrder[b.row.decision] || compareOvertimePersonnel(a.row, b.row) || (a.row.date || '').localeCompare(b.row.date || '') || (a.row.start || '').localeCompare(b.row.start || '') || (a.record.createdAt || '').localeCompare(b.record.createdAt || '') || a.key.localeCompare(b.key));
}
export function groupDailyOvertimeRequests(groups: DailyOvertimeGroup[], status = 'all', search = '') {
  const query = overtimeNameKey(search);
  const buckets = [
    { id: 'pending', label: 'Onay Bekleyenler', rows: [] as DailyOvertimeGroup[] },
    { id: 'rejected', label: 'Reddedilenler', rows: [] as DailyOvertimeGroup[] },
    { id: 'approved', label: 'Onaylananlar', rows: [] as DailyOvertimeGroup[] },
  ];
  for (const group of groups) {
    const scoped = group.workDate !== undefined ? group.records.map(record => ({ ...record, rows: dailyOvertimeRows(group, record) })) : group.records;
    const sourceRecords = new Map(group.records.map(record => [record.id, record]));
    const ordered = groupOvertimeRequests(scoped);
    for (const bucket of buckets) {
      const localRecords = ordered.find(result => result.id === bucket.id)?.rows || [];
      if ((status !== 'all' && status !== bucket.id) || !localRecords.length ||
        (query && !localRecords.some(record => overtimeNameKey(`${record.number} ${record.department} ${record.createdByName} ${record.rows.map(row => `${row.name} ${row.department}`).join(' ')}`).includes(query)))) continue;
      bucket.rows.push({ ...group, key: `${group.key}:${bucket.id}`, records: localRecords.map(record => sourceRecords.get(record.id)!) });
    }
  }
  return buckets.filter(bucket => bucket.rows.length);
}

export type OvertimeListChoice = { key?: string; recordId?: string; date?: string };

/** Keep a chosen list open when its last pending request changes status. */
export function pickDailyOvertimeList(groups: { rows: DailyOvertimeGroup[] }[], choice: OvertimeListChoice) {
  const lists = groups.flatMap(group => group.rows);
  const related = choice.recordId ? lists.filter(list => list.records.some(record => record.id === choice.recordId)) : [];
  return lists.find(list => list.key === choice.key)
    ?? related.find(list => list.date === choice.date)
    ?? related[0]
    ?? lists[0];
}

export function pickOvertimeDecisionList(groups: ReturnType<typeof groupOvertimeByDecision>, key?: string, recordId?: string) {
  return groups.find(group => group.key === key) ??
    (recordId ? groups.find(group => group.rows.some(list => list.records[0]?.id === recordId)) : undefined) ??
    groups[0];
}

export function dailyOvertimeReport(group: DailyOvertimeGroup): OvertimeRecord {
  const first = group.records[0];
  if (!first) throw new Error('Günlük mesai listesi boş.');
  const rows = dailyOvertimeEntries(group).map(entry => ({ ...entry.row, id: entry.key }));
  const starts = group.decision ? rows.map(row => row.date).filter(Boolean).sort() : [];
  const ends = group.decision ? rows.map(row => row.endDate).filter(Boolean).sort() : [];
  return { ...first, id: `daily-${first.id}`, number: `MS-${group.date.replaceAll('-', '')}`, department: [...new Set(group.records.map(record => record.department))].join(' / '),
    reason: [...new Set(group.records.map(record => record.reason).filter(Boolean))].join('\n'),
    ...(group.requestList ? { number: first.number, reason: first.reason } : {}),
    startDate: starts[0] || group.workDate || group.records.map(record => record.startDate).sort()[0],
    endDate: ends.at(-1) || (group.workDate ? rows.map(row => row.endDate).sort().at(-1) || group.workDate : group.records.map(record => record.endDate).sort().at(-1)!),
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
