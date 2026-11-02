const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const file = path.join(root, 'lib/scoped-reader.ts'), m = new Module(file, module); m.filename = file;
m._compile(ts.transpileModule(read('lib/scoped-reader.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
const helpers = m.exports;
function callback(name, deps) {
  const ast = ts.createSourceFile('store.tsx', read('lib/store.tsx'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let expression;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) expression = node.initializer.getText(ast); ts.forEachChild(node, visit); }; visit(ast);
  assert.ok(expression, name);
  return Function(...Object.keys(deps), ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(...Object.values(deps));
}
test('kapsam aynıysa ilk cevap gelmeden paylaşılır, tarih değişince önceki dinleyici kapanır', () => {
  const streams = [], values = [], errors = [];
  const reader = helpers.createScopedReader((scope, receive, fail) => { const s = { scope, receive, fail, stopped: 0 }; streams.push(s); return () => s.stopped++; }, x => values.push(x), x => errors.push(x));
  const a = reader.acquire('day1', 1), b = reader.acquire('day1', 1);
  assert.equal(streams.length, 1); a(); assert.equal(streams[0].stopped, 0);
  const c = reader.acquire('day2', 2); assert.equal(streams[0].stopped, 1);
  streams[1].receive('new'); streams[0].receive('old'); b(); assert.deepEqual(values, ['new']); assert.equal(streams[1].stopped, 0);
  c(); c(); streams[1].receive('late'); assert.deepEqual(values, ['new']); assert.equal(streams[1].stopped, 1); reader.dispose();
});
test('aynı iş emri sorgusu tekrar açılmaz; hata alan kapsam aynı tarihle yeniden denenebilir', () => {
  const streams = [], values = [];
  const reader = helpers.createScopedReader((scope, receive, fail) => { const s = { receive, fail, stopped: 0 }; streams.push(s); return () => s.stopped++; }, x => values.push(x), () => {});
  reader.ensure('w', 1); reader.ensure('w', 1); assert.equal(streams.length, 1);
  streams[0].receive('keep'); streams[0].fail(new Error('offline')); assert.deepEqual(values, ['keep']);
  reader.ensure('w', 1); assert.equal(streams.length, 2); assert.equal(streams[0].stopped, 1);
  reader.dispose(); streams[1].receive('late'); assert.deepEqual(values, ['keep']);
});
test('tarih sınırları tam günü içerir ve tarih yoksa geçmiş sorgusu gerektirmez', () => {
  assert.equal(helpers.dateReadBounds(), null);
  const bounds = helpers.dateReadBounds({ from: new Date(2026, 10, 2, 12) });
  assert.equal(new Date(bounds.from).getHours(), 0); assert.equal(new Date(bounds.to).getHours(), 23); assert.equal(new Date(bounds.to).getMilliseconds(), 999);
  assert.throws(() => helpers.dateReadBounds({ from: new Date('bad') }), /Geçerli/);
  assert.throws(() => helpers.dateReadBounds({ from: new Date(2026, 10, 3), to: new Date(2026, 10, 2) }), /Geçerli/);
});
test('sadece eşzamanlı raporlar paylaşılır; sonraki rapor yeni veri okur, hata cache olmaz', async () => {
  const once = helpers.createReadCoalescer(); let resolve, reads = 0;
  const read = () => { reads++; return new Promise(done => { resolve = done; }); };
  const a = once('w', read), b = once('w', read); assert.equal(a, b); await Promise.resolve(); assert.equal(reads, 1);
  resolve([1]); assert.deepEqual(await a, [1]); assert.deepEqual(await once('w', async () => [2]), [2]);
  await assert.rejects(once('w', async () => { throw new Error('offline'); })); assert.deepEqual(await once('w', async () => [3]), [3]);
});
const snap = rows => ({ docs: rows.map(row => ({ id: row.id, data: () => row })) });
function reports() {
  let state = { productionEntries: [{ id: 'keep' }], isFetchingProductionEntries: false };
  const queries = [], pending = [], productionReadsRef = { current: helpers.createReadCoalescer() }, productionReadVersionRef = { current: 0 };
  const deps = { React: { useCallback: fn => fn }, db: {}, productionReadsRef, productionReadVersionRef, dateReadBounds: helpers.dateReadBounds, setState: fn => { state = fn(state); }, collection: (_, name) => name, doc: (_, name, id) => ({ name, id }), getDoc: async () => ({ exists: () => true, data: () => ({ id_custom: '260150' }) }), where: (field, op, value) => ({ field, op, value }), or: (...parts) => ({ or: parts }), query: (collection, ...constraints) => ({ collection, constraints }), orderBy: (field, order) => ({ field, order }), getDocs: query => { queries.push(query); return new Promise((resolve, reject) => pending.push({ resolve, reject })); }, startOfDay: d => new Date(helpers.dateReadBounds({ from: d }).from), endOfDay: d => new Date(helpers.dateReadBounds({ from: d }).to), parseTurkishDate: x => new Date(x) };
  return { action: callback('fetchAndSetProductionEntries', deps), queries, pending, state: () => state };
}
const scope = override => ({ date: undefined, selectedWorkOrder: 'all', selectedCategory: 'all', selectedHat: 'all', selectedDepartment: 'all', selectedMachine: 'all', ...override });
test('tarih ve iş emri olmadan bütün üretim koleksiyonu okunmaz', async () => {
  const f = reports(); assert.deepEqual(await f.action(scope()), []); assert.equal(f.queries.length, 0);
});
test('iş emri raporu bütün eski/yeni kimlikleri tek OR sorgusunda, limitsiz okur', async () => {
  const f = reports(), task = f.action(scope({ selectedWorkOrder: 'doc-w' }));
  await new Promise(setImmediate); assert.equal(f.queries.length, 1);
  assert.deepEqual(f.queries[0].constraints[0].or.map(x => [x.field, x.value]), [['workOrderId', 'doc-w'], ['workOrderCustomId', 'doc-w'], ['workOrderId', '260150'], ['workOrderCustomId', '260150']]);
  f.pending[0].resolve(snap(Array.from({ length: 1201 }, (_, i) => ({ id: '' + i, queryTimestamp: '2026-10-01T12:00:00Z' }))));
  assert.equal((await task).length, 1201); assert.equal(f.state().productionEntries.length, 1201);
});
test('geç gelen eski rapor yeni kapsamı ezmez; okuma hatası mevcut kayıtları silmez', async () => {
  const f = reports(), a = f.action(scope({ date: { from: new Date('2026-10-01') } })), b = f.action(scope({ date: { from: new Date('2026-10-02') } }));
  await new Promise(setImmediate); f.pending[1].resolve(snap([{ id: 'new', queryTimestamp: '2026-10-02T12:00:00Z' }])); await b;
  f.pending[0].resolve(snap([{ id: 'old', queryTimestamp: '2026-10-01T12:00:00Z' }])); await a; assert.equal(f.state().productionEntries[0].id, 'new');
  const failed = f.action(scope({ date: { from: new Date('2026-10-03') } })); await new Promise(setImmediate);
  const log = console.error; console.error = () => {}; try { f.pending[2].reject(new Error('offline')); assert.equal(await failed, undefined); } finally { console.error = log; }
  assert.equal(f.state().productionEntries[0].id, 'new');
});
test('kalıp geçmişi sunucuda tarihli, sınırsızdır; tüm alt sayfalar cleanup yapar', () => {
  const source = read('lib/store.tsx');
  const at = source.indexOf('  const fetchHistoryLogs ='), history = source.slice(at, source.indexOf('  const fetchPartMappings =', at));
  assert.match(history, /where\('createdAt', '>=', bounds.from\)/); assert.match(history, /where\('createdAt', '<=', bounds.to\)/); assert.doesNotMatch(history, /limit\(/);
  for (const [page, name] of [['kovan-pres', 'fetchMoldLogs'], ['cup', 'fetchCupLogs'], ['ors', 'fetchOrsLogs'], ['leadcore', 'fetchLeadcoreLogs'], ['fmj-pres', 'fetchFmjPresLogs'], ['tirnak-acma', 'fetchTirnakAcmaLogs']]) {
    const s = read(`app/(dashboard)/kalip-zimba-takip/${page}/page.tsx`); assert.ok(s.includes(name + '(date)')); assert.ok(s.includes('if (cancelled) stop()')); assert.ok(s.includes('release?.()')); assert.ok(s.includes('historyReadErrors'));
  }
  const analysis = read('app/(dashboard)/kalip-zimba-takip/kalip-zimba-omurleri/page.tsx'); assert.match(analysis, /fetchLogs\(date\)/); assert.match(analysis, /Analiz verileri hazır değil/);
});

test('gerçek geçmiş okuyucusu tarih olmadan sorgulamaz, hatada eski satırları korur', async () => {
  let state = { cupLogs: [{ id: 'keep' }], dataLoaded: {}, historyReadErrors: {} }; const streams = [];
  const action = callback('fetchHistoryLogs', { React: { useCallback: fn => fn }, historyReadersRef: { current: new Map() }, createScopedReader: helpers.createScopedReader, dateReadBounds: helpers.dateReadBounds, db: {}, setState: fn => { state = fn(state); }, collection: (_, name) => name, where: (field, op, value) => ({ field, op, value }), orderBy: (field, order) => ({ field, order }), query: (name, ...constraints) => ({ name, constraints }), onSnapshot: (query, receive, fail) => { const stream = { query, receive, fail, stopped: 0 }; streams.push(stream); return () => stream.stopped++; } });
  const empty = await action('cupLogs'); assert.equal(streams.length, 0); assert.deepEqual(state.cupLogs, []); empty();
  const a = await action('cupLogs', { from: new Date('2026-10-01') });
  assert.deepEqual(streams[0].query.constraints.map(x => x.field), ['createdAt', 'createdAt', 'createdAt']);
  streams[0].receive(snap([{ id: 'keep' }]));
  const b = await action('cupLogs', { from: new Date('2026-10-02') });
  streams[0].receive(snap([{ id: 'late' }])); assert.equal(state.cupLogs[0].id, 'keep');
  const log = console.error; console.error = () => {}; try { streams[1].fail(new Error('offline')); } finally { console.error = log; }
  assert.equal(state.cupLogs[0].id, 'keep'); assert.ok(state.historyReadErrors.cupLogs); assert.equal(state.dataLoaded.cupLogs, true); a(); b();
});

test('gerçek iş emri listesi aynı kapsamı paylaşır ve eski filtre callbacklerini durdurur', async () => {
  let state = { workOrders: [], dataLoaded: {} }; const streams = [];
  const action = callback('fetchWorkOrders', { React: { useCallback: fn => fn }, workOrderReaderRef: { current: null }, createScopedReader: helpers.createScopedReader, db: {}, collection: (_, name) => name, query: (name, ...constraints) => ({ name, constraints }), where: (...parts) => parts, orderBy: (field, order) => ({ field, order }), limit: value => ({ limit: value }), setState: fn => { state = fn(state); }, onSnapshot: (query, receive, fail) => { const s = { query, receive, fail, stopped: 0 }; streams.push(s); return () => s.stopped++; } });
  await action(); await action(); assert.equal(streams.length, 1); assert.equal(streams[0].query.constraints[1].limit, 300);
  await action(undefined, 50); assert.equal(streams[0].stopped, 1); assert.equal(streams[1].query.constraints[1].limit, 50);
  streams[1].receive(snap([{ id: 'new', id_custom: '2', status: 'Devam Ediyor' }]));
  streams[0].receive(snap([{ id: 'old', id_custom: '1', status: 'Devam Ediyor' }])); assert.equal(state.workOrders[0].id, 'new');
});

test('kalite form kaydı günlük/gece vardiyası kapsamını korur; eşzamanlı istekler paylaşılır', () => {
  const page = read('app/(dashboard)/kalite-kontrol-formlari/kayitlar/page.tsx');
  assert.match(page, /concurrentReads.current\('templates'/); assert.match(page, /concurrentReads.current\(`records:\$\{selectedDate\}`/);
  assert.match(page, /where\("date", "in", \[selectedDate, shiftQCDate\(selectedDate, 1\)\]\)/);
});
