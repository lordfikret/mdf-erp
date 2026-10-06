export const QC_UPLOAD_IMAGE_EDGE = 1600;
export const QC_UPLOAD_IMAGE_TARGET = 900 * 1024;

export function qcUploadImageSize(width: number, height: number, edge = QC_UPLOAD_IMAGE_EDGE) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || width * height > 40000000) throw new Error('Görsel ölçüsü desteklenmiyor.');
  const ratio = Math.min(1, edge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}

/** Only the upload copy is compressed. The user's original local photo is untouched. */
export async function compressQCUploadImage(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error('JPG, PNG veya WEBP görsel seçin; dosya başına en fazla 10 MB.');
  const source = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Görsel okunamadı.')), 20000);
      image.onload = () => { clearTimeout(timeout); resolve(); };
      image.onerror = () => { clearTimeout(timeout); reject(new Error('Görsel okunamadı.')); };
      image.src = source;
    });
    let size = qcUploadImageSize(image.naturalWidth, image.naturalHeight);
    if (size.width === image.naturalWidth && size.height === image.naturalHeight && file.size <= 250 * 1024) return file;
    const encode = (width: number, height: number, quality: number) => new Promise<Blob>((resolve, reject) => {
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) { reject(new Error('Görsel sıkıştırılamadı.')); return; }
      context.fillStyle = '#ffffff'; context.fillRect(0, 0, width, height); context.drawImage(image, 0, 0, width, height);
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Görsel sıkıştırılamadı.')), 'image/jpeg', quality);
    });
    let result = await encode(size.width, size.height, 0.82);
    for (const quality of [0.72, 0.62]) {
      if (result.size <= QC_UPLOAD_IMAGE_TARGET) break;
      result = await encode(size.width, size.height, quality);
    }
    if (result.size > QC_UPLOAD_IMAGE_TARGET) {
      size = qcUploadImageSize(image.naturalWidth, image.naturalHeight, 1280);
      result = await encode(size.width, size.height, 0.72);
    }
    return result;
  } finally { URL.revokeObjectURL(source); canvas.width = 0; canvas.height = 0; }
}
