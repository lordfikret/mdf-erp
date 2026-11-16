import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { jsPDF } from 'jspdf';
import { overtimeDuration, overtimeMinutes, type OvertimeRecord } from './overtime';

export function overtimeMailPdf(record: OvertimeRecord) {
  const rows = record.rows.filter(row => row.decision === 'approved');
  if (!rows.length || rows.length > 1000) throw new Error('Rapor satır sayısı geçersiz.');
  const compact = rows.length <= 6 && rows.every(row => [row.note, row.decisionNote].join(' ').length <= 160) && (record.reason || '').length <= 300;
  const pdf = new jsPDF({ unit: 'mm', format: compact ? 'a5' : 'a4', orientation: 'landscape', compress: true });
  pdf.addFileToVFS('NotoSans.ttf', readFileSync(join(process.cwd(), 'public/fonts/NotoSans-Regular.ttf')).toString('base64'));
  pdf.addFont('NotoSans.ttf', 'NotoSans', 'normal'); pdf.setFont('NotoSans');
  const logo = readFileSync(join(process.cwd(), 'public/MEDEF_LOGO.png')).toString('base64');
  const pageWidth = pdf.internal.pageSize.getWidth(), pageHeight = pdf.internal.pageSize.getHeight();
  const tableWidth = pageWidth - 20, bottom = pageHeight - 16, lineHeight = compact ? 4 : 4.5;
  const widths = [.16, .12, .10, .07, .075, .12, .17, .185].map(ratio => ratio * tableWidth);
  const x = widths.map((_, i) => 10 + widths.slice(0, i).reduce((sum, width) => sum + width, 0));
  const weekend = rows.reduce((sum, row) => [0, 6].includes(new Date(`${row.date}T12:00:00Z`).getUTCDay()) ? sum + overtimeMinutes(row) : sum, 0);
  const totalMinutes = rows.reduce((sum, row) => sum + overtimeMinutes(row), 0);
  const date = (value: string) => value.split('-').reverse().join('.');
  const header = () => {
    pdf.addImage(logo, 'PNG', 10, 9, 35, 12.4);
    pdf.setTextColor(23, 43, 65); pdf.setFontSize(compact ? 13 : 17);
    pdf.text('FAZLA MESAİ ONAY RAPORU', pageWidth - 10, 17, { align: 'right' });
    pdf.setDrawColor(36, 62, 87); pdf.setLineWidth(.6); pdf.line(10, 26, pageWidth - 10, 26);
    pdf.setFontSize(9); pdf.text(String(record.number), 10, 32);
    pdf.text(`${date(record.startDate)} – ${date(record.endDate)}`, pageWidth - 10, 32, { align: 'right' });
    const summaries = [`${new Set(rows.map(row => row.personId)).size} personel · ${rows.length} kayıt`, `Hafta içi: ${overtimeDuration(totalMinutes - weekend)}`, `Hafta sonu: ${overtimeDuration(weekend)}`];
    summaries.forEach((label, i) => {
      const left = 10 + i * tableWidth / 3;
      pdf.setFillColor(239, 243, 247); pdf.roundedRect(left, 36, tableWidth / 3 - 2, 12, 1.2, 1.2, 'F');
      pdf.setFontSize(compact ? 8 : 10); pdf.text(label, left + 3, 43.5);
    });
    pdf.setFillColor(36, 62, 87); pdf.rect(10, 52, tableWidth, 12, 'F');
    pdf.setTextColor(255); pdf.setFontSize(compact ? 7.8 : 9);
    ['Ad Soyad', 'Tarih', 'Başlangıç', 'Bitiş', 'Mola', 'Süre', 'Onaylayan', 'Açıklama'].forEach((label, i) => pdf.text(pdf.splitTextToSize(label, widths[i] - 3), x[i] + 1.5, 57));
    pdf.setTextColor(30, 40, 52); pdf.setFontSize(compact ? 8.6 : 9.5); pdf.setLineWidth(.15);
  };
  header(); let y = 64;
  const newPage = () => { pdf.addPage(); header(); y = 64; };
  const maxLines = Math.max(1, Math.floor((bottom - 64 - 4) / lineHeight));
  rows.forEach((row, index) => {
    const cells = [row.name, date(row.date), row.start, row.end, `${row.breakMinutes} dk`, overtimeDuration(overtimeMinutes(row)), row.reviewedBy, [row.note, row.decisionNote].filter(Boolean).join(' · ')];
    const lines = cells.map((value, i) => pdf.splitTextToSize(String(value || '—'), widths[i] - 3) as string[]);
    for (let offset = 0; offset < Math.max(...lines.map(value => value.length)); offset += maxLines) {
      const group = lines.map(value => value.slice(offset, offset + maxLines));
      const height = Math.max(10, ...group.map(value => value.length * lineHeight + 4));
      if (y + height > bottom) newPage();
      if (index % 2 === 0) { pdf.setFillColor(248, 250, 252); pdf.rect(10, y, tableWidth, height, 'F'); }
      group.forEach((value, i) => { pdf.setDrawColor(195, 204, 214); pdf.rect(x[i], y, widths[i], height); if (value.length) pdf.text(value, x[i] + 1.5, y + 5, { lineHeightFactor: lineHeight / ((compact ? 8.6 : 9.5) * .352778) }); });
      y += height;
    }
  });
  if (y + 15 > bottom) newPage();
  pdf.setFillColor(231, 238, 245); pdf.roundedRect(10, y + 3, tableWidth, 11, 1, 1, 'F');
  pdf.setFontSize(compact ? 10 : 11); pdf.text(`TOPLAM ONAYLI SÜRE: ${overtimeDuration(totalMinutes)}`, pageWidth - 14, y + 10, { align: 'right' }); y += 20;
  pdf.setFontSize(compact ? 8.6 : 9.5);
  const detail = [record.department && `Birim: ${record.department}`, record.reason && `Açıklama: ${record.reason}`].filter(Boolean).join('\n');
  for (const line of pdf.splitTextToSize(detail, tableWidth) as string[]) {
    if (y + lineHeight > bottom) newPage();
    pdf.text(line, 10, y); y += lineHeight;
  }
  const total = pdf.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    pdf.setPage(i); pdf.setDrawColor(205, 212, 219); pdf.line(10, pageHeight - 11, pageWidth - 10, pageHeight - 11);
    pdf.setFontSize(7.5); pdf.setTextColor(90, 103, 116); pdf.text('MEDEF ERP · Onaylanan mesai kayıtları', 10, pageHeight - 6);
    pdf.text(`Sayfa ${i} / ${total}`, pageWidth - 10, pageHeight - 6, { align: 'right' });
  }
  return Buffer.from(pdf.output('arraybuffer'));
}
