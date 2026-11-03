const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src');
function load(name, overrides = {}) {
  const file = path.join(root, name), compiled = new Module(file, module);
  compiled.paths = module.paths;
  compiled.require = request => Object.hasOwn(overrides, request) ? overrides[request] : request.startsWith('@/') ? load(request.slice(2) + '.ts', overrides) : require(request);
  compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
  return compiled.exports;
}
const pure = load('lib/gkk-product-groups.ts');
const groups = [{ id: 'case', name: 'Kovan' }, { id: 'powder', name: 'Barut' }];
const products = [{ id: 'p1', code: '01', name: 'ÇELİK KOVAN', groupId: 'case', template: { custom: true } }, { id: 'p2', code: '02', name: 'Barut A', groupId: 'powder' }, { id: 'p3', code: '03', name: 'Eski Ürün' }, { id: 'p4', code: '04', name: 'Silinmiş Grup Ürünü', groupId: 'missing' }];

test('eski ürünler ve bulunamayan gruplar Gruplanmamış altında kaybolmadan kalır', () => {
  assert.deepEqual(pure.filterGkkProducts(products, groups, pure.UNGROUPED_GKK_PRODUCTS, '').map(p => p.id).sort(), ['p3', 'p4']);
  assert.equal(pure.filterGkkProducts(products, [], pure.ALL_GKK_PRODUCTS, '').length, 4);
});

test('grup filtresi ve tüm gruplarda Türkçe ad/kod araması', () => {
  assert.deepEqual(pure.filterGkkProducts(products, groups, 'case', '').map(p => p.id), ['p1']);
  assert.deepEqual(pure.filterGkkProducts(products, groups, 'powder', 'celik').map(p => p.id), ['p1']);
  assert.deepEqual(pure.filterGkkProducts(products, groups, 'case', '02').map(p => p.id), ['p2']);
  assert.equal(pure.filterGkkProducts(products, groups, pure.ALL_GKK_PRODUCTS, 'olmayan').length, 0);
});

test('grup adı değişince ürün kimliği, adı, kodu ve şablonu değişmez', () => {
  const before = structuredClone(products);
  const renamed = pure.changeGkkProductGroup(groups, 'case', 'Kovan ve Kase', false);
  assert.equal(renamed.find(g => g.id === 'case').name, 'Kovan ve Kase');
  assert.deepEqual(pure.filterGkkProducts(products, renamed, 'case', ''), [products[0]]);
  assert.deepEqual(products, before);
});

test('grup ekleme/düzenleme boş veya tekrar isimleri ve kayıp kimlikleri engeller', () => {
  const added = pure.changeGkkProductGroup(groups, 'pack', '  Ambalaj   Ürünleri ', true);
  assert.equal(added.find(g => g.id === 'pack').name, 'Ambalaj Ürünleri');
  assert.throws(() => pure.changeGkkProductGroup(groups, 'new', 'KOVAN', true), /zaten var/);
  assert.throws(() => pure.changeGkkProductGroup(groups, 'new', '', true));
  assert.throws(() => pure.changeGkkProductGroup(groups, 'new', 'a'.repeat(81), true));
  assert.throws(() => pure.changeGkkProductGroup(groups, 'missing', 'Ad', false), /bulunamadı/);
  assert.throws(() => pure.changeGkkProductGroup(groups, '__all', 'Ad', true));
  assert.equal(pure.readGkkProductGroups(undefined).length, 0);
});

function hookFixture(permission = true) {
  let current = { groups: structuredClone(groups), other: 'preserved' };
  const writes = [], subscriptions = [];
  const hook = load('hooks/use-gkk-product-groups.ts', {
    react: { useState: initial => [initial, () => {}], useEffect: callback => { subscriptions.push(callback()); } },
    '@/lib/store': { useStore: () => ({ hasPermission: key => permission && key === 'manage_gkk_definitions' }) },
    '@/lib/firebase/config': { db: {} },
    'firebase/firestore': {
      doc: (_, ...parts) => parts.join('/'),
      onSnapshot: reference => { assert.equal(reference, 'settings/gkkProductGroups'); return () => {}; },
      runTransaction: async (_, work) => work({
        get: async reference => { assert.equal(reference, 'settings/gkkProductGroups'); return { data: () => current }; },
        set: (reference, data, options) => { writes.push([reference, data, options]); current = { ...current, ...data }; },
      }),
    },
  });
  return { result: hook.useGkkProductGroups(), writes, current: () => current };
}

test('grup kaydı yalnız ayar belgesini birleştirir, ürün/geçmiş belgelerine dokunmaz', async () => {
  const fixture = hookFixture();
  await fixture.result.saveGroup('case', 'Kovan Grubu');
  assert.equal(fixture.writes.length, 1);
  assert.equal(fixture.writes[0][0], 'settings/gkkProductGroups');
  assert.deepEqual(fixture.writes[0][2], { merge: true });
  assert.equal(fixture.current().other, 'preserved');
  assert.equal(fixture.current().groups.length, 2);
  await fixture.result.saveGroup('powder', 'Barut Grubu');
  assert.equal(fixture.current().groups.find(g => g.id === 'case').name, 'Kovan Grubu');
});

test('tanımlama yetkisi olmadan grup kaydı yapılamaz', async () => {
  const fixture = hookFixture(false);
  await assert.rejects(fixture.result.saveGroup('case', 'Yeni'), /yetkiniz yok/);
  assert.equal(fixture.writes.length, 0);
});
