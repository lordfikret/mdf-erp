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

test('Excel düğmesi mevcut aktif listeyi kullanır ve liste boşsa devre dışıdır', () => {
  const page = read('src/app/(dashboard)/karantina/page.tsx');
  assert.match(page, /item.status === "active" && !item.deletedAt/);
  assert.match(page, /await import\('@\/lib\/quarantine-inventory-excel'\)/);
  assert.match(page, /downloadActiveQuarantineWorkbook\(activeItems\)/);
  assert.match(page, /onClick=\{exportInventory\} disabled=\{exportingInventory \|\| !activeItems.length\}/);
});
