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
  compiled.require = id => id === '@/lib/shipment-planning' || id === './shipment-planning' ? helpers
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
test('a shared legacy lot stays on the plan without duplicating its total on pallets', () => {
  const p = { ...fixture.pallets[0], allocations: [allocation('a'), allocation('a')] };
  assert.equal(helpers.getPalletWitnessSampleCount(fixture, p), 0);
  assert.equal(helpers.getPalletWitnessSampleCount({ ...fixture, pallets: [p] }, p), 200);
  assert.equal(helpers.getShipmentWitnessLots(fixture, p).length, 1);
  assert.equal(helpers.getShipmentPlanningTotals(fixture).witnessSampleCount, 200);
});
test('legacy total is used only where no lot sample values exist', () => {
  const old = { ...pallet('old'), witnessSampleCount: 40 };
  assert.equal(helpers.getPalletWitnessSampleCount({ lots: [], pallets: [old] }, old), 40);
  assert.equal(helpers.getShipmentPlanningTotals({ lots: [], pallets: [old] }).witnessSampleCount, 40);
  assert.equal(helpers.getShipmentPlanningTotals({ lots: [{ ...fixture.lots[0], witnessSampleCount: 0 }], pallets: [old] }).witnessSampleCount, 0);
});
test('label reads unshared lot counts and escapes user text', () => {
  const html = renderToStaticMarkup(React.createElement(components.WitnessSampleLabel, { shipment: { ...fixture, pallets: fixture.pallets.slice(0, 1) }, pallet: fixture.pallets[0] }));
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
  assert.match(store, /palletLotIds.has\(lotId\)/);
  assert.match(page, /setSample\(row.lotId, '50'\)/);
  const boxesDialog = fs.readFileSync(path.resolve(__dirname, '../src/components/shipment-planning/pallet-boxes-dialog.tsx'), 'utf8');
  assert.match(boxesDialog, /onOpenAutoFocus=[\s\S]*lotNumberInput\.current\.focus\(\)/);
  assert.match(boxesDialog, /label="Lot Numarası \*"><Input ref=\{lotNumberInput\}/);
  assert.match(component, /WitnessSampleDialog/);
});
module.exports = { components, fixture };

test('same lot on multiple pallets has independent counts and the plan sums the saved values', () => {
  const one = pallet('1', { a: 50 });
  const two = pallet('2', { a: 25 });
  const shipment = { ...fixture, pallets: [one, two] };
  assert.equal(helpers.getPalletWitnessSampleCount(shipment, one), 50);
  assert.equal(helpers.getPalletWitnessSampleCount(shipment, two), 25);
  assert.equal(helpers.getShipmentPlanningTotals(shipment).witnessSampleCount, 75);
  assert.equal(components.buildWitnessSampleLabels(shipment, one, 500)[0].count, 50);
  assert.equal(components.buildWitnessSampleLabels(shipment, undefined, 500)[0].count, 75);
  assert.equal(fixture.lots[0].witnessSampleCount, 200);
  const zero = pallet('1', { a: 0 });
  assert.equal(helpers.getPalletWitnessSampleCount({ ...fixture, pallets: [zero] }, zero), 0);
});

test('numune alındı işareti sadece seçilen palette kaydedilir ve miktarları değiştirmez', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8');
  const ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const expressions = {};
  const walk = node => {
    if (ts.isVariableDeclaration(node) && ['updateShipmentPallet', 'resetShipmentPalletWorkflow'].includes(node.name.getText(ast))) {
      expressions[node.name.getText(ast)] = node.initializer.getText(ast);
    }
    ts.forEachChild(node, walk);
  };
  walk(ast);
  const run = ts.transpileModule(`const update = ${expressions.updateShipmentPallet}; const reset = ${expressions.resetShipmentPalletWorkflow}; return { update, reset };`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let record = { ...fixture, pallets: [pallet('1', { a: 50 }), pallet('2', { a: 25 })] };
  let allowed = true;
  let writes = 0;
  const transaction = { get: async () => ({ exists: () => true, data: () => record }), update: (_, fields) => { writes++; record = { ...record, ...fields }; } };
  const { update, reset } = new Function('React', 'state', 'hasShipmentPermission', 'runTransaction', 'db', 'doc', 'removeUndefinedFields', 'createShipmentEntityId', 'appendShipmentActivity', run)(
    { useCallback: cb => cb }, { currentUser: { name: 'Kalite' } }, () => allowed,
    (_, callback) => callback(transaction), {}, () => ({}), value => value, () => 'event', (history, item) => [...(history || []), item],
  );
  await update('s', '1', { witnessSamplesCollectedByLot: { a: true } });
  assert.deepEqual(record.pallets[0].witnessSamplesCollectedByLot, { a: true });
  assert.equal(record.pallets[1].witnessSamplesCollectedByLot, undefined);
  assert.equal(helpers.getShipmentPlanningTotals(record).witnessSampleCount, 75);
  assert.match(record.activityHistory.at(-1).detail, /numune alındı/);
  assert.deepEqual(reset({ ...record.pallets[0], allocations: [] }).witnessSamplesCollectedByLot, {});
  await update('s', '1', { witnessSamplesCollectedByLot: { a: true } });
  assert.equal(writes, 1);
  await assert.rejects(update('s', '1', { witnessSamplesCollectedByLot: { b: true } }), /lot artık/);
  await update('s', '1', { witnessSamplesCollectedByLot: { a: false } });
  assert.deepEqual(record.pallets[0].witnessSamplesCollectedByLot, {});
  allowed = false;
  await assert.rejects(update('s', '2', { witnessSamplesCollectedByLot: { a: true } }), /yetkiniz/);
  assert.equal(writes, 2);
});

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
  const shipment = { ...fixture, pallets: [pallet('1', { a: 1000 })], lots: [{ ...fixture.lots[0], witnessSampleCount: 1000 }, { ...fixture.lots[1], witnessSampleCount: 500 }] };
  assert.deepEqual(components.buildWitnessSampleLabels(shipment, shipment.pallets[0], 500).flatMap(label => label.rows.map(row => row.lotId)), ['a', 'a']);
  assert.equal(components.buildWitnessSampleLabels({ ...fixture, lots: [{ ...fixture.lots[0], witnessSampleCount: 0 }, fixture.lots[1]] }, undefined, 500).length, 0);
  assert.throws(() => components.buildWitnessSampleLabels(fixture, undefined, 100), /500/);
  assert.throws(() => components.buildWitnessSampleLabels({ ...fixture, lots: [{ ...fixture.lots[0], witnessSampleCount: 2000000 }] }, undefined, 500), /2.000/);
});
test('label previews keep both formats while print pages follow the selected paper', () => {
  assert.match(components.witnessSampleBatchPrintCss('70x100'), /@page\{size:auto;margin:0/);
  assert.match(components.witnessSampleBatchPrintCss('70x100'), /width:70mm;height:100mm/);
  assert.match(components.witnessSampleBatchPrintCss('100x70'), /width:100mm;height:70mm/);
  assert.match(components.witnessSampleBatchPrintCss('100x70'), /width:100vw;height:calc\(100vh - 1px\)/);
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
    return { clientWidth: pageWidth, clientHeight: pageHeight, label, querySelector: selector => selector === '.sample-label' ? label : null };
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
test('labels can enlarge to the selected paper but summary keeps its existing shrink-only behavior', () => {
  assert.equal(components.witnessSampleFitScale(800, 1100, 200, 300), 1);
  const scale = components.witnessSampleFitScale(800, 1100, 200, 300, true);
  assert.ok(scale > 3 && scale <= 1100 / 300);
  assert.ok(200 * scale <= 798 && 300 * scale <= 1098);
});
test('batch labels use an atomic aspect-ratio viewport independent of stale beforeprint paper dimensions', () => {
  const vm = require('node:vm');
  const attributes = {}, foreign = {};
  const svg = { setAttribute: (name, value) => { attributes[name] = value; }, querySelector: () => ({ setAttribute: (name, value) => { foreign[name] = value; } }) };
  const label = { style: {}, offsetHeight: 400, scrollHeight: 500 };
  const page = { dataset: { labelWidth: '249' }, querySelector: selector => selector === '.sample-label' ? label : selector === '.sample-print-svg' ? svg : null };
  let beforePrint;
  vm.runInNewContext(components.witnessSamplePrintScript, { document: { querySelectorAll: () => [page] }, window: { addEventListener: (_, callback) => { beforePrint = callback; } } });
  beforePrint();
  assert.equal(attributes.viewBox, '0 0 249 504');
  assert.deepEqual(foreign, { width: '249', height: '504' });
  label.scrollHeight = 900; beforePrint(); assert.equal(attributes.viewBox, '0 0 249 904');
  let html;
  const previous = global.window;
  try {
    global.window = { open: () => ({ document: { write: value => { html = value; }, close() {} } }) };
    components.WitnessSamplePrintButton({ shipment: fixture, batchSize: 500 }).props.onClick();
  } finally { if (previous === undefined) delete global.window; else global.window = previous; }
  assert.match(html, /preserveAspectRatio="xMidYMid meet"/);
  assert.match(html, /<foreignObject/);
  assert.match(html, /Toplam: 200 adet/);
});
test('landscape metadata uses two columns without losing long lot or quantity details', () => {
  const shipment = { ...fixture, lots: Array.from({ length: 20 }, (_, index) => ({ ...fixture.lots[0], id: String(index), lotNumber: `LONG-LOT-${index}`, witnessSampleCount: 25 })) };
  const label = components.buildWitnessSampleLabels(shipment, undefined, 500)[0];
  const html = renderToStaticMarkup(React.createElement(components.WitnessSampleBatchLabel, { shipment, label, size: '100x70' }));
  assert.match(html, /grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
  assert.match(html, /LONG-LOT-19/); assert.match(html, /Toplam: 500 adet/);
  assert.equal(label.rows.length, 20);
});

test('bilgileri yazdır A4 çıktı kullanır, etiket ölçüsü seçimini devralmaz', () => {
  const previous = global.window;
  let html;
  try {
    global.window = { open: () => ({ document: { write: value => { html = value; }, close() {} } }) };
    components.WitnessSamplePrintButton({ shipment: fixture, size: '100x70' }).props.onClick();
  } finally { if (previous === undefined) delete global.window; else global.window = previous; }
  assert.match(html, /@page\{size:A4 portrait;margin:8mm\}/);
  assert.match(html, /width:193mm;height:280mm/);
  assert.match(html, /top:0!important/);
  assert.match(html, /ŞAHİT NUMUNE BİLGİLERİ/);
  assert.match(html, /Toplam: 200 adet/);
  assert.doesNotMatch(html, /<foreignObject|<svg/);
});

test('uzun A4 bilgi çıktısı lot sırasını koruyarak ikiye ayrılır, ekran listesi değişmez', () => {
  const lots = Array.from({ length: 21 }, (_, i) => ({
    ...fixture.lots[0], id: String(i), lotNumber: `A4-LOT-${i + 1}`, witnessSampleCount: 50,
  }));
  const shipment = { ...fixture, lots };
  const render = (a4 = false) => renderToStaticMarkup(React.createElement(components.WitnessSampleLabel, { shipment, a4 }));
  const tables = [...render(true).matchAll(/<tbody>(.*?)<\/tbody>/g)].map(match => match[1].match(/A4-LOT-\d+/g));
  assert.deepEqual(tables, [lots.slice(0, 11).map(lot => lot.lotNumber), lots.slice(11).map(lot => lot.lotNumber)]);
  assert.equal((render(true).match(/Toplam: 1\.050 adet/g) || []).length, 1);
  assert.equal((render().match(/<tbody>/g) || []).length, 1);
});

test('şahit numune Excel’i plan ve palet kapsamını ayırır, lotu metin ve adedi sayı tutar', async () => {
  const ExcelJS = require('exceljs');
  const { buildWitnessSampleWorkbook } = load('lib/shipment-witness-excel.ts');
  const one = { ...pallet('1', { a: 50 }), allocations: [allocation('a')] };
  const two = { ...pallet('2', { a: 25, b: 40 }), allocations: [allocation('a'), allocation('b')] };
  const shipment = { ...fixture, lots: [{ ...fixture.lots[0], lotNumber: '00001234' }, fixture.lots[1]], pallets: [one, two] };
  const read = async (plan, selected) => {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await (await buildWitnessSampleWorkbook(plan, selected)).xlsx.writeBuffer());
    return book.getWorksheet(1);
  };
  const plan = await read(shipment);
  assert.equal(plan.getCell('A6').value, '00001234');
  assert.equal(plan.getCell('A6').numFmt, '@');
  assert.equal(plan.getCell('C6').value, 75);
  assert.equal(plan.getCell('C7').value, 40);
  assert.deepEqual(plan.getCell('C8').value, { formula: 'SUM(C6:C7)', result: 115 });
  const individual = await read(shipment, one);
  assert.match(individual.getCell('B5').value, /Palet 1/);
  assert.equal(individual.getCell('C7').value, 50);
  assert.deepEqual(individual.getCell('C8').value, { formula: 'SUM(C7:C7)', result: 50 });
  const legacy = { ...pallet('legacy'), witnessSampleCount: 20 };
  const old = await read({ ...fixture, lots: [], pallets: [legacy] }, legacy);
  assert.equal(old.getCell('C7').value, null);
  assert.equal(old.getCell('C8').value, 20);
  assert.match(old.getCell('A9').value, /yalnızca toplam/);
});

test('yalnız yoğun 1.000’lik etiket iki dengeli sütuna ayrılır, lot sırası korunur', () => {
  const lots = Array.from({ length: 22 }, (_, i) => ({
    ...fixture.lots[0], id: String(i), lotNumber: `ORNEK-LOT-${String(i + 1).padStart(2, '0')}`, witnessSampleCount: i === 20 ? 25 : 50,
  }));
  const shipment = { ...fixture, lots };
  const [first, last] = components.buildWitnessSampleLabels(shipment, undefined, 1000);
  for (const size of ['70x100', '100x70']) {
    const output = label => renderToStaticMarkup(React.createElement(components.WitnessSampleBatchLabel, { shipment, label, size, batchSize: 1000 }));
    const dense = output(first);
    const columns = [...dense.matchAll(/<tbody>(.*?)<\/tbody>/g)].map(match => match[1].match(/ORNEK-LOT-\d+/g));
    assert.deepEqual(columns, [lots.slice(0, 10).map(lot => lot.lotNumber), lots.slice(10, 20).map(lot => lot.lotNumber)]);
    assert.match(dense, /Toplam: 1\.000 adet/);
    assert.match(dense, /Etiket 1 \/ 2/);
    assert.equal((output(last).match(/<tbody>/g) || []).length, 1);
    assert.match(output(last), /Toplam: 75 adet/);
  }
  const halfBatch = components.buildWitnessSampleLabels(shipment, undefined, 500)[0];
  const html = renderToStaticMarkup(React.createElement(components.WitnessSampleBatchLabel, { shipment, label: halfBatch, batchSize: 500 }));
  assert.equal((html.match(/<tbody>/g) || []).length, 1);
});

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
test('Chrome yerleşimi uzun A4 listesini ve 20 lotlu etiketin toplamını kesmez', { skip: !fs.existsSync(chrome) }, () => {
  const { spawnSync } = require('node:child_process');
  const shipment = { ...fixture, lots: Array.from({ length: 48 }, (_, i) => ({
    ...fixture.lots[0], id: String(i), lotNumber: `ORNEK-LOT-${i + 1}`, witnessSampleCount: 50,
  })) };
  let report, batch;
  const previous = global.window;
  try {
    global.window = { open: () => ({ document: { write: value => { report = value; }, close() {} } }) };
    components.WitnessSamplePrintButton({ shipment }).props.onClick();
    global.window = { open: () => ({ document: { write: value => { batch = value; }, close() {} } }) };
    components.WitnessSamplePrintButton({ shipment, batchSize: 1000 }).props.onClick();
  } finally { if (previous === undefined) delete global.window; else global.window = previous; }
  for (const [source, isBatch] of [[report, false], [batch, true]]) {
    const html = source.replace('</body>', `<script>window.onload=()=>{fitLabel();const page=document.querySelector('.sample-print-page'),label=page.querySelector('.sample-label'),tail=label.lastElementChild,p=page.getBoundingClientRect(),t=tail.getBoundingClientRect();const verdict={rows:label.querySelectorAll('tbody tr').length,top:label.getBoundingClientRect().top-p.top,bottom:t.bottom-p.bottom,total:tail.textContent};document.body.innerHTML='<pre>'+JSON.stringify(verdict)+'</pre>'}</script></body>`);
    const result = spawnSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--dump-dom', 'data:text/html;charset=utf-8,' + encodeURIComponent(html)], { encoding: 'utf8', timeout: 20000, maxBuffer: 2e6 });
    assert.equal(result.status, 0, result.stderr);
    const verdict = JSON.parse(result.stdout.match(/<pre>([^<]+)<\/pre>/)[1]);
    assert.equal(verdict.rows, isBatch ? 20 : 48);
    assert.ok(verdict.top >= 0 && verdict.bottom <= 1);
    assert.match(verdict.total, isBatch ? /Toplam: 1\.000 adet/ : /Toplam: 2\.400 adet/);
  }
});
