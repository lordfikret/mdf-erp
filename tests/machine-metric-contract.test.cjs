const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const test = require('node:test');
function load(name) {
  const filename = path.resolve(__dirname, '../src/lib', name + '.ts');
  const compiled = new Module(filename, module); compiled.paths = module.paths;
  compiled.require = request => request.startsWith('./') ? load(request.slice(2)) : require(request);
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
  return compiled.exports;
}
const { ensureMachineMetricContract: ensure, metricDisplayName } = load('machine-metric-contract');
const { buildFillingProductionMetrics: map } = load('filling-line-production');
const { defaultFillingLineConfiguration, ensurePackagingReportFields } = load('filling-line');
const metric = (name, role, unitMultiplier = 1) => ({ name, role, type: 'number', unitMultiplier });
const machine = definitions => ({ name: 'Paketleme 9mm', department: 'Paketleme Bölümü (9mm)', metricDefinitions: definitions });

test('9mm paketleme B Kalite olmadan kalamaz; diğer metrik ve çarpanlar korunur', () => {
  const original = machine([metric('Üretim Adedi', 'primary', 1000), metric('Hurda', 'scrap', 500)]);
  const before = structuredClone(original); const result = ensure(original);
  assert.deepEqual(original, before);
  assert.equal(result.metricDefinitions.at(-1).name, 'B Kalite');
  assert.equal(result.metricDefinitions.at(-1).role, 'secondary');
  assert.deepEqual(result.metricDefinitions.slice(0, 2), before.metricDefinitions);
  assert.strictEqual(ensure(result), result);
});
test('eski 2. Kalite anahtarı ve çarpanı değişmez; B Kalite adıyla gösterilir', () => {
  const result = ensure(machine([metric('2. Kalite Adedi', 'secondary_scrap', 1000)]));
  assert.equal(result.metricDefinitions.length, 1);
  assert.equal(result.metricDefinitions[0].name, '2. Kalite Adedi');
  assert.equal(result.metricDefinitions[0].unitMultiplier, 1000);
  assert.equal(result.metricDefinitions[0].role, 'secondary');
  assert.equal(metricDisplayName(result.metricDefinitions[0], true), 'B Kalite');
});
test('optik ikincil üretimi B kaliteye dönüştürülmez', () => {
  const optical = { name: 'Optik 1', department: 'Optik', metricDefinitions: [metric('İkincil Üretim', 'secondary', 1000)] };
  assert.strictEqual(ensure(optical), optical);
  assert.equal(metricDisplayName(optical.metricDefinitions[0], false), 'İkincil Üretim');
});
test('paketleme B kalite toplamı hem eski hem yeni tablo yapılandırmasında bulunur', () => {
  for (const process of ['packaging', 'packaging556']) {
    const fields = ensurePackagingReportFields(process, []);
    assert.equal(fields.filter(field => field.key === 'secondQualityTotal').length, 1);
    assert.equal(ensurePackagingReportFields(process, fields).length, fields.length);
  }
});
test('hesaplanan B kalite sütunu makine metriğine tek kez aktarılır', () => {
  const fields = defaultFillingLineConfiguration('packaging').fields;
  const m = ensure(machine([metric('Paketlenen Adet', 'Toplam', 1000), metric('Hurda', 'scrap')]));
  const result = map(m, fields, { packagingQuantity: '1000', shortCartridge: '3', caseSurfaceScratch: '4', caseCracked: '2' }, 'X');
  assert.equal(result['B Kalite'], 7); assert.equal(result.Hurda, 2); assert.equal(result['Paketlenen Adet'], 1000);
});

// Execute the existing direct-entry conversion, not a rewritten approximation.
const entrySource = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/uretim-girisi/page.tsx'), 'utf8');
const loopStart = entrySource.indexOf('for (const def of selectedMachineObject?.metricDefinitions || [])');
const loopEnd = entrySource.indexOf('if (missingFields.length > 0)', loopStart);
assert.ok(loopStart > 0 && loopEnd > loopStart);
const convertDirect = Function('selectedMachineObject', 'metricValues', 'QUANTITY_METRIC_ROLES', `const metrics = {}; let hasQuantityValue = false; const missingFields = [], invalidNumericFields = []; ${entrySource.slice(loopStart, loopEnd)} return { metrics, invalidNumericFields };`);
test('bilinçli birim çarpanı korunur: doğrudan 1 × 1000 ile dolumda 1000 gerçek adet eşittir', () => {
  const m = ensure(machine([metric('Üretim Adedi', 'primary', 1000), metric('Hurda', 'scrap')]));
  const fields = [{ key: 'quantity', label: 'Üretim Adedi', type: 'number', group: 'production' }];
  for (const entered of ['1', '1.000']) {
    const direct = convertDirect(m, { 'Üretim Adedi': entered }, new Set(['primary', 'secondary', 'scrap']));
    assert.deepEqual(direct.invalidNumericFields, []);
    assert.equal(direct.metrics['Üretim Adedi'], 1000);
    assert.equal(map(m, fields, { quantity: '1000' }, 'X')['Üretim Adedi'], direct.metrics['Üretim Adedi']);
  }
});
test('çarpanı 500 olan makinede dolum gerçek adedi ikinci kez çarpılmaz', () => {
  const m = ensure(machine([metric('Üretim Adedi', 'primary', 500)]));
  const direct = convertDirect(m, { 'Üretim Adedi': '2' }, new Set(['primary']));
  assert.equal(direct.metrics['Üretim Adedi'], 1000);
  assert.equal(map(m, [{ key: 'quantity', label: 'Üretim Adedi', type: 'number', group: 'production' }], { quantity: '1.000' }, 'X')['Üretim Adedi'], 1000);
});
