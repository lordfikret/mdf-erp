const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const read = file => fs.readFileSync(path.resolve(__dirname, '../src', file), 'utf8');
function load(file) {
  const filename = path.resolve(__dirname, '../src/lib', file + '.ts');
  const helper = new Module(filename, module);
  helper._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename);
  return helper.exports;
}
const { incomingQualityLegacy, normalizeIncomingQualityPermissions: normalize, incomingQualityRoutes } = load('incoming-quality-permissions');

test('eski görüntüleme, GKK ve şahit numune izinleri korunur; dinamik kalite formları değişmez', () => {
  const old = { view_quality_control: true, manage_gkk_definitions: true, manage_shipments: true, add_qc_record: false };
  const result = normalize(old);
  Object.keys(incomingQualityLegacy).forEach(permission => assert.equal(result[permission], true, permission));
  assert.equal(result.add_qc_record, false);
  assert.equal(old.create_gkk_item, undefined);
  assert.deepEqual(normalize(result), result);
  Object.keys(incomingQualityLegacy).forEach(permission => assert.equal(normalize({})[permission], false, permission));
});

test('açık ret eski genel izinden önce gelir, yeni izinler birbirinden bağımsızdır', () => {
  const result = normalize({ manage_gkk_definitions: true, manage_shipments: true, create_gkk_item: false, edit_gkk_item: false, delete_reference_sample: false });
  assert.equal(result.create_gkk_item, false);
  assert.equal(result.edit_gkk_item, false);
  assert.equal(result.delete_gkk_item, true);
  assert.equal(result.delete_reference_sample, false);
  assert.equal(normalize({ manage_gkk_report_templates: true }).manage_gkk_definitions, undefined);
  assert.equal(normalize({ create_reference_sample: true }).edit_reference_sample, false);
});

test('menü ve doğrudan URL erişimi aynı sayfa yetkilerini kullanır', () => {
  const nav = read('components/main-nav.tsx');
  for (const [route, permission] of Object.entries(incomingQualityRoutes)) {
    const line = nav.split('\n').find(line => line.includes('href: "' + route + '"') && line.includes('{ name:'));
    assert.ok(line && line.includes("permission: '" + permission + "'"), route);
  }
  const layout = read('app/(dashboard)/kalite-kontrol/layout.tsx');
  assert.match(layout, /incomingQualityRoutes\[pathname\]/);
  assert.match(layout, /!hasPermission\(permission\)/);
});

test('her yeni izin ayrı Kalite Kontrol grubunda bir kez yer alır ve matris eski rolleri normalleştirir', () => {
  const { permissionGroups } = load('permissions');
  const entries = Object.values(permissionGroups).flatMap(group => group.permissions);
  for (const permission of [...Object.keys(incomingQualityLegacy), 'manage_gkk_definitions']) {
    assert.equal(entries.filter(entry => entry.id === permission).length, 1, permission);
    assert.ok(permissionGroups.incomingQuality.permissions.some(entry => entry.id === permission));
  }
  assert.match(read('app/(dashboard)/permissions/page.tsx'), /normalizeIncomingQualityPermissions\(normalizeShipmentPermissions/);
});

test('kayıt işlemleri ayrı izinlerle engellenir; şablon yetkisi ürün adı koduna erişim vermez', () => {
  const store = read('lib/store.tsx');
  const operations = { addGkkItem: 'create_gkk_item', updateGkkItem: 'edit_gkk_item', deleteGkkItem: 'delete_gkk_item',
    addReferenceSample: 'create_reference_sample', updateReferenceSample: 'edit_reference_sample', deleteReferenceSample: 'delete_reference_sample' };
  for (const [name, permission] of Object.entries(operations)) {
    const start = store.indexOf('const ' + name + ' =');
    const block = store.slice(start, store.indexOf('\n  },', start));
    assert.ok(block.includes("hasPermission('" + permission + "')"), name);
    assert.match(block, /throw new Error/);
  }
  assert.match(store, /'template' in data && !hasPermission\('manage_gkk_report_templates'\)/);
  assert.match(store, /Object.keys\(data\).some\(key => key !== 'template'\) && !hasPermission\('manage_gkk_definitions'\)/);
  assert.match(store, /'report' in data && !hasPermission\('edit_gkk_reports'\)/);
});
