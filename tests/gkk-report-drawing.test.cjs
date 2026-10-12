const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/lib/gkk-report-drawing.ts');
const helper = new Module(filename, module);
helper._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);
const { prepareGkkReportDrawing, fitGkkReportWidth } = helper.exports;

test('uzun rapor sütunları yatay genişler, tek sayfaya sığar ve çıktı sonrası genişlik geri alınır', async () => {
  const report = { style: { width: '595px' }, querySelector: () => null,
    getBoundingClientRect() { return { width: parseInt(this.style.width), height: 1050 }; } };
  const restore = await fitGkkReportWidth(report, 595, 842);
  assert.equal(report.style.width, '742px');
  const box = report.getBoundingClientRect();
  assert.ok(box.height * 595 / box.width <= 842);
  restore();
  assert.equal(report.style.width, '595px');
  report.getBoundingClientRect = () => ({ width: 595, height: 842 });
  await fitGkkReportWidth(report, 595, 842);
  assert.equal(report.style.width, '595px');
});

test('teknik resim yerleşimi korunarak doğal çözünürlükte hazırlanır', async () => {
  const originalDocument = global.document;
  const canvas = { width: 0, height: 0, getContext: () => ({ fillRect() {}, drawImage() {} }) };
  let decoded = false;
  const image = { naturalWidth: 3000, naturalHeight: 1000, async decode() { decoded = true; },
    getBoundingClientRect: () => ({ left: 110, top: 220, width: 300, height: 140 }) };
  global.document = { createElement: () => canvas };
  try {
    const result = await prepareGkkReportDrawing({
      querySelector: selector => { assert.equal(selector, '[data-gkk-report-drawing]'); return image; },
      getBoundingClientRect: () => ({ left: 10, top: 20, width: 600, height: 1000 }),
    });
    assert.equal(decoded, true);
    assert.equal(canvas.width, 3000);
    assert.equal(canvas.height, 1000);
    assert.equal(result.x, 100 / 600);
    assert.equal(result.y, 220 / 1000);
    assert.equal(result.width, 300 / 600);
    assert.equal(result.height, 100 / 1000);
    image.naturalWidth = 8000; image.naturalHeight = 4000;
    await prepareGkkReportDrawing({ querySelector: () => image, getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 1000 }) });
    assert.equal(canvas.width, 4096);
    assert.equal(canvas.height, 2048);
  } finally { global.document = originalDocument; }
});

test('teknik resim olmayan rapor değişmez, yüklenemeyen çizim sessizce atlanmaz', async () => {
  assert.equal(await prepareGkkReportDrawing({ querySelector: () => null }), null);
  await assert.rejects(prepareGkkReportDrawing({ querySelector: () => ({ decode: async () => {}, naturalWidth: 0 }) }), /yüklenemedi/);
});

test('yalnız teknik resim PNG katmanıdır, fotoğraf sıkıştırması korunur', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol/gkk-takip/gkk-report-form-dialog.tsx'), 'utf8');
  assert.ok(source.indexOf('await prepareGkkReportDrawing(reportElement)') < source.indexOf('await html2canvas(reportElement'));
  assert.match(source, /pdf.addImage\(drawing.canvas, "PNG"/);
  assert.match(source, /canvas.toDataURL\("image\/jpeg", 0.70\)/);
  assert.match(source, /await compressQCUploadImage\(file\)/);
  const template = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol/gkk-raporlari/page.tsx'), 'utf8');
  assert.match(template, /reader.readAsDataURL\(file\)/);
});
