import type { TaskAttachment } from './data';
import { normalizeTaskAttachmentDescription } from './task-attachment-description';
import { TASK_FILE_LIMIT } from './task-files';

export type TaskCommentSubmission = { id: string; attachments?: TaskAttachment[] };
export function validateTaskCommentFiles(files: TaskAttachment[], taskId: string, commentId: string): TaskAttachment[] {
  if (!Array.isArray(files) || files.length > 10) throw new Error('Bir yoruma en fazla 10 dosya eklenebilir.');
  const ids = new Set<string>();
  return files.map(file => {
    if (!file || typeof file.id !== 'string' || !/^[\w-]{1,128}$/.test(file.id) || ids.has(file.id)) throw new Error('Dosya kimliği geçersiz.');
    ids.add(file.id);
    const image = ['image/jpeg', 'image/png', 'image/webp'].includes(file.contentType || '');
    if (!image && !['application/pdf', 'application/octet-stream'].includes(file.contentType || '')) throw new Error('Dosya türü desteklenmiyor.');
    if (!Number.isFinite(file.size) || file.size <= 0 || file.size > (image ? 900 * 1024 : TASK_FILE_LIMIT)) throw new Error('Dosya boyutu sınırı aşıldı.');
    const prefix = `task-images/${taskId}/comments/${commentId}/${file.id}.`;
    if (typeof file.storagePath !== 'string' || !file.storagePath.startsWith(prefix) || !/^[a-z0-9]{1,12}$/.test(file.storagePath.slice(prefix.length))) throw new Error('Dosya bu yoruma ait değil.');
    if (typeof file.name !== 'string' || !file.name.trim() || file.name.length > 500 || typeof file.url !== 'string' || file.url.length > 8192) throw new Error('Dosya bilgisi geçersiz.');
    const url = new URL(file.url);
    if (url.protocol !== 'https:' || !['firebasestorage.googleapis.com', 'storage.googleapis.com'].includes(url.hostname) || url.username || url.password) throw new Error('Dosya bağlantısı geçersiz.');
    if (!Number.isFinite(Date.parse(file.uploadedAt)) || typeof file.uploadedBy !== 'string') throw new Error('Dosya kayıt bilgisi geçersiz.');
    return { id: file.id, name: file.name, url: file.url, storagePath: file.storagePath, size: file.size, contentType: file.contentType, uploadedAt: file.uploadedAt, uploadedBy: file.uploadedBy, description: normalizeTaskAttachmentDescription(file.description || '') };
  });
}
