const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src');
function load(name, overrides = {}) {
  const file = path.join(root, name), m = new Module(file, module); m.paths = module.paths;
  m.require = key => Object.hasOwn(overrides, key) ? overrides[key] : key.startsWith('./') ? load(path.join(path.dirname(name), key) + '.ts', overrides) : require(key);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
  return m.exports;
}
const workflow = load('lib/workflow-notifications.ts'), preferences = load('lib/notification-preferences.ts');
test('Cup Örs aşaması doğru bildirim türünü seçer; aynı durum tekrar bildirim üretmez', () => {
  assert.equal(workflow.workflowSignal('cup', null, { status: 'Onay Bekliyor' }).kind, 'cup_pending');
  assert.equal(workflow.workflowSignal('cup', { status: 'Onay Bekliyor' }, { status: 'Şartlı Kabul Bekliyor (KK)' }).kind, 'cup_conditional');
  assert.equal(workflow.workflowSignal('cup', { status: 'Şartlı Kabul Bekliyor (KF)' }, { status: 'Reddedildi' }).kind, 'cup_result');
  assert.equal(workflow.workflowSignal('cup', { status: 'Onaylandı' }, { status: 'Onaylandı', qcNotes: 'Yeni' }), null);
});
test('GKK rapor otomatik kaydı bildirim üretmez; karantina talep/onay/kısmi çıkış ayrıdır', () => {
  assert.equal(workflow.workflowSignal('gkk', null, { status: 'Onaylandı' }).kind, 'gkk_created');
  assert.equal(workflow.workflowSignal('gkk', { status: 'Onaylandı' }, { status: 'Onaylandı', report: {} }), null);
  assert.equal(workflow.workflowSignal('gkk', { status: 'Onaylandı' }, { status: 'Şartlı Kabul' }).kind, 'gkk_result');
  const pending = { status: 'active', releaseRequest: { status: 'pending', requestedAt: 'one' } };
  assert.equal(workflow.workflowSignal('quarantine', { status: 'active' }, pending).kind, 'quarantine_request');
  assert.equal(workflow.workflowSignal('quarantine', pending, pending), null);
  const approved = { ...pending, releaseRequest: { ...pending.releaseRequest, status: 'approved' } };
  assert.equal(workflow.workflowSignal('quarantine', pending, approved).kind, 'quarantine_result');
  assert.equal(workflow.workflowSignal('quarantine', approved, { ...approved, releaseRequest: { ...approved.releaseRequest, completedAt: 'now' } }).kind, 'quarantine_released');
});
test('alıcı yetkisi sayfa ve aşama iznini birlikte gerektirir; kişisel ret ve eski GKK izinleri gözetilir', () => {
  const event = { module: 'cup', kind: 'cup_pending', status: 'Kapsül Fabrikası Onayı Bekliyor' };
  assert.equal(workflow.workflowRecipient(event, 'Kalite', { view_shipments: true, review_cup_shipment_qc: true }), false);
  assert.equal(workflow.workflowRecipient(event, 'KF', { view_shipments: true, review_cup_shipment_kf: true }), true);
  assert.equal(workflow.workflowRecipient(event, 'KF', { view_shipments: false, review_cup_shipment_kf: true }), false);
  assert.equal(workflow.workflowRecipient({ module: 'gkk', kind: 'gkk_created' }, 'Kalite', { view_quality_control: true, manage_gkk_definitions: true }), true);
  assert.equal(workflow.workflowRecipient({ module: 'gkk', kind: 'gkk_created' }, 'Kalite', { view_quality_control: true, view_gkk_tracking: false, manage_gkk_definitions: true }), false);
  assert.equal(workflow.workflowRecipient({ module: 'quarantine', kind: 'quarantine_request' }, 'Üretim Direktörü', { view_quarantine: true }), true);
  assert.equal(workflow.workflowRecipient({ module: 'quarantine', kind: 'quarantine_request' }, 'Depo', { view_quarantine: true, manage_quarantine: true }), false);
  assert.equal(preferences.canUseNotifications(key => key === 'view_shipments'), true);
  assert.equal(preferences.notificationVisible('assignment', key => key === 'view_shipments'), false);
});

function fixture() {
  const records = new Map(Object.entries({
    'workflowNotificationEvents/event1': { ...workflow.workflowEvent('cup', 's1', null, { status: 'Onay Bekliyor', productName: 'Cup', lotNumber: 'LOT1' }, { id: 'creator', name: 'Operatör' }, 'hash') },
    'cupShipments/s1': { status: 'Onay Bekliyor' },
    'users/creator': { role: 'Operator', name: 'Operatör' },
    'users/qc': { role: 'QC', name: 'Kalite', email: 'qc@example.test', notificationPreferences: { cup_pending: { email: true } } },
    'users/kf': { role: 'KF' },
    'users/denied': { role: 'QC', customPermissions: { view_shipments: false } },
    'roles/Operator': { permissions: { view_shipments: true, create_cup_shipment: true } },
    'roles/QC': { permissions: { view_shipments: true, review_cup_shipment_qc: true } },
    'roles/KF': { permissions: { view_shipments: true, review_cup_shipment_kf: true } },
    'privatePushDevices/device': { ownerId: 'qc', encrypted: 'opaque', updatedAt: new Date().toISOString() },
  }));
  const pushed = [], mails = [], queries = [];
  const apply = (ref, patch, merge = true) => {
    const value = merge ? { ...records.get(ref.path) } : {};
    for (const [key, next] of Object.entries(patch)) value[key] = next?.union ? [...new Set([...(value[key] || []), ...next.union])] : next;
    records.set(ref.path, value);
  };
  const snapshot = ref => ({ id: ref.id, ref, exists: records.has(ref.path), data: () => records.get(ref.path) });
  const doc = key => ({ path: key, id: key.split('/').at(-1), collection: name => collection(key + '/' + name), get: async () => snapshot(doc(key)), update: async data => apply(doc(key), data), set: async (data, options) => apply(doc(key), data, !!options?.merge), delete: async () => records.delete(key) });
  const collection = (key, filters = [], size = Infinity, cursor = '') => ({
    doc: id => doc(key + '/' + id), where: (field, operator, value) => collection(key, [...filters, [field, operator, value]], size, cursor),
    orderBy: () => collection(key, filters, size, cursor), limit: count => collection(key, filters, count, cursor), select: () => collection(key, filters, size, cursor), startAfter: item => collection(key, filters, size, item.id),
    get: async () => {
      queries.push([key, filters]);
      const docs = [...records.keys()].filter(k => k.startsWith(key + '/') && !k.slice(key.length + 1).includes('/')).sort().map(k => doc(k)).filter(ref => ref.id > cursor && filters.every(([field, operator, value]) => { const data = field.split('.').reduce((obj, name) => obj?.[name], records.get(ref.path)); return operator === 'in' ? value.includes(data) : data === value; })).slice(0, size).map(snapshot);
      return { docs, size: docs.length };
    },
  });
  const db = { collection, runTransaction: async fn => fn({ get: async ref => snapshot(ref), update: (ref, data) => apply(ref, data), set: (ref, data, options) => apply(ref, data, !!options?.merge) }) };
  class PushError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
  const server = load('lib/workflow-notification-server.ts', {
    'server-only': {},
    'firebase-admin/firestore': { FieldPath: { documentId: () => '__name__' }, FieldValue: { arrayUnion: value => ({ union: [value] }) } },
    './push-server': { PushError, pushDatabase: () => db, pushSettings: () => ({ enabled: true }), equalPushSecret: (secret, hash) => secret === 'secret' && hash === 'hash', openSubscription: () => ({ ownerId: 'qc' }), sendDevicePush: async (_, content) => pushed.push(content) },
    './task-smtp': { taskSmtpPassword: () => 'mock', taskSmtpRecipients: value => value, sendTaskSmtp: async (_, recipients, content) => mails.push({ recipients, content }) },
  });
  return { server, records, pushed, mails, queries };
}
test('sunucu doğru alıcıya site/telefon/e-posta gönderir; tekrar ve aktör kendisi çoğalmaz', async () => {
  const f = fixture(); assert.equal(await f.server.dispatchWorkflowNotification('event1', 'secret'), true);
  assert.ok(f.records.has('users/qc/taskNotifications/wf-event1'));
  for (const id of ['creator', 'kf', 'denied']) assert.equal(f.records.has(`users/${id}/taskNotifications/wf-event1`), false);
  assert.equal(f.pushed.length, 1); assert.equal(f.mails.length, 1);
  assert.equal(await f.server.dispatchWorkflowNotification('event1', 'secret'), true);
  assert.equal(f.pushed.length, 1); assert.equal(f.mails.length, 1);
  assert.ok(f.queries.filter(([key]) => key === 'users').every(([, filters]) => filters.length > 0));
});
test('kanallar kapatıldığında gönderim ve cihaz okuması yapılmaz; sahte anahtar/aktör reddedilir', async () => {
  const f = fixture();
  f.records.get('users/qc').notificationPreferences = { cup_pending: { site: false, push: false, email: false } };
  await assert.rejects(f.server.dispatchWorkflowNotification('event1', 'wrong'), /doğrulanamadı/);
  assert.equal(await f.server.dispatchWorkflowNotification('event1', 'secret'), true);
  assert.equal(f.records.has('users/qc/taskNotifications/wf-event1'), false);
  assert.equal(f.pushed.length, 0); assert.equal(f.mails.length, 0);
  assert.equal(f.queries.some(([key]) => key === 'privatePushDevices'), false);
  const denied = fixture(); denied.records.get('users/creator').role = 'KF';
  await assert.rejects(denied.server.dispatchWorkflowNotification('event1', 'secret'), /yetkisi/);
});

test('sevkiyat bildirimi yalnız ileri palet geçişlerinde üretilir ve eski tercihler değişmez', () => {
  const at = new Date().toISOString();
  const pallet = { id: 'p1', name: 'Palet 1' };
  const before = status => ({ pallets: [{ ...pallet, workflowStatus: status }] });
  for (const [oldStatus, status, kind, key] of [
    ['Hazırlanıyor', 'Üretim Tamamlandı', 'shipment_production', 'productionCompletedAt'],
    ['Kalite Onaylandı', 'Depoya Sevk Edildi', 'shipment_warehouse', 'warehouseDispatchedAt'],
  ]) {
    const after = { pallets: [{ ...pallet, workflowStatus: status, [key]: at }] };
    assert.equal(workflow.workflowSignal('shipment', before(oldStatus), after).kind, kind);
    assert.equal(workflow.workflowSignal('shipment', before('Fabrikadan Çıkış Yapıldı'), after), null);
    assert.equal(workflow.workflowSignal('shipment', after, after), null);
    assert.deepEqual(preferences.normalizeNotificationPreferences({ comment: { push: false } })[kind], { site: false, push: false, email: false });
    assert.equal(preferences.notificationVisible(kind, key => key === 'view_general_shipments'), true);
    assert.equal(preferences.notificationVisible(kind, key => key === 'view_shipments'), false);
  }
});

test('sevkiyat bildirimi yetkili ve açmış alıcıya bir kez gider; geri alınan olay gönderilmez', async () => {
  const f = fixture(), at = new Date().toISOString();
  const pallet = { id: 'p1', name: 'Palet 1', workflowStatus: 'Depoya Sevk Edildi', warehouseDispatchedAt: at, warehouseDispatchedBy: 'Operatör' };
  const source = { workOrderNumber: 'İE-01', pallets: [pallet] };
  const event = workflow.workflowEvent('shipment', 's1', { pallets: [{ ...pallet, workflowStatus: 'Kalite Onaylandı', warehouseDispatchedAt: null }] }, source, { id: 'creator', name: 'Operatör' }, 'hash');
  f.records.set('workflowNotificationEvents/shipment1', event);
  f.records.set('shipments/s1', source);
  f.records.get('roles/Operator').permissions = { view_general_shipments: true, dispatch_shipments_to_warehouse: true };
  f.records.get('roles/QC').permissions = { view_general_shipments: true };
  f.records.get('users/qc').notificationPreferences = { shipment_warehouse: { site: true, push: true } };
  f.records.get('users/denied').customPermissions = { view_general_shipments: false };
  f.records.get('users/denied').notificationPreferences = { shipment_warehouse: { site: true } };
  f.records.set('users/optout', { role: 'QC' });
  assert.equal(await f.server.dispatchWorkflowNotification('shipment1', 'secret'), true);
  const saved = f.records.get('users/qc/taskNotifications/wf-shipment1');
  assert.equal(saved.url, '/shipments');
  assert.equal(saved.kind, 'shipment_warehouse');
  assert.equal(f.records.has('users/denied/taskNotifications/wf-shipment1'), false);
  assert.equal(f.records.has('users/optout/taskNotifications/wf-shipment1'), false);
  assert.equal(await f.server.dispatchWorkflowNotification('shipment1', 'secret'), true);
  assert.equal(f.pushed.length, 1);
  f.records.set('workflowNotificationEvents/shipment2', event);
  f.records.set('shipments/s1', { ...source, pallets: [{ ...pallet, warehouseDispatchedAt: null }] });
  assert.equal(await f.server.dispatchWorkflowNotification('shipment2', 'secret'), true);
  assert.equal(f.records.has('users/qc/taskNotifications/wf-shipment2'), false);
});

function pendingOvertimeFixture() {
  const f = fixture();
  const source = { id: 'request', number: 'MS-20261118-01', createdBy: 'creator', revision: 1, rows: [{ id: 'row', personId: 'user-person', name: 'Kişisel İsim', decision: 'pending' }] };
  const event = workflow.workflowEvent('overtime', source.id, null, { ...source, notificationAuditId: 'audit' }, { id: 'creator', name: 'Talep Eden' }, 'hash');
  f.records.set('workflowNotificationEvents/overtime1', event);
  f.records.set('overtimeRequests/request', source);
  f.records.set('overtimeRequests/request/events/audit', { actorId: 'creator', revision: 1, notificationEventId: 'overtime1', action: 'Talep oluşturuldu' });
  f.records.get('roles/Operator').permissions = { view_overtime: true, create_overtime: true };
  f.records.get('roles/QC').permissions = { view_overtime: true, approve_overtime: true };
  f.records.get('users/qc').notificationPreferences = { overtime_pending: { site: true, push: true, email: true } };
  f.records.get('users/denied').customPermissions = { approve_overtime: false };
  f.records.get('users/denied').notificationPreferences = { overtime_pending: { site: true } };
  f.records.set('roles/Staff', { permissions: { view_own_overtime: true } });
  for (const id of ['person', 'other']) f.records.set('users/' + id, { role: 'Staff', email: id + '@example.test', notificationPreferences: { overtime_pending: { site: true, push: false, email: true } } });
  return { ...f, event, source };
}
test('bekleyen mesai yalnız yetkili onaycı ve ilgili ERP personeline tercihlerine göre bir kez gönderilir', async () => {
  const f = pendingOvertimeFixture();
  assert.deepEqual(preferences.normalizeNotificationPreferences({ assignment: { push: false } }).overtime_pending, { site: false, push: false, email: false });
  assert.equal(preferences.notificationVisible('overtime_pending', key => key === 'view_own_overtime'), true);
  assert.equal(await f.server.dispatchWorkflowNotification('overtime1', 'secret'), true);
  assert.equal(f.records.get('users/person/taskNotifications/wf-overtime1').url, '/mesailerim');
  assert.equal(f.records.get('users/qc/taskNotifications/wf-overtime1').url, '/mesailer?notificationRecord=request');
  for (const id of ['creator', 'other', 'denied']) assert.equal(f.records.has(`users/${id}/taskNotifications/wf-overtime1`), false);
  assert.equal(f.pushed.length, 1);
  assert.deepEqual(f.mails.flatMap(mail => mail.recipients).sort(), ['person@example.test', 'qc@example.test']);
  assert.doesNotMatch(f.mails.find(mail => mail.recipients.includes('person@example.test')).content.text, /Kişisel İsim|MS-20261118-01/);
  await f.server.dispatchWorkflowNotification('overtime1', 'secret');
  assert.equal(f.mails.length, 2); assert.equal(f.pushed.length, 1);
});
test('talep beklemede değilse ya da oluşturma geçmişi eşleşmiyorsa bekleyen bildirimi gitmez', async () => {
  const changed = pendingOvertimeFixture();
  changed.source.rows[0].decision = 'approved';
  assert.equal(await changed.server.dispatchWorkflowNotification('overtime1', 'secret'), true);
  assert.equal(changed.mails.length, 0);
  const bad = pendingOvertimeFixture();
  bad.records.get('overtimeRequests/request/events/audit').actorId = 'another';
  await assert.rejects(bad.server.dispatchWorkflowNotification('overtime1', 'secret'), /doğrulanamadı/);
  assert.equal(bad.mails.length, 0);
});

test('transaction başarısızsa kuyruk çalışmaz; aynı durum ve tekrar denemesi yeni olay üretmez', async () => {
  const queue = [], writes = [];
  let fail = false;
  const firestore = {
    collection: (...args) => ({ path: args.filter(item => typeof item === 'string').join('/') }),
    doc: (...args) => args.length === 1 ? { id: 'event1', path: 'workflowNotificationEvents/event1' } : { id: args.at(-1), path: args.slice(1).join('/') },
    runTransaction: async (_, fn) => {
      const pending = [];
      await fn({ get: async () => ({ exists: () => true, data: () => ({ status: 'Onay Bekliyor' }) }), update: (...args) => pending.push(['update', ...args]), set: (...args) => pending.push(['set', ...args]) });
      if (fail) throw new Error('Kaydedilemedi');
      writes.push(...pending);
    },
  };
  const client = load('lib/workflow-notification-client.ts', { 'firebase/firestore': firestore, './firebase/config': { db: {} }, './push-client': { taskPushCapability: async () => ({ secret: 'secret', hash: 'hash' }), enqueueTaskPush: async value => queue.push(value) } });
  const actor = { id: 'creator', name: 'Operatör' };
  fail = true; await assert.rejects(client.updateWorkflowRecord(actor, 'cup', 's1', { status: 'Onaylandı' }));
  assert.equal(queue.length, 0); assert.equal(writes.length, 0);
  fail = false; await client.updateWorkflowRecord(actor, 'cup', 's1', { status: 'Onaylandı' });
  assert.equal(queue.length, 1); assert.equal(writes.length, 2);
  assert.equal(queue[0].workflowEventId, 'event1');
  await client.updateWorkflowRecord(actor, 'cup', 's1', { status: 'Onay Bekliyor' });
  assert.equal(queue.length, 1);
  const notice = await client.prepareWorkflowNotification(actor, 'cup', 's1');
  notice.write({ set() {} }, { status: 'Onay Bekliyor' }, { status: 'Onaylandı' });
  notice.write({ set() { throw Error('Aynı duruma yazmamalı'); } }, { status: 'Onaylandı' }, { status: 'Onaylandı' });
  notice.dispatch(); assert.equal(queue.length, 1);
});

test('görev yetkisi olmayan Cup/GKK kullanıcısı bildirim cihazı açabilir, görev push alamaz', async () => {
  const source = fs.readFileSync(path.join(root, 'lib/push-server.ts'), 'utf8'), ast = ts.createSourceFile('server.ts', source, ts.ScriptTarget.Latest, true);
  let expression; function visit(node) { if (ts.isFunctionDeclaration(node) && node.name?.text === 'mayReceiveTasks') expression = node.getText(ast).replace('export ', ''); ts.forEachChild(node, visit); } visit(ast);
  const db = { collection: name => ({ doc: () => ({ get: async () => ({ exists: true, data: () => name === 'users' ? { role: 'Cup', notificationPreferences: {} } : { permissions: { view_shipments: true } } }) }) }) };
  const check = Function('pushDatabase', 'notificationAllowed', 'hasNotificationAccess', ts.transpileModule(expression + '; return mayReceiveTasks;', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(() => db, preferences.notificationAllowed, workflow.hasNotificationAccess);
  assert.equal(await check('person'), true);
  assert.equal(await check('person', 'assignment'), false);
});
