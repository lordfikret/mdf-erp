const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
const root = path.resolve(__dirname, '../src');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
function load(name, overrides = {}) {
  const file = path.join(root, name), m = new Module(file, module); m.paths = module.paths;
  m.require = key => Object.hasOwn(overrides, key) ? overrides[key] : key.startsWith('./') ? load(path.join(path.dirname(name), key) + '.ts', overrides) : key.startsWith('@/') ? load(key.slice(2) + '.ts', overrides) : require(key);
  m._compile(ts.transpileModule(read(name), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file); return m.exports;
}
const presentation = load('lib/task-presentation.ts'), checklist = load('lib/task-checklist.ts'), files = load('lib/task-files.ts'), mail = load('lib/task-assignment-email.ts');
test('bir haftalık görünüm ay sınırı/Kıbrıs günü dahil yedi gündür; arşiv hiçbir kaydı silmez', () => {
  const done = completedAt => ({ status: 'Done', completedAt });
  assert.equal(presentation.taskCompletionVisible(done('2026-10-29T22:30:00Z'), false, '2026-11-05'), true);
  assert.equal(presentation.taskCompletionVisible(done('2026-10-29T12:00:00Z'), false, '2026-11-05'), false);
  assert.equal(presentation.taskCompletionVisible(done('2026-11-06'), false, '2026-11-05'), false);
  assert.equal(presentation.taskCompletionVisible(done('bad'), false, '2026-11-05'), false);
  assert.equal(presentation.taskCompletionVisible(done('2020-01-01'), true, '2026-11-05'), true);
});
test('Tamamlananlar filtresi yalnız bitmiş görevleri gösterir ve eski tamamlananlar seçimine uyar', () => {
  const today = '2026-11-23';
  const tasks = [
    { id: 'open', status: 'To-do', dueDate: today },
    { id: 'recent', status: 'Done', completedAt: '2026-11-21' },
    { id: 'old', status: 'Done', completedAt: '2026-11-01' },
  ];
  const filtered = archived => tasks.filter(task => presentation.taskMatchesFocus(task, 'completed', today) && presentation.taskCompletionVisible(task, archived, today)).map(task => task.id);
  assert.deepEqual(filtered(false), ['recent']);
  assert.deepEqual(filtered(true), ['recent', 'old']);
  assert.equal(presentation.taskMatchesFocus(tasks[0], 'today', today), true);
  assert.equal(presentation.taskMatchesFocus({ ...tasks[0], dueDate: '2026-11-22' }, 'overdue', today), true);
  const page = read('app/(dashboard)/tasks/page.tsx');
  assert.match(page, /\['completed','Tamamlananlar'\]/);
  assert.match(page, /taskMatchesFocus\(task, focus, today\) && taskCompletionVisible/);
});
test('başlangıç checklisti doğrulanır; tamamlanma/oluşturan bilgisi dışarıdan taklit edilemez', () => {
  const before = [{ id: 'one', text: ' Kontrol et ', completed: true, createdBy: 'fake', completedAt: 'fake' }];
  assert.deepEqual(checklist.initialTaskChecklist(before, { name: 'Sahip' }, 'now'), [{ id: 'one', text: 'Kontrol et', completed: false, createdAt: 'now', createdBy: 'Sahip' }]);
  assert.equal(before[0].completed, true);
  for (const value of [{}, Array(101).fill({}), [{ id: '../bad', text: 'A' }], [{ id: 'one', text: ' ' }], [{ id: 'one', text: 'A' }, { id: 'one', text: 'B' }]]) assert.throws(() => checklist.initialTaskChecklist(value, { name: 'A' }, 'now'));
});
test('görev atama e-postasında tarih yalnız gg.aa.yyyy; saat veya ISO metni yok', () => {
  const content = mail.taskAssignmentMailText('A', 'B', '2026-11-12T22:30:00Z', 'https://medeferp.com/tasks?task=t');
  assert.match(content.text, /Son tarih: 13\.11\.2026/); assert.doesNotMatch(content.text, /22:30|T22|GMT/);
  assert.equal(mail.taskMailDate('2026-11-12'), '12.11.2026'); assert.equal(mail.taskMailDate('bad'), '');
});
test('Excel/Word/arşiv/SVG dosyaları belge olarak kabul edilir; 20 MB sınırı korunur', () => {
  for (const name of ['rapor.xlsx', 'plan.docx', 'tablo.xls', 'not.txt', 'yedek.zip', 'cizim.svg', 'belge.html', 'uygulama.exe']) assert.equal(files.taskFileType({ name, type: '', size: 10 }), 'document');
  assert.equal(files.taskFileType({ name: 'resim.jpg', type: 'image/jpeg', size: 10 }), 'image');
  assert.equal(files.taskFileType({ name: 'tasarim.psd', type: 'image/vnd.adobe.photoshop', size: 10 }), 'document');
  assert.throws(() => files.taskFileType({ name: 'a.docx', type: '', size: files.TASK_FILE_LIMIT + 1 }));
  assert.equal(files.taskAttachmentIsImage({ contentType: 'application/octet-stream', storagePath: 'a.svg' }), false);
});
test('belge sıkıştırılmaz ve ek olarak sunulur; görsel sıkıştırma akışı korunur', async () => {
  const uploads = []; let compressed = 0;
  const upload = load('lib/task-file-upload.ts', {
    'firebase/storage': { ref: (_, key) => key, uploadBytes: async (key, blob, metadata) => uploads.push({ key, blob, metadata }), getDownloadURL: async key => 'https://firebasestorage.googleapis.com/' + key, deleteObject: async () => {} },
    './firebase/config': { storage: {} }, './quality-control-image-upload': { compressQCUploadImage: async () => { compressed++; return new Blob(['small'], { type: 'image/jpeg' }); } },
  });
  const doc = new File(['office-original'], 'rapor.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const attachment = await upload.uploadTaskFile(doc, 'folder', 'Personel');
  assert.equal(await uploads[0].blob.text(), 'office-original'); assert.equal(compressed, 0);
  assert.equal(attachment.name, 'rapor.xlsx'); assert.match(attachment.storagePath, /\.xlsx$/);
  assert.equal(uploads[0].metadata.contentType, 'application/octet-stream'); assert.equal(uploads[0].metadata.contentDisposition, 'attachment');
  await upload.uploadTaskFile(new File(['photo'], 'a.jpg', { type: 'image/jpeg' }), 'folder', 'Personel'); assert.equal(compressed, 1);
  await assert.rejects(upload.uploadTaskFile(new File(['not-pdf'], 'bad.pdf', { type: 'application/pdf' }), 'folder', 'Personel'), /PDF/);
});
test('yorum belgeleri sahiplik yolu ve güvenli bağlantı denetimlerini korur', () => {
  const validate = load('lib/task-comment-files.ts').validateTaskCommentFiles;
  const file = { id: 'f1', name: 'rapor.xlsx', storagePath: 'task-images/t/comments/c/f1.xlsx', url: 'https://firebasestorage.googleapis.com/file', size: files.TASK_FILE_LIMIT, contentType: 'application/octet-stream', uploadedBy: 'A', uploadedAt: new Date().toISOString() };
  assert.equal(validate([file], 't', 'c')[0].name, file.name);
  assert.throws(() => validate([{ ...file, storagePath: 'task-images/other/comments/c/f1.xlsx' }], 't', 'c'));
  assert.throws(() => validate([{ ...file, url: 'javascript:alert(1)' }], 't', 'c'));
  assert.throws(() => validate([{ ...file, contentType: 'image/jpeg' }], 't', 'c'), /boyutu/);
});

function updateFixture() {
  const source = read('lib/store.tsx'), ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'updateTask') expression = node.initializer.getText(ast); ts.forEachChild(node, visit); }; visit(ast);
  const task = { id: 't', creatorId: 'owner', creatorName: 'Sahip', title: 'Başlık', description: 'Eski', status: 'To-do', priority: 'Orta', dueDate: '2026-11-12', assigneeIds: ['person'], assigneeNames: ['Personel'], comments: { old: { text: 'eski' } }, attachments: [{ id: 'old' }], checklist: [{ id: 'old', text: 'Koru' }], createdAt: '2020-01-01' };
  const writes = [], queued = [], emails = [];
  const state = { currentUser: { id: 'owner', name: 'Sahip' }, tasks: [task], users: [{ id: 'person', name: 'Personel' }] };
  const controls = { fail: false };
  const doc = (...args) => args.length === 1 ? { id: 'event', path: args[0].path + '/event' } : { id: args.at(-1), path: args.slice(1).join('/') };
  const deps = { ...mail, ...presentation, ...load('lib/task-access.ts'), ...load('lib/task-notifications.ts'), ...load('lib/task-activity.ts'), React: { useCallback: fn => fn }, _: require('lodash'), state, db: {}, doc, collection: (ref, key) => ({ path: ref.path + '/' + key }), hasPermission: () => true, removeUndefinedFields: value => JSON.parse(JSON.stringify(value)), taskPushCapability: async () => ({ secret: 'mock-secret', hash: 'mock-hash' }), enqueueTaskPush: async job => queued.push(job), hasTaskEmailSession: () => true, authorizeTaskDelivery:async()=>({issuedAt:Date.now(),recipients:[],signature:'mock'}), sendTaskAssignmentEmail: async (...args) => emails.push(args), runTransaction: async (_, work) => {
    const pending = [], result = await work({ get: async () => ({ exists: () => true, data: () => structuredClone(task) }), update: (ref, fields) => pending.push({ op: 'update', ref, fields }), set: (ref, fields) => pending.push({ op: 'set', ref, fields }) });
    if (controls.fail) throw Error('abort'); writes.push(...pending); return result;
  } };
  const update = Function(...Object.keys(deps), ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(...Object.values(deps));
  return { task, state, controls, writes, queued, emails, update, input: { title: task.title, description: task.description, status: task.status, priority: task.priority, dueDate: task.dueDate, assigneeIds: ['person'] } };
}
test('düzenleme tek işlemde açıklamalı bildirim yazar; eski yorum/dosya/checklist alanlarını ezmez', async () => {
  const f = updateFixture(), before = structuredClone(f.task);
  await f.update('t', { ...f.input, description: 'Yeni açıklama', dueDate: '2026-11-15' });
  const rootPatch = f.writes.find(item => item.op === 'update').fields;
  for (const key of ['comments', 'attachments', 'checklist', 'creatorId', 'createdAt']) assert.equal(Object.hasOwn(rootPatch, key), false);
  assert.deepEqual(f.task, before);
  const event = f.writes.find(item => item.fields.kind === 'update').fields;
  assert.deepEqual(event.recipientIds, ['person']); assert.ok(event.changes.includes('Son tarih: 12.11.2026 → 15.11.2026'));
  assert.ok(event.changes.includes('Açıklama: Eski → Yeni açıklama'));
  assert.equal(f.writes.filter(item => item.fields.title === 'Görev güncellendi').length, 1);
  assert.equal(f.queued[0].updateId, 'event'); assert.equal(f.emails.length, 1);
});
test('aynı bilgileri kaydetmek veya yalnız aynı tarihin ISO biçimini değiştirmek bildirim üretmez', async () => {
  const f = updateFixture(); await f.update('t', { ...f.input, dueDate: '2026-11-12T12:00:00Z' });
  assert.equal(f.writes.length, 0); assert.equal(f.queued.length, 0); assert.equal(f.emails.length, 0);
});
test('düzenleme başarısızsa hiçbir bildirim/mail gitmez; başka kişi görevi düzenleyemez', async () => {
  const f = updateFixture(); f.controls.fail = true;
  await assert.rejects(f.update('t', { ...f.input, title: 'Yeni' }), /abort/);
  assert.equal(f.writes.length, 0); assert.equal(f.queued.length, 0); assert.equal(f.emails.length, 0);
  f.controls.fail = false; f.state.currentUser.id = 'other'; await assert.rejects(f.update('t', { ...f.input, title: 'Yeni' }), /yalnız oluşturan/);
});
test('arama dosya adını içerir; meta veriler arama/dosya alanı açılmadan çekilmez', () => {
  const task = { title: 'A', attachments: [{ name: 'Kalite_raporu.xlsx' }] };
  assert.equal(presentation.taskMatchesSearch(task, 'RAPORU.XLSX'), true);
  assert.equal(presentation.taskMatchesSearch(task, 'eski.docx', ['eski.docx']), true);
  assert.equal(presentation.taskMatchesSearch(task, 'RAPORU.XLSX', [], false), false);
  const hook = read('hooks/use-task-file-search.ts'), library = read('components/task-file-library.tsx');
  assert.match(hook, /!search.trim\(\)/); assert.match(hook, /limit\(50\)/); assert.match(hook, /cache.current/);
  assert.doesNotMatch(hook, /setDoc|updateDoc|uploadBytes/); assert.match(library, /if \(open && allowed\)/);
  assert.doesNotMatch(library, /deleteDoc|uploadTaskFile/);
});
test('durum açılır menüsü/portal tıklaması görev penceresini yanlışlıkla açmaz', () => {
  const source = read('components/task-list-row.tsx'), ast = ts.createSourceFile('row.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  const visit = node => { if (ts.isJsxOpeningElement(node) && node.tagName.getText(ast) === 'article') { const attr = node.attributes.properties.find(attr => attr.name?.getText(ast) === 'onClick'); expression = attr.initializer.expression.getText(ast); } ts.forEachChild(node, visit); }; visit(ast);
  let opens = 0;
  const click = Function('onOpenDetails', ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(() => opens++);
  const event = (contained, control) => ({ currentTarget: { contains: () => contained }, target: { closest: () => control } });
  click(event(false, null)); click(event(true, {})); assert.equal(opens, 0);
  click(event(true, null)); assert.equal(opens, 1);
});
test('küçük dosya kartlarında sağ altta indirme; yeni yorumlar kronolojik; oluşturma üçlü ve gruplar ayrı', () => {
  const tile = read('components/task-file-tile.tsx'), comments = read('components/task-comments.tsx'), page = read('app/(dashboard)/tasks/page.tsx');
  assert.match(tile, /bottom-1 right-1/); assert.match(tile, /link.download = file.name/);
  assert.match(tile, /h-9 items-center/); assert.match(tile, /loading="lazy"/);
  assert.match(comments, /String\(a.timestamp \|\| ''\).localeCompare\(String\(b.timestamp/);
  assert.match(page, /Yeni görev yapılacakları/); assert.match(page, /sm:grid-cols-3/);
  assert.match(page, /Grupları düzenle/); assert.match(page, /Yapılacaklar · To-do/);
  assert.match(read('lib/store.tsx'), /Yapılacaklar güncellendi/);
});

function deliveryFixture() {
  const records = new Map(Object.entries({
    'tasks/t': { creatorId: 'owner', creatorName: 'Sahip', title: 'Kontrol', assigneeIds: ['person'], dueDate: '2026-11-15' },
    'tasks/t/emailAssignments/event': { kind: 'update', actorId: 'owner', assignedAt: Date.now(), recipientIds: ['person'], pushDispatchHash: 'hash', changes: ['Son tarih: 12.11.2026 → 15.11.2026', 'Açıklama: Eski → Yeni'] },
    'users/person': { role: 'Admin', email: 'person@example.test' },
    'users/person/taskNotifications/t--update--event': { taskId: 't', recipientId: 'person' },
    'privatePushDevices/phone': { ownerId: 'person', encrypted: 'mock', updatedAt: new Date().toISOString() },
  }));
  const pushed = [], mails = [];
  const snap = key => ({ id: key.split('/').at(-1), exists: records.has(key), data: () => records.get(key), ref: ref(key) });
  function ref(key) { return { path: key, id: key.split('/').at(-1), collection: name => ref(key + '/' + name), doc: id => ref(key + '/' + id), get: async () => snap(key), update: async changes => { const next = { ...records.get(key) }; for (const [field, value] of Object.entries(changes)) next[field] = value?.union ? [...new Set([...(next[field] || []), ...value.union])] : value; records.set(key, next); }, where: () => ({ limit: () => ({ get: async () => ({ docs: [snap('privatePushDevices/phone')] }) }) }) }; }
  const db = { collection: ref, getAll: async (...refs) => refs.map(item => snap(item.path)), runTransaction: async work => work({ get: async item => snap(item.path), getAll: async (...refs) => refs.map(item => snap(item.path)), update: (item, changes) => item.update(changes) }) };
  class PushError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
  const server = { PushError, pushSettings: () => ({ enabled: true }), readPushBody: request => request.json(), pushDatabase: () => db, equalPushSecret: (secret, hash) => secret === 'secret' && hash === 'hash', mayReceiveTasks: async () => true, openSubscription: () => ({ ownerId: 'person' }), sendDevicePush: async (_, payload) => pushed.push(payload), pushActor: async () => ({ id: 'owner', data: { role: 'Admin', name: 'Sahip' } }) };
  const push = load('app/api/notifications/dispatch/route.ts', { '@/lib/push-server': server, '@/lib/task-notifications': load('lib/task-notifications.ts'), '@/lib/task-comments-data': load('lib/task-comments-data.ts'), 'firebase-admin/firestore': { FieldValue: { arrayUnion: (...union) => ({ union }) } } });
  const email = load('app/api/tasks/assignment-email/route.ts', { '@/lib/push-server': server, '@/lib/task-permissions': load('lib/task-permissions.ts'), '@/lib/notification-preferences': load('lib/notification-preferences.ts'), '@/lib/task-assignment-email': mail, '@/lib/task-notifications': load('lib/task-notifications.ts'), '@/lib/task-comments-data': load('lib/task-comments-data.ts'), '@/lib/task-smtp': { taskSmtpPassword: () => 'mock', taskSmtpRecipients: addresses => addresses, sendTaskSmtp: async (_, targets, content) => mails.push({ targets, content }) } });
  const request = body => new Request('https://example.test/api', { method: 'POST', body: JSON.stringify(body) });
  return { records, pushed, mails, push, email, request };
}
test('düzenleme telefon bildirimi doğru olayı doğrular; tekrar göndermez ve çıkarılan kişiye gitmez', async () => {
  const f = deliveryFixture();
  assert.equal((await f.push.POST(f.request({ taskId: 't', updateId: 'event', secret: 'wrong' }))).status, 403);
  assert.equal((await f.push.POST(f.request({ taskId: 't', updateId: 'event', commentId: 'c', secret: 'secret' }))).status, 400);
  assert.equal((await f.push.POST(f.request({ taskId: 't', updateId: 'event', secret: 'secret' }))).status, 200);
  assert.equal(f.pushed.length, 1); assert.equal(f.pushed[0].title, 'Görev güncellendi'); assert.match(f.pushed[0].body, /Son tarih: 12\.11\.2026/);
  await f.push.POST(f.request({ taskId: 't', updateId: 'event', secret: 'secret' })); assert.equal(f.pushed.length, 1);
  const removed = deliveryFixture(); removed.records.get('tasks/t').assigneeIds = []; await removed.push.POST(removed.request({ taskId: 't', updateId: 'event', secret: 'secret' })); assert.equal(removed.pushed.length, 0);
});
test('düzenleme e-postası eski/yeni değerleri içerir; mevcut kanal tercihi ve tekrar koruması uygulanır', async () => {
  const f = deliveryFixture();
  const request = () => f.request({ taskId: 't', assignmentId: 'event' });
  assert.equal((await f.email.POST(request())).status, 200); assert.equal(f.mails.length, 1);
  assert.match(f.mails[0].content.subject, /Görev güncellendi/); assert.match(f.mails[0].content.text, /Açıklama: Eski → Yeni/);
  assert.match(f.mails[0].content.text, /12\.11\.2026 → 15\.11\.2026/);
  assert.equal((await f.email.POST(request())).status, 200); assert.equal(f.mails.length, 1);
  const off = deliveryFixture(); off.records.get('users/person').notificationPreferences = { assignment: { email: false } };
  await off.email.POST(off.request({ taskId: 't', assignmentId: 'event' })); assert.equal(off.mails.length, 0);
});
test('indirme yalnız mevcut görev klasöründeki tokenlı bağlantıya izin verir; başka URLlere istek yapmaz', async () => {
  const helper = load('lib/task-download.ts'), bucket = 'test.firebasestorage.app';
  const url = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/task-images%2Ft%2Ff.xlsx?alt=media&token=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`;
  assert.equal(helper.taskDownloadUrl(url, bucket), url);
  for (const invalid of [url.replace(bucket, 'other'), url.replace('task-images%2F', 'private%2F'), url.replace('https:', 'http:'), url.replace('firebasestorage.googleapis.com', '127.0.0.1'), url.replace('firebasestorage.googleapis.com', 'firebasestorage.googleapis.com.evil.test'), url.replace('task-images%2Ft', 'task-images%2F..'), url.replace(/&token=.*/, ''), url + '&callback=evil']) assert.equal(helper.taskDownloadUrl(invalid, bucket), null);
  const previous = global.fetch; const requests = [];
  global.fetch = async (target, options) => { requests.push({ target, options }); return new Response('office-original'); };
  try {
    const route = load('app/api/tasks/download/route.ts', { '@/lib/firebase/config': { app: { options: { storageBucket: bucket } } }, '@/lib/task-download': helper });
    const request = body => new Request('https://erp.test/api/tasks/download', { method: 'POST', body: JSON.stringify(body) });
    assert.equal((await route.POST(request({ url: 'http://127.0.0.1/private', name: 'a.xlsx' }))).status, 400); assert.equal(requests.length, 0);
    const response = await route.POST(request({ url, name: 'Kalite Raporu.xlsx' }));
    assert.equal(response.status, 200); assert.equal(await response.text(), 'office-original');
    assert.match(response.headers.get('content-disposition'), /attachment.*Kalite%20Raporu.xlsx/);
    assert.equal(response.headers.get('content-type'), 'application/octet-stream'); assert.equal(requests[0].options.redirect, 'error');
    assert.equal((await route.POST(request({ url, name: 'a'.repeat(13000) }))).status, 413);
  } finally { global.fetch = previous; }
});
test('dosya indirme içerik uzunluğu ve akış boyutuyla sınırlıdır', async () => {
  const helper = load('lib/task-download.ts');
  await assert.rejects(helper.readTaskDownload(new Response('bad', { status: 404 })));
  await assert.rejects(helper.readTaskDownload(new Response('bad', { headers: { 'content-length': String(files.TASK_FILE_LIMIT + 1) } })));
  let cancelled = false;
  const stream = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(files.TASK_FILE_LIMIT + 1)); }, cancel() { cancelled = true; } });
  await assert.rejects(helper.readTaskDownload(new Response(stream)), /LIMIT/); assert.equal(cancelled, true);
});
test('madde işaretleme ve geri alma geçmişte kişi, tarih ve madde metniyle kalır; tekrar işaretleme çoğalmaz', async () => {
  const source = read('lib/store.tsx'), ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression; const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'updateTaskChecklist') expression = node.initializer.getText(ast); ts.forEachChild(node, visit); }; visit(ast);
  const task = { creatorId: 'owner', assigneeIds: ['person'], comments: { old: { text: 'Koru' } }, attachments: [{ name: 'Koru.pdf' }], checklist: [{ id: 'one', text: 'Ölçüleri kontrol et', completed: false }] };
  const activities = [], deps = { ...checklist, ...load('lib/task-activity.ts'), state: { currentUser: { id: 'person', name: 'Personel' } }, React: { useCallback: fn => fn }, db: {}, hasPermission: permission => permission === 'check_task_checklist', doc: (...args) => args.at(-1), collection: () => 'activity', runTransaction: async (_, work) => work({ get: async () => ({ exists: () => true, data: () => structuredClone(task) }), update: (_, patch) => Object.assign(task, patch), set: (_, activity) => activities.push(activity) }) };
  const change = Function(...Object.keys(deps), ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(...Object.values(deps));
  await change('t', { id: 'one', action: 'set', completed: true });
  assert.equal(task.checklist[0].completedBy, 'Personel'); assert.ok(task.checklist[0].completedAt);
  assert.equal(activities[0].details, 'Ölçüleri kontrol et · Tamamlandı'); assert.equal(activities[0].actorName, 'Personel'); assert.ok(activities[0].timestamp);
  await change('t', { id: 'one', action: 'set', completed: false }); await change('t', { id: 'one', action: 'set', completed: false });
  assert.equal(activities.length, 2); assert.equal(activities[1].details, 'Ölçüleri kontrol et · Bekliyor');
  assert.equal(task.comments.old.text, 'Koru'); assert.equal(task.attachments[0].name, 'Koru.pdf');
});
