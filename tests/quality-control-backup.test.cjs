const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { createHash } = require('node:crypto');
let driveCalls = [];
function load(relative) {
  const filename = path.resolve(__dirname, '../src', relative);
  const compiled = new Module(filename, module); compiled.paths = module.paths;
  const original = compiled.require.bind(compiled);
  compiled.require = id => id === './quality-control' || id === '@/lib/quality-control' ? load('lib/quality-control.ts')
    : id === '@/lib/quality-control-backup' ? helpers
    : id === '@/lib/firebase/config' ? { app: { options: { projectId: 'test-project' } } }
    : id === '@/lib/google-drive' ? {
      listDriveFolders: async () => [{ id: 'date-folder', name: '2026-10-03' }],
      createDriveFolder: async () => { throw Error('Unexpected new folder'); },
      uploadDriveBackup: async (...args) => { driveCalls.push(args); return { id: 'report-id' }; },
    } : original(id);
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
  return compiled.exports;
}
const helpers = load('lib/quality-control-backup.ts');
const { POST } = load('app/api/quality-control/backup/route.ts');
const { NextRequest } = require('next/server');
const template = { id: 't', name: '9 mm', process: 'Dolum', parameters: [], controlHours: ['09:30'] };
const record = { id: 'record', date: '2026-10-03', templateId: 't', templateName: '9 mm', shift: 'Vardiya 1', measurements: {}, templateSnapshot: template };
const signature = createHash('sha256').update(helpers.qcBackupSnapshot([record])).digest('hex');
const field = value => typeof value === 'string' ? { stringValue: value } : Array.isArray(value) ? { arrayValue: { values: value.map(field) } } : { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, field(v)])) } };
const request = (digest = signature, token = true, date = '2026-10-03') => {
  const form = new FormData(); form.set('date', date); form.set('signature', digest); form.set('pdf', new Blob(['%PDF-1.4\nfixture'], { type: 'application/pdf' }), 'report.pdf');
  return new NextRequest('http://localhost/api/quality-control/backup', { method: 'POST', ...(token ? { headers: { Authorization: 'Bearer caller' } } : {}), body: form });
};
test('report entries keep all shifts and use the saved template, sorted by group', () => {
  const entries = helpers.qcReportEntries([{ ...record, id: 'b', shift: 'Vardiya 2' }, record], []);
  assert.equal(entries.length, 2); assert.equal(entries[0].record.shift, 'Vardiya 1'); assert.deepEqual(entries[1].hours, ['17:30']);
  assert.throws(() => helpers.qcReportEntries([{ ...record, templateSnapshot: undefined }], []));
});
test('snapshot comparison detects content changes and is independent of key/record ordering', () => {
  assert.equal(helpers.qcBackupSnapshot([record]), helpers.qcBackupSnapshot([{ ...record, measurements: {} }]));
  assert.notEqual(helpers.qcBackupSnapshot([record]), helpers.qcBackupSnapshot([{ ...record, paramNotes: { p: 'Değişti' } }]));
  assert.equal(helpers.validQCBackupDate('2026-02-30'), false); assert.equal(helpers.validQCBackupDate('2026-10-03'), true);
  const legacy = { ...record, templateSnapshot: undefined };
  assert.notEqual(helpers.qcBackupSnapshot([legacy], [template]), helpers.qcBackupSnapshot([legacy], [{ ...template, controlHours: ['11:30'] }]));
});
test('backup rejects missing login and invalid dates without calling Drive', async () => {
  assert.equal((await POST(request(signature, false))).status, 401);
  assert.equal((await POST(request(signature, true, '2026-02-30'))).status, 400);
  assert.equal(driveCalls.length, 0);
});
test('backup enforces caller access and rejects stale snapshots before Drive writes', async () => {
  const originalFetch = global.fetch;
  try {
    global.fetch = async () => new Response(null, { status: 403 });
    assert.equal((await POST(request())).status, 403);
    global.fetch = async () => Response.json([{ document: { name: 'documents/record', fields: field(record).mapValue.fields } }]);
    assert.equal((await POST(request('0'.repeat(64)))).status, 409); assert.equal(driveCalls.length, 0);
  } finally { global.fetch = originalFetch; }
});
test('manual backup saves the complete PDF and JSON into the date folder, using caller token', async () => {
  const originalFetch = global.fetch;
  try {
    global.fetch = async (url, options) => { assert.equal(options.headers.Authorization, 'Bearer caller'); assert.deepEqual(JSON.parse(options.body).structuredQuery.where.fieldFilter.value.arrayValue.values, [{ stringValue: '2026-10-03' }, { stringValue: '2026-10-04' }]); return Response.json([{ document: { name: 'documents/record', fields: field(record).mapValue.fields } }]); };
    driveCalls = [];
    const result = await POST(request()); assert.equal(result.status, 200); assert.equal((await result.json()).count, 1);
    assert.equal(driveCalls.length, 2); assert.equal(driveCalls[0][0], 'date-folder');
    assert.equal(JSON.parse(driveCalls[0][3]).records[0].id, 'record'); assert.equal(driveCalls[1][2], 'application/pdf');
  } finally { global.fetch = originalFetch; }
});
test('a second request for the same date cannot write while the first request is active', async () => {
  const originalFetch = global.fetch; let resolveQuery;
  try {
    global.fetch = () => new Promise(resolve => { resolveQuery = resolve; });
    const pending = POST(request());
    while (!resolveQuery) await new Promise(resolve => setImmediate(resolve));
    assert.equal((await POST(request())).status, 409);
    resolveQuery(Response.json([{ document: { name: 'documents/record', fields: field(record).mapValue.fields } }]));
    assert.equal((await pending).status, 200);
  } finally { global.fetch = originalFetch; }
});
