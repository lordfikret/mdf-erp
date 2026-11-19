const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
const root = path.resolve(__dirname, '../src'), read = file => fs.readFileSync(path.join(root, file), 'utf8');
test('pano ve takvim bilgi ekranında dosyalar yapılacaklardan önce; kompakt stil yalnız bu pencereye uygulanır', () => {
  for (const file of ['app/(dashboard)/tasks/page.tsx', 'app/(dashboard)/tasks/calendar/page.tsx']) {
    const source = read(file), detail = source.slice(source.indexOf('function TaskDetailDialog'));
    assert.match(detail, /detailStyles.dialog/); assert.match(detail, /space-y-3 py-1/);
    assert.ok(detail.indexOf('<TaskDetailInfo') < detail.indexOf('<TaskAttachments'));
    assert.ok(detail.indexOf('<TaskAttachments') < detail.indexOf('<TaskChecklist'));
    assert.match(detail, /<TaskComments/); assert.match(detail, /<TaskActivityLog/);
    assert.ok(detail.indexOf('<TaskCommentJump') < detail.indexOf('<TaskDetailInfo'));
    assert.match(detail, /detailStyles\.body/);
    assert.match(detail, /detailStyles\.discussion/);
    assert.match(detail, /<TaskStatusSelect task=\{task\} labelled/);
  }
  const css = read('components/task-detail.module.css');
  assert.match(css, /padding: 16px/); assert.match(css, /min-height: 28px/);
  assert.match(css, /width: 18px/); assert.doesNotMatch(css, /display:\s*none/);
  assert.match(css, /@media \(min-width: 920px\)/);
  assert.match(css, /li:has\(input:checked\)/);
  const create = read('app/(dashboard)/tasks/page.tsx');
  assert.ok(create.indexOf('<Label>Atanan Kişiler') < create.indexOf('<Label htmlFor="dueDate">'));
  assert.match(create, /Yapılacaklar · To-do/);
});
test('atananlar tarih satırının üstünde; metinler ve açıklama kayıpsız kalır', () => {
  const React = require('react'), file = path.join(root, 'components/task-detail-info.tsx'), m = new Module(file, module); m.paths = module.paths;
  const span = ({ children }) => React.createElement('span', {}, children);
  m.require = key => key === '@/lib/task-presentation' ? { taskDayKey: () => '2026-11-12' } : key === '@/components/ui/avatar' ? { Avatar: span, AvatarImage: () => null, AvatarFallback: span } : require(key);
  m._compile(ts.transpileModule(read('components/task-detail-info.tsx'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, file);
  const task = Object.freeze({ assigneeNames: ['Personel'], assigneeAvatars: [], dueDate: '2026-11-12', priority: 'Yüksek', description: 'Birinci satır\nİkinci satır' });
  const html = require('react-dom/server').renderToStaticMarkup(React.createElement(m.exports.TaskDetailInfo, { task }));
  assert.ok(html.indexOf('Personel') < html.indexOf('Son teslim tarihi'));
  assert.match(html, /12\.11\.2026/); assert.match(html, /Birinci satır\nİkinci satır/);
  assert.equal(task.description, 'Birinci satır\nİkinci satır');
  assert.doesNotMatch(read('components/task-detail-info.tsx'), /firebase|useStore|updateDoc/);
});
