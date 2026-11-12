const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/lib/task-editor.ts');
const helper = new Module(filename, module);
helper._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);
const { filterTaskUsers, saveTaskGroup, applyTaskGroup } = helper.exports;

test('gruplar kayıt, üye düzenleme ve tekrar atamada mükerrer kişi oluşturmaz', () => {
  const initial = saveTaskGroup([], ' Kalite Kontrol ', ['a', 'b', 'a'], 'g1');
  assert.deepEqual(initial, [{ id: 'g1', name: 'Kalite Kontrol', memberIds: ['a', 'b'] }]);
  const edited = saveTaskGroup(initial, 'Kalite Kontrol', ['b', 'c'], 'g1');
  assert.equal(edited.length, 1);
  assert.deepEqual(initial[0].memberIds, ['a', 'b']);
  assert.deepEqual(applyTaskGroup(['a', 'b'], edited[0].memberIds, ['a', 'b', 'c']), ['a', 'b', 'c']);
  assert.deepEqual(applyTaskGroup([], ['b', 'silinmis'], ['b']), ['b']);
  assert.throws(() => saveTaskGroup(initial, 'kalite kontrol', ['a'], 'g2'), /zaten var/);
  assert.throws(() => saveTaskGroup(initial, 'Kalite', [], 'g2'), /kişi seçin/);
});

test('cmdk false disabled niteliği tıklamayı engellemez; sadece true devre dışıdır', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/components/ui/command.tsx'), 'utf8');
  assert.match(source, /data-\[disabled=true\]:pointer-events-none/);
  assert.match(source, /data-\[disabled=true\]:opacity-50/);
  assert.doesNotMatch(source, /data-\[disabled\]:pointer-events-none|data-\[disabled\]:opacity-50/);
});

test('gruplar mevcut kullanıcı kaydında saklanır, yeni sürekli sorgu eklenmez', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
  const save = source.slice(source.indexOf('  const saveTaskAssigneeGroups ='), source.indexOf('  const addComment ='));
  assert.match(save, /hasPermission\('manage_task_groups'\)/);
  assert.match(save, /updateItem\('users', user.id, \{ taskAssigneeGroups: groups \}\)/);
  assert.doesNotMatch(save, /onSnapshot|getDocs|collection\(/);
});

test('kullanıcı araması Türkçe harf, boşluk, isim ve e-postayı eşleştirir', () => {
  const users = [{ id: '1', name: 'Fikret İmurge', email: 'fikret@example.com' },
    { id: '2', name: 'Işıl Şahin', email: 'isil@example.com' }, { id: '3', name: 'Özgür Çelik' }];
  const ids = query => filterTaskUsers(users, query).map(user => user.id);
  assert.deepEqual(ids(' FİKRET  imurge '), ['1']);
  assert.deepEqual(ids('isil sahin'), ['2']);
  assert.deepEqual(ids('ozgur celik'), ['3']);
  assert.deepEqual(ids('fikret@example'), ['1']);
  assert.deepEqual(ids('bulunmayan'), []);
  assert.deepEqual(ids(''), ['1', '2', '3']);
});

test('görev formu arama sonuçlarını seçenek olarak verir, kayıt tamamlanana kadar tekrarını engeller', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/tasks/page.tsx'), 'utf8');
  assert.match(source, /Command shouldFilter=\{false\}/);
  assert.match(source, /CommandItem key=\{user.id\} value=\{user.id\} onSelect=/);
  assert.match(source, /filterTaskUsers\(assignableUsers, userSearch\)/);
  assert.match(source, /await updateTask\(editingTask.id, data\)/);
  assert.match(source, /saveLock.current \|\| !title.trim\(\)/);
  assert.match(source, /Görevi Düzenle/);
});

test('görev düzenlemesi yetki kontrolü yapar ve yorumlar, görseller, oluşturucu bilgilerini ezmez', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
  const edit = source.slice(source.indexOf('  const updateTask ='), source.indexOf('  const addComment ='));
  assert.match(edit, /hasPermission\('edit_own_tasks'\)/);
  assert.match(edit, /throw new Error/);
  assert.match(edit, /dueDate: data.dueDate \|\| null/);
  const patch = edit.slice(edit.indexOf('const patch ='), edit.indexOf('const ref ='));
  assert.doesNotMatch(patch, /comments:|attachments:|creatorId:|createdAt:/);
});

test('görseller sıkıştırılır, sadece URL ve metadata kaydedilir, eşzamanlı ekleme işlemle korunur', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/components/task-attachments.tsx'), 'utf8');
  const upload = fs.readFileSync(path.resolve(__dirname, '../src/lib/task-file-upload.ts'), 'utf8');
  assert.ok(upload.indexOf('await taskImage(file)') < upload.indexOf('await uploadBytes(target, blob'));
  assert.match(upload, /blob.size > 900 \* 1024/);
  assert.match(source, /canEditTask\(snapshot.data\(\) as Task, currentUser.id, true\)/);
  const comments = fs.readFileSync(path.resolve(__dirname, '../src/components/task-comments.tsx'), 'utf8');
  const validation = fs.readFileSync(path.resolve(__dirname, '../src/lib/task-comment-files.ts'), 'utf8');
  assert.match(validation, /files.length > 10/);
  assert.match(comments, /uploadTaskFile/);
  assert.doesNotMatch(source, /type="file"|uploadTaskFile/);
  assert.match(source, /runTransaction/);
  assert.match(source, /<TaskFileTile/);
  assert.match(fs.readFileSync(path.resolve(__dirname, '../src/components/task-file-tile.tsx'), 'utf8'), /loading="lazy"/);
  assert.match(source, /!currentUser \|\| !canManage \|\| lock.current/);
  assert.doesNotMatch(source, /readAsDataURL|onSnapshot|getDocs/);
});
