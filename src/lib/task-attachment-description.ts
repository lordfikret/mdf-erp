import type { Task } from './data';
export const TASK_ATTACHMENT_DESCRIPTION_LIMIT = 2000;
export function normalizeTaskAttachmentDescription(value: unknown) {
  if (typeof value !== 'string') throw new Error('Dosya açıklaması geçersiz.');
  const text = value.replace(/\r\n?/g, '\n').trim();
  if (text.length > TASK_ATTACHMENT_DESCRIPTION_LIMIT) throw new Error(`Açıklama en fazla ${TASK_ATTACHMENT_DESCRIPTION_LIMIT} karakter olabilir.`);
  return text;
}
export function changeTaskAttachmentDescription(attachments: NonNullable<Task['attachments']>, id: string, description: string, expected: string) {
  const item = attachments.find(file => file.id === id);
  if (!item) throw new Error('Dosya görevden kaldırılmış. Görevi yeniden açın.');
  const text = normalizeTaskAttachmentDescription(description);
  const current = normalizeTaskAttachmentDescription(item.description || '');
  if (current === text) return attachments;
  if (current !== normalizeTaskAttachmentDescription(expected)) throw new Error('Dosya açıklaması başka bir işlemde değişmiş. Güncel açıklamayı kontrol edin.');
  return attachments.map(file => file.id === id ? { ...file, description: text } : file);
}
