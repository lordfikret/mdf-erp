const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const test = require('node:test');
const cache = new Map();
function load(name) {
  if (cache.has(name)) return cache.get(name);
  const file = path.resolve(__dirname, '../src/lib', name + '.ts');
  const compiled = new Module(file, module); compiled.paths = module.paths;
  compiled.require = request => request.startsWith('./') ? load(request.slice(2)) : require(request);
  compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  cache.set(name, compiled.exports); return compiled.exports;
}
const { buildFillingProductionMetrics: mapMetrics } = load('filling-line-production');
const calculations = load('production-calculations');
const metric = (name, role) => ({ name, role, type: 'number' });
const machine = defs => ({ id: 'm', name: 'Paketleme 1', department: 'Paketleme', metricDefinitions: defs });
const fields = [{ key: 'production', label: 'Üretim Adedi', type: 'number', group: 'production' }, { key: 'defect', label: 'Çatlak', type: 'number', group: 'scrap' }, { key: 'second', label: 'Çizik', type: 'number', group: 'secondQuality' }];
const values = { production: '1.000', defect: '5', second: '10' };

test('metrik sırası ikincil alanı üretimle doldurmaz; Toplam her zaman üretim toplamıdır', () => {
  const defs = [metric('Optik Seçim', 'secondary'), metric('Üretim Adedi', 'primary'), metric('Toplam', 'Toplam'), metric('Hurda', 'scrap'), metric('B Kalite', 'secondary')];
  for (const definitions of [defs, [...defs].reverse()]) {
    const result = mapMetrics(machine(definitions), fields, values, 'X');
    assert.equal(result.Toplam, 1000); assert.equal(result['Optik Seçim'], 0);
    assert.equal(result['B Kalite'], 10); assert.equal(result.Hurda, 5);
    assert.equal(calculations.calculateProductionEntryTotals(machine(definitions), { metrics: result }).production, 1000);
  }
});
test('birebir eşleşen üretim veya hurda başka bir metriğe tekrar eklenmez', () => {
  const result = mapMetrics(machine([metric('Üretim Adedi', 'primary'), metric('Başka Üretim', 'primary'), metric('Çatlak', 'scrap'), metric('Başka Hurda', 'scrap'), metric('B Kalite', 'secondary')]), fields, values, 'X');
  assert.equal(result['Başka Üretim'], 0); assert.equal(result['Başka Hurda'], 0);
});
test('belirsiz veya geçersiz adet sessizce ilk metriğe atanmaz', () => {
  assert.throws(() => mapMetrics(machine([metric('A', 'primary'), metric('B', 'primary')]), fields, values, 'X'), /eşleştirin/);
  assert.throws(() => mapMetrics(machine([]), fields, { ...values, production: '-3' }, 'X'), /Geçersiz/);
  assert.throws(() => mapMetrics(machine([]), fields, { ...values, production: 'abc' }, 'X'), /Geçersiz/);
});
test('özel sütun adı makine metriğine açıkça bağlanabilir; çift bağlama engellenir', () => {
  const m = machine([metric('Üretim', 'primary'), metric('Hurda', 'scrap'), metric('B Kalite', 'secondary')]);
  const configured = fields.map(field => field.key === 'production' ? { ...field, label: 'Yeni İsim', metricName: 'Üretim' } : field);
  assert.equal(mapMetrics(m, configured, values, 'X').Üretim, 1000);
  assert.throws(() => mapMetrics(m, [...configured, { key: 'duplicate', label: 'Diğer', type: 'number', metricName: 'Üretim' }], values, 'X'), /birden fazla/);
});
test('paketleme B Kalite hurda değildir; optik ikincil adet birincil üretimi çoğaltmaz', () => {
  const packaging = machine([metric('Üretim', 'primary'), metric('2. Kalite', 'secondary_scrap'), metric('Hurda', 'scrap')]);
  assert.deepEqual(calculations.calculateProductionEntryTotals(packaging, { metrics: { Üretim: 1000, '2. Kalite': 10, Hurda: 5 } }), { production: 1000, scrap: 5, salvaged: 0, tertiarySalvaged: 0, secondaryProduction: 0, bQuality: 10 });
  const optical = { ...machine([metric('Üretim', 'primary'), metric('İkinci', 'secondary')]), name: 'Optik 1', department: 'Optik' };
  const result = calculations.calculateProductionEntryTotals(optical, { metrics: { Üretim: 1000, İkinci: 200 } });
  assert.equal(result.production, 1000); assert.equal(result.secondaryProduction, 200); assert.equal(result.bQuality, 0);
});
test('yeni metrik tanımları geçmiş adetleri değiştirmez; dolum B Kalite hurdaya karışmaz', () => {
  const old = [metric('Eski Üretim', 'primary'), metric('İkinci Seçim Hurda', 'secondary_scrap')];
  const entry = { metrics: { 'Eski Üretim': 1000, 'İkinci Seçim Hurda': 10 }, metricDefinitionsSnapshot: old, fillingLineTotals: { production: 1000, scrap: 5, bQuality: 10 } };
  const totals = calculations.calculateProductionEntryTotals(machine([metric('Yeni Ad', 'info')]), entry);
  assert.equal(totals.production, 1000); assert.equal(totals.scrap, 5); assert.equal(totals.bQuality, 10);
});
test('iş emri kimlikleri ve eski numaralar birlikte sayılır, aynı kayıt iki kez sayılmaz', () => {
  const m = machine([metric('Üretim', 'primary')]);
  const entries = [{ id: 'a', machine: m.name, department: 'Tarihi Bölüm', workOrderId: 'doc1', metrics: { Üretim: 10 } }, { id: 'b', machine: m.name, department: 'Tarihi Bölüm', workOrderId: '260150', metrics: { Üretim: 20 } }, { id: 'c', machine: m.name, metrics: { Üretim: 500 } }];
  const totals = calculations.calculateWorkOrderProductionTotals({ id: 'doc1', id_custom: '260150' }, [...entries, entries[0]], [m]);
  assert.equal(totals.produced, 30); assert.equal(totals.producedByDepartment['Tarihi Bölüm'], 30);
});

const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
const ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function callback(name, deps) {
  let expression;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) expression = node.initializer.getText(ast); ts.forEachChild(node, visit); }; visit(ast);
  assert.ok(expression, name);
  const code = ts.transpileModule('return ' + expression + ';', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return Function(...Object.keys(deps), code)(...Object.values(deps));
}
function storeFixture({ failFilling = false, permission = () => true } = {}) {
  const m = machine([metric('Üretim', 'primary'), metric('Hurda', 'scrap')]);
  const records = new Map([['workOrders/w', { id_custom: '260150', produced: 0, scrap: 0 }]]);
  let readsAfterWrites = 0;
  const snapshot = key => { const captured = structuredClone(records.get(key)); return { id: key.split('/').at(-1), exists: () => captured !== undefined, data: () => captured }; };
  const deps = {
    React: { useCallback: fn => fn }, _: require('lodash'), db: {}, state: { machines: [m], departments: [{ name: 'Paketleme', hat: 'Hat' }], hats: [{ name: 'Hat', category: 'Fişek' }], currentUser: { name: 'Personel' }, malfunctions: [], downtimes: [] },
    hasPermission: permission, doc: (_, collection, id) => `${collection}/${id}`, collection: (_, name) => name,
    getDoc: async key => snapshot(key), increment: amount => ({ increment: amount }),
    parseTurkishDate: () => new Date('2026-10-29T10:00:00Z'), removeUndefinedFields: value => JSON.parse(JSON.stringify(value)),
    _recalculateAndSaveWorkOrder: async () => {}, fetchRecentProductionEntries: async () => {}, fetchWorkOrders: async () => {},
    ...calculations,
    ...load('production-inventory'),
    ...load('filling-line-metric-binding'),
    ...load('metric-synchronization'),
    ...load('machine-metric-contract'),
    runTransaction: async (_, fn) => {
      const writes = [];
      await fn({
        get: async key => { if (writes.length) { readsAfterWrites++; throw new Error('Read after write'); } return key === 'machines/m' && !records.has(key) ? { exists: () => true, data: () => m } : snapshot(key); },
        set: (key, value) => { if (failFilling && key.startsWith('fillingLineRecords/')) throw new Error('Filling write denied'); writes.push(['set', key, value]); },
        update: (key, value) => { if (failFilling && key.startsWith('fillingLineRecords/')) throw new Error('Filling write denied'); writes.push(['update', key, value]); },
        delete: key => { if (failFilling && key.startsWith('fillingLineRecords/')) throw new Error('Filling write denied'); writes.push(['delete', key]); },
      });
      for (const [op, key, value] of writes) {
        if (op === 'delete') { records.delete(key); continue; }
        const updated = op === 'set' ? { ...value } : { ...records.get(key), ...value };
        for (const [field, item] of Object.entries(value)) if (item && typeof item === 'object' && 'increment' in item) updated[field] = (records.get(key)?.[field] || 0) + item.increment;
        records.set(key, updated);
      }
    },
  };
  return { deps, records, readsAfterWrites: () => readsAfterWrites };
}
const payload = () => ({ machine: 'Paketleme 1', workOrderId: 'w', metrics: { Üretim: 1000, Hurda: 5 }, entryDateString: '29.10.2026 12:00:00', entryQueryTimestamp: '2026-10-29T10:00:00Z', submissionId: 'filling-line-r', fillingLineRecord: { id: 'r', data: { values: { production: '1000' }, syncStatus: 'synced' } } });
test('metrikler form açıkken değişirse eski şemayla yeni kayıt yazılmaz', async () => {
  const fixture = storeFixture();
  await assert.rejects(callback('addProductionEntry', fixture.deps)({ ...payload(), metricDefinitionsSnapshot: [metric('Eski Üretim', 'primary')] }), /Makine metrikleri değişti/);
  assert.equal(fixture.records.has('productionEntries/filling-line-r'), false);
});
test('sunucuda şema değişirse transaction her iki üretim belgesini yazmadan durur', async () => {
  const fixture = storeFixture();
  fixture.records.set('machines/m', { ...fixture.deps.state.machines[0], metricDefinitions: [metric('Yeni Üretim', 'primary')] });
  await assert.rejects(callback('addProductionEntry', fixture.deps)(payload()), /metrikleri kayıt sırasında değişti/);
  assert.equal(fixture.records.has('productionEntries/filling-line-r'), false);
  assert.equal(fixture.records.has('fillingLineRecords/r'), false);
});
test('üretim ve dolum tek transaction ile kaydedilir; tekrar istek adetleri çoğaltmaz', async () => {
  const fixture = storeFixture(); const add = callback('addProductionEntry', fixture.deps);
  await add(payload()); await add(payload());
  assert.ok(fixture.records.has('productionEntries/filling-line-r')); assert.ok(fixture.records.has('fillingLineRecords/r'));
  assert.equal(fixture.records.get('workOrders/w').produced, 1000);
  assert.equal(fixture.records.get('productionEntries/filling-line-r').fillingLineRecordId, 'r');
  assert.equal(fixture.readsAfterWrites(), 0);
});
test('dolum yazımı başarısız olursa üretim ve iş emri de değişmez', async () => {
  const fixture = storeFixture({ failFilling: true });
  await assert.rejects(callback('addProductionEntry', fixture.deps)(payload()), /denied/);
  assert.equal(fixture.records.size, 1); assert.equal(fixture.records.get('workOrders/w').produced, 0);
});
test('kapsül paketleme stok okuması transaction yazılarından önce yapılır', async () => {
  const fixture = storeFixture();
  const data = payload(); data.metrics.Kalibre = '9mm'; data.metrics['Paket Tipi'] = 'Bulk';
  await callback('addProductionEntry', fixture.deps)(data);
  assert.equal(fixture.readsAfterWrites(), 0);
  assert.equal(fixture.records.get('capsuleInventory/9mm_Bulk').quantity, 1000);
});
test('bağlı kayıt tek ekrandan ayrıştırılarak düzenlenemez; eşli güncelleme zamanı korur', async () => {
  const fixture = storeFixture(); await callback('addProductionEntry', fixture.deps)(payload());
  const update = callback('updateProductionEntry', fixture.deps);
  await assert.rejects(update('filling-line-r', { metrics: { Üretim: 900, Hurda: 5 } }), /Dolum Hattı/);
  await update('filling-line-r', { metrics: { Üretim: 900, Hurda: 5 } }, { id: 'r', data: { values: { production: '900' } } });
  assert.equal(fixture.records.get('productionEntries/filling-line-r').metrics.Üretim, 900);
  assert.equal(fixture.records.get('fillingLineRecords/r').values.production, '900');
  assert.equal(fixture.records.get('productionEntries/filling-line-r').timestamp, '29.10.2026 12:00:00');
});
test('silme dolum ve üretimi birlikte kaldırır, tekrar silme toplamı azaltmaz', async () => {
  const fixture = storeFixture(); await callback('addProductionEntry', fixture.deps)(payload());
  const remove = callback('deleteProductionEntry', fixture.deps);
  await remove('filling-line-r'); await remove('filling-line-r');
  assert.equal(fixture.records.has('productionEntries/filling-line-r'), false); assert.equal(fixture.records.has('fillingLineRecords/r'), false);
  assert.equal(fixture.records.get('workOrders/w').produced, 0);
});

const reversedKeys = value => Array.isArray(value) ? value.map(reversedKeys) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).reverse().map(([key, item]) => [key, reversedKeys(item)])) : value;
test('silmede yalnız üst/nested alan sırası değişen paketleme kaydı ve bağlı dolum birlikte silinir', async () => {
  const fixture = storeFixture(); await callback('addProductionEntry', fixture.deps)(payload());
  const beforeRead = fixture.deps.getDoc;
  fixture.deps.getDoc = async key => {
    const before = await beforeRead(key);
    if (key === 'productionEntries/filling-line-r' && before.exists()) {
      const reordered = reversedKeys(fixture.records.get(key));
      assert.notEqual(JSON.stringify(reordered), JSON.stringify(before.data()));
      assert.deepEqual(reordered, before.data()); fixture.records.set(key, reordered);
    }
    return before;
  };
  const remove = callback('deleteProductionEntry', fixture.deps);
  await remove('filling-line-r'); await remove('filling-line-r');
  assert.equal(fixture.records.has('productionEntries/filling-line-r'), false);
  assert.equal(fixture.records.has('fillingLineRecords/r'), false);
  assert.equal(fixture.records.get('workOrders/w').produced, 0);
  assert.equal(fixture.readsAfterWrites(), 0);
});

for (const [label, change] of [
  ['üretim adedi', entry => ({ ...entry, metrics: { ...entry.metrics, Üretim: 1200 } })],
  ['iş emri bağlantısı', entry => ({ ...entry, workOrderId: 'another-work-order' })],
  ['dolum bağlantısı', entry => ({ ...entry, fillingLineRecordId: 'another-row' })],
  ['iç içe metrik alanı', entry => ({ ...entry, metrics: { ...entry.metrics, Hurda: 6 } })],
  ['metrik sırası', entry => ({ ...entry, metricDefinitionsSnapshot: [...entry.metricDefinitionsSnapshot].reverse() })],
]) test(`silmede gerçekten değişen ${label} korunur; hiçbir bağlantı veya toplam silinmez`, async () => {
  const fixture = storeFixture(); await callback('addProductionEntry', fixture.deps)(payload());
  const beforeRead = fixture.deps.getDoc, initialOrder = structuredClone(fixture.records.get('workOrders/w'));
  fixture.deps.getDoc = async key => {
    const before = await beforeRead(key);
    if (key === 'productionEntries/filling-line-r') fixture.records.set(key, change(fixture.records.get(key)));
    return before;
  };
  const log = console.error; console.error = () => {};
  try { await assert.rejects(callback('deleteProductionEntry', fixture.deps)('filling-line-r'), /Kayıt değişti/); }
  finally { console.error = log; }
  assert.equal(fixture.records.has('productionEntries/filling-line-r'), true);
  assert.equal(fixture.records.has('fillingLineRecords/r'), true);
  assert.deepEqual(fixture.records.get('workOrders/w'), initialOrder);
});

test('bağlı dolum silinemiyorsa transaction üretimi ve toplamları da değiştirmez', async () => {
  const fixture = storeFixture(); await callback('addProductionEntry', fixture.deps)(payload());
  const initial = structuredClone([...fixture.records]); const transaction = fixture.deps.runTransaction;
  fixture.deps.runTransaction = (_, run) => transaction(_, t => run({ ...t, delete: key => { if (key.startsWith('fillingLineRecords/')) throw new Error('Filling write denied'); t.delete(key); } }));
  const log = console.error; console.error = () => {};
  try { await assert.rejects(callback('deleteProductionEntry', fixture.deps)('filling-line-r'), /Filling write denied/); }
  finally { console.error = log; }
  assert.deepEqual([...fixture.records], initial);
});

test('iki sayfa ortak silmeyi kullanır ve gerçek hata mesajını gösterir', () => {
  const reports = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/detailed-reports/page.tsx'), 'utf8');
  const filling = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/dolum-hatti-verileri/page.tsx'), 'utf8');
  assert.match(reports, /for \(const id of idsToDelete\)\s*\{\s*await deleteProductionEntry\(id\)/);
  assert.match(reports, /error instanceof Error \? error.message : "Üretim girdisi silinirken/);
  assert.match(filling, /await deleteProductionEntry\(record.productionEntryId\)/);
  assert.match(filling, /title: "Satır silinemedi", description: errorMessage\(error\)/);
});

function pageCallback(relative, name, deps) {
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)', relative), 'utf8');
  const tree = ts.createSourceFile(relative, page, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let expression;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(tree) === name) expression = node.initializer.getText(tree); ts.forEachChild(node, visit); }; visit(tree);
  assert.ok(expression, name);
  return Function(...Object.keys(deps), ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(...Object.values(deps));
}
for (const page of ['reports', 'filling']) test(`${page} ekranının gerçek silme handlerı alan sırası değişse de bağlı kayıtları birlikte kaldırır`, async () => {
  const fixture = storeFixture(); await callback('addProductionEntry', fixture.deps)(payload());
  const beforeRead = fixture.deps.getDoc;
  fixture.deps.getDoc = async key => {
    const before = await beforeRead(key);
    if (key === 'productionEntries/filling-line-r' && before.exists()) fixture.records.set(key, reversedKeys(fixture.records.get(key)));
    return before;
  };
  const messages = [], deleteProductionEntry = callback('deleteProductionEntry', fixture.deps);
  if (page === 'reports') {
    const confirm = pageCallback('detailed-reports/page.tsx', 'handleConfirmDelete', {
      entryToDelete: 'filling-line-r', selectedEntryIds: new Set(), deleteProductionEntry,
      deleteLock: { current: false }, setIsDeleting: () => {},
      toast: value => messages.push(value), handleFetchData: () => {}, setSelectedEntryIds: () => {}, setIsAlertOpen: () => {}, setEntryToDelete: () => {},
    });
    await confirm();
  } else {
    const remove = pageCallback('dolum-hatti-verileri/page.tsx', 'removeRow', {
      canDelete: true, saveLock: { current: false }, window: { confirm: () => true }, setSavingId: () => {}, deleteProductionEntry,
      deleteDoc: () => { throw new Error('Bağlı kayıt ayrı silinmemeli'); }, doc: () => {}, db: {}, toast: value => messages.push(value), errorMessage: error => error.message,
    });
    await remove({ id: 'r', productionEntryId: 'filling-line-r', workOrderNumber: '260150' });
  }
  assert.equal(messages.length, 1); assert.notEqual(messages[0].variant, 'destructive');
  assert.equal(fixture.records.has('productionEntries/filling-line-r'), false);
  assert.equal(fixture.records.has('fillingLineRecords/r'), false);
  assert.equal(fixture.records.get('workOrders/w').produced, 0);
});
test('yalnız dolum silme yetkisi normal üretim kayıtlarını silemez', async () => {
  const fixture = storeFixture({ permission: key => key === 'delete_filling_line_records' });
  await assert.rejects(callback('deleteProductionEntry', fixture.deps)('normal-entry'), /yetkiniz/);
});

function bulkDeleteFixture(deleteEntry, refresh = async () => {}) {
  const selection = new Set(['a', 'b', 'c']), messages = [], busy = [], lock = { current: false };
  let selected = selection, closed = false;
  const confirm = pageCallback('detailed-reports/page.tsx', 'handleConfirmDelete', {
    entryToDelete: null, selectedEntryIds: selection, deleteProductionEntry: deleteEntry,
    deleteLock: lock, setIsDeleting: value => busy.push(value), toast: value => messages.push(value), handleFetchData: refresh,
    setSelectedEntryIds: change => { selected = typeof change === 'function' ? change(selected) : change; },
    setIsAlertOpen: open => { closed = !open; }, setEntryToDelete: () => {},
  });
  return { confirm, messages, busy, lock, selected: () => [...selected], closed: () => closed };
}
test('çoklu silmede aynı iş emri sürümüyle çakışan işlemler paralel başlamaz, çift tıklama yeni kuyruk açmaz', async () => {
  let version = 0, active = 0, peak = 0, refreshes = 0; const calls = [];
  const f = bulkDeleteFixture(async id => {
    const base = version; calls.push(id); active++; peak = Math.max(peak, active);
    await new Promise(setImmediate);
    if (base !== version) throw new Error('the stored version does not match the required base version');
    version++; active--;
  }, async () => { refreshes++; });
  await Promise.all([f.confirm(), f.confirm()]);
  assert.deepEqual(calls, ['a', 'b', 'c']); assert.equal(peak, 1); assert.equal(version, 3);
  assert.equal(refreshes, 1); assert.deepEqual(f.selected(), []); assert.deepEqual(f.busy, [true, false]); assert.equal(f.lock.current, false);
  assert.equal(f.messages.length, 1); assert.match(f.messages[0].description, /3 üretim/);
});
test('çoklu silmede değişen satırda durulur, kalan seçimler korunur ve kısmi başarı açıkça bildirilir', async () => {
  const calls = []; let refreshes = 0;
  const f = bulkDeleteFixture(async id => { calls.push(id); if (id === 'b') throw new Error('Kayıt değişti. Yenileyip tekrar deneyin.'); }, async () => { refreshes++; });
  const log = console.error; console.error = () => {}; try { await f.confirm(); } finally { console.error = log; }
  assert.deepEqual(calls, ['a', 'b']); assert.deepEqual(f.selected(), ['b', 'c']); assert.equal(refreshes, 1);
  assert.equal(f.messages[0].variant, 'destructive'); assert.match(f.messages[0].description, /1 kayıt silindi; 2 kayıt silinmedi/);
  assert.match(f.messages[0].description, /Kayıt değişti/); assert.equal(f.lock.current, false); assert.equal(f.closed(), true);
});
test('ilk satır silinemezse kalanlara dokunulmaz ve seçimler temizlenmez', async () => {
  let calls = 0, refreshes = 0;
  const f = bulkDeleteFixture(async () => { calls++; throw new Error('permission-denied'); }, async () => { refreshes++; });
  const log = console.error; console.error = () => {}; try { await f.confirm(); } finally { console.error = log; }
  assert.equal(calls, 1); assert.equal(refreshes, 0); assert.deepEqual(f.selected(), ['a', 'b', 'c']);
  assert.equal(f.messages[0].variant, 'destructive'); assert.equal(f.lock.current, false);
});
test('silme başarılı ama liste yenileme başarısızsa silmeler tekrarlanmaz ve kilit açılır', async () => {
  const calls = [];
  const f = bulkDeleteFixture(async id => { calls.push(id); }, async () => { throw new Error('offline'); });
  await f.confirm(); assert.deepEqual(calls, ['a', 'b', 'c']); assert.deepEqual(f.selected(), []);
  assert.equal(f.messages[0].title, 'Başarılı'); assert.equal(f.messages[1].title, 'Liste yenilenemedi'); assert.equal(f.lock.current, false);
});
test('aynı kimlikle farklı adet gönderilirse başarılıymış gibi kabul edilmez', async () => {
  const fixture = storeFixture(); const add = callback('addProductionEntry', fixture.deps);
  await add(payload());
  await assert.rejects(add({ ...payload(), metrics: { Üretim: 2000, Hurda: 5 } }), /farklı üretim/);
  assert.equal(fixture.records.get('workOrders/w').produced, 1000);
});
test('güvenli tamsayı sınırını aşan üretim kaydedilmez', async () => {
  const fixture = storeFixture();
  await assert.rejects(callback('addProductionEntry', fixture.deps)({ ...payload(), metrics: { Üretim: Number.MAX_SAFE_INTEGER + 1, Hurda: 5 } }), /Geçersiz/);
  assert.equal(fixture.records.size, 1);
});
test('kapsül paketleme düzeltmesi stok farkını aynı transaction içinde uygular', async () => {
  const fixture = storeFixture(); const data = payload(); data.metrics.Kalibre = 'SP'; data.metrics['Paket Tipi'] = 'Bulk';
  await callback('addProductionEntry', fixture.deps)(data);
  assert.equal(fixture.records.get('capsuleInventory/SP_Bulk').quantity, 1000);
  await callback('updateProductionEntry', fixture.deps)('filling-line-r', { metrics: { ...data.metrics, Üretim: 900 } }, { id: 'r', data: { values: { production: '900' } } });
  assert.equal(fixture.records.get('capsuleInventory/SP_Bulk').quantity, 900);
  assert.equal(fixture.records.get('workOrders/w').produced, 900);
  assert.equal(fixture.readsAfterWrites(), 0);
});
test('eski iş emri numarasıyla bağlı üretim varken iş emri silinmez', async () => {
  const fixture = storeFixture(); let queries = 0;
  Object.assign(fixture.deps, { query: (...parts) => parts, where: (...parts) => parts, limit: () => 'limit', getDocs: async () => ({ empty: ++queries !== 2 }), setState: () => {} });
  const result = await callback('deleteWorkOrder', fixture.deps)('w');
  assert.equal(result.success, false);
  assert.match(result.error, /verileri/);
  assert.ok(fixture.records.has('workOrders/w'));
});
test('iş emri silme kontrolü sırasında yeni giriş yapılırsa silme durdurulur', async () => {
  const fixture = storeFixture();
  Object.assign(fixture.deps, { query: (...parts) => parts, where: (...parts) => parts, limit: () => 'limit', getDocs: async () => { fixture.records.set('workOrders/w', { ...fixture.records.get('workOrders/w'), productionRevision: 1 }); return { empty: true }; }, setState: () => {} });
  const result = await callback('deleteWorkOrder', fixture.deps)('w');
  assert.equal(result.success, false); assert.match(result.error, /değişti/);
  assert.ok(fixture.records.has('workOrders/w'));
});
test('iş emri yeniden hesaplanırken Firestore kimliği hesaba katılır', async () => {
  const fixture = storeFixture();
  fixture.records.set('productionEntries/a', { machine: 'Paketleme 1', department: 'Paketleme', workOrderId: 'w', metrics: { Üretim: 1000, Hurda: 5 } });
  const queries = [];
  Object.assign(fixture.deps, { query: (...parts) => parts, where: (...parts) => parts, or: (...parts) => parts, getDocs: async q => { queries.push(q); return { docs: [{ id: 'a', data: () => fixture.records.get('productionEntries/a') }] }; }, calculateDepartmentCapacities: () => ({}), calculateEstimatedRemainingTime: () => ({}), setState: () => {} });
  await callback('_recalculateAndSaveWorkOrder', fixture.deps)('w', fixture.deps.state.machines, [], [], []);
  assert.equal(fixture.records.get('workOrders/w').produced, 1000);
  assert.deepEqual(queries, [['productionEntries', [['workOrderId', '==', 'w'], ['workOrderCustomId', '==', 'w'], ['workOrderId', '==', '260150'], ['workOrderCustomId', '==', '260150']]]]);
});
test('eşzamanlı giriş sırasında eski yeniden-hesaplama yeni toplamları ezmez', async () => {
  const fixture = storeFixture();
  Object.assign(fixture.deps, { query: () => 'query', where: () => 'filter', or: () => 'or', getDocs: async () => { fixture.records.set('workOrders/w', { id_custom: '260150', produced: 1234, productionRevision: 1 }); return { docs: [] }; }, calculateDepartmentCapacities: () => ({}), calculateEstimatedRemainingTime: () => ({}), setState: () => {} });
  await callback('_recalculateAndSaveWorkOrder', fixture.deps)('w', [], [], [], []);
  assert.equal(fixture.records.get('workOrders/w').produced, 1234);
});
test('manuel hesaplama geçmişi korur ve değişmeyen toplamı veya liste kapsamını yeniden yazmaz', async () => {
  const fixture = storeFixture();
  const entry = { id: 'old', machine: 'Paketleme 1', department: 'Paketleme', workOrderCustomId: '260150', metrics: { Üretim: 1000, Hurda: 5 } };
  const reads = [];
  let writes = 0;
  const originalTransaction = fixture.deps.runTransaction;
  Object.assign(fixture.deps, {
    getItems: async name => { reads.push(name); return name === 'workOrders' ? [{ id: 'w', ...fixture.records.get('workOrders/w') }] : name === 'productionEntries' ? [entry] : fixture.deps.state.machines; },
    runTransaction: (db, fn) => originalTransaction(db, tx => fn({ ...tx, update: (...args) => { writes++; tx.update(...args); } })),
    fetchWorkOrders: () => assert.fail('Mevcut liste kapsamı değiştirilmemeli'),
    fetchRecentProductionEntries: () => assert.fail('Üretim listesi bu sayfada okunmamalı'),
  });
  const recalculate = callback('recalculateAllWorkOrderTotals', fixture.deps);
  await recalculate(); await recalculate();
  assert.equal(writes, 1);
  assert.equal(fixture.records.get('workOrders/w').produced, 1000);
  assert.equal(reads.filter(name => name === 'productionEntries').length, 2);
});
test('son üretim listesi filtre yoksa 15, filtre varsa önceki 50 kayıt kapsamını okur', async () => {
  const fixture = storeFixture();
  const limits = [];
  Object.assign(fixture.deps, { lastFiltersRef: { current: {} }, orderBy: () => null, limit: n => n, query: (...args) => args, getDocs: async args => { limits.push(args.at(-1)); return { docs: [] }; }, setState: () => {} });
  const fetch = callback('fetchRecentProductionEntries', fixture.deps);
  await fetch({ machine: 'all' }); await fetch({ machine: 'Paketleme 1' }); await fetch({ limit: 500 });
  assert.deepEqual(limits, [15, 50, 50]);
});
test('adetlerin binlik ayracı her dolum toplamında aynı okunur', () => {
  const { parseFillingLineNumber, fillingLineValuesTotal } = load('filling-line');
  assert.equal(parseFillingLineNumber('1.000'), 1000);
  assert.equal(parseFillingLineNumber('1.000.000'), 1000000);
  assert.equal(parseFillingLineNumber('1000.0'), 1000);
  assert.equal(fillingLineValuesTotal(fields, values, 'production'), 1000);
});
test('paketlenen A kalite adedinden hurda ikinci kez düşülmez', () => {
  const m = machine([metric('Üretim', 'primary'), metric('Hurda', 'scrap')]);
  assert.equal(calculations.calculateGoodProduction(m, { metrics: { Üretim: 1000, Hurda: 5 } }), 1000);
  assert.equal(calculations.calculateGoodProduction({ ...m, name: 'Pres', department: 'Pres' }, { metrics: { Üretim: 1000, Hurda: 5 } }), 995);
});
test('eski dolum paketleme kaydındaki ikinci seçim alanı B kalite olarak hesaplanır', () => {
  const m = machine([metric('Üretim', 'primary'), metric('İkinci Seçim Hurda', 'secondary_scrap'), metric('Hurda', 'scrap')]);
  const result = calculations.calculateProductionEntryTotals(m, { id: 'filling-line-legacy', metrics: { Üretim: 1000, 'İkinci Seçim Hurda': 20, Hurda: 5 } });
  assert.equal(result.bQuality, 20); assert.equal(result.scrap, 5);
});
test('rapor verileri ortak son-kayıt listesine bağlı değildir; yeniden hesaplama kimliği ve revision koruması vardır', () => {
  const report = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/detailed-reports/page.tsx'), 'utf8');
  assert.match(report, /const \[productionEntries, setReportEntries\]/);
  assert.match(report, /request === reportRequest.current/);
  assert.match(source, /currentOrder = \{ \.\.\.workOrderDoc.data\(\), id: orderId \}/);
  assert.match(source, /latest.data\(\).productionRevision/);
});
