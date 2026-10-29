import type { QuarantineAttachment, QuarantineItem } from './data';

export const QUARANTINE_FILE_LIMIT = 10 * 1024 * 1024;
export const QUARANTINE_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;

export async function validateQuarantineFile(file: Pick<File, 'name' | 'type' | 'size' | 'slice'>) {
  if (!(QUARANTINE_FILE_TYPES as readonly string[]).includes(file.type) || file.size <= 0 || file.size > QUARANTINE_FILE_LIMIT) throw new Error('PDF, JPG, PNG veya WEBP seçin. Dosya başına sınır 10 MB.');
  if (file.type === 'application/pdf') {
    const signature = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
    if (signature !== '%PDF-') throw new Error(`${file.name}: Geçerli bir PDF dosyası değil.`);
  }
}

export function quarantineAttachmentsEditable(item: QuarantineItem) {
  return item.status === 'active' && !item.deletedAt && item.releaseRequest?.status !== 'pending' && item.releaseRequest?.status !== 'approved';
}

export function validateQuarantineAttachment(itemId: string, attachment: QuarantineAttachment, bucket: string) {
  if (!attachment.id || attachment.id.includes('/') || attachment.storagePath !== `quarantine/${itemId}/${attachment.id}`) throw new Error('Dosya bu karantina kaydına ait değil.');
  if (!(QUARANTINE_FILE_TYPES as readonly string[]).includes(attachment.contentType) || !Number.isFinite(attachment.size) || attachment.size <= 0 || attachment.size > QUARANTINE_FILE_LIMIT) throw new Error('Dosya türü veya boyutu geçersiz.');
  const url = new URL(attachment.url);
  if (url.protocol !== 'https:' || url.hostname !== 'firebasestorage.googleapis.com' || url.pathname !== `/v0/b/${bucket}/o/${encodeURIComponent(attachment.storagePath)}`) throw new Error('Dosya bağlantısı geçersiz.');
}
