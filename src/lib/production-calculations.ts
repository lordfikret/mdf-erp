import type { Machine, ProductionEntry, WorkOrder } from './data';

export type ProductionEntryTotals = {
  production: number;
  scrap: number;
  salvaged: number;
  tertiarySalvaged: number;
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
  entry: Pick<ProductionEntry, 'metrics'>,
): ProductionEntryTotals {
  if (!machine?.metricDefinitions?.length) {
    return { production: 0, scrap: 0, salvaged: 0, tertiarySalvaged: 0 };
  }

  const totalMetric = machine.metricDefinitions.find(def => def.role === 'Toplam');
  const productionDefinitions = totalMetric
    ? [totalMetric]
    : machine.metricDefinitions.filter(def => def.role === 'primary');

  const sumDefinitions = (roles: string[]) => machine.metricDefinitions
    .filter(def => roles.includes(def.role))
    .reduce((sum, def) => sum + (Number(entry.metrics[def.name]) || 0), 0);

  return {
    production: productionDefinitions.reduce(
      (sum, def) => sum + (Number(entry.metrics[def.name]) || 0),
      0,
    ),
    scrap: sumDefinitions(['scrap', 'secondary_scrap']),
    salvaged: sumDefinitions(['salvage']),
    tertiarySalvaged: sumDefinitions(['tertiary_salvage']),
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

  const workOrderEntries = entries.filter(entry =>
    entry.workOrderId === workOrder.id ||
    entry.workOrderId === workOrder.id_custom ||
    (entry as ProductionEntry & { workOrderCustomId?: string }).workOrderCustomId === workOrder.id_custom,
  );

  for (const entry of workOrderEntries) {
    const machine = machinesByName.get(entry.machine);
    if (!machine) continue;

    const department = machine.department || entry.department;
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
