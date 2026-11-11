const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const test = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const file = path.resolve(__dirname, '../src/components/task-people-meta.tsx');
const compiled = new Module(file, module); compiled.paths = module.paths;
const original = compiled.require.bind(compiled);
compiled.require = id => {
  if (id === '@/lib/task-comments-data') {
    const source = path.resolve(__dirname, '../src/lib/task-comments-data.ts'), helper = new Module(source, module);
    helper._compile(ts.transpileModule(fs.readFileSync(source, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, source);
    return helper.exports;
  }
  if (id === '@/lib/utils') return { cn: (...values) => values.filter(Boolean).join(' ') };
  if (id === '@/components/ui/avatar') return { Avatar: props => React.createElement('span', props), AvatarFallback: props => React.createElement('span', props), AvatarImage: props => props.src ? React.createElement('img', props) : null };
  return original(id);
};
compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, file);
const render = task => renderToStaticMarkup(React.createElement(compiled.exports.TaskPeopleMeta, { task }));

test('yorum ve görsel sayıları gerçek kayıtlardan okunur', () => {
  const html = render({ comments: [{}, {}, {}], attachments: [{}, {}] });
  assert.match(html, /aria-label="3 yorum"/); assert.match(html, /aria-label="2 dosya"/);
  const modern = render({ comments: [{}], commentCount: 12, attachments: [{}], commentAttachmentCount: 5 });
  assert.match(modern, /aria-label="13 yorum"/); assert.match(modern, /aria-label="6 dosya"/);
  assert.match(render({}), /aria-label="0 yorum"/);
  assert.doesNotMatch(render({}), /Atananlar:|kişi daha/);
});

test('en fazla üç avatar, kişi adları ve fotoğrafsız kişilerde baş harfleri görünür', () => {
  const html = render({ assigneeNames: ['Ahmet Şahin', 'Işıl Demir', 'Fikret İmurge', 'Nabeel Nasim', 'Ali'], assigneeAvatars: ['https://example.com/avatar.png'] });
  assert.match(html, /src="https:\/\/example.com\/avatar.png"/);
  assert.match(html, /alt="Ahmet Şahin"/);
  assert.match(html, />AŞ</); assert.match(html, />ID</); assert.match(html, />Fİ</);
  assert.match(html, /aria-label="2 kişi daha"/);
  assert.match(html, /Atananlar: Ahmet Şahin, Işıl Demir, Fikret İmurge, Nabeel Nasim, Ali/);
});

test('comments dizi değilse sayaç çökmez; map yorumlar ve içindeki dosyalar sayılır', () => {
  for (const value of [null, undefined, {}, 3, true, 'geçersiz']) assert.match(render({ comments: value }), /aria-label="0 yorum"/);
  const html = render({ comments: { c1: { text: 'Eski yorum', attachments: { f1: { name: 'Rapor.pdf' } } }, c2: { text: 'İkinci yorum' } }, commentCount: 1 });
  assert.match(html, /aria-label="3 yorum"/); assert.match(html, /aria-label="1 dosya"/);
});

test('pano ve liste ortak metaveriyi kullanır; ek sorgu veya kayıt işlemi yoktur', () => {
  for (const relative of ['src/app/(dashboard)/tasks/page.tsx', 'src/components/task-list-row.tsx']) {
    const source = fs.readFileSync(path.resolve(__dirname, '..', relative), 'utf8');
    assert.match(source, /<TaskPeopleMeta task=\{task\}/);
  }
  const source = fs.readFileSync(file, 'utf8');
  assert.doesNotMatch(source, /useStore|fetch\(|getDoc|onSnapshot|updateDoc/);
});
