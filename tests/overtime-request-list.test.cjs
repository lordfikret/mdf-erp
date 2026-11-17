const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
function load(file) {
  const m = new Module(file, module); m.paths = module.paths;
  m.require = (name) => name.startsWith('./') ? load(path.resolve(path.dirname(file), name + '.ts')) : require(name);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file); return m.exports;
}
const { recentOvertimeRange, groupOvertimeRequests } = load(path.resolve(__dirname, '../src/lib/overtime-request-list.ts'));
const record = (id, decisions, extra = {}) => ({ id, rows: decisions.map((decision, index) => ({ id: String(index), decision })), startDate: '2026-11-16', createdAt: '2026-11-16T08:00:00Z', deleted: false, ...extra });
test('son dört gün bugün dahil KKTC takvimine göre hesaplanır; ay/yıl ve artık gün sınırları korunur', () => {
  for (const [now, expected] of [
    ['2026-11-16T10:00:00Z', { from: '2026-11-13', to: '2026-11-16' }],
    ['2026-11-15T22:30:00Z', { from: '2026-11-13', to: '2026-11-16' }],
    ['2026-01-01T10:00:00Z', { from: '2025-12-29', to: '2026-01-01' }],
    ['2028-03-01T10:00:00Z', { from: '2028-02-27', to: '2028-03-01' }],
  ]) assert.deepEqual(recentOvertimeRange(new Date(now)), expected);
});
test('bekleyen ve kısmen onaylı talepler üsttedir; onaylananlar alttaki ayrı gruptadır', () => {
  const records = [record('approved', ['approved']), record('partial', ['approved', 'pending']), record('pending', ['pending']), record('rejected', ['rejected']), record('finished-partial', ['approved', 'rejected'])];
  const before = structuredClone(records), groups = groupOvertimeRequests(records);
  assert.deepEqual(groups.map((group) => group.id), ['pending', 'rejected', 'approved']);
  assert.deepEqual(groups[0].rows.map((r) => r.id).sort(), ['partial', 'pending']);
  assert.deepEqual(groups.at(-1).rows.map((r) => r.id).sort(), ['approved', 'finished-partial']);
  assert.deepEqual(records, before);
});
test('grup içinde yeni tarih önce gelir; silinenler çıkartılır ve boş gruplar gösterilmez', () => {
  const records = [record('old', ['pending'], { startDate: '2026-11-13' }), record('new', ['pending']), record('deleted', ['approved'], { deleted: true })];
  const groups = groupOvertimeRequests(records); assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].rows.map((r) => r.id), ['new', 'old']);
  assert.deepEqual(groupOvertimeRequests([]), []);
});
test('talep sayfası son dört günü varsayılan alır, gruplar arasına çizgi koyar ve sayfalama uyarısını korur', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/mesailer/mesailer-workspace.tsx'), 'utf8');
  assert.match(source, /React\.useState\(recentOvertimeRange\)/);
  assert.match(source, /React\.useState\(defaultRange.from\)/); assert.match(source, /React\.useState\(defaultRange.to\)/);
  assert.match(source, /groupOvertimeRequests\(filteredRequests\)/); assert.match(source, /index > 0 && "mt-2 border-t-2 border-border pt-3"/);
  assert.match(source, /Gruplama yüklenen kayıtlara göredir/);
});
test('aynı gün aynı hazırlayan tek listede görünür; farklı kişilerin kayıtları karışmaz',()=>{
  const {dailyOvertimeGroups,dailyOvertimeReport}=load(path.resolve(__dirname,'../src/lib/overtime-request-list.ts'));
  const records=[record('a',['pending'],{createdBy:'u1',createdByName:'Ali',number:'MS-01',rows:[{id:'r1',department:'9mm',section:'Paketleme',name:'Zeki',decision:'pending'}]}),record('b',['pending'],{createdBy:'u1',createdByName:'Ali',number:'MS-02',rows:[{id:'r1',department:'9mm',section:'Dolum',name:'Ayşe',decision:'pending'}]}),record('c',['pending'],{createdBy:'u2',createdByName:'Ali',number:'MS-03',rows:[{id:'r1',department:'9mm',section:'Dolum',name:'Diğer',decision:'pending'}]})];
  const before=structuredClone(records),groups=dailyOvertimeGroups(records);assert.equal(groups.length,2);assert.equal(groups[0].records.length,2);
  const report=dailyOvertimeReport(groups[0]);assert.deepEqual(report.rows.map(row=>row.name),['Ayşe','Zeki']);assert.equal(new Set(report.rows.map(row=>row.id)).size,2);assert.deepEqual(records,before);
});
