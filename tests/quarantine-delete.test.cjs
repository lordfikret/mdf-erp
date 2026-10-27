const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const test = require('node:test');
const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
const ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let expression;
const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'deleteQuarantineItem') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); };
walk(ast);
const js = ts.transpileModule('const remove = ' + expression + '; return remove;', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
function setup(role = 'Admin', item = { status: 'active', approxQuantity: 100, history: [{ id: 'entry', action: 'entry' }] }) {
  const writes = []; let transactions = 0;
  const remove = Function('React', 'state', 'db', 'runTransaction', 'doc', 'quarantineHistory', 'createQuarantineHistoryId', js)(
    { useCallback: fn => fn }, { currentUser: { role, id: 'admin', name: 'Admin' } }, {}, async (_, callback) => { transactions++; return callback({ get: async () => ({ exists: () => !!item, data: () => item }), update: (_, value) => writes.push(value) }); }, (_, collection, id) => id, value => value.history || [], () => 'deleted-event');
  return { remove, writes, transactions: () => transactions };
}
test('yalnızca Admin aktif ürün silebilir; geçmiş, miktar ve kod rezervasyonu korunur', async () => {
  const forbidden = setup('Mühendis');
  await assert.rejects(forbidden.remove('item'), /yalnızca Admin/);
  assert.equal(forbidden.transactions(), 0);
  const allowed = setup(); await allowed.remove('item');
  assert.ok(allowed.writes[0].deletedAt);
  assert.equal(allowed.writes[0].deletedById, 'admin');
  assert.equal(allowed.writes[0].history[0].id, 'entry');
  assert.equal(allowed.writes[0].history[1].action, 'deleted');
  assert.equal(allowed.writes[0].history[1].quantity, 100);
  assert.equal('approxQuantity' in allowed.writes[0], false);
  assert.equal('status' in allowed.writes[0], false);
  assert.doesNotMatch(expression, /deleteItem|transaction.delete/);
});
test('çıkış onayı ve tamamlanan ürün kayıtları silinemez', async () => {
  for (const item of [{ status: 'released' }, { status: 'active', releaseRequest: { status: 'pending' } }, { status: 'active', releaseRequest: { status: 'approved' } }]) {
    const { remove, writes } = setup('Admin', item);
    await assert.rejects(remove('item'), /aktif|çıkış talebi/);
    assert.equal(writes.length, 0);
  }
});
test('tekrar silme ikinci hareket üretmez ve aktif listede silinen ürün gizlenir', async () => {
  const { remove, writes } = setup('Admin', { status: 'active', deletedAt: '2026-10-27' });
  await remove('item'); assert.equal(writes.length, 0);
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/karantina/page.tsx'), 'utf8');
  assert.match(page, /item.status === "active" && !item.deletedAt/);
  assert.match(page, /currentUser\?\.role === 'Admin' && !releaseLocked/);
  assert.match(page, /Aktif ürün kaydı silinsin mi/);
});
