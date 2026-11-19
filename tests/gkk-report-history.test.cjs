const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function load(name) {
  const file = path.resolve(__dirname, '../src/lib', name + '.ts');
  const compiled = new Module(file, module);
  compiled.paths = module.paths;
  compiled.require = request => request.startsWith('./') ? load(request.slice(2)) : require(request);
  compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, file);
  return compiled.exports;
}

const { snapshotGkkReportTemplate, gkkProductHistoryPatch, resolveGkkReportProduct, resolveGkkReportTemplate, editGkkReportCriteria } = load('gkk-report-criteria');
const metric = (name, max = '13.00') => ({ name, min: '12,00', max, unit: 'mm', type: 'numeric' });
const original = { id: 'p1', name: 'Eski ad', code: '01', template: { criteriaList: [metric('Ölçü A')], docNo: 'D-01', sketch: 'örnek' } };

test('ad ve şablon güncellemesi geçmiş adı ve şablonu korur, yeni kayıt güncel şablonu alır', () => {
  const untouched = structuredClone(original);
  const changed = { name: 'Yeni ad', template: { criteriaList: [metric('Ölçü B', '14.00')], docNo: 'D-02' } };
  const frozen = snapshotGkkReportTemplate(original.template);
  const patch = gkkProductHistoryPatch(original, changed);
  const updated = { ...original, ...changed, ...patch };
  assert.deepEqual(original, untouched);
  assert.deepEqual(patch.previousNames, ['Eski ad']);
  assert.equal(Object.hasOwn(patch.legacyReportTemplate, 'sketch'), false);
  assert.equal(resolveGkkReportProduct({ product: 'Eski ad' }, [updated]).id, 'p1');
  assert.deepEqual(resolveGkkReportTemplate({}, updated), frozen);
  const savedItem = { product: 'Eski ad', reportProductId: 'p1', reportTemplateSnapshot: frozen };
  assert.equal(resolveGkkReportProduct(savedItem, [updated]).id, 'p1');
  assert.equal(savedItem.product, 'Eski ad');
  assert.deepEqual(resolveGkkReportTemplate(savedItem, updated), frozen);
  assert.equal(resolveGkkReportTemplate({ reportTemplateSnapshot: snapshotGkkReportTemplate(updated.template) }, updated).criteriaList[0].name, 'Ölçü B');
  assert.deepEqual(gkkProductHistoryPatch(updated, { template: { criteriaList: [] } }), {});
  assert.deepEqual(gkkProductHistoryPatch(original, { groupId: 'g1' }), {});
});

test('kayıtlı ölçüler ve bilerek boş bırakılan alanlar şablonla ezilmez', () => {
  const product = { ...original, template: { criteriaList: [metric('Güncel')], docNo: 'Son Doküman' } };
  const item = { reportTemplateSnapshot: snapshotGkkReportTemplate(original.template), report: { criteriaList: [metric('Rapora özel')], docNo: '' } };
  assert.equal(resolveGkkReportTemplate(item, product).docNo, '');
  assert.equal(resolveGkkReportTemplate(item, product).criteriaList[0].name, 'Rapora özel');
  assert.deepEqual(resolveGkkReportTemplate({ report: { criteriaList: [] } }, product).criteriaList, []);
  const legacy = { report: { measurements: [{ id: 's1', numuneNo: 1, notlar: 'not', 'Rapora özel': '12.25', 'Görsel kontrol': 'RET' }] } };
  assert.deepEqual(resolveGkkReportTemplate(legacy, product).criteriaList.map(row => [row.name, row.type, row.min]), [['Rapora özel', 'numeric', ''], ['Görsel kontrol', 'boolean', '']]);
});

test('aynı raporda ad, tolerans ve konum düzenlenir; ölçüm, numune ve not korunur', () => {
  const source = [metric('A'), metric('B'), metric('Kaldırılan')];
  const rows = [{ id: 'sample', numuneNo: 1, notlar: 'Korunacak', A: '12.1', B: '12.3', Kaldırılan: '12.4' }];
  const draft = [{ ...source[1], originalName: 'B', name: 'B yeni', min: '12,05' }, { ...source[0], originalName: 'A' }, metric('Ek Parametre')];
  const next = editGkkReportCriteria(draft, source, rows);
  assert.deepEqual(next.criteriaList.map(row => row.name), ['B yeni', 'A', 'Ek Parametre']);
  assert.equal(next.criteriaList[0].min, '12.05');
  assert.deepEqual(next.measurements[0], { id: 'sample', numuneNo: 1, notlar: 'Korunacak', A: '12.1', 'B yeni': '12.3', Kaldırılan: '12.4' });
  assert.equal(rows[0].B, '12.3');
  assert.throws(() => editGkkReportCriteria([{ ...source[0], name: 'notlar' }], source, rows), /geçerli bir ad/);
  assert.throws(() => editGkkReportCriteria([metric('A'), metric('a')], source, rows), /birden fazla/);
  assert.throws(() => editGkkReportCriteria([metric('A', '11.00')], source, rows), /tolerans/);
  assert.throws(() => editGkkReportCriteria([{ ...source[0], originalName: 'A', type: 'boolean' }], source, rows), /türü değiştirilemez/);
  assert.throws(() => editGkkReportCriteria([{ ...source[0], originalName: 'A', name: 'Kaldırılan' }], source, rows), /daha önce ölçüm/);
});

test('rapor içindeki düzenleme otomatik kayıtla yalnız ilgili GKK raporuna yazılır', () => {
  const store = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
  const dialog = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol/gkk-takip/gkk-report-form-dialog.tsx'), 'utf8');
  assert.match(store, /reportTemplateSnapshot: snapshotGkkReportTemplate\(selectedProduct\?\.template\)/);
  assert.match(store, /transaction\.update\(target, removeUndefinedFields\(\{ \.\.\.data, \.\.\.gkkProductHistoryPatch\(product, data\)/);
  assert.match(dialog, /resolveGkkReportTemplate\(item, matchedProduct\)/);
  assert.match(dialog, /Parametreleri Düzenle/);
  assert.match(dialog, /editGkkReportCriteria\(criteriaDraft, criteriaList, measurements\)/);
  assert.match(dialog, /updateGkkItem\(id, \{ report \}\)/);
  assert.doesNotMatch(dialog, /updateGkkProduct\(/);
});
