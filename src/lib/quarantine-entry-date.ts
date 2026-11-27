const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Famagusta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
function wall(value: string | number) {
  const parts = formatter.formatToParts(new Date(value));
  const part = (key: string) => parts.find(item => item.type === key)!.value;
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}:${part('second')}`;
}
export function quarantineEntryDay(value: string) {
  return Number.isFinite(Date.parse(value)) ? wall(value).slice(0, 10) : '';
}

export function quarantineElapsedDays(entryDate: string, now: Date) {
  const entry = quarantineEntryDay(entryDate);
  if (!entry) return null;
  return Math.max(0, (Date.parse(quarantineEntryDay(now.toISOString())) - Date.parse(entry)) / 86_400_000);
}
/** Change only the Cyprus calendar date; retain original clock time and milliseconds. */
export function changeQuarantineEntryDay(day: string, original: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day || !Number.isFinite(Date.parse(original))) throw new Error('Geçerli bir kayıt tarihi seçin.');
  if (day === quarantineEntryDay(original)) return original;
  const desired = `${day}${wall(original).slice(10)}`;
  const target = Date.parse(desired + 'Z');
  let instant = target;
  for (let i = 0; i < 4; i++) instant += target - Date.parse(wall(instant) + 'Z');
  if (wall(instant) !== desired) throw new Error('Seçilen tarihte bu saat bulunmuyor (yaz/kış saati geçişi).');
  return new Date(instant + new Date(original).getUTCMilliseconds()).toISOString();
}
