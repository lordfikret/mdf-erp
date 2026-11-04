import { mergeMeasurements, recordStats, type QCMeasurements, type QCRecord, type QCTemplate } from './quality-control';

/** Match set(..., { merge: true }) for the template snapshot in a single update. */
export function mergeQCTemplateSnapshot(saved: unknown, next: unknown): unknown {
  const isMap = (value: unknown): value is Record<string, unknown> => !!value && Object.getPrototypeOf(value) === Object.prototype;
  if (!isMap(next) || !Object.keys(next).length || !isMap(saved)) return next;
  return { ...saved, ...Object.fromEntries(Object.entries(next).map(([key, value]) => [key, mergeQCTemplateSnapshot(saved[key], value)])) };
}

/** Expand queued leaf fields for the first set; update() cannot target a missing document. */
export function expandQCChanges(changes: Record<string, unknown>) {
  const result: Record<string, any> = {};
  for (const [path, value] of Object.entries(changes)) {
    const parts = path.split('.');
    let cursor = result;
    parts.slice(0, -1).forEach(part => { cursor = cursor[part] ??= {}; });
    cursor[parts[parts.length - 1]] = value;
  }
  return result;
}

/** Recalculate from the server document plus this batch, not a stale local copy. */
export function qcStateAfterChanges(template: QCTemplate, hours: string[], saved: QCMeasurements | undefined, changes: Record<string, unknown>) {
  const measurements = mergeMeasurements(template, hours, saved);
  Object.entries(changes).forEach(([path, value]) => {
    const [root, hour, id, field] = path.split('.');
    if (root === 'measurements' && (field === 'min' || field === 'max') && measurements[hour]?.[id]) measurements[hour][id][field] = String(value);
  });
  const stats = recordStats(template, hours, measurements);
  const complete = stats.expected > 0 && stats.missing === 0;
  return { status: complete ? 'Tamamlandı' : 'Taslak', result: stats.nonconforming ? 'Uygunsuzluk Var' : complete ? 'Uygun' : 'Eksik' };
}

export function undoQCAutofill(measurements: QCMeasurements, hour: string, tracked: NonNullable<QCRecord['autoFilled']>[string]) {
  const values = { ...measurements[hour] };
  const changes: Record<string, unknown> = {};
  Object.entries(tracked).forEach(([id, item]) => {
    const restoreInspector = values[id]?.min === item.generated.min && values[id]?.max === item.generated.max && values[id]?.minRecordedAt === item.generated.minRecordedAt && values[id]?.maxRecordedAt === item.generated.maxRecordedAt && values[id]?.inspector === item.generated.inspector;
    for (const field of ['min', 'max'] as const) if (values[id]?.[field] === item.generated[field] && values[id]?.[`${field}RecordedAt`] === item.generated[`${field}RecordedAt`]) {
      const recordedAt = item.previous[`${field}RecordedAt`] || '';
      const hasRecordedAt = item.previous[`${field}RecordedAt`] !== undefined || item.generated[`${field}RecordedAt`] !== undefined;
      values[id] = { ...values[id], [field]: item.previous[field], ...(hasRecordedAt ? { [`${field}RecordedAt`]: recordedAt } : {}) };
      changes[`measurements.${hour}.${id}.${field}`] = item.previous[field];
      if (hasRecordedAt) changes[`measurements.${hour}.${id}.${field}RecordedAt`] = recordedAt;
    }
    if (restoreInspector) {
      values[id] = { ...values[id], inspector: item.previous.inspector || '' };
      changes[`measurements.${hour}.${id}.inspector`] = item.previous.inspector || '';
    }
  });
  return { measurements: { ...measurements, [hour]: values }, changes };
}
