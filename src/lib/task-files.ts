export const TASK_FILE_LIMIT = 20 * 1024 * 1024;
export const TASK_FILE_ACCEPT = 'application/pdf,image/*,.heic,.heif,.hif,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.tif,.tiff';
export function taskFileType(file: { name: string; type: string; size: number }) {
  if (!file.size || file.size > TASK_FILE_LIMIT) throw new Error('Dosya başına en fazla 20 MB yüklenebilir.');
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (/^image\/(?!svg)/i.test(file.type) || /\.(heic|heif|hif|jpe?g|png|webp|gif|bmp|avif|tiff?)$/i.test(file.name)) return 'image';
  throw new Error('PDF veya görsel dosyası seçin.');
}
