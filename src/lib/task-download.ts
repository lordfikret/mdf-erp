import { TASK_FILE_LIMIT } from './task-files';

/** A download token is already a bearer capability. Never proxy an unsigned/private URL. */
export function taskDownloadUrl(value: unknown, bucket: string): string | null {
  if (typeof value !== 'string' || value.length > 8192) return null;
  try {
    const url = new URL(value), match = url.pathname.match(/^\/v0\/b\/([^/]+)\/o\/([^/]+)$/);
    if (url.protocol !== 'https:' || url.hostname !== 'firebasestorage.googleapis.com' || url.port || url.username || url.password || url.hash || !match || decodeURIComponent(match[1]) !== bucket) return null;
    const object = decodeURIComponent(match[2]);
    if (!object.startsWith('task-images/') || object.split('/').some(part => part === '..' || part === '.' || !part) || /[\u0000-\u001f\\]/.test(object)) return null;
    if (url.searchParams.get('alt') !== 'media' || !/^[A-Za-z0-9_,.-]{16,2000}$/.test(url.searchParams.get('token') || '') || [...url.searchParams.keys()].some(key => !['alt', 'token'].includes(key))) return null;
    return url.href;
  } catch { return null; }
}
export async function readTaskDownload(response: Response) {
  if (!response.ok || Number(response.headers.get('content-length')) > TASK_FILE_LIMIT || !response.body) throw new Error('DOWNLOAD');
  const reader = response.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const part = await reader.read(); if (part.done) break;
      size += part.value.length;
      if (size > TASK_FILE_LIMIT) { await reader.cancel(); throw new Error('LIMIT'); }
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}
