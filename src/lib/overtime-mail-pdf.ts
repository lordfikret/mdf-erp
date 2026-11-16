import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { jsPDF } from 'jspdf';
import { overtimeDuration, overtimeMinutes, type OvertimeRecord } from './overtime';
export function overtimeMailPdf(record: OvertimeRecord) {
  const rows = record.rows.filter(row => row.decision === 'approved');
  if (!rows.length || rows.length > 1000) throw new Error('Rapor satır sayısı geçersiz.');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape', compress: true });
  pdf.addFileToVFS('NotoSans.ttf', readFileSync(join(process.cwd(), 'public/fonts/NotoSans-Regular.ttf')).toString('base64'));
  pdf.addFont('NotoSans.ttf', 'NotoSans', 'normal'); pdf.setFont('NotoSans');
  const x = [10, 58, 83, 103, 123, 143, 168, 218], widths = [48, 25, 20, 20, 20, 25, 50, 69];
  const header = () => {
    pdf.setFontSize(15); pdf.text('FAZLA MESAİ ONAY RAPORU', 148, 14, { align: 'center' });
    pdf.setFontSize(9); pdf.text(String(record.number).slice(0, 100), 10, 24);
    pdf.text(`${record.startDate.split('-').reverse().join('.')} – ${record.endDate.split('-').reverse().join('.')}`, 287, 24, { align: 'right' });
    pdf.setFillColor(231, 235, 240); pdf.rect(10, 29, 277, 9, 'F');
    ['Ad Soyad', 'Tarih', 'Başlangıç', 'Bitiş', 'Mola', 'Süre', 'Onaylayan', 'Açıklama'].forEach((label, i) => pdf.text(label, x[i] + 2, 35));
  };
  header(); let y = 38;
  for (const row of rows) {
    const cells = [row.name, row.date.split('-').reverse().join('.'), row.start, row.end, `${row.breakMinutes} dk`, overtimeDuration(overtimeMinutes(row)), row.reviewedBy, [row.note, row.decisionNote].filter(Boolean).join(' · ')];
    const lines = cells.map((value, i) => pdf.splitTextToSize(String(value || '—'), widths[i] - 4) as string[]);
    const height = Math.max(10, ...lines.map(value => value.length * 4 + 4));
    // Long notes are continued, not clipped, on later pages.
    const maxLines = 35;
    for (let offset = 0; offset < Math.max(...lines.map(v => v.length)); offset += maxLines) {
      const group = lines.map(value => value.slice(offset, offset + maxLines));
      const h = Math.min(height, Math.max(10, ...group.map(value => value.length * 4 + 4)));
      if (y + h > 185) { pdf.addPage(); header(); y = 38; }
      group.forEach((value, i) => { pdf.setDrawColor(170); pdf.rect(x[i], y, widths[i], h); if (value.length) pdf.text(value, x[i] + 2, y + 5); });
      y += h;
    }
  }
  if (y + 12 > 195) { pdf.addPage(); header(); y = 38; }
  pdf.setFontSize(10); pdf.text(`Toplam: ${rows.length} satır · ${overtimeDuration(rows.reduce((sum, row) => sum + overtimeMinutes(row), 0))}`, 10, y + 9);
  const total = pdf.getNumberOfPages(); for (let i = 1; i <= total; i++) { pdf.setPage(i); pdf.setFontSize(8); pdf.text(`Sayfa ${i} / ${total}`, 287, 202, { align: 'right' }); }
  return Buffer.from(pdf.output('arraybuffer'));
}
