import { jsPDF } from 'jspdf';
import type { OvertimeRecord } from './overtime';
import { overtimeSheetModel, overtimeSheetHeaders, overtimeSheetWidths } from './overtime-sheet';

/** Portrait A4. Fixed-height rows keep every batch of 20 together. */
export function buildOvertimePdf(record: OvertimeRecord, assets: { font: string; logo: string }, approvedOnly = false) {
  const sheet = overtimeSheetModel(record, approvedOnly);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  pdf.addFileToVFS('NotoSans.ttf', assets.font);
  pdf.addFont('NotoSans.ttf', 'NotoSans', 'normal');
  pdf.setFont('NotoSans');
  const columns = overtimeSheetWidths.map((_, i) => 10 + overtimeSheetWidths.slice(0, i).reduce((sum, width) => sum + width, 0));
  const fit = (value: string, width: number) => {
    if (pdf.getTextWidth(value) <= width) return value;
    const chars = Array.from(value);
    while (chars.length && pdf.getTextWidth(chars.join('') + '…') > width) chars.pop();
    return chars.join('') + '…';
  };
  sheet.pages.forEach((rows, page) => {
    if (page) pdf.addPage();
    pdf.setTextColor(0, 0, 0);
    pdf.addImage(assets.logo, 'PNG', 10, 8, 32, 12);
    pdf.setFontSize(15);
    pdf.text('FAZLA MESAİ RAPORU', 200, 17, { align: 'right' });
    pdf.setDrawColor(0, 0, 0);
    pdf.line(10, 23, 200, 23);
    pdf.setFontSize(9);
    const drawBold = (text: string, x: number, y: number, align?: 'left' | 'right') => {
      if (!text) return;
      pdf.setDrawColor(0, 0, 0);
      pdf.setLineWidth(0.18);
      pdf.text(text, x, y, align ? { align, renderingMode: 'fillThenStroke' } : { renderingMode: 'fillThenStroke' });
      pdf.setLineWidth(0.2);
    };
    pdf.text(fit(record.number, 85), 10, 29);
    if (sheet.datesSunday) {
      pdf.setFontSize(11.5);
      pdf.setTextColor(185, 28, 28);
      pdf.setDrawColor(185, 28, 28);
      pdf.setLineWidth(0.22);
      pdf.text(sheet.dates, 200, 29.2, { align: 'right', renderingMode: 'fillThenStroke' });
      const w = pdf.getTextWidth(sheet.dates);
      pdf.setLineWidth(0.35);
      pdf.line(200 - w, 30.5, 200, 30.5);
      pdf.setLineWidth(0.2);
      pdf.setTextColor(0, 0, 0);
      pdf.setDrawColor(0, 0, 0);
      pdf.setFontSize(9);
    } else if (sheet.datesWeekend) {
      drawBold(sheet.dates, 200, 29, 'right');
    } else {
      pdf.text(sheet.dates, 200, 29, { align: 'right' });
    }
    drawBold(fit(record.createdByName ? `Mesai Talep Eden: ${record.createdByName}` : '', 190), 10, 34);
    const reasonText = record.reason?.trim() ? `Mesai Gereği: ${record.reason.trim()}` : '';
    const reason = (pdf.splitTextToSize(reasonText, 190) as string[]);
    pdf.text(reason.slice(0, 2).map((line, i) => i === 1 && reason.length > 2 ? fit(line + '…', 190) : line), 10, 39);
    pdf.setFillColor(0, 0, 0);
    pdf.rect(10, 49, 190, 8, 'F');
    pdf.setTextColor(255);
    overtimeSheetHeaders.forEach((header, i) => pdf.text(header, columns[i] + 1.5, 54));
    pdf.setTextColor(0, 0, 0);
    rows.forEach((cells, index) => {
      const y = 57 + index * 10;
      const isWeekendRow = sheet.pageWeekends[page]?.[index] === true;
      if (index % 2 === 0) { pdf.setFillColor(245, 245, 245); pdf.rect(10, y, 190, 10, 'F'); }
      pdf.setDrawColor(190, 190, 190);
      pdf.line(10, y + 10, 200, y + 10);
      cells.forEach((cell, i) => {
        const width = overtimeSheetWidths[i] - 2.5;
        if (i === 2) {
          let size = 8.5;
          pdf.setFontSize(size);
          while (size > 6.5 && pdf.getTextWidth(cell) > width) {
            size -= 0.5;
            pdf.setFontSize(size);
          }
          if (isWeekendRow) drawBold(cell, columns[i] + 1.25, y + 6.15);
          else pdf.text(cell, columns[i] + 1.25, y + 6.15);
          pdf.setFontSize(9);
          return;
        }
        const lines = i === 1 || i === 6 ? (pdf.splitTextToSize(cell, width) as string[]) : [cell];
        const visible = lines.slice(0, 2).map((line, j) => fit(line + (j === 1 && lines.length > 2 ? '…' : ''), width));
        pdf.text(visible, columns[i] + 1.5, y + (visible.length === 1 ? 6.15 : 4.15));
      });
    });
    const bottom = 61 + rows.length * 10;
    pdf.setFillColor(240, 240, 240);
    pdf.rect(10, bottom, 190, 13, 'F');
    pdf.setDrawColor(0, 0, 0);
    pdf.rect(10, bottom, 190, 13, 'S');
    pdf.text(`Toplam: ${sheet.count} kayıt · ${sheet.total}`, 12, bottom + 5);
    pdf.text(`Hafta içi: ${sheet.weekday}   /   Hafta sonu: ${sheet.weekend}`, 12, bottom + 10);
    pdf.setFontSize(8);
    pdf.text(`Sayfa ${page + 1} / ${sheet.pages.length}`, 200, 286, { align: 'right' });
  });
  return pdf;
}
