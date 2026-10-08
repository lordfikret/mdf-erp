import type { QCMeasurement, QCMeasurements } from '@/lib/quality-control';

export function QCMeasurementInspector({ measurement, fallbackInspector }: { measurement?: QCMeasurement; fallbackInspector?: string }) {
  if (!measurement || !(measurement.min || measurement.max)) return null;
  const name = measurement.inspector?.trim() || (fallbackInspector?.trim() ? `${fallbackInspector.trim()} (saat kaydı)` : '');
  return name ? <div className="mt-1 break-words text-[11px] font-normal text-emerald-700">{name}</div> : null;
}

export function QCPointInspectors({ measurements, hours, parameterId, inspectors }: { measurements: QCMeasurements; hours: string[]; parameterId: string; inspectors?: Record<string, string> }) {
  const names = [...new Set(hours.map(hour => {
    const value = measurements[hour]?.[parameterId];
    return value && (value.min || value.max) ? value.inspector?.trim() || (inspectors?.[hour]?.trim() ? `${inspectors[hour].trim()} (saat kaydı)` : undefined) : undefined;
  }).filter(Boolean))].join(' / ');
  return names ? <div className="mt-1 break-words text-[11px] font-normal text-emerald-700">{names}</div> : null;
}
