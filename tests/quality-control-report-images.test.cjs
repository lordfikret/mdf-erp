const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
function load(relative, config = false) {
  const filename = path.resolve(__dirname, '../src', relative);
  const compiled = new Module(filename, module); compiled.paths = module.paths;
  const original = compiled.require.bind(compiled);
  compiled.require = id => id === '@/lib/firebase/config' ? { app: { options: { projectId: 'test-project', storageBucket: 'test-bucket' } } } : id === '@/lib/quality-control-report-images' ? load('lib/quality-control-report-images.ts') : original(id);
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
  return compiled.exports;
}
const { qcReportStorageUrl, readQCReportImage, QC_REPORT_IMAGE_LIMIT, QC_REPORT_PHOTO_FRAME, qcReportImageSize } = load('lib/quality-control-report-images.ts');
const { POST } = load('app/api/quality-control/report-image/route.ts');
const { NextRequest } = require('next/server');
const storagePath = 'quality-control/record/attachment';
const validUrl = `https://firebasestorage.googleapis.com/v0/b/test-bucket/o/${encodeURIComponent(storagePath)}?alt=media&token=download-token`;
const request = (body = {}, authorized = true) => new NextRequest('http://localhost/api/quality-control/report-image', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(authorized ? { Authorization: 'Bearer test-caller-token' } : {}) }, body: JSON.stringify(body) });

test('report image sources are limited to the expected signed attachment, not arbitrary servers', () => {
  assert.equal(qcReportStorageUrl(validUrl, 'test-bucket', storagePath), validUrl);
  for (const url of ['http://localhost/secret', 'https://example.com/picture.png', validUrl.replace('test-bucket', 'other-bucket'), validUrl.replace('&token=download-token', ''), validUrl.replace(encodeURIComponent(storagePath), encodeURIComponent('other-private-file'))]) assert.equal(qcReportStorageUrl(url, 'test-bucket', storagePath), null);
});
test('image downloading validates MIME type and size and handles empty/broken responses', async () => {
  const blob = await readQCReportImage(new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } }));
  assert.equal(blob.type, 'image/png'); assert.equal(blob.size, 3);
  await assert.rejects(readQCReportImage(new Response('<html>error</html>', { headers: { 'Content-Type': 'text/html' } })));
  await assert.rejects(readQCReportImage(new Response(null, { status: 403 })));
  await assert.rejects(readQCReportImage(new Response(new Uint8Array([1]), { headers: { 'Content-Type': 'image/png', 'Content-Length': String(QC_REPORT_IMAGE_LIMIT + 1) } })));
});
test('photo geometry is fixed for both full and partial attachment sheets', () => {
  assert.deepEqual(QC_REPORT_PHOTO_FRAME, { width: 500, height: 240, perPage: 4, sheetHeight: 770 });
  assert.deepEqual(qcReportImageSize(350, 700), { width: 120, height: 240 });
  assert.deepEqual(qcReportImageSize(700, 350), { width: 478, height: 239 });
  assert.throws(() => qcReportImageSize(0, 100));
});
test('unauthenticated and invalid identifiers are rejected before accessing Firestore', async () => {
  assert.equal((await POST(request({}, false))).status, 401);
  assert.equal((await POST(request({ recordId: '../other', attachmentId: 'attachment' }))).status, 400);
});
test('the caller token checks record access; only its stored attachment is downloaded', async () => {
  const originalFetch = global.fetch; const calls = [];
  global.fetch = async (url, options) => {
    calls.push([url, options]);
    if (calls.length === 1) return Response.json({ fields: { attachments: { arrayValue: { values: [{ mapValue: { fields: { id: { stringValue: 'attachment' }, storagePath: { stringValue: storagePath }, url: { stringValue: validUrl } } } }] } } } });
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } });
  };
  try {
    const response = await POST(request({ recordId: 'record', attachmentId: 'attachment' }));
    assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(calls[0][1].headers.Authorization, 'Bearer test-caller-token');
    assert.equal(calls[1][0], validUrl); assert.equal(calls[1][1].redirect, 'error');
  } finally { global.fetch = originalFetch; }
});
test('denied Firestore access does not download any attachment', async () => {
  const originalFetch = global.fetch; let calls = 0;
  global.fetch = async () => { calls++; return new Response(null, { status: 403 }); };
  try { assert.equal((await POST(request({ recordId: 'record', attachmentId: 'attachment' }))).status, 403); assert.equal(calls, 1); }
  finally { global.fetch = originalFetch; }
});
