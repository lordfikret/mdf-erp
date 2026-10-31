import { formatQCMeasurementTime } from '@/lib/quality-control-measurement-time';

export function QCMeasurementTime({ recordedAt, visible = false }: { recordedAt?: string; visible?: boolean }) {
  if (!visible) return null;
  const time = formatQCMeasurementTime(recordedAt);
  return time ? <time dateTime={recordedAt} title="Ölçüm giriş saati (KKTC)" className="mt-1 block whitespace-nowrap font-mono text-[9px] font-normal text-slate-500">{time}</time> : null;
}
