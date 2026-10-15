import type { QCAttachment } from './quality-control';

export type QCImageShareContext = {
  recordId: string; templateName: string; date: string; shift: string; machines: string[];
};

export function qcImageShareText(context: QCImageShareContext, attachment: QCAttachment, note: string, machine = '') {
  const uploaded = attachment.uploadedAt ? new Date(attachment.uploadedAt) : null;
  const timestamp = uploaded && Number.isFinite(uploaded.getTime())
    ? new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' }).format(uploaded)
    : 'Belirtilmemiş';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(context.date) ? context.date.split('-').reverse().join('.') : context.date;
  return [
    '*Kalite Kontrol Bildirimi*',
    'Form: ' + context.templateName,
    'Makine / Hat: ' + (machine.trim() || 'Belirtilmemiş'),
    'Üretim tarihi: ' + (date || 'Belirtilmemiş'),
    'Vardiya: ' + (context.shift || 'Belirtilmemiş'),
    'Görsel kayıt tarihi / saati: ' + timestamp,
    'Ekleyen: ' + (attachment.uploadedBy || 'Belirtilmemiş'),
    'Açıklama: ' + (note.trim() || 'Belirtilmemiş'),
  ].join('\n');
}

export function qcSharePayload(file: File): ShareData {
  // No signed storage URLs, credentials or record links leave the ERP.
  return { files: [file] };
}

export function canShareQCImage(navigator: Pick<Navigator, 'share' | 'canShare'>, file: File) {
  try { return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare(qcSharePayload(file)); }
  catch { return false; }
}
