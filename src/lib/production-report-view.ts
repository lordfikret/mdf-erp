import type { Machine, ProductionEntry } from "./data";

export const productionPercent = (value: number) =>
  new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0) + "%";

export function productionScopeEntries(entries: ProductionEntry[], department: string) {
  return department === "all" ? entries : entries.filter(entry => entry.department === department);
}

export function productionActiveMachines(machines: Machine[], rows: Record<string, any>[]) {
  return machines.filter(machine => rows.some(row =>
    ["Uretim", "Hurda", "OK"].some(metric => Number(row[`${machine.name}__${metric}`] || 0) !== 0)
  ));
}
