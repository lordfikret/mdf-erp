import { isMasterParameter, type QCMeasurements, type QCTemplate } from './quality-control';

// This action records the inspector's explicit confirmation of the selected hour.
// Numerical measurements, existing decisions and other hours are never generated or replaced.
export function confirmQCInspection(
  template: QCTemplate,
  measurements: QCMeasurements,
  inspectors: Record<string, string>,
  hour: string,
  inspector: string,
) {
  const name = inspector.trim();
  if (!hour || !name) throw new Error('Kontrol saati ve kullanıcı bilgisi gerekli.');
  if (inspectors[hour]?.trim() && inspectors[hour].trim() !== name) {
    throw new Error('Bu saatin kontrolü başka bir personel adına kayıtlı. Kontrol eden bilgisi değiştirilmedi.');
  }

  const entries = { ...measurements[hour] };
  let confirmedMasters = 0;
  for (const parameter of template.parameters) {
    const value = entries[parameter.id];
    if (!isMasterParameter(parameter) || value?.min?.trim() || value?.max?.trim()) continue;
    entries[parameter.id] = { min: 'OK', max: 'OK' };
    confirmedMasters += 1;
  }

  return {
    measurements: { ...measurements, [hour]: entries },
    inspectors: { ...inspectors, [hour]: name },
    confirmedMasters,
  };
}
