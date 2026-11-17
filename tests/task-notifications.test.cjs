const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const vm = require('node:vm');
const webpush = require('web-push');
const root = path.resolve(__dirname, '../src');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
function load(name, overrides = {}) {
  const file = path.join(root, name), m = new Module(file, module); m.paths = module.paths;
  m.require = request => Object.hasOwn(overrides, request) ? overrides[request] : request.startsWith('./') ? load(path.join(path.dirname(name), request) + '.ts', overrides) : request.startsWith('@/') ? load(request.slice(2) + '.ts', overrides) : require(request);
  m._compile(ts.transpileModule(read(name), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
  return m.exports;
}
const helpers = load('lib/task-notifications.ts');
const server = load('lib/push-server.ts');
const task = () => ({ id: 't1', title: 'Kontrol', creatorId: 'creator', creatorName: 'Fikret', assigneeIds: ['creator', 'u', 'u', 'v'], createdAt: new Date().toISOString() });

test('görev e-postası yalnız yeni atananları seçer; kendi kendine atama ve tekrarlar gönderilmez', () => {
  const mail = load('lib/task-assignment-email.ts');
  assert.deepEqual(mail.newTaskEmailRecipients(['old'], ['old', 'new', 'new', 'actor', 'bad/id'], 'actor'), ['new']);
  assert.doesNotMatch(mail.taskAssignmentMailText('Başlık\r\nBcc:', 'Atayan', '', 'https://example.test').subject, /[\r\n]/);
  const details = mail.taskAssignmentMailText('Başlık', 'Kişi', '', 'https://medeferp.net/tasks?task=t1', '  İlk satır\r\nİkinci satır\u0000  ');
  assert.match(details.text, /Görev açıklaması:\nİlk satır\nİkinci satır\n\nGörevi aç: https:\/\/medeferp.net/);
  assert.doesNotMatch(mail.taskAssignmentMailText('Başlık', 'Kişi', '', 'https://example.test', '').text, /Görev açıklaması/);
  assert.equal(mail.taskEmailPublicOrigin('https://medeferp.net/'), 'https://medeferp.net');
  assert.equal(mail.taskEmailPublicOrigin('https://medeferp.com'), 'https://medeferp.com');
  assert.throws(() => mail.taskEmailPublicOrigin('http://medeferp.net'));
  assert.throws(() => mail.taskEmailPublicOrigin('https://untrusted.example'));
});

test('e-posta sunucusu güncel atamayı, gönderen yetkisini ve alıcı kaydını doğrular', async () => {
  const mail = load('lib/task-assignment-email.ts');
  const calls = [];
  const smtp = load('lib/task-smtp.ts', { 'server-only': {}, nodemailer: { createTransport: options => ({ sendMail: async message => { calls.push([options, message]); return { accepted: message.to || message.bcc, rejected: [] }; }, close() {} }) } });
  const docs = {
    'tasks/t1': { creatorId: 'actor', title: 'Kontrol', description: 'Kalite raporunu hazırlayın.\nGörselleri kontrol edin.', assigneeIds: ['u', 'v'], dueDate: '2026-11-05' },
    'tasks/t1/emailAssignments/event': { actorId: 'actor', recipientIds: ['u', 'u', 'v', 'removed'], assignedAt: Date.now() },
    'users/u': { email: 'u@example.test', role: 'Kalite Personeli' },
    'users/v': { email: 'v@example.test', role: 'Other' },
    'roles/Kalite Personeli': { permissions: { view_tasks: true } },
    'roles/Other': { permissions: {} },
  };
  const snapshot = path => ({ data: () => docs[path] });
  const ref = path => ({ path, collection: name => ref(path + '/' + name), doc: id => ref(path + '/' + id), get: async () => snapshot(path), update: async patch => Object.assign(docs[path], patch) });
  const getAll = async (...refs) => refs.map(item => snapshot(item.path));
  let actor = { id: 'actor', data: { role: 'Admin', name: 'Atayan' } };
  const route = load('app/api/tasks/assignment-email/route.ts', {
    '@/lib/push-server': { ...server, pushActor: async () => actor, pushDatabase: () => ({ collection: ref, getAll, runTransaction: work => work({ getAll, update: (ref, patch) => Object.assign(docs[ref.path], patch) }) }) },
    '@/lib/task-permissions': load('lib/task-permissions.ts'),
    '@/lib/notification-preferences': load('lib/notification-preferences.ts'),
    '@/lib/task-assignment-email': mail, '@/lib/task-notifications': helpers,
    '@/lib/task-smtp': { ...smtp, taskSmtpPassword: () => 'mock-password', taskSmtpRecipients: addresses => smtp.taskSmtpRecipients(addresses, false) },
  });
  const request = () => new Request('https://erp.example/api', { method: 'POST', body: JSON.stringify({ taskId: 't1', assignmentId: 'event', to: 'ignored@example.test' }) });
  const result = await route.POST(request());
  assert.equal(result.status, 200); assert.deepEqual(await result.json(), { sent: 1, skipped: 1, issues: [{ id: 'v', name: 'v', email: 'v@example.test', reason: 'no_task_access' }] });
  assert.equal(calls[0][0].host, 'smtp.hostinger.com'); assert.equal(calls[0][0].port, 465); assert.equal(calls[0][0].secure, true);
  assert.equal(calls[0][1].from.address, 'info@medeferp.com');
  assert.deepEqual(calls[0][1].to.map(item => item.address), ['u@example.test']);
  assert.match(calls[0][1].text, /tasks\?task=t1/);
  assert.match(calls[0][1].text, /Görev açıklaması:\nKalite raporunu hazırlayın.\nGörselleri kontrol edin./);
  assert.equal((await (await route.POST(request())).json()).alreadySent, true);
  assert.deepEqual(smtp.taskSmtpRecipients(['u@example.test', 'fikret.imurge@medefence.net'], true), ['fikret.imurge@medefence.net']);
  actor = { id: 'actor', data: { role: 'Other' } };
  assert.equal((await route.POST(request())).status, 403);
  actor = { id: 'another', data: { role: 'Admin' } };
  assert.equal((await route.POST(request())).status, 403);
  assert.equal(calls.length, 1);
  await smtp.sendTaskSmtp('mock-password', ['a@example.test', 'b@example.test'], { subject: 'Test', text: 'Test' });
  assert.equal(calls[1][1].to, undefined);
  assert.deepEqual(calls[1][1].bcc.map(item => item.address), ['a@example.test', 'b@example.test']);

  docs['users/actor'] = { email: 'owner@example.test', role: 'Kalite Personeli', notificationPreferences: { comment: { email: false } } };
  docs['tasks/t1'].comments = { c1: { id: 'c1', authorId: 'u', text: 'Yeni yorum metni' } };
  docs['tasks/t1/emailAssignments/event'] = { actorId: 'u', recipientIds: ['actor', 'removed'], assignedAt: Date.now(), kind: 'comment', commentId: 'c1' };
  actor = { id: 'u', data: { role: 'Kalite Personeli', name: 'Yorumcu' } };
  assert.deepEqual(await (await route.POST(request())).json(), { sent: 0, skipped: 1 });
  assert.equal(calls.length, 2);
  docs['users/actor'].notificationPreferences.comment.email = true;
  docs['tasks/t1/comments/c1'] = { id: 'c1', authorId: 'u', text: 'Yeni yorum metni', attachments: [{ name: 'Rapor.pdf' }] };
  assert.equal((await route.POST(request())).status, 200);
  assert.equal(calls.length, 3); assert.match(calls[2][1].subject, /yorum eklendi/); assert.match(calls[2][1].text, /Yeni yorum metni/);
  assert.match(calls[2][1].text, /1 dosya eklenmiştir/);
  assert.doesNotMatch(calls[2][1].text, /Rapor.pdf/);
  assert.deepEqual(calls[2][1].to.map(item => item.address), ['owner@example.test']);
  assert.equal((await (await route.POST(request())).json()).alreadySent, true);
  assert.equal(calls.length, 3);
  docs['tasks/t1/emailAssignments/event'] = { actorId: 'actor', recipientIds: ['u'], assignedAt: Date.now() };
  docs['users/u'].notificationPreferences = { assignment: { email: false } };
  actor = { id: 'actor', data: { role: 'Admin', name: 'Atayan' } };
  assert.deepEqual(await (await route.POST(request())).json(), { sent: 0, skipped: 1 });
  assert.equal(calls.length, 3);
});

test('bildirim worker ve ikonları runtime uçlarından doğru MIME ve kök kapsamıyla sunulur', async () => {
  const route = load('app/api/notifications/worker/route.ts');
  const response = await route.GET();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/javascript/);
  assert.equal(response.headers.get('service-worker-allowed'), '/');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(await response.text(), read('../public/notifications-sw.js'));
  assert.match(read('lib/push-client.ts'), /register\('\/api\/notifications\/worker'/);
  const icon = load('app/api/notifications/icon/route.ts');
  for (const size of ['180', '192', '512', '../../secret']) {
    const image = await icon.GET(new Request('https://erp.example/api/notifications/icon?size=' + encodeURIComponent(size)));
    assert.equal(image.headers.get('content-type'), 'image/png');
    const data = Buffer.from(await image.arrayBuffer());
    assert.ok(data.equals(fs.readFileSync(path.join(root, '../public', `erp-icon-${['180','512'].includes(size) ? size : '192'}.png`))));
  }
});

test('görev bildirimi tekilleşir, kendine atama hariçtir, bağlantı güvenli göreve gider', () => {
  assert.deepEqual(helpers.taskNotificationRecipients(task()), ['u', 'v']);
  const result = helpers.taskNotification(task(), 'u');
  assert.equal(result.url, '/tasks?task=t1'); assert.equal(result.read, false); assert.equal(result.recipientId, 'u');
  assert.equal(helpers.taskNotificationUrl('a?edit=1'), '/tasks?task=a%3Fedit%3D1');
});
test('push adresi yalnız bilinen HTTPS servisleri olabilir; SSRF ve sahte alt alanlar reddedilir', () => {
  for (const value of ['https://fcm.googleapis.com/fcm/send/x', 'https://web.push.apple.com/Q/x', 'https://updates.push.services.mozilla.com/wpush/v2/x']) assert.equal(helpers.validPushEndpoint(value), true);
  for (const value of ['http://fcm.googleapis.com/a', 'https://fcm.googleapis.com.evil.test/a', 'https://evil.push.apple.com.evil.test/a', 'https://127.0.0.1/a', 'https://169.254.169.254/latest', 'https://fcm.googleapis.com:444/a', 'https://u:p@fcm.googleapis.com/a', 'file:///etc/passwd', null]) assert.equal(helpers.validPushEndpoint(value), false);
});
test('iPhone ana ekran zorunluluğu, iPad masaüstü kimliği ve HTTPS ayrı kontrol edilir', () => {
  const check = helpers.notificationDeviceSupport;
  assert.equal(check('iPhone', false, 1, true, true), 'install');
  assert.equal(check('Macintosh', false, 5, true, true), 'install');
  assert.equal(check('iPhone', true, 1, true, true), 'supported');
  assert.equal(check('Android', false, 1, true, true), 'supported');
  assert.equal(check('Android', false, 1, false, true), 'https');
  assert.equal(check('Android', false, 1, true, false), 'unsupported');
});
test('VAPID çiftleri doğrulanır; abonelikler şifreli ve cihaz kimliğine bağlı saklanır', () => {
  const previous = { ...process.env };
  try {
    const keys = webpush.generateVAPIDKeys();
    Object.assign(process.env, { WEB_PUSH_PUBLIC_KEY: keys.publicKey, WEB_PUSH_PRIVATE_KEY: keys.privateKey, WEB_PUSH_SUBJECT: 'mailto:test@example.com' });
    assert.equal(server.pushSettings().enabled, true);
    const value = { endpoint: 'https://fcm.googleapis.com/secret', ownerId: 'u', keys: { auth: 'private' } };
    const encrypted = server.sealSubscription(value, 'device1');
    assert.ok(!encrypted.includes('secret')); assert.deepEqual(server.openSubscription(encrypted, 'device1'), value);
    assert.throws(() => server.openSubscription(encrypted, 'device2'));
    const other = webpush.generateVAPIDKeys(); process.env.WEB_PUSH_PUBLIC_KEY = other.publicKey;
    assert.equal(server.pushSettings().enabled, false);
    const secret = 'a'.repeat(64); assert.equal(server.equalPushSecret(secret, server.pushHash(secret)), true);
    assert.equal(server.equalPushSecret('b'.repeat(64), server.pushHash(secret)), false);
    assert.equal(server.equalPushSecret('', ''), false);
  } finally { for (const key of ['WEB_PUSH_PUBLIC_KEY', 'WEB_PUSH_PRIVATE_KEY', 'WEB_PUSH_SUBJECT']) previous[key] === undefined ? delete process.env[key] : process.env[key] = previous[key]; }
});
test('JSON istekleri sınırlandırılır; bozuk ve çok büyük abonelikler kabul edilmez', async () => {
  await assert.rejects(server.readPushBody(new Request('https://example.test', { method: 'POST', body: '{' })), /Geçersiz/);
  await assert.rejects(server.readPushBody(new Request('https://example.test', { method: 'POST', body: JSON.stringify({ data: 'x'.repeat(13000) }) })), /büyük/);
  assert.deepEqual(await server.readPushBody(new Request('https://example.test', { method: 'POST', body: '{"a":1}' })), { a: 1 });
  assert.throws(() => server.parseSubscription({ endpoint: 'http://localhost', keys: {} }), /geçersiz/);
});

test('görev ve alıcı bildirimleri tek batch ile yazılır; başarısızlıkta push kuyruğa alınmaz', async () => {
  const source = read('lib/store.tsx'), ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let expression;
  const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'addTask') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); }; walk(ast);
  const code = ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const fail of [false, true]) {
    const writes = [], applied = [], queued = [];
    const deps = { ...helpers, React: { useCallback: fn => fn }, state: { currentUser: { id: 'creator', name: 'Fikret' }, users: [{ id: 'creator' }, { id: 'u', name: 'U' }, { id: 'v', name: 'V' }] }, hasPermission: () => true, db: {}, collection: (_, name) => name, doc: (...parts) => parts.length === 1 ? { id: 't1', path: 'tasks/t1' } : parts.slice(1).join('/'), removeUndefinedFields: value => JSON.parse(JSON.stringify(value)), taskPushCapability: async () => ({ secret: 'a'.repeat(64), hash: 'HASH' }), enqueueTaskPush: async value => queued.push(value), writeBatch: () => ({ set: (ref, value) => writes.push([ref.path || ref, value]), commit: async () => { if (fail) throw new Error('Denied'); applied.push(...writes); } }) };
    Object.assign(deps, { initialTaskChecklist: load('lib/task-checklist.ts').initialTaskChecklist, taskActivity: () => ({ action: 'created' }), hasTaskEmailSession: () => true, authorizeTaskDelivery:async()=>({issuedAt:Date.now(),recipients:[],signature:'mock'}), sendTaskAssignmentEmail: async (...args) => queued.push(args) });
    const add = Function(...Object.keys(deps), code)(...Object.values(deps));
    const input = { title: '  Kontrol  ', assigneeIds: ['creator', 'u', 'u', 'v'], status: 'To-do', priority: 'Orta' };
    if (fail) { await assert.rejects(add(input), /Denied/); assert.equal(applied.length, 0); assert.equal(queued.length, 0); }
    else { await add(input); assert.equal(applied.length, 6); assert.equal(applied[0][1].title, 'Kontrol'); assert.equal(applied[0][1].pushDispatchHash, 'HASH'); assert.ok(!JSON.stringify(applied).includes('a'.repeat(64))); assert.equal(queued.length, 2); assert.equal(applied[2][0], 'users/u/taskNotifications/t1'); assert.deepEqual(applied[4][1].recipientIds, ['u', 'v']); assert.equal(applied[5][0], 'taskDeliveryOutbox/t1--assignment'); assert.equal(applied[5][1].state, 'pending'); }
  }
});

test('worker yalnız doğru hesap ve aynı kaynak görev bağlantısını gösterir; çıkışta göstermez', async () => {
  const handlers = {}, shown = [], opened = []; let owner = 'u';
  const indexedDB = { open: () => { const request = {}; queueMicrotask(() => { request.result = { transaction: () => { const tx = {}; tx.objectStore = () => ({ get: () => { const result = { result: owner }; queueMicrotask(() => tx.oncomplete()); return result; }, put: value => { owner = value; const result = {}; queueMicrotask(() => tx.oncomplete()); return result; } }); return tx; }, close() {} }; request.onsuccess(); }); return request; } };
  const self = { location: { origin: 'https://erp.example' }, addEventListener: (name, fn) => { handlers[name] = fn; }, registration: { showNotification: async (...args) => shown.push(args) }, clients: { matchAll: async () => [], openWindow: async url => opened.push(url) } };
  vm.runInNewContext(read('../public/notifications-sw.js'), { self, indexedDB, URL });
  async function push(ownerId, url = '/tasks?task=t1') { let pending; handlers.push({ data: { json: () => ({ ownerId, url, title: 'Yeni görev', tag: 'task-t1' }) }, waitUntil: value => { pending = value; } }); await pending; }
  await push('other'); assert.equal(shown.length, 0);
  await push('u', 'https://evil.example/tasks'); assert.equal(shown.length, 0);
  await push('u'); assert.equal(shown.length, 1); assert.equal(shown[0][1].renotify, false); assert.equal(shown[0][1].tag, 'task-t1');
  for (const url of ['/cup-ors-sevkiyat?notificationRecord=s1', '/kalite-kontrol/gkk-takip?notificationRecord=g1', '/karantina?notificationRecord=q1', '/notification-settings']) await push('u', url);
  assert.equal(shown.length, 5);
  await push('u', '/permissions'); assert.equal(shown.length, 5);
  let pending; handlers.message({ data: { type: 'PUSH_ACCOUNT', ownerId: null }, ports: [], waitUntil: value => { pending = value; } }); await pending;
  await push('u'); assert.equal(shown.length, 5);
  assert.ok(!/addEventListener\(['"]fetch/.test(read('../public/notifications-sw.js')));
});

test('telefon aboneliği sadece mevcut e-posta tokenından alınır; genel ayarlar private key döndürmez', async () => {
  const writes = [];
  const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: Buffer.alloc(65, 4).toString('base64url'), auth: Buffer.alloc(16).toString('base64url') } };
  const helper = { ...server, pushSettings: () => ({ enabled: true, publicKey: 'PUBLIC', privateKey: 'PRIVATE' }), pushActor: async () => ({ id: 'real-user', uid: 'uid' }), mayReceiveTasks: async () => true, pushDatabase: () => ({ collection: name => ({ where: () => ({ limit: () => ({ get: async () => ({ size: 0, docs: [] }) }) }), doc: id => ({ id, name, set: async value => writes.push([id, value]) }) }), runTransaction: async fn => fn({ get: async () => ({ exists: true, data: () => ({}) }), set: (ref, value) => writes.push([ref.id,value]), update: (ref,value) => writes.push([ref.id,value]) }) }), sealSubscription: value => JSON.stringify({ encrypted: value.ownerId }) };
  const route = load('app/api/notifications/push/route.ts', { '@/lib/push-server': helper });
  assert.deepEqual(await (await route.GET()).json(), { enabled: true, publicKey: 'PUBLIC' });
  const response = await route.POST(new Request('https://erp.example/api', { method: 'POST', body: JSON.stringify({ ownerId: 'spoofed', subscription, revokeSecret: 'a'.repeat(64) }) }));
  assert.equal(response.status, 200); assert.equal(writes[0][1].ownerId, 'real-user'); assert.equal(writes[0][1].uid, 'uid');
  assert.equal(writes[0][1].endpoint, undefined); assert.equal(writes[0][1].keys, undefined);
  const denied = load('app/api/notifications/push/route.ts', { '@/lib/push-server': { ...helper, pushActor: async () => { throw new server.PushError('Denied', 401); } } });
  assert.equal((await denied.POST(new Request('https://erp.example/api', { method: 'POST', body: '{}' }))).status, 401);
});
test('sunucu IAM hatası kullanıcı giriş hatası gibi gösterilmez; iptal denetimi kapatılmaz', async () => {
  for (const [code, status] of [['auth/insufficient-permission', 503], ['auth/id-token-expired', 401], ['auth/id-token-revoked', 401], ['auth/user-disabled', 401], ['auth/invalid-id-token', 401], ['auth/internal-error', 503], ['app/invalid-credential', 503], ['app/network-error', 503]]) {
    let checkedRevoked;
    const helper = load('lib/push-server.ts', {
      'firebase-admin/app': { getApps: () => [{ name: 'medef-notifications' }] },
      'firebase-admin/auth': { getAuth: () => ({ verifyIdToken: async (_, revoked) => { checkedRevoked = revoked; throw Object.assign(new Error('Sensitive error details'), { code }); } }) },
    });
    await assert.rejects(helper.pushActor(new Request('https://erp.example/api', { headers: { Authorization: 'Bearer test-token' } })), error => {
      assert.equal(error.status, status);
      assert.ok(!error.message.includes('Sensitive error details'));
      if (code === 'auth/insufficient-permission') assert.match(error.message, /okuma yetkisi eksik/);
      return true;
    });
    assert.equal(checkedRevoked, true);
  }
});

test('izin istemi otomatik etki içinde çağrılmaz; görev bağlantısı aynı sayfada yeniden açılabilir', () => {
  const client = read('lib/push-client.ts'), bell = read('components/task-notification-bell.tsx');
  assert.match(client, /Notification.requestPermission\(\)/);
  assert.doesNotMatch(bell, /Notification.requestPermission/);
  assert.match(bell, /onClick=\{togglePush\}/);
  assert.match(bell, /medef:open-task/);
  assert.match(read('app/(dashboard)/tasks/page.tsx'), /if \(requested && !target\) return/);
  assert.match(read('app/layout.tsx'), /<PushAccountGuard/);
  assert.match(read('app/manifest.ts'), /display: 'standalone'/);
});
test('yerel izin penceresi yalnız düğme işlemiyle ve ilk await öncesinde başlar; ret tekrar sorulmaz', async () => {
  const previous = global.Notification; let calls = 0, complete;
  const native = { permission: 'default', requestPermission: () => { calls++; return new Promise(resolve => { complete = resolve; }); } };
  global.Notification = native;
  try {
    const client = load('lib/push-client.ts', { './firebase/config': { auth: { currentUser: null } } });
    assert.equal(calls, 0);
    const result = client.enableDevicePush({ id: 'u', email: 'u@example.com' }, 'PUBLIC');
    assert.equal(calls, 1);
    native.permission = 'denied'; complete('denied');
    await assert.rejects(result, /izni kapalı/);
    await assert.rejects(client.enableDevicePush({ id: 'u', email: 'u@example.com' }, 'PUBLIC'), /izni kapalı/);
    assert.equal(calls, 1);
  } finally { previous === undefined ? delete global.Notification : global.Notification = previous; }
});

test('sunucu gönderimi doğrulanır, tekrarında cihazlar yeniden gönderilmez ve bozuk tarihler reddedilir', async () => {
  const secret = 'c'.repeat(64), database = new Map(), calls = [];
  database.set('tasks/t1', { ...task(), assigneeIds: ['creator', 'u'], pushDispatchHash: server.pushHash(secret) });
  database.set('users/u/taskNotifications/t1', { taskId: 't1', recipientId: 'u' });
  database.set('privatePushDevices/d1', { ownerId: 'u', encrypted: 'sealed', updatedAt: new Date().toISOString() });
  function ref(name) {
    return { id: name.split('/').at(-1), collection: child => ref(name + '/' + child), doc: child => ref(name + '/' + child),
      get: async () => { const value = structuredClone(database.get(name)); return { id: name.split('/').at(-1), exists: !!value, data: () => value }; },
      update: async changes => { const value = { ...database.get(name) }; for (const [key, next] of Object.entries(changes)) value[key] = next?.union ? [...new Set([...(value[key] || []), ...next.union])] : next; database.set(name, value); },
      delete: async () => database.delete(name),
      where: (_, __, owner) => ({ limit: () => ({ get: async () => ({ docs: [...database].filter(([key, value]) => key.startsWith(name + '/') && value.ownerId === owner).map(([key, value]) => ({ id: key.split('/').at(-1), data: () => structuredClone(value), ref: ref(key) })) }) }) }),
    };
  }
  const db = { collection: name => ref(name), runTransaction: async fn => { const writes = []; const result = await fn({ get: doc => doc.get(), update: (doc, changes) => writes.push([doc, changes]) }); for (const [doc, changes] of writes) await doc.update(changes); return result; } };
  const helpers = { ...server, pushSettings: () => ({ enabled: true }), pushDatabase: () => db, mayReceiveTasks: async () => true, openSubscription: () => ({ ownerId: 'u', endpoint: 'https://fcm.googleapis.com/x', keys: {} }), sendDevicePush: async (_, value) => calls.push(value) };
  const route = load('app/api/notifications/dispatch/route.ts', { '@/lib/push-server': helpers, '@/lib/task-notifications': requireHelpers(), 'firebase-admin/firestore': { FieldValue: { arrayUnion: (...values) => ({ union: values }) } } });
  const request = key => new Request('https://erp.example/api', { method: 'POST', body: JSON.stringify({ taskId: 't1', secret: key }) });
  assert.equal((await route.POST(request('d'.repeat(64)))).status, 403); assert.equal(calls.length, 0);
  assert.equal((await route.POST(request(secret))).status, 200); assert.equal(calls.length, 1);
  assert.equal(calls[0].ownerId, 'u'); assert.equal(calls[0].url, '/tasks?task=t1');
  assert.equal((await route.POST(request(secret))).status, 200); assert.equal(calls.length, 1);
  const commentSecret = 'e'.repeat(64);
  database.get('tasks/t1').comments = { comment1: { id: 'comment1', authorId: 'creator', authorName: 'Yorumcu', timestamp: new Date().toISOString(), pushDispatchHash: server.pushHash(commentSecret) } };
  database.set('users/u/taskNotifications/t1--comment1', { taskId: 't1', recipientId: 'u' });
  const commentRequest = () => new Request('https://erp.example/api', { method: 'POST', body: JSON.stringify({ taskId: 't1', commentId: 'comment1', secret: commentSecret }) });
  assert.equal((await route.POST(commentRequest())).status, 200); assert.equal(calls.length, 2);
  const modernSecret = 'f'.repeat(64);
  database.set('tasks/t1/comments/modern', { id: 'modern', authorId: 'creator', authorName: 'Personel', timestamp: new Date().toISOString(), pushDispatchHash: server.pushHash(modernSecret) });
  database.set('users/u/taskNotifications/t1--modern', { taskId: 't1', recipientId: 'u' });
  const modernRequest = () => new Request('https://erp.example/api', { method: 'POST', body: JSON.stringify({ taskId: 't1', commentId: 'modern', secret: modernSecret }) });
  assert.equal((await route.POST(modernRequest())).status, 200); assert.equal(calls.length, 3);
  assert.equal((await route.POST(modernRequest())).status, 200); assert.equal(calls.length, 3);
  assert.equal(calls[1].title, 'Göreve yorum eklendi'); assert.equal(calls[1].tag, 'task-t1--comment1');
  assert.equal((await route.POST(commentRequest())).status, 200); assert.equal(calls.length, 3);
  database.get('tasks/t1').createdAt = 'invalid'; assert.equal((await route.POST(request(secret))).status, 403);
  function requireHelpers() { return load('lib/task-notifications.ts'); }
});
