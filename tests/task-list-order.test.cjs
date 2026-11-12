const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
const file = path.resolve(__dirname, '../src/lib/task-presentation.ts'), m = new Module(file, module);
m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
const { compareTaskStage } = m.exports;
test('liste aşama sırasını korur; en yeni tamamlanan bile en alttadır ve aynı aşamadaki sıralama korunur', () => {
  const tasks = Object.freeze([{ id: 'done', status: 'Done', created: 100 }, { id: 'review', status: 'In Review', created: 50 }, { id: 'oldTodo', status: 'To-do', created: 1 }, { id: 'progress', status: 'In Progress', created: 40 }, { id: 'newTodo', status: 'To-do', created: 2 }].map(Object.freeze));
  const result = [...tasks].sort((a, b) => compareTaskStage(a, b) || b.created - a.created);
  assert.deepEqual(result.map(task => task.id), ['newTodo', 'oldTodo', 'progress', 'review', 'done']);
  assert.equal(tasks[0].id, 'done');
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/tasks/page.tsx'), 'utf8');
  assert.match(source, /view === 'list' \? compareTaskStage\(a, b\) : 0/);
  assert.ok(source.indexOf('if (stageOrder) return stageOrder') < source.indexOf('if (sortBy === "dueDate")'));
});
