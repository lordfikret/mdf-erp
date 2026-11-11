const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src');
function load(name, overrides = {}) {
  const file = path.join(root, name), m = new Module(file, module); m.paths = module.paths;
  m.require = key => Object.hasOwn(overrides, key) ? overrides[key] : key.startsWith('./') ? load(path.join(path.dirname(name), key) + '.ts', overrides) : require(key);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
  return m.exports;
}
const reminders = load('lib/task-reminders.ts'), prefs = load('lib/notification-preferences.ts');
const now = new Date('2026-11-11T07:00:00Z');
test('hatırlatma tarihi Kıbrıs gününü kullanır; bozuk tarih ve tamamlanan görev hariçtir', () => {
  assert.equal(reminders.reminderDay('2026-02-30'), null);
  assert.equal(reminders.reminderDay(null), null);
  assert.equal(reminders.reminderDay('invalid'), null);
  assert.equal(reminders.reminderDay('2026-11-10T22:30:00Z'), '2026-11-11');
  assert.equal(reminders.reminderDay({ toDate: () => now }), '2026-11-11');
  for (const status of ['Done', 'unknown']) assert.equal(reminders.taskReminder({ status, dueDate: '2026-11-10' }, now), null);
  assert.equal(reminders.taskReminder({ status: 'To-do' }, now), null);
  assert.equal(reminders.taskReminder({ status: 'In Review', dueDate: '2026-11-13' }, now), null);
  assert.equal(reminders.taskReminder({ status: 'In Progress', dueDate: '2026-11-12' }, now).kind, 'task_due_soon');
  assert.equal(reminders.taskReminder({ status: 'In Progress', dueDate: '2026-11-11' }, now).kind, 'task_due_soon');
  assert.equal(reminders.taskReminder({ status: 'In Progress', dueDate: '2026-11-10' }, now).kind, 'task_overdue');
});
test('alıcılar sahibi ve atananlardır; tekrar, bozuk kimlik ve yabancı katılımcı yoktur', () => {
  assert.deepEqual(reminders.reminderRecipients({ creatorId: 'owner', assigneeIds: ['owner', 'qc', 'qc', '', 'a/b', null] }), ['owner', 'qc']);
  assert.deepEqual(reminders.reminderRecipients({ creatorId: 'owner', assigneeIds: {} }), ['owner']);
});
test('yeni seçenekler opt-in; ikon, telefon, e-posta bağımsız ve eski tercihler korunur', () => {
  const normalized = prefs.normalizeNotificationPreferences({ task_due_soon: { email: true } });
  assert.deepEqual(normalized.task_due_soon, { site: false, push: false, email: true });
  assert.deepEqual(normalized.task_overdue, { site: false, push: false, email: false });
  assert.deepEqual(normalized.assignment, { site: true, push: true, email: true });
  assert.equal(prefs.notificationKind({ id: 'deadline-hash', kind: 'task_overdue' }), 'task_overdue');
});

function fixture() {
  const enabled = { site: true, push: true, email: true };
  const records = new Map(Object.entries({
    'tasks/t1': { title: 'Kontrol', creatorId: 'owner', assigneeIds: ['qc', 'qc'], status: 'To-do', dueDate: '2026-11-12' },
    'users/owner': { role: 'Admin', email: 'owner@example.test', notificationPreferences: { task_due_soon: enabled, task_overdue: enabled } },
    'users/qc': { role: 'QC', email: 'qc@example.test', notificationPreferences: { task_due_soon: enabled, task_overdue: enabled } },
    'users/outsider': { role: 'Admin', notificationPreferences: { task_due_soon: enabled } },
    'roles/QC': { permissions: { view_tasks: true } },
    'privatePushDevices/phone': { ownerId: 'qc', encrypted: 'opaque', updatedAt: now.toISOString() },
  }));
  const queries = [], reads = [], pushed = [], mails = [];
  const controls = { pushEnabled: true, failPush: false, failMail: false, changed: false, mutateBeforeFreshRead: null };
  const apply = (ref, patch, merge = true) => {
    const value = merge ? { ...records.get(ref.path) } : {};
    for (const [key, next] of Object.entries(patch)) value[key] = next?.union ? [...new Set([...(value[key] || []), ...next.union])] : next;
    records.set(ref.path, value);
  };
  const snapshot = ref => ({ id: ref.id, ref, exists: records.has(ref.path), data: () => records.get(ref.path) });
  const doc = key => ({ path: key, id: key.split('/').at(-1), collection: name => collection(key + '/' + name), get: async () => snapshot(doc(key)), set: async (data, options) => apply(doc(key), data, !!options?.merge), delete: async () => records.delete(key) });
  const collection = (key, filters = [], size = Infinity, cursor = '') => ({
    doc: id => doc(key + '/' + id), where: (field, operator, value) => collection(key, [...filters, [field, operator, value]], size, cursor),
    orderBy: () => collection(key, filters, size, cursor), limit: count => collection(key, filters, count, cursor), select: () => collection(key, filters, size, cursor), startAfter: item => collection(key, filters, size, typeof item === 'string' ? item : item.id),
    get: async () => {
      queries.push([key, filters, size, cursor]);
      const docs = [...records.keys()].filter(k => k.startsWith(key + '/') && !k.slice(key.length + 1).includes('/')).sort().map(k => doc(k)).filter(ref => ref.id > cursor && filters.every(([field, operator, value]) => { const data = field.split('.').reduce((obj, name) => obj?.[name], records.get(ref.path)); return operator === 'in' ? value.includes(data) : data === value; })).slice(0, size).map(snapshot);
      return { docs, size: docs.length };
    },
  });
  const db = { collection, runTransaction: async fn => fn({ get: async ref => {
    reads.push(ref.path);
    if (ref.path === 'tasks/t1' && controls.mutateBeforeFreshRead && !controls.changed) { controls.changed = true; controls.mutateBeforeFreshRead(records); }
    return snapshot(ref);
  }, set: (ref, data, options) => apply(ref, data, !!options?.merge) }) };
  const server = load('lib/task-reminder-server.ts', {
    'firebase-admin/firestore': { FieldPath: { documentId: () => '__name__' }, FieldValue: { arrayUnion: (...union) => ({ union }) } },
    './push-server': { pushDatabase: () => db, pushHash: value => require('node:crypto').createHash('sha256').update(value).digest('hex'), pushSettings: () => ({ enabled: controls.pushEnabled }), openSubscription: () => ({ ownerId: records.get('privatePushDevices/phone')?.ownerId }), sendDevicePush: async (_, payload) => { if (controls.failPush) throw Error('network'); pushed.push(payload); } },
    './task-smtp': { taskSmtpPassword: () => 'mock', taskSmtpRecipients: values => values, sendTaskSmtp: async (_, targets, message) => { mails.push({ targets, message }); if (controls.failMail) throw Error('ambiguous'); } },
    './task-assignment-email': { taskEmailPublicOrigin: () => 'https://medeferp.com' },
  });
  return { records, queries, reads, pushed, mails, controls, db, run: (date = now) => server.runTaskReminders(date, db) };
}
const notifications = f => [...f.records.keys()].filter(key => key.includes('/taskNotifications/'));
test('üç kanal doğru alıcıya gider; tamamlananlar, yabancılar ve dosyalar taranmaz', async () => {
  const f = fixture(); f.records.set('tasks/done', { ...f.records.get('tasks/t1'), status: 'Done' });
  const result = await f.run(); assert.equal(result.complete, true); assert.equal(result.scanned, 1);
  assert.equal(notifications(f).length, 2); assert.equal(f.pushed.length, 1); assert.equal(f.mails.length, 2);
  assert.ok(f.mails[0].message.text.includes('https://medeferp.com/tasks?task=t1'));
  assert.equal(notifications(f).some(key => key.includes('outsider')), false);
  assert.equal(f.reads.includes('tasks/done'), false);
  assert.equal(f.queries.some(([key]) => /comments|attachments/.test(key)), false);
});
test('hiç tercih açılmadıysa görev sorgusu yok; yetki ve kanal retleri Admin için de geçerli', async () => {
  const off = fixture(); for (const [key, value] of off.records) if (key.startsWith('users/')) value.notificationPreferences = {};
  await off.run(); assert.equal(off.queries.some(([key]) => key === 'tasks'), false);
  const f = fixture(); f.records.get('users/owner').notificationPreferences = {}; f.records.get('users/qc').customPermissions = { view_tasks: false };
  await f.run(); assert.equal(notifications(f).length, 0); assert.equal(f.pushed.length, 0); assert.equal(f.mails.length, 0);
});
test('tekrar çağrı ve bildirim silme aynı güne veya son tarihe yeniden göndermez', async () => {
  const f = fixture(); await f.run(); notifications(f).forEach(key => f.records.delete(key));
  await f.run(); await f.run(new Date('2026-11-12T07:00:00Z'));
  assert.equal(notifications(f).length, 0); assert.equal(f.pushed.length, 1); assert.equal(f.mails.length, 2);
  await f.run(new Date('2026-11-13T07:00:00Z'));
  assert.equal(notifications(f).length, 2); assert.equal(f.pushed.length, 2); assert.equal(f.mails.length, 4);
  await f.run(new Date('2026-11-14T07:00:00Z'));
  assert.equal(notifications(f).length, 4);
});
test('gönderim öncesi görev tamamlanmış, silinmiş veya alıcıdan alınmışsa yeniden denetlenir', async () => {
  for (const mutation of [records => { records.get('tasks/t1').status = 'Done'; }, records => records.delete('tasks/t1'), records => { records.get('tasks/t1').creatorId = 'stranger'; records.get('tasks/t1').assigneeIds = []; }, records => { records.get('tasks/t1').dueDate = '2026-12-01'; }]) {
    const f = fixture(); f.controls.mutateBeforeFreshRead = mutation; await f.run();
    assert.equal(notifications(f).length, 0); assert.equal(f.mails.length, 0); assert.equal(f.pushed.length, 0);
  }
});
test('geçici telefon hatasında imleç korunur; ikona çift kayıt oluşmadan devam edilir', async () => {
  const f = fixture(); f.controls.failPush = true; await assert.rejects(f.run(), /network/);
  assert.equal(notifications(f).length, 2); assert.equal(f.records.get('taskReminderRuns/2026-11-11').complete, false);
  f.controls.failPush = false; await f.run(); assert.equal(notifications(f).length, 2); assert.equal(f.pushed.length, 1); assert.equal(f.mails.length, 2);
});
test('yalnız e-posta açıkken telefon okunmaz; telefon arızası e-postayı engellemez', async () => {
  const emailOnly = fixture();
  for (const [key, value] of emailOnly.records) if (key.startsWith('users/')) value.notificationPreferences = { task_due_soon: { email: true } };
  await emailOnly.run(); assert.equal(notifications(emailOnly).length, 0); assert.equal(emailOnly.mails.length, 2);
  assert.equal(emailOnly.queries.some(([key]) => key === 'privatePushDevices'), false);
  const f = fixture(); f.controls.pushEnabled = false;
  await assert.rejects(f.run(), /REMINDER_PUSH_NOT_CONFIGURED/);
  assert.equal(f.mails.length, 1); // owner receives email even though push configuration failed
  f.controls.pushEnabled = true; await f.run(); assert.equal(f.mails.length, 2);
});
test('SMTP belirsiz kabulü otomatik yeniden mail üretmez ve çalışma kilidi paraleli engeller', async () => {
  const f = fixture(); f.controls.failMail = true; await f.run();
  assert.equal(f.mails.length, 2);
  f.records.delete('taskReminderRuns/2026-11-11'); await f.run(); assert.equal(f.mails.length, 2);
  f.records.set('taskReminderRuns/2026-11-11', { leaseUntil: Date.now() + 100000 });
  assert.equal((await f.run()).complete, false);
});
test('açık görevler 50li sayfalıdır ve tamamlanan geçmiş okunmaz', async () => {
  const f = fixture(); f.records.delete('tasks/t1');
  for (let i = 0; i < 121; i++) f.records.set(`tasks/t${String(i).padStart(3, '0')}`, { status: 'To-do', dueDate: '2027-01-01' });
  const result = await f.run(); assert.equal(result.scanned, 121); assert.equal(result.complete, true);
  const pages = f.queries.filter(([key]) => key === 'tasks'); assert.equal(pages.length, 3); assert.ok(pages.every(([, , size]) => size === 50));
});
test('zamanlayıcı OIDC hesabı/audience zorunlu; normal oturum veya yanlış iş gönderemez', async () => {
  let claims = { email: reminders.TASK_REMINDER_ACCOUNT, email_verified: true, iss: 'https://accounts.google.com' }, called = 0, audience;
  const route = load('app/api/notifications/task-reminders/route.ts', {
    'googleapis': { google: { auth: { OAuth2: class { async verifyIdToken(input) { audience = input.audience; return { getPayload: () => claims }; } } } } },
    '@/lib/task-reminders': reminders, '@/lib/task-reminder-server': { runTaskReminders: async () => { called++; return { complete: true }; } },
  });
  const request = headers => new Request('https://example.test/api', { method: 'POST', headers });
  assert.equal((await route.POST(request({}))).status, 401);
  claims = { ...claims, email: 'person@example.test' }; assert.equal((await route.POST(request({ authorization: 'Bearer mock' }))).status, 403);
  claims.email = reminders.TASK_REMINDER_ACCOUNT;
  assert.equal((await route.POST(request({ authorization: 'Bearer mock', 'x-cloudscheduler-jobname': 'wrong' }))).status, 403);
  assert.equal(called, 0);
  assert.equal((await route.POST(request({ authorization: 'Bearer mock' }))).status, 200);
  assert.equal(audience, reminders.TASK_REMINDER_URL); assert.equal(called, 1);
});
test('ayarlar responsive kategoriler içerir, Site içi etiketi yerine Bildirim İkonu kullanılır', () => {
  const page = fs.readFileSync(path.join(root, 'app/(dashboard)/notification-settings/page.tsx'), 'utf8');
  assert.match(page, /Bildirim İkonu/); assert.doesNotMatch(page, /label: 'Site içi'/);
  assert.match(page, /lg:grid-cols-\[minmax\(0,1fr\)_300px\]/); assert.match(page, /Bildirim kategorileri/);
  assert.match(page, /limit\(30\)/); assert.doesNotMatch(page, /onSnapshot/);
  const board = fs.readFileSync(path.join(root, 'app/(dashboard)/tasks/page.tsx'), 'utf8');
  assert.match(board, /onDelete=\{task => \{ if \(canEditTask\(task, currentUser\?\.id, hasPermission\('delete_own_tasks'\)\)\)/);
});
