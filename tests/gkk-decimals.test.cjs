const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');

function load(name) {
  const filename = path.resolve(__dirname, '../src/lib', name + '.ts');
  const helper = new Module(filename, module);
  helper.filename = filename;
  helper.paths = module.paths;
  const originalRequire = helper.require.bind(helper);
  helper.require = id => id === './quality-control' ? load('quality-control') : originalRequire(id);
  helper._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename);
  return helper.exports;
}
const { normalizeGkkCriteria, normalizeGkkMeasurements } = load('gkk-decimals');

test('GKK eski ve yeni kriter limitleri noktayla gösterilir, kaynak değişmez', () => {
  const input = [{ name: 'Boy', min: '12,80', max: '13,00', unit: 'mm' }, { name: 'Onay', type: 'boolean', min: '', max: '' }];
  const result = normalizeGkkCriteria(input);
  assert.equal(result[0].min, '12.80');
  assert.equal(result[0].max, '13.00');
  assert.equal(result[0].unit, 'mm');
  assert.equal(input[0].min, '12,80');
  assert.deepEqual(normalizeGkkCriteria(result), result);
});

test('GKK ölçümleri normalleşir; not, kimlik, numune ve onay hücreleri korunur', () => {
  const criteria = [{ name: 'Boy' }, { name: 'Onay', type: 'boolean' }];
  const input = [{ id: 'a,b', numuneNo: 1, Boy: '12,890', Onay: 'RET', notlar: 'Not, açıklama', other: '1,25' }];
  const result = normalizeGkkMeasurements(input, criteria);
  assert.deepEqual(result[0], { ...input[0], Boy: '12.890' });
  assert.equal(input[0].Boy, '12,890');
  assert.deepEqual(normalizeGkkMeasurements(result, criteria), result);
  assert.equal(normalizeGkkMeasurements([{ Boy: '12,' }], criteria)[0].Boy, '12.');
});

test('GKK ekranları yüklemede, girişte ve kayıt aşamasında normalleştirir', () => {
  const root = path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol');
  const template = fs.readFileSync(path.join(root, 'gkk-raporlari/page.tsx'), 'utf8');
  const dialog = fs.readFileSync(path.join(root, 'gkk-takip/gkk-report-form-dialog.tsx'), 'utf8');
  const page = fs.readFileSync(path.join(root, 'gkk-takip/page.tsx'), 'utf8');
  assert.match(template, /normalizeGkkCriteria<DynamicCriteria>/);
  assert.match(template, /field === "min" \|\| field === "max"/);
  assert.match(dialog, /normalizeGkkMeasurements\(savedReport.measurements, activeCriteria\)/);
  assert.match(dialog, /measurements: normalizeGkkMeasurements\(measurements, criteriaList\)/);
  assert.match(dialog, /field !== "notlar"/);
  assert.match(page, /setQuantityKg\(normalizeQCDecimalText\(e.target.value\)\)/);
  assert.doesNotMatch(page, /quantityKg.toLocaleString\('tr-TR'\)/);
});
