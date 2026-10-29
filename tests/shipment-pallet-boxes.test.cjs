const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const test = require('node:test');
const filename = path.resolve(__dirname, '../src/lib/shipment-pallet-boxes.ts');
const compiled = new Module(filename, module); compiled.paths = module.paths;
compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
const { planPalletBoxesChange } = compiled.exports;
const source = { id: 'l1', lotNumber: '11160701', productName: '9mm', quantity: 12000, witnessSampleCount: 10 };
const allocation = { id: 'a1', lotId: source.id, lotNumber: source.lotNumber, productName: source.productName, boxCount: 2, quantityPerBox: 1000, totalQuantity: 2000, createdAt: '2026-01-01', createdBy: 'Üretim' };
const fixture = () => ({ id: 's1', status: 'Hazırlanıyor', lots: [{ ...source }], pallets: [
  { id: 'p1', name: 'Palet 1', workflowStatus: 'Kalite Onaylandı', allocations: [{ ...allocation }] },
  { id: 'p2', name: 'Palet 2', workflowStatus: 'Depoya Sevk Edildi', allocations: [{ ...allocation, id: 'a2', boxCount: 3, totalQuantity: 3000 }] },
] });
const context = { newLotId: 'new-lot', now: '2026-10-29T10:00:00Z', userName: 'Kalite' };
const input = (changes = {}) => ({ requestId: 'BOX-request1', lotNumber: '11160702', productName: '9mm', boxCount: 10, quantityPerBox: 1000, witnessSampleCount: 5, ...changes });
const edit = (changes = {}) => input({ allocationId: allocation.id, expectedAllocation: { ...allocation }, witnessSampleCount: 0, ...changes });

test('tek işlemde yeni lot ve 10 koli / 10.000 adet palet yerleşimi oluşur', () => {
  const before = fixture(); const original = structuredClone(before);
  const change = planPalletBoxesChange(before, 'p1', input(), context);
  assert.equal(change.lots.length, 2);
  assert.equal(change.lots[1].quantity, 10000);
  assert.equal(change.lots[1].witnessSampleCount, 5);
  assert.equal(change.allocation.totalQuantity, 10000);
  assert.equal(change.pallet.allocations.length, 2);
  assert.deepEqual(before, original, 'eski nesneler yerinde değiştirilmez');
});

test('mevcut lota doğrudan ekleme havuzdaki kalan miktarı tüketmez', () => {
  const s = fixture();
  const change = planPalletBoxesChange(s, 'p1', input({ lotNumber: ' 11160701 ', witnessSampleCount: 0 }), context);
  assert.equal(change.lots.length, 1);
  assert.equal(change.lots[0].quantity, 22000);
  assert.equal(change.lots[0].witnessSampleCount, 10);
  assert.equal(change.allocation.lotId, 'l1');
  assert.equal(change.lots[0].quantity - 5000 - change.allocation.totalQuantity, 7000);
});

test('aynı lotun koli adedi ve koli başı miktarı yalnız seçilen yerleşimde düzelir', () => {
  const s = fixture();
  const change = planPalletBoxesChange(s, 'p1', edit({ lotNumber: source.lotNumber, boxCount: 3, quantityPerBox: 500 }), context);
  assert.equal(change.lots[0].quantity, 11500);
  assert.equal(change.allocation.totalQuantity, 1500);
  assert.equal(change.allocation.createdBy, 'Üretim');
  assert.equal(change.allocation.updatedBy, 'Kalite');
  assert.equal(s.pallets[1].allocations[0].totalQuantity, 3000);
  assert.equal(change.lots[0].quantity - change.allocation.totalQuantity - 3000, 7000);
});

test('değişmeyen kayıt yeniden kaydedilirse onayları sıfırlayacak değişiklik üretilmez', () => {
  assert.equal(planPalletBoxesChange(fixture(), 'p1', edit({ lotNumber: source.lotNumber, boxCount: 2, quantityPerBox: 1000 }), context), null);
});

test('lot düzeltmesi eski toplamdan düşer ve yeni lota aktarır, diğer palet değişmez', () => {
  const s = fixture();
  const change = planPalletBoxesChange(s, 'p1', edit({ boxCount: 4, quantityPerBox: 500 }), context);
  assert.equal(change.lots[0].quantity, 10000);
  assert.equal(change.lots[1].quantity, 2000);
  assert.equal(change.allocation.lotId, 'new-lot');
  assert.equal(s.pallets[1].allocations[0].lotNumber, source.lotNumber);
  assert.equal(change.lots[0].quantity - 3000, 7000);
});

test('düzeltme hedef lot varsa yeni mükerrer lot yaratmak yerine ona birleştirir', () => {
  const s = fixture(); s.lots.push({ ...source, id: 'l2', lotNumber: '11160702', quantity: 5000 });
  const change = planPalletBoxesChange(s, 'p1', edit(), context);
  assert.equal(change.lots.length, 2);
  assert.equal(change.lots[1].quantity, 15000);
  assert.equal(change.allocation.lotId, 'l2');
});

test('lotun tamamının numarası düzeltilirse şahit numune de yeni lota taşınır', () => {
  const s = fixture(); s.lots[0].quantity = 2000; s.pallets[1].allocations = [];
  const change = planPalletBoxesChange(s, 'p1', edit({ boxCount: 2 }), context);
  assert.equal(change.lots[0].quantity, 0);
  assert.equal(change.lots[0].witnessSampleCount, 0);
  assert.equal(change.lots[1].witnessSampleCount, 10);
  assert.equal(change.lots[1].quantity, 2000);
});

test('bağlantı tekrarı aynı doğrudan kaydı ve düzenlemeyi ikinci kez uygulamaz', () => {
  let s = fixture(); const addInput = input();
  let change = planPalletBoxesChange(s, 'p1', addInput, context);
  s = { ...s, lots: change.lots, pallets: [change.pallet, s.pallets[1]] };
  assert.equal(planPalletBoxesChange(s, 'p1', addInput, context), null);
  const editInput = edit({ lotNumber: source.lotNumber });
  change = planPalletBoxesChange(s, 'p1', editInput, context);
  s = { ...s, lots: change.lots, pallets: [change.pallet, s.pallets[1]] };
  assert.equal(planPalletBoxesChange(s, 'p1', editInput, context), null);
});

test('boş, negatif, küsuratlı, NaN ve güvensiz büyük adetler reddedilir', () => {
  for (const values of [{ lotNumber: '' }, { productName: '' }, { boxCount: 0 }, { boxCount: -2 }, { boxCount: 1.5 }, { quantityPerBox: NaN }, { quantityPerBox: Infinity }, { quantityPerBox: Number.MAX_SAFE_INTEGER }, { witnessSampleCount: -1 }, { witnessSampleCount: 10001 }, { requestId: '<script>' }]) {
    assert.throws(() => planPalletBoxesChange(fixture(), 'p1', input(values), context), undefined, JSON.stringify(values));
  }
});

test('eski ekranın yeni kaydı ezmesi ve eksik / farklı ürün lotları engellenir', () => {
  const s = fixture(); s.pallets[0].allocations[0].boxCount = 3;
  assert.throws(() => planPalletBoxesChange(s, 'p1', edit(), context), /başka bir işlemle değişti/);
  assert.throws(() => planPalletBoxesChange(fixture(), 'missing', input(), context), /Palet bulunamadı/);
  assert.throws(() => planPalletBoxesChange(fixture(), 'p1', edit({ allocationId: 'missing' }), context), /koli kaydı bulunamadı/);
  assert.throws(() => planPalletBoxesChange(fixture(), 'p1', input({ lotNumber: source.lotNumber, productName: '5.56mm' }), context), /farklı bir ürün/);
  const samples = fixture(); samples.lots[0].witnessSampleCount = 11000;
  assert.throws(() => planPalletBoxesChange(samples, 'p1', edit(), context), /şahit numune/);
});

test('kayıt yetkisi, atomik işlem, onay sıfırlama ve işlem geçmişi mağaza katmanında uygulanır', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
  const ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'saveShipmentPalletBoxes') expression = node.initializer.getText(ast); ts.forEachChild(node, visit); }; visit(ast);
  assert.ok(expression);
  const code = ts.transpileModule('const save = ' + expression + '; return save;', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let allowed = false; let record = fixture(); const writes = []; let transactions = 0;
  const deps = { React: { useCallback: fn => fn }, state: { currentUser: { name: 'Kalite' } }, hasShipmentPermission: permission => allowed && permission === 'edit_shipments', db: {}, doc: (_, col, id) => ({ col, id }), runTransaction: async (_, fn) => { transactions++; return fn({ get: async () => ({ exists: () => true, data: () => record }), update: (ref, changes) => { writes.push(changes); record = { ...record, ...changes }; } }); }, createShipmentEntityId: prefix => prefix + '-new', planPalletBoxesChange, appendShipmentActivity: (history, activity) => [...(history || []), activity], resetShipmentPalletWorkflow: p => ({ ...p, workflowStatus: 'Hazırlanıyor', qualityCheckedBy: null }) };
  const save = Function(...Object.keys(deps), code)(...Object.values(deps));
  await assert.rejects(save('s1', 'p1', input()), /yetkiniz/);
  assert.equal(transactions, 0);
  allowed = true;
  await save('s1', 'p1', input());
  assert.equal(writes.length, 1);
  assert.equal(writes[0].pallets[0].workflowStatus, 'Hazırlanıyor');
  assert.equal(writes[0].pallets[1].workflowStatus, 'Depoya Sevk Edildi');
  assert.deepEqual(writes[0].pallets[1], fixture().pallets[1]);
  assert.equal(record.activityHistory[0].action, 'boxes_added');
  await save('s1', 'p1', input());
  assert.equal(writes.length, 1);
  await save('s1', 'p1', edit({ requestId: 'BOX-edit-request', lotNumber: '11160701', boxCount: 1 }));
  assert.equal(writes[1].activityHistory[1].action, 'boxes_updated');
  assert.match(writes[1].activityHistory[1].detail, /2000 adet →/);
});

test('ana sevkiyat ve QR ekranları ortak ekleme / düzenleme ekranını kullanır', () => {
  for (const file of ['src/app/(dashboard)/shipments/page.tsx', 'src/app/(dashboard)/shipments/pallet/[shipmentId]/[palletId]/page.tsx']) {
    const page = fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
    assert.match(page, /PalletBoxesDialog/);
    assert.match(page, /setEditContentsLotId\(item.lotId\)/);
  }
  const component = fs.readFileSync(path.resolve(__dirname, '../src/components/shipment-planning/pallet-boxes-dialog.tsx'), 'utf8');
  assert.match(component, /Doğrudan Ürün Ekle/);
  assert.match(component, /Lot Havuzundan Seç/);
  assert.match(component, /busy.current/);
  assert.match(component, /max-h-\[94dvh\]/);
  assert.match(component, /getLotRemainingQuantity\(shipment, lot\) > 0/);
});
