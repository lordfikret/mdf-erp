export const QC_SCHEDULE_URL = 'https://studio--retim-takip.us-central1.hosted.app/api/quality-control/scheduled-backup';
export const QC_SCHEDULE_ACCOUNT = 'medef-drive@retim-takip.iam.gserviceaccount.com';
export const QC_SCHEDULE_NAME = 'projects/retim-takip/locations/us-central1/jobs/quality-control-daily-backup';

export function qcScheduledDate(scheduleTime: string) {
  const time = new Date(scheduleTime);
  if (Number.isNaN(time.getTime())) throw new Error('Geçersiz zamanlayıcı tarihi.');
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(time);
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-');
}

export function qcScheduledDates(scheduleTime: string) {
  const today = qcScheduledDate(scheduleTime);
  const previous = new Date(`${today}T12:00:00Z`); previous.setUTCDate(previous.getUTCDate() - 1);
  // Revisit yesterday so entries after 23:55 are not permanently omitted.
  return [previous.toISOString().slice(0, 10), today];
}

export function firestoreBackupValue(value: any): any {
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(firestoreBackupValue);
  if ('mapValue' in value) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([key, child]) => [key, firestoreBackupValue(child)]));
  return null;
}
