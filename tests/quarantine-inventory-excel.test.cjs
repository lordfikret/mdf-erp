const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const XLSX = require('xlsx');

const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
function load(file, imports = {}) {
  const { outputText } = ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => imports[name]);
  return exports;
}
const { buildActiveQuarantineWorkbook } = load('src/lib/quarantine-inventory-excel.ts', {
  xlsx: XLSX,
  'date-fns': require('date-fns'),
  'date-fns/locale': require('date-fns/locale'),
  './quarantine-entry-date': load('src/lib/quarantine-entry-date.ts'),
});

test('aktif liste Excel çıktısında tarih ve miktarlar sayı, kodlar ve notlar metin olarak korunur', () => {
  const workbook = buildActiveQuarantineWorkbook([{
    entryDate: '2026-10-28T22:30:00Z',
    quarantineCode: '001',
    workOrderNumber: '00002',
    productType: 'Örnek ürün',
    lotNumber: '0000123',
    approxQuantity: 1234,
    weightKg: 0,
    reason: '=EŞİTLİK işaretiyle başlayan not',
    releaseRequest: { status: 'rejected', reviewNote: 'İnceleme devam ediyor' },
    enteredBy: 'Örnek kişi',
  }]);
  const reopened = XLSX.read(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer', cellNF: true });
  const sheet = reopened.Sheets['Aktif Karantina'];
  assert.equal(sheet['!autofilter'].ref, 'A1:O2');
  assert.equal(sheet.A2.t, 'n');
  assert.equal(sheet.A2.w, '29.10.2026');
  assert.equal(sheet.B2.v, '001');
  assert.equal(sheet.F2.v, '0000123');
  assert.equal(sheet.I2.v, 1234);
  assert.equal(sheet.J2.v, 0);
  assert.equal(sheet.K2.t, 's');
  assert.equal(sheet.K2.f, undefined);
  assert.equal(sheet.L2.v, 'Talep reddedildi');
  assert.equal(sheet.M2.v, 'İnceleme devam ediyor');
  assert.equal(sheet.N2.v, 'Örnek kişi');
});

test('özet Excel yalnızca görünür liste sütunlarını aynı sıra ve içerikle verir', () => {
  const workbook = buildActiveQuarantineWorkbook([{
    entryDate: '2026-10-28T22:30:00Z', quarantineCode: '003', workOrderNumber: '002',
    productType: 'Örnek ürün', caliber: 'Örnek seri', lotNumber: '00123', marking: 'ABC',
    grain: '10', approxQuantity: 1234, weightKg: 12.5, reason: 'Kontrol gerekiyor',
    releaseRequest: { status: 'rejected', reviewNote: 'İnceleme devam ediyor' },
    quarantineTakenBy: 'Personel A', enteredBy: 'Personel B', qualityControlExplanation: 'Gizli test alanı',
  }], 'summary');
  const sheet = workbook.Sheets['Aktif Karantina Özeti'];
  const [headers, row] = XLSX.utils.sheet_to_json(sheet, { header: 1 });
  assert.deepEqual(headers, ['Ürün Kaydı', 'Ürün / Lot', 'Miktar', 'Karantina Sebebi', 'Durum', 'Karantinaya Alan']);
  assert.match(row[0], /^003 · .+ · İE 002$/);
  assert.deepEqual(row.slice(1), [
    'Örnek ürün (Örnek seri) · Lot: 00123 · ABC · 10', '1.234 adet · 12,5 kg', 'Kontrol gerekiyor',
    'Talep reddedildi · İnceleme devam ediyor', 'Personel A · Kaydeden: Personel B',
  ]);
  assert.equal(sheet['!autofilter'].ref, 'A1:F2');
});

test('Excel seçenekleri mevcut aktif listeyi kullanır ve liste boşsa devre dışıdır', () => {
  const page = read('src/app/(dashboard)/karantina/page.tsx');
  assert.match(page, /item.status === "active" && !item.deletedAt/);
  assert.match(page, /await import\('@\/lib\/quarantine-inventory-excel'\)/);
  assert.match(page, /downloadActiveQuarantineWorkbook\(activeItems, variant\)/);
  assert.match(page, /aria-label="Excel indirme seçenekleri" disabled=\{exportingInventory \|\| !activeItems.length\}/);
  assert.match(page, /onSelect=\{\(\) => void exportInventory\('detailed'\)\}>Detaylı/);
  assert.match(page, /onSelect=\{\(\) => void exportInventory\('summary'\)\}>Özet/);
});
