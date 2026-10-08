const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
function load(relative) {
  const filename = path.resolve(__dirname, '../src', relative);
  const compiled = new Module(filename, module); compiled.paths = module.paths;
  const original = compiled.require.bind(compiled);
  compiled.require = id => id === '@/lib/shipment-planning' ? helpers
    : id === '@/lib/store' ? { useStore: () => ({}) }
    : id === '@/hooks/use-toast' ? { useToast: () => ({ toast: () => {} }) }
    : id === './count-input' ? { CountInput: () => null, parseCountInput: Number }
    : id.startsWith('@/components/ui/') ? new Proxy({}, { get: () => props => React.createElement('div', props) })
    : original(id);
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
  return compiled.exports;
}
const helpers = load('lib/shipment-planning.ts');
const components = load('components/shipment-planning/witness-samples.tsx');
const allocation = (lotId, count = 1) => ({ id: lotId, lotId, lotNumber: lotId, productName: '9 mm', boxCount: count, quantityPerBox: 1000, totalQuantity: count * 1000 });
const pallet = (id, samples) => ({ id, name: `Palet ${id}`, code: `PLT-${id}`, witnessSampleCount: 0, allocations: [allocation('a')], ...(samples ? { witnessSamplesByLot: samples } : {}) });
const fixture = { id: 's', workOrderNumber: '2610176', sku: '919001', productName: '9 mm', lots: [{ id: 'a', lotNumber: '11160701', productName: '9 mm', quantity: 10000, witnessSampleCount: 200 }, { id: 'b', lotNumber: '11160702', productName: '9 mm', quantity: 10000 }], pallets: [pallet('1'), pallet('2')] };
test('known lot samples remain visible when another old lot has no sample field', () => {
  assert.equal(helpers.getShipmentPlanningTotals(fixture).witnessSampleCount, 200);
});
test('pallet shows its related lot total once, not its empty old field', () => {
  const p = { ...fixture.pallets[0], allocations: [allocation('a'), allocation('a')] };
  assert.equal(helpers.getPalletWitnessSampleCount(fixture, p), 200);
  assert.equal(helpers.getShipmentWitnessLots(fixture, p).length, 1);
  assert.equal(helpers.getShipmentPlanningTotals(fixture).witnessSampleCount, 200);
});
test('legacy total is used only where no lot sample values exist', () => {
  const old = { ...pallet('old'), witnessSampleCount: 40 };
  assert.equal(helpers.getPalletWitnessSampleCount({ lots: [], pallets: [old] }, old), 40);
  assert.equal(helpers.getShipmentPlanningTotals({ lots: [], pallets: [old] }).witnessSampleCount, 40);
  assert.equal(helpers.getShipmentPlanningTotals({ lots: [{ ...fixture.lots[0], witnessSampleCount: 0 }], pallets: [old] }).witnessSampleCount, 0);
});
test('label reads lot-created counts, filters related pallet lots and escapes user text', () => {
  const html = renderToStaticMarkup(React.createElement(components.WitnessSampleLabel, { shipment: fixture, pallet: fixture.pallets[0] }));
  assert.match(html, /ŞAHİT NUMUNE/); assert.match(html, /11160701/); assert.match(html, /Toplam: 200 adet/);
  assert.doesNotMatch(html, /11160702/);
  const escaped = renderToStaticMarkup(React.createElement(components.WitnessSampleLabel, { shipment: { ...fixture, productName: '<script>alert(1)</script>' } }));
  assert.match(escaped, /&lt;script&gt;/);
  assert.match(components.witnessSamplePrintCss, /height:280mm/);
  assert.match(components.witnessSamplePrintScript, /beforeprint/);
  assert.match(components.witnessSamplePrintScript, /document.fonts.ready/);
});
test('sample details open from three-dot menus without extra data-entry buttons or visible tables', () => {
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/shipments/page.tsx'), 'utf8');
  const component = fs.readFileSync(path.resolve(__dirname, '../src/components/shipment-planning/witness-samples.tsx'), 'utf8');
  const store = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
  assert.equal((page.match(/Şahit Numune Bilgileri<\/DropdownMenuItem>/g) || []).length, 2);
  assert.doesNotMatch(page, /ShipmentWitnessSamples|PalletWitnessSampleEditor|Şahit Numune Gir/);
  assert.doesNotMatch(component, /useStore|CountInput|Şahit Numune Gir/);
  assert.doesNotMatch(store, /validatePalletWitnessSamples|witnessSamplesByLot/);
  assert.match(component, /WitnessSampleDialog/);
});
module.exports = { components, fixture };

test('any finite long or wide label is proportionally fitted within one page without enlarging it', () => {
  const scale = components.witnessSampleFitScale;
  for (const [width, height] of [[400, 300], [730, 6000], [1200, 1050], [3000, 25000]]) {
    const ratio = scale(733, 1058, width, height);
    assert.ok(ratio > 0 && ratio <= 1);
    assert.ok(width * ratio <= 731 + 0.000001);
    assert.ok(height * ratio <= 1056 + 0.000001);
  }
  assert.equal(scale(733, 1058, 400, 300), 1);
  assert.throws(() => scale(733, 1058, 0, 300));
});
