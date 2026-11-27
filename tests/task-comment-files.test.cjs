const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src');
function load(name) {
  const file = path.join(root, name + '.ts'), m = new Module(file, module); m.paths = module.paths;
  m.require = key => key.startsWith('./') ? load(path.join(path.dirname(name), key)) : require(key);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  return m.exports;
}
const validation = load('lib/task-comment-files'), archive = load('lib/task-archive'), access = load('lib/task-access');
const file = (id = 'f1') => ({ id, name: 'Görsel.jpg', url: 'https://firebasestorage.googleapis.com/v0/b/mock/o/object', storagePath: `task-images/t/comments/c1/${id}.jpg`, size: 20000, contentType: 'image/jpeg', uploadedAt: new Date().toISOString(), uploadedBy: 'Personel', description: 'Hata görüntüsü' });
function fixture() {
  const source = fs.readFileSync(path.join(root, 'lib/store.tsx'), 'utf8'), ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression; function visit(node) { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'addComment') expression = node.initializer.getText(ast); ts.forEachChild(node, visit); } visit(ast);
  const original = { id: 't', creatorId: 'owner', creatorName: 'Sahip', assigneeIds: ['person'], title: 'Görev', status: 'Done', comments: [{ id: 'legacy', text: 'Eski yorum' }], attachments: [{ id: 'initial' }] };
  const records = new Map([['tasks/t', structuredClone(original)]]), queue = [];
  let sequence = 0, fail = false;
  const deps = {
    ...validation, ...access, ...load('lib/task-comments-data'), React: { useCallback: fn => fn }, _: require('lodash'), db: {},
    state: { currentUser: { id: 'person', name: 'Personel' } }, hasPermission: () => true,
    doc: (ref, ...parts) => parts.length ? { path: parts.join('/'), id: parts.at(-1) } : { path: `${ref.path}/auto${++sequence}`, id: `auto${sequence}` },
    collection: (ref, ...parts) => ({ path: [ref.path, ...parts].filter(Boolean).join('/') }),
    removeUndefinedFields: value => JSON.parse(JSON.stringify(value)),
    taskActivity: (_, action, details) => ({ action, details }), taskNotification: () => ({ read: false }),
    taskPushCapability: async () => ({ hash: 'hash', secret: 'secret' }), enqueueTaskPush: async job => queue.push(job), hasTaskEmailSession: () => false, sendTaskAssignmentEmail: async () => {},
    runTransaction: async (_, work) => {
      const writes = [];
      const result = await work({ get: async ref => ({ exists: () => records.has(ref.path), data: () => structuredClone(records.get(ref.path)) }), set: (ref, data) => writes.push([ref.path, data, false]), update: (ref, data) => writes.push([ref.path, data, true]) });
      if (fail) throw new Error('Bağlantı hatası');
      writes.forEach(([key, data, merge]) => records.set(key, merge ? { ...records.get(key), ...data } : data)); return result;
    },
  };
  const run = (...args) => Function(...Object.keys(deps), ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(...Object.values(deps))(...args);
  return { original, records, queue, deps, run, fail: value => { fail = value; } };
}
test('yorum ekleri doğru görev/yorum yolunda, 10 dosya ve görsel/PDF boyut sınırında olmalıdır', () => {
  assert.equal(validation.validateTaskCommentFiles([file()], 't', 'c1').length, 1);
  assert.throws(() => validation.validateTaskCommentFiles([file()], 'other', 'c1'), /ait değil/);
  assert.throws(() => validation.validateTaskCommentFiles([file()], 't', 'other'), /ait değil/);
  assert.throws(() => validation.validateTaskCommentFiles([file(), file()], 't', 'c1'), /kimliği/);
  assert.throws(() => validation.validateTaskCommentFiles(Array.from({ length: 11 }, (_, i) => file(String(i))), 't', 'c1'), /10 dosya/);
  assert.throws(() => validation.validateTaskCommentFiles([{ ...file(), size: 901 * 1024 }], 't', 'c1'), /boyutu/);
  assert.throws(() => validation.validateTaskCommentFiles([{ ...file(), description: 'x'.repeat(2001) }], 't', 'c1'), /2000/);
  assert.throws(() => validation.validateTaskCommentFiles([{ ...file(), url: 'https://evil.example/file' }], 't', 'c1'), /bağlantısı/);
  const pdf = { ...file(), contentType: 'application/pdf', storagePath: 'task-images/t/comments/c1/f1.pdf', size: 20 * 1024 * 1024 };
  assert.equal(validation.validateTaskCommentFiles([pdf], 't', 'c1')[0].size, pdf.size);
  assert.throws(() => validation.validateTaskCommentFiles([{ ...pdf, size: pdf.size + 1 }], 't', 'c1'), /boyutu/);
});
test('dosyalı yorum ayrı belgede kaydedilir; eski yorum/başlangıç eki korunur ve tekrarında çoğalmaz', async () => {
  const f = fixture(), submission = { id: 'c1', attachments: [file()] };
  await f.run('t', '', submission);
  assert.deepEqual(f.records.get('tasks/t').comments, f.original.comments);
  assert.deepEqual(f.records.get('tasks/t').attachments, f.original.attachments);
  assert.equal(f.records.get('tasks/t').commentCount, 1); assert.equal(f.records.get('tasks/t').commentAttachmentCount, 1);
  assert.equal(f.records.get('tasks/t/comments/c1').authorId, 'person');
  assert.equal(f.records.get('tasks/t/comments/c1').attachments.length, 1);
  assert.equal(f.queue.length, 1);
  await f.run('t', '', submission);
  assert.equal(f.records.get('tasks/t').commentCount, 1); assert.equal(f.queue.length, 1);
  await assert.rejects(f.run('t', 'Farklı içerik', submission), /daha önce kaydedildi/);
});
test('yetkisiz, ilişkisiz veya başarısız işlem yorum/dosya referansı ve bildirim yazmaz', async () => {
  const denied = fixture(); denied.deps.hasPermission = key => key !== 'attach_task_comment_files';
  await assert.rejects(denied.run('t', '', { id: 'c1', attachments: [file()] }), /yetki/);
  assert.equal(denied.records.size, 1);
  const stranger = fixture(); stranger.deps.state.currentUser.id = 'other';
  await assert.rejects(stranger.run('t', 'Test', { id: 'c1' }), /yorum yazma yetkiniz yok/); assert.equal(stranger.records.size, 1);
  const failed = fixture(); failed.fail(true);
  await assert.rejects(failed.run('t', 'Test', { id: 'c1' }), /Bağlantı/);
  assert.equal(failed.records.size, 1); assert.equal(failed.queue.length, 0);
  await assert.rejects(failed.run('t', '', { id: 'c1' }), /dosya ekleyin/);
});
test('CC alıcısı mevcut yorum ve dosya yetkileriyle bir dosyalı yorum gönderebilir', async () => {
  const f = fixture();
  f.deps.state.currentUser.id = 'cc-user';
  f.records.get('tasks/t').ccIds = ['cc-user'];
  await f.run('t', 'Bilgi notu', { id: 'c1', attachments: [file()] });
  const comment = f.records.get('tasks/t/comments/c1');
  assert.equal(comment.authorId, 'cc-user');
  assert.equal(comment.attachments.length, 1);
  assert.equal(f.records.get('tasks/t').assigneeIds.includes('cc-user'), false);
});
test('arşiv üç günle sınırlı değildir; Kıbrıs tarih sınırları ve tarihsiz eski kayıtlar korunur', () => {
  const task = { id: 't', title: 'Eski önemli rapor', status: 'Done', completedAt: '2026-01-10T23:30:00Z' };
  const filter = { search: 'önemli', from: '2026-01-11', to: '2026-01-11', includeUndated: true };
  assert.equal(archive.taskArchiveMatches(task, filter), true);
  assert.equal(archive.taskArchiveMatches(task, { ...filter, from: '2026-01-10', to: '2026-01-10' }), false);
  assert.equal(archive.taskArchiveMatches({ ...task, completedAt: undefined }, filter), true);
  assert.equal(archive.taskArchiveMatches({ ...task, completedAt: undefined }, { ...filter, includeUndated: false }), false);
  assert.equal(archive.taskArchiveMatches({ ...task, status: 'To-do' }, filter), false);
  assert.equal(archive.taskArchiveMatches(task, { ...filter, from: '2027-01-01' }), false);
  assert.equal(task.status, 'Done');
});
test('oluşturma ekleri kalır; sonradan yükleme yalnız yorumdadır, yorumlar 20 ve arşiv 25 kayıtla sayfalanır', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const comments = read('components/task-comments.tsx'), attachments = read('components/task-attachments.tsx'), archive = read('components/task-archive.tsx');
  assert.doesNotMatch(attachments, /type="file"|uploadTaskFile/);
  assert.match(read('app/(dashboard)/tasks/page.tsx'), /id="task-files"/);
  for (const page of ['app/(dashboard)/tasks/page.tsx', 'app/(dashboard)/tasks/calendar/page.tsx']) assert.match(read(page), /<TaskComments key=\{task.id\} task=\{task\} active=\{isOpen\}/);
  assert.match(comments, /limit\(20\)/); assert.match(comments, /startAfter\(cursor.current\)/);
  assert.match(comments, /readTaskComments\(task.comments\)/); assert.match(comments, /<TaskFileTile/); assert.match(read('components/task-file-tile.tsx'), /loading="lazy"/);
  assert.match(archive, /current \* 25/); assert.doesNotMatch(archive, /deleteTask|deleteDoc|firebase/);
});
