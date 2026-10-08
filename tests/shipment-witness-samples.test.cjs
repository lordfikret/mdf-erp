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
const fixture = { id: 's', workOrderNumber: '2610176', sku: '919001', productName: '9 mm', lots: [{ id: 'a', lotNumber: '11160701', productName: '9 mm', quantity: 10000, witnessSampleCount: 200 }, { id: 'b', lotNumber: '11160702', productName: '9 mm', quantity: 10000 }], pallets: [pallet('1', { a: 80 }), pallet('2', { a: 120 })] };
test('known lot count is no longer lost when another legacy lot has no sample field', () => {
  assert.equal(helpers.getShipmentPlanningTotals(fixture).witnessSampleCount, 200);
});
test('physical pallet counts use explicit distribution, not the whole lot or shipment total', () => {
  assert.equal(helpers.getPalletWitnessSampleCount(fixture, fixture.pallets[0]), 80);
  assert.equal(helpers.getPalletWitnessSampleCount(fixture, fixture.pallets[1]), 120);
  assert.equal(helpers.getLotAllocatedWitnessSamples(fixture, 'a'), 200);
  assert.equal(helpers.getLotAllocatedWitnessSamples(fixture, 'a', '1'), 120);
  assert.equal(helpers.getShipmentWitnessLots(fixture, fixture.pallets[0])[0].count, 80);
});
test('legacy pallet totals are preserved but never assigned to a made-up lot', () => {
  const old = { ...pallet('old'), witnessSampleCount: 40 };
  assert.equal(helpers.getPalletWitnessSampleCount(fixture, old), 40);
  assert.equal(helpers.getShipmentWitnessLots(fixture, old)[0].count, null);
  assert.equal(helpers.getShipmentPlanningTotals({ lots: [], pallets: [old] }).witnessSampleCount, 40);
});
test('distribution enforces per-lot remaining allowance and rejects foreign lots or invalid counts', () => {
  const p = fixture.pallets[0];
  assert.deepEqual(helpers.validatePalletWitnessSamples(fixture, p, { a: 80 }), { a: 80 });
  assert.throws(() => helpers.validatePalletWitnessSamples(fixture, p, { a: 81 }), /en fazla 80/);
  assert.throws(() => helpers.validatePalletWitnessSamples(fixture, p, { b: 1 }), /palet içeriğinde/);
  for (const count of [-1, 1.5, NaN, Infinity]) assert.throws(() => helpers.validatePalletWitnessSamples(fixture, p, { a: count }), /tam sayı/);
  assert.deepEqual(helpers.validatePalletWitnessSamples(fixture, p, { a: 0 }), { a: 0 });
});
test('one-page pallet label contains only its lot/sample allocation and escapes user text', () => {
  const html = renderToStaticMarkup(React.createElement(components.WitnessSampleLabel, { shipment: fixture, pallet: fixture.pallets[0] }));
  assert.match(html, /ŞAHİT NUMUNE/); assert.match(html, /11160701/); assert.match(html, /Toplam: 80 adet/);
  assert.doesNotMatch(html, /11160702/); assert.doesNotMatch(html, /Toplam: 200 adet/);
  const escaped = renderToStaticMarkup(React.createElement(components.WitnessSampleLabel, { shipment: { ...fixture, productName: '<script>alert(1)</script>' } }));
  assert.match(escaped, /&lt;script&gt;/);
  assert.match(components.witnessSamplePrintCss, /height:280mm/);
  assert.match(components.witnessSamplePrintScript, /page.clientHeight-2\)\/label.getBoundingClientRect\(\).height/);
});
test('store validates distribution inside transaction and prevents dropping allocated sample totals', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
  assert.match(source, /validatePalletWitnessSamples\(shipment, pallet, updates.witnessSamplesByLot\)/);
  assert.match(source, /data.witnessSampleCount \|\| 0\) < getLotAllocatedWitnessSamples/);
  assert.match(source, /requestedCount === availableCount && \(pallet.witnessSamplesByLot/);
});
module.exports = { components, fixture };
