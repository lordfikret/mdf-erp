// Narrow, explicitly approved repair. Backup is mandatory before any remote write.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.join(root, '.env.local') });
require('dotenv').config({ path: path.join(root, '.env') });
const cache = new Map();
function load(relative) {
  const file = path.resolve(root, relative);
  if (cache.has(file)) return cache.get(file);
  const compiled = new Module(file, module); compiled.filename = file; compiled.paths = module.paths;
  compiled.require = request => request.startsWith('.') ? load(path.resolve(path.dirname(file), request + '.ts')) : require(request);
  compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  cache.set(file, compiled.exports); return compiled.exports;
}
const sdk = require('firebase/firestore');
const { app, db } = load('src/lib/firebase/config.ts');
const ids = [
  'excel-b88e8016913267a48e92fecdc236e8ee9f577416582e0cd5adb624ec99a62969',
  'excel-7641ca3c7b0e2828c569f76e4ab6aee3ae588f373eda4336bd55c1f084a0943a',
  'excel-1fc26e6a7a598556e1392ba717f44885ddc2232f4f12b788647fca33aa0412e3',
  'excel-7cd06376cb0a14f7df396f5af16fdc97612140f45e51980ebf35e0d0a9f8131a',
  'excel-93ace3c0b8bee2f227f8458b87d2e83ee3170222411867b416925c479ea76308',
  'excel-724bc94354b5aa8a1cfc498fb40b6fcab1d41cc6eff393959bb0146cb883e1c8',
  'excel-bc692aa53b02f50b2da6e34e6a257dac2d49c67064fd62902a7a67697a1ede98',
  'excel-fd54a7f0c61ea6542feabf8edc526975ba370f89c75209252e52b1006dcf5d08',
];
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const canonical = value => JSON.stringify(value, function (_, item) { return item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item; });
const snapshot = item => ({ id: item.id, data: item.data() });
async function collect() {
  if (app.options.projectId !== 'retim-takip') throw Error('Unexpected project; stopped.');
  const fillingSnapshots = await Promise.all(ids.map(id => sdk.getDoc(sdk.doc(db, 'fillingLineRecords', id))));
  if (fillingSnapshots.some(item => !item.exists())) throw Error('A selected filling row is missing.');
  const filling = fillingSnapshots.map(snapshot);
  if (filling.some(item => item.data.processType !== 'packaging' || item.data.workOrderNumber !== '260201' || item.data.machineName !== 'Paketleme 1 (9mm)' || item.data.productionEntryId !== `filling-line-${item.id}`)) throw Error('Scope changed; stopped.');
  const orderId = filling[0].data.workOrderId;
  if (filling.some(item => item.data.workOrderId !== orderId)) throw Error('Multiple work orders; stopped.');
  const [productionSnapshots, machineSnapshots, configuration, order] = await Promise.all([
    Promise.all(filling.map(item => sdk.getDoc(sdk.doc(db, 'productionEntries', item.data.productionEntryId)))),
    sdk.getDocs(sdk.collection(db, 'machines')),
    sdk.getDoc(sdk.doc(db, 'fillingLineConfigurations', 'packaging')),
    sdk.getDoc(sdk.doc(db, 'workOrders', orderId)),
  ]);
  if (productionSnapshots.some(item => !item.exists()) || !configuration.exists() || !order.exists()) throw Error('An affected document is missing.');
  const machines = machineSnapshots.docs.map(snapshot);
  const affected = machines.filter(item => item.data.name === 'Paketleme 1 (9mm)');
  if (affected.length !== 1) throw Error('Machine identity is ambiguous.');
  const queries = [...new Set([orderId, order.data().id_custom])].flatMap(key => ['workOrderId', 'workOrderCustomId'].map(field => sdk.query(sdk.collection(db, 'productionEntries'), sdk.where(field, '==', key), sdk.limit(2001))));
  const orderEntries = await Promise.all(queries.map(query => sdk.getDocs(query)));
  if (orderEntries.some(items => items.size > 2000)) throw Error('Work order backup limit exceeded.');
  const unique = new Map(); orderEntries.forEach(items => items.docs.forEach(item => unique.set(item.id, snapshot(item))));
  const { packagingReportSummary, ensurePackagingReportFields } = load('src/lib/filling-line.ts');
  const totals = packagingReportSummary(ensurePackagingReportFields('packaging', configuration.data().fields), filling.map(item => ({ ...item.data, id: item.id })));
  if (totals.aQuality !== 75000 || totals.secondQuality !== 1068 || totals.scrap !== 2031) throw Error('Approved source quantities changed; stopped.');
  return { version: 1, project: app.options.projectId, capturedAt: new Date().toISOString(), repairId: 'packaging-260201-20261029', approvedFillingIds: ids, filling, production: productionSnapshots.map(snapshot), machines, machineId: affected[0].id, configuration: snapshot(configuration), workOrder: snapshot(order), workOrderProduction: [...unique.values()], totals: { production: totals.aQuality, bQuality: totals.secondQuality, scrap: totals.scrap } };
}
async function main() {
  const mode = process.argv[2];
  if (mode === 'backup') {
    const state = await collect();
    const directory = path.join('/Users/fikretimurge/Downloads/MEDEF-ERP-Yedekler', `paketleme-260201-${Date.now()}`);
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const file = path.join(directory, 'before.json');
    const serialized = JSON.stringify(state, null, 2);
    fs.writeFileSync(file, serialized, { flag: 'wx', mode: 0o600 });
    const hash = digest(serialized);
    fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify({ project: state.project, repairId: state.repairId, capturedAt: state.capturedAt, sha256: hash, counts: { filling: state.filling.length, production: state.production.length, workOrderProduction: state.workOrderProduction.length, machines: state.machines.length }, totals: state.totals }, null, 2), { flag: 'wx', mode: 0o600 });
    if (digest(fs.readFileSync(file)) !== hash || JSON.parse(fs.readFileSync(file, 'utf8')).production.length !== 8) throw Error('Backup verification failed.');
    console.log(JSON.stringify({ backup: directory, sha256: hash, workOrderEntries: state.workOrderProduction.length, totals: state.totals }));
    return;
  }
  if (!['plan', 'apply', 'verify'].includes(mode)) throw Error('Supported modes: backup, plan, apply, verify');
  const directory = path.resolve(process.argv[3] || '');
  const serialized = fs.readFileSync(path.join(directory, 'before.json'));
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
  if (digest(serialized) !== manifest.sha256) throw Error('Backup checksum mismatch; stopped.');
  const before = JSON.parse(serialized);
  if (before.project !== 'retim-takip' || before.repairId !== 'packaging-260201-20261029' || canonical(before.approvedFillingIds) !== canonical(ids) || before.filling.length !== 8 || before.production.length !== 8) throw Error('Backup scope mismatch; stopped.');
  const { ensurePackagingReportFields, packagingReportSummary } = load('src/lib/filling-line.ts');
  const { completeFillingMachineMetrics } = load('src/lib/filling-line-metric-binding.ts');
  const { buildFillingProductionMetrics } = load('src/lib/filling-line-production.ts');
  const { calculateProductionEntryTotals, calculateWorkOrderProductionTotals } = load('src/lib/production-calculations.ts');
  const fields = ensurePackagingReportFields('packaging', before.configuration.data.fields);
  const machineBefore = before.machines.find(item => item.id === before.machineId);
  const machine = completeFillingMachineMetrics({ ...machineBefore.data, id: machineBefore.id }, fields);
  const repaired = before.filling.map(item => {
    const old = before.production.find(entry => entry.id === item.data.productionEntryId);
    if (!old) throw Error('Broken backup link.');
    const totals = packagingReportSummary(fields, [{ ...item.data, id: item.id }]);
    const data = { ...old.data, metrics: buildFillingProductionMetrics(machine, fields, item.data.values, item.data.shift), metricDefinitionsSnapshot: machine.metricDefinitions, fillingLineRecordId: item.id, fillingLineTotals: { production: totals.aQuality, bQuality: totals.secondQuality, scrap: totals.scrap } };
    const actual = calculateProductionEntryTotals(machine, { ...data, id: old.id });
    if (actual.production !== totals.aQuality || actual.scrap !== totals.scrap || actual.bQuality !== totals.secondQuality) throw Error('Planned quantities do not reconcile.');
    return { id: old.id, fillingId: item.id, data };
  });
  const replacement = new Map(repaired.map(item => [item.id, item.data]));
  const machines = before.machines.map(item => item.id === before.machineId ? machine : { ...item.data, id: item.id });
  const orderTotals = calculateWorkOrderProductionTotals({ ...before.workOrder.data, id: before.workOrder.id }, before.workOrderProduction.map(item => ({ ...(replacement.get(item.id) || item.data), id: item.id })), machines);
  const expectedTotals = repaired.reduce((sum, item) => { const totals = calculateProductionEntryTotals(machine, { ...item.data, id: item.id }); return { production: sum.production + totals.production, bQuality: sum.bQuality + totals.bQuality, scrap: sum.scrap + totals.scrap }; }, { production: 0, bQuality: 0, scrap: 0 });
  const plan = { backupSha256: manifest.sha256, repairId: before.repairId, productionIds: repaired.map(item => item.id), machineId: machine.id, addedMetrics: machine.metricDefinitions.filter(metric => !machineBefore.data.metricDefinitions.some(old => old.name === metric.name)).map(metric => metric.name), beforeOrderTotals: { produced: before.workOrder.data.produced, scrap: before.workOrder.data.scrap }, afterOrderTotals: orderTotals, repairedTotals: expectedTotals };
  if (mode === 'plan') { console.log(JSON.stringify(plan, null, 2)); return; }
  if (mode === 'apply') {
    if (!process.argv.includes('--approved-eight-record-repair')) throw Error('Explicit repair flag required.');
    const guard = new Map();
    before.filling.forEach(item => guard.set(`fillingLineRecords/${item.id}`, item.data));
    before.workOrderProduction.forEach(item => guard.set(`productionEntries/${item.id}`, item.data));
    guard.set(`machines/${machine.id}`, machineBefore.data);
    const usedMachines = new Set(before.workOrderProduction.map(item => item.data.machine));
    before.machines.filter(item => usedMachines.has(item.data.name)).forEach(item => guard.set(`machines/${item.id}`, item.data));
    guard.set(`fillingLineConfigurations/${before.configuration.id}`, before.configuration.data);
    guard.set(`workOrders/${before.workOrder.id}`, before.workOrder.data);
    const now = new Date().toISOString();
    const repair = { repairId: before.repairId, at: now, backupSha256: manifest.sha256 };
    const planFile = path.join(directory, 'plan.json');
    if (!fs.existsSync(planFile)) fs.writeFileSync(planFile, JSON.stringify(plan, null, 2), { flag: 'wx', mode: 0o600 });
    await sdk.runTransaction(db, async transaction => {
      const guards = [...guard];
      const documents = await Promise.all(guards.map(([name]) => transaction.get(sdk.doc(db, name))));
      documents.forEach((item, index) => { if (!item.exists() || canonical(item.data()) !== canonical(guards[index][1])) throw Error(`Document changed since backup: ${guards[index][0]}. No repair applied.`); });
      transaction.update(sdk.doc(db, 'machines', machine.id), { metricDefinitions: machine.metricDefinitions });
      repaired.forEach(item => {
        transaction.update(sdk.doc(db, 'productionEntries', item.id), { metrics: item.data.metrics, metricDefinitionsSnapshot: item.data.metricDefinitionsSnapshot, fillingLineRecordId: item.fillingId, fillingLineTotals: item.data.fillingLineTotals, reconciliation: repair });
        transaction.update(sdk.doc(db, 'fillingLineRecords', item.fillingId), { syncStatus: 'synced', syncError: '', reconciliation: repair });
      });
      transaction.update(sdk.doc(db, 'workOrders', before.workOrder.id), { ...orderTotals, productionRevision: sdk.increment(1), reconciliation: repair });
    });
    fs.writeFileSync(path.join(directory, 'applied.json'), JSON.stringify({ ...repair, productionCount: repaired.length, plannedTotals: expectedTotals }, null, 2), { flag: 'wx', mode: 0o600 });
    console.log('Applied one transaction: 8 production rows, 8 filling status records, 1 machine definition, 1 work order.');
  }
  const after = await collect();
  const liveMachine = after.machines.find(item => item.id === machine.id);
  let mismatches = 0;
  for (const item of after.production) {
    const expected = replacement.get(item.id);
    const original = before.production.find(old => old.id === item.id);
    const linked = after.filling.find(row => row.id === expected.fillingLineRecordId);
    if (!linked || canonical(item.data.metrics) !== canonical(expected.metrics) || canonical(item.data.fillingLineTotals) !== canonical(expected.fillingLineTotals) || item.data.timestamp !== original.data.timestamp || item.data.queryTimestamp !== original.data.queryTimestamp || item.data.operator !== original.data.operator) mismatches++;
  }
  const actualOrderTotals = calculateWorkOrderProductionTotals({ ...after.workOrder.data, id: after.workOrder.id }, after.workOrderProduction.map(item => ({ ...item.data, id: item.id })), after.machines.map(item => ({ ...item.data, id: item.id })));
  if (Object.entries(actualOrderTotals).some(([key, value]) => canonical(value) !== canonical(after.workOrder.data[key]))) throw Error('Work order totals do not reconcile after repair.');
  if (canonical(liveMachine.data.metricDefinitions) !== canonical(machine.metricDefinitions)) throw Error('Machine definitions do not reconcile.');
  if (mismatches) throw Error(`Post-repair verification failed for ${mismatches} records.`);
  if (after.filling.some(row => canonical(row.data.values) !== canonical(before.filling.find(item => item.id === row.id).data.values))) throw Error('Source filling values changed.');
  const { packagingReportSources, preparePackagingReport } = load('src/lib/packaging-report-sources.ts');
  const { buildQualityWeeklyReport } = load('src/lib/quality-weekly-report.ts');
  const liveMachines = after.machines.map(item => ({ ...item.data, id: item.id }));
  const source = packagingReportSources([{ ...after.configuration.data, processType: 'packaging' }], liveMachines, []).find(source => source.id === 'packaging');
  const prepared = preparePackagingReport(source, after.filling.map(item => ({ ...item.data, id: item.id })), after.production.map(item => ({ ...item.data, id: item.id })), liveMachines);
  const weekly = buildQualityWeeklyReport(prepared.rows, prepared.fields, '2026-10-26', '2026-11-01', { processType: source.id, useDefaultFields: false });
  if (prepared.quantityMismatches.length || prepared.missingMirrors.length || weekly.recordCount !== 8 || weekly.summary.aQuality !== 75000 || weekly.summary.secondQuality !== 1068 || weekly.summary.scrap !== 2031) throw Error('Weekly report still differs from the repaired rows.');
  const result = { repairId: before.repairId, checkedRows: 8, quantityMismatches: 0, weeklyReportQuantityMismatches: 0, totals: expectedTotals, sourceValuesPreserved: true, timestampsAndOperatorPreserved: true, workOrderReconciled: true, verifiedAt: new Date().toISOString() };
  fs.writeFileSync(path.join(directory, 'verification.json'), JSON.stringify(result, null, 2), { mode: 0o600 });
  console.log(JSON.stringify(result));
}
main().catch(error => { console.error(error.code || error.name, error.message); process.exitCode = 1; }).finally(() => sdk.terminate(db));
