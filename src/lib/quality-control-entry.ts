import { isMasterParameter, parseTolerance, type QCMeasurements, type QCTemplate } from './quality-control';

const toleranceDecimalPlaces = (tolerance: string) => {
  const decimals = [...tolerance.matchAll(/[.,](\d+)/g)].map(match => match[1].length);
  return Math.min(4, Math.max(0, ...decimals));
};

const formatGeneratedValue = (value: number, decimalPlaces: number) => value
  .toFixed(decimalPlaces)
  .replace('.', ',');

// Generates a narrow, tolerance-safe band around the middle of a finite range.
// The 40%-60% interval deliberately stays away from both tolerance limits.
export function automaticMeasurementFromTolerance(tolerance: string) {
  const range = parseTolerance(tolerance);
  if (!range || !Number.isFinite(range.min) || !Number.isFinite(range.max)) return null;

  const width = range.max - range.min;
  if (width < 0) return null;

  const decimalPlaces = toleranceDecimalPlaces(tolerance);
  const minimum = width === 0 ? range.min : range.min + (width * 0.4);
  const maximum = width === 0 ? range.max : range.min + (width * 0.6);

  return {
    min: formatGeneratedValue(minimum, decimalPlaces),
    max: formatGeneratedValue(maximum, decimalPlaces),
  };
}

// This action records the inspector's explicit confirmation of the selected hour.
// Existing measurements and decisions are never replaced; only empty fields are completed.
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
  let generatedMeasurements = 0;
  for (const parameter of template.parameters) {
    const value = entries[parameter.id];
    if (value?.min?.trim() || value?.max?.trim()) continue;

    if (isMasterParameter(parameter)) {
      entries[parameter.id] = { min: 'OK', max: 'OK' };
      confirmedMasters += 1;
      continue;
    }

    const generated = automaticMeasurementFromTolerance(parameter.tolerance);
    if (!generated) continue;
    entries[parameter.id] = generated;
    generatedMeasurements += 1;
  }

  return {
    measurements: { ...measurements, [hour]: entries },
    inspectors: { ...inspectors, [hour]: name },
    confirmedMasters,
    generatedMeasurements,
  };
}
