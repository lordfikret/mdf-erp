const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
function load(relative) {
  const filename = path.resolve(__dirname, '../src', relative);
  const compiled = new Module(filename, module); compiled.paths = module.paths;
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
  return compiled.exports;
}
const { qcScheduledDate, qcScheduledDates, firestoreBackupValue } = load('lib/quality-control-schedule.ts');
test('daily backup is based on the scheduled Turkey date, independent of retry/host timezone', () => {
  assert.equal(qcScheduledDate('2026-10-06T20:55:00Z'), '2026-10-06');
  assert.equal(qcScheduledDate('2026-10-06T21:05:00Z'), '2026-10-07');
  assert.throws(() => qcScheduledDate('bad'));
  assert.deepEqual(qcScheduledDates('2026-01-01T20:55:00Z'), ['2025-12-31', '2026-01-01']);
});
test('scheduled backup faithfully reads nested legacy Firestore values', () => {
  assert.deepEqual(firestoreBackupValue({ mapValue: { fields: { value: { doubleValue: 3.14 }, note: { stringValue: 'Kontrol' }, photos: { arrayValue: { values: [{ booleanValue: true }, { nullValue: null }] } } } } }), { value: 3.14, note: 'Kontrol', photos: [true, null] });
});
test('all form parameters use one page and all attachments share one photo page', () => {
  const browser = fs.readFileSync(path.resolve(__dirname, '../src/lib/quality-control-pdf.ts'), 'utf8');
  assert.doesNotMatch(browser, /parameters\.slice\(/);
  assert.match(browser, /template\.parameters\.forEach/);
  assert.doesNotMatch(browser, /offset < attachments.length/);
  assert.match(browser, /if \(attachments.length\)/);
  assert.match(browser, /qcPhotoGrid\(attachments.length\)/);
});
test('scheduler checks Google OIDC identity, expected audience and named job, never accepts a plain cron header', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/api/quality-control/scheduled-backup/route.ts'), 'utf8');
  assert.match(source, /verifyIdToken/); assert.match(source, /audience: QC_SCHEDULE_URL/);
  assert.match(source, /claims\?\.email !== QC_SCHEDULE_ACCOUNT/); assert.match(source, /claims.email_verified !== true/);
  assert.match(source, /qcScheduledDates\(scheduleTime\)/);
  assert.match(source, /if \(jobName && jobName !== QC_SCHEDULE_NAME\)/);
  assert.match(source, /get\('x-cloudscheduler-scheduletime'\) \|\| new Date\(\).toISOString\(\)/);
});
test('GKK report photos are saved with the report and appended after the main page', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol/gkk-takip/gkk-report-form-dialog.tsx'), 'utf8');
  assert.match(source, /setPhotos\(savedReport.photos/);
  assert.match(source, /karar,\s+photos/);
  assert.match(source, /if \(photos.length && item\) await appendGkkReportPhotos/);
});
