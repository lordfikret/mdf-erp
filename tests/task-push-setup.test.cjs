const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const webpush = require('web-push');
const { validate, grantPlan, VARIABLES } = require('../scripts/configure-task-push.cjs');
test('canlı bildirim kurulumu yalnız geçerli mevcut anahtar çiftini kabul eder', () => {
  const keys = webpush.generateVAPIDKeys();
  const values = { WEB_PUSH_PUBLIC_KEY: keys.publicKey, WEB_PUSH_PRIVATE_KEY: keys.privateKey, WEB_PUSH_SUBJECT: 'mailto:test@example.com' };
  assert.doesNotThrow(() => validate(values));
  assert.throws(() => validate({ ...values, WEB_PUSH_PUBLIC_KEY: webpush.generateVAPIDKeys().publicKey }), /eşleşmiyor/);
  assert.throws(() => validate({ ...values, WEB_PUSH_SUBJECT: 'https://example.com' }), /iletişim/);
});
test('secret erişim planı mevcut koşulları, üyeleri ve etag değerini korur', () => {
  const before = { etag: 'etag', version: 3, bindings: [{ role: 'roles/secretmanager.secretAccessor', members: ['user:existing@example.com'], condition: { title: 'condition', expression: 'false' } }], auditConfigs: [{ service: 'allServices' }] };
  const original = structuredClone(before), after = grantPlan(before, 'serviceAccount:runtime', 'serviceAccount:hosting');
  assert.deepEqual(before, original); assert.deepEqual(after.bindings[0], before.bindings[0]); assert.deepEqual(after.auditConfigs, before.auditConfigs); assert.equal(after.etag, 'etag');
  assert.ok(after.bindings.some(b => b.role === 'roles/secretmanager.secretAccessor' && !b.condition && b.members.includes('serviceAccount:runtime')));
  assert.deepEqual(grantPlan(after, 'serviceAccount:runtime', 'serviceAccount:hosting'), after);
  assert.ok(after.bindings.every(b => b.role.startsWith('roles/secretmanager.')));
});
test('canlı VAPID ayarları değer içermeyen sürüm sabitli runtime secret referanslarıdır', () => {
  const yaml = fs.readFileSync(path.resolve(__dirname, '../apphosting.yaml'), 'utf8');
  for (const variable of VARIABLES) assert.match(yaml, new RegExp(`variable: ${variable}\\s+secret: ${variable}@1\\s+availability:\\s+- RUNTIME`));
  assert.match(yaml, /variable: GOOGLE_SERVICE_ACCOUNT_JSON\s+secret: GOOGLE_SERVICE_ACCOUNT_JSON@1\s+availability:\s+- RUNTIME/);
  assert.doesNotMatch(yaml, /variable: NEXT_PUBLIC_WEB_PUSH_PRIVATE|privateKey:|BEGIN PRIVATE KEY/);
});
