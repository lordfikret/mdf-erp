const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/lib/quality-control-share.ts');
const helper = new Module(filename, module);
helper._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);
const { qcImageShareText, qcSharePayload, canShareQCImage } = helper.exports;
const context = { recordId: 'r1', templateName: 'Kovan Kontrol', date: '2026-10-15', shift: 'Vardiya 1', machines: ['Makine 1', 'Makine 2'] };
const attachment = { id: 'a1', uploadedAt: '2026-10-15T06:30:00Z', uploadedBy: 'Ali', url: 'https://example.com/private?token=secret' };

test('metin doğru tarih, Türkiye saati, seçili makine ve açıklamayı içerir; gizli link içermez', () => {
  const text = qcImageShareText(context, attachment, 'Yüzeyde çizik', 'Makine 2');
  assert.match(text, /Makine \/ Hat: Makine 2/);
  assert.match(text, /Üretim tarihi: 15.10.2026/);
  assert.match(text, /09:30/);
  assert.match(text, /Görsel kayıt tarihi \/ saati:/);
  assert.match(text, /Yüzeyde çizik/);
  assert.match(text, /Ekleyen: Ali/);
  assert.doesNotMatch(text, /secret|https:|Makine 1/);
});

test('eski görsellerde olmayan saat veya makine bilgisi uydurulmaz', () => {
  const text = qcImageShareText(context, { ...attachment, uploadedAt: '', uploadedBy: '' }, '');
  assert.match(text, /Makine \/ Hat: Belirtilmemiş/);
  assert.match(text, /Görsel kayıt tarihi \/ saati: Belirtilmemiş/);
  assert.match(text, /Açıklama: Belirtilmemiş/);
});

test('yalnız görsel paylaşılır; metin ve bağlantı pakete eklenmez', () => {
  const file = { name: 'photo.jpg' };
  const payload = qcSharePayload(file);
  assert.deepEqual(payload, { files: [file] });
  assert.equal(payload.text, undefined);
  assert.equal(payload.title, undefined);
  assert.equal(payload.url, undefined);
  assert.equal(canShareQCImage({}, file), false);
  assert.equal(canShareQCImage({ share() {}, canShare: () => false }, file), false);
  assert.equal(canShareQCImage({ share() {}, canShare() { throw new Error(); } }, file), false);
  assert.equal(canShareQCImage({ share() {}, canShare(data) { return data.files[0] === file && Object.keys(data).length === 1; } }, file), true);
});

test('görsel isteğe bağlı hazırlanır, erişim kontrolü korunur ve paylaşım öncesi ağ beklenmez', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/components/qc-image-share.tsx'), 'utf8');
  assert.match(source, /if \(!open \|\| file\) return/);
  assert.match(source, /Authorization: 'Bearer '/);
  assert.match(source, /readQCReportImage\(response\)/);
  assert.match(source, /URL.revokeObjectURL/);
  assert.match(source, /navigator.clipboard.writeText\(text\)/);
  const share = source.slice(source.indexOf('  const share ='), source.indexOf('  return <>'));
  assert.doesNotMatch(share, /await fetch|await .*getIdToken|await copy/);
  assert.match(share, /AbortError/);
  assert.match(source, /Metni Kopyala/);
  assert.match(source, /Görseli İndir/);
  assert.match(source, /!window.isSecureContext/);
  assert.match(source, /navigator.share\(qcSharePayload\(file\)\)/);
});
