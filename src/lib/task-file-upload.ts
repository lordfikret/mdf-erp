import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from './firebase/config';
import type { Task } from './data';
import { compressQCUploadImage } from './quality-control-image-upload';
import { taskFileType } from './task-files';
import { normalizeTaskAttachmentDescription } from './task-attachment-description';
type Attachment = NonNullable<Task['attachments']>[number];

async function taskImage(file: File): Promise<Blob> {
  if (/heic|heif/i.test(file.type) || /\.(heic|heif|hif)$/i.test(file.name)) {
    const { heicTo } = await import('heic-to/csp');
    const converted = await heicTo({ blob: file, type: 'image/jpeg', quality: 0.85 });
    file = new File([converted], 'converted.jpg', { type: 'image/jpeg' });
  }
  if (/tiff/i.test(file.type) || /\.tiff?$/i.test(file.name)) {
    const UTIF = await import('utif');
    const buffer = await file.arrayBuffer();
    const page = UTIF.decode(buffer)[0];
    if (!page) throw new Error('TIFF okunamadı.');
    const tag = (value: unknown) => Number(Array.isArray(value) || value instanceof Uint8Array ? value[0] : value);
    const width = tag(page.t256), height = tag(page.t257);
    if (!width || !height || width * height > 40000000) throw new Error('Görsel en fazla 40 megapiksel olabilir.');
    UTIF.decodeImage(buffer, page);
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d'); if (!context) throw new Error('Görsel okunamadı.');
    context.putImageData(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(page)), width, height), 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(Error('TIFF dönüştürülemedi.')), 'image/jpeg', 0.85));
    canvas.width = 0; canvas.height = 0;
    file = new File([blob], 'converted.jpg', { type: 'image/jpeg' });
  }
  // Normalize formats and >10 MB originals using the browser decoder, then
  // reuse the same size/quality policy as other ERP photo uploads.
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    const bitmap = await createImageBitmap(file);
    try {
      if (bitmap.width * bitmap.height > 40000000) throw new Error('Görsel en fazla 40 megapiksel olabilir.');
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas'); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext('2d'); if (!context) throw new Error('Görsel okunamadı.');
      context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(Error('Görsel dönüştürülemedi.')), 'image/jpeg', 0.82));
      canvas.width = 0; canvas.height = 0;
      file = new File([blob], 'converted.jpg', { type: 'image/jpeg' });
    } finally { bitmap.close(); }
  }
  return compressQCUploadImage(file);
}

export async function uploadTaskFile(file: File, folder: string, uploadedBy: string, description = ''): Promise<Attachment> {
  const caption = normalizeTaskAttachmentDescription(description);
  const kind = taskFileType(file);
  if (kind === 'pdf' && !(await file.slice(0, 1024).text()).includes('%PDF-')) throw new Error('PDF dosyası geçersiz.');
  const blob = kind === 'image' ? await taskImage(file) : file;
  if (kind === 'image' && blob.size > 900 * 1024) throw new Error('Görsel yeterince küçültülemedi; daha küçük bir görsel seçin.');
  const id = crypto.randomUUID();
  const extension = kind === 'image' ? blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg' : kind === 'pdf' ? 'pdf' : file.name.match(/\.([a-z0-9]{1,12})$/i)?.[1].toLowerCase() || 'bin';
  const storagePath = `task-images/${folder}/${id}.${extension}`;
  const target = ref(storage, storagePath);
  try {
    const contentType = kind === 'pdf' ? 'application/pdf' : kind === 'image' ? blob.type : 'application/octet-stream';
    await uploadBytes(target, blob, { contentType, ...(kind !== 'image' ? { contentDisposition: 'attachment' } : {}), cacheControl: 'private,max-age=86400' });
    const url = await getDownloadURL(target);
    return { id, name: file.name, url, storagePath, size: blob.size, contentType, uploadedAt: new Date().toISOString(), uploadedBy, ...(caption ? { description: caption } : {}) };
  } catch (error) { await deleteObject(target).catch(() => {}); throw error; }
}

export async function discardTaskFiles(files: Attachment[]) {
  await Promise.all(files.map(file => deleteObject(ref(storage, file.storagePath)).catch(() => {})));
}
