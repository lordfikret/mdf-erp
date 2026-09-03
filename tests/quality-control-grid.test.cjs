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
  onHourChange: noop, onMeasurementChange: noop, onMasterChange: noop, onConfirmInspection: noop, onNoteChange: noop,
};
const render = extra => renderToStaticMarkup(React.createElement(QualityControlGrid, { ...base, ...extra }));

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

test('inspector actions are compact icon buttons scoped to each hour', () => {
  const html = render();
  const actions = [...html.matchAll(/<button[^>]*aria-label="([^"]*Kontrol eden benim[^"]*)"[^>]*>(.*?)<\/button>/g)];
  assert.equal(actions.length, 2);
  assert.match(actions[0][1], /09:30/);
  assert.match(actions[1][1], /11:30/);
  for (const action of actions) {
    assert.match(action[2], /<svg/);
    assert.doesNotMatch(action[2], /Kontrol eden benim/);
  }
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
