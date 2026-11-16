const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
function load(name, mocks = {}) {
  const file = path.resolve(__dirname, '../src/lib/' + name + '.ts'), m = new Module(file, module); m.paths = module.paths;
  m.require = name => name in mocks ? mocks[name] : name.startsWith('./') ? load(name.slice(2), mocks) : require(name);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file); return m.exports;
}
const lib = load('chemical-stock'), now = new Date('2026-11-16T10:00:00Z');
const log = (id, quantity, type = 'giriş', timestamp = now.toISOString(), extra = {}) => ({ id, quantity, type, timestamp, warehouseId: '53', productName: 'Tetrazen (Kova)', userName: 'Test', ...extra });
const balance = stock => stock.balances['53']['Tetrazen (Kova)'];
test('başlangıç bakiyesi son 20/1000 sınırından bağımsız bütün geçmişi kullanır', () => {
  const logs = Array.from({ length: 2023 }, (_, i) => log(String(i), 1));
  const stock = lib.buildChemicalStock(logs, now); assert.equal(balance(stock), 2023); assert.equal(stock.movementCount, 2023);
});
test('16 bakiye üzerinden giriş/çıkış; kaynak özet değişmez', () => {
  const source = lib.buildChemicalStock([log('a', 16)], now);
  const removed = lib.applyChemicalChange(source, null, log('b', 2, 'çıkış'), now);
  const added = lib.applyChemicalChange(removed, null, log('c', 5), now);
  assert.equal(balance(source), 16); assert.equal(balance(removed), 14); assert.equal(balance(added), 19);
});
test('düzenlemede eski etki geri alınır, yalnızca yeni etki uygulanır', () => {
  const old = log('a', 16), stock = lib.buildChemicalStock([old], now);
  assert.equal(balance(lib.applyChemicalChange(stock, old, { ...old, quantity: 20 }, now)), 20);
  const changed = lib.applyChemicalChange(stock, old, { ...old, warehouseId: '54', productName: '9mm Ecza (Şarj)', quantity: 3 }, now);
  assert.equal(balance(changed), 0); assert.equal(changed.balances['54']['9mm Ecza (Şarj)'], 3); assert.equal(changed.movementCount, 1);
});
test('çıkış silinince stok geri gelir; kullanılmış giriş silinemez', () => {
  const incoming = log('a', 16), outgoing = log('b', 2, 'çıkış');
  const stock = lib.buildChemicalStock([incoming, outgoing], now);
  assert.equal(balance(lib.applyChemicalChange(stock, outgoing, null, now)), 16);
  assert.throws(() => lib.applyChemicalChange(stock, incoming, null, now));
  assert.throws(() => lib.applyChemicalChange(stock, null, log('c', 15, 'çıkış'), now));
});
test('bozuk miktar, ürün, tür, tarih ve tekrarlanan kimlik fail closed', () => {
  for (const bad of [log('a', '16'), log('a', NaN), log('a', Infinity), log('a', 0), log('a', -1), log('a', 1, 'başka'), log('a', 1, 'giriş', 'hatalı'), log('a', 1, 'giriş', now.toISOString(), { productName: 'bilinmiyor' })]) assert.throws(() => lib.buildChemicalStock([bad], now));
  assert.throws(() => lib.buildChemicalStock([log('a', 1), log('a', 1)], now));
  assert.throws(() => lib.assertChemicalStock(null));
});
test('haftalık kapanış eski hareket düzenlendiğinde de doğru; tarih hesabı KKTC', () => {
  const old = log('a', 16, 'giriş', '2025-08-01T10:00:00Z');
  const outgoing = log('b', 2, 'çıkış', '2026-11-15T22:30:00Z'); // Nov 16, KKTC
  const stock = lib.buildChemicalStock([old, outgoing], now);
  const rows = lib.chemicalWeeklyChart(stock, now);
  assert.equal(rows.length, 7); assert.equal(rows[5]['Tetrazen (Kova)'], 16); assert.equal(rows[6]['Tetrazen (Kova)'], 14);
  const updated = lib.applyChemicalChange(stock, old, { ...old, quantity: 20 }, now);
  assert.equal(lib.chemicalWeeklyChart(updated, now)[5]['Tetrazen (Kova)'], 20);
  assert.equal(lib.chemicalDay('2026-11-15T22:30:00Z'), '2026-11-16');
});
test('günlük küçük özet sınırlı kalır; uzun süre işlem olmasa da bakiye doğrudur', () => {
  const stock = lib.buildChemicalStock([log('a', 16, 'giriş', '2025-08-01T10:00:00Z')], now);
  assert.equal(Object.keys(stock.dailyDeltas).length, 0);
  assert(lib.chemicalWeeklyChart(stock, now).every(row => row['Tetrazen (Kova)'] === 16));
  const future = new Date('2027-01-01T10:00:00Z');
  const updated = lib.applyChemicalChange(lib.buildChemicalStock([log('b', 16)], now), null, log('c', 1, 'giriş', future.toISOString()), future);
  assert.equal(Object.keys(updated.dailyDeltas).length, 1);
});
test('tarih sorgusu KKTC gece yarısını ve yaz/kış saati geçişini kapsar', () => {
  const date = (y, m, d) => new Date(y, m - 1, d, 12);
  assert.deepEqual(lib.chemicalRange(date(2026, 11, 16), date(2026, 11, 16)), { from: '2026-11-15T22:00:00.000Z', until: '2026-11-16T22:00:00.000Z' });
  assert.deepEqual(lib.chemicalRange(date(2026, 7, 16), date(2026, 7, 16)), { from: '2026-07-15T21:00:00.000Z', until: '2026-07-16T21:00:00.000Z' });
  assert.throws(() => lib.chemicalRange(date(2026, 11, 17), date(2026, 11, 16)));
});
function repository() {
  const records = new Map([['chemicalStock/current', lib.buildChemicalStock([log('initial', 16)], now)]]);
  records.set('chemicalLogs/initial', log('initial', 16));
  const revisions = new Map();
  let writes = 0;
  const mock = {
    collection: (_, name) => name,
    doc: (first, ...parts) => typeof first === 'string' ? first + '/' + parts.join('/') : parts.join('/'),
    runTransaction: async (_, callback) => {
      for (let attempt = 0; attempt < 8; attempt++) {
      const pending = [], reads = new Map(), tx = {
        get: async key => {
          reads.set(key, revisions.get(key) || 0);
          const value = structuredClone(records.get(key)), exists = records.has(key);
          return { exists: () => exists, data: () => value, id: key.split('/').at(-1) };
        },
        set: (key, value) => pending.push([key, structuredClone(value)]),
        delete: key => pending.push([key, null]),
      };
      await callback(tx);
      if ([...reads].some(([key, revision]) => (revisions.get(key) || 0) !== revision)) continue;
      for (const [key, value] of pending) { writes++; revisions.set(key, (revisions.get(key) || 0) + 1); if (value === null) records.delete(key); else records.set(key, value); }
      return;
      }
      throw new Error('Transaction retry limit');
    },
  };
  const api = load('chemical-warehouse-client', { 'firebase/firestore': mock, './firebase/config': { db: {} } });
  return { records, api, writes: () => writes };
}
const actor = { id: 'user', name: 'Test' }, data = { warehouseId: '53', productName: 'Tetrazen (Kova)', type: 'çıkış', quantity: 2 };
test('transaction: kayıt, bakiye ve makbuz birlikte; bağlantı tekrarı iki kez düşmez', async () => {
  const { api, records, writes } = repository();
  const command = { operationId: 'create-operation-123', kind: 'create', data };
  await api.mutateChemicalWarehouse(command, actor); assert.equal(balance(records.get('chemicalStock/current')), 14); assert.equal(writes(), 3);
  await api.mutateChemicalWarehouse(command, actor); assert.equal(writes(), 3); assert.equal(balance(records.get('chemicalStock/current')), 14);
  await assert.rejects(api.mutateChemicalWarehouse({ ...command, data: { ...data, quantity: 3 } }, actor));
});
test('transaction: yetersiz stokta hiçbir belge yazılmaz', async () => {
  const { api, records, writes } = repository();
  await assert.rejects(api.mutateChemicalWarehouse({ operationId: 'oversized-operation', kind: 'create', data: { ...data, quantity: 17 } }, actor));
  assert.equal(writes(), 0); assert.equal(balance(records.get('chemicalStock/current')), 16);
});
test('transaction: başka kullanıcı değiştirdiyse düzenleme ve silme reddedilir', async () => {
  const { api, records, writes } = repository();
  const expected = log('initial', 15);
  for (const kind of ['update', 'delete']) await assert.rejects(api.mutateChemicalWarehouse({ operationId: 'stale-operation-' + kind, kind, logId: 'initial', expected, data }, actor), /başka bir kullanıcı/);
  assert.equal(writes(), 0); assert.equal(balance(records.get('chemicalStock/current')), 16);
});
test('transaction: düzenleme/silme tekrarları idempotent; silmede eski giriş etkisi çıkarılır', async () => {
  const { api, records } = repository();
  const expected = records.get('chemicalLogs/initial');
  const update = { operationId: 'update-operation-123', kind: 'update', logId: 'initial', expected, data: { ...data, type: 'giriş', quantity: 20 } };
  await api.mutateChemicalWarehouse(update, actor); await api.mutateChemicalWarehouse(update, actor);
  assert.equal(balance(records.get('chemicalStock/current')), 20);
  const remove = { operationId: 'delete-operation-123', kind: 'delete', logId: 'initial', expected: { ...records.get('chemicalLogs/initial'), id: 'initial' } };
  await api.mutateChemicalWarehouse(remove, actor); await api.mutateChemicalWarehouse(remove, actor);
  assert.equal(balance(records.get('chemicalStock/current')), 0); assert.equal(records.has('chemicalLogs/initial'), false);
});
test('transaction: başlangıç bakiyesi yokken sıfır varsayıp veri yazılmaz', async () => {
  const { api, records, writes } = repository(); records.delete('chemicalStock/current');
  await assert.rejects(api.mutateChemicalWarehouse({ operationId: 'missing-baseline-123', kind: 'create', data }, actor), /henüz kurulmadı/); assert.equal(writes(), 0);
});
test('eş zamanlı iki çıkış transaction tekrarında bakiyeyi yeniden okur; stok aşılmaz', async () => {
  const { api, records } = repository();
  const results = await Promise.allSettled(['one', 'two'].map(id => api.mutateChemicalWarehouse({ operationId: 'concurrent-operation-' + id, kind: 'create', data: { ...data, quantity: 12 } }, actor)));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(results.filter(r => r.status === 'rejected').length, 1);
  assert.equal(balance(records.get('chemicalStock/current')), 4);
  assert.equal(records.get('chemicalStock/current').movementCount, 2);
});
test('sayfa bakiye için geçmiş toplamaz; tarih sunucuda filtrelenir ve dinleyiciler kapanır', () => {
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kapsul-fabrikasi/kimyasal-depo/page.tsx'), 'utf8');
  const hook = fs.readFileSync(path.resolve(__dirname, '../src/hooks/use-chemical-warehouse.ts'), 'utf8');
  assert.match(page, /useState<DateRange \| undefined>\(\)/); assert.doesNotMatch(page, /fetchChemicalLogs|chemicalLogs\.forEach/);
  assert.match(page, /warehouse\.stock\?\.balances/); assert.match(page, /mutationLock\.current/);
  assert.match(hook, /limit\(21\)/); assert.match(hook, /slice\(0, 20\)/); assert.match(hook, /where\('timestamp', '>=', bounds.from\)/);
  assert.match(hook, /where\('timestamp', '<', bounds.until\)/); assert.match(hook, /startAfter\(cursor\)/);
  assert.equal((hook.match(/return onSnapshot/g) || []).length, 2);
});
test('başlangıç komutu varsayılan salt okunur; önce özel yedek alır, geçmişe dokunmaz', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../scripts/initialize-chemical-stock.cjs'), 'utf8');
  assert.match(source, /process\.argv\.includes\('--apply'\)/); assert.match(source, /mode: 0o600, flag: 'wx'/);
  assert(source.indexOf('fs.writeFileSync(backupPath') < source.indexOf('tx.create(ref, baseline)'));
  assert.doesNotMatch(source, /tx\.delete|\.collection\('chemicalLogs'\)\.add/);
  assert.match(source, /readOnly: true/);
  assert.match(source, /if \(prepare\) return \{ mode: 'prepared-not-activated'/);
  assert.match(source, /expectedHash !== hash/);
});
test('tam rapor yalnızca istekle, tarih filtreli ve imleçli alınır', async () => {
  const snapshots = [Array.from({ length: 250 }, (_, i) => ({ id: String(i), data: () => log(String(i), 1) })), [{ id: '250', data: () => log('250', 1) }]];
  const calls = [], mock = {
    collection: (_, name) => name, where: (...args) => ({ where: args }), orderBy: (...args) => ({ orderBy: args }), limit: n => ({ limit: n }), startAfter: value => ({ cursor: value.id }),
    query: (...args) => { calls.push(args); return args; },
    getDocs: async () => { const docs = snapshots.shift(); return { docs, size: docs.length }; },
  };
  const api = load('chemical-warehouse-client', { 'firebase/firestore': mock, './firebase/config': { db: {} } });
  assert.equal(calls.length, 0);
  const rows = await api.chemicalHistoryForReport(new Date(2026, 10, 16), new Date(2026, 10, 16));
  assert.equal(rows.length, 251); assert.equal(calls.length, 2);
  assert(calls.every(args => args.some(a => a?.limit === 250)));
  assert(calls.every(args => args.filter(a => a?.where).length === 2));
  assert(calls[1].some(a => a?.cursor === '249'));
});
test('sorumlu personel için tüm kullanıcı listesi sayfa açılışında çekilmez', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kapsul-fabrikasi/kimyasal-depo/page.tsx'), 'utf8');
  assert.match(source, /if \(open && canManagePersonnel\) fetchUsers\(\)/);
  assert.match(source, /getDoc\(doc\(db, 'users', id\)\)/);
  assert.doesNotMatch(source, /if \(fetchUsers\) fetchUsers\(\)/);
});
