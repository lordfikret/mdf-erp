import type { Department, Machine, ProductionEntry } from './data';
import { defaultFillingLineConfiguration, packagingReportSummary, type FillingLineConfiguration, type FillingLineField, type FillingLineRecord } from './filling-line';
import { calculateProductionEntryTotals } from './production-calculations';
import { isBQualityMetric, isPackagingMachine, metricIdentity } from './machine-metric-contract';
import { weeklyDateKey } from './quality-weekly-report';

export type PackagingReportSource = {
  id: string; label: string; processTypes: string[]; departmentNames: string[]; machineNames: string[];
  configurations: FillingLineConfiguration[];
};
const packagingName = (name: string) => /paketleme|packaging/i.test(name);
export function packagingReportSources(saved: FillingLineConfiguration[], machines: Machine[], departments: Department[]): PackagingReportSource[] {
  const configs = new Map(['packaging', 'packaging556'].map(id => [id, defaultFillingLineConfiguration(id)]));
  saved.forEach(config => { const fallback = defaultFillingLineConfiguration(config.processType); configs.set(config.processType, { ...fallback, ...config, fields: config.fields || fallback.fields }); });
  const sources: PackagingReportSource[] = [];
  const claimed = new Set<string>();
  for (const config of configs.values()) {
    if (!['packaging', 'packaging556'].includes(config.processType) && !packagingName(`${config.processName} ${config.shortLabel} ${config.departmentName}`) && !machines.some(machine => machine.department === config.departmentName && isPackagingMachine(machine))) continue;
    const defaultDepartment = config.processType === 'packaging' ? departments.find(dept => packagingName(dept.name) && /9\s*mm/i.test(`${dept.name} ${dept.hat}`) && !/kapsül|kapsul/i.test(`${dept.name} ${dept.hat}`))?.name : undefined;
    const department = config.departmentName || defaultDepartment || '';
    const existing = department ? sources.find(source => source.departmentNames.includes(department)) : undefined;
    if (existing) { existing.processTypes.push(config.processType); existing.configurations.push(config); continue; }
    if (department) claimed.add(department);
    sources.push({ id: config.processType, label: config.processType === 'packaging' ? '9mm Paketleme' : config.processType === 'packaging556' ? '5.56 Paketleme' : `${config.line} · ${config.processName}`, processTypes: [config.processType], departmentNames: department ? [department] : [], machineNames: [], configurations: [config] });
  }
  const packageMachines = machines.filter(isPackagingMachine);
  const departmentNames = new Set([...departments.filter(dept => packagingName(dept.name)).map(dept => dept.name), ...packageMachines.map(machine => machine.department)]);
  for (const name of departmentNames) {
    if (!name || claimed.has(name)) continue;
    // Match known calibers only when no explicit ERP department link exists.
    const context = `${name} ${departments.find(dept => dept.name === name)?.hat || ''}`;
    const implicit = sources.find(source => !source.departmentNames.length && !/kapsül|kapsul/i.test(context) && (source.id === 'packaging' ? /9\s*mm/i.test(context) : source.id === 'packaging556' ? /5[.,]56/i.test(context) : false));
    if (implicit) { implicit.departmentNames.push(name); claimed.add(name); continue; }
    const dept = departments.find(dept => dept.name === name);
    sources.push({ id: `department:${dept?.id || name}`, label: dept?.hat ? `${dept.hat} · ${name}` : name, processTypes: [], departmentNames: [name], machineNames: [], configurations: [] });
  }
  sources.forEach(source => { source.machineNames = packageMachines.filter(machine => source.departmentNames.includes(machine.department) || source.configurations.some(config => config.productionMachineName === machine.name)).map(machine => machine.name); });
  return sources.sort((a, b) => a.id === 'packaging' ? -1 : b.id === 'packaging' ? 1 : a.label.localeCompare(b.label, 'tr'));
}

/** Use filling rows for their defect detail; add only production entries without that mirror. */
export function preparePackagingReport(source: PackagingReportSource, fillingRows: FillingLineRecord[], entries: ProductionEntry[], machines: Machine[]) {
  const selected = fillingRows.filter(row => source.processTypes.includes(row.processType));
  const links = selected.map(row => row.productionEntryId).filter(Boolean);
  if (new Set(links).size !== links.length) throw new Error('Aynı üretim kaydına bağlı birden fazla dolum satırı var. Rapor almadan önce bağlantıları kontrol edin.');
  const mirrored = new Set(selected.flatMap(row => [row.productionEntryId, `filling-line-${row.id}`].filter(Boolean)));
  const rowIds = new Set(selected.map(row => row.id));
  const fields = new Map<string, FillingLineField>();
  const rows: FillingLineRecord[] = [];
  const quantityMismatches: string[] = [];
  const entriesById = new Map(entries.map(entry => [entry.id, entry]));
  const addField = (key: string, label: string, group?: FillingLineField['group']) => { fields.set(key, { key, label, type: 'number', ...(group ? { group } : {}) }); return key; };
  for (const config of source.configurations) {
    const effective = new Map((['packaging', 'packaging556'].includes(config.processType) ? defaultFillingLineConfiguration(config.processType).fields : []).map(field => [field.key, field]));
    config.fields.forEach(field => effective.set(field.key, field));
    const relevant = selected.filter(row => row.processType === config.processType);
    const prefixed = (field: FillingLineField) => field.key === 'witnessSampleQuantity' ? field.key : `f:${config.processType}:${field.group || 'info'}:${field.key}`;
    relevant.forEach(row => {
      const rowFields = row.fieldsSnapshot || config.legacyFields || [...effective.values()];
      const mirror = entriesById.get(row.productionEntryId || `filling-line-${row.id}`) || entries.find(entry => entry.fillingLineRecordId === row.id);
      if (mirror) {
        const raw = packagingReportSummary(rowFields, [row]);
        const actual = calculateProductionEntryTotals(machines.find(machine => machine.name === mirror.machine), mirror);
        if (raw.aQuality !== actual.production || raw.scrap !== actual.scrap || raw.secondQuality !== actual.bQuality) quantityMismatches.push(row.id);
      }
      const normalizedFields = rowFields.filter(field => !field.computed).map(field => ({ ...field, key: prefixed(field) }));
      normalizedFields.forEach(field => fields.set(field.key, field));
      const values = Object.fromEntries(Object.entries(row.values || {}).filter(([key]) => !rowFields.find(field => field.key === key)?.computed).map(([key, value]) => {
        const field = rowFields.find(field => field.key === key);
        return [field ? prefixed(field) : `f:${config.processType}:unknown:${key}`, value];
      }));
      rows.push({ ...row, id: `f:${row.id}`, processType: source.id, values, fieldsSnapshot: normalizedFields });
    });
  }
  const missingMirrors: string[] = [];
  for (const entry of new Map(entries.map(entry => [entry.id, entry])).values()) {
    if (mirrored.has(entry.id) || (entry.fillingLineRecordId && rowIds.has(entry.fillingLineRecordId))) continue;
    if (!source.machineNames.includes(entry.machine) && !source.departmentNames.includes(entry.department)) continue;
    const machine = machines.find(machine => machine.name === entry.machine);
    if (!entry.metricDefinitionsSnapshot?.length && !machine?.metricDefinitions?.length) throw new Error(`${entry.machine}: geçmiş kaydın metrik tanımları bulunamadı.`);
    const definitions = entry.metricDefinitionsSnapshot || machine!.metricDefinitions;
    const totals = calculateProductionEntryTotals(machine, entry);
    const values: Record<string, string> = {};
    values[addField('direct:production', 'Paketlenen Adet', 'production')] = String(totals.production);
    values[addField('direct:bQuality', 'B Kalite (Toplam)', 'secondQuality')] = String(totals.bQuality);
    const scrapDefs = definitions.filter(def => ['scrap', 'secondary_scrap'].includes(def.role) && !isBQualityMetric(def.name));
    const metricScrap = scrapDefs.reduce((sum, def) => sum + (Number(entry.metrics[def.name]) || 0), 0);
    if (metricScrap === totals.scrap && scrapDefs.length) scrapDefs.forEach(def => { values[addField(`direct:scrap:${def.name}`, def.name, 'scrap')] = String(Number(entry.metrics[def.name]) || 0); });
    else values[addField('direct:scrap', 'Hurda (Toplam)', 'scrap')] = String(totals.scrap);
    const witness = definitions.filter(def => metricIdentity(def.name).startsWith('şahitnumune')).reduce((sum, def) => sum + (Number(entry.metrics[def.name]) || 0), 0);
    values[addField('witnessSampleQuantity', 'Şahit Numune')] = String(witness);
    const date = entry.queryTimestamp && Number.isFinite(Date.parse(entry.queryTimestamp)) ? weeklyDateKey(new Date(entry.queryTimestamp)) : entry.timestamp.slice(0, 10).split('.').reverse().join('-');
    if (entry.fillingLineRecordId || entry.id.startsWith('filling-line-')) missingMirrors.push(entry.id);
    rows.push({ id: `p:${entry.id}`, processType: source.id, date, shift: String(entry.metrics.Vardiya || entry.metrics.Shift || ''), workOrderId: entry.workOrderId || '', workOrderNumber: '', machineName: entry.machine, values, createdAt: entry.queryTimestamp, updatedAt: entry.queryTimestamp, createdBy: entry.operator, updatedBy: entry.operator });
  }
  return { rows, fields: [...fields.values()], missingMirrors, quantityMismatches };
}

/** Midnight boundaries in the factory timezone, including DST changes. */
export function packagingQueryBounds(start: string, end: string) {
  const midnight = (date: string) => {
    const target = Date.parse(`${date}T00:00:00Z`);
    let guess = target;
    for (let index = 0; index < 3; index++) {
      const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Famagusta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(guess)).map(part => [part.type, part.value]));
      const local = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`);
      guess += target - local;
    }
    return new Date(guess).toISOString();
  };
  const next = new Date(`${end}T12:00:00Z`); next.setUTCDate(next.getUTCDate() + 1);
  return { from: midnight(start), to: midnight(next.toISOString().slice(0, 10)) };
}
