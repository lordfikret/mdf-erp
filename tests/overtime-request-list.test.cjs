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
  assert.match(source, /groupDailyOvertimeRequests\(dailyGroups, requestStatus, search\)/); assert.match(source, /border-b pb-3/);
  assert.match(source, /Sonraki 50 Kayıt/);
  assert.doesNotMatch(source, /selectedDailyKey|Talebi Aç/);
});
test('günlük liste oluşturma gününü baz alır; farklı mesai tarihleri aynı hazırlayan altında kalır',()=>{
  const {dailyOvertimeGroups,dailyOvertimeReport}=load(path.resolve(__dirname,'../src/lib/overtime-request-list.ts'));
  const records=[record('a',['pending'],{createdBy:'u1',createdByName:'Ali',createdAt:'2026-11-17T08:00:00Z',startDate:'2026-11-18',endDate:'2026-11-18'}),record('b',['approved'],{createdBy:'u1',createdByName:'Ali',createdAt:'2026-11-17T18:00:00Z',startDate:'2026-11-20',endDate:'2026-11-20'})];
  records.forEach((record,i)=>record.rows[0].name='Personel '+i);
  const groups=dailyOvertimeGroups(records);assert.equal(groups.length,1);assert.equal(groups[0].date,'2026-11-17');assert.equal(groups[0].records.length,2);const report=dailyOvertimeReport(groups[0]);assert.equal(report.startDate,'2026-11-18');assert.equal(report.endDate,'2026-11-20');
});
test('aynı günün bekleyen talepleri önce, tamamlanan onayları en altta ayrı listelenir',()=>{
  const {dailyOvertimeGroups,groupDailyOvertimeRequests}=load(path.resolve(__dirname,'../src/lib/overtime-request-list.ts'));
  const records=[record('pending',['pending'],{createdBy:'u1',createdByName:'Ali',number:'MS-01',rows:[{decision:'pending',name:'Bekleyen'}]}),record('approved',['approved'],{createdBy:'u1',createdByName:'Ali',number:'MS-02',rows:[{decision:'approved',name:'Onaylı Personel'}]}),record('rejected',['rejected'],{createdBy:'u1',createdByName:'Ali',number:'MS-03',rows:[{decision:'rejected',name:'Red'}]})];
  const groups=dailyOvertimeGroups(records);
  const result=groupDailyOvertimeRequests(groups);
  assert.deepEqual(result.map(group=>group.id), ['pending', 'rejected', 'approved']);
  assert.deepEqual(result.flatMap(group=>group.rows.flatMap(row=>row.records.map(record=>record.id))), ['pending','rejected','approved']);
  assert.equal(groupDailyOvertimeRequests(groups,'approved')[0].rows[0].records[0].id,'approved');
  assert.equal(groupDailyOvertimeRequests(groups,'all','Onaylı Personel')[0].id,'approved');
  assert.equal(groupDailyOvertimeRequests(groups,'all','Olmayan').length,0);
});
test('KKTC gece yarısı ve yaz/kış saati sınırları oluşturma sorgusunda doğru çevrilir',()=>{
  const {overtimeCreationRange,dailyOvertimeGroups}=load(path.resolve(__dirname,'../src/lib/overtime-request-list.ts'));
  assert.deepEqual(overtimeCreationRange('2026-11-17','2026-11-17'),{from:'2026-11-16T22:00:00.000Z',until:'2026-11-17T22:00:00.000Z'});
  const spring=overtimeCreationRange('2026-03-29','2026-03-29'),fall=overtimeCreationRange('2026-10-25','2026-10-25');assert.equal((Date.parse(spring.until)-Date.parse(spring.from))/3600000,23);assert.equal((Date.parse(fall.until)-Date.parse(fall.from))/3600000,25);
  assert.equal(dailyOvertimeGroups([record('a',['pending'],{createdBy:'u1',createdAt:'2026-11-17T22:30:00Z'})])[0].date,'2026-11-18');assert.throws(()=>overtimeCreationRange('2026-11-20','2026-11-17'));
});
test('kısmi onaylı talebin her satırı tek doğru listede görünür ve kaynak talep korunur',()=>{
  const {dailyOvertimeGroups,dailyOvertimeEntries,groupDailyOvertimeRequests,dailyOvertimeReport}=load(path.resolve(__dirname,'../src/lib/overtime-request-list.ts'));
  const rows=['pending','approved','rejected'].map((decision,index)=>({id:'row'+index,name:'Kişi '+index,decision,date:'2026-11-18',endDate:'2026-11-18',start:'08:00'}));
  const original=record('mixed',['pending','approved','rejected'],{rows,createdBy:'user',createdAt:'2026-11-18T10:00:00Z'});
  const before=structuredClone(original);
  const buckets=groupDailyOvertimeRequests(dailyOvertimeGroups([original]));
  for(const bucket of buckets){
    const daily=bucket.rows[0], entries=dailyOvertimeEntries(daily);
    assert.equal(entries.length,1);
    assert.equal(entries[0].row.decision,bucket.id);
    assert.equal(entries[0].record,original);
    assert.equal(entries[0].record.rows.length,3);
    assert.deepEqual(dailyOvertimeReport(daily).rows.map(row=>row.decision),[bucket.id]);
  }
  assert.deepEqual(original,before);
});
test('birleşik satırların gerçek talep bağlantıları, özel açıklamaları ve saatleri korunur',()=>{
  const {dailyOvertimeGroups,dailyOvertimeEntries}=load(path.resolve(__dirname,'../src/lib/overtime-request-list.ts'));
  const records=[record('late',['pending'],{createdBy:'u',rows:[{id:'same',name:'Ali',department:'9mm',section:'Dolum',date:'2026-11-17',start:'20:00',note:'Gece'}]}),record('early',['approved'],{createdBy:'u',rows:[{id:'same',name:'Ali',department:'9mm',section:'Dolum',date:'2026-11-17',start:'08:00',note:'Sabah'}]})];
  const before=structuredClone(records),entries=dailyOvertimeEntries(dailyOvertimeGroups(records)[0]);assert.equal(entries[0].record,records[1]);assert.equal(entries[0].row.note,'Sabah');assert.equal(new Set(entries.map(row=>row.key)).size,2);assert.deepEqual(records,before);
});
test('aynı gün aynı hazırlayan tek listede görünür; farklı kişilerin kayıtları karışmaz',()=>{
  const {dailyOvertimeGroups,dailyOvertimeReport}=load(path.resolve(__dirname,'../src/lib/overtime-request-list.ts'));
  const records=[record('a',['pending'],{createdBy:'u1',createdByName:'Ali',number:'MS-01',rows:[{id:'r1',department:'9mm',section:'Paketleme',name:'Zeki',decision:'pending'}]}),record('b',['pending'],{createdBy:'u1',createdByName:'Ali',number:'MS-02',rows:[{id:'r1',department:'9mm',section:'Dolum',name:'Ayşe',decision:'pending'}]}),record('c',['pending'],{createdBy:'u2',createdByName:'Ali',number:'MS-03',rows:[{id:'r1',department:'9mm',section:'Dolum',name:'Diğer',decision:'pending'}]})];
  const before=structuredClone(records),groups=dailyOvertimeGroups(records);assert.equal(groups.length,2);assert.equal(groups[0].records.length,2);
  const report=dailyOvertimeReport(groups[0]);assert.deepEqual(report.rows.map(row=>row.name),['Ayşe','Zeki']);assert.equal(new Set(report.rows.map(row=>row.id)).size,2);assert.deepEqual(records,before);
});
