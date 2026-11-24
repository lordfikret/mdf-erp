import { jsPDF } from 'jspdf';
import { attendanceDisplayStatus, attendanceWasLate, readAttendanceShifts, summarizeAttendance, type AttendanceRecord } from './attendance';

export type AttendancePdfInput = {
  date: string;
  department: string;
  search: string;
  showRemoved: boolean;
  rows: { name: string; department: string; record?: AttendanceRecord }[];
};

const headers = ['No', 'Ad Soyad', 'Birim', '08:00-16:00', '16:00-24:00', 'Geç geldi', 'Durum', 'Açıklama'];
const widths = [8, 40, 27, 18, 18, 15, 27, 37];
const x = 10;
const rowsPerPage = 60;
const rowHeight = 4;
const tableStart = 41;
const contentWidth = widths.reduce((sum, width) => sum + width, 0);
const columns = widths.map((_, index) => x + widths.slice(0, index).reduce((sum, width) => sum + width, 0));

export function buildAttendancePdf(input: AttendancePdfInput, assets: { font: string; logo: string }) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  pdf.addFileToVFS('NotoSans.ttf', assets.font);
  pdf.addFont('NotoSans.ttf', 'NotoSans', 'normal');
  pdf.setFont('NotoSans');
  const totals = summarizeAttendance(input.rows.map(row => row.record));
  const date = input.date.split('-').reverse().join('.');
  const scope = [input.showRemoved ? 'Çıkarılan personel' : 'Aktif personel', input.department || 'Tüm birimler', input.search.trim() && `Arama: ${input.search.trim()}`].filter(Boolean).join('  |  ');
  let clipped = false;
  const fit = (value: string, width: number, track = true) => {
    const clean = value.replace(/\s+/g, ' ').trim();
    if (pdf.getTextWidth(clean) <= width) return clean;
    if (track) clipped = true;
    const chars = Array.from(clean);
    let min = 0, max = chars.length;
    while (min < max) {
      const mid = Math.ceil((min + max) / 2);
      if (pdf.getTextWidth(chars.slice(0, mid).join('') + '…') <= width) min = mid;
      else max = mid - 1;
    }
    return chars.slice(0, min).join('') + '…';
  };
  const startPage = () => {
    pdf.addImage(assets.logo, 'PNG', x, 7, 29, 10, 'attendance-logo');
    pdf.setFontSize(13);
    pdf.setTextColor(25, 43, 63);
    pdf.text('PERSONEL YOKLAMA RAPORU', x + contentWidth, 12, { align: 'right' });
    pdf.setFontSize(8.5);
    pdf.text(date, x + contentWidth, 17, { align: 'right' });
    pdf.setDrawColor(209, 218, 229);
    pdf.line(x, 20, x + contentWidth, 20);
    pdf.text(fit(scope, contentWidth, false), x, 24.8);
    pdf.setFillColor(235, 242, 248);
    pdf.roundedRect(x, 27, contentWidth, 6, 1, 1, 'F');
    pdf.setFontSize(8);
    pdf.text(`Personel: ${input.rows.length}   |   Geldi: ${totals.present}   |   Geç geldi: ${totals.late}   |   İzinli: ${totals.leave}   |   Raporlu: ${totals.sick}   |   İşaretlenmedi: ${totals.unmarked}`, x + 2, 31);
    pdf.setFillColor(34, 55, 75);
    pdf.rect(x, 35, contentWidth, 6, 'F');
    pdf.setTextColor(255);
    headers.forEach((name, index) => {
      const centered = index === 0 || (index >= 3 && index <= 5);
      pdf.text(name, columns[index] + (centered ? widths[index] / 2 : 1.5), 39, { align: centered ? 'center' : 'left' });
    });
    pdf.setFontSize(7.5);
    pdf.setTextColor(25, 43, 63);
  };

  startPage();
  input.rows.forEach(({ name, department, record }, index) => {
    const position = index % rowsPerPage;
    if (index && !position) { pdf.addPage(); startPage(); }
    const y = tableStart + position * rowHeight;
    const shifts = readAttendanceShifts(record?.shifts);
    const values = [
      String(index + 1), name, department || '-', shifts.morning ? 'X' : '-', shifts.evening ? 'X' : '-',
      attendanceWasLate(record) ? 'Evet' : '-', attendanceDisplayStatus(record), record?.note || '-',
    ];
    if (index % 2 === 0) { pdf.setFillColor(246, 248, 251); pdf.rect(x, y, contentWidth, rowHeight, 'F'); }
    pdf.setDrawColor(225, 231, 238);
    pdf.line(x, y + rowHeight, x + contentWidth, y + rowHeight);
    values.forEach((value, column) => {
      const centered = column === 0 || (column >= 3 && column <= 5);
      pdf.text(fit(value, widths[column] - 3), columns[column] + (centered ? widths[column] / 2 : 1.5), y + 2.8, { align: centered ? 'center' : 'left' });
    });
  });

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFontSize(8);
    pdf.setTextColor(90, 102, 115);
    pdf.text(`08:00-16:00: ${totals.morning}  |  16:00-24:00: ${totals.evening}`, x, 287);
    if (clipped) pdf.text('… Kısaltılan metinlerin tamamı Yoklama ekranında görünür.', x, 291);
    pdf.text(`Sayfa ${page} / ${pages}`, x + contentWidth, 287, { align: 'right' });
  }
  return pdf;
}

async function assetBase64(path: string) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Rapor yazı tipi veya logosu yüklenemedi.');
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Rapor dosyası okunamadı.'));
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(blob);
  });
}

export async function downloadAttendancePdf(input: AttendancePdfInput, canSave = () => true) {
  const [font, logo] = await Promise.all([assetBase64('/fonts/NotoSans-Regular.ttf'), assetBase64('/MEDEF_LOGO.png')]);
  if (canSave()) buildAttendancePdf(input, { font, logo }).save(`Yoklama-${input.date}.pdf`);
}
