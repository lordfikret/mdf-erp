import type jsPDF from 'jspdf';
import { readQCReportImage, qcPhotoGrid } from './quality-control-report-images';
import { auth } from './firebase/config';

export type GkkReportPhoto = { id: string; name: string; url: string; storagePath: string; note?: string };

export async function loadGkkReportPhoto(itemId: string, photo: GkkReportPhoto) {
  const user = auth.currentUser;
  if (!user) throw new Error('Rapor görselleri için tekrar giriş yapın.');
  if (photo.storagePath !== `gkk-reports/${itemId}/${photo.id}`) throw new Error('Görsel bu GKK kaydına ait değil.');
  const token = await user.getIdToken();
  let response: Response;
  try {
    response = await fetch('/api/gkk/report-image', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ itemId, photoId: photo.id, url: photo.url }), signal: AbortSignal.timeout(40000)
    });
  } catch { throw new Error(`${photo.name}: Görsel aktarımı tamamlanamadı. Bağlantınızı kontrol edip tekrar deneyin.`); }
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(`${photo.name}: ${result?.error || 'Görsel indirilemedi.'}`);
  }
  return readQCReportImage(response);
}

/** Keep the first page untouched and fit all photos on one A4 appendix. */
export async function appendGkkReportPhotos(pdf: jsPDF, photos: GkkReportPhoto[], product: string, lot: string, itemId: string) {
  if (!photos.length) return;
  const layout = photos.length <= 6 ? { columns: 2, cellWidth: 530, cellHeight: 475, gap: 20 } : qcPhotoGrid(photos.length, 1080, 1465, 20);
  const captionFont = Math.min(19, layout.cellWidth / 20, layout.cellHeight / 16);
  const captionHeight = photos.length <= 6 ? 100 : captionFont * 3.7 + 15;
  const imageHeight = Math.max(1, layout.cellHeight - captionHeight);
  const canvas = document.createElement('canvas'); canvas.width = 1190; canvas.height = 1684;
  const context = canvas.getContext('2d'); if (!context) throw new Error('Görsel sayfası oluşturulamadı.');
  context.fillStyle = 'white'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#172033'; context.font = 'bold 30px Arial'; context.fillText('ÜRÜN / UYGUNSUZLUK GÖRSELLERİ', 55, 65);
  context.font = '22px Arial'; context.fillText(`${product} · GKK Lot: ${lot}`, 55, 103);
  for (let index = 0; index < photos.length; index++) {
    const photo = photos[index]; const blob = await loadGkkReportPhoto(itemId, photo);
    const source = URL.createObjectURL(blob);
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => { const timer = setTimeout(() => reject(new Error(`${photo.name} okunamadı.`)), 10000); image.onload = () => { clearTimeout(timer); resolve(); }; image.onerror = () => { clearTimeout(timer); reject(new Error(`${photo.name} okunamadı.`)); }; image.src = source; });
      const x = 55 + index % layout.columns * (layout.cellWidth + layout.gap), y = 145 + Math.floor(index / layout.columns) * (layout.cellHeight + layout.gap);
      context.strokeStyle = '#cbd5e1'; context.strokeRect(x, y, layout.cellWidth, layout.cellHeight);
      const ratio = Math.min((layout.cellWidth - 24) / image.naturalWidth, imageHeight / image.naturalHeight);
      const width = image.naturalWidth * ratio, height = image.naturalHeight * ratio;
      context.drawImage(image, x + (layout.cellWidth - width) / 2, y + 12 + (imageHeight - height) / 2, width, height);
      context.fillStyle = '#172033'; context.font = `${captionFont}px Arial`;
      const textY = y + imageHeight + 12 + captionFont * 1.3;
      const characters = Array.from(`${index + 1}. ${photo.note || photo.name}`); let line = '', lineIndex = 0;
      for (const character of characters) {
        if (character === '\n' || (context.measureText(line + character).width > layout.cellWidth - 40 && line)) {
          if (lineIndex === 2) { context.fillText(line + '…', x + 12, textY + 2 * captionFont * 1.2); line = ''; break; }
          context.fillText(line, x + 12, textY + lineIndex++ * captionFont * 1.2); line = character === '\n' ? '' : character;
        } else line += character;
      }
      if (line) context.fillText(line, x + 12, textY + lineIndex * captionFont * 1.2);
    } finally { URL.revokeObjectURL(source); }
  }
  pdf.addPage(); pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight(), undefined, 'FAST');
}
