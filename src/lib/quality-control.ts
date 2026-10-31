export type QCParameter = {
  id: string;
  name: string;
  machineNo: string;
  hatNo?: string;
  tolerance: string;
  equipment: string;
  isMaster?: boolean;
};

export type QCTemplate = {
  id: string;
  name: string;
  process: string;
  productGroup?: string;
  groupOrder?: number;
  controlHoursMode?: 'explicit';
  controlHours: string[];
  parameters: QCParameter[];
  sortOrder?: number;
  isActive?: boolean;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
};

export type QCMeasurement = { min: string; max: string; inspector?: string; minRecordedAt?: string; maxRecordedAt?: string };
export type QCMeasurements = Record<string, Record<string, QCMeasurement>>;

export type QCRecord = {
  id: string;
  templateId: string;
  templateName: string;
  sheetName?: string;
  templateSnapshot?: Omit<QCTemplate, 'id'>;
  date: string;
  dateBasis?: 'production-day';
  shift: string;
  measurements: QCMeasurements;
  inspectors: Record<string, string>;
  paramNotes: Record<string, string>;
  attachments?: QCAttachment[];
  attachmentNotes?: Record<string, string>;
  autoFilled?: Record<string, Record<string, { previous: QCMeasurement; generated: QCMeasurement }>>;
  status?: 'Taslak' | 'Tamamlandı';
  result?: 'Uygun' | 'Uygunsuzluk Var' | 'Eksik';
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
  updatedByName?: string;
  completedAt?: string | null;
  completedBy?: string | null;
};

export type QCAttachment = { id: string; name: string; url: string; storagePath: string; uploadedAt: string; uploadedBy: string };

export const qcProductGroup = (template: QCTemplate) => {
  if (template.productGroup?.trim()) return template.productGroup.trim();
  const name = `${template.name} ${template.process}`;
  if (/5[.,]56/i.test(name)) return '5.56 mm';
  if (/9\s*mm/i.test(name)) return '9 mm';
  return template.process?.trim() || 'Diğer Ürünler';
};

export const groupQCTemplates = (templates: QCTemplate[]) => {
  const groups = new Map<string, QCTemplate[]>();
  [...templates].sort(compareQCTemplates).forEach(template => {
    const name = qcProductGroup(template);
    groups.set(name, [...(groups.get(name) || []), template]);
  });
  return [...groups].map(([name, items]) => ({ name, templates: items }));
};

export const QC_SHIFTS = [
  { value: 'Vardiya 1', label: 'Vardiya 1', range: '08:00–16:00', offset: 0 },
  { value: 'Vardiya 2', label: 'Vardiya 2', range: '16:00–00:00', offset: 8 },
  { value: 'Vardiya 3', label: 'Vardiya 3', range: '00:00–08:00', offset: 16 },
] as const;

export const QC_TIME_ZONE = 'Asia/Famagusta';

/** Production day runs from 08:00 to the next morning at 08:00 in KKTC factory time. */
export function qcProductionContext(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: QC_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: string) => parts.find(item => item.type === type)!.value;
  const hour = Number(part('hour'));
  const day = new Date(`${part('year')}-${part('month')}-${part('day')}T00:00:00Z`);
  if (hour < 8) day.setUTCDate(day.getUTCDate() - 1);
  return { date: day.toISOString().slice(0, 10), shift: hour < 8 ? 'Vardiya 3' : hour < 16 ? 'Vardiya 1' : 'Vardiya 2' };
}

export const localDateValue = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const isMasterParameter = (parameter: Pick<QCParameter, 'isMaster' | 'equipment' | 'tolerance'>) => parameter.isMaster === true
  || /mastar/i.test(`${parameter.equipment || ''} ${parameter.tolerance || ''}`);

/** Decimal separator only; descriptions, names and other free text stay unchanged. */
export const normalizeQCDecimalText = (value: string | number | null | undefined) =>
  String(value ?? '').replace(/(\d),(?=\d|$)/g, '$1.');

export const normalizeTemplate = <T extends QCTemplate>(template: T): T => ({
  ...template,
  parameters: (template.parameters || []).map(parameter => ({ ...parameter, tolerance: normalizeQCDecimalText(parameter.tolerance), isMaster: isMasterParameter(parameter) })),
});

export const compareQCTemplates = (first: QCTemplate, second: QCTemplate) => (first.groupOrder ?? 9999) - (second.groupOrder ?? 9999) || (first.sortOrder ?? 9999) - (second.sortOrder ?? 9999)
  || first.name.localeCompare(second.name, 'tr');

export const baseControlHours = (template: Pick<QCTemplate, 'controlHours' | 'controlHoursMode'> | null) => {
  const configured = template?.controlHours?.length ? template.controlHours : ['09:30', '11:30', '14:00', '15:30'];
  const valid = [...new Set(configured.filter(value => /^\d{1,2}:\d{2}$/.test(value)))];
  if (template?.controlHoursMode === 'explicit') return valid;
  const firstShift = valid.filter(value => {
    const hour = Number(value.split(':')[0]);
    return hour >= 8 && hour < 16;
  });

  // Eski Excel şablonlarının bazılarında birden fazla vardiyanın saatleri aynı
  // listede tutuluyordu. İlk vardiya saatleri mevcutsa onları temel kabul ederiz.
  return firstShift.length ? firstShift : valid;
};

export const shiftHours = (template: Pick<QCTemplate, 'controlHours' | 'controlHoursMode'> | null, shift: string) => {
  const baseHours = baseControlHours(template);
  const offset = QC_SHIFTS.find(item => item.value === shift)?.offset || 0;
  return baseHours.map(value => {
    const match = value.match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return value;
    const hour = (Number(match[1]) + offset) % 24;
    return `${String(hour).padStart(2, '0')}:${match[2]}`;
  });
};

export const normalizeMeasurementValue = (value: string | number | null | undefined) => {
  const normalized = String(value ?? '').trim().replace(/,/g, '.').toUpperCase();
  return normalized === 'REJ' ? 'RED' : normalized;
};

export const parseTolerance = (value: string) => {
  const tolerance = String(value ?? '').trim();
  if (!tolerance) return null;
  const range = tolerance.match(/(-?[0-9]+(?:[.,][0-9]+)?)\s*[-–]\s*(-?[0-9]+(?:[.,][0-9]+)?)/);
  if (range) {
    const first = Number(range[1].replace(',', '.'));
    const second = Number(range[2].replace(',', '.'));
    if (Number.isFinite(first) && Number.isFinite(second)) return { min: Math.min(first, second), max: Math.max(first, second) };
  }
  const plusMinus = tolerance.match(/(-?[0-9]+(?:[.,][0-9]+)?)\s*(?:±|\+\/-)\s*([0-9]+(?:[.,][0-9]+)?)/);
  if (plusMinus) {
    const nominal = Number(plusMinus[1].replace(',', '.'));
    const deviation = Number(plusMinus[2].replace(',', '.'));
    if (Number.isFinite(nominal) && Number.isFinite(deviation)) return { min: nominal - deviation, max: nominal + deviation };
  }
  const lowerBound = tolerance.match(/(?:min(?:imum)?\.?|en\s*az)\s*:?[ ]*(-?[0-9]+(?:[.,][0-9]+)?)/i);
  if (lowerBound) {
    const minimum = Number(lowerBound[1].replace(',', '.'));
    if (Number.isFinite(minimum)) return { min: minimum, max: Number.POSITIVE_INFINITY };
  }
  const upperBound = tolerance.match(/(?:max(?:imum)?\.?|en\s*çok)\s*:?[ ]*(-?[0-9]+(?:[.,][0-9]+)?)/i);
  if (upperBound) {
    const maximum = Number(upperBound[1].replace(',', '.'));
    if (Number.isFinite(maximum)) return { min: Number.NEGATIVE_INFINITY, max: maximum };
  }
  return null;
};

export const isValueWithinTolerance = (value: string | number | null | undefined, tolerance: string, isMaster = false) => {
  const normalized = normalizeMeasurementValue(value);
  if (!normalized) return true;
  if (isMaster || normalized === 'OK' || normalized === 'UYGUN' || normalized === 'RED') return normalized !== 'RED';
  const numeric = Number(normalized.replace(',', '.'));
  if (!Number.isFinite(numeric)) return false;
  const range = parseTolerance(tolerance);
  return range ? numeric >= range.min && numeric <= range.max : true;
};

export const emptyMeasurements = (template: QCTemplate, hours: string[]): QCMeasurements => Object.fromEntries(
  hours.map(hour => [hour, Object.fromEntries(template.parameters.map(parameter => [parameter.id, { min: '', max: '' }]))]),
);

export const mergeMeasurements = (template: QCTemplate, hours: string[], saved?: QCMeasurements): QCMeasurements => {
  const result = emptyMeasurements(template, hours);
  hours.forEach(hour => template.parameters.forEach(parameter => {
    const value = saved?.[hour]?.[parameter.id];
    if (value) result[hour][parameter.id] = { ...value, min: normalizeMeasurementValue(value.min), max: normalizeMeasurementValue(value.max) };
  }));
  return result;
};

/** Legacy and first autosave records may omit one side of a Min/Maks pair. */
export const normalizeQCRecord = (record: QCRecord): QCRecord => ({
  ...record,
  date: record.dateBasis === 'production-day' || record.shift !== 'Vardiya 3' ? record.date : shiftQCDate(record.date, -1),
  dateBasis: 'production-day',
  measurements: Object.fromEntries(Object.entries(record.measurements || {}).map(([hour, values]) => [hour,
    Object.fromEntries(Object.entries(values || {}).map(([id, value]) => [id, { ...value, min: normalizeMeasurementValue(value?.min), max: normalizeMeasurementValue(value?.max) }])),
  ])),
  ...(record.autoFilled ? { autoFilled: Object.fromEntries(Object.entries(record.autoFilled).map(([hour, values]) => [hour,
    Object.fromEntries(Object.entries(values || {}).map(([id, item]) => [id, {
      previous: { ...item.previous, min: normalizeMeasurementValue(item.previous?.min), max: normalizeMeasurementValue(item.previous?.max) },
      generated: { ...item.generated, min: normalizeMeasurementValue(item.generated?.min), max: normalizeMeasurementValue(item.generated?.max) },
    }])),
  ])) } : {}),
});

export function shiftQCDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return value;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function qcRecordsForProductionDate(records: QCRecord[], date: string) {
  return records.map(normalizeQCRecord).filter(record => record.date === date);
}

export function qcProductionDateFilter(date: string) {
  return { fieldFilter: { field: { fieldPath: 'date' }, op: 'IN', value: { arrayValue: { values: [date, shiftQCDate(date, 1)].map(stringValue => ({ stringValue })) } } } };
}

export const qcRecordId = (templateId: string, date: string, shift: string) => [templateId, date, shift, ...(shift === 'Vardiya 3' ? ['production'] : [])]
  .join('_')
  .replace(/[^a-zA-Z0-9_-]/g, '-');

export const recordStats = (template: QCTemplate, hours: string[], measurements: QCMeasurements) => {
  let expected = 0;
  let filled = 0;
  let nonconforming = 0;
  const nonconformingParameterIds = new Set<string>();
  hours.forEach(hour => template.parameters.forEach(parameter => {
    const measurement = measurements[hour]?.[parameter.id] || { min: '', max: '' };
    const master = isMasterParameter(parameter);
    const values = master ? [measurement.min] : [measurement.min, measurement.max];
    expected += values.length;
    values.forEach(value => {
      const normalized = normalizeMeasurementValue(value);
      if (normalized) filled += 1;
      if (normalized && !isValueWithinTolerance(normalized, parameter.tolerance, master)) {
        nonconforming += 1;
        nonconformingParameterIds.add(parameter.id);
      }
    });
  }));
  return {
    expected,
    filled,
    missing: Math.max(0, expected - filled),
    nonconforming,
    nonconformingParameterIds: [...nonconformingParameterIds],
    completionRate: expected ? Math.round((filled / expected) * 100) : 0,
  };
};

export const templateForRecord = (record: QCRecord, current?: QCTemplate | null): QCTemplate | null => {
  if (record.templateSnapshot) return normalizeTemplate({ id: record.templateId, ...record.templateSnapshot });
  return current ? normalizeTemplate(current) : null;
};

export const formatQCDate = (value: string) => {
  if (!value) return '—';
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}.${month}.${year}` : value;
};
