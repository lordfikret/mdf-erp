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

test('sample labels fill capacity across lots with exact remainders and no source changes', () => {
  const shipment = { ...fixture, lots: [{ ...fixture.lots[0], witnessSampleCount: 1200 }, { ...fixture.lots[1], witnessSampleCount: 1000 }] };
  const before = structuredClone(shipment);
  const labels = components.buildWitnessSampleLabels(shipment, undefined, 500);
  assert.deepEqual(labels.map(label => label.count), [500, 500, 500, 500, 200]);
  assert.deepEqual(labels.map(label => [label.part, label.parts]), [[1, 5], [2, 5], [3, 5], [4, 5], [5, 5]]);
  assert.deepEqual(labels[2].rows.map(row => [row.lotId, row.count]), [['a', 200], ['b', 300]]);
  assert.equal(labels.reduce((sum, label) => sum + label.count, 0), 2200);
  assert.deepEqual(components.buildWitnessSampleLabels(shipment, undefined, 1000).map(label => label.count), [1000, 1000, 200]);
  assert.deepEqual(shipment, before);
});
test('pallet label batches include only allocated lots and skip zero and unknown samples', () => {
  const shipment = { ...fixture, lots: [{ ...fixture.lots[0], witnessSampleCount: 1000 }, { ...fixture.lots[1], witnessSampleCount: 500 }] };
  assert.deepEqual(components.buildWitnessSampleLabels(shipment, fixture.pallets[0], 500).flatMap(label => label.rows.map(row => row.lotId)), ['a', 'a']);
  assert.equal(components.buildWitnessSampleLabels({ ...fixture, lots: [{ ...fixture.lots[0], witnessSampleCount: 0 }, fixture.lots[1]] }, undefined, 500).length, 0);
  assert.throws(() => components.buildWitnessSampleLabels(fixture, undefined, 100), /500/);
  assert.throws(() => components.buildWitnessSampleLabels({ ...fixture, lots: [{ ...fixture.lots[0], witnessSampleCount: 2000000 }] }, undefined, 500), /2.000/);
});
test('label formats are physical portrait and landscape pages with no trailing blank page', () => {
  assert.match(components.witnessSampleBatchPrintCss('70x100'), /size:70mm 100mm/);
  assert.match(components.witnessSampleBatchPrintCss('70x100'), /width:66mm;height:96mm/);
  assert.match(components.witnessSampleBatchPrintCss('100x70'), /size:100mm 70mm/);
  assert.match(components.witnessSampleBatchPrintCss('100x70'), /width:96mm;height:66mm/);
  assert.match(components.witnessSampleBatchPrintCss('70x100'), /last-child\{break-after:auto/);
  assert.match(components.witnessSamplePrintScript, /querySelectorAll/);
});
test('individual labels show only their lot and quantity, escape text and preserve summary total', () => {
  const shipment = { ...fixture, lots: [{ ...fixture.lots[0], witnessSampleCount: 1200 }] };
  const label = components.buildWitnessSampleLabels(shipment, undefined, 500)[2];
  const html = renderToStaticMarkup(React.createElement(components.WitnessSampleBatchLabel, { shipment, label: { ...label, rows: label.rows.map(row => ({ ...row, productName: '<img src=x onerror=alert(1)>' })) } }));
  assert.match(html, /200 adet/); assert.match(html, /Etiket 3 \/ 3/); assert.match(html, /11160701/); assert.match(html, /&lt;img/);
  assert.doesNotMatch(html, /1.200 adet/);
  assert.match(renderToStaticMarkup(React.createElement(components.WitnessSampleLabel, { shipment })), /Toplam: 1.200 adet/);
});
test('300 from first lot and 400 from next produce one full label and one remaining label', () => {
  const shipment = { ...fixture, lots: [{ ...fixture.lots[0], witnessSampleCount: 300 }, { ...fixture.lots[1], witnessSampleCount: 400 }] };
  const labels = components.buildWitnessSampleLabels(shipment, undefined, 500);
  assert.deepEqual(labels.map(label => label.count), [500, 200]);
  assert.deepEqual(labels[0].rows.map(row => [row.lotId, row.count]), [['a', 300], ['b', 200]]);
  assert.deepEqual(labels[1].rows.map(row => [row.lotId, row.count]), [['b', 200]]);
  for (const size of [500, 1000]) {
    const result = components.buildWitnessSampleLabels(shipment, undefined, size);
    for (const label of result) {
      assert.ok(label.count <= size);
      assert.equal(label.rows.reduce((total, row) => total + row.count, 0), label.count);
    }
    for (const lot of shipment.lots) assert.equal(result.flatMap(label => label.rows).filter(row => row.lotId === lot.id).reduce((sum, row) => sum + row.count, 0), lot.witnessSampleCount);
  }
  const html = renderToStaticMarkup(React.createElement(components.WitnessSampleBatchLabel, { shipment, label: labels[0] }));
  assert.match(html, /11160701/); assert.match(html, /11160702/); assert.match(html, /Toplam: 500 adet/);
});

test('each print page uses layout-aware zoom, fits its footer and resets before every measurement', () => {
  const vm = require('node:vm');
  const pages = [[249, 363, 249, 1200], [363, 249, 363, 180], [249, 363, 800, 9000]].map(([pageWidth, pageHeight, width, height]) => {
    const label = { style: { transform: 'old' }, scrollWidth: width, scrollHeight: height, getBoundingClientRect: () => { assert.equal(label.style.transform, 'none'); const scale = Number(label.style.zoom); return { width: width * scale, height: height * scale + (scale < 1 ? 12 : 0) }; } };
    return { clientWidth: pageWidth, clientHeight: pageHeight, label, querySelector: () => label };
  });
  let beforePrint;
  vm.runInNewContext(components.witnessSamplePrintScript, { document: { querySelectorAll: () => pages }, window: { addEventListener: (name, callback) => { if (name === 'beforeprint') beforePrint = callback; } } });
  beforePrint();
  const placements = pages.map(page => ({ ...page.label.style }));
  pages.forEach(page => {
    const scale = Number(page.label.style.zoom);
    const left = parseFloat(page.label.style.left) * scale, top = parseFloat(page.label.style.top) * scale;
    assert.ok(left >= 0 && top >= 0 && scale > 0 && scale <= 1);
    assert.ok(left + page.label.scrollWidth * scale <= page.clientWidth);
    assert.ok(top + page.label.scrollHeight * scale <= page.clientHeight);
    assert.ok(top + page.label.getBoundingClientRect().height <= page.clientHeight);
  });
  beforePrint(); assert.deepEqual(pages.map(page => ({ ...page.label.style })), placements);
  assert.match(components.witnessSampleBatchPrintCss('100x70'), /position:absolute/);
});
test('landscape metadata uses two columns without losing long lot or quantity details', () => {
  const shipment = { ...fixture, lots: Array.from({ length: 20 }, (_, index) => ({ ...fixture.lots[0], id: String(index), lotNumber: `LONG-LOT-${index}`, witnessSampleCount: 25 })) };
  const label = components.buildWitnessSampleLabels(shipment, undefined, 500)[0];
  const html = renderToStaticMarkup(React.createElement(components.WitnessSampleBatchLabel, { shipment, label, size: '100x70' }));
  assert.match(html, /grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
  assert.match(html, /LONG-LOT-19/); assert.match(html, /Toplam: 500 adet/);
  assert.equal(label.rows.length, 20);
});
