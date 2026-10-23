const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const cache = new Map();
function load(relative) {
  const base = path.resolve(__dirname, '../src', relative);
  const filename = ['.tsx', '.ts'].map(ext => base + ext).find(fs.existsSync);
  if (cache.has(filename)) return cache.get(filename).exports;
  const compiled = new Module(filename, module);
  compiled.filename = filename;
  compiled.paths = module.paths;
  cache.set(filename, compiled);
  const originalRequire = compiled.require.bind(compiled);
  compiled.require = id => id.startsWith('@/') ? load(id.slice(2)) : originalRequire(id);
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, filename);
  return compiled.exports;
}
const { GkkMobileRecord } = load('components/gkk-mobile-record');
const item = { id: 'test', product: 'Kovan', productType: '9mm', supplier: 'Tedarikçi', rawMaterialLot: '260010138', acceptanceDate: '2026-10-23T12:00:00Z', quantityKg: 12.5, quantityUnits: 1000, invoiceNumber: 'F-123', createdBy: 'Ayşe', description: 'Kontrol açıklaması', status: 'Şartlı Kabul' };
const render = overrides => renderToStaticMarkup(React.createElement(GkkMobileRecord, { item: { ...item, ...overrides }, actions: React.createElement('button', null, 'İşlemler') }));

test('mobil kart tüm temel kayıt bilgilerini ve işlem alanını gösterir', () => {
  const html = render();
  for (const value of ['Kovan', '9mm', 'Tedarikçi', '260010138', '23.10.2026', '12.5 kg / 1.000 adet', 'F-123', 'Ayşe', 'Şartlı Kabul', 'İşlemler']) assert.ok(html.includes(value), value);
  assert.match(html, /<details[^>]*><summary/);
  assert.doesNotMatch(html, /<details[^>]* open/);
  assert.match(html, /break-all/);
});

test('mobil kart eksik miktarı ve açıklamayı doğru işler', () => {
  const empty = render({ quantityKg: null, quantityUnits: null, description: '' });
  assert.doesNotMatch(empty, /<details|undefined|null|0 kg/);
  assert.match(render({ quantityKg: 0, quantityUnits: 0 }), /0 kg \/ 0 adet/);
});

test('mobil ve masaüstü aynı filtreli kayıtları ve yetkili işlemleri kullanır', () => {
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol/gkk-takip/page.tsx'), 'utf8');
  assert.match(page, /space-y-3 md:hidden/);
  assert.match(page, /hidden md:block/);
  assert.match(page, /filteredGkkItems.map\(item => <GkkMobileRecord/);
  assert.match(page, /actions=\{renderItemActions\(item\)\}/);
  assert.match(page, /disabled=\{!canEdit\}/);
  assert.match(page, /disabled=\{!canReport\}/);
  assert.match(page, /disabled=\{!canDelete\}/);
  assert.match(page, /numberOfMonths=\{isMobile \? 1 : 2\}/);
});
