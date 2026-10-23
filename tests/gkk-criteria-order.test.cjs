const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol/gkk-raporlari/page.tsx'), 'utf8');
const ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let handler;
const walk = node => {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'handleMoveCriteria') handler = node.initializer.getText(ast);
  ts.forEachChild(node, walk);
};
walk(ast);

test('GKK kriterleri tüm alanları korunarak taşınır, sınır dışına çıkılmaz', () => {
  assert.ok(handler);
  const js = ts.transpileModule('const move = ' + handler + '; return move;', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const original = [{ name: 'Boy', min: '19.00', max: '19.30', unit: 'mm', type: 'numeric' }, { name: 'Görsel', type: 'boolean', min: '', max: '', unit: '' }, { name: 'Çap', min: '9.60', max: '9.70', unit: 'mm', type: 'numeric' }];
  let state = original;
  const move = Function('setCriteriaList', js)(update => { state = update(state); });
  move(1, -1);
  assert.deepEqual(state, [original[1], original[0], original[2]]);
  move(1, 1);
  assert.deepEqual(state, [original[1], original[2], original[0]]);
  const current = state;
  move(0, -1);
  move(2, 1);
  move(-1, 1);
  assert.equal(state, current);
  assert.equal(original[0].name, 'Boy');
  assert.match(source, /criteriaList: cleanCriteria/);
  assert.match(source, /disabled=\{idx === 0\}/);
  assert.match(source, /disabled=\{idx === criteriaList.length - 1\}/);
});
