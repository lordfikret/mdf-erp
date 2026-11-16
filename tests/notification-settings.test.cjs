const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
function load(name, overrides = {}) {
  const file = path.join(root, name), m = new Module(file, module); m.paths = module.paths;
  m.require = key => Object.hasOwn(overrides, key) ? overrides[key] : require(key);
  m._compile(ts.transpileModule(read(name), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
  return m.exports;
}
const prefs = load('lib/notification-preferences.ts');
test('bildirim tercihleri eski işleyişi korur, kanallar bağımsızdır ve bozuk alanlar taşınmaz', () => {
  const defaults = prefs.normalizeNotificationPreferences(null);
  assert.deepEqual(defaults.assignment, { site: true, push: true, email: true });
  assert.deepEqual(defaults.comment, { site: true, push: true, email: false });
  const saved = prefs.normalizeNotificationPreferences({ assignment: { site: false, email: false, ownerId: 'other' }, comment: { push: false, email: true }, admin: true });
  assert.deepEqual(Object.keys(saved), [...prefs.notificationKinds]);
  assert.deepEqual(saved.assignment, { site: false, push: true, email: false });
  assert.deepEqual(saved.comment, { site: true, push: false, email: true });
  assert.equal(prefs.notificationAllowed(saved, 'assignment', 'push'), true);
  assert.equal(prefs.notificationAllowed(saved, 'assignment', 'site'), false);
  assert.equal(prefs.notificationKind({ id: 't--c' }), 'comment');
  assert.equal(prefs.notificationKind({ id: 'oldTask' }), 'assignment');
});
test('kişisel tercihler yalnız mevcut kullanıcının alanına kaydedilir; yetkisiz kaydetme yazmaz', async () => {
  const source = read('lib/store.tsx'), ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression; function visit(node) { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'saveNotificationPreferences') expression = node.initializer.getText(ast); ts.forEachChild(node, visit); } visit(ast);
  const writes = []; let state = { currentUser: { id: 'me' }, users: [{ id: 'me' }, { id: 'other' }] };
  let allowed = true;
  const deps = { ...prefs, React: { useCallback: fn => fn }, state, hasPermission: () => allowed, updateItem: async (...args) => writes.push(args), setState: fn => { state = fn(state); } };
  const save = Function(...Object.keys(deps), ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(...Object.values(deps));
  await save({ assignment: { push: false }, role: 'Admin', id: 'other' });
  assert.equal(writes[0][0], 'users'); assert.equal(writes[0][1], 'me');
  assert.deepEqual(Object.keys(writes[0][2]), ['notificationPreferences']);
  assert.equal(state.currentUser.notificationPreferences.assignment.push, false);
  assert.equal(state.users[1].notificationPreferences, undefined);
  allowed = false; await assert.rejects(save({}), /yetki/); assert.equal(writes.length, 1);
});
test('push gönderimi profil tercihini Admin için de kontrol eder; abonelik açma testi tercihlerden bağımsızdır', async () => {
  const source = read('lib/push-server.ts'), ast = ts.createSourceFile('server.ts', source, ts.ScriptTarget.Latest, true);
  let expression; function visit(node) { if (ts.isFunctionDeclaration(node) && node.name?.text === 'mayReceiveTasks') expression = node.getText(ast).replace('export ', ''); ts.forEachChild(node, visit); } visit(ast);
  const profile = { role: 'Admin', notificationPreferences: { assignment: { push: false }, comment: { push: true } } };
  const get = async () => ({ exists: true, data: () => profile });
  const db = { collection: () => ({ doc: () => ({ get }) }) };
  const check = Function('pushDatabase', 'notificationAllowed', ts.transpileModule(expression + '; return mayReceiveTasks;', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(() => db, prefs.notificationAllowed);
  assert.equal(await check('me', 'assignment'), false); assert.equal(await check('me', 'comment'), true); assert.equal(await check('me'), true);
  profile.pushDevicePreference = { enabled: false };
  assert.equal(await check('me', 'comment'), false); assert.equal(await check('me'), true);
});
test('test bildirimi yalnız bağlı cihaz sahibine gider, bir dakikada tekrarı engellenir', async () => {
  class PushError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
  const device = { ownerId: 'me', encrypted: 'private', lastTestAt: 0 };
  let actor = 'me', sends = 0;
  const ref = {};
  const server = { PushError, pushSettings: () => ({ enabled: true }), pushActor: async () => ({ id: actor }), mayReceiveTasks: async () => true, readPushBody: async request => request.json(), pushDatabase: () => ({ collection: () => ({ doc: () => ref }), runTransaction: async fn => fn({ get: async () => ({ exists: true, data: () => device }), update: (_, patch) => Object.assign(device, patch) }) }), openSubscription: () => ({ ownerId: device.ownerId }), sendDevicePush: async () => { sends++; } };
  const route = load('app/api/notifications/test/route.ts', { '@/lib/push-server': server });
  const request = () => new Request('https://example.test/api', { method: 'POST', body: JSON.stringify({ deviceId: 'a'.repeat(64) }) });
  actor = 'other'; assert.equal((await route.POST(request())).status, 403); assert.equal(sends, 0);
  actor = 'me'; assert.equal((await route.POST(request())).status, 200); assert.equal(sends, 1);
  assert.equal((await route.POST(request())).status, 429); assert.equal(sends, 1);
});
test('ayar ekranı ve zil sınırlı okur; tercihler kapalıyken site dinleyicisi açılmaz', () => {
  const page = read('app/(dashboard)/notification-settings/page.tsx'), bell = read('components/task-notification-bell.tsx');
  assert.match(page, /limit\(30\)/); assert.doesNotMatch(page, /onSnapshot/);
  assert.match(page, /if \(!allowed\) return/); assert.match(page, /!siteEnabled\) return/);
  assert.match(bell, /!settingsMode && notificationKinds.some/);
  assert.match(bell, /notificationAllowed\(preferences, notificationKind\(item\), "site"\)/);
  assert.match(bell, /href="\/notification-settings"/);
});
