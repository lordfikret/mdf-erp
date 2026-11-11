const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '../src');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const m = new Module(path.join(root, file), module); m.filename = path.join(root, file); m.paths = module.paths;
  m.require = request => request.startsWith('@/') ? load(request.slice(2) + '.ts') : request.startsWith('./') ? load(path.join(path.dirname(file), request) + '.ts') : require(request);
  m._compile(ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, m.filename);
  cache.set(file, m.exports); return m.exports;
}
const { timedQCMeasurement: timed, formatQCMeasurementTime: format } = load('lib/quality-control-measurement-time.ts');
const qc = load('lib/quality-control.ts');
const { QCMeasurementTime } = load('components/qc-measurement-time.tsx');
const { undoQCAutofill: undo, expandQCChanges } = load('lib/quality-control-autosave.ts');
const { assertPermissionDelegation } = load('lib/role-hierarchy.ts');
const t1 = '2026-10-31T08:12:13.000Z', t2 = '2026-10-31T09:14:15.000Z';

test('Min/Maks gerçek giriş anını ayrı saklar; temizleme diğer alanın saatini değiştirmez', () => {
  const min = timed(undefined, 'min', '12.89', 'Ali', t1);
  const both = timed(min, 'max', '12.95', 'Ayşe', t2);
  assert.equal(both.minRecordedAt, t1); assert.equal(both.maxRecordedAt, t2);
  assert.equal(min.inspector, 'Ali'); assert.equal(both.inspector, 'Ayşe');
  const cleared = timed(both, 'min', '', 'Ayşe', t2);
  assert.equal(cleared.minRecordedAt, ''); assert.equal(cleared.maxRecordedAt, t2);
  assert.equal(format(t1), '10:12:13');
  assert.equal(format('2026-07-01T08:12:13.000Z'), '11:12:13');
  assert.equal(format('invalid'), ''); assert.equal(format(undefined), '');
});
test('saat bileşeni izin yokken veya tarih eksikken HTML üretmez', () => {
  assert.equal(renderToStaticMarkup(React.createElement(QCMeasurementTime, { recordedAt: t1 })), '');
  assert.equal(renderToStaticMarkup(React.createElement(QCMeasurementTime, { visible: true })), '');
  const html = renderToStaticMarkup(React.createElement(QCMeasurementTime, { recordedAt: t1, visible: true }));
  assert.match(html, /10:12:13/); assert.match(html, /datetime="2026-10-31T08:12:13.000Z"/i);
});
test('eski kayıt normalleştirmesi saat uydurmaz; gerçek saatler kalıcı yamalarda korunur', () => {
  const old = qc.normalizeQCRecord({ date: '2026-10-31', measurements: { '09:30': { p: { min: '12,89', max: '' } } } });
  assert.equal(old.measurements['09:30'].p.minRecordedAt, undefined);
  const patches = expandQCChanges({ 'measurements.09:30.p.min': '12.89', 'measurements.09:30.p.minRecordedAt': t1 });
  assert.equal(patches.measurements['09:30'].p.minRecordedAt, t1);
});
test('geri alma eski saati geri yükler, sonradan elle aynı sayı yazılmışsa yeni saati korur', () => {
  const previous = timed(undefined, 'min', '12.89', 'Ali', t1);
  const generated = timed(previous, 'min', '12.91', 'Ali', t2);
  const tracked = { p: { previous, generated } };
  const restored = undo({ '09:30': { p: generated } }, '09:30', tracked);
  assert.equal(restored.measurements['09:30'].p.minRecordedAt, t1);
  assert.equal(restored.changes['measurements.09:30.p.minRecordedAt'], t1);
  const edited = timed(generated, 'min', '12.91', 'Ayşe', '2026-10-31T10:00:00Z');
  const retained = undo({ '09:30': { p: edited } }, '09:30', tracked);
  assert.equal(retained.measurements['09:30'].p.minRecordedAt, '2026-10-31T10:00:00Z');
  assert.equal(retained.measurements['09:30'].p.inspector, 'Ayşe');
});
test('yetkiyi admin olmayanlar devredemez veya kaldıramaz; yönetim ekranlarında gizlenir', () => {
  assert.throws(() => assertPermissionDelegation({}, { view_qc_measurement_times: true }, () => true), /yalnızca Admin/);
  assert.throws(() => assertPermissionDelegation({ view_qc_measurement_times: true }, {}, () => true), /yalnızca Admin/);
  assert.doesNotThrow(() => assertPermissionDelegation({ view_qc_measurement_times: true }, { view_qc_measurement_times: true }, () => false));
  const source = read('app/(dashboard)/permissions/page.tsx');
  assert.equal((source.match(/filter\(permission => permission.id !== 'view_qc_measurement_times' \|\| isAdmin\)/g) || []).length, 2);
  assert.match(source, /permission !== 'view_qc_measurement_times'/);
});
test('adminin verdiği rol veya kişisel izin saat görünümünü açar; kişisel ret önceliklidir', () => {
  const source = read('lib/store.tsx'), ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let expression;
  const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'hasPermission') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); }; walk(ast);
  const code = ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const [role, assigned, personal, expected] of [['Admin', false, false, true], ['Kalite', true, undefined, true], ['Kalite', false, true, true], ['Kalite', true, false, false], ['Kalite', false, undefined, false]]) {
    const state = { currentUser: { role, customPermissions: personal === undefined ? {} : { view_qc_measurement_times: personal } }, roles: [{ id: role, permissions: { view_qc_measurement_times: assigned } }] };
    const check = Function('React', 'state', 'incomingQualityLegacy', 'taskPermissionDefaults', code)({ useCallback: fn => fn }, state, {}, {});
    assert.equal(check('view_qc_measurement_times'), expected);
  }
});
test('gerçek veri girişi olayları ölçüm değeriyle beraber saat alanlarını otomatik kayda yollar', () => {
  const source = read('app/(dashboard)/kalite-kontrol-formlari/giris/page.tsx'), ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); const expressions = {};
  const walk = node => { if (ts.isVariableDeclaration(node) && ['updateMeasurement', 'masterChange'].includes(node.name.getText(ast))) expressions[node.name.getText(ast)] = node.initializer.getText(ast); ts.forEachChild(node, walk); }; walk(ast);
  let measurements = { '09:30': { p: { min: '12.80', max: '12.95', maxRecordedAt: t1 } } }; let patches;
  const deps = { editable: true, normalizeMeasurementValue: qc.normalizeMeasurementValue, timedQCMeasurement: timed, userName: 'Ali', setMeasurements: fn => { measurements = fn(measurements); }, ensureInspector: () => {}, queue: value => { patches = value; } };
  const compile = name => Function(...Object.keys(deps), ts.transpileModule('return ' + expressions[name], { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(...Object.values(deps));
  compile('updateMeasurement')('09:30', 'p', 'min', '12,89');
  assert.equal(patches['measurements.09:30.p.min'], '12.89');
  assert.ok(Number.isFinite(Date.parse(patches['measurements.09:30.p.minRecordedAt'])));
  assert.equal(measurements['09:30'].p.maxRecordedAt, t1);
  compile('masterChange')('09:30', 'p', 'OK');
  assert.equal(patches['measurements.09:30.p.minRecordedAt'], patches['measurements.09:30.p.maxRecordedAt']);
  compile('masterChange')('09:30', 'p', '');
  assert.equal(patches['measurements.09:30.p.minRecordedAt'], '');
});
test('form çıktısında yalnız yetkili kullanıcı Min/Maks ve mastar saatlerini görür', () => {
  const file = 'app/(dashboard)/kalite-kontrol-formlari/kayitlar/page.tsx';
  const source = read(file), ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const functions = [];
  const walk = node => { if (ts.isFunctionDeclaration(node) && ['PrintableRecord', 'ResultCell'].includes(node.name?.text)) functions.push(node.getText(ast)); ts.forEachChild(node, walk); }; walk(ast);
  const code = ts.transpileModule(functions.join('\n') + '\nreturn PrintableRecord;', { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const template = { name: 'Test', parameters: [{ id: 'p', name: 'Ölçü', tolerance: '12 - 13', equipment: '', machineNo: 'M1' }, { id: 'm', name: 'Mastar', isMaster: true, tolerance: '', equipment: '', machineNo: 'M1' }] };
  const record = { date: '2026-10-31', shift: 'Vardiya 1', measurements: { '09:30': { p: { min: '12.89', max: '12.95', minRecordedAt: t1, maxRecordedAt: t2 }, m: { min: 'OK', max: 'OK', minRecordedAt: t1 } } } };
  for (const [allowed, preference] of [[false, undefined], [false, true], [true, undefined], [true, false], [true, true]]) {
    const expected = allowed && preference !== false;
    const deps = { require, exports: {}, React, ...qc, QCMeasurementTime, QCMeasurementInspector: () => null, QCPointInspectors: () => null, QCRecordPhotos: () => null, cn: (...values) => values.filter(Boolean).join(' '), useStore: () => ({ currentUser: { reportConfigs: { 'qc-records': { showMeasurementTimes: preference } } }, hasPermission: permission => allowed && permission === 'view_qc_measurement_times' }) };
    const View = Function(...Object.keys(deps), code)(...Object.values(deps));
    const html = renderToStaticMarkup(React.createElement(View, { record, template, hours: ['09:30'] }));
    assert.equal(html.includes('10:12:13'), expected); assert.equal(html.includes('11:14:15'), expected);
    assert.match(html, /12.89/); assert.match(html, /UYGUN/);
  }
});
test('göster/gizle yalnız kişisel görünüm tercihini kaydeder; yetkileri değiştirmez', async () => {
  const source = read('app/(dashboard)/kalite-kontrol-formlari/kayitlar/page.tsx'), ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let expression;
  const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'toggleMeasurementTimes') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); }; walk(ast);
  const code = ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const allowed of [false, true]) {
    const writes = [], messages = [], lock = { current: false };
    const currentUser = { id: 'u', role: 'Admin', customPermissions: { view_qc_measurement_times: true }, reportConfigs: { 'qc-records': { visibleColumns: ['kept'], showMeasurementTimes: true } } };
    const before = structuredClone(currentUser);
    const deps = { canViewMeasurementTimes: allowed, currentUser, showMeasurementTimes: true, timePreferenceLock: lock, setSavingTimePreference: () => {}, updateUserReportConfig: async changes => writes.push(changes), toast: value => messages.push(value), errorMessage: error => error.message };
    await Function(...Object.keys(deps), code)(...Object.values(deps))();
    assert.deepEqual(currentUser, before);
    assert.equal(lock.current, false);
    if (!allowed) assert.equal(writes.length, 0);
    else assert.deepEqual(writes, [{ 'qc-records': { visibleColumns: ['kept'], showMeasurementTimes: false } }]);
    assert.equal(messages.length, 0);
  }
  assert.match(source, /canViewMeasurementTimes && <Button/);
  assert.match(source, /Giriş saatlerini gizle/); assert.match(source, /Giriş saatlerini göster/);
});
test('kişisel görünüm tercihi kaydedilemezse açık hata verilir ve düğme kilidi çözülür', async () => {
  const source = read('app/(dashboard)/kalite-kontrol-formlari/kayitlar/page.tsx'), ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let expression;
  const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'toggleMeasurementTimes') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); }; walk(ast);
  const code = ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const lock = { current: false }, messages = [], saving = [];
  const deps = { canViewMeasurementTimes: true, currentUser: { id: 'u' }, showMeasurementTimes: false, timePreferenceLock: lock, setSavingTimePreference: value => saving.push(value), updateUserReportConfig: async () => { throw new Error('Denied'); }, toast: value => messages.push(value), errorMessage: error => error.message };
  await Function(...Object.keys(deps), code)(...Object.values(deps))();
  assert.equal(lock.current, false); assert.deepEqual(saving, [true, false]); assert.equal(messages[0].description, 'Denied');
});
