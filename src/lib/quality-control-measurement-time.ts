import { QC_TIME_ZONE, type QCMeasurement } from './quality-control';

/** Record the actual edit instant independently for Min and Max; never infer legacy times. */
export function timedQCMeasurement(previous: QCMeasurement | undefined, field: 'min' | 'max', value: string, inspector: string, recordedAt = new Date().toISOString()): QCMeasurement {
  return { min: '', max: '', ...previous, [field]: value, [`${field}RecordedAt`]: value ? recordedAt : '', ...(value ? { inspector } : {}) };
}

export function formatQCMeasurementTime(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat('tr-TR', { timeZone: QC_TIME_ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(date);
}
