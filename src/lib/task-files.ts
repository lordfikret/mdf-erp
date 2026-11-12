export const TASK_FILE_LIMIT = 20 * 1024 * 1024;
export const TASK_FILE_ACCEPT = '*/*';
export function taskFileType(file: { name: string; type: string; size: number }) {
  if (!file.size || file.size > TASK_FILE_LIMIT) throw new Error('Dosya başına en fazla 20 MB yüklenebilir.');
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (/^image\/(jpeg|jpg|png|webp|gif|bmp|avif|heic|heif|tiff|x-ms-bmp)$/i.test(file.type) || /\.(heic|heif|hif|jpe?g|png|webp|gif|bmp|avif|tiff?)$/i.test(file.name)) return 'image';
  return 'document';
}
export function taskAttachmentIsImage(file: { contentType?: string; name?: string; storagePath?: string }) {
  return /^image\/(?!svg)/i.test(file.contentType || '') || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.storagePath || file.name || '');
}
