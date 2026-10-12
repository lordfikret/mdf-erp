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
const { filterTaskUsers } = helper.exports;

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
  assert.match(edit, /hasPermission\('manage_tasks'\)/);
  assert.match(edit, /throw new Error/);
  assert.match(edit, /dueDate: data.dueDate \|\| null/);
  assert.doesNotMatch(edit, /comments:|attachments:|creatorId:|createdAt:/);
});

test('görseller sıkıştırılır, sadece URL ve metadata kaydedilir, eşzamanlı ekleme işlemle korunur', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/components/task-attachments.tsx'), 'utf8');
  assert.ok(source.indexOf('await compressQCUploadImage(file)') < source.indexOf('await uploadBytes(target, blob'));
  assert.match(source, /blob.size > 900 \* 1024/);
  assert.match(source, /attachments.length >= 10/);
  assert.match(source, /runTransaction/);
  assert.match(source, /loading="lazy"/);
  assert.match(source, /!currentUser \|\| !canManage \|\| lock.current/);
  assert.doesNotMatch(source, /readAsDataURL|onSnapshot|getDocs/);
});
