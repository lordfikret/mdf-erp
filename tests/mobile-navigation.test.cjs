const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync(require('node:path').resolve(__dirname, '../src/components/main-nav.tsx'), 'utf8');
function handler(mobile) {
  const ast = ts.createSourceFile('nav.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  function visit(node) { if (ts.isJsxAttribute(node) && node.name.getText(ast) === 'onClickCapture') expression = node.initializer.expression.getText(ast); ts.forEachChild(node, visit); }
  visit(ast); assert.ok(expression);
  const calls = [];
  class Element { constructor(link) { this.link = link; } closest(selector) { assert.equal(selector, 'a[href]'); return this.link; } }
  const invoke = Function('isMobile', 'setOpenMobile', 'Element', ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(mobile, value => calls.push(value), Element);
  return { calls, invoke: (link, options = {}) => invoke({ button: 0, target: new Element(link), ...options }) };
}
test('mobil sayfa bağlantısı menüyü kapatır; grup butonu ve yeni sekme tıklaması kapatmaz', () => {
  const mobile = handler(true);
  mobile.invoke(false); assert.deepEqual(mobile.calls, []);
  mobile.invoke(true, { ctrlKey: true }); mobile.invoke(true, { metaKey: true }); mobile.invoke(true, { button: 1 }); assert.deepEqual(mobile.calls, []);
  mobile.invoke(true); assert.deepEqual(mobile.calls, [false]);
});
test('masaüstü menü durumu değişmez; mobil açılışı rota değişikliği sanılmaz', () => {
  const desktop = handler(false); desktop.invoke(true); assert.deepEqual(desktop.calls, []);
  assert.match(source, /previousPathname = React.useRef\(pathname\)/);
  assert.match(source, /previousPathname.current !== pathname/);
  assert.match(source, /if \(isMobile && navigated\) setOpenMobile\(false\)/);
});
