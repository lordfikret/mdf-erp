import type { QCMeasurement, QCMeasurements } from '@/lib/quality-control';

export function QCMeasurementInspector({ measurement }: { measurement?: QCMeasurement }) {
  if (!measurement || !(measurement.min || measurement.max) || !measurement.inspector?.trim()) return null;
  return <div className="mt-1 break-words text-[11px] font-normal text-emerald-700">{measurement.inspector}</div>;
}

export function QCPointInspectors({ measurements, hours, parameterId }: { measurements: QCMeasurements; hours: string[]; parameterId: string }) {
  const names = [...new Set(hours.map(hour => {
    const value = measurements[hour]?.[parameterId];
    return value && (value.min || value.max) ? value.inspector?.trim() : undefined;
  }).filter(Boolean))].join(' / ');
  return names ? <div className="mt-1 break-words text-[11px] font-normal text-emerald-700">{names}</div> : null;
}
