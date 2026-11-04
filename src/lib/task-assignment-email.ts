export function newTaskEmailRecipients(before: string[], after: string[], actorId: string) {
  const existing = new Set(before);
  return [...new Set(after)].filter(id => /^[\w-]{1,128}$/.test(id) && id !== actorId && !existing.has(id));
}

export function taskAssignmentMailText(title: unknown, actor: unknown, due: unknown, url: string) {
  const line = (value: unknown, max: number) => typeof value === 'string' ? value.replace(/[\r\n\u0000-\u001f]/g, ' ').trim().slice(0, max) : '';
  const task = line(title, 160) || 'Yeni görev';
  const date = line(due, 40);
  return {
    subject: `MEDEF ERP · Görev ataması: ${task}`,
    text: ['MEDEF ERP’de size bir görev atandı.', '', `Görev: ${task}`, `Atayan: ${line(actor, 120) || 'ERP kullanıcısı'}`, ...(date ? [`Son tarih: ${date}`] : []), '', `Görevi aç: ${url}`].join('\n'),
  };
}
