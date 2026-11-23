const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const read = name => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');
function load(file) {
  const { outputText } = ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => name.startsWith('@/') ? {} : require(name));
  return exports;
}

test('kısayollar dört yuva tutar ve yetkisiz, yinelenen veya bilinmeyen adresleri göstermez', () => {
  const { dashboardShortcutSlots } = load('src/lib/dashboard-shortcuts.ts');
  const allowed = new Set(['/tasks', '/machines']);
  assert.deepEqual(dashboardShortcutSlots(['/tasks', '/admin', '/tasks', '/machines', '/tasks'], allowed), ['/tasks', '', '', '/machines']);
  assert.deepEqual(dashboardShortcutSlots(null, allowed), ['', '', '', '']);
});

test('sayfa seçenekleri menüdeki ana ve alt yetkileri izler', () => {
  const { availableDashboardShortcuts } = load('src/components/main-nav.tsx');
  const routes = (...permissions) => availableDashboardShortcuts(permission => permissions.includes(permission)).map(option => option.href);
  assert.deepEqual(routes('view_dashboard'), []);
  assert.ok(routes('view_tasks').includes('/tasks'));
  assert.ok(!routes('view_tasks').includes('/tasks/calendar'));
  assert.ok(routes('view_tasks', 'view_task_calendar').includes('/tasks/calendar'));
  assert.deepEqual(routes('view_own_overtime'), ['/mesailerim']);
  assert.ok(routes('view_gkk_tracking').includes('/kalite-kontrol/gkk-takip'));
});

test('kaydetme yalnızca oturumdaki profil alanını günceller, tarayıcı deposu kullanılmaz', () => {
  const store = read('src/lib/store.tsx');
  const action = store.slice(store.indexOf('const saveDashboardShortcuts'), store.indexOf('const saveTaskAssigneeGroups'));
  assert.match(action, /userId = state.currentUser\?\.id/);
  assert.match(action, /await updateItem\('users', userId, \{ dashboardShortcuts \}\)/);
  assert.match(action, /previous.currentUser\?\.id === userId/);
  assert.doesNotMatch(action + read('src/components/dashboard-shortcuts.tsx'), /localStorage|sessionStorage/);
});

test('kısayollar ortak üst çubukta, yalnızca ana sayfayla sınırlanmadan bulunur', () => {
  const layout = read('src/app/(dashboard)/layout.tsx');
  const header = layout.slice(layout.indexOf('<header'), layout.indexOf('</header>'));
  assert.match(header, /<DashboardShortcuts key=\{currentUser.id\} \/>/);
  assert.doesNotMatch(header, /pathname\s*===\s*['"]\/dashboard['"]/);
  assert.match(read('src/components/dashboard-shortcuts.tsx'), /aria-current=\{active \? 'page' : undefined\}/);
});
