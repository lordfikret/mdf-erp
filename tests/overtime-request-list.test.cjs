const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
function load(file) {
  const m = new Module(file, module); m.paths = module.paths;
  m.require = (name) => name.startsWith('./') ? load(path.resolve(path.dirname(file), name + '.ts')) : require(name);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file); return m.exports;
}
const { recentOvertimeRange, groupOvertimeRequests } = load(path.resolve(__dirname, '../src/lib/overtime-request-list.ts'));
const record = (id, decisions, extra = {}) => ({ id, rows: decisions.map((decision, index) => ({ id: String(index), decision })), startDate: '2026-11-16', createdAt: '2026-11-16T08:00:00Z', deleted: false, ...extra });
test('onaylı mesailer aynı numara ve tarihte olsa bile asıl talebe göre ayrı listelenir', () => {
  const {groupApprovedOvertimeRows}=load(path.resolve(__dirname,'../src/lib/overtime-request-list.ts'));
  const entry=(id,requestId,name,date='2026-11-18')=>({id,requestId,number:'MS-20261118-01',createdByName:'Hazırlayan',row:{id:'original',name,date,department:'Kalite'}});
  const entries=[entry('1','a','Zeki'),entry('3','b','Buse','2026-11-19'),entry('2','a','Ali')];
  const before=structuredClone(entries), lists=groupApprovedOvertimeRows(entries);
  assert.deepEqual(lists.map(list=>[list.key,list.creator,list.rows.map(row=>row.id)]),[['b','Hazırlayan',['3']],['a','Hazırlayan',['2','1']]]);
  assert.deepEqual(entries,before);
  assert.deepEqual(groupApprovedOvertimeRows([]),[]);
});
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
test('talep sayfası son dört günü varsayılan alır, durum tabları ve sayfalama korunur', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/mesailer/mesailer-workspace.tsx'), 'utf8');
  assert.match(source, /React\.useState\(recentOvertimeRange\)/);
  assert.match(source, /React\.useState\(defaultRange.from\)/); assert.match(source, /React\.useState\(defaultRange.to\)/);
  assert.match(source, /groupOvertimeByDecision\(visibleRequests, search\)/); assert.match(source, /aria-label="Mesai durumu listeleri"/);
  assert.match(source, /Sonraki 50 Kayıt/);
  assert.doesNotMatch(source, /selectedDailyKey|Talebi Aç/);
});
test('durum sekmeleri tarihi değil satır kararını kullanır, arama seçimi yalnız görünür satırlara daraltır',()=>{
  const {groupOvertimeByDecision,dailyOvertimeEntries,dailyOvertimeReport,pickOvertimeDecisionList}=load(path.resolve(__dirname,'../src/lib/overtime-request-list.ts'));
  const rows=[
    {id:'p',date:'2026-11-18',endDate:'2026-11-18',name:'Ali',decision:'pending'},
    {id:'a',date:'2026-11-18',endDate:'2026-11-19',name:'Özge',decision:'approved'},
    {id:'r',date:'2026-11-17',endDate:'2026-11-17',name:'Ayşe',decision:'rejected'},
    {id:'q',date:'2026-11-20',endDate:'2026-11-20',name:'Deniz',decision:'pending'},
  ];
  const req=record('one',['pending'],{number:'MS-1',department:'Kalite',rows});
  const groups=groupOvertimeByDecision([req]);
  assert.deepEqual(groups.map(g=>[g.id,g.count]),[['pending',2],['approved',1],['rejected',1]]);
  const waiting=pickOvertimeDecisionList(groups,'status-pending');
  assert.deepEqual(dailyOvertimeEntries(waiting.rows[0]).map(e=>e.row.id),['q','p']);
  assert.equal(dailyOvertimeEntries(waiting.rows[0])[0].record,req);
  assert.deepEqual(dailyOvertimeReport(groups[1].rows[0]).rows.map(r=>r.name),['Özge']);
  assert.deepEqual(groupOvertimeByDecision([req],'ozge').map(g=>g.count),[0,1,0]);
  assert.equal(pickOvertimeDecisionList(groupOvertimeByDecision([]),'status-approved').key,'status-approved');
});
test('aynı durum ve tarihteki farklı talepler ayrı listelenir, PDF asıl talep numarasını korur',()=>{
  const {groupOvertimeByDecision,dailyOvertimeEntries,dailyOvertimeReport}=load(path.resolve(__dirname,'../src/lib/overtime-request-list.ts'));
  const row=(id,name)=>({id,date:'2026-11-18',endDate:'2026-11-18',decision:'pending',name});
  const a=record('a',['pending'],{createdBy:'u',number:'MS-20261118-01',createdAt:'2026-11-18T10:00:00Z',rows:[row('r','Ali'),row('r2','Zeki')]});
  const b=record('b',['pending'],{createdBy:'u',number:'MS-20261118-02',createdAt:'2026-11-18T11:00:00Z',rows:[row('r','Ayşe')]});
  const pending=groupOvertimeByDecision([a,b])[0];
  assert.equal(pending.count,3);
  assert.deepEqual(pending.rows.map(list=>list.records.map(r=>r.id)),[['b'],['a']]);
  assert.deepEqual(pending.rows.map(list=>dailyOvertimeReport(list).number),[b.number,a.number]);
  assert.deepEqual(pending.rows.map(list=>dailyOvertimeEntries(list).map(e=>e.row.name)),[['Ayşe'],['Ali','Zeki']]);
});
test('günlük liste oluşturma gününü baz alır; farklı mesai tarihleri aynı hazırlayan altında kalır',()=>{
  const {dailyOvertimeGroups,dailyOvertimeReport}=load(path.resolve(__dirname,'../src/lib/overtime-request-list.ts'));
  const records=[record('a',['pending'],{createdBy:'u1',createdByName:'Ali',createdAt:'2026-11-17T08:00:00Z',startDate:'2026-11-18',endDate:'2026-11-18'}),record('b',['approved'],{createdBy:'u1',createdByName:'Ali',createdAt:'2026-11-17T18:00:00Z',startDate:'2026-11-20',endDate:'2026-11-20'})];
  records.forEach((record,i)=>record.rows[0].name='Personel '+i);
  const groups=dailyOvertimeGroups(records);assert.equal(groups.length,1);assert.equal(groups[0].date,'2026-11-17');assert.equal(groups[0].records.length,2);const report=dailyOvertimeReport(groups[0]);assert.equal(report.startDate,'2026-11-18');assert.equal(report.endDate,'2026-11-20');
});
test('günlük liste seçimi yenilemede korunur, onay sonrası aynı kaydın yeni listesine gider',()=>{
  const {dailyOvertimeGroups,groupDailyOvertimeRequests,pickDailyOvertimeList}=load(path.resolve(__dirname,'../src/lib/overtime-request-list.ts'));
  const target=record('target',['pending'],{createdBy:'u1',createdAt:'2026-11-18T09:00:00Z'});
  const other=record('other',['pending'],{createdBy:'u2',createdAt:'2026-11-20T09:00:00Z'});
  const groups=groupDailyOvertimeRequests(dailyOvertimeGroups([target,other]));
  assert.equal(pickDailyOvertimeList(groups,{}).records[0].id,'other');
  const chosen=pickDailyOvertimeList(groups,{recordId:'target'});
  assert.equal(chosen.records[0].id,'target');
  const approved={...target, rows:target.rows.map(row=>({...row,decision:'approved'}))};
  const latest=groupDailyOvertimeRequests(dailyOvertimeGroups([approved,other]));
  assert.equal(pickDailyOvertimeList(latest,{key:chosen.key,recordId:'target'}).records[0],approved);
  assert.equal(pickDailyOvertimeList(groupDailyOvertimeRequests(dailyOvertimeGroups([other]),'approved'),{}),undefined);
});
test('aynı talepteki farklı mesai günleri ayrılır, karar ve PDF yalnız seçilen günün satırlarını kullanır',()=>{
  const {groupOvertimeByWorkDate, groupDailyOvertimeRequests, dailyOvertimeEntries, dailyOvertimeReport, pickDailyOvertimeList}=load(path.resolve(__dirname,'../src/lib/overtime-request-list.ts'));
  const rows=[
    {id:'row1',name:'Ali',date:'2026-11-18',endDate:'2026-11-19',decision:'pending'},
    {id:'row2',name:'Ayşe',date:'2026-11-20',endDate:'2026-11-20',decision:'approved'},
  ];
  const request=record('both',['pending','approved'],{rows,createdBy:'u1',createdAt:'2026-11-17T09:00:00Z',startDate:'2026-11-18',endDate:'2026-11-20'});
  const groups=groupDailyOvertimeRequests(groupOvertimeByWorkDate([request]));
  assert.deepEqual(groups.flatMap(bucket=>bucket.rows.map(list=>[bucket.id,list.date])),[['pending','2026-11-18'],['approved','2026-11-20']]);
  const chosen=pickDailyOvertimeList(groups,{recordId:'both',date:'2026-11-20'});
  assert.equal(chosen.date,'2026-11-20');
  const waiting=groups[0].rows[0], entries=dailyOvertimeEntries(waiting);
  assert.deepEqual(entries.map(entry=>entry.row.id),['row1']);
  assert.equal(entries[0].record,request);
  const pdf=dailyOvertimeReport(waiting);
  assert.equal(pdf.endDate,'2026-11-19');
  assert.deepEqual(pdf.rows.map(row=>row.name),['Ali']);
  assert.equal(groupDailyOvertimeRequests(groupOvertimeByWorkDate([request]),'pending','Ayşe').length,0);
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
