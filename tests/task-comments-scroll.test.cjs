const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const file = path.resolve(__dirname, '../src/components/task-comments.tsx'), source = fs.readFileSync(file, 'utf8');
function layout(deps) {
  const ast = ts.createSourceFile('comments.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression; const visit = node => { if (ts.isCallExpression(node) && node.expression.getText(ast) === 'React.useLayoutEffect') expression = node.arguments[0].getText(ast); ts.forEachChild(node, visit); }; visit(ast);
  return Function(...Object.keys(deps), ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(...Object.values(deps));
}
function fixture() {
  const node = { scrollTop: 0, scrollHeight: 900, getBoundingClientRect: () => ({ top: 10 }), querySelectorAll: () => [{ dataset: { commentId: 'a' }, getBoundingClientRect: () => ({ top: 60 }) }] };
  const deps = { viewport: { current: node }, allowed: true, comments: [{ id: 'a', authorId: 'other' }, { id: 'b', authorId: 'other' }], anchor: { current: undefined }, firstScroll: { current: true }, followTail: { current: true }, newest: { current: '' }, currentUser: { id: 'me' } };
  return { node, deps, run: () => layout(deps)() };
}
test('yorum penceresi son yorumdan açılır; eskiyi okurken yeni mesaj zorla aşağı indirmez', () => {
  const f = fixture(); f.run(); assert.equal(f.node.scrollTop, 900); assert.equal(f.deps.firstScroll.current, false);
  f.node.scrollTop = 130; f.deps.followTail.current = false; f.deps.comments.push({ id: 'c', authorId: 'other' }); f.run(); assert.equal(f.node.scrollTop, 130);
  f.deps.comments.push({ id: 'd', authorId: 'me' }); f.run(); assert.equal(f.node.scrollTop, 900);
});
test('eski yorumlar eklenirken görünür satırın konumu korunur; araya gelen canlı mesaj çapayı tüketmez', () => {
  const f = fixture(); f.node.scrollTop = 120; f.deps.anchor.current = { id: 'a', offset: 20, height: 700, top: 120, ready: false };
  f.run(); assert.equal(f.node.scrollTop, 120); assert.ok(f.deps.anchor.current);
  f.deps.anchor.current.ready = true; f.run(); assert.equal(f.node.scrollTop, 150); assert.equal(f.deps.anchor.current, undefined);
  f.deps.anchor.current = { id: 'missing', offset: 0, height: 700, top: 40, ready: true }; f.run(); assert.equal(f.node.scrollTop, 240);
});
test('yalnız yorum alanı kayar; üstte otomatik/eski yorum erişimi ve yarım genişlikte dosya alanı bulunur', () => {
  assert.match(source, /role="log" aria-label="Görev yorumları"/);
  assert.match(source, /overflow-y-auto overscroll-contain/);
  assert.match(source, /className=\{comments.length \? "h-\[min\(40dvh,320px\)\][^"]+" : "rounded-xl border px-3 py-2"\}/);
  assert.match(source, /node.scrollTop <= 24 && more/);
  assert.match(source, /startAfter\(cursor.current\), limit\(20\)/);
  assert.match(source, /grid grid-cols-2 items-end gap-2/);
  assert.equal((source.match(/>Temizle<\/Button>/g) || []).length, 1);
  assert.equal((source.match(/aria-label="Gönder"/g) || []).length, 1);
  const render = source.slice(source.indexOf('return <section'));
  assert.ok(render.indexOf('Önceki yorumlar yükleniyor') < render.indexOf('{comments.map'));
});
