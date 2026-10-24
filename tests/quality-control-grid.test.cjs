const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const cache = new Map();
function loadSource(relative) {
  const base = path.resolve(__dirname, '../src', relative);
  const filename = ['.tsx', '.ts'].map(ext => base + ext).find(file => fs.existsSync(file));
  if (!filename) throw new Error(`Source not found: ${relative}`);
  if (cache.has(filename)) return cache.get(filename).exports;
  const compiled = new Module(filename, module);
  compiled.filename = filename;
  compiled.paths = module.paths;
  cache.set(filename, compiled);
  const originalRequire = compiled.require.bind(compiled);
  compiled.require = id => id.startsWith('@/') ? loadSource(id.slice(2)) : originalRequire(id);
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, filename);
  return compiled.exports;
}

const { QualityControlGrid } = loadSource('components/quality-control-grid');
const { QCTemplateTree } = loadSource('components/qc-template-tree');
const { fittedFontSize } = loadSource('components/fit-single-line-text');
const { QCMeasurementInspector, QCPointInspectors } = loadSource('components/qc-measurement-inspector');
const noop = () => {};
const base = {
  template: {
    id: 'test', name: 'Test form', process: 'Test', controlHours: ['09:30', '11:30'],
    parameters: [
      { id: 'a', name: 'Test measurement', tolerance: '10 ± 1', equipment: '', machineNo: 'A' },
      { id: 'b', name: 'Test gauge', tolerance: 'Mastar', equipment: '', machineNo: 'B' },
    ],
  },
  hours: ['09:30', '11:30'], measurements: {}, inspectors: {}, notes: {}, activeHour: '09:30', disabled: false, canEnter: true,
  canAutofill: false, autoFilledHours: [], currentUserName: 'Test Personeli', onInspectorChange: noop,
  onHourChange: noop, onMeasurementChange: noop, onMasterChange: noop, onConfirmInspection: noop, onNoteChange: noop,
};
const render = extra => renderToStaticMarkup(React.createElement(QualityControlGrid, { ...base, ...extra }));

test('record point names come from measured cells and do not infer names for empty or legacy cells', () => {
  const measurements = { '09:30': { a: { min: '10', max: '11', inspector: 'Ali' } }, '11:30': { a: { min: '10', max: '11', inspector: 'Ayşe' } }, '13:30': { a: { min: '', max: '', inspector: 'Boş' } } };
  const html = renderToStaticMarkup(React.createElement(QCPointInspectors, { measurements, hours: Object.keys(measurements), parameterId: 'a' }));
  assert.match(html, /Ali \/ Ayşe/);
  assert.doesNotMatch(html, /Boş/);
  assert.equal(renderToStaticMarkup(React.createElement(QCMeasurementInspector, { measurement: { min: '10', max: '11' } })), '');
  assert.equal(renderToStaticMarkup(React.createElement(QCMeasurementInspector, { measurement: { min: '', max: '', inspector: 'Ali' } })), '');
  assert.match(renderToStaticMarkup(React.createElement(QCMeasurementInspector, { measurement: { min: 'OK', max: 'OK', inspector: 'Ayşe' } })), /Ayşe/);
  const legacyName = renderToStaticMarkup(React.createElement(QCMeasurementInspector, { measurement: { min: '10', max: '' }, fallbackInspector: 'Ali' }));
  assert.match(legacyName, />Ali<\/div>/);
  assert.doesNotMatch(legacyName, /saat kaydı/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(QCMeasurementInspector, { measurement: { min: '10', max: '', inspector: 'Ayşe' }, fallbackInspector: 'Ali' })), /Ali|saat kaydı/);
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol-formlari/kayitlar/page.tsx'), 'utf8');
  assert.match(page, /QCPointInspectors measurements=\{record.measurements/);
  assert.match(page, /QCMeasurementInspector measurement=\{value\}/);
  assert.doesNotMatch(page, /<td colSpan=\{5\} className="border-r p-2">Kontrol Eden Personel/);
  assert.match(page, /inspector=\{value.inspector\}/);
});

test('vertical scrolling can continue to the page at grid boundaries while horizontal scrolling stays contained', () => {
  const html = render();
  const region = html.match(/<div[^>]*aria-label="Kalite ölçüm tablosu"[^>]*>/)?.[0];
  assert.ok(region);
  assert.match(region, /overflow-auto/);
  assert.match(region, /overscroll-y-auto/);
  assert.match(region, /overscroll-x-contain/);
  assert.doesNotMatch(region, /\boverscroll-contain\b|overscroll-y-contain|overscroll-y-none/);
});

test('all machines and hours render in a single compact table', () => {
  const html = render();
  assert.equal((html.match(/<table /g) || []).length, 1);
  assert.equal((html.match(/scope="row"/g) || []).length, 2);
  assert.equal((html.match(/<input /g) || []).length, 4);
  assert.match(html, /Makine A/);
  assert.match(html, /Makine B/);
  assert.match(html, /09:30/);
  assert.match(html, /11:30/);
  assert.doesNotMatch(html, /<select|<textarea/);
});

test('hour headings no longer show inspector inputs or assignment buttons', () => {
  const html = render();
  const actions = [...html.matchAll(/<button[^>]*aria-label="([^"]*hesabımı kontrole ekle[^"]*)"[^>]*>(.*?)<\/button>/g)];
  assert.equal(actions.length, 0);
  assert.doesNotMatch(html, /kontrol eden personel/);
});

test('each hour retains its own measurements and validation state', () => {
  const html = render({ measurements: { '09:30': { a: { min: '10', max: '10,5' } }, '11:30': { a: { min: '20', max: '21' } } } });
  assert.match(html, /aria-label="Test measurement · Makine A · 09:30 · Minimum"[^>]*value="10"/);
  assert.match(html, /aria-label="Test measurement · Makine A · 11:30 · Minimum"[^>]*aria-invalid="true"[^>]*value="20"/);
});

test('tolerance reference never becomes a fabricated measurement', () => {
  const html = render();
  assert.match(html, /10 ± 1/);
  assert.equal((html.match(/value=""/g) || []).length, 4);
});

test('read-only users cannot edit or confirm, but can view note icons', () => {
  const html = render({ disabled: true, canEnter: false, notes: { a: 'Existing note' } });
  assert.doesNotMatch(html, /Kontrol eden benim/);
  for (const input of html.match(/<input[^>]*>/g) || []) assert.match(input, /disabled=""/);
  assert.match(html, /title="Existing note"/);
});

test('autofill is hidden without permission and offers undo when generated values exist', () => {
  assert.doesNotMatch(render(), /Değerleri otomatik doldur/);
  const html = render({ canAutofill: true, autoFilledHours: ['09:30'] });
  assert.match(html, /09:30 · Otomatik değerleri geri al/);
  assert.match(html, /11:30 · Değerleri otomatik doldur/);
  assert.match(html, /seçili saate çift dokun/);
  assert.match(html, /touch-manipulation/);
  assert.doesNotMatch(html, /lucide-sparkles|lucide-minus/);
});

test('hour selection followed by two taps fills once; repeated double taps undo through the same callback', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/components/quality-control-grid.tsx'), 'utf8');
  const ast = ts.createSourceFile('grid.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'handleHourClick') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); };
  walk(ast);
  assert.ok(expression);
  const js = ts.transpileModule('const click = ' + expression + '; return click;', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const taps = { current: null }; const calls = []; const selections = [];
  const click = (activeHour, canAutofill = true, disabled = false) => Function('activeHour', 'canAutofill', 'disabled', 'lastHourTap', 'onHourChange', 'onAutofillMeasurements', js)(activeHour, canAutofill, disabled, taps, hour => selections.push(hour), hour => calls.push(hour));
  click('09:30')('11:30', { timeStamp: 0 });
  assert.equal(calls.length, 0);
  assert.equal(taps.current, null);
  const selected = click('11:30');
  selected('11:30', { timeStamp: 100 });
  assert.equal(calls.length, 0);
  selected('11:30', { timeStamp: 250 });
  assert.deepEqual(calls, ['11:30']);
  selected('11:30', { timeStamp: 400 }); selected('11:30', { timeStamp: 550 });
  assert.deepEqual(calls, ['11:30', '11:30']);
  selected('11:30', { timeStamp: 1000 }); selected('11:30', { timeStamp: 1500 });
  assert.equal(calls.length, 2, 'slow taps only select');
  for (const restricted of [click('11:30', false), click('11:30', true, true)]) {
    restricted('11:30', { timeStamp: 1600 }); restricted('11:30', { timeStamp: 1700 });
    assert.equal(calls.length, 2);
  }
  assert.equal(selections[0], '11:30');
});

test('form selector renders product branches with wrapped buttons, not horizontal tabs', () => {
  const html = renderToStaticMarkup(React.createElement(QCTemplateTree, { templates: [{ ...base.template, productGroup: '9 mm' }, { ...base.template, id: 'other', productGroup: '5.56 mm' }], onSelect: noop }));
  assert.equal((html.match(/<section /g) || []).length, 2);
  assert.equal((html.match(/<button /g) || []).length, 2);
  assert.match(html, /break-words/);
  assert.match(html, /grid-cols-2/);
  assert.doesNotMatch(html, /overflow-x|tablist|<details|<summary/);
});

test('inspector names appear on the specific measured point and stay absent on empty points', () => {
  const html = render({ measurements: { '09:30': { a: { min: '10', max: '10,5', inspector: 'Birinci Personel' } }, '11:30': { a: { min: '10', max: '11', inspector: 'İkinci Personel' }, b: { min: '', max: '', inspector: 'Boş Nokta' } } } });
  assert.match(html, /aria-label="Test measurement kontrol eden"[^>]*>Birinci Personel \/ İkinci Personel/);
  assert.doesNotMatch(html, /Boş Nokta/);
});

test('entry mode uses half-height grouped buttons with an explicit selected state', () => {
  const html = renderToStaticMarkup(React.createElement(QCTemplateTree, { templates: [base.template], selectedId: 'test', onSelect: noop, buttonMode: true }));
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /min-h-7/);
  assert.match(html, /text-sm/);
  assert.doesNotMatch(html, /min-h-14|sm:text-lg/);
  assert.match(html, /bg-primary text-primary-foreground/);
  assert.doesNotMatch(html, /lucide-file-text|<details/);
});

test('entry group headings are compact without changing template editor headings or entry buttons', () => {
  const props = { templates: [base.template], onSelect: noop };
  const entry = renderToStaticMarkup(React.createElement(QCTemplateTree, { ...props, buttonMode: true }));
  const editor = renderToStaticMarkup(React.createElement(QCTemplateTree, props));
  assert.match(entry, /<h2 class="[^"]*text-xs leading-4/);
  assert.match(entry, /bg-muted\/50 px-2 py-1/);
  assert.match(entry, /min-h-7/);
  assert.match(editor, /<h2 class="[^"]*text-base/);
  assert.match(editor, /bg-muted\/50 p-3/);
});

test('entry labels stay on one line and adapt font size instead of wrapping or ellipsis', () => {
  const template = { ...base.template, name: 'Çok Uzun Makine ve Kontrol Formu Adı', productGroup: 'Uzun Ürün Grubu Başlığı' };
  const html = renderToStaticMarkup(React.createElement(QCTemplateTree, { templates: [template], onSelect: noop, buttonMode: true }));
  assert.match(html, /whitespace-nowrap/);
  assert.doesNotMatch(html, /break-words|truncate|text-ellipsis/);
  assert.match(html, /Çok Uzun Makine ve Kontrol Formu Adı/);
  assert.equal(fittedFontSize(300, 100, 14), 14);
  assert.ok(fittedFontSize(100, 200, 14) < 7);
  assert.ok(fittedFontSize(200, 200, 14) > fittedFontSize(100, 200, 14));
  assert.equal(fittedFontSize(0, 200, 14), 14);
  assert.equal(fittedFontSize(100, 0, 14), 14);
});

test('equipment is visible inside each point, with a gauge fallback for master checks', () => {
  const html = render({ template: { ...base.template, parameters: [
    { ...base.template.parameters[0], equipment: 'Dijital Kumpas' },
    base.template.parameters[1],
  ] } });
  assert.match(html, /Cihaz: Dijital Kumpas<\/div>/);
  assert.match(html, /Cihaz: Mastar<\/div>/);
  const plain = render();
  assert.doesNotMatch(plain, /Cihaz: <\/div>/);
});

test('mobile columns are narrower while desktop widths and readable input text remain unchanged', () => {
  const html = render();
  assert.match(html, /w-\[124px\] sm:w-\[240px\]/);
  assert.match(html, /w-\[140px\] sm:w-\[170px\]/);
  for (const input of html.match(/<input[^>]*>/g) || []) {
    assert.match(input, /text-base/);
    assert.match(input, /inputMode="decimal"/);
  }
});
