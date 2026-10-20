const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const file = path.resolve(__dirname, '../src/lib/role-hierarchy.ts');
const compiled = new Module(file, module);
compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, file);
const { canManageLowerRole: canManage, assertLowerRole, assertPermissionDelegation, mergeRolePermissionEdits, permissionMapsEqual } = compiled.exports;
const roles = [
  { id: 'Admin', sortOrder: 0 }, { id: 'Direktör', sortOrder: 1 }, { id: 'Mühendis', sortOrder: 2 },
  { id: 'Teknisyen', sortOrder: 3 }, { id: 'Operatör', sortOrder: 4 }, { id: 'Eşit', sortOrder: 2 },
];
const engineer = { role: 'Mühendis' };

test('mühendis yalnız alt sıraları yönetir, kendi/eşit/üst rolleri yönetemez', () => {
  for (const role of ['Teknisyen', 'Operatör']) assert.equal(canManage(engineer, role, roles), true);
  for (const role of ['Admin', 'Direktör', 'Mühendis', 'Eşit', 'Yok']) {
    assert.equal(canManage(engineer, role, roles), false);
    assert.throws(() => assertLowerRole(engineer, role, roles), /aşağıdaki/);
  }
  assert.equal(canManage({ role: 'Admin' }, 'Mühendis', roles), true);
  assert.equal(canManage(null, 'Operatör', roles), false);
});

test('eksik veya geçersiz sıra numarası yetki vermez; liste dizilimi yetki sırasını değiştirmez', () => {
  assert.equal(canManage(engineer, 'Operatör', [...roles].reverse()), true);
  assert.equal(canManage(engineer, 'Eksik', [...roles, { id: 'Eksik' }]), false);
  assert.equal(canManage(engineer, 'Bozuk', [...roles, { id: 'Bozuk', sortOrder: NaN }]), false);
  assert.equal(canManage({ role: 'Eksik' }, 'Operatör', [...roles, { id: 'Eksik' }]), false);
});

test('kendinde olmayan izin verilemez, mevcut izinler korunabilir ve geri alınabilir', () => {
  assert.throws(() => assertPermissionDelegation({}, { manage_roles: true }, () => false), /Kendinizde bulunmayan/);
  assert.doesNotThrow(() => assertPermissionDelegation({}, { view_dashboard: true }, permission => permission === 'view_dashboard'));
  assert.doesNotThrow(() => assertPermissionDelegation({ manage_roles: true }, { manage_roles: true }, () => false));
  assert.doesNotThrow(() => assertPermissionDelegation({ manage_roles: true }, { manage_roles: false }, () => false));
});

test('otomatik doldurma verilen alt yönetici yetkiyi başkasına devredemez veya kaldıramaz', () => {
  assert.throws(() => assertPermissionDelegation({}, { use_qc_autofill: true }, () => true), /yalnızca Admin/);
  assert.throws(() => assertPermissionDelegation({ use_qc_autofill: true }, { use_qc_autofill: false }, () => true), /yalnızca Admin/);
  assert.throws(() => assertPermissionDelegation({ use_qc_autofill: true }, {}, () => true), /yalnızca Admin/);
  assert.doesNotThrow(() => assertPermissionDelegation({ use_qc_autofill: true }, { use_qc_autofill: true, view_dashboard: true }, () => true));
});

test('rol kaydı sadece değişen kutuları yazar, varsayılan/eski izinler korunur', () => {
  const original = { view_quality_control: true };
  const initial = { view_quality_control: true, view_gkk_tracking: true };
  assert.deepEqual(mergeRolePermissionEdits(original, initial, initial), original);
  assert.deepEqual(mergeRolePermissionEdits(original, initial, { ...initial, view_gkk_tracking: false }), { view_quality_control: true, view_gkk_tracking: false });
  assert.equal(permissionMapsEqual({ manage_roles: true, view_users: false }, { view_users: false, manage_roles: true }), true);
  assert.equal(permissionMapsEqual({}, { view_users: false }), false);
});

test('rol ve kişisel kayıt işlemleri hiyerarşiyi kontrol eder; alt yönetici sıra alanını yazmaz', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
  for (const name of ['updateUserCustomPermissions', 'updateUserMachineAuth', 'updateRolePermissions', 'updateRoleColor']) {
    const start = source.indexOf('const ' + name + ' =');
    const block = source.slice(start, source.indexOf('\n  },', start));
    assert.match(block, /assertLowerRole/, name);
  }
  const start = source.indexOf('const updateRoleOrder =');
  const branch = source.slice(source.indexOf("if (state.currentUser?.role !== 'Admin')", start), source.indexOf('\n    const batch =', source.indexOf('return;', start)));
  assert.match(branch, /Rol sıralamasını yalnızca Admin/);
  assert.match(branch, /assertPermissionDelegation/);
  assert.match(branch, /\{ permissions: role.permissions \|\| \{\} \}/);
  assert.doesNotMatch(branch, /sortOrder: index/);
});

function roleSaveFixture() {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
  const ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  const walk = node => {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'updateRoleOrder') expression = node.initializer.getText(ast);
    ts.forEachChild(node, walk);
  };
  walk(ast);
  const state = { currentUser: engineer, roles: roles.map(role => ({ ...role, permissions: {} })).sort((a,b) => Number(a.sortOrder) - Number(b.sortOrder) || a.id.localeCompare(b.id)) };
  const writes = []; let commits = 0;
  const bindings = {
    React: { useCallback: callback => callback }, state,
    hasPermission: permission => ['manage_roles', 'view_dashboard'].includes(permission),
    assertLowerRole, assertPermissionDelegation, permissionMapsEqual,
    normalizeIncomingQualityPermissions: permissions => permissions,
    db: {}, doc: (_db, _collection, id) => id,
    writeBatch: () => ({ update: (id, value) => writes.push({ id, value }), commit: async () => { commits++; } }),
    setState: update => update(state),
  };
  const js = ts.transpileModule('const operation = ' + expression + '; return operation;', {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const save = Function(...Object.keys(bindings), js)(...Object.values(bindings));
  return { save, state, writes, commits: () => commits };
}

test('kayıt fonksiyonu üst rol ve sıra değişikliğini commit etmeden reddeder', async () => {
  const fixture = roleSaveFixture();
  const reordered = [...fixture.state.roles];
  [reordered[2], reordered[3]] = [reordered[3], reordered[2]];
  await assert.rejects(fixture.save(reordered), /sıralamasını yalnızca Admin/);
  const protectedEdit = fixture.state.roles.map(role => role.id === 'Direktör' ? { ...role, permissions: { view_dashboard: true } } : role);
  await assert.rejects(fixture.save(protectedEdit), /aşağıdaki/);
  const escalation = fixture.state.roles.map(role => role.id === 'Operatör' ? { ...role, permissions: { delete_user: true } } : role);
  await assert.rejects(fixture.save(escalation), /Kendinizde bulunmayan/);
  assert.equal(fixture.commits(), 0);
});

test('kayıt fonksiyonu sadece değişen alt rolün izinlerini tek batch ile yazar, sırayı yazmaz', async () => {
  const fixture = roleSaveFixture();
  await fixture.save(fixture.state.roles.map(role => role.id === 'Operatör' ? { ...role, permissions: { view_dashboard: true } } : role));
  assert.equal(fixture.commits(), 1);
  assert.deepEqual(fixture.writes, [{ id: 'Operatör', value: { permissions: { view_dashboard: true } } }]);
});
