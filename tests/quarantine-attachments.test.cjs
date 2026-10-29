const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const test = require('node:test');
function load(name) {
  const file = path.resolve(__dirname, '../src/lib', name + '.ts');
  const compiled = new Module(file, module); compiled.paths = module.paths;
  compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  return compiled.exports;
}
const { validateQuarantineFile, validateQuarantineAttachment, quarantineAttachmentsEditable } = load('quarantine-attachments');
const { quarantineLabelPageStyle, fitQuarantineLabel } = load('quarantine-label');
const attachment = { id: 'file1', name: 'report.pdf', storagePath: 'quarantine/item1/file1', contentType: 'application/pdf', size: 1200, url: 'https://firebasestorage.googleapis.com/v0/b/test-bucket/o/quarantine%2Fitem1%2Ffile1?alt=media&token=test' };
test('PDF imzası, dosya türü ve boyut sınırları kontrol edilir', async () => {
  const blob = new Blob(['%PDF-1.7 test'], { type: 'application/pdf' });
  await validateQuarantineFile({ name: 'report.pdf', type: blob.type, size: blob.size, slice: blob.slice.bind(blob) });
  await assert.rejects(validateQuarantineFile({ name: 'fake.pdf', type: 'application/pdf', size: 5, slice: () => new Blob(['HTML!']) }), /Geçerli bir PDF/);
  for (const file of [{ type: 'image/svg+xml', size: 10 }, { type: 'application/pdf', size: 11 * 1024 * 1024 }, { type: 'image/png', size: 0 }]) await assert.rejects(validateQuarantineFile({ name: 'file', ...file }), /10 MB/);
});
test('dosya başka karantinaya, sunucuya veya depoya yönlendirilemez', () => {
  validateQuarantineAttachment('item1', attachment, 'test-bucket');
  for (const changes of [{ storagePath: 'quarantine/other/file1' }, { url: 'https://example.com/report.pdf' }, { contentType: 'text/html' }, { size: Infinity }, { url: attachment.url.replace('test-bucket', 'other') }]) assert.throws(() => validateQuarantineAttachment('item1', { ...attachment, ...changes }, 'test-bucket'));
});
test('onaya gönderilen, tamamlanan veya silinen kaydın ekleri değişmez', () => {
  assert.equal(quarantineAttachmentsEditable({ status: 'active' }), true);
  for (const item of [{ status: 'released' }, { status: 'active', deletedAt: 'now' }, { status: 'active', releaseRequest: { status: 'pending' } }, { status: 'active', releaseRequest: { status: 'approved' } }]) assert.equal(quarantineAttachmentsEditable(item), false);
});
test('etiketin fiziksel sayfa ölçüleri tam verilir ve metin taşarsa küçülür', () => {
  assert.match(quarantineLabelPageStyle(70, 100), /size:70mm 100mm;margin:0/);
  assert.match(quarantineLabelPageStyle(100, 70), /width:100mm;height:70mm/);
  assert.throws(() => quarantineLabelPageStyle(NaN, 100), /geçersiz/);
  const original = global.getComputedStyle;
  let font = 12;
  global.getComputedStyle = () => ({ paddingTop: '10', paddingBottom: '10' });
  try {
    const content = { get scrollHeight() { return font * 25; }, scrollWidth: 100 };
    fitQuarantineLabel({ querySelector: () => content, clientWidth: 200, clientHeight: 200, style: { setProperty: (_, value) => { font = parseFloat(value); } } });
    assert.ok(font < 12 && font >= 2);
    assert.ok(content.scrollHeight <= 180);
  } finally { global.getComputedStyle = original; }
});

test('ekler kayıt menüsünden ve çıkış onay ekranından açılır, sebep metni kesilmez', () => {
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/karantina/page.tsx'), 'utf8');
  assert.match(page, /setFilesOpen\(true\)/);
  assert.match(page, /<QuarantineAttachments item=\{item\} editable/);
  assert.match(page, /<QuarantineAttachments item=\{item\} \/>/);
  assert.doesNotMatch(page, /line-clamp-3|line-clamp-4/);
  assert.match(page, /70×100 mm/);
  assert.match(page, /Sayfaya Sığdır/);
  const component = fs.readFileSync(path.resolve(__dirname, '../src/components/quarantine-attachments.tsx'), 'utf8');
  assert.match(component, /expanded &&/);
  assert.match(component, /compressQCUploadImage/);
  assert.match(component, /type="file" multiple/);
});

test('karantina ekleri yetki ve işlem kontrolüyle atomik kaydedilir', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
  const ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'addQuarantineAttachment') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); };
  walk(ast);
  const js = ts.transpileModule('const add = ' + expression + '; return add;', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let allowed = false; let item = { status: 'active' }; const writes = [];
  const deps = { React: { useCallback: fn => fn }, state: { currentUser: { id: 'u', name: 'Kalite' } }, hasPermission: () => allowed, validateQuarantineAttachment, quarantineAttachmentsEditable, storage: { app: { options: { storageBucket: 'test-bucket' } } }, db: {}, doc: (_, collection, id) => id, runTransaction: async (_, callback) => callback({ get: async () => ({ exists: () => true, data: () => item }), update: (_, value) => writes.push(value) }), arrayUnion: value => [value], createQuarantineHistoryId: () => 'history' };
  deps.quarantineHistory = () => [{ id: 'entry', action: 'entry' }];
  const add = Function(...Object.keys(deps), js)(...Object.values(deps));
  await assert.rejects(add('item1', attachment), /yetkiniz/);
  allowed = true;
  item = { status: 'active', releaseRequest: { status: 'pending' } };
  await assert.rejects(add('item1', attachment), /ekleri değiştirilemez/);
  assert.equal(writes.length, 0);
  item = { status: 'active' };
  await add('item1', { ...attachment, uploadedBy: 'Sahte isim' });
  assert.equal(writes[0].attachments[0].uploadedBy, 'Kalite');
  assert.equal(writes[0].history[0].action, 'entry');
  assert.equal(writes[0].history[1].action, 'update');
  assert.deepEqual(Object.keys(writes[0]).sort(), ['attachments', 'history']);
});
