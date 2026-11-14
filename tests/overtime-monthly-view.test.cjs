const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
function load(file) {
  const m = new Module(file, module); m.paths = module.paths;
  m.require = (name) => name.startsWith('./') ? load(path.resolve(path.dirname(file), name + '.ts')) : require(name);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file); return m.exports;
}
const { overtimeMonthRange, ownOvertimeMonthlyView } = load(path.resolve(__dirname, '../src/lib/overtime-monthly-view.ts'));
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
test('kişisel görünüm aylık liste kullanır; ay değişimi eski sayfalamayı sıfırlar', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/components/my-overtime.tsx'), 'utf8');
  assert.match(source, /type="month"/); assert.doesNotMatch(source, /type="date"/);
  assert.match(source, /aria-label="Aylık mesai listesi"/); assert.match(source, /\[ownerId, month\]/);
  assert.match(source, /setCursor\(null\)/); assert.match(source, /\(Yüklenen\)/);
});
