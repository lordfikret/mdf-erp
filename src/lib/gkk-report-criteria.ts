import type { GkkItem, GkkProduct } from './data';
import { normalizeGkkCriteria } from './gkk-decimals';

export type GkkReportCriterion = { name: string; type?: 'numeric' | 'boolean'; min: string; max: string; unit: string };
export type GkkReportCriterionDraft = GkkReportCriterion & { originalName?: string };
const documentDefaults = { docNo: 'FR-GKK-FF-02', relDate: '04.03.2025', revNo: '00', revDate: '04.03.2025', drawingNo: '' };
export type GkkReportTemplateSnapshot = typeof documentDefaults & { criteriaList: GkkReportCriterion[] };
export const defaultGkkReportCriteria: GkkReportCriterion[] = [
  { name: 'Boy', min: '19.00', max: '19.30', unit: 'mm', type: 'numeric' },
  { name: 'Dış Çap', min: '9.60', max: '9.70', unit: 'mm', type: 'numeric' },
  { name: 'Ağız Çapı', min: '9.60', max: '9.70', unit: 'mm', type: 'numeric' },
  { name: 'Ağırlık', min: '4.00', max: '4.20', unit: 'g', type: 'numeric' },
  { name: 'Et Kalınlığı', min: '0.30', max: '0.40', unit: 'mm', type: 'numeric' },
];
const metadataKeys = Object.keys(documentDefaults) as (keyof typeof documentDefaults)[];
const stringOr = (value: unknown, fallback: string) => typeof value === 'string' ? value : fallback;
const nameKey = (name: string) => name.trim().toLocaleLowerCase('tr');
const isCriterionName = (name: string) => name.trim() !== '' &&
  !['id', 'numuneno', 'notlar', '__proto__', 'prototype', 'constructor'].includes(nameKey(name)) &&
  !Object.prototype.hasOwnProperty.call(Object.prototype, name);

export function snapshotGkkReportTemplate(template?: Partial<GkkReportTemplateSnapshot>): GkkReportTemplateSnapshot {
  const criteria = Array.isArray(template?.criteriaList) ? template.criteriaList : defaultGkkReportCriteria;
  return {
    ...Object.fromEntries(metadataKeys.map(key => [key, stringOr(template?.[key], documentDefaults[key])])) as typeof documentDefaults,
    criteriaList: normalizeGkkCriteria(criteria.filter(row => row && typeof row.name === 'string' && isCriterionName(row.name)).map(row => ({
      name: row.name,
      type: row.type === 'boolean' ? 'boolean' as const : 'numeric' as const,
      min: String(row.min ?? ''), max: String(row.max ?? ''), unit: stringOr(row.unit, ''),
    }))),
  };
}

/** Preserve one pre-change fallback for old records that never stored their own template. */
export function gkkProductHistoryPatch(product: GkkProduct, change: Partial<GkkProduct>) {
  const renamed = typeof change.name === 'string' && change.name !== product.name;
  return {
    ...(!product.legacyReportTemplate && (renamed || 'template' in change) ? { legacyReportTemplate: snapshotGkkReportTemplate(product.template) } : {}),
    ...(renamed ? { previousNames: [...new Set([...(product.previousNames || []), product.name])].filter(name => name !== change.name) } : {}),
  };
}

export function resolveGkkReportProduct(item: Pick<GkkItem, 'product' | 'reportProductId'>, products: GkkProduct[]) {
  if (item.reportProductId) return products.find(product => product.id === item.reportProductId);
  const matched = products.filter(product => product.name === item.product || product.previousNames?.includes(item.product));
  return matched.length === 1 ? matched[0] : undefined;
}

export function resolveGkkReportTemplate(item: Pick<GkkItem, 'reportTemplateSnapshot' | 'report'>, product?: GkkProduct): GkkReportTemplateSnapshot {
  const saved = item.report;
  const fallback = snapshotGkkReportTemplate(item.reportTemplateSnapshot ?? product?.legacyReportTemplate ?? product?.template);
  if (Array.isArray(saved?.criteriaList)) return snapshotGkkReportTemplate({ ...fallback, ...saved });
  if (Array.isArray(saved?.measurements) && !item.reportTemplateSnapshot) {
    const rows = saved.measurements.filter((row: unknown) => row && typeof row === 'object') as Record<string, unknown>[];
    const names = [...new Set(rows.flatMap(row => Object.keys(row).filter(isCriterionName)))];
    if (names.length) fallback.criteriaList = names.map(name => fallback.criteriaList.find(row => row.name === name) || {
      name, type: rows.some(row => row[name] === 'OK' || row[name] === 'RET') ? 'boolean' : 'numeric', min: '', max: '', unit: '',
    });
  }
  return snapshotGkkReportTemplate({ ...fallback, ...saved, criteriaList: fallback.criteriaList });
}

export function editGkkReportCriteria<T extends Record<string, any>>(draft: GkkReportCriterionDraft[], source: GkkReportCriterion[], rows: T[]) {
  const used = new Set<string>();
  const oldTypes = new Map(source.map(c => [c.name, c.type ?? 'numeric']));
  const resolved = draft.map(d => {
    const name = d.name.trim();
    if (!isCriterionName(name)) throw new Error('Her parametre için geçerli bir ad girin.');
    const key = nameKey(name);
    if (used.has(key)) throw new Error(`“${name}” adı birden fazla kullanılamaz.`);
    used.add(key);
    const [criteria] = normalizeGkkCriteria([{ name, type: d.type ?? 'numeric', min: d.min.trim(), max: d.max.trim(), unit: d.unit.trim() }]);
    if (criteria.type === 'numeric') {
      const decimal = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/;
      if ([criteria.min, criteria.max].some(limit => limit !== '' && (!decimal.test(limit) || !Number.isFinite(Number(limit)))) ||
        (criteria.min !== '' && criteria.max !== '' && Number(criteria.min) > Number(criteria.max))) throw new Error(`“${name}” tolerans aralığını kontrol edin.`);
    } else { criteria.min = ''; criteria.max = ''; criteria.unit = ''; }
    if (d.originalName && oldTypes.get(d.originalName) !== criteria.type && rows.some(row => String(row[d.originalName!] ?? '').trim() !== '')) {
      throw new Error(`Ölçüm girilmiş “${d.originalName}” alanının türü değiştirilemez. Yeni bir parametre ekleyin.`);
    }
    return { criteria, originalName: d.originalName };
  });
  const movedFrom = new Set(resolved.filter(({ criteria, originalName }) => originalName && criteria.name !== originalName).map(item => item.originalName!));
  const measurements = rows.map(row => {
    const next: Record<string, any> = { ...row };
    for (const name of movedFrom) delete next[name];
    for (const { criteria, originalName } of resolved) {
      if (!originalName || criteria.name === originalName) continue;
      if (!movedFrom.has(criteria.name) && Object.hasOwn(row, criteria.name) &&
        String(row[criteria.name] ?? '').trim() && row[criteria.name] !== row[originalName]) {
        throw new Error(`“${criteria.name}” adı altında daha önce ölçüm kaydedilmiş. Farklı bir ad seçin.`);
      }
      if (Object.hasOwn(row, originalName)) next[criteria.name] = row[originalName];
    }
    return next as T;
  });
  return { criteriaList: resolved.map(item => item.criteria), measurements };
}
