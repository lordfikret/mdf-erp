import type { TaskComment, TaskAttachment } from './data';

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
function timestamp(value: unknown) {
  if (typeof value === 'string') return Number.isFinite(Date.parse(value)) ? value : '';
  try {
    const date = value instanceof Date ? value : object(value) && typeof value.toDate === 'function' ? value.toDate() : null;
    return date instanceof Date && Number.isFinite(date.getTime()) ? date.toISOString() : '';
  } catch { return ''; }
}
function entries(value: unknown): [string, unknown][] {
  if (Array.isArray(value)) return value.map((item, index) => [`legacy-${index}`, item]);
  if (!object(value)) return [];
  // Bazı eski kayıtlar tek nesne veya yorum kimliğiyle anahtarlanmış map olabilir.
  if ('text' in value || 'authorId' in value || 'authorName' in value || 'url' in value) return [['legacy-single', value]];
  return Object.entries(value);
}
export function readTaskCommentAttachments(value: unknown): TaskAttachment[] {
  return entries(value).filter(([, item]) => object(item)).map(([key, item]) => {
    const file = item as Record<string, unknown>;
    return { ...file, id: typeof file.id === 'string' ? file.id : key, name: typeof file.name === 'string' ? file.name : 'Dosya', description: typeof file.description === 'string' ? file.description : '', url: typeof file.url === 'string' ? file.url : '', storagePath: typeof file.storagePath === 'string' ? file.storagePath : '', size: Number.isFinite(Number(file.size)) ? Number(file.size) : 0 } as TaskAttachment;
  });
}
/** Yalnız okuma dönüşümü; ham Firestore verisini değiştirmez veya geri yazmaz. */
export function readTaskComments(value: unknown): TaskComment[] {
  return entries(value).filter(([, item]) => object(item)).map(([key, item]) => {
    const comment = item as Record<string, unknown>;
    return { ...comment, id: typeof comment.id === 'string' && comment.id ? comment.id : key, text: typeof comment.text === 'string' ? comment.text : '', authorId: typeof comment.authorId === 'string' ? comment.authorId : '', authorName: typeof comment.authorName === 'string' ? comment.authorName : '', authorAvatar: typeof comment.authorAvatar === 'string' ? comment.authorAvatar : undefined, timestamp: timestamp(comment.timestamp), attachments: readTaskCommentAttachments(comment.attachments) } as TaskComment;
  });
}
