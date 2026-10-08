export const QC_REPORT_IMAGE_LIMIT = 10 * 1024 * 1024;

export function qcReportStorageUrl(value: unknown, bucket: string, expectedPath: string) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== 'firebasestorage.googleapis.com' || url.username || url.password || url.port) return null;
    if (url.pathname !== `/v0/b/${bucket}/o/${encodeURIComponent(expectedPath)}` || url.searchParams.get('alt') !== 'media' || !url.searchParams.get('token')) return null;
    return url.toString();
  } catch { return null; }
}

/** Keep all photos at the same physical size in the landscape report. */
export const QC_REPORT_PHOTO_FRAME = { width: 500, height: 240, perPage: 4, sheetHeight: 770 } as const;

export function qcPhotoGrid(count: number, width = 1030, height = 610, gap = 12) {
  if (!Number.isInteger(count) || count < 1) throw new Error('Görsel sayısı geçersiz.');
  const columns = Math.min(count, Math.ceil(Math.sqrt(count * width / height)));
  const rows = Math.ceil(count / columns);
  gap = Math.min(gap, width / (columns * 2), height / (rows * 2));
  const cellWidth = (width - gap * (columns - 1)) / columns;
  const cellHeight = (height - gap * (rows - 1)) / rows;
  return { columns, rows, cellWidth, cellHeight, gap };
}

export function qcReportImageSize(width: number, height: number, frameWidth: number = QC_REPORT_PHOTO_FRAME.width - 22, frameHeight: number = QC_REPORT_PHOTO_FRAME.height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error('Görsel ölçüsü geçersiz.');
  // html2canvas doesn't reliably render object-fit: calculate the actual size.
  const ratio = Math.min(frameWidth / width, frameHeight / height);
  return { width: Math.floor(width * ratio), height: Math.floor(height * ratio) };
}

export async function readQCReportImage(response: Response) {
  if (!response.ok) throw new Error('Görsel indirilemedi.');
  const type = response.headers.get('content-type')?.split(';')[0].trim() || '';
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) throw new Error('Görsel biçimi desteklenmiyor.');
  if (Number(response.headers.get('content-length') || 0) > QC_REPORT_IMAGE_LIMIT) throw new Error('Görsel 10 MB sınırını aşıyor.');
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Görsel içeriği bulunamadı.');
  const chunks: ArrayBuffer[] = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > QC_REPORT_IMAGE_LIMIT) { await reader.cancel(); throw new Error('Görsel 10 MB sınırını aşıyor.'); }
      chunks.push(new Uint8Array(value).buffer);
    }
  } finally { reader.releaseLock(); }
  if (!size) throw new Error('Görsel boş.');
  return new Blob(chunks, { type });
}
