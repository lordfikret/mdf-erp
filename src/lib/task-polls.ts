export type TaskPoll = { id: string; question: string; options: { id: string; text: string; count: number }[]; closed: boolean; revision: number; createdBy: string; createdAt: string };
export function pollInput(question: unknown, options: unknown) {
  if (typeof question !== 'string' || !question.trim() || question.trim().length > 300 || !Array.isArray(options) || options.length < 2 || options.length > 10) throw new Error('Anket için bir soru ve 2–10 seçenek girin.');
  const labels = options.map(value => { if (typeof value !== 'string' || !value.trim() || value.trim().length > 150) throw new Error('Seçenekler 1–150 karakter olmalı.'); return value.trim(); });
  if (new Set(labels.map(value => value.toLocaleLowerCase('tr-TR'))).size !== labels.length) throw new Error('Aynı seçenek iki kez eklenemez.');
  return { question: question.trim(), options: labels.map((text, index) => ({ id: `option-${index + 1}`, text, count: 0 })) };
}
export function pollVote(poll: TaskPoll, previous: string | null, selected: string) {
  if (poll.closed) throw new Error('Bu anket oylamaya kapalı.');
  if (!poll.options.some(option => option.id === selected)) throw new Error('Anket seçeneği bulunamadı.');
  if (previous && !poll.options.some(option => option.id === previous)) throw new Error('Önceki oy doğrulanamadı.');
  return poll.options.map(option => {
    if (!Number.isSafeInteger(option.count) || option.count < 0) throw new Error('Anket oyları doğrulanamadı.');
    const count = option.count + Number(option.id === selected) - Number(option.id === previous);
    if (count < 0) throw new Error('Anket oyları doğrulanamadı.');
    return { ...option, count };
  });
}
