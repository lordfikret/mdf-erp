const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const test = require('node:test');
function load(name) {
  const file = path.resolve(__dirname, '../src/lib', name + '.ts'); const compiled = new Module(file, module); compiled.paths = module.paths;
  compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file); return compiled.exports;
}
const { changeTaskChecklist, taskChecklistProgress } = load('task-checklist');
const { taskDayKey, taskIsOverdue, taskMatchesSearch, taskRowTone } = load('task-presentation');
const manager = { id: 'creator', name: 'Yönetici', canManage: true };
const assignee = { id: 'person', name: 'Personel', canManage: false };
const now = '2026-10-29T12:00:00Z';
const item = { id: 'todo1', text: 'Raporu kontrol et', completed: false, createdAt: now, createdBy: 'Yönetici' };
const fixture = () => ({ id: 'task1', title: 'Kalite planı', description: 'Kayıtları incele', status: 'In Progress', priority: 'Yüksek', creatorId: 'creator', assigneeIds: ['person'], assigneeNames: ['Ahmet'], checklist: [{ ...item }], comments: [{ id: 'c1' }], attachments: [{ id: 'file' }] });

test('eski görevlerde liste isteğe bağlıdır; ekleme mevcut görev alanlarını değiştirmez', () => {
  const task = fixture(); delete task.checklist; const before = structuredClone(task);
  const list = changeTaskChecklist(task, { action: 'add', id: 'todo1', text: '  Kontrol et  ' }, manager, now);
  assert.equal(list[0].text, 'Kontrol et'); assert.equal(list[0].completed, false); assert.equal(list[0].createdBy, 'Yönetici');
  assert.deepEqual(task, before); assert.deepEqual(taskChecklistProgress(task), { total: 0, completed: 0, percent: 0 });
});

test('aynı ekleme ve işaretleme isteği tekrar geldiğinde çoğaltma veya yeni tarih üretmez', () => {
  let task = fixture();
  assert.equal(changeTaskChecklist(task, { action: 'add', id: item.id, text: item.text }, manager, now), task.checklist);
  task.checklist = changeTaskChecklist(task, { action: 'set', id: item.id, completed: true }, assignee, now);
  assert.equal(task.checklist[0].completedBy, 'Personel');
  assert.equal(changeTaskChecklist(task, { action: 'set', id: item.id, completed: true }, manager, 'later'), task.checklist);
  assert.equal(task.status, 'In Progress', 'tüm maddeleri tamamlamak görevin inceleme/onay akışını atlamaz');
  assert.deepEqual(taskChecklistProgress(task), { total: 1, completed: 1, percent: 100 });
  const unchecked = changeTaskChecklist(task, { action: 'set', id: item.id, completed: false }, assignee, now);
  assert.equal(unchecked[0].completedAt, null); assert.equal(unchecked[0].completedBy, null);
});

test('atanan kişi ve oluşturan işaretleyebilir; liste yönetimi yetkili kişide kalır', () => {
  const task = fixture();
  for (const actor of [assignee, { id: 'creator', name: 'Oluşturan', canManage: false }]) assert.equal(changeTaskChecklist(task, { action: 'set', id: item.id, completed: true }, actor, now)[0].completed, true);
  assert.throws(() => changeTaskChecklist(task, { action: 'set', id: item.id, completed: true }, { id: 'other', name: 'Diğer', canManage: false }, now), /yetkiniz/);
  for (const change of [{ action: 'add', id: 'new', text: 'Yeni' }, { action: 'rename', id: item.id, text: 'Yeni metin', expectedText: item.text }, { action: 'remove', id: item.id, expectedText: item.text }]) assert.throws(() => changeTaskChecklist(task, change, assignee, now), /yetkiniz/);
});

test('düzenleme ve silme sadece seçilen maddeyi etkiler; eski metinle kayıt ezilmez', () => {
  const task = fixture(); task.checklist.push({ ...item, id: 'todo2' });
  const renamed = changeTaskChecklist(task, { action: 'rename', id: item.id, text: 'Yeni metin', expectedText: item.text }, manager, now);
  assert.equal(renamed[0].text, 'Yeni metin'); assert.equal(renamed[1].text, item.text);
  task.checklist = renamed;
  assert.throws(() => changeTaskChecklist(task, { action: 'rename', id: item.id, text: 'Eski ekran', expectedText: item.text }, manager, now), /başka bir işlemde/);
  assert.equal(changeTaskChecklist(task, { action: 'remove', id: item.id, expectedText: 'Yeni metin' }, manager, now).length, 1);
  assert.throws(() => changeTaskChecklist(task, { action: 'remove', id: item.id, expectedText: item.text }, manager, now), /başka bir işlemde/);
});

test('boş metinler, aşırı uzun metinler, geçersiz kimlik ve madde sınırı kontrol edilir', () => {
  for (const text of ['', '   ', 'a'.repeat(301)]) assert.throws(() => changeTaskChecklist(fixture(), { action: 'add', id: 'new', text }, manager, now), /karakter/);
  assert.throws(() => changeTaskChecklist(fixture(), { action: 'add', id: '../bad', text: 'Yeni' }, manager, now), /kimliği/);
  const task = fixture(); task.checklist = Array.from({ length: 100 }, (_, i) => ({ ...item, id: 'todo' + i }));
  assert.throws(() => changeTaskChecklist(task, { action: 'add', id: 'new', text: 'Yeni' }, manager, now), /100/);
});

test('işlem güncel görevden yalnız liste alanını yazar; yorum, görsel ve durum korunur', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
  const ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let expression;
  const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'updateTaskChecklist') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); }; walk(ast);
  const code = ts.transpileModule('const change = ' + expression + '; return change;', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let record = fixture(); const writes = [];
  const deps = { React: { useCallback: fn => fn }, state: { currentUser: assignee }, hasPermission: permission => permission === 'check_task_checklist', db: {}, doc: (_, collection, id) => id, collection: () => 'activity', taskActivity: () => ({}), runTransaction: async (_, fn) => fn({ get: async () => ({ exists: () => true, data: () => record }), set: () => {}, update: (_, fields) => { writes.push(fields); record = { ...record, ...fields }; } }), changeTaskChecklist };
  const update = Function(...Object.keys(deps), code)(...Object.values(deps));
  await update('task1', { action: 'set', id: item.id, completed: true });
  assert.deepEqual(Object.keys(writes[0]), ['checklist']);
  assert.deepEqual(record.comments, fixture().comments); assert.deepEqual(record.attachments, fixture().attachments);
  record.checklist.push({ ...item, id: 'concurrent' });
  await update('task1', { action: 'set', id: item.id, completed: false });
  assert.ok(record.checklist.some(item => item.id === 'concurrent'));
  deps.state.currentUser = { id: 'unauthorized', name: 'Diğer' };
  await assert.rejects(update('task1', { action: 'set', id: item.id, completed: true }), /yetkiniz/);
});

test('takvim ve geciken hesapları KKTC saatini kullanır; tamamlananlar gecikmiş sayılmaz', () => {
  assert.equal(taskDayKey('2026-10-29T22:30:00Z'), '2026-10-30');
  assert.equal(taskDayKey('2026-10-29'), '2026-10-29');
  assert.equal(taskDayKey('bad'), '');
  assert.equal(taskIsOverdue({ ...fixture(), dueDate: '2026-10-28' }, '2026-10-29'), true);
  assert.equal(taskIsOverdue({ ...fixture(), status: 'Done', dueDate: '2026-10-28' }, '2026-10-29'), false);
  assert.equal(taskMatchesSearch(fixture(), 'Ahmet'), true); assert.equal(taskMatchesSearch(fixture(), 'RAPORU'), true);
});

test('tamamlanan satır yeşil, geciken kırmızı, incelemede sarı ve devam eden mavi olur', () => {
  const task = fixture();
  assert.match(taskRowTone({ ...task, status: 'Done', dueDate: '2000-01-01' }), /bg-emerald-50/);
  assert.match(taskRowTone({ ...task, dueDate: '2000-01-01' }), /bg-red-50/);
  assert.match(taskRowTone({ ...task, status: 'In Review' }), /bg-amber-50/);
  assert.match(taskRowTone(task), /bg-blue-50/);
  assert.match(taskRowTone({ ...task, status: 'To-do' }), /bg-slate-50/);
});

test('liste satırı tıklayınca genişler ve işaretlenebilir listeyi açar; pano kartı kompakt kalır', () => {
  const row = fs.readFileSync(path.resolve(__dirname, '../src/components/task-list-row.tsx'), 'utf8');
  const board = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/tasks/page.tsx'), 'utf8');
  assert.match(row, /aria-expanded=\{expanded\}/);
  assert.match(row, /setExpanded\(value => !value\)/);
  assert.match(row, /expanded && <div/);
  assert.match(row, /<TaskChecklist key=\{task.id\} task=\{task\}/);
  assert.match(row, /taskRowTone\(task\)/);
  assert.match(board, /<TaskListRow key=\{task.id\}/);
  const card = board.slice(board.indexOf('const TaskCard ='), board.indexOf('const TaskColumn ='));
  const closedCard = card.slice(0, card.indexOf('{expanded && <div'));
  assert.doesNotMatch(closedCard, /task.description|<TaskChecklist|onClick=\{onCardClick\}/);
  assert.match(card, /min-h-\[104px\]/);
  assert.match(card, /aria-expanded=\{expanded\}/);
  assert.match(card, /setExpanded\(value => !value\)/);
  assert.match(card, /expanded && <div/);
  assert.match(card, /<TaskChecklist key=\{task.id\} task=\{task\}/);
  assert.match(card, /task.description/);
  assert.doesNotMatch(board, /<SheetContent/);
});

test('pano ve takvim ortak listeyi gösterir; sahte yüzde yoktur ve günün tüm görevleri açılabilir', () => {
  const board = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/tasks/page.tsx'), 'utf8');
  const calendar = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/tasks/calendar/page.tsx'), 'utf8');
  for (const page of [board, calendar]) { assert.match(page, /<TaskChecklist key=\{task.id\} task=\{task\}/); assert.match(page, /TaskStatusSelect/); assert.doesNotMatch(page, /width: '65%'|w-80 shrink-0|-m-8/); }
  assert.match(board, /useDroppable\(\{ id \}\)/); assert.match(board, /activationConstraint: \{ distance: 6 \}/); assert.match(board, /xl:grid-cols-4/); assert.match(board, /setView\('list'\)/);
  assert.match(calendar, /Tarihsiz Görevler/); assert.match(calendar, /Günlük görev listesi/); assert.match(calendar, /setSelectedId\(task.id\)/); assert.match(calendar, /fetchUsers\(\)/);
});

test('liste ekranı işaretli maddeleri ve role uygun kontrolleri gerçekten üretir', () => {
  const React = require('react'); const { renderToStaticMarkup } = require('react-dom/server');
  const file = path.resolve(__dirname, '../src/components/task-checklist.tsx');
  const compiled = new Module(file, module); compiled.paths = module.paths; const original = compiled.require.bind(compiled);
  let actor = assignee; let canManage = false;
  compiled.require = id => {
    if (id === '@/lib/store') return { useStore: () => ({ currentUser: actor, hasPermission: () => canManage, updateTaskChecklist: async () => {} }) };
    if (id === '@/lib/task-checklist') return { taskChecklistProgress };
    if (id === '@/hooks/use-toast') return { useToast: () => ({ toast: () => {} }) };
    if (id === '@/components/ui/input') return { Input: props => React.createElement('input', props) };
    if (id === '@/components/ui/button') return { Button: ({ variant, size, ...props }) => React.createElement('button', props) };
    if (id === '@/components/ui/alert-dialog') return new Proxy({}, { get: (_, name) => props => name === 'AlertDialog' && !props.open ? null : React.createElement('div', null, props.children) });
    return original(id);
  };
  compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, file);
  const task = fixture(); task.checklist[0].completed = true;
  const render = () => renderToStaticMarkup(React.createElement(compiled.exports.TaskChecklist, { task }));
  let html = render(); assert.match(html, /type="checkbox"[^>]*checked/); assert.match(html, /line-through/); assert.doesNotMatch(html, /Madde ekle|maddesini sil/);
  actor = { id: 'other' }; html = render(); assert.match(html, /type="checkbox"[^>]*disabled/);
  actor = manager; canManage = true; html = render(); assert.match(html, /Yeni yapılacak madde/); assert.match(html, /maddesini düzenle/); assert.match(html, /maddesini sil/);
});
