const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const read = file => fs.readFileSync(path.resolve(__dirname, '../src', file), 'utf8');

test('otomatik doldurma Admin dışındaki rol ve kişisel yetki istisnalarından önce reddedilir', () => {
  const source = read('lib/store.tsx');
  const check = source.slice(source.indexOf('  const hasPermission ='), source.indexOf('// 1. Check for personal user custom permissions'));
  assert.match(check, /currentUser.role === 'Admin'/);
  assert.match(check, /if \(permission === 'use_qc_autofill'\) return false/);
  assert.ok(check.indexOf("currentUser.role === 'Admin'") < check.indexOf("permission === 'use_qc_autofill'"));
});

test('yetki matrisi ve kişisel istisna ekranı Admin olmayanlardan otomatik doldurma yetkisini gizler', () => {
  const source = read('app/(dashboard)/permissions/page.tsx');
  assert.equal((source.match(/filter\(permission => permission.id !== 'use_qc_autofill' \|\| isAdmin\)/g) || []).length, 2);
  assert.match(source, /disabled=\{!canEditRole\(role.id\) \|\| !canGrantPermission\(permission.id\) \|\| role.id === 'Admin' \|\| permission.id === 'use_qc_autofill'\}/);
  assert.match(source, /Sadece Admin/);
  const entry = read('app/(dashboard)/kalite-kontrol-formlari/giris/page.tsx');
  assert.match(entry, /canAutofill = canEnter && currentUser\?\.role === 'Admin'/);
});
