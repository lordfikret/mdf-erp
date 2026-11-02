const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const m = new Module(path.join(root, 'lib/cup-shipment-reads.ts'), module);
m.filename = path.join(root, 'lib/cup-shipment-reads.ts');
m._compile(ts.transpileModule(read('lib/cup-shipment-reads.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, m.filename);
const helpers = m.exports;
const now = new Date('2026-11-02T12:00:00.000Z');
const row = (id, status = 'Onay Bekliyor', submissionTimestamp = now.toISOString()) => ({ id, status, submissionTimestamp });

test('rozetler eski 45 günlük politikayla aynı; onay, red ve şartlı aşamalar karışmaz', () => {
  const cutoff = new Date(now); cutoff.setDate(cutoff.getDate() - 45);
  const rows = [row('qc'), row('hold', 'Beklemede'), row('kk', 'Şartlı Kabul Bekliyor (KK)'), row('kf', 'Kapsül Fabrikası Onayı Bekliyor'), row('kfc', 'Şartlı Kabul Bekliyor (KF)'), row('ok', 'Onaylandı'), row('red', 'Reddedildi'), row('edge', 'Beklemede', cutoff.toISOString()), row('old', 'Onay Bekliyor', new Date(cutoff.getTime() - 1).toISOString()), row('bad', 'Onay Bekliyor', 'bad'), row('no-status', undefined)];
  rows[10].status = undefined;
  const expected = { qcCount: 3, kkConditionalCount: 1, kfCount: 1, kfConditionalCount: 1 };
  assert.deepEqual(helpers.cupShipmentBadgeCounts(rows, now), expected);
  // Old implementation: not-in terminal statuses, followed by the exact date filter.
  const old = rows.filter(r => r.status && !['Onaylandı', 'Reddedildi'].includes(r.status)).filter(r => Number.isFinite(Date.parse(r.submissionTimestamp)) && Date.parse(r.submissionTimestamp) >= +cutoff);
  assert.deepEqual(helpers.cupShipmentBadgeCounts(old, now), expected);
  assert.ok(helpers.cupShipmentBadgeStart(now) <= cutoff.toISOString());
  assert.deepEqual(helpers.cupShipmentBadgeCounts(rows, new Date(+now + 46 * 86400000)), { qcCount: 0, kkConditionalCount: 0, kfCount: 0, kfConditionalCount: 0 });
});

test('aynı anda rozet isteyenler tek abonelik kullanır; son sahip çıkınca durur, geç sonuç yok sayılır', () => {
  const streams = [], counts = [], errors = [];
  const reader = helpers.createCupShipmentBadgeReader((from, receive, fail) => { const stream = { from, receive, fail, stopped: 0 }; streams.push(stream); return () => stream.stopped++; }, value => counts.push(value), error => errors.push(error), () => now);
  const a = reader.acquire(), b = reader.acquire();
  try {
    assert.equal(streams.length, 1); // even before the first snapshot
    streams[0].receive([row('a')]); assert.equal(counts.at(-1).qcCount, 1);
    a(); a(); assert.equal(streams[0].stopped, 0);
    streams[0].receive([row('a'), row('b')]); assert.equal(counts.at(-1).qcCount, 2);
    streams[0].fail(new Error('offline')); assert.equal(errors.length, 1); assert.equal(counts.at(-1).qcCount, 2);
    b(); assert.equal(streams[0].stopped, 1);
    streams[0].receive([]); assert.equal(counts.at(-1).qcCount, 2);
    const c = reader.acquire(); assert.equal(streams.length, 2); c();
  } finally { reader.dispose(); }
});

test('provider kapanışı ve geciken eski cleanup yeni aboneliği kapatmaz', () => {
  const streams = [];
  const reader = helpers.createCupShipmentBadgeReader((from, receive) => { const s = { receive, stopped: 0 }; streams.push(s); return () => s.stopped++; }, () => {}, () => {}, () => now);
  const old = reader.acquire(); reader.dispose();
  const fresh = reader.acquire(); old(); assert.equal(streams[1].stopped, 0);
  fresh(); assert.equal(streams[1].stopped, 1); reader.dispose();
});

test('açık kalan sekmede tarih penceresi günlük ilerler; dakika başına Firestore sorgusu açılmaz', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let clock = now; const streams = [], values = [];
  const reader = helpers.createCupShipmentBadgeReader((from, receive) => { const s = { from, receive, stopped: 0 }; streams.push(s); return () => s.stopped++; }, value => values.push(value), () => {}, () => clock);
  const release = reader.acquire();
  try {
    streams[0].receive([row('qc')]);
    t.mock.timers.tick(60000 * 10); assert.equal(streams.length, 1);
    clock = new Date(+now + 86400000); t.mock.timers.tick(60000);
    assert.equal(streams.length, 2); assert.equal(streams[0].stopped, 1); assert.ok(streams[1].from > streams[0].from);
    streams[1].receive([row('qc'), row('new')]); streams[0].receive([]); assert.equal(values.at(-1).qcCount, 2);
    release(); assert.equal(streams[1].stopped, 1);
  } finally { reader.dispose(); }
});

function storeAction(name, deps) {
  const source = read('lib/store.tsx'), ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) expression = node.initializer.getText(ast); ts.forEachChild(node, visit); }; visit(ast);
  assert.ok(expression, name);
  const code = ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return Function(...Object.keys(deps), code)(...Object.values(deps));
}
function fixture() {
  let state = { cupShipments: [row('existing')], dataLoaded: {}, isFetchingCupShipments: false, cupShipmentLoadError: null };
  const streams = [], cupListRequestRef = { current: { version: 0 } };
  const action = storeAction('fetchAndSetCupShipments', { React: { useCallback: fn => fn }, db: {}, cupListRequestRef, cupShipmentDateBounds: helpers.cupShipmentDateBounds, setState: fn => { state = fn(state); }, collection: (_, name) => name, where: (field, op, value) => ({ field, op, value }), orderBy: (field, order) => ({ field, order }), query: (collection, ...constraints) => ({ collection, constraints }), onSnapshot: (query, receive, fail) => { const stream = { query, receive, fail, stopped: 0 }; streams.push(stream); return () => stream.stopped++; } });
  return { action, streams, state: () => state };
}
const snapshot = rows => ({ docs: rows.map(value => ({ id: value.id, data: () => value })) });

test('liste tek tarih sorgusudur; queryTimestamp gerektirmez, 1000 satırda kesmez', async () => {
  const f = fixture(); const date = new Date('2026-10-01T12:00:00Z');
  const release = await f.action({ from: date, to: date });
  const s = f.streams[0]; assert.equal(f.streams.length, 1); assert.equal(s.query.collection, 'cupShipments');
  assert.deepEqual(s.query.constraints.map(c => c.field), ['submissionTimestamp', 'submissionTimestamp', 'submissionTimestamp']);
  const rows = Array.from({ length: 1201 }, (_, i) => row('legacy-' + i, i % 2 ? 'Reddedildi' : 'Onaylandı', date.toISOString()));
  s.receive(snapshot(rows)); assert.equal(f.state().cupShipments.length, 1201); assert.equal(f.state().dataLoaded.cupShipments, true); assert.equal(f.state().isFetchingCupShipments, false); release();
});

test('tarih değişince önceki liste kapanır ve geciken snapshot yeni veriyi ezemez', async () => {
  const f = fixture(); const first = await f.action({ from: new Date('2026-10-01') });
  const second = await f.action({ from: new Date('2026-10-02') });
  assert.equal(f.streams[0].stopped, 1); f.streams[1].receive(snapshot([row('new-scope')]));
  f.streams[0].receive(snapshot([row('old-scope')])); first();
  assert.equal(f.state().cupShipments[0].id, 'new-scope'); assert.equal(f.streams[1].stopped, 0);
  second(); f.streams[1].receive(snapshot([])); assert.equal(f.state().cupShipments[0].id, 'new-scope');
});

test('boş tarih geçmiş taraması açmaz; bağlantı hatası mevcut kayıtları silmez', async () => {
  const f = fixture(); await f.action(undefined); assert.equal(f.streams.length, 0); assert.deepEqual(f.state().cupShipments, []);
  const release = await f.action({ from: new Date('2026-10-02') });
  f.streams[0].receive(snapshot([row('keep')]));
  const log = console.error; console.error = () => {};
  try { f.streams[0].fail(new Error('offline')); } finally { console.error = log; }
  assert.equal(f.state().cupShipments[0].id, 'keep'); assert.ok(f.state().cupShipmentLoadError); assert.equal(f.state().isFetchingCupShipments, false); release();
});

test('rozet sorgusu ilk snapshot beklerken de paylaşılır ve liste yüklenmiş sayılmaz', async () => {
  let state = { dataLoaded: { cupShipments: false } }; const streams = [], cupBadgeReaderRef = { current: null };
  const action = storeAction('fetchCupShipments', { React: { useCallback: fn => fn }, cupBadgeReaderRef, createCupShipmentBadgeReader: helpers.createCupShipmentBadgeReader, db: {}, setState: fn => { state = fn(state); }, collection: (_, name) => name, where: (field, op, value) => ({ field, op, value }), query: (collection, ...constraints) => ({ collection, constraints }), onSnapshot: (query, receive, fail) => { streams.push({ query, receive, fail }); return () => {}; } });
  const a = await action(), b = await action();
  try { assert.equal(streams.length, 1); assert.equal(streams[0].query.constraints[0].field, 'submissionTimestamp'); assert.equal(streams[0].query.constraints.length, 1); streams[0].receive(snapshot([row('a', 'Onay Bekliyor', new Date().toISOString())])); assert.equal(state.pendingQcApprovalCount, 1); assert.equal(state.dataLoaded.cupShipments, false); } finally { a(); b(); cupBadgeReaderRef.current.dispose(); }
});

test('QR tek kayıt okumaya devam eder; otomatik Cup geçmiş migrasyonu ve çift rozet aboneliği kaldırılmıştır', () => {
  const global = read('components/global-data-loader.tsx'), page = read('app/(dashboard)/cup-ors-sevkiyat/page.tsx'), qr = read('app/(dashboard)/cup-ors-sevkiyat/qr/[token]/page.tsx');
  assert.doesNotMatch(global, /collection\(db, 'cupShipments'\)/);
  assert.match(global, /if \(cancelled\) unsubscribe\(\)/); assert.match(global, /release\?\.\(\)/);
  assert.doesNotMatch(page, /fetchCupShipments\(/); assert.match(page, /if \(cancelled\) unsub\(\)/);
  assert.match(page, /role="alert"/); assert.match(qr, /where\('qrToken', '==', token\), limit\(1\)/);
  assert.match(qr, /reviewCupShipment\(shipment.id, decision, notes, 'qr', shipment.status\)/);
});
