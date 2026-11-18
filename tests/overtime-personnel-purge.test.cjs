const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
function load(file, overrides = {}) {
  const m = new Module(file, module); m.paths = module.paths;
  m.require = (name) => Object.hasOwn(overrides, name) ? overrides[name] : name.startsWith('./') ? load(path.resolve(path.dirname(file), name + '.ts'), overrides) : require(name);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file); return m.exports;
}
const root = path.resolve(__dirname, '../src');
const service = load(path.join(root, 'lib/overtime-personnel-purge.ts'), { 'firebase-admin/firestore': { FieldPath: { documentId: () => '__name__' } } });
const { overtimeNameHash } = load(path.join(root, 'lib/overtime-personnel.ts'));
async function fixture() {
  const hash = await overtimeNameHash('Ali Veli');
  const data = new Map([
    ['users/actor', { name: 'Yetkili', role: 'Mühendis', customPermissions: {} }],
    ['roles/Mühendis', { permissions: { view_overtime: true, manage_overtime_personnel: true, purge_overtime_personnel: true } }],
    ['overtimePersonnel/p1', { name: 'Ali Veli', deleted: true, active: false, updatedAt: '2026-11-15T12:00:00Z', deletedAt: '2026-11-15T12:00:00Z' }],
    ['overtimePersonnelNames/' + hash, { personId: 'p1' }],
    ['overtimeRequests/unrelated', { rows: [{ personId: 'other' }] }],
  ]), writes = [], reads = [];
  let serial = 0;
  const ref = (p) => ({ path: p, id: p.split('/').at(-1), kind: 'doc' });
  const snapshot = (p) => ({ ...ref(p), ref: ref(p), exists: data.has(p), data: () => structuredClone(data.get(p)) });
  const query = (scope, group = false) => {
    const filters = []; let cap = Infinity, low, high;
    const q = { kind: 'query', scope, group, filters,
      doc: (id) => ref(scope + '/' + (id || `event-${++serial}`)),
      select: () => q, orderBy: () => q,
      where: (...args) => { filters.push(args); return q; }, limit: (n) => { cap = n; return q; },
      startAt: (value) => { low = value; return q; }, endAt: (value) => { high = value; return q; },
      evaluate: () => {
        const docs = [...data.keys()].filter((key) => group ? key.split('/').at(-2) === scope : key.startsWith(scope + '/') && key.split('/').length === scope.split('/').length + 1)
          .map(snapshot).filter((item) => (!low || item.id >= low) && (!high || item.id <= high) && filters.every(([field, op, value]) => {
            const found = field.split('.').reduce((value, key) => value?.[key], item.data());
            return op === '==' && found === value;
          })).slice(0, cap);
        return { docs, size: docs.length, empty: docs.length === 0 };
      } };
    return q;
  };
  const db = { collection: (name) => query(name), collectionGroup: (name) => query(name, true),
    runTransaction: async (job) => {
      const pending = [];
      const result = await job({ get: async (target) => { assert.equal(pending.length, 0, 'all reads precede writes'); reads.push(target.kind === 'doc' ? target.path : target.scope); return target.kind === 'doc' ? snapshot(target.path) : target.evaluate(); },
        delete: (target) => pending.push(['delete', target.path]), set: (target, value) => pending.push(['set', target.path, value]) });
      for (const [kind, key, value] of pending) { writes.push([kind, key, value]); if (kind === 'delete') data.delete(key); else data.set(key, structuredClone(value)); }
      return result;
    } };
  const input = { personId: 'p1', name: 'Ali Veli', updatedAt: '2026-11-15T12:00:00Z', deletedAt: '2026-11-15T12:00:00Z', confirmation: 'KALICI SİL' };
  return { db, data, writes, reads, input, hash, run: () => service.purgeUnusedOvertimePerson(db, 'actor', input) };
}
test('kullanılmamış silinmiş deneme kaydı ve ad indeksi atomik kaldırılır, denetim kaydı kalır', async () => {
  const f = await fixture(), originalUser = structuredClone(f.data.get('users/actor'));
  const result = await f.run(); assert.equal(result.deletedCount, 1);
  assert.equal(f.data.has('overtimePersonnel/p1'), false); assert.equal(f.data.has('overtimePersonnelNames/' + f.hash), false);
  assert.deepEqual(f.data.get('users/actor'), originalUser); assert.equal(f.data.has('overtimeRequests/unrelated'), true);
  assert.deepEqual(f.writes.filter(([kind]) => kind === 'delete').map(([, key]) => key).sort(), ['overtimePersonnel/p1', 'overtimePersonnelNames/' + f.hash].sort());
  const audit = f.writes.find(([kind]) => kind === 'set')[2]; assert.equal(audit.actorId, 'actor'); assert.equal(audit.personId, 'p1');
  const person = { id: '', name: 'Ali Veli', department: '', code: '', active: true };
  assert.equal(f.data.has('overtimePersonnelNames/' + await overtimeNameHash(person.name)), false, 'the name is available for re-creation');
});
test('aynı isimdeki kullanılmamış arşiv kopyaları birlikte temizlenir', async () => {
  const f = await fixture(); f.data.set('overtimePersonnel/p2', { ...f.data.get('overtimePersonnel/p1'), name: 'ALİ VELİ' });
  assert.equal((await f.run()).deletedCount, 2); assert.equal(f.data.has('overtimePersonnel/p2'), false);
});
test('özel yetki geri alınmışsa veya yalnızca genel personel yönetimi varsa işlem engellenir', async () => {
  const f = await fixture(); f.data.get('users/actor').customPermissions.purge_overtime_personnel = false;
  await assert.rejects(f.run(), (error) => error.status === 403); assert.equal(f.writes.length, 0);
  delete f.data.get('users/actor').customPermissions.purge_overtime_personnel;
  delete f.data.get('roles/Mühendis').permissions.purge_overtime_personnel;
  await assert.rejects(f.run(), /yetkiniz yok/); assert.equal(f.writes.length, 0);
});
test('onaysız, eski ekran bilgisiyle veya geri yüklenmiş personel silinmez', async () => {
  for (const change of ['confirmation', 'updatedAt', 'active']) {
    const f = await fixture();
    if (change === 'confirmation') f.input.confirmation = 'sil';
    if (change === 'updatedAt') f.data.get('overtimePersonnel/p1').updatedAt = 'yeni';
    if (change === 'active') f.data.get('overtimePersonnel/p1').deleted = false;
    await assert.rejects(f.run()); assert.equal(f.writes.length, 0);
  }
});
test('ERP hesabı, aynı adın farklı yazımı, eşleştirme veya aktif isim kopyası varsa silinmez', async () => {
  for (const change of ['userId', 'account', 'binding', 'alias']) {
    const f = await fixture();
    if (change === 'userId') f.data.get('overtimePersonnel/p1').userId = 'deleted-account';
    if (change === 'account') f.data.set('users/other', { name: ' ALİ VELİ ' });
    if (change === 'binding') f.data.set('overtimeAccountLinks/other', { personIds: ['p1'] });
    if (change === 'alias') f.data.set('overtimePersonnel/p2', { name: 'Ali Veli', deleted: false, active: true });
    await assert.rejects(f.run()); assert.equal(f.writes.length, 0);
  }
});
test('onaylı, reddedilmiş, soft-silinmiş ve eski düzenlemede kaldırılmış mesai geçmişi korunur', async () => {
  for (const kind of ['pending', 'rejected', 'deleted', 'edited', 'approved', 'reservation']) {
    const f = await fixture();
    if (['pending', 'rejected', 'deleted'].includes(kind)) f.data.set('overtimeRequests/history', { deleted: kind === 'deleted', rows: [{ personId: 'p1', decision: kind }] });
    if (kind === 'edited') f.data.set('overtimeRequests/old/events/edit1', { previous: { rows: [{ personId: 'p1' }] } });
    if (kind === 'approved') f.data.set('overtimeApprovedRows/old--r1', { row: { personId: 'p1' } });
    if (kind === 'reservation') f.data.set('overtimeSlots/p1--2026-11-15', { slots: [] });
    await assert.rejects(f.run(), /mesai işlemlerinde kullanılmış/); assert.equal(f.writes.length, 0);
  }
});
test('tamamlanamayan tarama veya başka personele işaret eden ad indeksi silmeye izin vermez', async () => {
  const f = await fixture(); for (let i = 0; i < 1001; i++) f.data.set('overtimeRequests/test-' + i, { rows: [] });
  await assert.rejects(f.run(), /kayıt sınırına/); assert.equal(f.writes.length, 0);
  const second = await fixture(); second.data.set('overtimePersonnelNames/' + second.hash, { personId: 'unrelated' });
  await assert.rejects(second.run(), /Ad|ad kaydı/); assert.equal(second.writes.length, 0);
});
test('bozuk mesai veya eski düzenleme kaydı boş geçmiş kabul edilmez', async () => {
  for (const kind of ['source', 'event']) {
    const f = await fixture();
    if (kind === 'source') f.data.set('overtimeRequests/bad', { rows: 'bozuk' });
    else f.data.set('overtimeRequests/old/events/bad', { previous: { rows: [{}] } });
    await assert.rejects(f.run(), /doğrulanamadı/); assert.equal(f.writes.length, 0);
  }
});
test('kalıcı silme API oturumsuz isteği, bozuk JSON ve aşırı büyük isteği reddeder', async () => {
  const f = await fixture(); class PushError extends Error { constructor(message, status) { super(message); this.status = status; } }
  const route = load(path.join(root, 'app/api/overtime/personnel/purge/route.ts'), {
    '@/lib/push-server': { pushActor: async (request) => { if (request.headers.get('authorization') !== 'Bearer valid') throw new PushError('Oturum gerekli', 401); return { id: 'actor' }; }, pushDatabase: () => f.db, PushError },
    '@/lib/overtime-personnel-purge': service,
  });
  const request = (body, valid = true) => new Request('http://localhost:3000/api/overtime/personnel/purge', { method: 'POST', headers: valid ? { Authorization: 'Bearer valid' } : {}, body });
  assert.equal((await route.POST(request(JSON.stringify(f.input), false))).status, 401);
  assert.equal((await route.POST(request('{'))).status, 400);
  assert.equal((await route.POST(request('x'.repeat(5000)))).status, 413);
  assert.equal(f.writes.length, 0);
  const response = await route.POST(request(JSON.stringify({ ...f.input, actorId: 'forged' })));
  assert.equal(response.status, 200); assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal(f.writes.find(([kind]) => kind === 'set')[2].actorId, 'actor');
});
test('kişisel mesai ayrı rotadır; yönetim sayfası kişisel yetkiliyi oraya yönlendirir', () => {
  const personal = fs.readFileSync(path.join(root, 'app/(dashboard)/mesailerim/page.tsx'), 'utf8');
  const management = fs.readFileSync(path.join(root, 'app/(dashboard)/mesailer/mesailer-workspace.tsx'), 'utf8');
  const nav = fs.readFileSync(path.join(root, 'components/main-nav.tsx'), 'utf8');
  assert.match(personal, /view_own_overtime/); assert.doesNotMatch(personal, /overtime-repository|OvertimeManagement|listOvertimePersonnel/);
  assert.match(management, /router.replace\("\/mesailerim"\)/); assert.doesNotMatch(management, /tab === "mine"|<MyOvertime/);
  assert.match(nav, /name: "Mesai",[\s\S]*?subItems:\s*\[[\s\S]*?name: "Mesai Talepleri", href: "\/mesailer",[\s\S]*?permission: 'view_overtime'/);
  assert.match(nav, /name: "Mesailerim", href: "\/mesailerim",[\s\S]*?permission: 'view_own_overtime'/);
  assert.match(nav, /pathname\.startsWith\(`\$\{link.href\}\/`\)/);
  assert.match(management, /item.deleted &&\s*purge/); assert.match(management, /confirmation === "KALICI SİL"/);
});
test('ana menüde yalnız Mesai grubu vardır; kişisel yetkili yönetim alt sayfasını göremez', () => {
  const file = path.join(root, 'components/main-nav.tsx'), source = fs.readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let links, permissionCheck;
  const visit = (node) => { if (ts.isVariableDeclaration(node)) { if (node.name.getText(ast) === 'mainFactoryLinks') links = node.initializer; if (node.name.getText(ast) === 'canViewPermission') permissionCheck = node.initializer.getText(ast); } ts.forEachChild(node, visit); }; visit(ast);
  const property = (node, name) => node.properties.find((p) => p.name?.getText(ast) === name)?.initializer;
  const names = links.elements.map((node) => property(node, 'name')?.text);
  assert.equal(names.filter((name) => name === 'Mesai').length, 1);
  assert.equal(names.includes('Mesailerim'), false); assert.equal(names.includes('Mesai Talepleri'), false);
  const parent = links.elements.find((node) => property(node, 'name')?.text === 'Mesai');
  assert.deepEqual(property(parent, 'subItems').elements.map((node) => property(node, 'name').text), ['Mesai Talepleri', 'Mesailerim', 'Mesai E-posta Ayarları']);
  const js = ts.transpileModule(`const check = ${permissionCheck};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const check = (permissions) => new Function('hasPermission', `${js};return check;`)((p) => permissions.includes(p));
  assert.equal(check(['view_own_overtime'])('view_overtime'), false);
  assert.equal(check(['view_own_overtime'])('view_own_overtime'), true);
  assert.equal(check(['view_overtime'])('view_own_overtime'), true);
  assert.equal(check([])('view_own_overtime'), false);
  assert.equal(check(['view_overtime', 'approve_overtime'])('manage_overtime_email'), false);
  assert.equal(check(['view_overtime', 'send_overtime_email'])('manage_overtime_email'), false);
  assert.equal(check(['view_overtime', 'manage_overtime_email'])('manage_overtime_email'), true);
});
