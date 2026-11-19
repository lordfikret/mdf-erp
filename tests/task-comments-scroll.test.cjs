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
  assert.match(source, /className=\{comments.length \? "max-h-\[55dvh\][^"]+" : "rounded-xl border px-3 py-2"\}/);
  assert.doesNotMatch(source, /min-h-32|h-\[min\(40dvh,320px\)\]/);
  assert.match(source, /slice\(-4\)/);
  assert.match(source, /node.scrollTop <= 24 && more/);
  assert.match(source, /startAfter\(cursor.current\), limit\(20\)/);
  assert.match(source, /grid grid-cols-2 items-end gap-2/);
  assert.equal((source.match(/>Temizle<\/Button>/g) || []).length, 1);
  assert.equal((source.match(/aria-label="Gönder"/g) || []).length, 1);
  const render = source.slice(source.indexOf('return <section'));
  assert.ok(render.indexOf('Önceki yorumlar yükleniyor') < render.indexOf('{comments.map'));
  assert.match(source, /export function TaskCommentJump/);
  assert.match(source, /field\.focus\(\{ preventScroll: true \}\); field\.scrollIntoView/);
  assert.match(source, /<label[^>]+>Yorum yaz<\/label>/);
  assert.match(source, /peer-focus-visible:ring-2/);
});
test('yorum yüksekliği tek yorumda küçüktür; dördüncüden sonra büyümez ve görsel boyutlarına tepki verir',()=>{
  const ast=ts.createSourceFile('comments.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let expression;
  const visit=node=>{if(ts.isCallExpression(node)&&node.expression.getText(ast)==='React.useEffect'&&node.arguments[0].getText(ast).includes('slice(-4)'))expression=node.arguments[0].getText(ast);ts.forEachChild(node,visit);};visit(ast);
  const make=count=>{const rows=Array.from({length:count},(_,i)=>({getBoundingClientRect:()=>({top:i*70,bottom:i*70+58})})),node={style:{},scrollHeight:count*70,scrollTop:0,querySelectorAll:()=>rows};const deps={viewport:{current:node},comments:rows,followTail:{current:true},window:{innerHeight:1000,addEventListener(){},removeEventListener(){}},ResizeObserver:class{constructor(fn){this.fn=fn;}observe(){}disconnect(){}}};const effect=Function(...Object.keys(deps),ts.transpileModule('return '+expression,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText)(...Object.values(deps));effect();return node;};
  assert.equal(make(1).style.maxHeight,'82px');assert.equal(make(4).style.maxHeight,'292px');assert.equal(make(5).style.maxHeight,'292px');
});
