const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const test = require('node:test');
const cache = new Map();
function load(name) {
  if (cache.has(name)) return cache.get(name);
  const file = path.resolve(__dirname, '../src/lib', name + '.ts'); const compiled = new Module(file, module); compiled.paths = module.paths;
  compiled.require = request => request.startsWith('./') ? load(request.slice(2)) : require(request);
  compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, file);
  cache.set(name, compiled.exports); return compiled.exports;
}
const { completeFillingMachineMetrics: complete, normalizePackagingQualityMetrics: normalize } = load('filling-line-metric-binding');
const { buildFillingProductionMetrics: build } = load('filling-line-production');
const { calculateProductionEntryTotals: totals } = load('production-calculations');
const { defaultFillingLineConfiguration: config } = load('filling-line');
const metric = (name, role, type = 'number', extra = {}) => ({ name, role, type, ...extra });
const legacy = () => ({ id: 'm', name: 'Paketleme 1 (9mm)', department: 'Paketleme Bölümü (9mm)', metricDefinitions: [metric('Vardiya', 'info', 'text'), metric('Fişek Takip No', 'info', 'text'), metric('Lot No', 'info', 'text'), metric('Kovan Uç Formu Deforme', 'scrap'), metric('Kovan Çatlak', 'scrap'), metric('Tırnak İnce', 'scrap'), metric('Kapsül Hatalı Çakılmış', 'scrap'), metric('Minnak', 'scrap'), metric('Fişek Boyu Kısa', 'secondary'), metric('Kovan Çizik', 'secondary'), metric('Çekirdek Çizik', 'secondary'), metric('Kapsül Çizik', 'secondary'), metric('Tırnak Çizik', 'secondary'), metric('Kapsül Laklama Hatası', 'secondary'), metric('Marka Çizik', 'secondary'), metric('Paketleme Adedi', 'primary', 'number', { unitMultiplier: 1000 }), metric('Açıklamalar', 'info', 'textarea')] });
const fields = config('packaging').fields;
test('eksik hurda tanımları eklenir; mevcut isimler ve çarpanlar değişmez', () => {
  const machine = legacy(), before = structuredClone(machine);
  const result = complete(machine, fields);
  assert.deepEqual(machine, before);
  assert.deepEqual(result.metricDefinitions.slice(0, before.metricDefinitions.length), before.metricDefinitions);
  for (const name of ['Çekirdek Hurda', 'Kovan Hurda', 'Full Form', 'Besleme', 'B Kalite', 'Lekeli Ürün', 'Şahit Numune']) assert.ok(result.metricDefinitions.some(metric => metric.name === name), name);
  assert.equal(result.metricDefinitions.filter(metric => metric.name === 'Kovan Yüzeyi Çizik').length, 0);
  assert.deepEqual(complete(result, fields).metricDefinitions, result.metricDefinitions);
});
test('paketleme adedi hata kategorilerine kopyalanmaz; hurda bir kez toplanır', () => {
  const machine = complete(legacy(), fields);
  const values = { packagingQuantity: '4000', caseTipDeformed: '2', coreScrap: '609', caseSurfaceScratch: '43', coreSurfaceScratch: '4', primerDeformed: '23', cartridgeTrackingNo: 'TRACK1', lotNo: 'LOT1' };
  const metrics = build(machine, fields, values, '08:00-16:00');
  assert.equal(metrics['Fişek Boyu Kısa'], 0);
  assert.equal(metrics['Kovan Çatlak'], 0);
  assert.equal(metrics['Çekirdek Hurda'], 609);
  assert.equal(metrics['Kovan Çizik'], 43);
  assert.equal(metrics['Çekirdek Çizik'], 4);
  assert.equal(metrics['Kapsül Çizik'], 23);
  assert.equal(metrics['Fişek Takip No'], 'TRACK1');
  assert.equal(metrics['B Kalite'], 70);
  const summary = totals(machine, { metrics });
  assert.equal(summary.production, 4000); assert.equal(summary.scrap, 611); assert.equal(summary.bQuality, 70);
});
test('5.56 da aynı bağlama yaklaşımını kullanır; başka hat eklenmez', () => {
  const machine = { ...legacy(), name: 'Paketleme 5.56', department: 'Paketleme Bölümü (5.56mm)' };
  const fields556 = config('packaging556').fields;
  const ready = complete(machine, fields556);
  const metrics = build(ready, fields556, { packagingQuantity: '1000', caseCracked: '4', caseSurfaceScratch: '3', primerDeformed: '2' }, 'Y');
  assert.equal(metrics['B Kalite'], 5);
  assert.equal(totals(ready, { metrics }).scrap, 4);
});
test('doğrudan girişte B detayları toplamı otomatik oluşur, ikinci kez sayılmaz', () => {
  const machine = complete(legacy(), fields);
  const metrics = normalize(machine, { 'Paketleme Adedi': 1000, 'Kovan Çizik': 10, 'Kapsül Çizik': 5, 'B Kalite': 0 });
  assert.equal(metrics['B Kalite'], 15);
  assert.equal(totals(machine, { metrics }).bQuality, 15);
  assert.equal(totals(machine, { metrics }).production, 1000);
  assert.deepEqual(normalize(machine, metrics), metrics);
});
test('farklı B toplamı sessizce kabul edilmez; yalnız toplam girişi ve optik korunur', () => {
  const machine = complete(legacy(), fields);
  assert.throws(() => normalize(machine, { 'Kovan Çizik': 10, 'B Kalite': 20 }), /uyuşmuyor/);
  assert.equal(normalize(machine, { 'B Kalite': 20 })['B Kalite'], 20);
  const optical = { ...machine, name: 'Optik', department: 'Optik' }; const metrics = { 'Kovan Çizik': 10, 'B Kalite': 20 };
  assert.strictEqual(normalize(optical, metrics), metrics);
});
test('yapılandırma tanım tamamlama işlemini yetki ve transaction ile korur', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/dolum-hatti-verileri/page.tsx'), 'utf8');
  assert.match(source, /completeFillingMachineMetrics\(machine, next.fields\)/);
  assert.match(source, /changed && !hasPermission\('edit_machine'\)/);
  assert.match(source, /runTransaction\(db/);
});
test('hurda alanı üretim ya da B kalite rolüne bağlanamaz', () => {
  const machine = complete(legacy(), fields);
  const wrong = { ...machine, metricDefinitions: machine.metricDefinitions.map(metric => metric.name === 'Çekirdek Hurda' ? { ...metric, role: 'secondary' } : metric) };
  assert.throws(() => build(wrong, fields, { packagingQuantity: '1000', coreScrap: '5' }, 'X'), /toplam grubu uyumsuz/);
});
