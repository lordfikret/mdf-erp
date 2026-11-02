const test = require('node:test');
const assert = require('node:assert/strict');
const { plan, normalized, MEMBER, ROLE, EXPRESSION } = require('../scripts/grant-push-database-writer.cjs');
test('bildirim IAM planı sadece varsayılan veritabanı koşullu servis rolünü ekler', () => {
  const before = { version: 3, etag: 'etag', bindings: [{ role: 'roles/firebaseauth.viewer', members: [MEMBER] }, { role: 'roles/datastore.user', members: ['user:other@example.test'], condition: { title: 'other', expression: 'resource.name == "other"' } }], auditConfigs: [{ service: 'allServices', auditLogConfigs: [{ logType: 'ADMIN_READ' }] }] };
  const original = structuredClone(before), after = plan(before);
  assert.deepEqual(before, original); assert.equal(after.etag, before.etag);
  assert.deepEqual(after.bindings.slice(0, 2), before.bindings); assert.deepEqual(after.auditConfigs, before.auditConfigs);
  assert.equal(after.bindings[2].role, ROLE); assert.deepEqual(after.bindings[2].members, [MEMBER]); assert.equal(after.bindings[2].condition.expression, EXPRESSION);
  assert.equal(plan(after), null); assert.throws(() => plan({ bindings: [] }), /etag/);
  assert.equal(normalized(after), normalized({ ...after, bindings: [...after.bindings].reverse() }));
});
