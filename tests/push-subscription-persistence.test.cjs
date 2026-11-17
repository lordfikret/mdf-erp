const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { createHash, webcrypto } = require('node:crypto');
const root = path.resolve(__dirname, '../src');
function load(name, overrides = {}) {
  const file = path.join(root, name), m = new Module(file, module); m.paths = module.paths;
  m.require = key => Object.hasOwn(overrides, key) ? overrides[key] : require(key);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
  return m.exports;
}
const account = load('lib/push-account-state.ts'), prefs = load('lib/notification-preferences.ts');
test('15 saniyelik profil zaman aşımı veya oturumun yüklenmesi çıkış sayılmaz', () => {
  assert.equal(account.pushAccountOwner(null, false, { ready: false, email: null }), undefined);
  assert.equal(account.pushAccountOwner(null, false, { ready: true, email: 'u@example.test' }), undefined);
  assert.equal(account.pushAccountOwner({ id: 'u', email: 'u@example.test' }, true, { ready: true, email: 'u@example.test' }), undefined);
  assert.equal(account.pushAccountOwner({ id: 'u', email: 'u@example.test' }, false, { ready: true, email: 'other@example.test' }), undefined);
  assert.equal(account.pushAccountOwner({ id: 'u', email: 'u@example.test' }, false, { ready: true, email: 'U@example.test' }), 'u');
  assert.equal(account.pushAccountOwner(null, false, { ready: true, email: null }), null);
});
test('varsayılan yalnız görseldeki görev atama ve yorum kanallarıdır; kaydedilen seçimler aynen kalır', () => {
  const defaults = prefs.normalizeNotificationPreferences(undefined);
  assert.deepEqual(defaults.assignment, { site: true, push: true, email: true });
  assert.deepEqual(defaults.comment, { site: true, push: true, email: false });
  for (const kind of prefs.notificationKinds.filter(kind => !['assignment', 'comment'].includes(kind))) assert.deepEqual(defaults[kind], { site: false, push: false, email: false });
  const saved = Object.fromEntries(prefs.notificationKinds.map((kind, i) => [kind, { site: i % 2 === 0, push: i % 2 !== 0, email: true }]));
  const before = JSON.stringify(saved);
  assert.deepEqual(prefs.normalizeNotificationPreferences(saved), saved);
  assert.equal(JSON.stringify(saved), before);
  // Legacy partial settings retain the old fallbacks; changing defaults is not a migration.
  assert.deepEqual(prefs.normalizeNotificationPreferences({ cup_result: { push: true }, assignment: { site: false } }).cup_result, { site: true, push: true, email: false });
  assert.deepEqual(prefs.normalizeNotificationPreferences({ unknown: { site: true } }), defaults);
});

async function withBrowser(work) {
  const names = ['navigator', 'window', 'Notification', 'MessageChannel', 'localStorage', 'fetch', 'crypto'];
  const previous = Object.fromEntries(names.map(name => [name, Object.getOwnPropertyDescriptor(global, name)]));
  const storage = new Map(), requests = [], bindings = [];
  const state = { prompts: 0, unsubscribes: 0, subscribes: 0, fail: false, permission: 'granted' };
  const bytes = new Uint8Array(65).fill(3), publicKey = Buffer.from(bytes).toString('base64url');
  let subscription;
  const makeSubscription = () => ({ endpoint: state.endpoint || 'https://fcm.googleapis.com/stable-endpoint', options: { applicationServerKey: bytes.buffer }, toJSON() { return { endpoint: this.endpoint, keys: { auth: 'mock', p256dh: 'mock' } }; }, async unsubscribe() { state.unsubscribes++; subscription = null; return true; } });
  subscription = makeSubscription();
  const deviceId = createHash('sha256').update(subscription.endpoint).digest('hex');
  storage.set('medef.push.device.v1', JSON.stringify({ ownerId: 'u', deviceId, revokeSecret: 'a'.repeat(64) }));
  const registration = { active: { postMessage: (message, ports) => { bindings.push(message.ownerId); ports[0].reply({ ok: true }); } }, pushManager: { getSubscription: async () => subscription, subscribe: async () => { state.subscribes++; return subscription = makeSubscription(); } } };
  const auth = { currentUser: { email: 'u@example.test', getIdToken: async () => 'mock-session' } };
  const native = { get permission() { return state.permission; }, requestPermission: async () => { state.prompts++; return state.permission; } };
  const globals = {
    crypto: webcrypto, navigator: { serviceWorker: { getRegistration: async () => state.workerMissing ? undefined : registration, register: async () => { state.workerMissing = false; return registration; }, ready: Promise.resolve(registration) } },
    window: { Notification: native }, Notification: native,
    MessageChannel: class { constructor() { this.port1 = { onmessage: null, close() {} }; this.port2 = { reply: data => queueMicrotask(() => this.port1.onmessage?.({ data })) }; } },
    localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    fetch: async (url, init) => {
      requests.push({ url, method: init.method });
      if (url === '/api/notifications/push-preference') {
        if (!state.fail && init.method === 'POST') state.accountEnabled = JSON.parse(init.body).enabled;
        return { ok: !state.fail, json: async () => state.fail ? { error: 'temporary failure' } : { ownerId: 'u', enabled: state.accountEnabled !== false } };
      }
      if (!state.fail && init.method === 'POST' && url === '/api/notifications/push') state.accountEnabled = true;
      const responseDevice = init.body && url === '/api/notifications/push' && init.method === 'POST' ? createHash('sha256').update(JSON.parse(init.body).subscription.endpoint).digest('hex') : deviceId;
      return { ok: !state.fail, json: async () => state.fail ? { error: 'temporary failure' } : !init.method ? { enabled: true, publicKey } : { ownerId: 'u', deviceId: responseDevice, ok: true } };
    },
  };
  names.forEach(name => Object.defineProperty(global, name, { configurable: true, writable: true, value: globals[name] }));
  try { await work({ state, storage, requests, bindings, publicKey, registration, auth, clearSubscription: () => { subscription = null; }, fresh: () => load('lib/push-client.ts', { './firebase/config': { auth } }) }); }
  finally { names.forEach(name => previous[name] ? Object.defineProperty(global, name, previous[name]) : delete global[name]); }
}
test('deploy/yenileme, yavaş profil ve çıkış aynı aboneliği korur; aynı hesap dönüşünde tekrar izin istenmez', async () => withBrowser(async f => {
  const before = JSON.parse(f.storage.get('medef.push.device.v1'));
  const client = f.fresh();
  await client.synchronizePushAccount(undefined);
  await client.synchronizePushAccount(null);
  assert.equal(f.state.unsubscribes, 0); assert.equal(f.requests.length, 0);
  assert.equal(f.bindings.at(-1), 'u');
  await client.synchronizePushAccount('u', 'u@example.test');
  assert.equal(f.bindings.at(-1), 'u'); assert.equal(f.requests.length, 1);
  const saved = JSON.parse(f.storage.get('medef.push.device.v1'));
  assert.equal(saved.deviceId, before.deviceId); assert.equal(saved.revokeSecret, before.revokeSecret);
  // A deploy reload gets a new JS module but keeps browser storage and the subscription.
  const reloaded = f.fresh(); await reloaded.synchronizePushAccount('u', 'u@example.test');
  assert.equal(f.requests.length, 1); assert.equal(await reloaded.devicePushEnabled('u'), true);
  assert.equal(f.state.prompts, 0); assert.equal(f.state.unsubscribes, 0); assert.equal(f.state.subscribes, 0);
}));
test('aç düğmesi aynı aboneliği ve iptal anahtarını kullanır; HTTP hatasında ikisini de silmez', async () => withBrowser(async f => {
  const client = f.fresh(), before = JSON.parse(f.storage.get('medef.push.device.v1'));
  f.state.fail = true;
  await assert.rejects(client.enableDevicePush({ id: 'u', email: 'u@example.test' }, f.publicKey), /temporary failure/);
  assert.equal(f.state.unsubscribes, 0); assert.equal(f.state.subscribes, 0);
  assert.deepEqual(JSON.parse(f.storage.get('medef.push.device.v1')), before);
  f.state.fail = false;
  await client.enableDevicePush({ id: 'u', email: 'u@example.test' }, f.publicKey);
  assert.equal(f.state.unsubscribes, 0); assert.equal(f.state.subscribes, 0);
  assert.equal(JSON.parse(f.storage.get('medef.push.device.v1')).revokeSecret, before.revokeSecret);
}));
test('otomatik yenileme hatası aboneliği kapatmaz ve her odakta yeni sunucu isteği üretmez', async () => withBrowser(async f => {
  const client = f.fresh(); f.state.fail = true;
  await assert.rejects(client.synchronizePushAccount('u', 'u@example.test'), /temporary failure/);
  await client.synchronizePushAccount('u', 'u@example.test');
  assert.equal(f.requests.length, 1); assert.equal(f.state.unsubscribes, 0);
  assert.equal(await client.devicePushEnabled('u'), true);
}));
test('başka hesaba geçiş eski hesabın telefon bildirimlerini engeller; açıkça kapatma aboneliği kaldırır', async () => withBrowser(async f => {
  const client = f.fresh();
  await client.synchronizePushAccount('other', 'other@example.test');
  assert.equal(f.bindings.at(-1), null); assert.equal(f.state.unsubscribes, 1);
  assert.equal(f.storage.has('medef.push.device.v1'), false);
  assert.equal(await client.devicePushEnabled('other'), false);
}));
test('sunucu anahtarı farklıysa çalışan abonelik sessizce iptal edilmez', async () => withBrowser(async f => {
  const client = f.fresh();
  await assert.rejects(client.enableDevicePush({ id: 'u', email: 'u@example.test' }, Buffer.from(new Uint8Array(65).fill(4)).toString('base64url')), /anahtarı mevcut abonelikle uyuşmuyor/);
  assert.equal(f.state.unsubscribes, 0); assert.equal(f.state.subscribes, 0); assert.equal(f.requests.length, 0);
}));
test('kullanıcı açıkça kapattığında odak/deploy eşitlemesi bildirimleri geri açmaz', async () => withBrowser(async f => {
  const client = f.fresh(); await client.synchronizePushAccount('u', 'u@example.test');
  await client.disableDevicePush();
  assert.equal(f.state.unsubscribes, 1); assert.equal(f.storage.has('medef.push.device.v1'), false);
  const calls = f.requests.length;
  await f.fresh().synchronizePushAccount('u', 'u@example.test');
  assert.equal(f.requests.length, calls + 1); assert.equal(f.state.subscribes, 0); assert.equal(await client.devicePushEnabled('u'), false);
}));
test('ilk kayıtta yanıt kaybolsa bile abonelik korunur, sonraki eşitleme aynı cihazı tamamlar', async () => withBrowser(async f => {
  f.storage.clear(); f.clearSubscription(); f.state.fail = true;
  const client = f.fresh();
  await assert.rejects(client.enableDevicePush({ id: 'u', email: 'u@example.test' }, f.publicKey), /temporary failure/);
  assert.equal(f.state.subscribes, 1); assert.equal(f.state.unsubscribes, 0);
  const pending = JSON.parse(f.storage.get('medef.push.device.v1'));
  assert.equal(pending.pending, true); assert.equal(await client.devicePushEnabled('u'), false);
  f.state.fail = false; await client.synchronizePushAccount('u', 'u@example.test');
  assert.equal(await client.devicePushEnabled('u'), true); assert.equal(f.state.subscribes, 1);
  assert.equal(JSON.parse(f.storage.get('medef.push.device.v1')).revokeSecret, pending.revokeSecret);
}));
test('bir kez açılan cihaz çıkıştan sonra da açık kalır; eski ek anahtar gerekmez', async () => withBrowser(async f => {
  const old = JSON.parse(f.storage.get('medef.push.device.v1')); old.keepAfterLogout = false;
  f.storage.set('medef.push.device.v1', JSON.stringify(old));
  const client = f.fresh(); await client.synchronizePushAccount('u', 'u@example.test'); f.auth.currentUser = null;
  await client.synchronizePushAccount(null); assert.equal(f.bindings.at(-1), 'u');
  assert.equal(f.state.unsubscribes, 0);
  assert.equal(await client.devicePushEnabled('u'), true);
  await client.synchronizePushAccount(undefined, undefined, true); assert.equal(f.bindings.at(-1), null);
  assert.equal(f.storage.has('medef.push.device.v1'), true);
}));
test('çıkış ekranı veya deploy yenilenmesi mevcut bağı korur; kapat düğmesi kesin olarak susturur', async () => withBrowser(async f => {
  const client = f.fresh(); await client.synchronizePushAccount('u','u@example.test');
  f.auth.currentUser = null;
  const reloaded = f.fresh(); await reloaded.synchronizePushAccount(undefined); await reloaded.synchronizePushAccount(null);
  assert.equal(f.bindings.at(-1),'u'); assert.equal(await reloaded.devicePushEnabled('u'),true);
  f.auth.currentUser = { email: 'u@example.test', getIdToken: async () => 'mock-session' };
  await reloaded.synchronizePushAccount('u','u@example.test'); await reloaded.disableDevicePush(); await reloaded.synchronizePushAccount(null);
  assert.equal(f.bindings.at(-1),null); assert.equal(await reloaded.devicePushEnabled('u'),false);
}));
test('izinli ve daha önce etkin cihazda kaybolan abonelik otomatik onarılır; izin sorulmaz', async () => withBrowser(async f => {
  const client = f.fresh(); f.clearSubscription(); f.state.workerMissing = true;
  await client.synchronizePushAccount('u', 'u@example.test');
  assert.equal(f.state.prompts, 0); assert.equal(f.state.subscribes, 1); assert.equal(await client.devicePushEnabled('u'), true);
  assert.equal(f.requests.length, 2); assert.equal(f.state.unsubscribes, 0);
}));
test('oturum yüklenirken mevcut kişisel bağ susturulmaz; açık izin reddi otomatik değiştirilmez', async () => withBrowser(async f => {
  const client = f.fresh(); await client.synchronizePushAccount('u', 'u@example.test');
  const calls = f.bindings.length; await client.synchronizePushAccount(undefined); assert.equal(f.bindings.length, calls);
  f.clearSubscription(); f.state.permission = 'denied'; await client.synchronizePushAccount('u','u@example.test');
  assert.equal(f.state.subscribes,0); assert.equal(f.state.prompts,0);
}));
test('kapatma sırasında sunucu hatası olsa bile otomatik onarım kullanıcı tercihini geri açmaz', async () => withBrowser(async f => {
  const client = f.fresh(); await client.synchronizePushAccount('u','u@example.test');
  f.state.fail = true; await assert.rejects(client.disableDevicePush());
  assert.equal(JSON.parse(f.storage.get('medef.push.device.v1')).disabled,true);
  f.state.fail = false; await client.synchronizePushAccount('u','u@example.test');
  assert.equal(f.state.subscribes,0); assert.equal(await client.devicePushEnabled('u'),false);
}));
test('site verileri silinse de hesap açık tercihi ve tarayıcı izni varsa abonelik kendiliğinden kurulur',async()=>withBrowser(async f=>{f.storage.clear();f.clearSubscription();f.state.workerMissing=true;f.state.accountEnabled=true;const client=f.fresh();await client.synchronizePushAccount('u','u@example.test');assert.equal(await client.devicePushEnabled('u'),true);assert.equal(f.state.prompts,0);assert.equal(f.state.subscribes,1);assert.equal(f.requests.filter(r=>r.url==='/api/notifications/push-preference').length,1);}));
test('hesapta kapatılan tercih site verileri silinince veya deploy olunca geri açılmaz',async()=>withBrowser(async f=>{f.storage.clear();f.clearSubscription();f.state.accountEnabled=false;const client=f.fresh();await client.synchronizePushAccount('u','u@example.test');await client.synchronizePushAccount('u','u@example.test');assert.equal(f.state.subscribes,0);assert.equal(f.state.prompts,0);assert.equal(f.requests.length,1);await f.fresh().synchronizePushAccount('u','u@example.test');assert.equal(f.state.subscribes,0);}));
test('hesap tercihi açık olsa bile silinen/engellenen tarayıcı izni sessizce aşılamaz',async()=>withBrowser(async f=>{for(const permission of['default','denied']){f.storage.clear();f.clearSubscription();f.state.accountEnabled=true;f.state.permission=permission;await f.fresh().synchronizePushAccount('u','u@example.test');assert.equal(f.state.subscribes,0);assert.equal(f.state.prompts,0);assert.equal(f.requests.length,0);}}));
test('izinli başka cihaz aynı hesapla açılınca yeni uç otomatik kaydolur; yeniden izin istenmez',async()=>withBrowser(async f=>{f.storage.clear();f.clearSubscription();f.state.endpoint='https://fcm.googleapis.com/second-device';f.state.workerMissing=true;f.state.accountEnabled=true;const client=f.fresh();await client.synchronizePushAccount('u','u@example.test');assert.equal(f.state.prompts,0);assert.equal(f.state.subscribes,1);assert.equal(f.state.unsubscribes,0);assert.equal(await client.devicePushEnabled('u'),true);assert.equal(JSON.parse(f.storage.get('medef.push.device.v1')).deviceId,createHash('sha256').update(f.state.endpoint).digest('hex'));}));
test('çevrimdışı Kapat talimatı izin açık kalsa da sunucuya sonraki eşitlemede iletilir',async()=>withBrowser(async f=>{const client=f.fresh();await client.synchronizePushAccount('u','u@example.test');f.state.fail=true;await assert.rejects(client.disableDevicePush());assert.equal(JSON.parse(f.storage.get('medef.push.device.v1')).disableRequested,true);f.state.fail=false;await f.fresh().synchronizePushAccount('u','u@example.test');assert.equal(f.state.accountEnabled,false);assert.equal(f.storage.has('medef.push.device.v1'),false);assert.equal(f.state.prompts,0);}));
