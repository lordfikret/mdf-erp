const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src');
function load(name) {
  const file = path.join(root, name + '.ts'), compiled = new Module(file, module); compiled.paths = module.paths;
  compiled.require = key => key.startsWith('./') ? load(path.join(path.dirname(name), key)) : require(key);
  compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  return compiled.exports;
}
const access = load('lib/task-access'), files = load('lib/task-files'), activity = load('lib/task-activity'), recipients = load('lib/task-assignment-email');
const presentation = load('lib/task-presentation');
const taskPermissions = load('lib/task-permissions');
test('işlem geçmişindeki durumlar Türkçedir; eski kayıt ve serbest yorum metni değiştirilmez', () => {
  const old = Object.freeze({ action: 'Durum değiştirildi', details: 'In Review → Done' });
  assert.equal(activity.taskActivityDetails(old), 'İncelemede → Tamamlandı');
  assert.equal(old.details, 'In Review → Done');
  assert.equal(activity.taskActivityDetails({ action: 'Durum değiştirildi', details: 'To-do → In Review' }), 'Yapılacak → İncelemede');
  assert.equal(activity.taskActivityDetails({ action: 'Durum değiştirildi', details: 'In Progress → Done' }), 'Devam Ediyor → Tamamlandı');
  assert.equal(activity.taskActivityDetails({ action: 'Görev düzenlendi', details: 'Öncelik: Orta → Yüksek\nDurum: To-do → In Review' }), 'Öncelik: Orta → Yüksek\nDurum: Yapılacak → İncelemede');
  assert.equal(activity.taskActivityDetails({ action: 'Yorum eklendi', details: 'To-do → In Review' }), 'To-do → In Review');
  assert.equal(activity.taskActivity({ id: 'u', name: 'Personel' }, 'Durum değiştirildi', 'In Review → Done').details, 'İncelemede → Tamamlandı');
});
test('geçmiş ilk 5 kayıtla açılır, tümünü göster 50 kayıtlık sorgularla ilerler ve sabit yükseklikte kalır', () => {
  const source = fs.readFileSync(path.join(root, 'components/task-activity.tsx'), 'utf8');
  assert.match(source, /pageSize = reset \? 5 : 50/); assert.match(source, /startAfter\(cursor.current\)/);
  assert.match(source, /Tümünü göster/); assert.match(source, /rows.slice\(0, 5\)/);
  assert.match(source, /max-h-72/); assert.match(source, /overflow-y-auto/);
  assert.match(source, /taskActivityDetails\(row\)/);
  assert.doesNotMatch(source, /onSnapshot|deleteDoc|setInterval/);
});
const source = fs.readFileSync(path.join(root, 'lib/store.tsx'), 'utf8');
const ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function action(name, deps) {
  let expression;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) expression = node.initializer.getText(ast); ts.forEachChild(node, visit); }; visit(ast);
  return Function(...Object.keys(deps), ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(...Object.values(deps));
}
function fixture(actor = 'owner') {
  const record = { id: 't', creatorId: 'owner', assigneeIds: ['person'], title: 'Görev', status: 'To-do', priority: 'Orta', comments: [{ id: 'old' }], attachments: [{ id: 'file' }] };
  const writes = [], queued = [];
  const deps = {
    ...access, ...activity, ...recipients, ...load('lib/task-comment-files'), ...load('lib/task-comments-data'), React: { useCallback: fn => fn }, _: require('lodash'), db: {},
    state: { currentUser: { id: actor, name: actor }, tasks: [record], users: [{ id: 'person', name: 'Personel' }] },
    hasPermission: () => true, hasTaskEmailSession: () => false, sendTaskAssignmentEmail: async () => {},
    taskPushCapability: async () => ({ hash: 'hash', secret: 'a'.repeat(64) }), enqueueTaskPush: async job => queued.push(job),
    taskNotification: load('lib/task-notifications').taskNotification,
    doc: (...args) => args.length === 1 ? { id: 'new', path: args[0] + '/new' } : args.slice(1).join('/'), collection: (ref, name) => `${ref}/${name}`,
    removeUndefinedFields: data => JSON.parse(JSON.stringify(data)), arrayUnion: value => ({ union: value }),
    runTransaction: async (_, work) => { const pending = []; const result = await work({
      get: async ref => ({ exists: () => !String(ref).includes('/comments/'), data: () => structuredClone(record) }),
      set: (ref, data) => pending.push(['set', ref, data]), update: (ref, data) => pending.push(['update', ref, data]), delete: ref => pending.push(['delete', ref]),
    }); writes.push(...pending); return result; },
  };
  return { deps, writes, record, queued };
}

test('görev düzenleme ve silme başka yöneticiye de kapalıdır; görev sahibi işlem yapabilir', async () => {
  const data = { title: 'Yeni görev', description: 'Açıklama', status: 'To-do', priority: 'Orta', assigneeIds: ['person'] };
  for (const name of ['updateTask', 'deleteTask']) {
    const other = fixture('other-admin');
    await assert.rejects(action(name, other.deps)('t', data), /yalnız oluşturan/);
    assert.equal(other.writes.length, 0);
    const owner = fixture();
    await action(name, owner.deps)('t', data);
    assert.ok(owner.writes.some(([op]) => op === (name === 'deleteTask' ? 'delete' : 'update')));
    assert.ok(owner.writes.some(([op, ref, data]) => op === 'set' && data.actorId === 'owner'));
    assert.deepEqual(owner.record.comments, [{ id: 'old' }]);
  }
});

test('ayrıntılı görev izinleri eski rolleri korur; açık ret ve sayfa yasağı eski yönetim iznine üstün gelir', () => {
  const normalize = taskPermissions.normalizeTaskPermissions;
  const legacy = normalize({ view_tasks: true, manage_tasks: true });
  for (const key of Object.keys(taskPermissions.taskPermissionDefaults)) assert.equal(legacy[key], true, key);
  const denied = normalize({ view_tasks: true, manage_tasks: true, delete_own_tasks: false, comment_tasks: false });
  assert.equal(denied.delete_own_tasks, false); assert.equal(denied.comment_tasks, false);
  const participant = normalize({ view_tasks: true });
  assert.equal(participant.comment_tasks, true); assert.equal(participant.create_tasks, false);
  const blocked = normalize({ view_tasks: false, manage_tasks: true, create_tasks: true });
  for (const key of Object.keys(taskPermissions.taskPermissionDefaults)) assert.equal(blocked[key], false, key);
});

test('görev sahibi de yetki olmadan düzenleyemez, silemez, yorum/durum/checklist yazamaz', async () => {
  const changes = load('lib/task-checklist');
  const cases = [
    ['updateTask', { title: 'Yeni', description: '', status: 'To-do', priority: 'Orta', assigneeIds: [] }],
    ['deleteTask', undefined], ['addComment', 'Yorum'], ['updateTaskStatus', 'Done'],
    ['updateTaskChecklist', { action: 'set', id: 'one', completed: true }],
  ];
  for (const [name, input] of cases) {
    const sample = fixture(); Object.assign(sample.deps, changes, { hasPermission: () => false });
    await assert.rejects(action(name, sample.deps)('t', input), /yetki/i);
    assert.equal(sample.writes.length, 0, name); assert.equal(sample.queued.length, 0, name);
  }
  const sample = fixture();
  sample.deps.hasPermission = permission => permission === 'edit_own_tasks';
  await assert.rejects(action('updateTask', sample.deps)('t', { title: 'Yeni', description: '', status: 'Done', priority: 'Orta', assigneeIds: [] }), /Durum değiştirme/);
  assert.equal(sample.writes.length, 0);
});

test('sayfa erişimi, dosya ve geçmiş okumaları ayrı yetkiyle kapalıdır', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const layout = read('app/(dashboard)/tasks/layout.tsx');
  assert.match(layout, /hasPermission\('view_tasks'\)/); assert.match(layout, /hasPermission\('view_task_calendar'\)/);
  assert.ok(layout.indexOf('if (!allowed)') < layout.indexOf('return children'));
  assert.match(read('components/task-attachments.tsx'), /if \(!hasPermission\('view_task_attachments'\)\) return null/);
  assert.match(read('components/task-activity.tsx'), /if \(!allowed \|\| lock.current\) return/);
  const store = read('lib/store.tsx');
  const fetch = store.slice(store.indexOf('  const fetchTasks ='), store.indexOf('  const fetchGeneratedLots ='));
  assert.match(fetch, /!hasPermission\('view_tasks'\)/);
  assert.ok(fetch.indexOf("!hasPermission('view_tasks')") < fetch.indexOf('const assignedQuery'));
});

test('atanan kişi yorum ve durum işlemi yapar; ilişkisiz kişi yapamaz; yorum bildirim kuyruğu kayıt sonrasında çalışır', async () => {
  for (const [name, input] of [['addComment', 'Yorum metni'], ['updateTaskStatus', 'Done']]) {
    const other = fixture('other-admin');
    await assert.rejects(action(name, other.deps)('t', input)); assert.equal(other.writes.length, 0);
    const person = fixture('person');
    await action(name, person.deps)('t', input);
    assert.ok(person.writes.some(([op]) => op === 'update'));
    if (name === 'addComment') { assert.equal(person.queued.length, 1); assert.ok(person.queued[0].commentId); assert.ok(person.writes.some(([op, ref]) => op === 'set' && String(ref).includes('users/owner/taskNotifications'))); }
  }
});

test('PDF/görsel ve belgeler 20 MB sınırındadır; SVG önizleme yerine belge kabul edilir', () => {
  for (const [name, type] of [['a.pdf', 'application/pdf'], ['a.heif', ''], ['a.HEIC', ''], ['a.tiff', 'image/tiff'], ['a.jpg', 'image/jpeg'], ['a.avif', 'image/avif']]) assert.ok(files.taskFileType({ name, type, size: files.TASK_FILE_LIMIT }));
  assert.throws(() => files.taskFileType({ name: 'a.pdf', type: 'application/pdf', size: files.TASK_FILE_LIMIT + 1 }), /20 MB/);
  assert.equal(files.taskFileType({ name: 'a.svg', type: 'image/svg+xml', size: 10 }), 'document');
  assert.equal(files.taskAttachmentIsImage({ name: 'a.svg', contentType: 'application/octet-stream' }), false);
});

test('tamamlananlar son yedi Kıbrıs takvim gününü kapsar; eski kayıtlar tercihle açılır', () => {
  const done = { status: 'Done', completedAt: '2026-11-08T12:00:00Z' };
  assert.equal(presentation.taskCompletionVisible(done, false, '2026-11-11'), true);
  assert.equal(presentation.taskCompletionVisible({ ...done, completedAt: '2026-11-04T12:00:00Z' }, false, '2026-11-11'), false);
  assert.equal(presentation.taskCompletionVisible({ ...done, completedAt: '2026-11-09T00:00:00Z' }, false, '2026-11-11'), true);
  assert.equal(presentation.taskCompletionVisible(done, true, '2026-11-11'), true);
  assert.equal(presentation.taskCompletionVisible({ status: 'To-do' }, false, '2026-11-11'), true);
});

test('işlem geçmişi yalnız okunur ve 50 kayıtla sayfalanır; bildirim temizliği kullanıcı kapsamındadır', () => {
  const history = fs.readFileSync(path.join(root, 'components/task-activity.tsx'), 'utf8');
  assert.match(history, /limit\(pageSize\)/); assert.match(history, /startAfter/);
  assert.doesNotMatch(history, /updateDoc|deleteDoc|setDoc|runTransaction|onSnapshot/);
  const bell = fs.readFileSync(path.join(root, 'components/task-notification-bell.tsx'), 'utf8');
  assert.match(bell, /Okunanları temizle/); assert.match(bell, /deleteDoc\(doc\(db, 'users', currentUser.id/);
});
