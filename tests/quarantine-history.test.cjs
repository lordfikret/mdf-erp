const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const test = require('node:test');
const filename = path.resolve(__dirname, '../src/lib/quarantine-history.ts');
const compiled = new Module(filename, module); compiled.paths = module.paths;
compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const { quarantineHistory, changeQuarantineHistory } = compiled.exports;
const admin = { id: 'admin', name: 'Yönetici', role: 'Admin' };
const item = { id: 'q1', status: 'active', entryDate: '2026-10-27', enteredBy: 'Kalite', reason: 'İlk not', approxQuantity: 100, releaseRequest: { status: 'approved', quantity: 50 } };
const now = '2026-10-27T12:00:00Z';

test('yalnızca Admin geçmişi düzenleyebilir, silebilir ve geri alabilir', () => {
  for (const action of [{ action: 'edit', note: 'Not', quantity: 5 }, { action: 'delete' }, { action: 'restore' }]) {
    assert.throws(() => changeQuarantineHistory(item, 'q1-entry', action, { ...admin, role: 'Mühendis' }, now), /yalnızca Admin/);
  }
});

test('eski geçmiş kaydı düzenlenirken ilk hali ve Admin bilgisi korunur', () => {
  const history = changeQuarantineHistory(item, 'q1-entry', { action: 'edit', note: ' Yeni not ', quantity: 80 }, admin, now);
  assert.equal(history[0].note, 'Yeni not');
  assert.equal(history[0].quantity, 80);
  assert.equal(history[0].userName, 'Kalite');
  assert.equal(history[0].timestamp, '2026-10-27');
  assert.equal(history[0].editedBy, 'Yönetici');
  assert.equal(history[0].revisions[0].note, 'İlk not');
  assert.equal(history[0].revisions[0].quantity, 100);
  assert.equal(item.approxQuantity, 100);
  assert.equal(item.releaseRequest.status, 'approved');
});

test('silme geri alınabilir ve tüm satırlar silinince eski satırlar yeniden üretilmez', () => {
  const history = changeQuarantineHistory(item, 'q1-entry', { action: 'delete' }, admin, now);
  const deleted = { ...item, history };
  assert.equal(quarantineHistory(deleted)[0].deletedAt, now);
  assert.equal(history[0].note, 'İlk not');
  const restored = changeQuarantineHistory(deleted, 'q1-entry', { action: 'restore' }, admin, now);
  assert.equal(restored[0].deletedAt, null);
  assert.equal(restored[0].revisions.length, 2);
  assert.throws(() => changeQuarantineHistory(deleted, 'q1-entry', { action: 'edit', note: '', quantity: null }, admin, now), /geri alın/);
});

test('yanlış miktarlar reddedilir ve boş miktar eski miktarı kaldırır', () => {
  for (const quantity of [-1, NaN, Infinity, 1.5]) assert.throws(() => changeQuarantineHistory(item, 'q1-entry', { action: 'edit', note: '', quantity }, admin, now), /tam sayı/);
  const history = changeQuarantineHistory(item, 'q1-entry', { action: 'edit', note: '', quantity: null }, admin, now);
  assert.equal('quantity' in history[0], false);
});

test('eşzamanlı eklenmiş diğer geçmiş hareketleri korunur', () => {
  const history = [...quarantineHistory(item), { id: 'other', action: 'update', timestamp: now, userName: 'Personel', note: 'Yeni hareket' }];
  const result = changeQuarantineHistory({ ...item, history }, 'q1-entry', { action: 'delete' }, admin, now);
  assert.deepEqual(result[1], history[1]);
  assert.equal(history[0].deletedAt, undefined);
});

test('store işlemi Admin kontrolünü veritabanı işleminden önce yapar ve sadece history yazar', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
  const ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'manageQuarantineHistory') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); };
  walk(ast);
  const js = ts.transpileModule('const manage = ' + expression + '; return manage;', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  let transactions = 0; const writes = [];
  const state = { currentUser: { ...admin, role: 'Mühendis' } };
  const manage = Function('React', 'state', 'db', 'runTransaction', 'doc', 'changeQuarantineHistory', js)(
    { useCallback: fn => fn }, state, {}, async (_, callback) => { transactions++; return callback({ get: async () => ({ exists: () => true, data: () => item }), update: (_, value) => writes.push(value) }); }, (_, collection, id) => id, changeQuarantineHistory);
  await assert.rejects(manage('q1', 'q1-entry', { action: 'delete' }), /yalnızca Admin/);
  assert.equal(transactions, 0);
  state.currentUser = admin;
  await manage('q1', 'q1-entry', { action: 'delete' });
  assert.deepEqual(Object.keys(writes[0]), ['history']);
  assert.ok(writes[0].history[0].deletedAt);
});
