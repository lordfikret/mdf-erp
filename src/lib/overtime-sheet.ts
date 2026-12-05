import { overtimeDuration, overtimeMinutes, overtimeToday, validOvertimeDate, type OvertimeRecord, type OvertimeRow } from './overtime';

const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export const overtimeDateLabel = (date: string, short = false) => date.split('-').slice(short ? 1 : 0).reverse().join('.');
export const overtimeDayIndex = (date: string) => validOvertimeDate(date) ? new Date(`${date}T12:00:00Z`).getUTCDay() : -1;
export const overtimeIsWeekend = (date: string) => { const day = overtimeDayIndex(date); return day === 0 || day === 6; };
export const overtimeLongDateLabel = (date: string) => {
  const day = overtimeDayIndex(date);
  return day >= 0 ? `${overtimeDateLabel(date)} ${TR_DAYS[day]}` : overtimeDateLabel(date);
};
export const overtimeHoursLabel = (row: OvertimeRow) => `${row.start} - ${row.end}`;
export const overtimeDecisionLabel = (row: OvertimeRow) => ({ approved: 'Onaylandı', rejected: 'Reddedildi', pending: 'Bekliyor' })[row.decision];
export const overtimeHalfHours = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
export const overtimePeriodKey = (row: OvertimeRow) => `${row.date}|${overtimeHoursLabel(row)}`;
export function overtimePeriods(rows: OvertimeRow[]) {
  return [...new Map(rows.map(row => [overtimePeriodKey(row), row])).values()]
    .sort((a, b) => overtimePeriodKey(a).localeCompare(overtimePeriodKey(b)))
    .map(row => `${overtimeDateLabel(row.date, true)} · ${overtimeHoursLabel(row)}`);
}

export function defaultOvertimeWeek(now = new Date()) {
  const to = overtimeToday(now);
  return { from: new Date(Date.parse(to) - 6 * 86400000).toISOString().slice(0, 10), to };
}

export function overtimeReportRange(from: string, to: string) {
  if (!validOvertimeDate(from) || !validOvertimeDate(to) || from > to || Date.parse(to) - Date.parse(from) > 92 * 86400000)
    throw new Error('En fazla 93 günlük geçerli bir tarih aralığı seçin.');
  return { from, to };
}

export const overtimeSheetWidths = [8, 37, 39, 26, 22, 22, 36];
export const overtimeSheetHeaders = ['No', 'Ad Soyad', 'Tarih', 'Çalışma Saati', 'Fazla Mesai', 'Durum', 'Onaylayan'];
export function overtimeSheetModel(record: OvertimeRecord, approvedOnly = false) {
  const rows = record.rows.filter(row => !approvedOnly || row.decision === 'approved')
    .sort((a, b) => a.date.localeCompare(b.date) || (a.department || '').localeCompare(b.department || '', 'tr') || a.name.localeCompare(b.name, 'tr') || a.start.localeCompare(b.start));
  if (!rows.length || rows.length > 1000) throw new Error('Rapor satır sayısı geçersiz.');
  const minutes = rows.map(overtimeMinutes);
  const total = minutes.reduce((a, b) => a + b, 0);
  const weekend = minutes.reduce((sum, value, i) => overtimeIsWeekend(rows[i].date) ? sum + value : sum, 0);
  const pages = Array.from({ length: Math.ceil(rows.length / 20) }, (_, page) => rows.slice(page * 20, page * 20 + 20).map((row, index) => [
    String(page * 20 + index + 1), row.name, overtimeLongDateLabel(row.date), overtimeHoursLabel(row), overtimeDuration(minutes[page * 20 + index]), overtimeDecisionLabel(row),
    row.decision === 'approved' ? row.reviewedBy?.trim() || '-' : '-',
  ]));
  const pageWeekends = Array.from({ length: Math.ceil(rows.length / 20) }, (_, page) => rows.slice(page * 20, page * 20 + 20).map(row => overtimeIsWeekend(row.date)));
  const firstDate = rows[0]?.date || record.startDate;
  const lastDate = rows.at(-1)?.date || firstDate;
  const datesSunday = firstDate === lastDate && overtimeDayIndex(firstDate) === 0;
  const dates = datesSunday
    ? `${overtimeDateLabel(firstDate)} PAZAR`
    : firstDate === lastDate
      ? overtimeLongDateLabel(firstDate)
      : `${overtimeLongDateLabel(firstDate)} - ${overtimeLongDateLabel(lastDate)}`;
  const datesWeekend = firstDate === lastDate ? overtimeIsWeekend(firstDate) : (overtimeIsWeekend(firstDate) || overtimeIsWeekend(lastDate));
  return { pages, pageWeekends, dates, datesWeekend, datesSunday, total: overtimeDuration(total), weekday: overtimeDuration(total - weekend), weekend: overtimeDuration(weekend), count: rows.length };
}
