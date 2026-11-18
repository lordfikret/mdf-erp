const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
function load(file) {
  const m = new Module(file, module); m.paths = module.paths;
  m.require = (name) => name.startsWith('./') ? load(path.resolve(path.dirname(file), name + '.ts')) : require(name);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file); return m.exports;
}
const { overtimeMonthRange, ownOvertimeMonthlyView } = load(path.resolve(__dirname, '../src/lib/overtime-monthly-view.ts'));
const { overtimeDayType, overtimeDayName, overtimeClock } = load(path.resolve(__dirname, '../src/lib/overtime-monthly-view.ts'));
const row = (extra = {}) => ({ id: 'r1', personId: 'p1', date: '2026-11-14', endDate: '2026-11-14', start: '16:00', end: '20:00', breakMinutes: 30, decision: 'approved', ...extra });
const record = (rows) => ({ id: 'request1', number: 'M1', reason: 'Üretim', department: 'Kalite', rows });
test('ay seçimi bütün ayı kapsar; artık yıl, yıl sonu ve geçersiz aylar doğru işlenir', () => {
  for (const [month, end] of [['2026-11', '2026-11-30'], ['2026-12', '2026-12-31'], ['2028-02', '2028-02-29'], ['2026-02', '2026-02-28']]) assert.deepEqual(overtimeMonthRange(month), { from: month + '-01', to: end });
  for (const month of ['', '2026-00', '2026-13', '2026-1', '2026-11-14']) assert.throws(() => overtimeMonthRange(month));
});
test('aylık liste tarihe ve saate göre sıralanır, diğer ayları karıştırmaz; kaynakları değiştirmez', () => {
  const records = [record([row(), row({ id: 'r2', date: '2026-11-01', start: '17:00', endDate: '2026-11-01' }), row({ id: 'r3', date: '2026-11-01', start: '16:00', endDate: '2026-11-01' }), row({ id: 'other', date: '2026-10-31' })])];
  const before = structuredClone(records), view = ownOvertimeMonthlyView(records, '2026-11');
  assert.deepEqual(view.entries.map((e) => e.row.id), ['r3', 'r2', 'r1']); assert.deepEqual(records, before);
});
test('onaylı, bekleyen ve reddedilen süreler ayrı toplanır; mola ve gece geçişi korunur', () => {
  const view = ownOvertimeMonthlyView([record([row(), row({ id: 'r2', start: '20:00', end: '08:00', endDate: '2026-11-15', decision: 'pending' }), row({ id: 'r3', decision: 'rejected' })])], '2026-11');
  assert.deepEqual(view.minutes, { approved: 210, pending: 690, rejected: 210 }); assert.equal(view.invalidCount, 0);
});
test('geçersiz süre toplamları bozmaz; ay sonu gecesi başlangıç ayında kalır', () => {
  const records = [record([row({ id: 'bad', start: 'hatalı' }), row({ id: 'night', date: '2026-11-30', endDate: '2026-12-01', start: '20:00', end: '08:00' })])];
  const view = ownOvertimeMonthlyView(records, '2026-11');
  assert.equal(view.invalidCount, 1); assert.equal(view.minutes.approved, 690);
  assert.equal(ownOvertimeMonthlyView(records, '2026-12').entries.length, 0);
});
test('kişisel görünüm aylık veya haftalık liste kullanır; dönem değişimi sayfalamayı sıfırlar', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/components/my-overtime.tsx'), 'utf8');
  assert.match(source, /type="month"/); assert.match(source, /type="date"/);
  assert.match(source, /aria-label="Mesai listesi"/); assert.match(source, /\[ownerId, period, mode\]/);
  assert.match(source, /setCursor\(null\)/); assert.match(source, /\(Yüklenen\)/);
});
test('üstteki onaylı süre özeti hafta içi ve hafta sonu için ayrı değerleri gösterir', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/components/my-overtime.tsx'), 'utf8');
  assert.match(source, /view\.byDay\.weekday\.approved,\s*"Hafta İçi Onaylı"/);
  assert.match(source, /view\.byDay\.weekend\.approved,\s*"Hafta Sonu Onaylı"/);
  assert.match(source, /overtimeDuration\(minutes\)/);
});
test('kişisel tarih aralığı ay sınırını geçer, başlangıç ve bitiş gününü dahil eder', () => {
  const { ownOvertimeMonthlyView } = load(path.resolve(__dirname, '../src/lib/overtime-monthly-view.ts'));
  const dates = ['2026-11-27','2026-11-28','2026-12-02','2026-12-03'];
  const records = [record(dates.map((date, i) => row({ id: 'r'+i, date, endDate: date })))];
  const result = ownOvertimeMonthlyView(records, '2026-11', { from: '2026-11-28', to: '2026-12-02' });
  assert.deepEqual(result.entries.map(e => e.row.date), ['2026-11-28','2026-12-02']);
  assert.equal(result.byDay.weekend.approved, 210);
  assert.equal(result.byDay.weekday.approved, 210);
});
test('yalnızca cumartesi ve pazar hafta sonudur; gün hesabı cihaz saat diliminden etkilenmez', () => {
  const old = process.env.TZ;
  try {
    for (const timezone of ['Asia/Famagusta', 'America/Los_Angeles', 'Pacific/Auckland']) {
      process.env.TZ = timezone;
      assert.equal(overtimeDayType('2026-11-13'), 'weekday');
      assert.equal(overtimeDayType('2026-11-14'), 'weekend');
      assert.equal(overtimeDayType('2026-11-15'), 'weekend');
      assert.equal(overtimeDayType('2026-11-16'), 'weekday');
      assert.equal(overtimeDayName('2026-11-14'), 'Cumartesi');
      assert.equal(overtimeDayName('2026-11-15'), 'Pazar');
    }
  } finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; }
  assert.equal(overtimeDayType('2026-11-99'), 'unknown');
  assert.equal(overtimeDayName('2026-11-99'), '—');
});
test('gece mesaisi başlangıç gününe göre ayrılır; gruplar ve durumlar toplamla tutarlıdır', () => {
  const records = [record([row({ date: '2026-11-13', endDate: '2026-11-14', start: '20:00', end: '08:00' }), row({ id: 'sat', decision: 'pending' }), row({ id: 'sun', date: '2026-11-15', endDate: '2026-11-15', decision: 'rejected' })])];
  const view = ownOvertimeMonthlyView(records, '2026-11');
  assert.deepEqual(view.byDay.weekday, { approved: 690, pending: 0, rejected: 0 });
  assert.deepEqual(view.byDay.weekend, { approved: 0, pending: 210, rejected: 210 });
  for (const status of ['approved', 'pending', 'rejected']) assert.equal(view.minutes[status], view.byDay.weekday[status] + view.byDay.weekend[status]);
  assert.equal(overtimeClock(210), '03:30'); assert.equal(overtimeClock(1500), '25:00');
});
test('kompakt liste açıklamaları isteğe bağlı açar; Excel eksik sayfada veya hatalı kayıtta kapalıdır', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/components/my-overtime.tsx'), 'utf8');
  assert.match(source, /whitespace-nowrap/); assert.match(source, /aria-expanded=\{expanded === key\}/);
  assert.match(source, /expanded === key &&/); assert.match(source, /if \([\s\S]*?more[\s\S]*?view.invalidCount[\s\S]*?exportLock.current[\s\S]*?return;/);
  assert.match(source, /generation.current !== version/);
});
test('Excel hafta içi ve hafta sonu sayfalarını ve sayısal süreyi korur, kaldırılan alanları dışa aktarmaz', async () => {
  const { buildPersonalOvertimeWorkbook } = load(path.resolve(__dirname, '../src/lib/overtime-personal-excel.ts'));
  const ExcelJS = require('exceljs');
  const records = [record([row({ id: 'fri', date: '2026-11-13', endDate: '2026-11-14', start: '20:00', end: '08:00', name: 'Örnek Personel', note: '=1+2' }), row({ id: 'sat', name: 'Örnek Personel', decision: 'pending', decisionNote: 'Açıklama' }), row({ id: 'sun', date: '2026-11-15', endDate: '2026-11-15', name: 'Örnek Personel', decision: 'rejected' })])];
  const original = structuredClone(records);
  const workbook = await buildPersonalOvertimeWorkbook(records, '2026-11');
  const bytes = await workbook.xlsx.writeBuffer(), reopened = new ExcelJS.Workbook(); await reopened.xlsx.load(bytes);
  assert.deepEqual(reopened.worksheets.map((s) => s.name), ['Hafta İçi', 'Hafta Sonu']);
  const weekday = reopened.getWorksheet('Hafta İçi'), weekend = reopened.getWorksheet('Hafta Sonu');
  assert.equal(weekday.rowCount, 8); assert.equal(weekend.rowCount, 9);
  assert.equal(weekday.getCell('A8').value, 'Örnek Personel'); assert.equal(weekday.getCell('C8').value, 'Cuma');
  assert.ok(weekday.getCell('B8').value instanceof Date); assert.equal(weekday.getCell('B8').value.toISOString().slice(0, 10), '2026-11-13');
  assert.equal(weekday.getCell('B8').numFmt, 'dd.mm.yyyy'); assert.equal(weekday.getCell('G8').numFmt, '[h]:mm');
  // ExcelJS reads time-formatted numeric Excel cells back as Date objects.
  const cellMinutes = (cell) => cell.value instanceof Date ? (cell.value.getTime() - Date.UTC(1899, 11, 30)) / 60000 : cell.value * 1440;
  assert.ok(Math.abs(cellMinutes(weekday.getCell('G8')) - 690) < 1e-8);
  assert.doesNotMatch(JSON.stringify(weekday.getRow(7).values), /Mola|Kısım|Personel Notu/);
  assert.doesNotMatch(JSON.stringify(weekday.getRow(8).values), /=1\+2/);
  assert.equal(weekend.getCell('C8').value, 'Cumartesi'); assert.equal(weekend.getCell('C9').value, 'Pazar');
  assert.equal(weekend.getCell('H8').value, 'Onay Bekliyor'); assert.equal(weekend.getCell('H9').value, 'Reddedildi');
  assert.ok(Math.abs(cellMinutes(weekend.getCell('B5')) - 210) < 1e-8);
  assert.ok(weekend.autoFilter); assert.equal(weekend.views[0].ySplit, 7); assert.deepEqual(records, original);
});
test('boş veya hatalı aylık liste Excelde sıfırmış gibi sunulmaz', async () => {
  const { buildPersonalOvertimeWorkbook } = load(path.resolve(__dirname, '../src/lib/overtime-personal-excel.ts'));
  await assert.rejects(buildPersonalOvertimeWorkbook([], '2026-11'), /indirilecek mesai yok/);
  await assert.rejects(buildPersonalOvertimeWorkbook([record([row({ start: 'hatalı' })])], '2026-11'), /hatalı kayıtlar/);
});
