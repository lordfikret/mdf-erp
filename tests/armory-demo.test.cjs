const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const lib = {};
new Function('exports', ts.transpileModule(read('src/lib/armory-demo.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(lib);
const tokenA = '00000000-0000-4000-8000-000000000001';
const tokenB = '00000000-0000-4000-8000-000000000002';
const event = (action, method = 'Manuel') => ({ id: action, itemId: 'demo-1', action, method, note: '', actor: 'Demo', timestamp: '2026-11-28T10:00:00Z' });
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
  assert.match(page, /process\.env\.NODE_ENV === 'development' && isArmoryDemoHost/);
  assert.match(page, /if \(!local \|\| !canView \|\| !allowed\) return false/);
  assert.match(page, /if \(selection\.token && findArmoryQr/);
  assert.doesNotMatch(page, /firebase\/firestore/);
  assert.deepEqual([...page.matchAll(/fetch\('([^']+)'/g)].map(match => match[1]), ['/api/armory-preview']);
  for (const key of ['view_armory', 'view_armory_sensitive', 'record_armory_custody', 'manage_armory_inventory', 'manage_armory_qr']) {
    assert.match(page, new RegExp(`hasPermission\\('${key}'\\)`));
  }
});

test('Excel önizleme uç noktası yalnız yerelde çalışır ve dosyadan sadece satır sayısı döndürür', async () => {
  const route = {};
  let reads = 0;
  const env = { NODE_ENV: 'production' };
  new Function('exports', 'require', 'process', ts.transpileModule(read('src/app/api/armory-preview/route.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(
    route, name => name === '@/lib/armory-demo' ? lib : name === 'node:fs/promises' ? { readFile: async () => { reads++; return '{"rowCount":8,"extra":"atılmaz"}'; } } : require(name),
    { env, cwd: () => '/mock' },
  );
  assert.equal((await route.GET(new Request('http://localhost/api/armory-preview'))).status, 404);
  env.NODE_ENV = 'development';
  assert.equal((await route.GET(new Request('http://example.test/api/armory-preview'))).status, 404);
  assert.equal(reads, 0);
  const response = await route.GET(new Request('http://localhost/api/armory-preview'));
  assert.deepEqual(await response.json(), { rowCount: 8 });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(reads, 1);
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
