const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const read = file => fs.readFileSync(path.resolve(__dirname, '../src', file), 'utf8');

test('Admin olmayan kullanıcıya rol veya kişisel izinle otomatik doldurma verilebilir', () => {
  const source = read('lib/store.tsx');
  const ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'hasPermission') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); };
  walk(ast);
  const js = ts.transpileModule('const check = ' + expression + '; return check;', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const check = (rolePermission, customPermission) => {
    const state = { currentUser: { role: 'Kalite', customPermissions: customPermission === undefined ? {} : { use_qc_autofill: customPermission } }, roles: [{ id: 'Kalite', permissions: { use_qc_autofill: rolePermission } }] };
    return Function('React', 'state', 'incomingQualityLegacy', 'normalizeIncomingQualityPermissions', 'taskPermissionDefaults', js)({ useCallback: fn => fn }, state, {}, permissions => permissions, {})('use_qc_autofill');
  };
  assert.equal(check(true), true);
  assert.equal(check(false, true), true);
  assert.equal(check(true, false), false);
  assert.equal(check(false), false);
});

test('yetki matrisi ve kişisel istisna ekranı Admin olmayanlardan otomatik doldurma yetkisini gizler', () => {
  const source = read('app/(dashboard)/permissions/page.tsx');
  assert.equal((source.match(/filter\(permission => permission.id !== 'use_qc_autofill' \|\| isAdmin\)/g) || []).length, 2);
  assert.match(source, /disabled=\{!canEditRole\(role.id\) \|\| !canGrantPermission\(permission.id\) \|\| role.id === 'Admin'\}/);
  assert.doesNotMatch(source, /if \(permission.id === 'use_qc_autofill'\) return/);
  assert.match(source, /permission !== 'use_qc_autofill' && hasPermission\(permission\)/);
  const entry = read('app/(dashboard)/kalite-kontrol-formlari/giris/page.tsx');
  assert.match(entry, /canAutofill = canEnter && hasPermission\('use_qc_autofill'\)/);
});
