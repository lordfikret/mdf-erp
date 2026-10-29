const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const cache = new Map();
function load(name) {
  if (cache.has(name)) return cache.get(name);
  const file = path.resolve(__dirname, '../src/lib', name + '.ts');
  const compiled = new Module(file, module); compiled.paths = module.paths;
  compiled.require = request => request.startsWith('./') ? load(request.slice(2)) : require(request);
  compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  cache.set(name, compiled.exports); return compiled.exports;
}
const { buildQualityWeeklyReport: build, currentWeeklyRange, validateWeeklyDates, shiftWeeklyDate, weeklyDateKey } = load('quality-weekly-report');
const { defaultFillingLineConfiguration } = load('filling-line');
const fields = defaultFillingLineConfiguration('packaging').fields;
const entry = (id, date = '2026-10-29', values = {}) => ({ id, processType: 'packaging', date, shift: '08:00-16:00', machineName: 'Paketleme 9mm', values: { packagingQuantity: '1000', shortCartridge: '10', caseCracked: '5', witnessSampleQuantity: '2', ...values }, syncStatus: 'synced' });

test('yalnız 9mm paketleme seçili tarihlerde sayılır; aynı belge çift toplanmaz', () => {
  const a = entry('a');
  const report = build([a, a, { ...entry('556'), processType: 'packaging556' }, { ...entry('fill'), processType: 'filling' }, entry('old', '2026-10-28'), entry('next', '2026-10-30')], fields, '2026-10-29', '2026-10-29');
  assert.equal(report.recordCount, 1);
  assert.equal(report.summary.aQuality, 1000);
  assert.equal(report.summary.secondQuality, 10);
  assert.equal(report.summary.scrap, 5);
  assert.equal(report.summary.witnessSample, 2);
  assert.equal(report.summary.totalProduction, 1017);
});
test('tüm günler tarihe göre görünür; günlük, vardiya ve genel toplam uzlaşır', () => {
  const report = build([entry('a'), { ...entry('b', '2026-10-30'), shift: '16:00-00:00' }], fields, '2026-10-29', '2026-10-31');
  assert.deepEqual(report.daily.map(day => day.date), ['2026-10-29', '2026-10-30', '2026-10-31']);
  assert.equal(report.daily[2].total, 0);
  assert.equal(report.daily.reduce((sum, day) => sum + day.total, 0), report.summary.totalProduction);
  assert.equal(report.shifts.reduce((sum, shift) => sum + shift.totalProduction, 0), report.summary.totalProduction);
  assert.ok(Math.abs(report.summary.aQualityRate + report.summary.secondQualityRate + report.summary.scrapRate + report.summary.witnessSampleRate - 100) < 0.000001);
});
test('Excel örneğinin günlük A/B/hurda sayıları bağımsız toplama ile aynı sonucu verir', () => {
  const values = [[250000, 1972, 269], [183000, 1276, 160], [84000, 532, 94], [131000, 858, 200], [105000, 411, 134], [71000, 400, 135]];
  const report = build(values.map(([a, b, scrap], index) => entry(String(index), shiftWeeklyDate('2026-09-28', index), { packagingQuantity: String(a), shortCartridge: String(b), caseCracked: String(scrap), witnessSampleQuantity: '0' })), fields, '2026-09-28', '2026-10-03');
  assert.equal(report.summary.aQuality, 824000);
  assert.equal(report.summary.secondQuality, 5449);
  assert.equal(report.summary.scrap, 992);
  assert.equal(report.summary.totalProduction, 830441);
});
test('binlik ayraç gerçek adet olarak okunur; makine çarpanı tekrar uygulanmaz', () => {
  const report = build([entry('a', '2026-10-29', { packagingQuantity: '1.000' })], fields, '2026-10-29', '2026-10-29');
  assert.equal(report.summary.aQuality, 1000);
});
test('eski kayıtlardaki sayısal değerler trim hatası oluşturmaz', () => {
  const report = build([entry('a', '2026-10-29', { packagingQuantity: 1000, shortCartridge: 10, caseCracked: 5 })], fields, '2026-10-29', '2026-10-29');
  assert.equal(report.summary.aQuality, 1000);
  assert.equal(report.summary.secondQuality, 10);
});
test('özel B kalite sütunları ve eski standart alanlar kaybolmaz', () => {
  const configured = [...fields.filter(field => field.key !== 'caseCracked'), { key: 'custom_issue', label: 'Yeni Hata', type: 'number', group: 'secondQuality' }];
  const report = build([entry('a', '2026-10-29', { custom_issue: '7' })], configured, '2026-10-29', '2026-10-29');
  assert.equal(report.summary.secondQuality, 17);
  assert.equal(report.summary.scrap, 5);
  assert.equal(report.summary.secondQualityDetails.find(row => row.key === 'custom_issue').quantity, 7);
});
test('hatalı adet raporu durdurur; bilinmeyen eski alan ve bozuk bağlantı açıkça bildirilir', () => {
  assert.throws(() => build([entry('a', '2026-10-29', { caseCracked: '-5' })], fields, '2026-10-29', '2026-10-29'), /değeri geçersiz/);
  const report = build([{ ...entry('a', '2026-10-29', { deleted_field: '12' }), syncStatus: 'failed' }], fields, '2026-10-29', '2026-10-29');
  assert.equal(report.syncIssues, 1);
  assert.deepEqual(report.unmappedFields, ['deleted_field']);
});
test('hafta pazartesi başlar, KKTC saatini baz alır; yıl geçişi doğrudur', () => {
  assert.equal(weeklyDateKey(new Date('2026-10-29T22:30:00Z')), '2026-10-30');
  assert.deepEqual(currentWeeklyRange(new Date('2026-10-29T10:00:00Z')), { start: '2026-10-26', end: '2026-11-01' });
  assert.equal(shiftWeeklyDate('2026-12-31', 1), '2027-01-01');
});
test('tarih hataları ve boş kayıtlar sağlıklı biçimde ele alınır', () => {
  assert.throws(() => validateWeeklyDates('2026-02-30', '2026-03-01'), /Geçerli/);
  assert.throws(() => validateWeeklyDates('2026-10-30', '2026-10-29'), /sonra/);
  assert.throws(() => validateWeeklyDates('2025-01-01', '2026-10-29'), /bir yıllık/);
  const report = build([], fields, '2026-10-29', '2026-10-29');
  assert.equal(report.recordCount, 0); assert.equal(report.summary.totalProduction, 0); assert.equal(report.summary.scrapRate, 0);
});
test('menü, yetki yönetimi ve doğrudan URL aynı ayrı izni kullanır', () => {
  const { incomingQualityRoutes } = load('incoming-quality-permissions');
  const { permissionGroups } = load('permissions');
  const source = fs.readFileSync(path.resolve(__dirname, '../src/components/main-nav.tsx'), 'utf8');
  assert.equal(incomingQualityRoutes['/kalite-kontrol/haftalik-rapor'], 'view_quality_weekly_report');
  assert.ok(permissionGroups.incomingQuality.permissions.some(permission => permission.id === 'view_quality_weekly_report'));
  assert.match(source, /name: "Kalite Haftalık Rapor", href: "\/kalite-kontrol\/haftalik-rapor".*permission: 'view_quality_weekly_report'/);
});
test('rapor tarih aralığı sorgular; kaynaklar birlikte hazırlanır, sınırsız geçmiş okuması yoktur', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol/haftalik-rapor/page.tsx'), 'utf8');
  assert.match(source, /where\('date', '>=', start\)/);
  assert.match(source, /where\('date', '<=', end\)/);
  assert.match(source, /limit\(WEEKLY_REPORT_LIMIT \+ 1\)/);
  assert.match(source, /snapshot.size > WEEKLY_REPORT_LIMIT/);
  assert.match(source, /request !== generation.current/);
  assert.match(source, /preparePackagingReport\(selectedSource, records, entries, machines\)/);
  assert.match(source, /packagingQueryBounds\(start, end\)/);
  assert.doesNotMatch(source, /\bonSnapshot\b|\bfetchWorkOrders\b/);
});
