import type jsPDF from 'jspdf';
import { readQCReportImage } from './quality-control-report-images';

export type GkkReportPhoto = { id: string; name: string; url: string; storagePath: string; note?: string };

/** The first page is left untouched. Up to six photos occupy one A4 appendix. */
export async function appendGkkReportPhotos(pdf: jsPDF, photos: GkkReportPhoto[], product: string, lot: string) {
  if (!photos.length) return;
  if (photos.length > 6) throw new Error('İkinci sayfaya en fazla 6 görsel eklenebilir.');
  const canvas = document.createElement('canvas'); canvas.width = 1190; canvas.height = 1684;
  const context = canvas.getContext('2d'); if (!context) throw new Error('Görsel sayfası oluşturulamadı.');
  context.fillStyle = 'white'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#172033'; context.font = 'bold 30px Arial'; context.fillText('ÜRÜN / UYGUNSUZLUK GÖRSELLERİ', 55, 65);
  context.font = '22px Arial'; context.fillText(`${product} · GKK Lot: ${lot}`, 55, 103);
  for (let index = 0; index < photos.length; index++) {
    const photo = photos[index]; const blob = await readQCReportImage(await fetch(photo.url, { signal: AbortSignal.timeout(20000) }));
    const source = URL.createObjectURL(blob);
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => { const timer = setTimeout(() => reject(new Error(`${photo.name} okunamadı.`)), 10000); image.onload = () => { clearTimeout(timer); resolve(); }; image.onerror = () => { clearTimeout(timer); reject(new Error(`${photo.name} okunamadı.`)); }; image.src = source; });
      const x = 55 + index % 2 * 550, y = 145 + Math.floor(index / 2) * 495;
      context.strokeStyle = '#cbd5e1'; context.strokeRect(x, y, 530, 475);
      const ratio = Math.min(506 / image.naturalWidth, 375 / image.naturalHeight);
      const width = image.naturalWidth * ratio, height = image.naturalHeight * ratio;
      context.drawImage(image, x + (530 - width) / 2, y + 12 + (375 - height) / 2, width, height);
      context.fillStyle = '#172033'; context.font = '19px Arial';
      const characters = Array.from(`${index + 1}. ${photo.note || photo.name}`); let line = '', lineIndex = 0;
      for (const character of characters) {
        if (context.measureText(line + character).width > 490 && line) {
          if (lineIndex === 2) { context.fillText(line + '…', x + 12, y + 459); line = ''; break; }
          context.fillText(line, x + 12, y + 413 + lineIndex++ * 23); line = character;
        } else line += character;
      }
      if (line) context.fillText(line, x + 12, y + 413 + lineIndex * 23);
    } finally { URL.revokeObjectURL(source); }
  }
  pdf.addPage(); pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight(), undefined, 'FAST');
}
