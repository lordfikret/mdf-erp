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

const { confirmQCInspection } = loadHelper('quality-control-entry');
const { recordStats } = loadHelper('quality-control');
const parameter = (id, extra = {}) => ({ id, name: id, machineNo: '', tolerance: '', equipment: '', ...extra });
const template = {
  id: 'test', name: 'Test form', process: 'Test', controlHours: ['09:30', '11:30'],
  parameters: [
    parameter('gauge', { isMaster: true }),
    parameter('legacy-gauge', { equipment: 'Mastar' }),
    parameter('numeric', { tolerance: '10 ± 1' }),
  ],
};

test('only blank gauges in the selected hour are confirmed', () => {
  const measurements = { '09:30': { numeric: { min: '', max: '' } }, '11:30': {} };
  const result = confirmQCInspection(template, measurements, {}, '09:30', 'Test Inspector');
  assert.equal(result.confirmedMasters, 2);
  assert.deepEqual(result.measurements['09:30'].gauge, { min: 'OK', max: 'OK' });
  assert.deepEqual(result.measurements['09:30']['legacy-gauge'], { min: 'OK', max: 'OK' });
  assert.deepEqual(result.measurements['09:30'].numeric, { min: '', max: '' });
  assert.deepEqual(result.inspectors, { '09:30': 'Test Inspector' });
  assert.equal(result.measurements['11:30'], measurements['11:30']);
  assert.deepEqual(measurements, { '09:30': { numeric: { min: '', max: '' } }, '11:30': {} });
});

test('existing rejection and out-of-tolerance measurements are never overwritten', () => {
  const measurements = { '09:30': { gauge: { min: 'REJ', max: 'REJ' }, numeric: { min: '20', max: '21' } } };
  const result = confirmQCInspection(template, measurements, {}, '09:30', 'Test Inspector');
  assert.equal(result.confirmedMasters, 1);
  assert.equal(result.measurements['09:30'].gauge, measurements['09:30'].gauge);
  assert.equal(result.measurements['09:30'].numeric, measurements['09:30'].numeric);
  assert.equal(recordStats(template, ['09:30'], result.measurements).nonconforming, 3);
});

test('a partially recorded gauge is not silently replaced', () => {
  const measurements = { '09:30': { gauge: { min: '', max: 'REJ' } } };
  const result = confirmQCInspection(template, measurements, {}, '09:30', 'Test Inspector');
  assert.deepEqual(result.measurements['09:30'].gauge, { min: '', max: 'REJ' });
});

test('repeated confirmation is idempotent', () => {
  const first = confirmQCInspection(template, {}, {}, '09:30', 'Test Inspector');
  const second = confirmQCInspection(template, first.measurements, first.inspectors, '09:30', 'Test Inspector');
  assert.equal(second.confirmedMasters, 0);
  assert.deepEqual(second.measurements, first.measurements);
  assert.deepEqual(second.inspectors, first.inspectors);
});

test('an existing inspector on another hour is preserved', () => {
  const result = confirmQCInspection(template, {}, { '11:30': 'Other Inspector' }, '09:30', 'Test Inspector');
  assert.deepEqual(result.inspectors, { '09:30': 'Test Inspector', '11:30': 'Other Inspector' });
  assert.equal(result.measurements['11:30'], undefined);
});

test('another inspector cannot be silently replaced', () => {
  assert.throws(() => confirmQCInspection(template, {}, { '09:30': 'Other Inspector' }, '09:30', 'Test Inspector'), /başka bir personel/);
});

test('missing identity or hour cannot confirm an inspection', () => {
  assert.throws(() => confirmQCInspection(template, {}, {}, '09:30', '   '), /gerekli/);
  assert.throws(() => confirmQCInspection(template, {}, {}, '', 'Test Inspector'), /gerekli/);
});

test('unmeasured numeric fields remain missing, not compliant measurements', () => {
  const result = confirmQCInspection(template, {}, {}, '09:30', 'Test Inspector');
  const stats = recordStats(template, ['09:30', '11:30'], result.measurements);
  assert.equal(result.measurements['09:30'].numeric, undefined);
  assert.equal(stats.filled, 2);
  assert.equal(stats.missing, 6);
  assert.equal(stats.completionRate, 25);
});
