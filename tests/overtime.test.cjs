const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
const root = path.resolve(__dirname, '../src');
function load(name, overrides = {}) {
  const file = path.join(root, name), m = new Module(file, module); m.paths = module.paths;
  m.require = key => Object.hasOwn(overrides, key) ? overrides[key] : key.startsWith('./') ? load(path.join(path.dirname(name), key) + '.ts', overrides) : require(key);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file); return m.exports;
}
const logic = load('lib/overtime.ts');
test('birim seçeneklerinde yalnızca aktif ve silinmemiş personel vardır; boş ve eski birimler sızmaz', () => {
  const { activeOvertimeDepartments, selectableOvertimePersonnel } = load('lib/overtime-personnel.ts');
  const people = [
    { id: 'a', name: 'Aktif', active: true, department: ' Kalite ' },
    { id: 'b', name: 'Silinen', active: false, deleted: true, department: 'Eski Birim' },
    { id: 'c', name: 'Pasif', active: false, department: 'Kapalı Birim' },
    { id: 'd', name: 'Diğer', active: true, department: 'Kalite' },
    { id: 'e', name: 'Eksik', active: true },
  ];
  const before = structuredClone(people);
  assert.deepEqual(activeOvertimeDepartments(people), ['Kalite']);
  assert.deepEqual(selectableOvertimePersonnel(people).map((p) => p.id), ['a', 'd', 'e']);
  assert.deepEqual(people, before);
});
test('silinmiş talebin ağ tekrarı başarılı yeni kayıt gibi kabul edilmez', async () => {
  const f = fixture({ create_overtime: true, delete_overtime: true });
  await f.api.createOvertime('actor', 'r1', draft());
  await f.api.changeOvertime('actor', { id: 'r1', revision: 1 }, { kind: 'delete' });
  const count = f.writes.length;
  await assert.rejects(f.api.createOvertime('actor', 'r1', draft()), /talep silinmiş/);
  assert.equal(f.writes.length, count);
});
test('eski kayıtta gerçekleşen süre alanının eksik olması tamamlandı sayılmaz ve düzenlemeyi engellemez', async () => {
  assert.equal(logic.overtimeStatus([row({ decision: 'approved', actualMinutes: undefined })]), 'approved');
  assert.equal(logic.overtimeStatus([row({ decision: 'approved', actualMinutes: 0 })]), 'completed');
  const f = fixture({ create_overtime: true, edit_overtime: true });
  await f.api.createOvertime('actor', 'r1', draft());
  delete f.data.get('overtimeRequests/r1').rows[0].actualMinutes;
  await f.api.changeOvertime('actor', { id: 'r1', revision: 1 }, { kind: 'edit', draft: draft({ reason: 'Düzenlendi' }) });
  assert.equal(f.data.get('overtimeRequests/r1').reason, 'Düzenlendi');
});
test('aylık rapordaki hatalı saat ekranı çökertmek yerine sayılır; toplamı geçerli satırlardan hesaplar', () => {
  assert.deepEqual(logic.summarizeOvertimeMinutes([row(), row({ id: 'bad', start: 'hatalı' })]), { minutes: 240, invalidCount: 1 });
});
test('onaylı hesap eşleştirmesi eski kimlikle yeni kimlik arasındaki çakışmayı engeller ve redde serbest bırakır', async () => {
  const f = fixture({ create_overtime: true, approve_overtime: true });
  f.data.set('overtimePersonnel/p2', { ...f.data.get('overtimePersonnel/p1') });
  // An old request was reserved before account linkage existed.
  await f.api.createOvertime('actor', 'old', draft({ rows: [row({ personId: 'p2' })] }));
  f.data.set('users/u1', { name: 'Gerçek Personel', role: 'Personel' });
  f.data.get('overtimePersonnel/p1').userId = 'u1';
  f.data.get('overtimePersonnel/p2').userId = 'u1';
  f.data.set('overtimeAccountLinks/u1', { personIds: ['p1', 'p2'], userId: 'u1' });
  await assert.rejects(f.api.createOvertime('actor', 'collision', draft()), /başka bir mesai talebi/);
  assert.equal(f.data.has('overtimeRequests/collision'), false);
  await f.api.changeOvertime('actor', { id: 'old', revision: 1 }, { kind: 'review', ids: ['row1'], decision: 'rejected', note: 'İptal' });
  await f.api.createOvertime('actor', 'after', draft());
  assert.equal(f.data.has('overtimeRequests/after'), true);
});
test('aynı talepte iki eşleşmiş kimlikle aynı saat girilemez; işlemin tamamı yazmadan reddedilir', async () => {
  const f = fixture({ create_overtime: true });
  f.data.set('overtimePersonnel/p2', { ...f.data.get('overtimePersonnel/p1'), userId: 'u1' });
  f.data.get('overtimePersonnel/p1').userId = 'u1';
  f.data.set('overtimeAccountLinks/u1', { personIds: ['p1', 'p2'], userId: 'u1' });
  await assert.rejects(f.api.createOvertime('actor', 'r1', draft({ rows: [row(), row({ id: 'r2', personId: 'p2' })] })), /başka bir mesai talebi/);
  assert.equal(f.writes.length, 0);
});
test('onay sonrası rapor önbelleği ve ay değişiminde PDF hazır durumu doğru sıfırlanır', () => {
  const file = path.join(root, 'app/(dashboard)/mesailer/mesailer-workspace.tsx'), source = fs.readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback, readiness;
  const visit = (node) => { if (ts.isVariableDeclaration(node)) { if (node.name.getText(ast) === 'invalidateApprovedReport') callback = node.initializer.getText(ast); if (node.name.getText(ast) === 'reportReady') readiness = node.initializer.getText(ast); } ts.forEachChild(node, visit); }; visit(ast);
  const sequence = { current: 5 }, writes = {};
  const fn = new Function('approvedSequence', 'setApproved', 'setReportMonth', 'setApprovedCursor', 'setApprovedMore', 'setLoading', `return (${callback});`)(sequence, (v) => writes.rows = v, (v) => writes.month = v, (v) => writes.cursor = v, (v) => writes.more = v, (v) => writes.loading = v);
  fn(); assert.equal(sequence.current, 6); assert.deepEqual(writes, { rows: [], month: '', cursor: undefined, more: false, loading: false });
  const ready = new Function('reportMonth', 'reportSelection', 'loading', 'approvedMore', 'monthlySummary', 'error', `return (${readiness});`);
  assert.equal(ready('2026-11', '2026-11', false, false, { invalidCount: 0 }), true);
  assert.equal(ready('2026-11', '2026-11', false, false, { invalidCount: 0 }, 'Yükleme başarısız'), false);
  for (const args of [['2026-10','2026-11',false,false,{invalidCount:0}],['2026-11','2026-11',true,false,{invalidCount:0}],['2026-11','2026-11',false,true,{invalidCount:0}],['2026-11','2026-11',false,false,{invalidCount:1}]]) assert.equal(ready(...args), false);
  assert.match(source, /await changeOvertime[\s\S]*?invalidateApprovedReport\(\)/);
  assert.match(source, /version !== peopleSequence.current/);
});
test('mesai personel silme yalnızca listeyi gizler; geçmiş, hesap, eşleştirme ve ad koruması değişmez', async () => {
  const f = fixture({ manage_overtime_personnel: true });
  f.data.set('overtimeRequests/history', { rows: [row()], deleted: false });
  f.data.set('overtimeAccountLinks/account', { personIds: ['p1'], userId: 'account' });
  f.data.set('overtimeApprovedRows/history--row1', { row: row() });
  const before = structuredClone([...f.data.entries()]);
  const person = (await f.api.listOvertimePersonnel()).rows.find((p) => p.id === 'p1');
  await f.api.setOvertimePersonDeleted('actor', person, true);
  assert.equal(f.data.get('overtimePersonnel/p1').deleted, true);
  assert.equal(f.data.get('overtimePersonnel/p1').active, false);
  for (const [key, value] of before.filter(([key]) => !key.startsWith('overtimePersonnel/'))) assert.deepEqual(f.data.get(key), value);
  assert.equal(f.writes.some(([kind]) => kind === 'delete'), false);
  const event = f.writes.find(([, key]) => key.startsWith('overtimePersonnelEvents/'));
  assert.equal(event[2].actorId, 'actor'); assert.equal(event[2].action, 'Personel listeden silindi');
  const deleted = (await f.api.listOvertimePersonnel()).rows.find((p) => p.id === 'p1');
  await f.api.setOvertimePersonDeleted('actor', deleted, false);
  assert.equal(f.data.get('overtimePersonnel/p1').deleted, false); assert.equal(f.data.get('overtimePersonnel/p1').active, true);
});
test('ERP hesabından görünen personel silinince tekrar kullanıcı listesinden belirmez; kullanıcı silinmez', async () => {
  const f = fixture({ manage_overtime_personnel: true }), user = structuredClone(f.data.get('users/actor'));
  const person = (await f.api.listOvertimePersonnel()).rows.find((p) => p.id === 'user-actor');
  await f.api.setOvertimePersonDeleted('actor', person, true);
  const rows = (await f.api.listOvertimePersonnel()).rows.filter((p) => p.name === 'Sorumlu');
  assert.equal(rows.length, 1); assert.equal(rows[0].deleted, true); assert.equal(rows.filter((p) => !p.deleted).length, 0);
  assert.deepEqual(f.data.get('users/actor'), user);
  await f.api.setOvertimePersonDeleted('actor', rows[0], false);
  assert.equal(f.data.get('overtimePersonnel/user-actor').active, true);
});
test('aynı isimli eski personel kopyalarının tamamı gizlenir ve pasif olan geri yüklenince pasif kalır', async () => {
  const f = fixture({ manage_overtime_personnel: true });
  f.data.set('overtimePersonnel/alias', { ...f.data.get('overtimePersonnel/p1'), active: false });
  const person = (await f.api.listOvertimePersonnel()).rows.find((p) => p.id === 'alias');
  await f.api.setOvertimePersonDeleted('actor', person, true);
  assert.equal(f.data.get('overtimePersonnel/p1').deleted, true); assert.equal(f.data.get('overtimePersonnel/alias').deleted, true);
  const deleted = (await f.api.listOvertimePersonnel()).rows.find((p) => p.name === person.name);
  await f.api.setOvertimePersonDeleted('actor', deleted, false);
  assert.equal(f.data.get('overtimePersonnel/p1').active, true); assert.equal(f.data.get('overtimePersonnel/alias').active, false);
});
test('personel silme yetkisiz veya eski ekran bilgisiyle yapılmaz', async () => {
  const f = fixture(), person = (await f.api.listOvertimePersonnel()).rows.find((p) => p.id === 'p1');
  await assert.rejects(f.api.setOvertimePersonDeleted('actor', person, true), /yetkiniz/);
  f.data.set('roles/Mühendis', { permissions: { view_overtime: true, manage_overtime_personnel: true } });
  f.data.get('overtimePersonnel/p1').job = 'Değişti';
  await assert.rejects(f.api.setOvertimePersonDeleted('actor', person, true), /Personel değişti/);
  assert.equal(f.writes.length, 0);
});
test('silinen personel düzenleme/importla geri gelmez; yeni mesaiye eklenemez', async () => {
  const f = fixture({ manage_overtime_personnel: true, create_overtime: true });
  const person = (await f.api.listOvertimePersonnel()).rows.find((p) => p.id === 'p1');
  await f.api.setOvertimePersonDeleted('actor', person, true);
  await assert.rejects(f.api.saveOvertimePerson('actor', { ...person, active: true }), /önce.*geri yükleyin/);
  await assert.rejects(f.api.createOvertime('actor', 'new', draft()), /Pasif personel/);
  assert.equal(f.data.has('overtimeRequests/new'), false);
});
test('aynı ad ERP hesabını otomatik bağlamaz; öneri olarak sunar', () => {
  const { uniqueOvertimePersonnel } = load('lib/overtime-personnel.ts');
  const person = { id: 'p1', name: 'Ali Veli', department: 'Kalite', code: '', active: true };
  const account = { ...person, id: 'user-u1', userId: 'u1' };
  const result = uniqueOvertimePersonnel([person], [account]);
  assert.equal(result.length, 1); assert.equal(result[0].userId, undefined);
  assert.deepEqual(result[0].accountCandidates, [{ id: 'u1', name: 'Ali Veli' }]);
  assert.equal(uniqueOvertimePersonnel([{ ...person, userId: 'u1', linkedAt: '2026-11-14T10:00:00Z' }], [account])[0].accountCandidates.length, 0);
});
test('onaylı hesap eşleştirmesi bütün eski personel kimliklerini korur, kullanıcı ve mesailere dokunmaz', async () => {
  const f = fixture({ manage_overtime_personnel: true });
  f.data.set('users/u1', { name: 'Gerçek Personel', role: 'Personel' });
  f.data.set('overtimePersonnel/p2', { ...f.data.get('overtimePersonnel/p1') });
  f.data.set('overtimeRequests/old', { rows: [row()], deleted: false });
  const before = structuredClone(f.data.get('overtimeRequests/old'));
  await f.api.linkOvertimeAccount('actor', 'p1', 'u1');
  assert.equal(f.data.get('overtimePersonnel/p1').userId, 'u1');
  assert.equal(f.data.get('overtimePersonnel/p2').userId, 'u1');
  assert.equal(f.data.get('overtimeAccountLinks/u1').linkedBy, 'actor');
  assert.deepEqual(f.data.get('overtimeRequests/old'), before);
  assert.equal(f.writes.some(([, key]) => /^(users|overtimeRequests|overtimeApprovedRows)\//.test(key)), false);
  const linkedAt = f.data.get('overtimePersonnel/p1').linkedAt;
  await f.api.saveOvertimePerson('actor', { ...f.data.get('overtimePersonnel/p1'), id: 'p1', active: false });
  assert.equal(f.data.get('overtimePersonnel/p1').linkedAt, linkedAt);
  assert.deepEqual(f.data.get('overtimeAccountLinks/u1').personIds, ['p1', 'p2']);
});
test('eşleştirme yetkisiz, farklı isimli veya başka hesaba bağlıysa yazmaz', async () => {
  const f = fixture(); f.data.set('users/u1', { name: 'Gerçek Personel', role: 'Personel' });
  await assert.rejects(f.api.linkOvertimeAccount('actor', 'p1', 'u1'), /yetkiniz/);
  f.data.set('roles/Mühendis', { permissions: { view_overtime: true, manage_overtime_personnel: true } });
  f.data.set('users/u1', { name: 'Farklı Kişi', role: 'Personel' });
  await assert.rejects(f.api.linkOvertimeAccount('actor', 'p1', 'u1'), /önerisi değişti/);
  f.data.set('users/u1', { name: 'Gerçek Personel', role: 'Personel' });
  f.data.set('overtimeAccountLinks/u1', { personId: 'başka' });
  await assert.rejects(f.api.linkOvertimeAccount('actor', 'p1', 'u1'), /başka bir personele/);
  assert.equal(f.writes.length, 0);
});
test('normal personel düzenleme eşleştirme onayı yerine geçmez', async () => {
  const f = fixture({ manage_overtime_personnel: true });
  await f.api.saveOvertimePerson('actor', { ...f.data.get('overtimePersonnel/p1'), id: 'p1', userId: 'izinsiz' });
  assert.equal(f.data.get('overtimePersonnel/p1').userId, undefined);
});
test('kendi mesai filtresi adla değil kimlikle çalışır; başkasının satırlarını ve silinenleri çıkarır', () => {
  const { ownOvertimeRecords, validateOwnOvertimeRange } = load('lib/overtime-own.ts');
  const records = [{ id: 'mixed', rows: [row(), row({ id: 'r2', personId: 'p2', name: 'Hesapsız Personel' })], history: ['private'], deleted: false }, { id: 'deleted', rows: [row()], deleted: true }];
  const before = structuredClone(records);
  const result = ownOvertimeRecords(records, new Set(['p1']), '2026-11-01', '2026-11-30');
  assert.equal(result.length, 1); assert.equal(result[0].rows.length, 1); assert.equal(result[0].rows[0].personId, 'p1');
  assert.equal(result[0].history, undefined); assert.deepEqual(records, before);
  assert.equal(ownOvertimeRecords(records, new Set(['user-other']), '2026-11-01', '2026-11-30').length, 0);
  for (const range of [['2026-02-30', '2026-03-01'], ['2026-11-30', '2026-11-01'], ['2025-01-01', '2026-11-01']]) assert.throws(() => validateOwnOvertimeRange(...range));
});
test('mesai personel satırı seçip kaldırır; kutucuğa tıklama iki kez seçim yapmaz ve kayıt sırasında kilitlenir', () => {
  const file = path.join(root, 'app/(dashboard)/mesailer/mesailer-workspace.tsx');
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let handler;
  function visit(node) {
    if (ts.isJsxAttribute(node) && node.name.getText(source) === 'onClick' && node.initializer && ts.isJsxExpression(node.initializer) && node.initializer.expression?.getText(source).replace(/\s+/g, '').includes('selectPerson(person,!rows.some')) handler = node.initializer.expression.getText(source);
    ts.forEachChild(node, visit);
  }
  visit(source); assert.ok(handler);
  const js = ts.transpileModule(`const handler = ${handler};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const person = { id: 'p1' }, calls = [];
  const run = (busy, rows, input) => new Function('busy', 'rows', 'person', 'selectPerson', `${js}; return handler;`)(busy, rows, person, (...args) => calls.push(args))({ target: { closest: () => input } });
  run(false, [], null); assert.deepEqual(calls.pop(), [person, true]);
  run(false, [{ personId: 'p1' }], null); assert.deepEqual(calls.pop(), [person, false]);
  run(false, [], {}); run(true, [], null); assert.equal(calls.length, 0);
});
const row = (extra = {}) => ({ id: 'row1', personId: 'p1', name: 'Hesapsız Personel', department: 'Kalite', code: '101', date: '2026-11-13', start: '16:00', end: '20:00', endDate: '2026-11-13', breakMinutes: 0, note: '', decision: 'pending', decisionNote: '', reviewedBy: '', reviewedAt: '', actualMinutes: null, ...extra });
const draft = (extra = {}) => ({ department: 'Kalite Kontrol', reason: 'Kontrol', rows: [row()], ...extra });
test('yeni tam çalışma saatlerinde normal sekiz saat ve mola düşülür; gece ve eski kayıtlar korunur',()=>{
  assert.equal(logic.overtimeMinutes(row({start:'08:00',end:'20:00',regularMinutes:480,breakMinutes:30})),210);
  assert.equal(logic.overtimeMinutes(row({start:'20:00',end:'08:00',endDate:'2026-11-14',regularMinutes:480,breakMinutes:30})),210);
  assert.equal(logic.overtimeMinutes(row({start:'08:00',end:'20:00',regularMinutes:480,breakMinutes:0})),240);
  assert.equal(logic.overtimeMinutes(row({start:'08:00',end:'16:00',regularMinutes:480,breakMinutes:30})),0);
  assert.equal(logic.overtimeMinutes(row({start:'08:00',end:'20:00',breakMinutes:30})),690);
  for(const regularMinutes of[-1,1441,1.5,NaN])assert.throws(()=>logic.overtimeMinutes(row({regularMinutes})),/Normal çalışma/);
});
test('günlük sıra numarası transaction içinde tekilleşir; ağ tekrarı sayacı artırmaz',async()=>{
  const f=fixture({create_overtime:true});await f.api.createOvertime('actor','r1',draft());
  await f.api.createOvertime('actor','r2',draft({rows:[row({start:'20:00',end:'23:00'})]}));
  assert.match(f.data.get('overtimeRequests/r1').number,/^MS-\d{8}-01$/);assert.match(f.data.get('overtimeRequests/r2').number,/^MS-\d{8}-02$/);
  await f.api.createOvertime('actor','r1',draft());assert.equal([...f.data].find(([key])=>key.startsWith('overtimeNumberCounters/'))[1].value,2);
});
test('kısım personelden güvenilir anlık görüntüye, onaylı kayda ve kişisel hesaba taşınır',async()=>{
  const f=fixture({create_overtime:true,approve_overtime:true});f.data.get('overtimePersonnel/p1').section='Paketleme';
  await f.api.createOvertime('actor','r1',draft({rows:[row({section:'Yanlış',start:'08:00',end:'20:00',regularMinutes:480,breakMinutes:30})]}));
  const saved=f.data.get('overtimeRequests/r1');assert.equal(saved.rows[0].section,'Paketleme');assert.equal(saved.rows[0].regularMinutes,480);
  await f.api.changeOvertime('actor',{id:'r1',revision:1},{kind:'review',ids:['row1'],decision:'approved',note:''});
  assert.equal(logic.overtimeMinutes(f.data.get('overtimeApprovedRows/r1--row1').row),210);
  const own=load('lib/overtime-own.ts').ownOvertimeRecords([{...f.data.get('overtimeRequests/r1'),id:'r1'}],new Set(['p1']),'2026-11-01','2026-11-30');
  assert.equal(own[0].rows[0].section,'Paketleme');assert.equal(logic.overtimeMinutes(own[0].rows[0]),210);
});
test('personel kısım değişikliği ayrı saklanır; eski ekran güncel kısmı ezemez',async()=>{
  const f=fixture({manage_overtime_personnel:true});const expected={...f.data.get('overtimePersonnel/p1'),id:'p1'};
  await f.api.saveOvertimePerson('actor',{...expected,section:'Dolum'},expected);assert.equal(f.data.get('overtimePersonnel/p1').section,'Dolum');
  await assert.rejects(f.api.saveOvertimePerson('actor',{...expected,section:'Paketleme'},expected),/ekran açıldıktan sonra değişti/);
});
test('eski ve yeni personel dosyaları uyumludur; kısım önizlemede korunur',()=>{
  const parser=load('lib/overtime-personnel-import.ts');const newRows=parser.parseOvertimePersonnel([['Ad Soyad','Hat/Departman','Kısım','Görev'],['Ayşe Demir','9mm','Paketleme','Operatör']]);
  assert.equal(newRows.rows[0].section,'Paketleme');assert.equal(newRows.rows[0].department,'9mm');assert.equal(newRows.rows[0].job,'Operatör');
  const old=parser.parseOvertimePersonnel([['Ad Soyad','Birim','Görev'],['Ali Veli','Kalite','Teknisyen']]);assert.equal(old.rows[0].section,'');
});
test('kısım filtreleri seçilen hatta göre daralır; sıralama hat, kısım ve ad soyada göredir',()=>{
  const p=load('lib/overtime-personnel.ts');const people=[{name:'Zeki',department:'9mm',section:'Paketleme',active:true},{name:'Ali',department:'9mm',section:'Dolum',active:true},{name:'Ayşe',department:'5.56',section:'Optik',active:true},{name:'Eski',department:'9mm',section:'Pasif',active:false}];
  assert.deepEqual(p.activeOvertimeSections(people,'9mm'),['Dolum','Paketleme']);assert.deepEqual(p.activeOvertimeSections(people,'5.56'),['Optik']);
  assert.deepEqual([...people.slice(0,3)].sort(p.compareOvertimePersonnel).map(item=>item.name),['Ayşe','Ali','Zeki']);
});
test('ortak PDF düzeni yirmi kişiyi tek sayfaya, yirmi bir kişiyi iki sayfaya koyar',()=>{
  const assets={font:fs.readFileSync(path.join(root,'../public/fonts/NotoSans-Regular.ttf')).toString('base64'),logo:fs.readFileSync(path.join(root,'../public/MEDEF_LOGO.png')).toString('base64')};
  const {buildOvertimePdf}=load('lib/overtime-pdf.ts');const input={...draft(),id:'test',number:'MS-20261117-01',revision:1,startDate:'2026-11-17',endDate:'2026-11-17',createdByName:'Hazırlayan',rows:Array.from({length:20},(_,i)=>row({id:'r'+i,personId:'p'+i,name:'Personel '+i,section:'Paketleme',job:'Operatör',start:'08:00',end:'20:00',breakMinutes:30,regularMinutes:480,decision:'approved',reviewedBy:'Direktör',reviewedAt:'2026-11-17T15:00:00Z'}))};
  const before=structuredClone(input);assert.equal(buildOvertimePdf(input,assets).getNumberOfPages(),1);assert.equal(buildOvertimePdf({...input,rows:[...input.rows,{...input.rows[0],id:'extra',personId:'extra'}]},assets).getNumberOfPages(),2);assert.deepEqual(input,before);
  const report=load('lib/overtime-report.ts');assert.equal(report.overtimeReportPages(input).length,1);assert.doesNotMatch(report.overtimeReportPages(input)[0], /Kısım|Mola/);
  assert.match(report.overtimeReportPages(input)[0], /Onaylayan[\s\S]+Direktör/);
  const night = { ...input.rows[0], name: 'Gece Mesaisi', start: '20:00', end: '08:00', endDate: logic.nextOvertimeDay(input.rows[0].date) };
  const withNight = { ...input, rows: [night, ...input.rows.slice(1)] };
  const nightPrint = report.overtimeReportPages(withNight)[0];
  assert.match(nightPrint, /20:00 - 08:00<\/span><\/td><td><span>3 sa 30 dk/);
  assert.doesNotMatch(nightPrint, /\+1/);
  assert.equal(logic.overtimeMinutes(night), 210);
  const pdf = buildOvertimePdf(withNight, assets); assert.ok(pdf.internal.pageSize.getWidth() < pdf.internal.pageSize.getHeight());
  assert.match(report.overtimeReportHtml(report.overtimeReportPages(input)), /A4 portrait/);
  if (process.env.OVERTIME_PDF_SAMPLE_PATH) fs.writeFileSync(process.env.OVERTIME_PDF_SAMPLE_PATH, Buffer.from(pdf.output('arraybuffer')));
});
test('mesai süresi, yarım saat mola ve ertesi güne geçen saatler doğru hesaplanır', () => {
  assert.equal(logic.overtimeMinutes(row()), 240);
  assert.equal(logic.overtimeMinutes(row({ breakMinutes: 30 })), 210);
  assert.equal(logic.overtimeMinutes(row({ start: '20:00', end: '08:00', endDate: '2026-11-14' })), 720);
  assert.equal(logic.nextOvertimeDay('2026-12-31'), '2027-01-01');
  assert.equal(logic.overtimeDuration(390), '6 sa 30 dk');
  assert.equal(logic.overtimeToday(new Date('2026-11-12T23:30:00Z')), '2026-11-13');
});
test('geçersiz tarihler, eksi mola, aynı saat, 24 saat üstü ve kesirli mola reddedilir', () => {
  for (const patch of [{ date: '2026-02-30' }, { start: '24:00' }, { end: '16:00' }, { breakMinutes: -1 }, { breakMinutes: 240 }, { breakMinutes: 1.2 }, { endDate: '2026-11-15' }]) assert.throws(() => logic.overtimeMinutes(row(patch)));
});
test('yeni/düzenlenen talepler dışarıdan taşınan onay ve gerçekleşeni sıfırlar; girdi değişmez', () => {
  const input = draft({ rows: [row({ decision: 'approved', reviewedBy: 'Sahte', actualMinutes: 500, injected: 'no' })] });
  const clean = logic.validateOvertimeDraft(input);
  assert.equal(clean.rows[0].decision, 'pending'); assert.equal(clean.rows[0].reviewedBy, ''); assert.equal(clean.rows[0].actualMinutes, null);
  assert.equal(clean.rows[0].injected, undefined); assert.equal(input.rows[0].reviewedBy, 'Sahte');
});
test('tek talepte çakışma ve aynı satır kimliği reddedilir, farklı gün/kişiler kabul edilir', () => {
  assert.throws(() => logic.validateOvertimeDraft(draft({ rows: [row(), row({ id: 'row2', start: '18:00' })] })), /çakışan/);
  assert.throws(() => logic.validateOvertimeDraft(draft({ rows: [row(), row()] })), /satır/);
  assert.equal(logic.validateOvertimeDraft(draft({ rows: [row(), row({ id: 'row2', personId: 'p2' })] })).rows.length, 2);
  assert.equal(logic.validateOvertimeDraft(draft({ rows: [row(), row({ id: 'row2', date: '2026-11-14', endDate: '2026-11-14' })] })).rows.length, 2);
});
test('kısmi onay, red gerekçesi ve onaylı satırı yeniden onaylama koruması', () => {
  const rows = [row(), row({ id: 'row2', personId: 'p2' })];
  let updated = logic.decideOvertimeRows(rows, ['row1'], 'approved', '', 'Direktör', 'now');
  assert.equal(logic.overtimeStatus(updated), 'pending'); assert.equal(updated[0].reviewedBy, 'Direktör');
  assert.equal(logic.decideOvertimeRows(updated, ['row2'], 'rejected', ' ', 'D', 'now')[1].decisionNote, '');
  assert.throws(() => logic.decideOvertimeRows(updated, ['row2'], 'rejected', 'x'.repeat(1001), 'D', 'now'), /1.000/);
  updated = logic.decideOvertimeRows(updated, ['row2'], 'rejected', 'Gerek yok', 'D', 'now');
  assert.equal(logic.overtimeStatus(updated), 'partial');
  assert.throws(() => logic.decideOvertimeRows(updated, ['row1'], 'approved', '', 'D', 'now'), /bekleyen/);
  assert.equal(rows[0].decision, 'pending');
});
test('gerçekleşen mesai onaylı satıra yazılır; gelmeyen 0, girilmemiş null ayrı tutulur', () => {
  assert.throws(() => logic.actualOvertimeRows([row()], { row1: 10 }), /onaylı/);
  const approved = row({ decision: 'approved' });
  assert.equal(logic.overtimeStatus([approved]), 'approved');
  assert.equal(logic.overtimeStatus(logic.actualOvertimeRows([approved], { row1: 0 })), 'completed');
  assert.equal(logic.overtimeStatus(logic.actualOvertimeRows([approved], { row1: null })), 'approved');
  for (const value of [-1, 1441, 3.2, NaN]) assert.throws(() => logic.actualOvertimeRows([approved], { row1: value }));
});

function fixture(permissions = {}, readDelay = 0) {
  const data = new Map(Object.entries({ 'users/actor': { name: 'Sorumlu', role: 'Mühendis', customPermissions: {} }, 'roles/Mühendis': { permissions: { view_overtime: true, ...permissions } }, 'overtimePersonnel/p1': { name: 'Gerçek Personel', department: 'Kalite', code: '101', active: true } }));
  let serial = 0, writes = [], reads = [], queries = [], inFlight = 0, peak = 0;
  const doc = (...args) => { const parts = args[0] === 'db' ? args.slice(1) : args; return parts.map(x => typeof x === 'object' ? x.path : x).concat(parts.length === 1 && typeof parts[0] === 'object' ? [`id${++serial}`] : []).join('/'); };
  const sdk = {
    collection: (...args) => ({ path: args.filter(x => x !== 'db').join('/') }),
    doc, query: (...args) => { queries.push(args); return args; }, where: (...args) => ['where', ...args], orderBy: (...args) => ['orderBy', ...args], startAfter: (...args) => ['startAfter', ...args], limit: n => ['limit', n],
    getDocs: async args => {const prefix=args[0].path+'/';const docs=[...data.entries()].filter(([key])=>key.startsWith(prefix)&&!key.slice(prefix.length).includes('/')).map(([key,value])=>({id:key.slice(prefix.length),data:()=>structuredClone(value)}));return {docs,size:docs.length};},
    runTransaction: async (_, fn) => {
      const pending = [];
      const result = await fn({ get: async key => {
        assert.equal(pending.length, 0, 'transaction reads precede writes'); reads.push(key);
        if (readDelay) {
          peak = Math.max(peak, ++inFlight);
          await new Promise(resolve => setTimeout(resolve, readDelay));
          inFlight--;
        }
        return { exists: () => data.has(key), data: () => structuredClone(data.get(key)) };
      }, set: (key, value) => pending.push(['set', key, value]), update: (key, value) => pending.push(['update', key, value]), delete: key=>pending.push(['delete',key]) });
      for (const [kind, key, value] of pending) { writes.push([kind, key, structuredClone(value)]); if(kind==='delete')data.delete(key);else data.set(key, kind === 'update' ? { ...data.get(key), ...value } : value); }
      return result;
    },
  };
  const api = load('lib/overtime-repository.ts', { 'firebase/firestore': sdk, '@/lib/firebase/config': { db: 'db' }, './workflow-notification-client': { prepareWorkflowNotification: async () => ({ eventId: 'notice-test', write() {}, dispatch() {} }) } });
  return { api, data, writes, reads, queries, get peakReads() { return peak; } };
}
test('mesai onayı kişi bazında geri alınır, rapordan düşer, diğer kararlar ve geçmiş korunur', async () => {
  const f=fixture({create_overtime:true,approve_overtime:true});
  f.data.set('overtimePersonnel/p2',{name:'Diğer kişi',department:'Kalite',code:'',active:true});
  await f.api.createOvertime('actor','undo-approve',draft({rows:[row(),row({id:'row2',personId:'p2'})]}));
  await f.api.changeOvertime('actor',{id:'undo-approve',revision:1},{kind:'review',ids:['row1','row2'],decision:'approved',note:'Uygun'});
  const request=f.data.get('overtimeRequests/undo-approve');
  const other=structuredClone(request.rows[1]), slots=structuredClone(f.data.get('overtimeSlots/p1--2026-11-13'));
  await f.api.changeOvertime('actor',{id:'undo-approve',revision:2},{kind:'undo_decision',id:'row1'});
  const saved=f.data.get('overtimeRequests/undo-approve');
  assert.equal(saved.rows[0].decision,'pending');
  assert.equal(saved.rows[0].reviewedBy,'');
  assert.deepEqual(saved.rows[1],other);
  assert.deepEqual(f.data.get('overtimeSlots/p1--2026-11-13'),slots);
  assert(!f.data.has('overtimeApprovedRows/undo-approve--row1'));
  assert(f.data.has('overtimeApprovedRows/undo-approve--row2'));
  assert.equal(f.writes.at(-1)[2].action,'Mesai onayı geri alındı');
  assert.equal(f.writes.at(-1)[2].previousDecision.decisionNote,'Uygun');
  await assert.rejects(f.api.changeOvertime('actor',{id:'undo-approve',revision:2},{kind:'undo_decision',id:'row2'}),/başka bir kişi/);
  saved.rows[1].actualMinutes=0;
  await assert.rejects(f.api.changeOvertime('actor',{id:'undo-approve',revision:3},{kind:'undo_decision',id:'row2'}),/Gerçekleşen/);
});
test('gerekçesiz red yapılır; çakışan saatlerde red geri alınamaz ve yetkisiz kullanıcı engellenir', async () => {
  const f=fixture({create_overtime:true,approve_overtime:true,delete_overtime:true});
  await f.api.createOvertime('actor','undo-red',draft());
  await f.api.changeOvertime('actor',{id:'undo-red',revision:1},{kind:'review',ids:['row1'],decision:'rejected',note:''});
  assert.equal(f.data.get('overtimeRequests/undo-red').rows[0].decisionNote,'');
  await f.api.createOvertime('actor','other',draft());
  const undo={kind:'undo_decision',id:'row1'};
  const count=f.writes.length;
  await assert.rejects(f.api.changeOvertime('actor',{id:'undo-red',revision:2},undo),/başka bir mesai talebi/);
  assert.equal(f.writes.length,count);
  await f.api.changeOvertime('actor',{id:'other',revision:1},{kind:'delete'});
  f.data.get('users/actor').customPermissions.approve_overtime=false;
  await assert.rejects(f.api.changeOvertime('actor',{id:'undo-red',revision:2},undo),/yetkiniz/);
  f.data.get('users/actor').customPermissions.approve_overtime=true;
  await f.api.changeOvertime('actor',{id:'undo-red',revision:2},undo);
  assert.equal(f.data.get('overtimeRequests/undo-red').rows[0].decision,'pending');
  assert.equal(f.data.get('overtimeSlots/p1--2026-11-13').slots[0].requestId,'undo-red');
  assert.equal(f.writes.at(-1)[2].action,'Mesai reddi geri alındı');
});
test('20 gece mesaisi paralel okunur; onayda slot yazılmaz, kısmi red yalnız ilgili günleri boşaltır', async () => {
  const f = fixture({create_overtime:true, approve_overtime:true}, 2);
  const rows=Array.from({length:20},(_,i)=>row({id:'row'+i, personId:'p'+(i+1), start:'20:00',end:'08:00',endDate:'2026-11-14',regularMinutes:480,breakMinutes:30}));
  for (const {personId} of rows) f.data.set('overtimePersonnel/'+personId, {name:personId,department:'Kalite',code:'',active:true});
  await f.api.createOvertime('actor','night',draft({rows}));
  assert.equal(f.reads.filter(id=>id.startsWith('overtimePersonnel/')).length,20);
  assert.equal(f.peakReads,12);
  const beforeSlots=structuredClone([...f.data].filter(([key])=>key.startsWith('overtimeSlots/')));
  assert.equal(beforeSlots.length,40);
  f.writes.length=0;
  await f.api.changeOvertime('actor',{id:'night',revision:1},{kind:'review',ids:rows.slice(1).map(r=>r.id),decision:'approved',note:''});
  assert.equal(f.writes.filter(([,key])=>key.startsWith('overtimeSlots/')).length,0);
  assert.equal(f.writes.filter(([,key])=>key.startsWith('overtimeApprovedRows/')).length,19);
  assert.deepEqual([...f.data].filter(([key])=>key.startsWith('overtimeSlots/')),beforeSlots);
  f.writes.length=0;
  await f.api.changeOvertime('actor',{id:'night',revision:2},{kind:'review',ids:[rows[0].id],decision:'rejected',note:'İptal'});
  assert.deepEqual(f.writes.filter(([,key])=>key.startsWith('overtimeSlots/')).map(([,key])=>key).sort(),['overtimeSlots/p1--2026-11-13','overtimeSlots/p1--2026-11-14']);
  assert.equal(f.data.get('overtimeRequests/night').rows.filter(row=>row.decision==='approved').length,19);
  assert.equal(f.data.get('overtimeSlots/p1--2026-11-14').slots.length,0);
  assert.equal(f.data.get('overtimeSlots/p2--2026-11-14').slots.length,1);
});
test('sonradan eşleşen kimlikler çakışırsa onay hâlâ engellenir; bir kayıt reddedilince diğeri onaylanabilir', async () => {
  const f=fixture({create_overtime:true,approve_overtime:true});
  f.data.set('overtimePersonnel/p2',{...f.data.get('overtimePersonnel/p1')});
  await f.api.createOvertime('actor','first',draft());
  await f.api.createOvertime('actor','second',draft({rows:[row({personId:'p2'})]}));
  for (const id of ['p1','p2']) f.data.get('overtimePersonnel/'+id).userId='erp-id';
  f.data.set('overtimeAccountLinks/erp-id',{personIds:['p1','p2']});
  const approve={kind:'review',ids:['row1'],decision:'approved',note:''};
  const count=f.writes.length;
  await assert.rejects(f.api.changeOvertime('actor',{id:'first',revision:1},approve),/başka bir mesai talebi/);
  assert.equal(f.writes.length,count);
  await f.api.changeOvertime('actor',{id:'second',revision:1},{...approve,decision:'rejected',note:'Çakışma'});
  await f.api.changeOvertime('actor',{id:'first',revision:1},approve);
  assert.equal(f.data.get('overtimeRequests/first').rows[0].decision,'approved');
  assert.deepEqual(f.data.get('overtimeSlots/p2--2026-11-13').slots.map(slot=>slot.requestId),['first']);
});
test('oluşturma yetkisi yokken işlem reddedilir; rol adı tek başına onay vermez', async () => {
  const f = fixture(); await assert.rejects(f.api.createOvertime('actor', 'r1', draft()), /yetkiniz/); assert.equal(f.writes.length, 0);
  f.data.get('users/actor').role = 'ÜRETİM DİREKTÖRÜ';
  f.data.set('roles/ÜRETİM DİREKTÖRÜ', { permissions: { view_overtime: true } });
  await assert.rejects(f.api.changeOvertime('actor', { id: 'r1', revision: 1 }, { kind: 'review', ids: ['row1'], decision: 'approved', note: '' }), /yetkiniz/);
});
test('hesapsız personel talebi kendi kimliğiyle kaydolur; tekrar gönderim ikinci kayıt oluşturmaz', async () => {
  const f = fixture({ create_overtime: true });
  await f.api.createOvertime('actor', 'r1', draft());
  assert.equal(f.data.get('overtimeRequests/r1').rows[0].name, 'Gerçek Personel');
  assert.equal(f.data.get('overtimeRequests/r1').rows[0].actualMinutes, null);
  assert.equal(f.writes.some(([, key]) => key.startsWith('users/')), false);
  const count = f.writes.length; await f.api.createOvertime('actor', 'r1', draft()); assert.equal(f.writes.length, count);
});
test('üretim direktörü açık yetkiyle onaylar; kişisel false rol yetkisini geçersiz kılar', async () => {
  const f = fixture({ create_overtime: true, approve_overtime: true });
  await f.api.createOvertime('actor', 'r1', draft());
  f.data.get('users/actor').role = 'ÜRETİM DİREKTÖRÜ';
  f.data.set('roles/ÜRETİM DİREKTÖRÜ', { permissions: { view_overtime: true, approve_overtime: true } });
  await f.api.changeOvertime('actor', { id: 'r1', revision: 1 }, { kind: 'review', ids: ['row1'], decision: 'approved', note: 'Uygun' });
  assert.equal(f.data.get('overtimeRequests/r1').rows[0].decision, 'approved');
  assert.equal(f.data.get('overtimeRequests/r1').revision, 2);
  f.data.get('users/actor').customPermissions.approve_overtime = false;
  await assert.rejects(f.api.changeOvertime('actor', { id: 'r1', revision: 2 }, { kind: 'review', ids: ['row1'], decision: 'approved', note: '' }), /yetkiniz/);
});
test('eski revizyon silme/onay/düzenleme yapamaz; hiçbir yazma oluşmaz', async () => {
  const f = fixture({ create_overtime: true, edit_overtime: true, approve_overtime: true, delete_overtime: true });
  await f.api.createOvertime('actor', 'r1', draft()); f.data.get('overtimeRequests/r1').revision = 2;
  const count = f.writes.length;
  for (const change of [{ kind: 'delete' }, { kind: 'edit', draft: draft() }, { kind: 'review', ids: ['row1'], decision: 'approved', note: '' }]) await assert.rejects(f.api.changeOvertime('actor', { id: 'r1', revision: 1 }, change), /başka bir kişi/);
  assert.equal(f.writes.length, count);
});
test('onaylanmış mesai admin dahil düzenlenemez; normal silme yetkisi onaylı kayıt için yeterli değildir', async () => {
  const f = fixture({ create_overtime: true, edit_overtime: true, approve_overtime: true, delete_overtime: true });
  await f.api.createOvertime('actor', 'r1', draft());
  await f.api.changeOvertime('actor', { id: 'r1', revision: 1 }, { kind: 'review', ids: ['row1'], decision: 'approved', note: '' });
  assert.equal(f.data.get('overtimeApprovedRows/r1--row1').row.decision, 'approved');
  const count = f.writes.length;
  await assert.rejects(f.api.changeOvertime('actor', { id: 'r1', revision: 2 }, { kind: 'delete' }), /Onaylanmış/);
  f.data.get('users/actor').role = 'Admin';
  await assert.rejects(f.api.changeOvertime('actor', { id: 'r1', revision: 2 }, { kind: 'edit', draft: draft({ reason: 'Yeni gerekçe' }) }), /Onaylanmış/);
  assert.equal(f.writes.length, count);
});
test('silme fiziki kayıt/geçmişi kaldırmaz, soft-delete ve denetim kaydı atomiktir', async () => {
  const f = fixture({ create_overtime: true, delete_overtime: true }); await f.api.createOvertime('actor', 'r1', draft());
  await f.api.changeOvertime('actor', { id: 'r1', revision: 1 }, { kind: 'delete' });
  assert.equal(f.data.get('overtimeRequests/r1').deleted, true); assert.equal(f.data.get('overtimeRequests/r1').rows.length, 1);
  assert.equal(f.writes.at(-1)[2].action, 'Talep silindi');
});
test('personel oluşturmak kullanıcı hesabı üretmez, eski mesaiyi değiştirmez', async () => {
  const f = fixture({ manage_overtime_personnel: true });
  await f.api.saveOvertimePerson('actor', { id: '', name: ' Yeni Personel ', department: 'Kalite', code: '10', active: true });
  assert.equal(f.writes.length, 2); assert.match(f.writes[0][1], /^overtimePersonnel\//); assert.equal(f.writes[0][2].name, 'Yeni Personel');
});
test('liste sorgusu tarih aralıklı, en fazla 50 kayıt ve imleçli; sayfa global dinleyici açmaz', async () => {
  const f = fixture(); await f.api.listOvertime('2026-11-01', '2026-11-13', 'cursor');
  assert.deepEqual(f.queries[0].slice(1), [['where', 'createdAt', '>=', '2026-10-31T22:00:00.000Z'], ['where', 'createdAt', '<', '2026-11-13T22:00:00.000Z'], ['orderBy', 'createdAt', 'desc'], ['startAfter', 'cursor'], ['limit', 50]]);
  await assert.rejects(f.api.listOvertime('2026-11-20', '2026-11-01'), /Tarih/);
  const page = fs.readFileSync(path.join(root, 'app/(dashboard)/mesailer/mesailer-workspace.tsx'), 'utf8');
  assert.doesNotMatch(page, /onSnapshot|fetchUsers|saveNotificationPreferences/);
  assert.match(page, /lg:grid-cols-/); assert.match(page, /max-h-\[380px\]/); assert.match(page, /lock\.current/);
  assert.match(page, /breakMinutes:\s*30/); assert.doesNotMatch(page, /Mola \(30 dk\)|Kişiye özel açıklama/);
});
test('Mesailer menüsü ve tüm ayrıntılı yetkiler yetki yönetiminde ayrı gruptadır', () => {
  const { permissionGroups } = load('lib/permissions.ts');
  assert.deepEqual(permissionGroups.overtime.permissions.map(p => p.id), ['view_overtime', 'view_overtime_reports', 'view_own_overtime', 'create_overtime', 'edit_overtime', 'delete_overtime', 'delete_approved_overtime', 'approve_overtime', 'manage_overtime_personnel', 'purge_overtime_personnel', 'export_overtime', 'manage_overtime_email', 'send_overtime_email']);
  assert.match(fs.readFileSync(path.join(root, 'components/main-nav.tsx'), 'utf8'), /href: "\/mesailer",[\s\S]*?permission: 'view_overtime'/);
});
test('yalnız onay yetkisi rapor sekmesini açmaz; rapor izni, çıktı ve e-posta ayrı tutulur',()=>{
  const { canViewOvertimeReports }=load('lib/overtime-access.ts');
  const has=(...granted)=>permission=>granted.includes(permission);
  assert.equal(canViewOvertimeReports(has('view_overtime','approve_overtime')),false);
  assert.equal(canViewOvertimeReports(has('view_overtime','manage_overtime_email')),false);
  assert.equal(canViewOvertimeReports(has('view_overtime_reports')),false);
  for (const permission of ['view_overtime_reports','export_overtime','send_overtime_email'])
    assert.equal(canViewOvertimeReports(has('view_overtime',permission)),true);
});
test('farklı taleplerde aynı personelin çakışan saati engellenir; red/silme rezervasyonu serbest bırakır',async()=>{
  const f=fixture({create_overtime:true,approve_overtime:true,delete_overtime:true});await f.api.createOvertime('actor','r1',draft());
  await assert.rejects(f.api.createOvertime('actor','r2',draft()),/başka bir mesai/);
  await f.api.changeOvertime('actor',{id:'r1',revision:1},{kind:'review',ids:['row1'],decision:'rejected',note:'İptal'});
  await f.api.createOvertime('actor','r2',draft());assert.equal(f.data.get('overtimeRequests/r2').rows.length,1);
  await f.api.changeOvertime('actor',{id:'r2',revision:1},{kind:'delete'});await f.api.createOvertime('actor','r3',draft());
});
test('gece mesaisi ertesi günkü taleple de çakışır; bitiş saatinde başlayan mesai kabul edilir',async()=>{
  const f=fixture({create_overtime:true});await f.api.createOvertime('actor','r1',draft({rows:[row({start:'20:00',end:'08:00',endDate:'2026-11-14'})]}));
  await assert.rejects(f.api.createOvertime('actor','r2',draft({rows:[row({date:'2026-11-14',start:'07:00',end:'10:00',endDate:'2026-11-14'})]})),/başka bir mesai/);
  await f.api.createOvertime('actor','r3',draft({rows:[row({date:'2026-11-14',start:'08:00',end:'10:00',endDate:'2026-11-14'})]}));
});
test('isim listesi önizlemesi Türkçe başlıkları eşler; tekrarlar atlanır ve özgün veriler değişmez',()=>{
  const parser=load('lib/overtime-personnel-import.ts');const source=[['Sicil No','Ad Soyad','Birim','Görev'],['001','Ali Veli','Kalite','Teknisyen'],['001','Ali Veli','Kalite','Teknisyen'],['','Ayşe Demir','Üretim','Operatör']];
  const result=parser.parseOvertimePersonnel(source);assert.equal(result.rows.length,2);assert.equal(result.rows[0].code,'');assert.equal(result.rows[0].job,'Teknisyen');assert.equal(result.warnings.length,1);assert.equal(source.length,4);
  assert.throws(()=>parser.parseOvertimePersonnel([['Yanlış'],['Ali']]));
});
test('aylık onay raporu tarih indeksinden en fazla100 satır alır; kaynak talebin başlangıcına bağlı değildir',async()=>{const f=fixture();await f.api.listApprovedOvertime('2026-11-01','2026-11-30');assert.equal(f.queries[0][0].path,'overtimeApprovedRows');assert.deepEqual(f.queries[0].at(-1),['limit',100]);});
test('personel importu tekrar denenirse çoğalmaz; hesapsız listede görev bilgisi korunur',async()=>{const f=fixture({manage_overtime_personnel:true});const people=[{id:'',name:'Yeni Personel',department:'Kalite',job:'Teknisyen',code:'002',active:true}];assert.equal(await f.api.importOvertimePersonnel('actor',people),1);assert.equal(await f.api.importOvertimePersonnel('actor',people),0);const item=[...f.data.entries()].find(([key])=>key.startsWith('overtimePersonnel/named-'));assert.equal(item[1].job,'Teknisyen');assert.equal(f.writes.some(([,key])=>key.startsWith('users/')),false);});
test('PDF / çıktı sayfaları tüm personeli korur, Türkçe ve özel karakterler güvenli yazılır',()=>{
  const report=load('lib/overtime-report.ts');const record={...draft(),id:'r',number:'MS-1',revision:1,startDate:'2026-11-13',endDate:'2026-11-13',createdBy:'a',createdByName:'Hazırlayan',createdAt:'2026-11-13T10:00:00Z',updatedAt:'',deleted:false,reason:'<script>alert(1)</script>',rows:Array.from({length:30},(_,i)=>row({id:`r${i}`,personId:`p${i}`,name:`Personel ${i}`,job:'Teknisyen',decision:'approved',reviewedBy:'Direktör',reviewedAt:'2026-11-13T10:00:00Z'}))};
  const pages=report.overtimeReportPages(record);assert.equal(pages.length,2);const html=pages.join('');assert.ok(html.includes('Personel 29'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));assert.ok(!html.includes('Teknisyen'));assert.ok(!html.includes('Fiili:'));assert.equal(report.overtimeReportPages(record,'p5').length,1);assert.ok(report.overtimeReportPages(record,'p5')[0].includes('Personel 5'));
});
test('aynı isim farklı birim ve eski sicille de ikinci kez oluşturulamaz',async()=>{
  const f=fixture({manage_overtime_personnel:true});const person={id:'',name:'Çağrı IŞIK',department:'Kalite',job:'Teknisyen',code:'',active:true};
  await f.api.saveOvertimePerson('actor',person);const count=f.writes.length;
  await assert.rejects(f.api.saveOvertimePerson('actor',{...person,name:'  CAGRI ISIK ',department:'Üretim',code:'different'}),/zaten kayıtlı/);assert.equal(f.writes.length,count);
});
test('normal kullanıcıyı mesai listesinden çıkarmak kullanıcı kaydına dokunmaz ve geri getirmez',async()=>{
  const f=fixture({manage_overtime_personnel:true});const before=structuredClone(f.data.get('users/actor'));
  await f.api.saveOvertimePerson('actor',{id:'user-actor',userId:'actor',name:'Sorumlu',department:'Kalite',job:'Mühendis',code:'',active:false});
  assert.deepEqual(f.data.get('users/actor'),before);assert.equal(f.writes.some(([,key])=>key.startsWith('users/')),false);
  const roster=await f.api.listOvertimePersonnel();const rows=roster.rows.filter(person=>person.name==='Sorumlu');assert.equal(rows.length,1);assert.equal(rows[0].active,false);assert.equal(rows[0].accountCount,1);
});
test('eski yinelenen mesai ve ERP isimleri salt okunur tekilleştirilir, pasif kayıt yeniden canlanmaz',()=>{
  const {uniqueOvertimePersonnel}=load('lib/overtime-personnel.ts');const people=[{id:'a',name:'Ali Veli',department:'Kalite',code:'1',active:true},{id:'b',name:' ALİ VELİ ',department:'Üretim',code:'2',active:false}],users=[{id:'user-x',userId:'x',name:'Ali Veli',department:'',code:'',active:true}];const original=structuredClone({people,users});
  const result=uniqueOvertimePersonnel(people,users);assert.equal(result.length,1);assert.equal(result[0].id,'b');assert.equal(result[0].duplicateCount,3);assert.equal(result[0].active,false);assert.equal(result[0].accountCount,1);assert.deepEqual({people,users},original);
});
test('isim kilidi, stale liste olsa bile paralel oluşturmayı reddeder',async()=>{
  const f=fixture({manage_overtime_personnel:true});const hash=await load('lib/overtime-personnel.ts').overtimeNameHash('Yeni Personel');f.data.set('overtimePersonnelNames/'+hash,{personId:'parallel-owner'});
  await assert.rejects(f.api.saveOvertimePerson('actor',{id:'',name:'Yeni Personel',department:'Kalite',job:'',code:'',active:true}),/zaten kayıtlı/);assert.equal(f.writes.length,0);
});
test('Excel aynı isimde farklı kod/birim satırlarını ve mevcut ERP kullanıcılarını ayıklar',()=>{
  const parser=load('lib/overtime-personnel-import.ts');const result=parser.parseOvertimePersonnel([['Ad Soyad','Sicil No','Birim','Görev'],['Ali Veli','1','Kalite','Teknisyen'],['ALİ VELİ','2','Üretim','Mühendis'],['Sorumlu','3','Kalite','Mühendis']],[{id:'user-actor',userId:'actor',name:'Sorumlu',department:'',code:'',active:true}]);assert.equal(result.rows.length,1);assert.equal(result.warnings.length,1);assert.equal(result.matches.length,1);assert.equal(result.rows[0].code,'');
});
test('mesai ekranları ve çıktılarda sicil ve KKTC alt yazısı yoktur',()=>{
  const ui=fs.readFileSync(path.join(root,'app/(dashboard)/mesailer/mesailer-workspace.tsx'),'utf8');assert.doesNotMatch(ui,/Sicil|sicil/);const report=load('lib/overtime-report.ts');const html=report.overtimeReportPages({...draft(),id:'r',number:'MS',revision:1,startDate:'2026-11-13',endDate:'2026-11-13',createdBy:'a',createdByName:'Sorumlu',createdAt:'2026-11-13T10:00:00Z',updatedAt:'',deleted:false,rows:[row({code:'HIDDEN-CODE'})]}).join('');assert.doesNotMatch(html,/Sicil|HIDDEN-CODE|KKTC yerel saati/);
});
test('Mesailer boşlukları yalnız kendi sayfasında daralır, açıklama yüksekliği kısalırken veri sınırı korunur',()=>{
  const layout=fs.readFileSync(path.join(root,'app/(dashboard)/layout.tsx'),'utf8');
  assert.match(layout,/\['\/mesailer', '\/mesailerim'\]\.includes\(pathname\) \? 'p-2 md:p-3' : 'p-4 md:p-8'/);
  const ui=fs.readFileSync(path.join(root,'app/(dashboard)/mesailer/mesailer-workspace.tsx'),'utf8');
  assert.match(ui,/<main className="grid w-full min-w-0 gap-3">/);
  assert.match(ui,/<Field label="Açıklama">\s*<Textarea\s*rows=\{1\}\s*className="h-12 min-h-12 resize-y"\s*maxLength=\{2000\}/);
});
test('boş Excel şablonu indirilebilir; başlıkları içe aktarmayla uyumlu, örnek personel içermez',()=>{
  const XLSX=require('xlsx');const workbook=XLSX.read(fs.readFileSync(path.resolve(root,'../public/templates/mesai-personel-sablonu.xlsx')),{type:'buffer'});
  assert.deepEqual(workbook.SheetNames,['Personeller']);const sheet=workbook.Sheets.Personeller;
  const table=XLSX.utils.sheet_to_json(sheet,{header:1,raw:false,defval:''});
  const nonempty=table.filter(row=>row.some(cell=>String(cell).trim()));assert.deepEqual(nonempty,[['Ad Soyad','Hat/Departman','Kısım','Görev']]);
  const parser=load('lib/overtime-personnel-import.ts');assert.equal(parser.parseOvertimePersonnel(table).rows.length,0);
  XLSX.utils.sheet_add_aoa(sheet,[['Ayşe DEMİR','Kalite Kontrol','Test','Teknisyen']],{origin:'A2'});
  const filled=parser.parseOvertimePersonnel(XLSX.utils.sheet_to_json(sheet,{header:1,raw:false,defval:''}));assert.equal(filled.rows[0].name,'Ayşe DEMİR');assert.equal(filled.rows[0].department,'Kalite Kontrol');
  const ui=fs.readFileSync(path.join(root,'app/(dashboard)/mesailer/mesailer-workspace.tsx'),'utf8');assert.match(ui,/href="\/templates\/mesai-personel-sablonu.xlsx"\s+download="Mesai-Personel-Bos-Sablon.xlsx"/);
});
test('Ad ve Soyad ayrı sütunlarsa tamamı eşleştirilir; adı aynı soyadı farklı kişiler onaya takılmaz',()=>{
  const parser=load('lib/overtime-personnel-import.ts');const current=[{id:'p',name:'Ali Yılmaz',department:'Kalite',job:'Teknisyen',code:'',active:true}];
  const result=parser.parseOvertimePersonnel([['Ad','Soyad','Birim','Görev'],['Ali','Demir','Üretim','Operatör'],['Ali','Yılmaz','Kalite','Mühendis']],current);
  assert.equal(result.rows.length,1);assert.equal(result.rows[0].name,'Ali Demir');assert.equal(result.matches.length,1);assert.equal(result.matches[0].existing.id,'p');assert.equal(result.matches[0].incoming.job,'Mühendis');assert.equal(current[0].job,'Teknisyen');
});
test('tam ad soyadda kelime sınırları korunur; Ali Can ile Alican karışmaz',()=>{
  const names=load('lib/overtime-personnel.ts');assert.notEqual(names.overtimeNameKey('Ali Can'),names.overtimeNameKey('Alican'));
  assert.equal(names.overtimeNameKey('  ALİ   YILMAZ '),names.overtimeNameKey('Ali Yılmaz'));
});
test('eşleşen Excel personeli yalnız açık onaydan sonra güncellenir ve kullanıcı hesabına dokunmaz',async()=>{
  const f=fixture({manage_overtime_personnel:true});const expected={id:'user-actor',userId:'actor',name:'Sorumlu',department:'',job:'',code:'',active:true},incoming={...expected,department:'Kalite',job:'Mühendis'};
  const parser=load('lib/overtime-personnel-import.ts');const preview=parser.parseOvertimePersonnel([['Ad Soyad','Birim','Görev'],['Sorumlu','Kalite','Mühendis']],[expected]);assert.equal(f.writes.length,0);assert.equal(preview.matches.length,1);
  const before=structuredClone(f.data.get('users/actor'));await f.api.saveOvertimePerson('actor',incoming,expected);assert.equal(f.data.get('overtimePersonnel/user-actor').job,'Mühendis');assert.deepEqual(f.data.get('users/actor'),before);
  const count=f.writes.length;await f.api.saveOvertimePerson('actor',incoming,expected);assert.equal(f.writes.length,count);
});
test('önizlemeden sonra değişen personel bilgisinin üzerine eski Excel onayı yazamaz',async()=>{
  const f=fixture({manage_overtime_personnel:true});const expected={id:'p1',name:'Gerçek Personel',department:'Kalite',job:'',code:'101',active:true};f.data.get('overtimePersonnel/p1').department='Başka Birim';
  await assert.rejects(f.api.saveOvertimePerson('actor',{...expected,department:'Excel Birimi'},expected),/ekran açıldıktan sonra değişti/);assert.equal(f.writes.length,0);
});
test('onaylı mesai özel yetkiyle silinir; rapor indeksi ve saat rezervasyonu temizlenir, kaynak ve geçmiş korunur',async()=>{
  const f=fixture({create_overtime:true,approve_overtime:true,delete_approved_overtime:true});await f.api.createOvertime('actor','r1',draft());await f.api.changeOvertime('actor',{id:'r1',revision:1},{kind:'review',ids:['row1'],decision:'approved',note:'Uygun'});
  const before=structuredClone(f.data.get('overtimeRequests/r1').rows);await f.api.changeOvertime('actor',{id:'r1',revision:2},{kind:'delete'});
  assert.equal(f.data.get('overtimeRequests/r1').deleted,true);assert.deepEqual(f.data.get('overtimeRequests/r1').rows,before);assert.equal(f.data.has('overtimeApprovedRows/r1--row1'),false);assert.deepEqual(f.data.get('overtimeSlots/p1--2026-11-13').slots,[]);assert.equal(f.writes.at(-1)[2].action,'Onaylı talep silindi');assert.equal(f.writes.at(-1)[2].actorName,'Sorumlu');assert.equal(f.writes.filter(([kind])=>kind==='delete').length,1);
});
test('Admin onaylı kaydı silebilir; kişisel false normal roldeki özel silme iznini kaldırır',async()=>{
  const f=fixture({create_overtime:true,approve_overtime:true,delete_approved_overtime:true});await f.api.createOvertime('actor','r1',draft());await f.api.changeOvertime('actor',{id:'r1',revision:1},{kind:'review',ids:['row1'],decision:'approved',note:''});f.data.get('users/actor').customPermissions.delete_approved_overtime=false;
  await assert.rejects(f.api.changeOvertime('actor',{id:'r1',revision:2},{kind:'delete'}),/yetkiniz/);f.data.get('users/actor').role='Admin';await f.api.changeOvertime('actor',{id:'r1',revision:2},{kind:'delete'});assert.equal(f.data.get('overtimeRequests/r1').deleted,true);
});
test('özel onaylı silme izni normal kaydı silmeye veya eski revizyon korumasını aşmaya yetmez',async()=>{
  const f=fixture({create_overtime:true,approve_overtime:true,delete_approved_overtime:true});await f.api.createOvertime('actor','r1',draft());await assert.rejects(f.api.changeOvertime('actor',{id:'r1',revision:1},{kind:'delete'}),/Mesai silme yetkiniz/);await f.api.changeOvertime('actor',{id:'r1',revision:1},{kind:'review',ids:['row1'],decision:'approved',note:''});const count=f.writes.length;await assert.rejects(f.api.changeOvertime('actor',{id:'r1',revision:1},{kind:'delete'}),/başka bir kişi/);assert.equal(f.writes.length,count);assert.equal(f.data.has('overtimeApprovedRows/r1--row1'),true);
});
test('onaylanan raporlarda kişi ve hat/departman filtreleri liste ve çıktı kapsamını belirler',()=>{
  const source=fs.readFileSync(path.join(root,'app/(dashboard)/mesailer/mesailer-workspace.tsx'),'utf8'),ast=ts.createSourceFile('page.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let expression;
  const visit=node=>{if(ts.isVariableDeclaration(node)&&node.name.getText(ast)==='approvedForReport')expression=node.initializer.getText(ast);ts.forEachChild(node,visit);};visit(ast);
  const filter=Function('approved','reportPerson','reportSearch','reportDepartment','matchesOvertimeReportFilters',ts.transpileModule('return '+expression,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText);
  const entries=[
    {id:'a',row:row({personId:'p1',name:'Fikret İMURGE',department:' Kalite Kontrol '})},
    {id:'b',row:row({personId:'p2',name:'Ahmet GEZİCİ',department:''})},
    {id:'c',row:row({personId:'p3',name:'Fikret Demir',department:'Üretim'})},
  ];
  const {matchesOvertimeReportFilters}=load('lib/overtime-personnel.ts');
  const ids=(person,search,department='')=>filter(entries,person,search,department,matchesOvertimeReportFilters).map(item=>item.id);
  assert.deepEqual(ids('','fikret'),['a','c']);
  assert.deepEqual(ids('','  imurge '),['a']);
  assert.deepEqual(ids('','gezi'),['b']);
  assert.deepEqual(ids('p2','fikret'),[]);
  assert.deepEqual(ids('',''),['a','b','c']);
  assert.deepEqual(ids('','fikret','Kalite Kontrol'),['a']);
  assert.deepEqual(ids('p1','','Üretim'),[]);
  assert.match(source,/const monthlyRows = approvedForReport\.map/);
  assert.match(source,/groupApprovedOvertimeRows\(approvedForReport\)/);
  assert.match(source,/rows: monthlyRows/);
  assert.match(source,/aria-label="Onaylanan mesailerde hat\/departman"/);
  assert.match(source,/<OvertimeMailPanel[^>]+department=\{reportDepartment\}/);
});
