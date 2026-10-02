const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/lib/filling-line-import.ts');
const compiled = new Module(filename, module);
compiled.filename = filename;
compiled.paths = module.paths;
compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const { previewFillingImport, importDate, importNumber } = compiled.exports;
const fields = [
  { key: 'lot', label: 'Lot', required: true },
  { key: 'production', label: 'Paketleme Adedi', type: 'number', required: true, group: 'production' },
  { key: 'scrap', label: 'Hurda', type: 'number', group: 'scrap' },
  { key: 'total', label: 'Hurda Toplam', type: 'number', computed: true },
];
const headers = ['Tarih', 'Vardiya', 'İş Emri', 'Makine', 'Lot', 'Paketleme Adedi', 'Hurda', 'Hurda Toplam', '', 'PAKETLEME ÖZETİ', 'ADET', 'ORAN'];
const data = ['2026-10-02', '08:00-16:00', '261001', 'M1', '00123456', '34.000', '2', '999', '', 'A KALİTE', 34000, 0.999];
const preview = (matrix, existing = [], machine = '') => previewFillingImport(matrix, fields, '261001', ['M1'], machine, existing);

test('raporun sağındaki özet veri olarak aktarılmaz, hesaplanan sütunlar göz ardı edilir', () => {
  const result = preview([headers, data, ['', '', '', '', '', '', '', '', '', 'HURDA', 2, 0.001]]);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].values, { lot: '00123456', production: '34000', scrap: '2' });
  assert.deepEqual(result[0].errors, []);
});
test('dosya içi ve mevcut kayıtlardaki tekrarlar engellenir', () => {
  const duplicate = preview([headers, data, data]);
  assert.equal(duplicate[0].duplicate, false);
  assert.equal(duplicate[1].duplicate, true);
  const existing = [{ date: '2026-10-02', shift: '08:00-16:00', machineName: 'M1', values: { lot: '00123456', production: '34000', scrap: '2' } }];
  assert.equal(preview([headers, data], existing)[0].duplicate, true);
});
test('yanlış iş emri, tarih, makine ve negatif sayılar önizlemede engellenir', () => {
  const bad = [...data]; bad[0] = '2026-02-30'; bad[2] = '999'; bad[3] = 'Başka makine'; bad[5] = '-3';
  const row = preview([headers, bad])[0];
  assert.ok(row.errors.some(error => error.includes('Tarih')));
  assert.ok(row.errors.some(error => error.includes('İş emri')));
  assert.ok(row.errors.some(error => error.includes('makine')));
  assert.ok(row.errors.some(error => error.includes('tam sayı')));
});
test('boş makine hücresi seçilen makineyle tamamlanır', () => {
  const blank = [...data]; blank[3] = '';
  assert.deepEqual(preview([headers, blank], [], 'M1')[0].errors, []);
});
test('hatalı sayısal hücreler sessizce sıfıra dönüşmez', () => {
  const bad = [...data]; bad[6] = 'abc';
  assert.ok(preview([headers, bad])[0].errors.some(error => error.includes('Hurda')));
  assert.equal(importNumber('2.015.000'), 2015000);
  assert.equal(importNumber('1,5'), 1.5);
});
test('Türkçe ve ISO tarihleri geçerlilik kontrolünden geçer', () => {
  assert.equal(importDate('2.10.2026'), '2026-10-02');
  assert.equal(importDate('31.02.2026'), '');
});
test('boş şablon, eksik başlık ve tekrarlanan sütunlar engellenir', () => {
  assert.throws(() => preview([headers]), /veri satırı/);
  assert.throws(() => preview([['Tarih'], ['2026-10-02']]), /Eksik sütun/);
  assert.throws(() => preview([[...headers, 'Lot'], [...data, 'aaa']]), /tekrarlanıyor/);
});
