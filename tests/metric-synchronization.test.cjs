const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const test = require('node:test');
const cache = new Map();
function load(name) {
  if (cache.has(name)) return cache.get(name);
  const file = path.resolve(__dirname, '../src/lib', name + '.ts'); const m = new Module(file, module); m.paths = module.paths;
  m.require = name => name.startsWith('./') ? load(name.slice(2)) : require(name);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file); cache.set(name, m.exports); return m.exports;
}
const sync = load('metric-synchronization');
const { withMetricIds, bindMetricFields, synchronizeMetricFields: synchronize, fieldsForMachine } = sync;
const { buildFillingProductionMetrics: metrics } = load('filling-line-production');
const { packagingReportSummary } = load('filling-line');
const { calculateProductionEntryTotals } = load('production-calculations');
const { preparePackagingReport } = load('packaging-report-sources');
const { buildQualityWeeklyReport } = load('quality-weekly-report');
test('mevcut metrikte makine adı türü ve rolü tablo ayarının önündedir', () => {
  const m = machine();
  const input = bindMetricFields(fields, [m]).map(field => field.key === 'crack' ? { ...field, label: 'Farklı Sütun Adı', type: 'text', group: 'secondQuality' } : field);
  const aligned = sync.alignFieldsToMachines(input, [m]);
  const crack = aligned.find(field => field.key === 'crack');
  assert.equal(crack.label, 'Çatlak'); assert.equal(crack.type, 'number'); assert.equal(crack.group, 'scrap');
  assert.equal(metrics(m, aligned, { quantity: '1000', crack: '5' }, 'X').Çatlak, 5);
});
test('dolumdan yeni metin ve toplamsız sayı metriği makineye eklenir; tek şema kullanılır', () => {
  const extra = [{ key: 'custom_note', label: 'Malzeme Açıklaması', type: 'text' }, { key: 'custom_count', label: 'Kontrol Adedi', type: 'number' }];
  const m = withMetricIds(load('filling-line-metric-binding').completeFillingMachineMetrics(machine(), [...fields, ...extra]));
  const aligned = sync.alignFieldsToMachines([...fields, ...extra], [m]);
  assert.equal(m.metricDefinitions.find(metric => metric.name === 'Malzeme Açıklaması').role, 'info');
  assert.equal(m.metricDefinitions.find(metric => metric.name === 'Kontrol Adedi').role, 'info');
  const values = metrics(m, aligned, { quantity: '1000', custom_note: 'Kontrol edildi', custom_count: '50' }, 'X');
  assert.equal(values['Malzeme Açıklaması'], 'Kontrol edildi'); assert.equal(values['Kontrol Adedi'], 50);
  assert.equal(calculateProductionEntryTotals(m, { metrics: values }).production, 1000);
});
test('makineye eklenen bilgi metrikleri de dolum tablosuna yansır', () => {
  const m = withMetricIds({ ...machine(), metricDefinitions: [...machine().metricDefinitions, { name: 'Yeni Bilgi', type: 'text', role: 'info' }] });
  const aligned = sync.alignFieldsToMachines(fields, [m]);
  assert.ok(aligned.find(field => field.label === 'Yeni Bilgi').metricIds.m);
  assert.equal(sync.alignFieldsToMachines(aligned, [m]).length, aligned.length);
});
test('yeni özel üretim metriği mevcut üretimin adına sessizce eşlenmez', () => {
  const m = load('filling-line-metric-binding').completeFillingMachineMetrics(machine(), [{ key: 'custom_output', label: 'Ek Üretim', type: 'number', group: 'production' }]);
  assert.ok(m.metricDefinitions.some(metric => metric.name === 'Ek Üretim'));
});
test('makine bazlı tek şema aynı metriğe çift sütunu kabul etmez', () => {
  assert.throws(() => sync.alignFieldsToMachines([...fields, { ...fields[1], key: 'duplicate' }], [machine()]), /birden fazla sütun/);
});
test('dolum yapılandırması yeni metriği makineye ve diğer tabloya atomik yazar; yetkisiz kayıtta hiçbiri değişmez', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/dolum-hatti-verileri/page.tsx'), 'utf8');
  const ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let expression;
  const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'save' && node.initializer?.getText(ast).includes('completeFillingMachineMetrics')) expression = node.initializer.getText(ast); ts.forEachChild(node, walk); }; walk(ast);
  const code = ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const permitted of [false, true]) {
    const m = machine(), config = { processType: 'packaging', line: '9mm', processName: 'Paketleme', departmentName: m.department, fields, updatedAt: 'initial' };
    const other = { ...config, processType: 'other' };
    const database = new Map([['machines/m', m], ['fillingLineConfigurations/packaging', config], ['fillingLineConfigurations/other', other]]);
    const before = structuredClone([...database]); const messages = []; let saved;
    const deps = { ...sync, ...load('filling-line-metric-binding'), ...load('machine-metric-contract'), fields: [...fields, { key: 'custom_note', label: 'Yeni Bilgi', type: 'text' }], lineName: '9mm', processName: 'Paketleme', description: '', departmentName: m.department, linkedMachines: [m], configuration: config, configurations: [config, other], isNew: false, editingProcessId: 'packaging', currentUserEmail: 'test@example.invalid', metricOptions: m.metricDefinitions, hasPermission: () => permitted, db: {}, doc: (_, col, id) => `${col}/${id}`, setSaving: () => {}, onSaved: value => { saved = value; }, onOpenChange: () => {}, toast: value => messages.push(value), errorMessage: error => error.message, removeUndefinedFields: value => JSON.parse(JSON.stringify(value)), runTransaction: async (_, fn) => {
      const writes = [];
      await fn({ get: async key => { assert.equal(writes.length, 0); const value = structuredClone(database.get(key)); return { exists: () => !!value, data: () => value }; }, set: (key, data) => writes.push([key, data]), update: (key, data) => writes.push([key, data]) });
      writes.forEach(([key, data]) => database.set(key, { ...database.get(key), ...data }));
    } };
    await Function(...Object.keys(deps), code)(...Object.values(deps))();
    if (!permitted) { assert.deepEqual([...database], before); assert.equal(saved, undefined); assert.match(messages.at(-1).description, /yetkisi/); continue; }
    assert.ok(saved);
    const metric = database.get('machines/m').metricDefinitions.find(metric => metric.name === 'Yeni Bilgi');
    assert.equal(metric.role, 'info'); assert.ok(metric.id);
    for (const id of ['packaging', 'other']) {
      const updated = database.get(`fillingLineConfigurations/${id}`);
      assert.equal(updated.fields.find(field => field.label === 'Yeni Bilgi').metricIds.m, metric.id);
      assert.deepEqual(updated.legacyFields, fields);
    }
    assert.equal(database.get('machines/m').metricSchemaRevision, 4);
  }
});
const machine = () => withMetricIds({ id: 'm', name: 'Paketleme', department: 'Paketleme 9mm', metricSchemaRevision: 3, metricDefinitions: [{ name: 'Üretim', type: 'number', role: 'primary', unitMultiplier: 1000 }, { name: 'Çatlak', type: 'number', role: 'scrap' }, { name: 'B Kalite', type: 'number', role: 'secondary' }] });
const fields = [{ key: 'quantity', label: 'Üretim', type: 'number', group: 'production' }, { key: 'crack', label: 'Çatlak', type: 'number', group: 'scrap' }, { key: 'secondQualityTotal', label: 'B Kalite Toplam', type: 'number', computed: true }];
test('metrik adı değişince sabit alan anahtarı ve bağlantı korunur', () => {
  const before = machine(); const after = { ...before, metricDefinitions: before.metricDefinitions.map(metric => metric.name === 'Çatlak' ? { ...metric, name: 'Yeni Çatlak İsmi' } : metric) };
  const synced = synchronize(fields, before, after, []);
  const field = synced.find(field => field.key === 'crack');
  assert.equal(field.label, 'Yeni Çatlak İsmi');
  assert.equal(metrics(after, synced, { quantity: '1000', crack: '5' }, 'X')['Yeni Çatlak İsmi'], 5);
  assert.equal(metrics(after, synced, { quantity: '1000', crack: '5' }, 'X').Üretim, 1000);
  assert.deepEqual(fields[1], { key: 'crack', label: 'Çatlak', type: 'number', group: 'scrap' });
});
test('rol değişikliği yeni girdiye yansır, eski satırın miktar sınıfını değiştirmez', () => {
  const before = machine(); const after = { ...before, metricDefinitions: before.metricDefinitions.map(metric => metric.name === 'Çatlak' ? { ...metric, role: 'secondary' } : metric) };
  const synced = synchronize(fields, before, after, []);
  const raw = [{ id: 'old', values: { quantity: '1000', crack: '5' }, fieldsSnapshot: fields }, { id: 'new', values: { quantity: '2000', crack: '7' }, fieldsSnapshot: synced }];
  const totals = packagingReportSummary(synced, raw);
  assert.equal(totals.scrap, 5); assert.equal(totals.secondQuality, 7); assert.equal(totals.aQuality, 3000);
  assert.equal(metrics(after, synced, raw[1].values, 'X')['B Kalite'], 7);
  const historical = calculateProductionEntryTotals(after, { metrics: { Üretim: 1000, Çatlak: 5 }, metricDefinitionsSnapshot: before.metricDefinitions });
  assert.equal(historical.scrap, 5); assert.equal(historical.production, 1000);
});
test('silinen alan yeni tablodan çıkar, geçmiş snapshot içinde kalır', () => {
  const before = machine(), after = { ...before, metricDefinitions: before.metricDefinitions.filter(metric => metric.name !== 'Çatlak') };
  const synced = synchronize(fields, before, after, []);
  assert.equal(synced.some(field => field.key === 'crack'), false);
  assert.equal(packagingReportSummary(synced, [{ values: { quantity: '1000', crack: '5' }, fieldsSnapshot: fields }]).scrap, 5);
});
test('bağlı B Kalite toplamı silinerek ayrıntı bağlantısı kaybedilemez', () => {
  const before = machine();
  const after = { ...before, metricDefinitions: before.metricDefinitions.filter(metric => metric.name !== 'B Kalite') };
  assert.throws(() => synchronize(fields, before, after, []), /B Kalite toplam metriği silinemez/);
});
test('geçmiş kayıt düzenleme ekranları kayıt anındaki metrikleri kullanır', () => {
  for (const page of ['uretim-girisi', 'detailed-reports']) {
    const code = fs.readFileSync(path.resolve(__dirname, `../src/app/(dashboard)/${page}/page.tsx`), 'utf8');
    assert.match(code, /for \(const def of selectedEntry.metricDefinitionsSnapshot \|\| machine\?\.metricDefinitions/);
    assert.match(code, /const metrics: Record<string, string \| number> = \{ \.\.\.selectedEntry.metrics \}/);
  }
});
test('yeni metrik sadece ilgili makine için sütun olur', () => {
  const before = machine(); const after = withMetricIds({ ...before, metricDefinitions: [...before.metricDefinitions, { id: 'new-def', name: 'Yeni Hurda', type: 'number', role: 'scrap' }] });
  const peer = { ...before, id: 'peer' }; const synced = synchronize(fields, before, after, [peer]);
  const added = synced.find(field => field.label === 'Yeni Hurda');
  assert.ok(fieldsForMachine(synced, after).includes(added)); assert.equal(fieldsForMachine(synced, peer).includes(added), false);
});
test('aynı tabloyu kullanan makinelerde çelişkili rol değişikliği reddedilir', () => {
  const before = machine(), after = { ...before, metricDefinitions: before.metricDefinitions.map(metric => metric.name === 'Çatlak' ? { ...metric, role: 'secondary' } : metric) };
  assert.throws(() => synchronize(fields, before, after, [{ ...before, id: 'peer' }]), /rolleri farklı/);
});
test('haftalık rapor, şema değişiminden önceki eski satır için dondurulmuş alanları kullanır', () => {
  const before = machine(), after = { ...before, metricDefinitions: before.metricDefinitions.map(metric => metric.name === 'Çatlak' ? { ...metric, role: 'secondary' } : metric) };
  const synced = synchronize(fields, before, after, []);
  const config = { processType: 'packaging', line: '9mm', processName: 'Paketleme', fields: synced, legacyFields: fields };
  const source = { id: 'packaging', processTypes: ['packaging'], configurations: [config], departmentNames: ['Paketleme 9mm'], machineNames: ['Paketleme'] };
  const row = { id: 'r', processType: 'packaging', date: '2026-10-29', values: { quantity: '1000', crack: '5' }, productionEntryId: 'p' };
  const entry = { id: 'p', machine: 'Paketleme', department: 'Paketleme 9mm', metrics: { Üretim: 1000, Çatlak: 5 }, metricDefinitionsSnapshot: before.metricDefinitions };
  const prepared = preparePackagingReport(source, [row], [entry], [after]);
  assert.equal(prepared.quantityMismatches.length, 0);
  const report = buildQualityWeeklyReport(prepared.rows, prepared.fields, '2026-10-29', '2026-10-29', { processType: 'packaging', useDefaultFields: false });
  assert.equal(report.summary.scrap, 5); assert.equal(report.summary.secondQuality, 0);
});
test('metrik kaydetme makine ve tabloyu aynı transaction içinde günceller; eski revizyon reddedilir', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/store.tsx'), 'utf8'); const ast = ts.createSourceFile('store.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let expression;
  const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'updateMachine') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); }; walk(ast);
  const before = machine(); const config = { processType: 'packaging', departmentName: before.department, fields };
  const database = new Map([['machines/m', before], ['fillingLineConfigurations/config', config]]);
  const snap = key => { const value = structuredClone(database.get(key)); return { id: key.split('/').at(-1), ref: key, exists: () => !!value, data: () => value }; };
  const deps = { ...sync, ...load('filling-line'), ...load('machine-metric-contract'), React: { useCallback: fn => fn }, state: { machines: [before] }, hasPermission: () => true, db: {}, doc: (_, col, id) => `${col}/${id}`, collection: (_, col) => col, getDocs: async () => ({ docs: [snap('fillingLineConfigurations/config')] }), removeUndefinedFields: value => JSON.parse(JSON.stringify(value)), updateItem: async () => {}, runTransaction: async (_, fn) => { const writes = []; await fn({ get: async key => snap(key), update: (key, changes) => writes.push([key, changes]), set: (key, changes) => writes.push([key, changes]) }); writes.forEach(([key, changes]) => database.set(key, { ...database.get(key), ...changes })); } };
  const code = ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  deps.fillingLineProcessConfigs = { auto: {} };
  deps.defaultFillingLineConfiguration = () => ({ ...config, processType: 'auto' });
  const update = Function(...Object.keys(deps), code)(...Object.values(deps));
  const renamed = before.metricDefinitions.map(metric => metric.name === 'Çatlak' ? { ...metric, name: 'Yeni Ad' } : metric);
  await update('m', { metricDefinitions: renamed, metricSchemaRevision: 3 });
  assert.equal(database.get('machines/m').metricSchemaRevision, 4);
  assert.equal(database.get('fillingLineConfigurations/config').fields.find(field => field.key === 'crack').label, 'Yeni Ad');
  assert.deepEqual(database.get('fillingLineConfigurations/config').legacyFields, fields);
  assert.equal(database.get('fillingLineConfigurations/auto').fields.find(field => field.key === 'crack').label, 'Yeni Ad');
  await assert.rejects(update('m', { metricDefinitions: renamed, metricSchemaRevision: 3 }), /başka bir kullanıcı/);
});
test('senkronize yapılandırmada kaldırılan zorunlu eski sütunlar geri eklenmez', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/dolum-hatti-verileri/page.tsx'), 'utf8');
  const ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let expression;
  const walk = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'normalizeConfiguration') expression = node.initializer.getText(ast); ts.forEachChild(node, walk); }; walk(ast);
  const code = ts.transpileModule('return ' + expression, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const normalize = Function('ensurePackagingReportFields', 'bQualityLabel', code)(load('filling-line').ensurePackagingReportFields, value => value);
  assert.equal(normalize({ processType: 'packaging', fields: [fields[0]], legacyFields: fields }).fields.some(field => field.key === 'coreScrap'), false);
  assert.equal(normalize({ processType: 'packaging', fields: [fields[0]] }).fields.some(field => field.key === 'coreScrap'), true);
});
test('B kalite grafikleri kayıt hesaplarını kullanır ve adet görünümü ayrı kalır', () => {
  const detailed = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/detailed-reports/page.tsx'), 'utf8');
  assert.match(detailed, /name: 'B Kalite', value: data.reduce/);
  assert.doesNotMatch(detailed, /calculateProductionEntryTotals\(machine, \{ metrics: row.metrics \}\)/);
  const counts = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/uretim-adetleri/page.tsx'), 'utf8');
  assert.match(counts, /dataKey="B Kalite"/); assert.match(counts, /B Kalite: \{machineSummary.reduce/);
});
