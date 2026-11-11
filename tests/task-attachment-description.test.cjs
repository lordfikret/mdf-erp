const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src');
function load(name, overrides = {}) {
  const file = path.join(root, name), m = new Module(file, module); m.paths = module.paths;
  m.require = key => Object.hasOwn(overrides, key) ? overrides[key] : key.startsWith('./') ? load(path.join(path.dirname(name), key) + '.ts', overrides) : require(key);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
  return m.exports;
}
const captions = load('lib/task-attachment-description.ts');
const access = load('lib/task-access.ts');

test('dosya açıklaması sınırlandırılır, eski ekler desteklenir; diğer ekler ve dosya bilgileri korunur', () => {
  const files = [{ id: 'a', name: 'photo.jpg', url: 'url', size: 32 }, { id: 'b', description: 'Diğer' }];
  const next = captions.changeTaskAttachmentDescription(files, 'a', '  Ölçüm\r\nHatalı yüzey  ', '');
  assert.equal(next[0].description, 'Ölçüm\nHatalı yüzey'); assert.equal(next[1], files[1]);
  assert.equal(next[0].url, 'url'); assert.equal(next[0].size, 32); assert.equal(files[0].description, undefined);
  assert.throws(() => captions.normalizeTaskAttachmentDescription('x'.repeat(2001)), /2000/);
  assert.throws(() => captions.normalizeTaskAttachmentDescription({}), /geçersiz/);
  const cleared = captions.changeTaskAttachmentDescription(next, 'a', '', next[0].description);
  assert.equal(cleared[0].description, '');
});
test('eşzamanlı açıklama değişikliği veya silinen dosya ezilmez; aynı kayıt tekrarı yazılmaz', () => {
  const files = [{ id: 'a', description: 'Güncel' }];
  assert.throws(() => captions.changeTaskAttachmentDescription(files, 'a', 'Yeni', 'Eski'), /başka bir işlemde/);
  assert.throws(() => captions.changeTaskAttachmentDescription(files, 'removed', 'Yeni', ''), /kaldırılmış/);
  assert.equal(captions.changeTaskAttachmentDescription(files, 'a', 'Güncel', 'Eski'), files);
});
test('gerçek açıklama kaydı transaction içinde sahipliği kontrol eder ve yalnız ekleri/işlem geçmişini yazar', async () => {
  const source = fs.readFileSync(path.join(root, 'components/task-attachments.tsx'), 'utf8');
  const ast = ts.createSourceFile('attachments.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression; function visit(node) { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'saveDescription') expression = node.initializer.getText(ast); ts.forEachChild(node, visit); } visit(ast);
  let record = { creatorId: 'owner', attachments: [{ id: 'a', description: 'Eski' }, { id: 'new-upload', url: 'keep' }], comments: ['koru'], status: 'Done' };
  const writes = [], lock = { current: false };
  const deps = { ...captions, ...access, currentUser: { id: 'owner', name: 'Sahip' }, canManage: true, hasPermission: () => true, lock, setBusy() {}, toast() {}, db: {}, task: { id: 't' }, taskActivity: (_, action) => ({ action }), doc: (...args) => args.join('/'), collection: (...args) => args.join('/'), runTransaction: async (_, work) => { const pending = []; await work({ get: async () => ({ exists: () => true, data: () => record }), update: (_, patch) => pending.push(patch), set: (_, data) => pending.push(data) }); writes.push(...pending); } };
  const compile = () => Function(...Object.keys(deps), ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(...Object.values(deps));
  assert.equal(await compile()({ id: 'a', name: 'Foto' }, 'Yeni', 'Eski'), true);
  assert.deepEqual(Object.keys(writes[0]), ['attachments']); assert.equal(writes[0].attachments[1].id, 'new-upload');
  assert.equal(writes[1].action, 'Dosya açıklaması düzenlendi');
  writes.length = 0; record = { ...record, creatorId: 'other' };
  assert.equal(await compile()({ id: 'a', name: 'Foto' }, 'Yeni', 'Eski'), false); assert.equal(writes.length, 0);
  record = { ...record, creatorId: 'owner' }; deps.hasPermission = () => false;
  assert.equal(await compile()({ id: 'a', name: 'Foto' }, 'Yeni', 'Eski'), false); assert.equal(writes.length, 0);
});
test('görsel gerçekten küçültülerek yüklenir; PDF aynen kalır; açıklama metadata ile saklanır', async () => {
  const previous = { document: global.document, Image: global.Image };
  const uploads = [], encodes = [];
  let encodedSize = 180 * 1024;
  global.Image = class { naturalWidth = 4032; naturalHeight = 3024; set src(_) { queueMicrotask(() => this.onload()); } };
  global.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ fillRect() {}, drawImage() {} }), toBlob(callback, type, quality) { encodes.push({ width: this.width, height: this.height, quality }); callback(new Blob([new Uint8Array(encodedSize)], { type })); } }) };
  try {
    const uploader = load('lib/task-file-upload.ts', { './firebase/config': { storage: {} }, 'firebase/storage': { ref: (_, key) => key, uploadBytes: async (_, blob) => uploads.push(blob), getDownloadURL: async () => 'https://example.test/photo', deleteObject: async () => {} } });
    const image = new File([new Uint8Array(3 * 1024 * 1024)], 'photo.jpg', { type: 'image/jpeg' });
    const result = await uploader.uploadTaskFile(image, 't', 'Personel', '  Açıklama  ');
    assert.equal(result.description, 'Açıklama'); assert.equal(result.size, encodedSize);
    assert.ok(encodes.every(item => item.width <= 1600 && item.height <= 1600));
    assert.ok(uploads[0].size <= 900 * 1024); assert.ok(uploads[0].size < image.size);
    assert.equal(image.size, 3 * 1024 * 1024);
    const pdf = new File(['%PDF-1.7\nnot-image'], 'rapor.pdf', { type: 'application/pdf' });
    const report = await uploader.uploadTaskFile(pdf, 't', 'Personel', 'Rapor açıklaması');
    assert.equal(uploads[1], pdf); assert.equal(report.description, 'Rapor açıklaması');
    encodedSize = 950 * 1024;
    await assert.rejects(uploader.uploadTaskFile(image, 't', 'Personel'), /küçültülemedi/);
    assert.equal(uploads.length, 2);
  } finally { for (const [key, value] of Object.entries(previous)) value === undefined ? delete global[key] : global[key] = value; }
});
