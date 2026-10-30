import type { Machine, MetricDefinition } from './data';
import type { FillingLineField } from './filling-line';
import { fillingLineValuesTotal, parseFillingLineNumber } from './filling-line';
import { isBQualityMetric } from './machine-metric-contract';
import { fillingMetricMatches, normalizePackagingQualityMetrics } from './filling-line-metric-binding';
import { fieldsForMachine, resolveFieldMetric } from './metric-synchronization';

const normalized = (value: string) => value.toLocaleLowerCase('tr-TR').replace(/[^a-z0-9çğıöşü]/g, '');
export function isFillingMetricCompatible(field: FillingLineField, metric: MetricDefinition) {
  if (field.computed) return metric.type === 'number' && (field.key === 'secondQualityTotal' ? isBQualityMetric(metric.name) : metric.role === 'scrap' && !isBQualityMetric(metric.name));
  if (field.type !== 'number') return metric.type !== 'number';
  if (metric.type !== 'number') return false;
  if (field.group === 'production') return ['primary', 'Toplam'].includes(metric.role);
  if (field.group === 'scrap') return ['scrap', 'secondary_scrap'].includes(metric.role) && !isBQualityMetric(metric.name);
  if (field.group === 'secondQuality') return ['secondary', 'secondary_scrap'].includes(metric.role);
  return true;
}
const numeric = (value: string) => {
  const result = parseFillingLineNumber(value);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error(`Geçersiz adet: ${value}`);
  return result;
};

/** Map by identity first; distribute only the remaining amount, never by definition order. */
export function buildFillingProductionMetrics(machine: Machine, fields: FillingLineField[], values: Record<string, string>, shift: string) {
  fields = fieldsForMachine(fields, machine);
  fields.filter(field => field.type === 'number' && !field.computed && values[field.key]?.trim()).forEach(field => numeric(values[field.key]));
  const definitions = machine.metricDefinitions || [];
  for (const field of fields.filter(field => field.metricName?.trim() || field.metricIds?.[machine.id])) {
    const metric = resolveFieldMetric(field, machine);
    if (!metric) throw new Error(`${machine.name}: ${field.metricName} metriği bulunamadı.`);
    if (!isFillingMetricCompatible(field, metric)) throw new Error(`${machine.name}: ${field.label} ile ${metric.name} veri tipi veya toplam grubu uyumsuz.`);
  }
  const metrics: Record<string, string | number> = {};
  const matched = new Set<string>();
  for (const metric of definitions) {
    const matches = fields.filter(field => field.metricIds?.[machine.id]
      ? resolveFieldMetric(field, machine) === metric
      : field.metricName?.trim()
      ? normalized(field.metricName) === normalized(metric.name)
      : field.computed
        ? field.key === 'secondQualityTotal' && isBQualityMetric(metric.name)
        : fillingMetricMatches(field, metric));
    if (matches.length > 1) throw new Error(`${machine.name}: ${metric.name} metriğine birden fazla sütun bağlı.`);
    const field = matches[0];
    if (field && !isFillingMetricCompatible(field, metric)) throw new Error(`${machine.name}: ${field.label} ile ${metric.name} veri tipi veya toplam grubu uyumsuz.`);
    if (field?.computed) {
      metrics[metric.name] = fillingLineValuesTotal(fields, values, field.key === 'scrapTotal' ? 'scrap' : 'secondQuality');
      matched.add(metric.name);
    } else if (field && values[field.key]?.trim()) {
      metrics[metric.name] = metric.type === 'number' ? numeric(values[field.key]) : values[field.key];
      matched.add(metric.name);
    } else {
      metrics[metric.name] = metric.type === 'number' ? 0 : ['vardiya', 'shift'].includes(normalized(metric.name)) ? shift : '-';
    }
  }
  const assign = (group: 'production' | 'scrap' | 'secondQuality', candidates: typeof definitions) => {
    const total = fillingLineValuesTotal(fields, values, group);
    const assigned = candidates.filter(metric => matched.has(metric.name)).reduce((sum, metric) => sum + Number(metrics[metric.name]), 0);
    const remaining = total - assigned;
    if (remaining < 0) throw new Error(`${machine.name}: ${group} metrik eşleştirmesi toplamı aşıyor.`);
    if (!remaining) return;
    const available = candidates.filter(metric => !matched.has(metric.name));
    if (available.length !== 1) throw new Error(`${machine.name}: ${group === 'production' ? 'Üretim' : group === 'scrap' ? 'Hurda' : 'B Kalite'} alanlarını makine metrikleriyle eşleştirin; belirsiz adet kaydedilmedi.`);
    metrics[available[0].name] = remaining;
  };
  const aggregate = definitions.find(metric => metric.role === 'Toplam');
  if (aggregate) metrics[aggregate.name] = fillingLineValuesTotal(fields, values, 'production');
  else assign('production', definitions.filter(metric => metric.role === 'primary'));
  const bMetrics = definitions.filter(metric => isBQualityMetric(metric.name));
  assign('scrap', definitions.filter(metric => metric.role === 'scrap' && !bMetrics.includes(metric)));
  // Legacy packaging machines used secondary_scrap for B quality. Preserve that mapping,
  // while keeping its quantity separate from actual scrap in the canonical totals.
  assign('secondQuality', bMetrics.length ? bMetrics : definitions.filter(metric => metric.role === 'secondary_scrap'));
  return normalizePackagingQualityMetrics(machine, metrics);
}
