const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const sharp = require('sharp');
const { NextRequest } = require('next/server');
const userAuth = { currentUser: { getIdToken: async () => 'caller-token' } };
function load(relative) {
  const filename = path.resolve(__dirname, '../src', relative);
  const compiled = new Module(filename, module); compiled.paths = module.paths;
  const original = compiled.require.bind(compiled);
  compiled.require = id => ['@/lib/firebase/config', './firebase/config'].includes(id)
    ? { app: { options: { projectId: 'test-project', storageBucket: 'test-bucket' } }, auth: userAuth }
    : ['@/lib/quality-control-report-images', './quality-control-report-images'].includes(id)
      ? load('lib/quality-control-report-images.ts') : original(id);
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
  return compiled.exports;
}
const { POST } = load('app/api/gkk/report-image/route.ts');
const { loadGkkReportPhoto, appendGkkReportPhotos } = load('lib/gkk-report-photos.ts');
const storagePath = 'gkk-reports/item/photo';
const url = `https://firebasestorage.googleapis.com/v0/b/test-bucket/o/${encodeURIComponent(storagePath)}?alt=media&token=download-token`;
const photo = { id: 'photo', name: 'test.png', url, storagePath };
const request = (body = { itemId: 'item', photoId: 'photo', url }, authorized = true) => new NextRequest('http://localhost/api/gkk/report-image', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(authorized ? { Authorization: 'Bearer caller-token' } : {}) }, body: JSON.stringify(body)
});

test('GKK rejects missing login, path traversal, foreign hosts, buckets and item paths before downloading', async () => {
  const original = global.fetch; let calls = 0;
  global.fetch = async () => { calls++; throw Error('unexpected request'); };
  try {
    assert.equal((await POST(request(undefined, false))).status, 401);
    for (const body of [
      { itemId: '../item', photoId: 'photo', url },
      { itemId: 'item', photoId: 'photo', url: 'http://localhost/private' },
      { itemId: 'item', photoId: 'photo', url: url.replace('test-bucket', 'foreign-bucket') },
      { itemId: 'item', photoId: 'other-photo', url },
      { itemId: 'other-item', photoId: 'photo', url },
      { itemId: 'item', photoId: 'photo', url: url.replace('&token=download-token', '') }
    ]) assert.equal((await POST(request(body))).status, 400);
    assert.equal(calls, 0);
  } finally { global.fetch = original; }
});
test('newly uploaded, not-yet-saved photos can be exported only after caller GKK access succeeds', async () => {
  const original = global.fetch; const calls = [];
  const bytes = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#c89668' } }).png().toBuffer();
  global.fetch = async (target, options) => {
    calls.push([target, options]);
    return calls.length === 1 ? Response.json({ fields: {} }) : new Response(bytes, { headers: { 'Content-Type': 'image/png' } });
  };
  try {
    const result = await POST(request());
    assert.equal(result.status, 200);
    assert.match(calls[0][0], /\/documents\/gkkItems\/item$/);
    assert.equal(calls[0][1].headers.Authorization, 'Bearer caller-token');
    assert.equal(calls[1][0], url); assert.equal(calls[1][1].redirect, 'error');
    assert.equal(result.headers.get('content-type'), 'image/jpeg');
    assert.equal(result.headers.get('cache-control'), 'private, no-store');
    const metadata = await sharp(Buffer.from(await result.arrayBuffer())).metadata();
    assert.equal(metadata.width, 1200); assert.equal(metadata.height, 900);
  } finally { global.fetch = original; }
});
test('denied or missing GKK record prevents downloading its photo', async () => {
  const original = global.fetch;
  try {
    for (const status of [403, 404]) {
      let calls = 0;
      global.fetch = async () => { calls++; return new Response(null, { status }); };
      assert.equal((await POST(request())).status, status); assert.equal(calls, 1);
    }
  } finally { global.fetch = original; }
});
test('invalid upstream media produces a controlled error rather than an HTML or broken PDF response', async () => {
  const original = global.fetch; let calls = 0;
  global.fetch = async () => ++calls === 1 ? Response.json({}) : new Response('<html>error</html>', { headers: { 'Content-Type': 'text/html' } });
  try { assert.equal((await POST(request())).status, 502); }
  finally { global.fetch = original; }
});
test('client downloads only through same-origin endpoint with its Firebase token', async () => {
  const original = global.fetch;
  global.fetch = async (target, options) => {
    assert.equal(target, '/api/gkk/report-image');
    assert.equal(options.headers.Authorization, 'Bearer caller-token');
    assert.deepEqual(JSON.parse(options.body), { itemId: 'item', photoId: 'photo', url });
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/jpeg' } });
  };
  try {
    assert.equal((await loadGkkReportPhoto('item', photo)).type, 'image/jpeg');
    await assert.rejects(loadGkkReportPhoto('other', photo), /bu GKK kaydına ait değil/);
  } finally { global.fetch = original; }
});
test('client translates network and permission errors to actionable Turkish messages', async () => {
  const original = global.fetch;
  try {
    global.fetch = async () => { throw new TypeError('Failed to fetch'); };
    await assert.rejects(loadGkkReportPhoto('item', photo), /Bağlantınızı kontrol/);
    global.fetch = async () => Response.json({ error: 'GKK kaydına erişilemiyor.' }, { status: 403 });
    await assert.rejects(loadGkkReportPhoto('item', photo), /GKK kaydına erişilemiyor/);
    const user = userAuth.currentUser; userAuth.currentUser = null;
    try { await assert.rejects(loadGkkReportPhoto('item', photo), /tekrar giriş/); }
    finally { userAuth.currentUser = user; }
  } finally { global.fetch = original; }
});

test('GKK görselleri altışarlı ek sayfalara bölünür ve tuval dışına taşmaz', async () => {
  const originals = { document: global.document, Image: global.Image, fetch: global.fetch, create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  const boxes = []; let images = 0; let pages = 0;
  global.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {}, measureText: text => ({ width: text.length * 9 }), strokeRect: (...box) => boxes.push(box), drawImage() { images++; } }), toDataURL: () => 'data:image/jpeg;base64,AA==' }) };
  global.Image = class { naturalWidth = 1200; naturalHeight = 800; set src(value) { queueMicrotask(() => this.onload()); } };
  global.fetch = async () => new Response(new Uint8Array([1]), { headers: { 'Content-Type': 'image/jpeg' } });
  URL.createObjectURL = () => 'blob:test'; URL.revokeObjectURL = () => {};
  try {
    for (const count of [0, 1, 6, 7, 12, 13, 24]) {
      boxes.length = 0; images = 0; pages = 0;
      const photos = Array.from({ length: count }, () => photo);
      await appendGkkReportPhotos({ addPage() { pages++; }, addImage() {}, internal: { pageSize: { getWidth: () => 595, getHeight: () => 842 } } }, photos, 'Ürün', 'LOT', 'item');
      assert.equal(images, count);
      assert.equal(pages, Math.ceil(count / 6));
      for (const [x, y, width, height] of boxes) { assert.ok(x >= 0 && y >= 0); assert.ok(x + width <= 1190.01); assert.ok(y + height <= 1684.01); }
    }
    const entry = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol/gkk-takip/gkk-report-form-dialog.tsx'), 'utf8');
    assert.doesNotMatch(entry, /En fazla 6 görsel|photos.length \+ selectedFiles.length > 6/);
  } finally { global.document = originals.document; global.Image = originals.Image; global.fetch = originals.fetch; URL.createObjectURL = originals.create; URL.revokeObjectURL = originals.revoke; }
});
