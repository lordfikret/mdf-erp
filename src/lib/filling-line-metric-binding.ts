import type { Machine, MetricDefinition } from './data';
import type { FillingLineField } from './filling-line';
import { ensureMachineMetricContract, isBQualityMetric, isPackagingMachine, metricIdentity } from './machine-metric-contract';

const aliases = [
  ['Kovan Yüzeyi Çizik', 'Kovan Çizik'],
  ['Çekirdek Yüzeyi Çizik', 'Çekirdek Çizik'],
  ['Kapsül Deforme / Çizik', 'Kapsül Deforme', 'Kapsül Çizik'],
  ['Fişek Takip Numarası', 'Fişek Takip No'],
];
const identities = new Map(aliases.flatMap(names => names.map(name => [metricIdentity(name), metricIdentity(names[0])] as const)));
export const fillingMetricIdentity = (name: string) => identities.get(metricIdentity(name)) || metricIdentity(name);
export const fillingMetricMatches = (field: FillingLineField, metric: MetricDefinition) => field.metricName?.trim()
  ? metricIdentity(field.metricName) === metricIdentity(metric.name)
  : [field.label, field.key].some(name => fillingMetricIdentity(name) === fillingMetricIdentity(metric.name));

/** Add missing definitions, preserving existing names, order, roles and multipliers. */
export function completeFillingMachineMetrics(machine: Machine, fields: FillingLineField[]) {
  const completed = ensureMachineMetricContract(machine);
  const definitions = [...completed.metricDefinitions];
  for (const field of fields) {
    if (field.computed) continue;
    const bound = field.metricIds?.[machine.id];
    if (field.machineScoped && !bound) continue;
    if (bound) {
      if (!definitions.some(metric => (metric.id || `legacy:${encodeURIComponent(metric.name)}`) === bound)) throw new Error(`Bağlı metrik silinmiş: ${field.label}`);
      continue;
    }
    if (definitions.some(metric => fillingMetricMatches(field, metric))) continue;
    if (field.metricName?.trim()) throw new Error(`Tanımlı eşleştirme bulunamadı: ${field.metricName}`);
    if (!field.key.startsWith('custom_') && field.group === 'production' && definitions.filter(metric => ['primary', 'Toplam'].includes(metric.role)).length === 1) continue;
    definitions.push({ name: field.label, type: field.type === 'number' ? 'number' : 'text', role: field.type !== 'number' ? 'info' : field.group === 'production' ? 'primary' : field.group === 'scrap' ? 'scrap' : field.group === 'secondQuality' ? 'secondary' : 'info', required: !!field.required, unitMultiplier: 1 });
  }
  return { ...completed, metricDefinitions: definitions };
}

/** A named B-quality aggregate and its detail are alternatives, never additive. */
export function normalizePackagingQualityMetrics(machine: Machine, metrics: Record<string, string | number>) {
  if (!isPackagingMachine(machine)) return metrics;
  const aggregates = machine.metricDefinitions.filter(metric => metric.type === 'number' && isBQualityMetric(metric.name));
  const details = machine.metricDefinitions.filter(metric => metric.type === 'number' && metric.role === 'secondary' && !isBQualityMetric(metric.name));
  const total = details.reduce((sum, metric) => sum + (Number(metrics[metric.name]) || 0), 0);
  if (!total || !aggregates.length) return metrics;
  if (!Number.isSafeInteger(total) || total < 0 || aggregates.length !== 1) throw new Error('B Kalite toplamı veya metrik tanımı geçersiz.');
  const aggregate = aggregates[0];
  const supplied = Number(metrics[aggregate.name]) || 0;
  if (supplied !== 0 && supplied !== total) throw new Error(`B Kalite toplamı (${supplied}) ayrıntıların toplamıyla (${total}) uyuşmuyor.`);
  return { ...metrics, [aggregate.name]: total };
}
