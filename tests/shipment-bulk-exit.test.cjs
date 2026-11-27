const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const read = name => fs.readFileSync(path.resolve(__dirname, '../src/lib', name), 'utf8');
const compile = source => ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
const helpers = {};
new Function('exports', compile(read('shipment-planning.ts')))(helpers);
const ast = ts.createSourceFile('store.tsx', read('store.tsx'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let updateSource;
const walk = node => {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'updateShipmentPalletStatus') updateSource = node.initializer.getText(ast);
  ts.forEachChild(node, walk);
};
walk(ast);

const exit = 'Fabrikadan Çıkış Yapıldı';
const warehouse = 'Depoya Sevk Edildi';
const at = '2026-11-27T09:00:00Z';
const newPallet = (id, workflowStatus = warehouse) => ({ id, name: `Palet ${id}`, workflowStatus, warehouseDispatchedAt: at, allocations: [], notes: 'Korunacak' });
const target = id => ({ id, warehouseDispatchedAt: at });

function fixture(pallets, allowed = true) {
  const before = { status: 'Onaylandı', pallets, activityHistory: [{ id: 'old' }] };
  const writes = [], permissions = [];
  let sequence = 0, reads = 0;
  const update = new Function('React', 'state', 'hasShipmentPermission', 'hasPermission', 'runTransaction', 'db', 'doc',
    'recordBulkPalletExit', 'shipmentStatusFromPallets', 'createShipmentEntityId', 'appendShipmentActivity', 'prepareWorkflowNotification',
    compile(`const update = ${updateSource}; return update;`))(
    { useCallback: callback => callback }, { currentUser: { name: 'Görevli' } },
    permission => { permissions.push(permission); return allowed; }, () => false,
    (_, callback) => callback({ get: async () => { reads++; return { exists: () => true, data: () => before }; }, update: (_, patch) => writes.push(patch) }),
    {}, () => ({}), helpers.recordBulkPalletExit, helpers.shipmentStatusFromPallets, () => String(++sequence),
    (history, entry) => [...history, entry],
    () => { throw new Error('Çıkış kaydı yeni bir depoya sevk bildirimi göndermemeli'); },
  );
  return { before, writes, permissions, update, get reads() { return reads; } };
}

test('toplu çıkış seçilen paletleri tek yazmada kaydeder ve iz bırakır', async () => {
  const f = fixture([newPallet('1'), newPallet('2'), newPallet('3')]);
  await f.update('s', [target('1'), target('3')], exit);
  assert.deepEqual(f.permissions, ['complete_shipments_exit']);
  assert.equal(f.reads, 1);
  assert.equal(f.writes.length, 1);
  const [{ pallets, status, activityHistory }] = f.writes;
  assert.deepEqual(pallets.map(pallet => pallet.workflowStatus), [exit, warehouse, exit]);
  assert.equal(status, 'Onaylandı');
  assert.equal(pallets[0].factoryExitedAt, pallets[2].factoryExitedAt);
  assert.equal(pallets[0].factoryExitedBy, 'Görevli');
  assert.equal(pallets[0].notes, 'Korunacak');
  assert.equal(activityHistory.length, 3);
  assert.match(activityHistory[2].detail, /Palet 3/);
  assert.equal(f.before.pallets[0].workflowStatus, warehouse);
});

test('son paletler bitince plan sevk edildi olur; tekli çıkış da çalışır', async () => {
  const f = fixture([newPallet('1', exit), newPallet('2')]);
  await f.update('s', [target('2')], exit);
  assert.equal(f.writes[0].status, 'Sevk Edildi');
  await f.update('s', '2', exit);
  assert.equal(f.writes[1].status, 'Sevk Edildi');
});

test('yetki yoksa okunmaz, geçersiz veya değişen herhangi bir palet varsa hiçbir kayıt yazılmaz', async () => {
  const denied = fixture([newPallet('1')], false);
  await assert.rejects(denied.update('s', [target('1')], exit), /yetkiniz/);
  assert.equal(denied.reads, 0);
  const f = fixture([newPallet('1'), newPallet('2', 'Kalite Onaylandı'), newPallet('3', exit)]);
  for (const targets of [[], [target('1'), target('2')], [target('1'), target('3')], [target('1'), target('missing')], [target('1'), target('1')], [{ id: '1', warehouseDispatchedAt: 'different' }]]) {
    await assert.rejects(f.update('s', targets, exit));
  }
  await assert.rejects(f.update('s', [target('1')], warehouse), /yalnızca fabrika çıkışı/);
  assert.equal(f.writes.length, 0);
});
