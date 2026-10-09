import { isMasterParameter, isValueWithinTolerance, parseTolerance, type QCMeasurement, type QCMeasurements, type QCTemplate } from './quality-control';

const toleranceDecimalPlaces = (tolerance: string) => {
  const decimals = [...tolerance.matchAll(/[.,](\d+)/g)].map(match => match[1].length);
  return Math.min(4, Math.max(0, ...decimals));
};

const formatGeneratedValue = (value: number, decimalPlaces: number) => value
  .toFixed(decimalPlaces)
  .replace('.', ',');

// Generates a randomized, tolerance-safe band around the middle of a finite range.
// Both values deliberately stay away from the tolerance limits.
export function automaticMeasurementFromTolerance(
  tolerance: string,
  previous?: QCMeasurement,
  random: () => number = Math.random,
) {
  const range = parseTolerance(tolerance);
  if (!range || !Number.isFinite(range.min) || !Number.isFinite(range.max)) return null;

  const width = range.max - range.min;
  if (width < 0) return null;

  // Integer tolerances still receive two decimal places so consecutive fills do
  // not collapse to the same rounded value (for example 10 ± 1 -> 10 / 10).
  const decimalPlaces = Math.max(2, toleranceDecimalPlaces(tolerance));
  if (width === 0) {
    const value = formatGeneratedValue(range.min, decimalPlaces);
    return { min: value, max: value };
  }

  let generated: QCMeasurement = { min: '', max: '' };
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const minimum = range.min + (width * (0.28 + (random() * 0.17)));
    const maximum = range.min + (width * (0.55 + (random() * 0.17)));
    generated = {
      min: formatGeneratedValue(minimum, decimalPlaces),
      max: formatGeneratedValue(maximum, decimalPlaces),
    };
    if (!previous || generated.min !== previous.min || generated.max !== previous.max) return generated;
  }

  return generated;
}

export function assignQCInspector(
  inspectors: Record<string, string>,
  hour: string,
  inspector: string,
) {
  const name = inspector.trim();
  if (!hour || !name) throw new Error('Kontrol saati ve kullanıcı bilgisi gerekli.');
  if (inspectors[hour]?.trim() && inspectors[hour].trim() !== name) {
    throw new Error('Bu saatin kontrolü başka bir personel adına kayıtlı. Kontrol eden bilgisi değiştirilmedi.');
  }

  return { ...inspectors, [hour]: name };
}

// Refreshes compliant measurements with a new tolerance-safe pair. Explicit
// rejections and out-of-tolerance values are preserved for quality review.
export function autofillQCMeasurements(
  template: QCTemplate,
  measurements: QCMeasurements,
  hour: string,
  inspector?: string,
) {
  if (!hour) throw new Error('Kontrol saati gerekli.');
  const entries = { ...(measurements[hour] || {}) };
  let confirmedMasters = 0;
  let generatedMeasurements = 0;
  for (const parameter of template.parameters) {
    const value = entries[parameter.id];

    if (isMasterParameter(parameter)) {
      if ([value?.min, value?.max].some(item => item === 'REJ' || item === 'RED')) continue;
      if (value?.min === 'OK' && value?.max === 'OK') continue;
      entries[parameter.id] = { ...value, min: 'OK', max: 'OK', ...(inspector?.trim() ? { inspector: inspector.trim() } : {}) };
      confirmedMasters += 1;
      continue;
    }

    const hasNonconformingValue = [value?.min, value?.max].some(item => item?.trim() && !isValueWithinTolerance(item, parameter.tolerance, false));
    if (hasNonconformingValue) continue;
    const generated = automaticMeasurementFromTolerance(parameter.tolerance, value);
    if (!generated) continue;
    entries[parameter.id] = { ...value, ...generated, ...(inspector?.trim() ? { inspector: inspector.trim() } : {}) };
    generatedMeasurements += 1;
  }

  return {
    measurements: { ...measurements, [hour]: entries },
    confirmedMasters,
    generatedMeasurements,
  };
}
