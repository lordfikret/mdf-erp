export function newTaskEmailRecipients(before: string[], after: string[], actorId: string) {
  const existing = new Set(before);
  return [...new Set(after)].filter(id => /^[\w-]{1,128}$/.test(id) && id !== actorId && !existing.has(id));
}

export type TaskEmailIssue = { id: string; name: string; email: string; reason: 'invalid_email' | 'no_task_access' | 'missing_account' | 'smtp_rejected' | 'email_changed' };
export function taskEmailWarning(issues: TaskEmailIssue[]) {
  const reasons = { invalid_email: 'e-posta adresi geçersiz', no_task_access: 'görev görüntüleme yetkisi yok', missing_account: 'kullanıcı kaydı bulunamadı', smtp_rejected: 'posta sunucusu adresi reddetti', email_changed: 'e-posta adresi gönderim onayından sonra değişmiş; yeni bir bildirim gerekli' };
  return issues.map(issue => `${issue.name || issue.id} (${issue.email || 'e-posta adresi yok'}): ${reasons[issue.reason] || 'gönderilemedi'}`).join('\n');
}

export function taskMailDate(value: unknown) {
  if (typeof value !== 'string' || !value) return '';
  const date = new Date(value.length === 10 ? value + 'T12:00:00Z' : value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat('tr-TR', { timeZone: 'Asia/Famagusta', day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}
export function taskAssignmentMailText(title: unknown, actor: unknown, due: unknown, url: string, description?: unknown) {
  const line = (value: unknown, max: number) => typeof value === 'string' ? value.replace(/[\r\n\u0000-\u001f]/g, ' ').trim().slice(0, max) : '';
  const task = line(title, 160) || 'Yeni görev';
  const date = taskMailDate(due);
  const details = typeof description === 'string' ? description.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim() : '';
  return {
    subject: `MEDEF ERP · Görev ataması: ${task}`,
    text: ['MEDEF ERP’de size bir görev atandı.', '', `Görev: ${task}`, `Atayan: ${line(actor, 120) || 'ERP kullanıcısı'}`, ...(date ? [`Son tarih: ${date}`] : []), ...(details ? ['', 'Görev açıklaması:', details] : []), '', `Görevi aç: ${url}`].join('\n'),
  };
}

export function taskEmailPublicOrigin(configured?: string) {
  const fallback = 'https://studio--retim-takip.us-central1.hosted.app';
  if (!configured) return fallback;
  const url = new URL(configured);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash || !['medeferp.net', 'www.medeferp.net', 'medeferp.com', 'www.medeferp.com', 'studio--retim-takip.us-central1.hosted.app'].includes(url.hostname)) throw new Error('Görev e-posta adresi yapılandırması geçersiz.');
  return url.origin;
}
