const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
function load(name) {
  const file = path.resolve(__dirname, '../src/lib', `${name}.ts`);
  const compiled = new Module(file, module); compiled.paths = module.paths;
  const original = compiled.require.bind(compiled);
  compiled.require = id => id.startsWith('./quality-control') ? load(id.slice(2)) : original(id);
  compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  return compiled.exports;
}
const { qcStatistics, validateQCStatisticsDates } = load('quality-control-statistics');
const template = { id: 't', name: '9 mm Form', process: 'Kontrol', parameters: [
  { id: 'a', name: 'Boy', tolerance: '10-11', machineNo: '1', hatNo: 'A', equipment: '' },
  { id: 'b', name: 'Mastar', tolerance: 'Mastar', machineNo: '2', equipment: 'Mastar' },
] };
const record = { id: 'r', templateId: 't', templateName: template.name, inspectors: { '09:30': 'Eski Personel' }, measurements: {
  '09:30': { a: { min: '12', max: '13', inspector: 'Ali' }, b: { min: 'REJ', max: 'REJ', inspector: 'Ayşe' } },
  '11:30': { a: { min: '10.5', max: '11', inspector: 'Ali' }, b: { min: '', max: '', inspector: 'Ayşe' } },
}, attachments: [{ id: 'photo', uploadedBy: 'Ayşe' }, { id: 'photo', uploadedBy: 'Ayşe' }] };

test('Min and Maks failures count once per point and hour, not as two defects', () => {
  const result = qcStatistics([record, record], [template]);
  assert.equal(result.forms, 1); assert.equal(result.checks, 3); assert.equal(result.issues, 2); assert.equal(result.photos, 1);
  assert.deepEqual(result.people.find(item => item.name === 'Ali'), { name: 'Ali', checks: 2, issues: 1, photos: 0 });
  assert.deepEqual(result.people.find(item => item.name === 'Ayşe'), { name: 'Ayşe', checks: 1, issues: 1, photos: 1 });
  assert.equal(result.machines.length, 2);
});
test('snapshot wins over changed templates and legacy names remain explicitly counted', () => {
  const result = qcStatistics([{ ...record, templateSnapshot: template, measurements: { '09:30': { a: { min: '12', max: '' } } } }], [{ ...template, parameters: [] }]);
  assert.equal(result.issues, 1); assert.equal(result.legacyChecks, 1);
  assert.equal(result.people.find(item => item.name === 'Eski Personel').issues, 1);
});
test('missing templates do not pretend controls are compliant, but still count uploader photos', () => {
  const result = qcStatistics([record], []);
  assert.equal(result.checks, 0); assert.equal(result.unresolved, 3); assert.equal(result.photos, 1);
  assert.equal(result.people.find(item => item.name === 'Ayşe').photos, 1);
});
test('date validation rejects reversed, invalid and over-31-day ranges', () => {
  validateQCStatisticsDates('2026-10-01', '2026-10-31');
  for (const dates of [['2026-10-01', '2026-11-01'], ['2026-10-02', '2026-10-01'], ['2026-02-30', '2026-03-01'], ['', '2026-10-01']]) assert.throws(() => validateQCStatisticsDates(...dates));
});
test('statistics query is permission guarded, limited, date filtered and manually loaded', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol-formlari/istatistikler/page.tsx'), 'utf8');
  assert.match(source, /hasPermission\('view_qc_statistics'\)/);
  assert.match(source, /limit\(QC_STATS_RECORD_LIMIT \+ 1\)/);
  assert.match(source, /where\('date', '>=', start\)/); assert.match(source, /where\('date', '<=', shiftQCDate\(end, 1\)\)/);
  assert.match(source, /snapshot.size > QC_STATS_RECORD_LIMIT/);
  assert.doesNotMatch(source, /onSnapshot|attachment.url|fetch\(.*photo/);
  assert.match(source, /QC_STATS_CACHE_MS/);
  const permissions = fs.readFileSync(path.resolve(__dirname, '../src/lib/permissions.ts'), 'utf8');
  assert.match(permissions, /id: 'view_qc_statistics'/);
  const nav = fs.readFileSync(path.resolve(__dirname, '../src/components/main-nav.tsx'), 'utf8');
  assert.match(nav, /istatistikler.*permission: 'view_qc_statistics'/);
});
