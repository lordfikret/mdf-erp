const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
function compile(file, overrides) {
  const m = new Module(file, module); m.paths = module.paths;
  m.require = (name) => Object.hasOwn(overrides, name) ? overrides[name] : name.startsWith('./') ? compile(path.resolve(path.dirname(file), name + '.ts'), overrides) : require(name);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file); return m.exports;
}
function fixture() {
  const data = new Map([
    ['roles/Personel', { permissions: { view_own_overtime: true } }],
    ['overtimePersonnel/p1', { name: 'Ali Veli', userId: 'u1' }],
    ['overtimePersonnel/p2', { name: 'Ali Veli', userId: 'u2' }],
    ['overtimeAccountLinks/u1', { personIds: ['p1'], userId: 'u1', linkedBy: 'admin' }],
    ['overtimeRequests/mixed', { number: 'M1', startDate: '2026-11-14', endDate: '2026-11-14', rows: ['p1', 'p2'].map((id) => ({ id, personId: id, name: 'Ali Veli', date: '2026-11-14', endDate: '2026-11-14', start: '16:00', end: '20:00', breakMinutes: 30, decision: 'pending' })) }],
  ]);
  const actor = { id: 'u1', data: { role: 'Personel', customPermissions: {} } }, queries = [], reads = [];
  const snapshot = (key) => ({ id: key.split('/').at(-1), exists: data.has(key), data: () => data.get(key) });
  const db = { getAll: async (...refs) => { reads.push(...refs); return refs.map(snapshot); }, collection: (name) => {
    let filters = [], cap = Infinity, after = null;
    const q = { doc: (id) => ({ get: async () => snapshot(name + '/' + id), toString: () => name + '/' + id }),
      where: (field, op, value) => { filters.push([field, op, value]); return q; }, orderBy: () => q,
      limit: (value) => { cap = value; return q; }, startAfter: (...value) => { after = value; return q; },
      get: async () => { queries.push({ name, filters, cap, after }); const docs = [...data.keys()].filter((key) => key.startsWith(name + '/')).map(snapshot).filter((s) => filters.every(([f, op, v]) => op === '==' ? s.data()[f] === v : op === '>=' ? s.data()[f] >= v : s.data()[f] <= v)).slice(0, cap); return { docs, size: docs.length }; } };
    // getAll receives document references; stringify them in the mock.
    return q;
  } };
  const getAll = db.getAll; db.getAll = (...refs) => getAll(...refs.map(String));
  class PushError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
  const route = compile(path.resolve(__dirname, '../src/app/api/overtime/mine/route.ts'), {
    '@/lib/push-server': { pushActor: async (request) => { if (request.headers.get('authorization') !== 'Bearer valid') throw new PushError('Oturum gerekli.', 401); return actor; }, pushDatabase: () => db, PushError },
    'firebase-admin/firestore': { FieldPath: { documentId: () => '__name__' } },
    '@/lib/overtime-own': compile(path.resolve(__dirname, '../src/lib/overtime-own.ts'), {}),
  });
  const get = (suffix = '', token = true) => route.GET(new Request('http://localhost:3000/api/overtime/mine?from=2026-11-01&to=2026-11-30' + suffix, { headers: token ? { Authorization: 'Bearer valid' } : {} }));
  return { actor, queries, reads, data, get };
}
test('kişisel mesai API doğrulanmış hesabı esas alır, kullanıcı parametresi başkasını açmaz', async () => {
  const f = fixture(), response = await f.get('&userId=u2&personId=p2'), result = await response.json();
  assert.equal(response.status, 200); assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal(result.rows.length, 1); assert.deepEqual(result.rows[0].rows.map((r) => r.personId), ['p1']);
  assert.equal(f.queries.some((q) => q.name === 'overtimePersonnel'), false);
  assert.equal(f.queries.find((q) => q.name === 'overtimeRequests').cap, 50);
});
test('kişisel mesai API oturumsuz veya yetki geri alınmışsa kayıt okumaz', async () => {
  const f = fixture(); assert.equal((await f.get('', false)).status, 401); assert.equal(f.queries.length, 0);
  f.actor.data.customPermissions.view_own_overtime = false;
  assert.equal((await f.get()).status, 403); assert.equal(f.queries.length, 0);
});
test('kişisel mesai API aynı isimde fakat eşleştirilmemiş hesabı geçmişe dahil etmez', async () => {
  const f = fixture(); f.data.delete('overtimeAccountLinks/u1');
  assert.equal((await (await f.get()).json()).rows.length, 0);
});
test('ERP hesabıyla doğrudan oluşturulan personel kimliği eski kayıtlarına eşleşme olmadan erişir', async () => {
  const f = fixture(); f.data.delete('overtimeAccountLinks/u1');
  f.data.get('overtimeRequests/mixed').rows[0].personId = 'user-u1';
  const result = await (await f.get()).json();
  assert.deepEqual(result.rows[0].rows.map((r) => r.personId), ['user-u1']);
});
test('mesai personel listesinden silinmek kişisel geçmiş mesai erişimini kaldırmaz', async () => {
  const f = fixture(); f.data.set('overtimePersonnel/p1', { name: 'Ali Veli', userId: 'u1', deleted: true, active: false });
  const result = await (await f.get()).json();
  assert.equal(result.rows.length, 1); assert.equal(result.rows[0].rows[0].personId, 'p1');
});
test('önceki ay başlayan karma tarihli talebin bu ay reddedilen kendi satırı kaybolmaz', async () => {
  const f = fixture(), record = f.data.get('overtimeRequests/mixed');
  record.startDate = '2026-10-31'; record.endDate = '2026-12-01'; record.rows[0].decision = 'rejected';
  const result = await (await f.get()).json();
  assert.equal(result.rows.length, 1); assert.equal(result.rows[0].rows[0].decision, 'rejected');
  assert.deepEqual(f.queries.find((q) => q.name === 'overtimeRequests').filters, [['endDate', '>=', '2026-11-01']]);
});
test('kişisel mesai sayfalama ilk sayfayı ve rezervasyonları tekrar indirmez; geçersiz cursor reddedilir', async () => {
  const f = fixture(); assert.equal((await f.get('&cursor=2026-11-14|mixed')).status, 200);
  assert.equal(f.queries.filter((q) => q.name === 'overtimeRequests').length, 1); assert.equal(f.reads.length, 0);
  assert.equal((await f.get('&cursor=2026-11-14|../private')).status, 400);
});
