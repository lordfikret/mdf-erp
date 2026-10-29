import type { Machine, MetricDefinition } from './data';

export const metricIdentity = (name: string) => name.toLocaleLowerCase('tr-TR').replace(/[^a-z0-9çğıöşü]/g, '');
export const isBQualityMetric = (name: string) => /^(bkalite|2kalite|ikincikalite)/.test(metricIdentity(name));
export const isPackagingMachine = (machine: Pick<Machine, 'name' | 'department'>) => /paketleme/i.test(`${machine.name} ${machine.department}`);
export const metricDisplayName = (definition: MetricDefinition, packaging: boolean) => packaging && isBQualityMetric(definition.name) ? 'B Kalite' : definition.name;

/** Do not rename existing keys or touch their multipliers: historical records use those keys. */
export function ensureMachineMetricContract<T extends Pick<Machine, 'name' | 'department' | 'metricDefinitions'>>(machine: T): T {
  if (!isPackagingMachine(machine)) return machine;
  if (machine.metricDefinitions?.some(metric => isBQualityMetric(metric.name))) {
    const definitions = machine.metricDefinitions.map(metric => isBQualityMetric(metric.name) && (metric.role !== 'secondary' || metric.type !== 'number') ? { ...metric, type: 'number' as const, role: 'secondary' as const } : metric);
    return definitions.every((metric, index) => metric === machine.metricDefinitions[index]) ? machine : { ...machine, metricDefinitions: definitions };
  }
  return {
    ...machine,
    metricDefinitions: [...(machine.metricDefinitions || []), { name: 'B Kalite', type: 'number', role: 'secondary', required: false, unitMultiplier: 1 }],
  };
}
