const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const test = require('node:test');
const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
const ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let expression;
const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'updateQuarantineItem') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); };
walk(ast);
const js = ts.transpileModule('const update = ' + expression + '; return update;', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
const snapshot = (id, data) => ({ id, data: () => data, exists: () => !!data });

function setup(matches, item = { quarantineCode: 'QA6102701', status: 'active' }, reservation = null) {
  const writes = [];
  const deps = {
    React: { useCallback: fn => fn }, state: { currentUser: { id: 'u', name: 'Kalite' } },
    hasPermission: () => true, db: {}, collection: (...args) => args,
    where: () => ({}), limit: count => ({ count }), query: (...args) => args,
    getDocs: async query => ({ docs: matches.slice(0, query.find(value => value?.count)?.count) }),
    doc: (...args) => args[args.length - 1],
    runTransaction: async (_, callback) => callback({
      get: async id => snapshot(id, id === 'item-1' ? item : reservation),
      update: (id, data) => writes.push({ id, data }), set: (id, data) => writes.push({ id, data }),
    }),
    removeUndefinedFields: value => value, arrayUnion: value => [value], createQuarantineHistoryId: () => 'history',
  };
  return { writes, update: Function(...Object.keys(deps), js)(...Object.values(deps)) };
}

test('kendi kodu ve rezervasyonu mevcutken ürün düzenlenir ve geçmiş eklenir', async () => {
  const { update, writes } = setup([
    snapshot('_code_QA6102701', { recordType: 'quarantineCodeReservation', itemId: 'item-1' }),
    snapshot('item-1', { quarantineCode: 'QA6102701' }),
  ]);
  await update('item-1', { quarantineCode: ' qa6102701 ', reason: 'Yeni açıklama' });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].data.quarantineCode, 'QA6102701');
  assert.equal(writes[0].data.reason, 'Yeni açıklama');
  assert.equal(writes[0].data.history[0].action, 'update');
});

test('kendi iki eşleşmesinden sonra gelen gerçek mükerrer ürün engellenir', async () => {
  const { update, writes } = setup([
    snapshot('_code_QA6102701', { recordType: 'quarantineCodeReservation', itemId: 'item-1' }),
    snapshot('item-1', {}), snapshot('item-2', { quarantineCode: 'QA6102701' }),
  ]);
  await assert.rejects(update('item-1', { quarantineCode: 'QA6102701' }), /başka bir kayıtta/);
  assert.equal(writes.length, 0);
});

test('başka ürüne ait veya sahibi belirsiz rezervasyon engellenir', async () => {
  for (const owner of ['item-2', undefined]) {
    const { update, writes } = setup([snapshot('_code_OTHER', { recordType: 'quarantineCodeReservation', itemId: owner })]);
    await assert.rejects(update('item-1', { quarantineCode: 'OTHER' }), /başka bir kayıtta/);
    assert.equal(writes.length, 0);
  }
});

test('boş kod ve çıkış onayı bekleyen ürün korumaları devam eder', async () => {
  const blank = setup([]);
  await assert.rejects(blank.update('item-1', { quarantineCode: ' ' }), /boş bırakılamaz/);
  for (const status of ['pending', 'approved']) {
    const { update, writes } = setup([], { status: 'active', releaseRequest: { status } });
    await assert.rejects(update('item-1', { reason: 'Not' }), /çıkış talebi/);
    assert.equal(writes.length, 0);
  }
});

test('kod değiştiğinde işlem içindeki rezervasyon kontrolü de korunur', async () => {
  const { update, writes } = setup([], undefined, { itemId: 'item-2' });
  await assert.rejects(update('item-1', { quarantineCode: 'NEW' }), /daha önce kullanılmış/);
  assert.equal(writes.length, 0);
});
