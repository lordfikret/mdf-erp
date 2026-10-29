const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const test = require('node:test');
const cache = new Map();
function load(name) {
  if (cache.has(name)) return cache.get(name);
  const file = path.resolve(__dirname, '../src/lib', name + '.ts');
  const compiled = new Module(file, module); compiled.paths = module.paths;
  compiled.require = name => name.startsWith('./') ? load(name.slice(2)) : require(name);
  compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, file);
  cache.set(name, compiled.exports); return compiled.exports;
}
const { packagingReportSources: discover, preparePackagingReport: prepare, packagingQueryBounds: bounds } = load('packaging-report-sources');
const { buildQualityWeeklyReport: build } = load('quality-weekly-report');
const { defaultFillingLineConfiguration: config } = load('filling-line');
const defs = [{ name: 'Adet', role: 'primary', type: 'number', unitMultiplier: 1000 }, { name: 'Hurda', role: 'scrap', type: 'number' }, { name: 'B Kalite', role: 'secondary', type: 'number' }];
const machines = [{ id: 'm9', name: 'Paketleme 9mm', department: 'Paketleme Bölümü (9mm)', metricDefinitions: defs }, { id: 'm556', name: 'Paketleme 5.56', department: 'Paketleme Bölümü (5.56mm)', metricDefinitions: defs }, { id: 'cap', name: 'Kapsül Paketleme', department: 'Kapsül Paketleme', metricDefinitions: defs }];
const departments = machines.map((machine, index) => ({ id: String(index), name: machine.department, hat: index === 2 ? 'Kapsül Fabrikası' : 'Fişek', sortOrder: index }));
const entry = (id, machine = machines[0], extras = {}) => ({ id, machine: machine.name, department: machine.department, operator: 'Personel', workOrderId: 'w', metrics: { Adet: 1000, Hurda: 5, 'B Kalite': 10 }, timestamp: '29.10.2026 12:00:00', queryTimestamp: '2026-10-29T10:00:00.000Z', ...extras });
const filling = (processType = 'packaging', id = 'row') => ({ id, processType, date: '2026-10-29', shift: '08:00-16:00', values: { packagingQuantity: '1000', shortCartridge: '10', caseCracked: '5' }, productionEntryId: `filling-line-${id}` });
const report = (source, fill, entries) => { const result = prepare(source, fill, entries, machines); return build(result.rows, result.fields, '2026-10-29', '2026-10-29', { processType: source.id, useDefaultFields: false }); };

test('9mm varsayılandır, 5.56 ve kapsül paketleme tanımlardan keşfedilir', () => {
  const sources = discover([], machines, departments);
  assert.equal(sources[0].id, 'packaging');
  assert.ok(sources.some(source => source.id === 'packaging556'));
  assert.ok(sources.some(source => source.label.includes('Kapsül') && source.machineNames.includes('Kapsül Paketleme')));
});
test('yeni paketleme bölümü ve özel dolum tablosu kod değişmeden listeye girer', () => {
  const custom = { ...config('custom-762'), line: '7.62', processName: 'Paketleme', departmentName: 'Paketleme 7.62' };
  const sources = discover([custom], [...machines, { ...machines[0], id: 'new', name: 'Paketleme 7.62 Makine 1', department: custom.departmentName }], [...departments, { id: 'new', name: custom.departmentName, hat: '7.62', sortOrder: 5 }]);
  assert.equal(sources.filter(source => source.departmentNames.includes(custom.departmentName)).length, 1);
  assert.ok(sources.find(source => source.id === custom.processType).machineNames.includes('Paketleme 7.62 Makine 1'));
});
test('dolum satırı ve aynası bir kez sayılır; bağımsız üretim ayrıca eklenir', () => {
  const source = discover([], machines, departments)[0];
  const result = report(source, [filling()], [entry('filling-line-row'), entry('direct'), entry('direct')]);
  assert.equal(result.recordCount, 2);
  assert.equal(result.summary.aQuality, 2000);
  assert.equal(result.summary.secondQuality, 20);
  assert.equal(result.summary.scrap, 10);
});
test('5.56 seçilince 9mm ve kapsül sayılmaz', () => {
  const source = discover([], machines, departments).find(source => source.id === 'packaging556');
  const result = report(source, [filling(), filling('packaging556', '556')], [entry('9'), entry('caps', machines[2]), entry('filling-line-556', machines[1])]);
  assert.equal(result.recordCount, 1); assert.equal(result.summary.aQuality, 1000);
});
test('kapsül doğrudan üretimden raporlanır ve çarpan tekrar uygulanmaz', () => {
  const source = discover([], machines, departments).find(source => source.machineNames.includes('Kapsül Paketleme'));
  const result = report(source, [], [entry('caps', machines[2]), entry('9')]);
  assert.equal(result.recordCount, 1); assert.equal(result.summary.aQuality, 1000);
  assert.equal(result.summary.secondQuality, 10); assert.equal(result.summary.scrap, 5);
});
test('bir aynaya birden fazla dolum bağlantısı varsa sessizce çoğaltılmaz', () => {
  const source = discover([], machines, departments)[0];
  assert.throws(() => prepare(source, [filling(), { ...filling('packaging', 'other'), productionEntryId: 'filling-line-row' }], [], machines), /birden fazla/);
});
test('kaybolan dolum eşinin üretimi tek sayılır ve uyarı olarak bildirilir', () => {
  const source = discover([], machines, departments)[0];
  const result = prepare(source, [], [entry('filling-line-missing')], machines);
  assert.deepEqual(result.missingMirrors, ['filling-line-missing']);
  assert.equal(result.rows.length, 1);
});
test('dolum ile bağlı üretim miktarı farklıysa rapor bu durumu gizlemez', () => {
  const source = discover([], machines, departments)[0];
  const result = prepare(source, [filling()], [entry('filling-line-row', machines[0], { metrics: { Adet: 2000, Hurda: 5, 'B Kalite': 10 } })], machines);
  assert.deepEqual(result.quantityMismatches, ['row']);
  assert.equal(result.rows.length, 1);
});
test('tarih sorgusu KKTC gece yarısını, yaz/kış ve son günü kapsar', () => {
  assert.deepEqual(bounds('2026-10-29', '2026-10-29'), { from: '2026-10-28T22:00:00.000Z', to: '2026-10-29T22:00:00.000Z' });
  assert.deepEqual(bounds('2026-07-01', '2026-07-01'), { from: '2026-06-30T21:00:00.000Z', to: '2026-07-01T21:00:00.000Z' });
});
test('iş emrinde paketleme net adedinden hurda ikinci defa düşülmez', () => {
  const { workOrderDepartmentNet } = load('production-calculations');
  assert.equal(workOrderDepartmentNet('Paketleme Bölümü (9mm)', 1000, 5), 1000);
  assert.equal(workOrderDepartmentNet('Kapsül Paketleme', 1000, 5), 1000);
  assert.equal(workOrderDepartmentNet('Optik', 1000, 100, 20, 10), 930);
  assert.equal(workOrderDepartmentNet('Pres', 1000, 5), 995);
});
test('üst seçim ve önbellek paketleme kapsamına göre ayrılır', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol/haftalik-rapor/page.tsx'), 'utf8');
  assert.match(source, /useState\('packaging'\)/);
  assert.match(source, /id="weekly-source"/);
  assert.match(source, /currentUser\?\.id\}:\$\{sourceId\}:\$\{start\}/);
});
