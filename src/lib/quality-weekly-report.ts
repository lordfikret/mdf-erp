import { defaultFillingLineConfiguration, packagingReportSummary, parseFillingLineNumber, type FillingLineField, type FillingLineRecord } from './filling-line';

export const WEEKLY_REPORT_LIMIT = 5000;
export const WEEKLY_REPORT_CACHE_MS = 5 * 60 * 1000;
export const weeklyDateKey = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Famagusta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
export function shiftWeeklyDate(date: string, amount: number) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}
export function currentWeeklyRange(date = new Date()) {
  const today = weeklyDateKey(date);
  const day = new Date(`${today}T12:00:00Z`).getUTCDay();
  const start = shiftWeeklyDate(today, -((day + 6) % 7));
  return { start, end: shiftWeeklyDate(start, 6) };
}
export function validateWeeklyDates(start: string, end: string) {
  for (const date of [start, end]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T12:00:00Z`)) || new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) !== date) throw new Error('Geçerli başlangıç ve bitiş tarihleri seçin.');
  }
  if (start > end) throw new Error('Başlangıç tarihi bitiş tarihinden sonra olamaz.');
  if ((Date.parse(end) - Date.parse(start)) / 86400000 > 365) throw new Error('Tek raporda en fazla bir yıllık tarih aralığı seçin.');
}
export function buildQualityWeeklyReport(records: FillingLineRecord[], configuredFields: FillingLineField[], start: string, end: string, options: { processType: string; useDefaultFields?: boolean } = { processType: 'packaging' }) {
  validateWeeklyDates(start, end);
  const selected = [...new Map(records.filter(record => record.processType === options.processType && record.date >= start && record.date <= end).map(record => [record.id, record])).values()];
  const fieldsByKey = new Map((options.useDefaultFields === false ? [] : defaultFillingLineConfiguration(options.processType).fields).map(field => [field.key, field]));
  configuredFields.forEach(field => fieldsByKey.set(field.key, field));
  const fields = [...fieldsByKey.values()];
  const known = new Set(fields.map(field => field.key));
  const unmapped = new Set<string>();
  for (const record of selected) for (const [key, value] of Object.entries(record.values || {})) {
    const text = String(value ?? '').trim();
    if (!known.has(key) && key !== 'machine' && text && Number.isFinite(parseFillingLineNumber(text)) && parseFillingLineNumber(text) > 0) unmapped.add(key);
    const field = fieldsByKey.get(key);
    if (field?.type === 'number' && !field.computed && text) {
      const quantity = parseFillingLineNumber(text);
      if (!Number.isSafeInteger(quantity) || quantity < 0) throw new Error(`${record.date} / ${record.machineName || record.id}: ${field.label} değeri geçersiz. Kaydı düzeltin.`);
    }
  }
  const summary = packagingReportSummary(fields, selected);
  const mergeDetails = (details: typeof summary.scrapDetails) => {
    const groups = new Map<string, typeof details[number]>();
    for (const detail of details) {
      const key = detail.label.trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');
      const previous = groups.get(key);
      groups.set(key, previous ? { ...previous, quantity: previous.quantity + detail.quantity, rate: previous.rate + detail.rate } : detail);
    }
    return [...groups.values()];
  };
  summary.scrapDetails = mergeDetails(summary.scrapDetails);
  summary.secondQualityDetails = mergeDetails(summary.secondQualityDetails);
  const daily = [];
  const byDate = new Map<string, FillingLineRecord[]>();
  selected.forEach(record => byDate.set(record.date, [...(byDate.get(record.date) || []), record]));
  for (let date = start; date <= end; date = shiftWeeklyDate(date, 1)) {
    const rows = byDate.get(date) || [];
    const totals = packagingReportSummary(fields, rows);
    daily.push({ date, count: rows.length, aQuality: totals.aQuality, bQuality: totals.secondQuality, scrap: totals.scrap, witnessSample: totals.witnessSample, total: totals.totalProduction });
  }
  const byShift = new Map<string, FillingLineRecord[]>();
  selected.forEach(record => { const shift = record.shift?.trim() || 'Belirtilmemiş'; byShift.set(shift, [...(byShift.get(shift) || []), record]); });
  const shifts = [...byShift].sort(([a], [b]) => a.localeCompare(b, 'tr')).map(([shift, rows]) => ({ shift, count: rows.length, ...packagingReportSummary(fields, rows) }));
  return { start, end, recordCount: selected.length, syncIssues: selected.filter(record => record.syncStatus === 'failed').length, unmappedFields: [...unmapped], summary, daily, shifts };
}
export type QualityWeeklyReport = ReturnType<typeof buildQualityWeeklyReport>;
