import type { Machine, MetricDefinition } from './data';
import type { FillingLineField } from './filling-line';
import { fillingMetricIdentity } from './filling-line-metric-binding';
import { isBQualityMetric } from './machine-metric-contract';

export const legacyMetricId = (name: string) => `legacy:${encodeURIComponent(name)}`;
export const metricSchemaSignature = (definitions: MetricDefinition[]) => JSON.stringify(definitions.map(metric => [metric.id || legacyMetricId(metric.name), metric.name, metric.type, metric.role, metric.unitMultiplier || 1, !!metric.required, metric.options || [], metric.optionListId || '']));
export function withMetricIds<T extends Pick<Machine, 'metricDefinitions'>>(machine: T): T {
  return { ...machine, metricDefinitions: (machine.metricDefinitions || []).map(metric => ({ ...metric, id: metric.id || legacyMetricId(metric.name) })) };
}
export const fieldsForMachine = (fields: FillingLineField[], machine: Pick<Machine, 'id'>) => fields.filter(field => !field.machineScoped || !!field.metricIds?.[machine.id]);
export function resolveFieldMetric(field: FillingLineField, machine: Machine): MetricDefinition | undefined {
  const bound = field.metricIds?.[machine.id];
  if (bound) return machine.metricDefinitions.find(metric => (metric.id || legacyMetricId(metric.name)) === bound);
  if (field.machineScoped) return undefined;
  if (field.computed && field.key === 'secondQualityTotal') return machine.metricDefinitions.find(metric => isBQualityMetric(metric.name));
  const name = field.metricName || field.label;
  const matched = machine.metricDefinitions.filter(metric => fillingMetricIdentity(metric.name) === fillingMetricIdentity(name));
  if (matched.length > 1) throw new Error(`Birden fazla metrik eşleşiyor: ${field.label}`);
  if (matched.length) return matched[0];
  if (!field.metricName && field.group === 'production') {
    const primary = machine.metricDefinitions.filter(metric => ['primary', 'Toplam'].includes(metric.role));
    if (primary.length === 1) return primary[0];
  }
  return undefined;
}
export function bindMetricFields(fields: FillingLineField[], machines: Machine[]) {
  return fields.map(field => {
    const metricIds = { ...field.metricIds };
    for (const machine of machines) {
      const metric = resolveFieldMetric(field, machine);
      if (metric) metricIds[machine.id] = metric.id || legacyMetricId(metric.name);
    }
    return Object.keys(metricIds).length ? { ...field, metricIds } : field;
  });
}
const groupFor = (metric: MetricDefinition): FillingLineField['group'] => ['primary', 'Toplam'].includes(metric.role) ? 'production' : ['scrap', 'secondary_scrap'].includes(metric.role) && !isBQualityMetric(metric.name) ? 'scrap' : metric.role === 'secondary' || isBQualityMetric(metric.name) ? 'secondQuality' : undefined;

/** Machine definitions own meaning; table fields only own layout and stable cell keys. */
export function alignFieldsToMachines(fields: FillingLineField[], machines: Machine[]) {
  const bound = bindMetricFields(fields, machines);
  const result = bound.map(field => {
    if (field.computed) return { ...field };
    const definitions = machines.map(machine => resolveFieldMetric(field, machine)).filter((metric): metric is MetricDefinition => !!metric);
    const first = definitions[0];
    if (!first) return { ...field };
    if (definitions.some(metric => groupFor(metric) !== groupFor(first) || (metric.type === 'number') !== (first.type === 'number'))) throw new Error(`${field.label}: bağlı makinelerde metrik türü veya rolü farklı. Ayrı tablo kullanın.`);
    const updated: FillingLineField = { ...field, label: first.name, type: first.type === 'number' ? 'number' : 'text', required: definitions.some(metric => !!metric.required) };
    delete updated.group;
    if (groupFor(first)) updated.group = groupFor(first);
    return updated;
  });
  for (const machine of machines) {
    for (const metric of machine.metricDefinitions) {
      if (isBQualityMetric(metric.name)) {
        if (!result.some(field => resolveFieldMetric(field, machine) === metric)) {
          const aggregate = result.find(field => field.key === 'secondQualityTotal');
          const id = metric.id || legacyMetricId(metric.name);
          if (aggregate) aggregate.metricIds = { ...aggregate.metricIds, [machine.id]: id };
          else result.push({ key: 'secondQualityTotal', label: metric.name, type: 'number', computed: true, metricIds: { [machine.id]: id }, width: 125 });
        }
        continue;
      }
      if (['vardiya', 'shift'].includes(fillingMetricIdentity(metric.name))) continue;
      if (metric.role === 'Toplam' && machine.metricDefinitions.some(item => item.role === 'primary')) continue;
      if (result.some(field => resolveFieldMetric(field, machine) === metric)) continue;
      const id = metric.id || legacyMetricId(metric.name);
      const same = result.find(field => !field.computed && fillingMetricIdentity(field.label) === fillingMetricIdentity(metric.name) && field.type === (metric.type === 'number' ? 'number' : 'text') && field.group === groupFor(metric));
      if (same) same.metricIds = { ...same.metricIds, [machine.id]: id };
      else result.push({ key: `metric_${id}`, label: metric.name, type: metric.type === 'number' ? 'number' : 'text', required: !!metric.required, ...(groupFor(metric) ? { group: groupFor(metric) } : {}), width: 140, machineScoped: true, metricIds: { [machine.id]: id } });
    }
    const ids = result.filter(field => !field.computed).map(field => resolveFieldMetric(field, machine)).filter(Boolean).map(metric => metric!.id || legacyMetricId(metric!.name));
    if (new Set(ids).size !== ids.length) throw new Error(`${machine.name}: aynı metriğe birden fazla sütun bağlı.`);
  }
  return result;
}

/** Preserve field keys/history while new entries follow the current metric identity. */
export function synchronizeMetricFields(fields: FillingLineField[], before: Machine, after: Machine, peers: Machine[]) {
  const bound = bindMetricFields(fields, [before, ...peers]);
  const result: FillingLineField[] = [];
  const represented = new Set<string>();
  for (const field of bound) {
    const old = resolveFieldMetric(field, before);
    if (!old) { result.push({ ...field }); continue; }
    const current = after.metricDefinitions.find(metric => metric.id === (old.id || legacyMetricId(old.name)));
    if (field.computed && field.key === 'secondQualityTotal' && (!current || !isBQualityMetric(current.name))) throw new Error('Bağlı B Kalite toplam metriği silinemez veya başka bir anlama dönüştürülemez.');
    if (!current) {
      const ids = { ...field.metricIds }; delete ids[before.id];
      if (Object.keys(ids).length) result.push({ ...field, metricIds: ids, machineScoped: true, metricName: '' });
      continue;
    }
    const group = groupFor(current);
    const type = current.type === 'number' ? 'number' : 'text';
    if (field.computed && !isBQualityMetric(current.name) && field.key === 'secondQualityTotal') throw new Error('B Kalite toplam metriğinin anlamı değiştirilemez.');
    for (const peer of peers) {
      const metric = resolveFieldMetric(field, peer);
      if (metric && (groupFor(metric) !== group || (metric.type === 'number' ? 'number' : 'text') !== type)) throw new Error(`${field.label}: aynı tabloya bağlı makinelerde metrik rolleri farklı. Ayrı tablo yapılandırması kullanın.`);
    }
    const renamed = fillingMetricIdentity(field.label) === fillingMetricIdentity(old.name);
    const updated = { ...field, label: renamed ? current.name : field.label, type, required: current.required ?? field.required ?? false, metricIds: { ...field.metricIds, [after.id]: current.id! }, ...(field.metricName ? { metricName: current.name } : {}) };
    delete updated.group;
    if (!field.computed && group) updated.group = group;
    result.push(updated as FillingLineField); represented.add(current.id!);
  }
  for (const metric of after.metricDefinitions) {
    if (represented.has(metric.id!) || isBQualityMetric(metric.name) || ['vardiya', 'shift'].includes(fillingMetricIdentity(metric.name)) || (metric.role === 'Toplam' && after.metricDefinitions.some(item => item.role === 'primary'))) continue;
    const same = result.find(field => !field.computed && fillingMetricIdentity(field.label) === fillingMetricIdentity(metric.name));
    if (same) { same.metricIds = { ...same.metricIds, [after.id]: metric.id! }; continue; }
    result.push({ key: `metric_${metric.id}`, label: metric.name, type: metric.type === 'number' ? 'number' : 'text', required: !!metric.required, ...(groupFor(metric) ? { group: groupFor(metric) } : {}), metricIds: { [after.id]: metric.id! }, machineScoped: true, width: 140 });
  }
  return result;
}
