const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');

// Run the production helpers without installing a separate TypeScript test runner.
function loadHelper(name) {
  const filename = path.resolve(__dirname, '../src/lib', `${name}.ts`);
  const compiled = new Module(filename, module);
  compiled.filename = filename;
  compiled.paths = module.paths;
  const originalRequire = compiled.require.bind(compiled);
  compiled.require = id => id === './quality-control' ? loadHelper('quality-control') : originalRequire(id);
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
  }).outputText, filename);
  return compiled.exports;
}

const {
  assignQCInspector,
  autofillQCMeasurements,
  automaticMeasurementFromTolerance,
} = loadHelper('quality-control-entry');
const { isValueWithinTolerance, recordStats } = loadHelper('quality-control');
const { undoQCAutofill } = loadHelper('quality-control-autosave');
const { qcProductionContext } = loadHelper('quality-control');
const { normalizeQCRecord, qcRecordsForProductionDate, qcRecordId, normalizeMeasurementValue, isValueWithinTolerance: within } = loadHelper('quality-control');

test('ölçüm ve toleranslar noktayla gösterilir; eski kayıt ve geri alma geçmişi de uyumludur', () => {
  const { normalizeTemplate, normalizeQCDecimalText, templateForRecord } = loadHelper('quality-control');
  assert.equal(normalizeMeasurementValue(' 12,89 '), '12.89');
  assert.equal(normalizeMeasurementValue('12.89'), '12.89');
  assert.equal(normalizeMeasurementValue('12,'), '12.');
  assert.equal(normalizeMeasurementValue('-0,050'), '-0.050');
  assert.equal(normalizeQCDecimalText('12,80 - 13,20'), '12.80 - 13.20');
  assert.equal(normalizeQCDecimalText('12,89 ± 0,10'), '12.89 ± 0.10');
  assert.equal(within('12,89', '12.80 - 13.20'), true);
  assert.equal(within('13.21', '12,80 - 13,20'), false);
  const template = { id: 't', name: 'Form', parameters: [{ id: 'p', tolerance: '12,80 - 13,20', equipment: '' }] };
  assert.equal(normalizeTemplate(template).parameters[0].tolerance, '12.80 - 13.20');
  assert.equal(template.parameters[0].tolerance, '12,80 - 13,20');
  const old = {
    date: '2026-10-12', shift: 'Vardiya 1', templateId: 't', templateSnapshot: template,
    measurements: { '09:30': { p: { min: '12,89', max: '13,00', inspector: 'Personel' } } },
    autoFilled: { '09:30': { p: { previous: { min: '12,90', max: '' }, generated: { min: '12,89', max: '13,00', inspector: 'Personel' } } } },
    paramNotes: { p: 'Not, açıklama' },
  };
  const record = normalizeQCRecord(old);
  assert.equal(record.measurements['09:30'].p.min, '12.89');
  assert.equal(record.measurements['09:30'].p.inspector, 'Personel');
  assert.equal(record.paramNotes.p, 'Not, açıklama');
  assert.equal(templateForRecord(record).parameters[0].tolerance, '12.80 - 13.20');
  const undone = undoQCAutofill(record.measurements, '09:30', record.autoFilled['09:30']);
  assert.equal(undone.measurements['09:30'].p.min, '12.90');
  assert.deepEqual(normalizeQCRecord(record), record);
});

test('legacy third shift moves back one day while new production dates never shift twice', () => {
  const records = [
    { id: 'first', date: '2026-10-09', shift: 'Vardiya 1' },
    { id: 'second', date: '2026-10-09', shift: 'Vardiya 2' },
    { id: 'third', date: '2026-10-10', shift: 'Vardiya 3', measurements: { '01:30': { a: { min: 'REJ', max: 'REJ' } } } },
    { id: 'previous', date: '2026-10-09', shift: 'Vardiya 3' },
  ];
  const day = qcRecordsForProductionDate(records, '2026-10-09');
  assert.deepEqual(day.map(item => item.id), ['first', 'second', 'third']);
  assert.equal(day[2].measurements['01:30'].a.min, 'RED');
  assert.deepEqual(normalizeQCRecord(day[2]), day[2]);
  assert.equal(qcRecordsForProductionDate(records, '2026-10-10').length, 0);
  const modern = { ...records[2], date: '2026-10-09', dateBasis: 'production-day' };
  assert.equal(normalizeQCRecord(modern).date, '2026-10-09');
  assert.equal(normalizeQCRecord({ ...records[2], date: '2027-01-01' }).date, '2026-12-31');
  assert.ok(qcRecordId('t', '2026-10-09', 'Vardiya 3').endsWith('_production'));
});

test('both legacy REJ and new RED remain rejections, and visible values are RED', () => {
  assert.equal(normalizeMeasurementValue('REJ'), 'RED');
  assert.equal(normalizeMeasurementValue('red'), 'RED');
  assert.equal(within('REJ', 'Mastar', true), false);
  assert.equal(within('RED', 'Mastar', true), false);
  assert.equal(within('OK', 'Mastar', true), true);
});

test('production date keeps the next morning on the preceding three-shift day', () => {
  for (const [time, date, shift] of [
    ['2026-10-09T08:00:00+03:00', '2026-10-09', 'Vardiya 1'],
    ['2026-10-09T15:59:59+03:00', '2026-10-09', 'Vardiya 1'],
    ['2026-10-09T16:00:00+03:00', '2026-10-09', 'Vardiya 2'],
    ['2026-10-09T23:59:59+03:00', '2026-10-09', 'Vardiya 2'],
    ['2026-10-10T00:00:00+03:00', '2026-10-09', 'Vardiya 3'],
    ['2026-10-10T07:59:59+03:00', '2026-10-09', 'Vardiya 3'],
    ['2026-10-10T08:00:00+03:00', '2026-10-10', 'Vardiya 1'],
    ['2027-01-01T01:00:00+03:00', '2026-12-31', 'Vardiya 3'],
    ['2026-10-29T07:59:59+02:00', '2026-10-28', 'Vardiya 3'],
    ['2026-10-29T08:00:00+02:00', '2026-10-29', 'Vardiya 1'],
    ['2026-10-29T15:59:59+02:00', '2026-10-29', 'Vardiya 1'],
    ['2026-10-29T16:00:00+02:00', '2026-10-29', 'Vardiya 2'],
    ['2026-10-29T20:16:00+02:00', '2026-10-29', 'Vardiya 2'],
    ['2026-10-29T23:59:59+02:00', '2026-10-29', 'Vardiya 2'],
    ['2026-10-30T00:00:00+02:00', '2026-10-29', 'Vardiya 3'],
    ['2026-10-30T08:00:00+02:00', '2026-10-30', 'Vardiya 1'],
    ['2026-07-01T08:00:00+03:00', '2026-07-01', 'Vardiya 1'],
    ['2026-10-25T00:30:00Z', '2026-10-24', 'Vardiya 3'],
    ['2026-10-25T01:30:00Z', '2026-10-24', 'Vardiya 3'],
  ]) assert.deepEqual(qcProductionContext(new Date(time)), { date, shift });
});

test('undo restores the former measurement actor but preserves a later manual editor', () => {
  const previous = { min: '10', max: '11', inspector: 'İlk Personel' };
  const generated = { min: '10.1', max: '10.9', inspector: 'Yeni Personel' };
  const tracked = { a: { previous, generated } };
  const undone = undoQCAutofill({ '09:30': { a: generated } }, '09:30', tracked);
  assert.equal(undone.measurements['09:30'].a.inspector, 'İlk Personel');
  assert.equal(undone.changes['measurements.09:30.a.inspector'], 'İlk Personel');
  const edited = undoQCAutofill({ '09:30': { a: { ...generated, min: '10.2', inspector: 'Elle Düzenleyen' } } }, '09:30', tracked);
  assert.equal(edited.measurements['09:30'].a.inspector, 'Elle Düzenleyen');
});

test('automatic entry tracks the actor on modified measurements without reassigning rejected values', () => {
  const simple = { parameters: [{ id: 'ok', isMaster: true }, { id: 'red', isMaster: true }] };
  const result = autofillQCMeasurements(simple, { '09:30': { red: { min: 'REJ', max: 'REJ', inspector: 'İlk Personel' } } }, '09:30', 'Yeni Personel');
  assert.equal(result.measurements['09:30'].ok.inspector, 'Yeni Personel');
  assert.equal(result.measurements['09:30'].red.inspector, 'İlk Personel');
});
const parameter = (id, extra = {}) => ({ id, name: id, machineNo: '', tolerance: '', equipment: '', ...extra });
const template = {
  id: 'test', name: 'Test form', process: 'Test', controlHours: ['09:30', '11:30'],
  parameters: [
    parameter('gauge', { isMaster: true }),
    parameter('legacy-gauge', { equipment: 'Mastar' }),
    parameter('numeric', { tolerance: '10 ± 1' }),
  ],
};

test('kontrol eden butonu yalnızca personel adını atar', () => {
  const inspectors = assignQCInspector({ '11:30': 'Diğer Personel' }, '09:30', 'Test Personeli');
  assert.deepEqual(inspectors, { '09:30': 'Test Personeli', '11:30': 'Diğer Personel' });
});

test('başka bir kontrol eden sessizce değiştirilemez', () => {
  assert.throws(
    () => assignQCInspector({ '09:30': 'Diğer Personel' }, '09:30', 'Test Personeli'),
    /başka bir personel/,
  );
  assert.throws(() => assignQCInspector({}, '09:30', '   '), /gerekli/);
  assert.throws(() => assignQCInspector({}, '', 'Test Personeli'), /gerekli/);
});

test('otomatik doldurma mastarları OK yapar ve sayısal değerleri tolerans içinde üretir', () => {
  const result = autofillQCMeasurements(template, {}, '09:30');
  assert.equal(result.confirmedMasters, 2);
  assert.equal(result.generatedMeasurements, 1);
  assert.deepEqual(result.measurements['09:30'].gauge, { min: 'OK', max: 'OK' });
  assert.deepEqual(result.measurements['09:30']['legacy-gauge'], { min: 'OK', max: 'OK' });
  assert.equal(isValueWithinTolerance(result.measurements['09:30'].numeric.min, '10 ± 1'), true);
  assert.equal(isValueWithinTolerance(result.measurements['09:30'].numeric.max, '10 ± 1'), true);
  assert.equal(recordStats(template, ['09:30'], result.measurements).nonconforming, 0);
});

test('aynı tolerans için farklı rastgele girdiler farklı ölçüm üretir', () => {
  const firstRandom = [0.1, 0.2];
  const secondRandom = [0.8, 0.9];
  const first = automaticMeasurementFromTolerance('56,70 - 57,40', undefined, () => firstRandom.shift() ?? 0.1);
  const second = automaticMeasurementFromTolerance('56,70 - 57,40', first, () => secondRandom.shift() ?? 0.9);
  assert.notDeepEqual(second, first);
  assert.equal(isValueWithinTolerance(first.min, '56,70 - 57,40'), true);
  assert.equal(isValueWithinTolerance(first.max, '56,70 - 57,40'), true);
  assert.equal(isValueWithinTolerance(second.min, '56,70 - 57,40'), true);
  assert.equal(isValueWithinTolerance(second.max, '56,70 - 57,40'), true);
});

test('REJ ve tolerans dışı kayıtlar otomatik doldurmada korunur', () => {
  const measurements = {
    '09:30': {
      gauge: { min: 'REJ', max: 'REJ' },
      numeric: { min: '20', max: '21' },
    },
  };
  const result = autofillQCMeasurements(template, measurements, '09:30');
  assert.equal(result.confirmedMasters, 1);
  assert.equal(result.generatedMeasurements, 0);
  assert.equal(result.measurements['09:30'].gauge, measurements['09:30'].gauge);
  assert.equal(result.measurements['09:30'].numeric, measurements['09:30'].numeric);
  assert.equal(recordStats(template, ['09:30'], result.measurements).nonconforming, 3);
});

test('uygun mevcut sayısal ölçüm yeni bir değerle yenilenir', () => {
  const measurements = { '09:30': { numeric: { min: '9,60', max: '10,40' } } };
  const result = autofillQCMeasurements(template, measurements, '09:30');
  assert.equal(result.generatedMeasurements, 1);
  assert.notDeepEqual(result.measurements['09:30'].numeric, measurements['09:30'].numeric);
});

test('tek değerli tolerans aynı kesin değeri verir', () => {
  assert.deepEqual(automaticMeasurementFromTolerance('5,25 - 5,25'), { min: '5.25', max: '5.25' });
});

test('otomatik doldurma mevcut kontrol noktası personel bilgisini kaybetmez', () => {
  const measurements = { '09:30': { numeric: { min: '9,6', max: '10,4', inspector: 'Test Personeli' } } };
  const result = autofillQCMeasurements(template, measurements, '09:30');
  assert.equal(result.measurements['09:30'].numeric.inspector, 'Test Personeli');
});
