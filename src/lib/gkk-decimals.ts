import { normalizeQCDecimalText } from './quality-control';

type GkkCriterion = { name: string; type?: string; min?: string | number; max?: string | number };

export function normalizeGkkCriteria<T extends GkkCriterion>(criteria: T[]): T[] {
  return criteria.map(criterion => criterion.type === 'boolean' ? { ...criterion } : {
    ...criterion, min: normalizeQCDecimalText(criterion.min), max: normalizeQCDecimalText(criterion.max),
  });
}

/** Normalize measurement cells only; sample numbers, IDs and notes are untouched. */
export function normalizeGkkMeasurements<T extends Record<string, any>>(rows: T[], criteria: GkkCriterion[]): T[] {
  return rows.map(row => {
    const result: Record<string, any> = { ...row };
    criteria.filter(criterion => criterion.type !== 'boolean').forEach(criterion => {
      if (Object.prototype.hasOwnProperty.call(row, criterion.name)) {
        result[criterion.name] = normalizeQCDecimalText(row[criterion.name]);
      }
    });
    return result as T;
  });
}
