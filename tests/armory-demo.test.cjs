const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const lib = {};
new Function('exports', ts.transpileModule(read('src/lib/armory-demo.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(lib);
const catalog = {};
new Function('exports', ts.transpileModule(read('src/lib/armory-catalog.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(catalog);
const tokenA = '00000000-0000-4000-8000-000000000001';
const tokenB = '00000000-0000-4000-8000-000000000002';
const event = (action, method = 'Manuel') => ({ id: action, itemId: 'demo-1', action, method, note: '', actor: 'Demo', timestamp: '2026-11-28T10:00:00Z' });
test('Kamera yalnız aynı sitenin katalog QR kodundan kayıt numarası alır', () => {
  const qr={};
  new Function('exports', ts.transpileModule(read('src/lib/armory-qr.ts'), { compilerOptions: {module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022} }).outputText)(qr);
  const origin='http://localhost:3000';
  assert.equal(qr.catalogQrNumber(origin+'/silahlik?kayit=17',origin),17);
  for(const value of ['https://other.test/silahlik?kayit=17',origin+'/silahlik?kayit=17&kayit=18',origin+'/silahlik?tara=1',origin+'/api/armory-preview?kayit=17','javascript:alert(1)']) assert.equal(qr.catalogQrNumber(value,origin),null);
});
const sample = () => ({ ...lib.createArmoryDemo(), items: [
  { id: 'demo-1', name: 'Demo Ekipman 01', serial: 'TEST-001', cabinet: 'Demo A', accessories: '', maintenance: 'Kontrol edildi', custody: 'available' },
  { id: 'demo-2', name: 'Demo Ekipman 02', serial: 'TEST-002', cabinet: 'Demo B', accessories: '', maintenance: 'Bakım bekliyor', custody: 'available' },
] });

test('QR sadece deneme kaydını açar, yenileme eskisini geçersiz yapar', () => {
  const initial = sample();
  const first = lib.rotateArmoryQr(initial, 'demo-1', tokenA, event('QR oluşturuldu'));
  assert.equal(lib.findArmoryQr(first, tokenA).id, 'demo-1');
  assert.equal(first.items[0].custody, 'available');
  const renewed = lib.rotateArmoryQr(first, 'demo-1', tokenB, event('QR yenilendi'));
  assert.equal(lib.findArmoryQr(renewed, tokenA), undefined);
  assert.equal(lib.findArmoryQr(renewed, tokenB).id, 'demo-1');
  assert.equal(lib.findArmoryQr(renewed, 'TEST-001'), undefined);
});

test('teslim/iade çift kayıt önler, arşivde işlem geçmişi korunur', () => {
  const initial = sample();
  const out = lib.recordArmoryCustody(initial, event('Teslim', 'QR'));
  assert.equal(out.items[0].custody, 'out');
  assert.equal(out.events[0].method, 'QR');
  assert.equal(initial.items[0].custody, 'available');
  assert.throws(() => lib.recordArmoryCustody(out, event('Teslim')), /zaten/);
  assert.throws(() => lib.archiveArmoryItem(out, event('Arşiv')), /iade/);
  const returned = lib.recordArmoryCustody(out, event('İade'));
  const archived = lib.archiveArmoryItem(returned, event('Arşiv'));
  assert.equal(archived.items[0].archived, true);
  assert.deepEqual(archived.events.map(row => row.action), ['Arşiv', 'İade', 'Teslim']);
});

test('A4 listesi seri, konum, QR ve görsel döndürmez; deneme localhost sınırındadır', () => {
  const rows = lib.armoryPrintRows(sample());
  assert.deepEqual(Object.keys(rows[0]), ['name', 'maintenance', 'custody']);
  assert.equal(lib.isArmoryDemoHost('localhost'), true);
  assert.equal(lib.isArmoryDemoHost('medeferp.com'), false);
  assert.equal(lib.isArmoryDemoHost('192.168.1.30'), false);
  const page = read('src/app/(dashboard)/silahlik/page.tsx');
  assert.doesNotMatch(page, /localStorage|firebase\/firestore/);
  assert.match(page, /view_armory/);
});

test('Katalog: localhost, doğrulanmış UID, yerel izin ve alan sınırı', async () => {
  const route = {}, env = { NODE_ENV: 'production' }, customPermissions={view_armory:true}; let uid = 'other', catalogReads=0;
  let current='[{"number":1,"brand":"A","model":"B","type":"C","serial":"S","extra":"private"}]', staged;
  new Function('exports','require','process',ts.transpileModule(read('src/app/api/armory-preview/route.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText)(
    route, name => name === '@/lib/armory-demo' ? lib : name === '@/lib/armory-catalog' ? catalog : name === '@/lib/push-server' ? {pushActor:async()=>({uid,data:{customPermissions}}),PushError:Error} :
    name === 'node:fs/promises' ? {readFile:async path=>path.endsWith('readers.json') ? '["owner"]' : (++catalogReads,current),writeFile:async(_,value)=>{staged=value;},rename:async()=>{current=staged;},unlink:async()=>{}} : require(name), {env});
  const call=(host='localhost',auth=true)=>route.GET(new Request('http://'+host+'/api/armory-preview',{headers:auth?{Authorization:'Bearer test'}:{}}));
  assert.equal((await call()).status,404); env.NODE_ENV='development';
  assert.equal((await call('example.test')).status,404);
  assert.equal((await call('localhost',false)).status,401);
  assert.equal((await call()).status,403); assert.equal(catalogReads,0);
  const post=body=>route.POST(new Request('http://localhost/api/armory-preview',{method:'POST',headers:{Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify(body)}));
  assert.equal((await post({action:'archive',number:1,revision:0})).status,403);
  uid='owner'; const response=await call();
  assert.deepEqual(await response.json(),{rows:[{number:1,brand:'A',model:'B',type:'C'}]});
  assert.match(response.headers.get('cache-control'),/no-store/);
  const fields=Object.fromEntries(catalog.catalogFields.map(([key])=>[key,key==='model'?'Test model':'']));
  fields.serial='not accepted';
  const added=await (await post({action:'add',fields})).json();
  assert.equal(added.rows[1].number,2);
  assert.equal(JSON.parse(current)[1].serial,undefined);
  assert.equal((await post({action:'edit',number:1,revision:0,fields})).status,200);
  assert.equal((await post({action:'archive',number:1,revision:0})).status,409);
  assert.equal((await post({action:'archive',number:1,revision:1})).status,200);
  assert.equal((await (await call()).json()).rows[0].archived,true);
  assert.equal((await post({action:'restore',number:1,revision:2})).status,200);
  assert.equal((await (await call()).json()).rows[0].archived,false);
  const jpeg=await require('sharp')({create:{width:2,height:2,channels:3,background:'red'}}).jpeg().toBuffer();
  assert.equal((await post({action:'edit',number:2,revision:1,fields,image:'data:image/svg+xml,invalid'})).status,400);
  assert.equal((await post({action:'edit',number:2,revision:1,fields,image:'data:image/jpeg;base64,'+jpeg.toString('base64')})).status,200);
  assert.match((await (await call()).json()).rows[1].image,/^data:image\/jpeg;base64,/);
  assert.equal((await post({action:'edit',number:2,revision:2,fields,image:null})).status,200);
  assert.equal((await (await call()).json()).rows[1].image,undefined);
  customPermissions.view_armory_sensitive=true;
  assert.equal((await (await call()).json()).rows[0].serial,'S');
  customPermissions.view_armory=false;
  assert.equal((await call()).status,403);
});

test('liste sıralı gelir, arşiv ayrıdır ve yetkisiz arama seri veya dolap alanına bakmaz', () => {
  const demo = sample();
  const state = { ...demo, items: [demo.items[1], demo.items[0], { ...demo.items[0], id: 'archived', archived: true }] };
  assert.deepEqual(lib.armoryListRows(state, false, '', false).map(row => row.id), ['demo-1', 'demo-2']);
  assert.deepEqual(lib.armoryListRows(state, true, '', false).map(row => row.id), ['archived']);
  assert.deepEqual(lib.armoryListRows(state, false, 'test-001', false), []);
  assert.deepEqual(lib.armoryListRows(state, false, 'test-001', true).map(row => row.id), ['demo-1']);
  assert.deepEqual(lib.armoryListRows(state, false, 'EKİPMAN 02', false).map(row => row.id), ['demo-2']);
});

test('ilk açılış ve eski tarayıcı örneklerinden geçiş boş liste verir; elle girilen kayıt silinmez', () => {
  assert.deepEqual(lib.createArmoryDemo(), { items: [], events: [] });
  const old = sample();
  old.items.push({ ...old.items[0], id: 'manual' });
  old.events.push(event('Teslim'), { ...event('Bakım'), itemId: 'manual' });
  const converted = lib.withoutArmorySeeds(old);
  assert.deepEqual(converted.items.map(row => row.id), ['manual']);
  assert.deepEqual(converted.events.map(row => row.itemId), ['manual']);
  assert.equal(lib.armoryPdfFields.length, 17);
});
