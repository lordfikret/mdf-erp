import type { Machine, ProductionEntry } from "./data";

export const productionPercent = (value: number) =>
  new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0) + "%";

export function productionScopeEntries(entries: ProductionEntry[], department: string) {
  return department === "all" ? entries : entries.filter(entry => entry.department === department);
}

export function sortProductionEntryRows<T extends Record<string, any>>(rows: T[], column: string, direction: "asc" | "desc") {
  const key = column === "Tarih / Saat" ? "_timestamp" : column === "Hata %" ? "_errorRate" : column;
  const missing = (value: unknown) => value == null || value === "" || value === "—";
  return [...rows].sort((a, b) => {
    const left = a[key], right = b[key];
    if (missing(left) || missing(right)) return Number(missing(left)) - Number(missing(right));
    const difference = typeof left === "number" && typeof right === "number"
      ? left - right
      : String(left).localeCompare(String(right), "tr", { numeric: true, sensitivity: "base" });
    return direction === "asc" ? difference : -difference;
  });
}

export function productionReportColumns(machines: Machine[]) {
  const columns = [
    { id: "tarih", label: "Tarih", type: "column" as const },
    { id: "vardiya", label: "Vardiya", type: "column" as const },
  ];
  machines.forEach(machine => {
    [["Uretim", "Üretim"], ["OK", "OK Ürün"], ["Hurda", "Hurda"], ["HataOrani", "Hata Oranı (%)"]].forEach(([metric, label]) => {
      columns.push({ id: `${machine.name}__${metric}`, label: `${machine.name} - ${label}`, type: "column" });
    });
  });
  return columns;
}

export function productionActiveMachines(machines: Machine[], rows: Record<string, any>[]) {
  return machines.filter(machine => rows.some(row =>
    ["Uretim", "Hurda", "OK"].some(metric => Number(row[`${machine.name}__${metric}`] || 0) !== 0)
  ));
}

export function productionMachineSummary(machines: Machine[], rows: Record<string, any>[]) {
  return machines.map(machine => {
    const sum = (metric: string) => rows.reduce((total, row) => total + Number(row[`${machine.name}__${metric}`] || 0), 0);
    const production = sum("Uretim");
    const scrap = sum("Hurda");
    return { name: machine.name, department: machine.department, production, scrap, ok: sum("OK"), errorRate: production ? scrap / production * 100 : 0 };
  }).filter(machine => machine.production || machine.scrap || machine.ok);
}

export function productionDepartmentSummary(machines: ReturnType<typeof productionMachineSummary>) {
  const groups = new Map<string, { name: string; production: number; scrap: number; ok: number; errorRate: number }>();
  machines.forEach(machine => {
    const group = groups.get(machine.department) || { name: machine.department, production: 0, scrap: 0, ok: 0, errorRate: 0 };
    group.production += machine.production;
    group.scrap += machine.scrap;
    group.ok += machine.ok;
    group.errorRate = group.production ? group.scrap / group.production * 100 : 0;
    groups.set(machine.department, group);
  });
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "tr"));
}
