const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
function load(name) {
  const filename = path.resolve(__dirname, '../src/lib', name + '.ts');
  const compiled = new Module(filename, module); compiled.paths = module.paths;
  const original = compiled.require.bind(compiled);
  compiled.require = id => id === './quality-control' ? load('quality-control') : original(id);
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 } }).outputText, filename);
  return compiled.exports;
}
const { expandQCChanges, mergeQCTemplateSnapshot, qcStateAfterChanges, undoQCAutofill } = load('quality-control-autosave');
const { groupQCTemplates, baseControlHours, shiftHours, recordStats, isValueWithinTolerance, mergeMeasurements, normalizeQCRecord } = load('quality-control');
const template = { id: 't', name: '9 mm', process: '', controlHours: ['09:30'], parameters: [{ id: 'p', name: 'Ölçü', tolerance: '10 - 12', equipment: '', machineNo: '' }] };

test('first save expands leaf paths without treating dots as literal field names', () => {
  const changes = { 'measurements.09:30.p.min': '10', 'measurements.09:30.p.max': '11', 'inspectors.09:30': 'Personel' };
  assert.deepEqual(expandQCChanges(changes), { measurements: { '09:30': { p: { min: '10', max: '11' } } }, inspectors: { '09:30': 'Personel' } });
});
test('single update preserves existing template metadata and still replaces arrays and empty maps', () => {
  const saved = { old: true, nested: { old: true, value: 1 }, list: [1, 2], cleared: { old: true } };
  assert.deepEqual(mergeQCTemplateSnapshot(saved, { nested: { value: 2 }, list: [3], cleared: {} }), { old: true, nested: { old: true, value: 2 }, list: [3], cleared: {} });
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol-formlari/giris/page.tsx'), 'utf8');
  assert.match(source, /if \(existing.exists\(\)\) transaction.update\(target, \{ \.\.\.metadata, templateSnapshot: mergeQCTemplateSnapshot\([^\n]+\.\.\.changes \}\);/);
  assert.match(source, /else transaction.set\(target, \{ \.\.\.metadata, \.\.\.expandQCChanges\(changes\) \}/);
});
test('concurrent server measurements remain included in the calculated result', () => {
  const saved = { '09:30': { p: { min: '10', max: '15' } } };
  assert.deepEqual(qcStateAfterChanges(template, ['09:30'], saved, { 'measurements.09:30.p.min': '11' }), { status: 'Tamamlandı', result: 'Uygunsuzluk Var' });
  assert.equal(saved['09:30'].p.min, '10');
  assert.deepEqual(qcStateAfterChanges(template, ['09:30'], undefined, { 'measurements.09:30.p.min': '11' }), { status: 'Taslak', result: 'Eksik' });
});
test('undo restores generated values but preserves later manual changes', () => {
  const saved = { '09:30': { p: { min: '11,2', max: '11,9' } } };
  const history = { p: { previous: { min: '', max: '' }, generated: { min: '11,2', max: '11,8' } } };
  const result = undoQCAutofill(saved, '09:30', history);
  assert.deepEqual(result.measurements['09:30'].p, { min: '', max: '11,9' });
  assert.equal(saved['09:30'].p.min, '11,2');
  assert.deepEqual(Object.keys(result.changes), ['measurements.09:30.p.min']);
});
test('product tree sorts groups and forms using saved order', () => {
  const items = [{ ...template, id: 'a', productGroup: '9 mm', groupOrder: 2, sortOrder: 2 }, { ...template, id: 'b', productGroup: '5.56 mm', groupOrder: 1 }, { ...template, id: 'c', productGroup: '9 mm', groupOrder: 2, sortOrder: 1 }];
  assert.deepEqual(groupQCTemplates(items).map(group => [group.name, group.templates.map(item => item.id)]), [['5.56 mm', ['b']], ['9 mm', ['c', 'a']]]);
});
test('explicit edited control hours survive legacy first-shift filtering', () => {
  const form = { ...template, controlHoursMode: 'explicit', controlHours: ['09:30', '16:15'] };
  assert.deepEqual(baseControlHours(form), ['09:30', '16:15']);
  assert.deepEqual(shiftHours(form, 'Vardiya 2'), ['17:30', '00:15']);
});

test('partial first-save documents never crash statistics or tolerance checks', () => {
  const partial = { '09:30': { p: { min: '11', inspector: 'Personel' } } };
  assert.equal(recordStats(template, ['09:30'], partial).missing, 1);
  assert.equal(isValueWithinTolerance(undefined, '10 - 12'), true);
  assert.equal(isValueWithinTolerance(null, '10 - 12'), true);
  assert.equal(recordStats(template, ['09:30'], { '09:30': { p: { min: 0, max: null } } }).filled, 1);
  assert.deepEqual(mergeMeasurements(template, ['09:30'], partial)['09:30'].p, { min: '11', max: '', inspector: 'Personel' });
  assert.deepEqual(normalizeQCRecord({ measurements: partial }).measurements['09:30'].p, { min: '11', max: '', inspector: 'Personel' });
  assert.deepEqual(normalizeQCRecord({ measurements: { '09:30': { p: { min: 0 } } } }).measurements['09:30'].p, { min: '0', max: '' });
});
