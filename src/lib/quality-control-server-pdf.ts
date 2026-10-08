import { jsPDF } from 'jspdf';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { qcReportEntries } from './quality-control-backup';
import { formatQCDate, isMasterParameter, isValueWithinTolerance, type QCRecord, type QCTemplate } from './quality-control';
import { qcPhotoGrid, qcReportStorageUrl, readQCReportImage } from './quality-control-report-images';

/** Server-only renderer. All measurements of each form occupy one page. */
export async function createServerQCReport(records: QCRecord[], templates: QCTemplate[]) {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const font = fs.readFileSync(path.join(process.cwd(), 'public/fonts/NotoSans-Regular.ttf')).toString('base64');
  pdf.addFileToVFS('NotoSans.ttf', font); pdf.addFont('NotoSans.ttf', 'NotoSans', 'normal'); pdf.setFont('NotoSans');
  const logo = fs.readFileSync(path.join(process.cwd(), 'public/MEDEF_LOGO.png'));
  let pages = 0;
  const header = (title: string, record: QCRecord) => {
    if (pages++) pdf.addPage();
    pdf.addImage(logo, 'PNG', 8, 8, 30, 12);
    pdf.setTextColor(23, 32, 51); pdf.setFontSize(13); pdf.text(title, 43, 13);
    pdf.setFontSize(9); pdf.text(`${record.templateName} · ${formatQCDate(record.date)} · ${record.shift}`, 43, 20);
  };
  for (const { record, template, hours } of qcReportEntries(records, templates)) {
    header('KALİTE KONTROL FORMU', record);
    const columns = ['Kontrol Noktası', 'Tolerans', 'Makine / Hat', 'Cihaz', ...hours.flatMap(hour => [`${hour} Min`, `${hour} Maks`]), 'Açıklama'];
    const widths = [48, 27, 22, 25, ...hours.flatMap(() => [((281 - 152) / Math.max(1, hours.length * 2)), ((281 - 152) / Math.max(1, hours.length * 2))]), 30];
    if (!hours.length) widths[0] += 129;
    const rows = template.parameters.map(parameter => [parameter.name, parameter.tolerance, [parameter.machineNo, parameter.hatNo].filter(Boolean).join(' / '), parameter.equipment,
      ...hours.flatMap(hour => { const value = record.measurements?.[hour]?.[parameter.id]; return isMasterParameter(parameter) ? [value?.min || '', value?.min || ''] : [value?.min || '', value?.max || '']; }), record.paramNotes?.[parameter.id] || '']);
    rows.push(['Kontrol Eden Personel', '', '', '', ...hours.flatMap(hour => [record.inspectors?.[hour] || '', '']), '']);
    const size = Math.min(8, 365 / Math.max(1, rows.length)); pdf.setFontSize(size);
    const wrapped = [columns, ...rows].map(row => row.map((value, i) => pdf.splitTextToSize(String(value || '—'), widths[i] - 2) as string[]));
    const naturalHeights = wrapped.map(row => Math.max(...row.map(cell => cell.length)) * size * 0.38 + 2);
    const scale = Math.min(1, 171 / naturalHeights.reduce((sum, height) => sum + height, 0));
    pdf.setFontSize(size * scale); let y = 28;
    wrapped.forEach((row, rowIndex) => {
      const height = naturalHeights[rowIndex] * scale; let x = 8;
      row.forEach((lines, col) => {
        pdf.setFillColor(rowIndex === 0 ? 226 : 255, rowIndex === 0 ? 232 : 255, rowIndex === 0 ? 240 : 255);
        if (rowIndex > 0 && rowIndex <= template.parameters.length && col >= 4 && col < columns.length - 1) {
          const parameter = template.parameters[rowIndex - 1];
          if (!isValueWithinTolerance(rows[rowIndex - 1][col], parameter.tolerance, isMasterParameter(parameter))) pdf.setFillColor(254, 226, 226);
        }
        pdf.setDrawColor(148, 163, 184); pdf.rect(x, y, widths[col], height, 'FD');
        pdf.text(lines, x + 1, y + 1 + size * scale * 0.35, { lineHeightFactor: 1.08 }); x += widths[col];
      }); y += height;
    });
    const photos = record.attachments || [];
    if (photos.length) {
      header('KONTROL GÖRSELLERİ', record);
      const layout = qcPhotoGrid(photos.length, 281, 168, 4);
      for (const [index, photo] of photos.entries()) {
        if (photo.storagePath !== `quality-control/${record.id}/${photo.id}`) throw new Error('Görsel kaynağı geçersiz.');
        const url = qcReportStorageUrl(photo.url, 'retim-takip.firebasestorage.app', photo.storagePath);
        if (!url) throw new Error('Görsel kaynağı geçersiz.');
        const blob = await readQCReportImage(await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) }));
        const image = await sharp(Buffer.from(await blob.arrayBuffer()), { limitInputPixels: 40000000 }).rotate().resize(1200, 650, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer({ resolveWithObject: true });
        const x = 8 + index % layout.columns * (layout.cellWidth + layout.gap), y = 29 + Math.floor(index / layout.columns) * (layout.cellHeight + layout.gap);
        const photoHeight = layout.cellHeight * 0.7;
        const ratio = Math.min(layout.cellWidth / image.info.width, photoHeight / image.info.height);
        pdf.addImage(image.data, 'JPEG', x + (layout.cellWidth - image.info.width * ratio) / 2, y, image.info.width * ratio, image.info.height * ratio);
        const caption = `${index + 1}. ${record.attachmentNotes?.[photo.id]?.trim() || photo.name}\nEkleyen: ${photo.uploadedBy || 'Belirtilmemiş'}`;
        let fontSize = Math.min(8, layout.cellWidth / 4);
        pdf.setFontSize(fontSize);
        let lines = pdf.splitTextToSize(caption, layout.cellWidth) as string[];
        while (lines.length * fontSize * 0.4 > layout.cellHeight * 0.28) { fontSize *= 0.9; pdf.setFontSize(fontSize); lines = pdf.splitTextToSize(caption, layout.cellWidth) as string[]; }
        pdf.text(lines, x, y + photoHeight + fontSize * 0.4, { lineHeightFactor: 1.08 });
      }
    }
  }
  for (let page = 1; page <= pages; page++) { pdf.setPage(page); pdf.setFontSize(8); pdf.text(`${page} / ${pages}`, 289, 205, { align: 'right' }); }
  return Buffer.from(pdf.output('arraybuffer'));
}
