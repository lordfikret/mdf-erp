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
  assert.doesNotMatch(component, /expanded &&|Dosyaları Göster|setExpanded/);
  assert.match(component, /compressQCUploadImage/);
  assert.match(component, /type="file" multiple/);
});

test('dosya silme yetki ve onay kontrolü yapar, yalnız seçilen eki kaldırır ve geçmişi korur', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
  const ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'removeQuarantineAttachment') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); };
  walk(ast);
  const js = ts.transpileModule('const remove = ' + expression + '; return remove;', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let allowed = false; let item = { status: 'active', attachments: [attachment, { ...attachment, id: 'other' }] }; const writes = [];
  const deps = { React: { useCallback: fn => fn }, state: { currentUser: { id: 'u', name: 'Kalite' } }, hasPermission: () => allowed, quarantineAttachmentsEditable, quarantineHistory: () => [{ id: 'entry', action: 'entry' }], db: {}, doc: (_, collection, id) => id, runTransaction: async (_, callback) => callback({ get: async () => ({ exists: () => true, data: () => item }), update: (_, value) => writes.push(value) }), createQuarantineHistoryId: () => 'history' };
  const remove = Function(...Object.keys(deps), js)(...Object.values(deps));
  await assert.rejects(remove('item1', 'file1'), /yetkiniz/);
  allowed = true;
  for (const status of ['pending', 'approved']) {
    item.releaseRequest = { status };
    await assert.rejects(remove('item1', 'file1'), /ekleri değiştirilemez/);
  }
  assert.equal(writes.length, 0);
  delete item.releaseRequest;
  await remove('item1', 'file1');
  assert.ok(writes[0].attachments[0].deletedAt);
  assert.equal(writes[0].attachments[0].deletedBy, 'Kalite');
  assert.equal(writes[0].attachments[0].url, attachment.url, 'dosya geri alınabilir kalır');
  assert.equal(writes[0].attachments[1].deletedAt, undefined);
  assert.equal(writes[0].history[0].id, 'entry');
  assert.match(writes[0].history[1].note, /eklerden kaldırıldı/);
  assert.deepEqual(Object.keys(writes[0]).sort(), ['attachments', 'history']);
  item = { ...item, attachments: writes[0].attachments };
  await remove('item1', 'file1');
  assert.equal(writes.length, 1);
});

test('dosyalar butona basmadan görünür; silme yalnızca düzenleme yetkisiyle sunulur', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const filename = path.resolve(__dirname, '../src/components/quarantine-attachments.tsx');
  const compiled = new Module(filename, module); compiled.paths = module.paths;
  const original = compiled.require.bind(compiled);
  let allowed = true;
  let record = { id: 'item1', status: 'active', attachments: [attachment, { ...attachment, id: 'image', name: 'photo.jpg', contentType: 'image/jpeg' }, { ...attachment, id: 'deleted', name: 'removed.pdf', deletedAt: 'now' }] };
  const div = ({ children }) => React.createElement('div', null, children);
  compiled.require = id => {
    if (id === '@/lib/store') return { useStore: () => ({ quarantineItems: [record], hasPermission: () => allowed, currentUser: { id: 'u', name: 'Kalite' } }) };
    if (id === '@/lib/quarantine-attachments') return { quarantineAttachmentsEditable, validateQuarantineFile };
    if (id === '@/lib/firebase/config') return { storage: {} };
    if (id === 'firebase/storage') return {};
    if (id === '@/lib/quality-control-image-upload') return {};
    if (id === '@/components/qc-attachment-timestamp') return { QCAttachmentTimestamp: () => null };
    if (id === '@/components/ui/input') return { Input: props => React.createElement('input', props) };
    if (id === '@/components/ui/button') return { Button: ({ variant, size, ...props }) => React.createElement('button', props) };
    if (id === '@/components/ui/alert-dialog') return { AlertDialog: ({ open, children }) => open ? div({ children }) : null, AlertDialogAction: div, AlertDialogCancel: div, AlertDialogContent: div, AlertDialogDescription: div, AlertDialogFooter: div, AlertDialogHeader: div, AlertDialogTitle: div };
    return original(id);
  };
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
  const render = () => renderToStaticMarkup(React.createElement(compiled.exports.QuarantineAttachments, { item: record, editable: true }));
  const html = render();
  assert.match(html, /report.pdf/);
  assert.match(html, /photo.jpg/);
  assert.match(html, /<img/);
  assert.match(html, /dosyasını sil/);
  assert.doesNotMatch(html, /Dosyaları Göster|removed.pdf/);
  allowed = false; assert.doesNotMatch(render(), /dosyasını sil|type="file"/);
  allowed = true; record = { ...record, releaseRequest: { status: 'approved' } };
  assert.doesNotMatch(render(), /dosyasını sil|type="file"/);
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
