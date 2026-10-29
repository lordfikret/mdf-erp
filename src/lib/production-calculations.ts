import type { Machine, ProductionEntry, WorkOrder } from './data';

export type ProductionEntryTotals = {
  production: number;
  scrap: number;
  salvaged: number;
  tertiarySalvaged: number;
  secondaryProduction: number;
  bQuality: number;
};

/**
 * Returns the production amount represented by one entry.
 *
 * `Toplam` is an alternative aggregate field (used by packaging-style
 * machines). When it exists, it is used alone. For all other machines the
 * primary production fields are used. Secondary fields are informational in
 * this ERP and must not be added a second time.
 */
export function calculateProductionEntryTotals(
  machine: Machine | undefined,
  entry: Pick<ProductionEntry, 'metrics' | 'metricDefinitionsSnapshot' | 'fillingLineTotals' | 'fillingLineRecordId'> & { id?: string; machine?: string; department?: string },
): ProductionEntryTotals {
  if (entry.metricDefinitionsSnapshot?.length) machine = { name: entry.machine || '', department: entry.department || '', ...machine, metricDefinitions: entry.metricDefinitionsSnapshot } as Machine;
  if (!machine?.metricDefinitions?.length) {
    return { production: entry.fillingLineTotals?.production || 0, scrap: entry.fillingLineTotals?.scrap || 0, salvaged: 0, tertiarySalvaged: 0, secondaryProduction: 0, bQuality: entry.fillingLineTotals?.bQuality || 0 };
  }

  const packaging = /paketleme/i.test(`${machine.name} ${machine.department}`);
  const fillingSource = !!entry.fillingLineRecordId || !!entry.id?.startsWith('filling-line-');
  const bDefinitions = packaging ? machine.metricDefinitions.filter(def => /bkalite|2kalite|ikincikalite/.test(def.name.toLocaleLowerCase('tr-TR').replace(/[\s._-]/g, '')) || (fillingSource && def.role === 'secondary_scrap')) : [];

  const totalMetric = machine.metricDefinitions.find(def => def.role === 'Toplam');
  const productionDefinitions = totalMetric
    ? [totalMetric]
    : machine.metricDefinitions.filter(def => def.role === 'primary' && !bDefinitions.includes(def));

  const sumDefinitions = (roles: string[]) => machine.metricDefinitions
    .filter(def => roles.includes(def.role))
    .reduce((sum, def) => sum + (Number(entry.metrics[def.name]) || 0), 0);

  return {
    production: entry.fillingLineTotals?.production ?? productionDefinitions.reduce(
      (sum, def) => sum + (Number(entry.metrics[def.name]) || 0),
      0,
    ),
    scrap: entry.fillingLineTotals?.scrap ?? machine.metricDefinitions.filter(def => ['scrap', 'secondary_scrap'].includes(def.role) && !bDefinitions.includes(def)).reduce((sum, def) => sum + (Number(entry.metrics[def.name]) || 0), 0),
    salvaged: sumDefinitions(['salvage']),
    tertiarySalvaged: sumDefinitions(['tertiary_salvage']),
    secondaryProduction: packaging ? 0 : sumDefinitions(['secondary']),
    bQuality: entry.fillingLineTotals?.bQuality ?? bDefinitions.reduce((sum, def) => sum + (Number(entry.metrics[def.name]) || 0), 0),
  };
}

export function calculateWorkOrderProductionTotals(
  workOrder: Pick<WorkOrder, 'id' | 'id_custom'>,
  entries: ProductionEntry[],
  machines: Machine[],
): Pick<WorkOrder, 'produced' | 'scrap' | 'producedByDepartment' | 'scrapByDepartment' | 'salvagedByDepartment' | 'tertiarySalvagedByDepartment'> {
  const machinesByName = new Map(machines.map(machine => [machine.name, machine]));
  const totals = {
    produced: 0,
    scrap: 0,
    producedByDepartment: {} as Record<string, number>,
    scrapByDepartment: {} as Record<string, number>,
    salvagedByDepartment: {} as Record<string, number>,
    tertiarySalvagedByDepartment: {} as Record<string, number>,
  };

  const keys = new Set([workOrder.id, workOrder.id_custom].filter(Boolean));
  const workOrderEntries = [...new Map(entries.filter(entry =>
    (!!entry.workOrderId && keys.has(entry.workOrderId)) ||
    keys.has((entry as ProductionEntry & { workOrderCustomId?: string }).workOrderCustomId || ''),
  ).map(entry => [entry.id, entry])).values()];

  for (const entry of workOrderEntries) {
    const machine = machinesByName.get(entry.machine);
    if (!machine && !entry.metricDefinitionsSnapshot?.length && !entry.fillingLineTotals) continue;

    const department = entry.department || machine?.department || '';
    const entryTotals = calculateProductionEntryTotals(machine, entry);
    totals.produced += entryTotals.production;
    totals.scrap += entryTotals.scrap;
    totals.producedByDepartment[department] = (totals.producedByDepartment[department] || 0) + entryTotals.production;
    totals.scrapByDepartment[department] = (totals.scrapByDepartment[department] || 0) + entryTotals.scrap;
    totals.salvagedByDepartment[department] = (totals.salvagedByDepartment[department] || 0) + entryTotals.salvaged;
    totals.tertiarySalvagedByDepartment[department] = (totals.tertiarySalvagedByDepartment[department] || 0) + entryTotals.tertiarySalvaged;
  }

  return totals;
}

/** Incremental update inside the same transaction as the entry write. */
export function applyProductionDelta(order: Partial<WorkOrder>, department: string, totals: ProductionEntryTotals, direction: 1 | -1) {
  const add = (field: 'producedByDepartment' | 'scrapByDepartment' | 'salvagedByDepartment' | 'tertiarySalvagedByDepartment', value: number) => ({
    ...order[field], [department]: (order[field]?.[department] || 0) + direction * value,
  });
  return {
    produced: (order.produced || 0) + direction * totals.production,
    scrap: (order.scrap || 0) + direction * totals.scrap,
    producedByDepartment: add('producedByDepartment', totals.production),
    scrapByDepartment: add('scrapByDepartment', totals.scrap),
    salvagedByDepartment: add('salvagedByDepartment', totals.salvaged),
    tertiarySalvagedByDepartment: add('tertiarySalvagedByDepartment', totals.tertiarySalvaged),
  };
}

export function calculateGoodProduction(machine: Machine | undefined, entry: Parameters<typeof calculateProductionEntryTotals>[1]) {
  const totals = calculateProductionEntryTotals(machine, entry);
  // Packaging quantity is already the accepted packed quantity, not an input gross count.
  if (/paketleme/i.test(`${machine?.name || entry.machine} ${entry.department || machine?.department}`)) return totals.production;
  return Math.max(0, totals.production - totals.scrap + totals.salvaged + totals.tertiarySalvaged);
}

export function workOrderDepartmentNet(department: string, production: number, scrap: number, salvaged = 0, tertiarySalvaged = 0) {
  if (/paketleme/i.test(department)) return production;
  return Math.max(0, production - scrap + (/optik/i.test(department) ? salvaged + tertiarySalvaged : 0));
}
