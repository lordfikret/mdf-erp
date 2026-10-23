const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

test('KK şartlı kabul filtresi bekleyen, kabul ve red kararlarını içerir', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/cup-ors-sevkiyat/page.tsx'), 'utf8');
  const ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let predicate;
  const walk = node => {
    if (ts.isIfStatement(node) && node.expression.getText(ast) === 'showKkFollowUp') {
      const statement = node.thenStatement.statements.find(ts.isExpressionStatement);
      predicate = statement.expression.right.arguments[0].getText(ast);
    }
    ts.forEachChild(node, walk);
  };
  walk(ast);
  assert.ok(predicate, 'Gerçek KK takip filtresi bulunmalı');
  const matches = Function('return (' + predicate + ')')();
  assert.equal(matches({ status: 'Şartlı Kabul Bekliyor (KK)', isKkConditionalApproved: null }), true);
  assert.equal(matches({ status: 'Kapsül Fabrikası Onayı Bekliyor', isKkConditionalApproved: true }), true);
  assert.equal(matches({ status: 'Reddedildi', isKkConditionalApproved: false }), true);
  assert.equal(matches({ status: 'Onaylandı', isKkConditionalApproved: true }), true);
  assert.equal(matches({ status: 'Reddedildi', isKkConditionalApproved: null }), false);
  assert.equal(matches({ status: 'Şartlı Kabul Bekliyor (KF)' }), false);
  assert.equal(matches({ status: 'Kalite Kontrol Onayı Bekliyor' }), false);
});
