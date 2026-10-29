const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const test = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const loaded = new Map();
function load(relative) {
  const filename = path.resolve(__dirname, '../src', relative);
  if (loaded.has(filename)) return loaded.get(filename);
  const compiled = new Module(filename, module); compiled.paths = module.paths;
  const original = compiled.require.bind(compiled);
  compiled.require = id => {
    if (id === './quality-control' || id === '@/lib/quality-control') return load('lib/quality-control.ts');
    if (id === '@/lib/quality-photo-reports' || id === './quality-photo-reports') return load('lib/quality-photo-reports.ts');
    if (id === '@/components/qc-attachment-timestamp') return load('components/qc-attachment-timestamp.tsx');
    return original(id);
  };
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, filename);
  loaded.set(filename, compiled.exports); return compiled.exports;
}
const { buildQCPhotoReport, validateQCPhotoReportDates, qcPhotoReportSheets, qcPhotoUploader } = load('lib/quality-photo-reports.ts');
const { createQCPhotoReportPdf } = load('lib/quality-photo-report-pdf.ts');
const { QCPhotoReportDocument, QC_PHOTO_REPORT_CSS, QC_PHOTO_REPORT_PRINT_SCRIPT } = load('components/qc-photo-report.tsx');
const template = (id, group, order = 0, sortOrder = 0) => ({ id, name: `Form ${id}`, productGroup: group, groupOrder: order, sortOrder, process: '', parameters: [], controlHours: [] });
const attachment = (id, uploadedAt = '2026-10-29T11:22:00Z') => ({ id, name: 'foto.jpg', url: `https://example.com/${id}.jpg`, uploadedAt, uploadedBy: 'Personel', storagePath: id });
const record = (id, templateId, changes = {}) => ({ id, templateId, templateName: 'Eski form adı', date: '2026-10-29', dateBasis: 'production-day', shift: 'Vardiya 1', attachments: [attachment(id)], attachmentNotes: { [id]: 'Kovan yüzeyinde çizik' }, ...changes });

test('tarihler ayrı doğrulanır ve gece vardiyasının eski kayıt günü sorguya dahil edilir', () => {
  assert.deepEqual(validateQCPhotoReportDates('2026-10-29', '2026-10-29'), { start: '2026-10-29', end: '2026-10-29', queryEnd: '2026-10-30' });
  for (const dates of [['', '2026-10-29'], ['2026-02-30', '2026-03-01'], ['2026-11-01', '2026-10-29']]) assert.throws(() => validateQCPhotoReportDates(...dates));
});

test('ürün grupları ve form sırası güncel şablon tanımlamalarından gelir', () => {
  const templates = [template('a', '9 mm', 1, 2), template('b', '5.56 mm', 0, 1), template('c', '9 mm', 1, 1)];
  const records = [record('a', 'a', { templateSnapshot: template('a', 'Yanlış eski grup') }), record('b', 'b'), record('c', 'c')];
  const groups = buildQCPhotoReport(records, templates, '2026-10-29', '2026-10-29');
  assert.deepEqual(groups.map(g => g.name), ['5.56 mm', '9 mm']);
  assert.deepEqual(groups[1].templates.map(t => t.id), ['c', 'a']);
  assert.equal(groups[1].templates[1].name, 'Form a');
});

test('gece vardiyası seçilen üretim gününde bir kez görünür; komşu günler karışmaz', () => {
  const records = [record('day', 'a'), record('night', 'a', { date: '2026-10-30', dateBasis: undefined, shift: 'Vardiya 3' }), record('tomorrow', 'a', { date: '2026-10-30' }), record('yesterdayNight', 'a', { dateBasis: undefined, shift: 'Vardiya 3' })];
  const photos = buildQCPhotoReport(records, [template('a', '9 mm')], '2026-10-29', '2026-10-29')[0].templates[0].photos;
  assert.deepEqual(photos.map(p => p.recordId).sort(), ['day', 'night']);
});

test('yalnız görseller alınır; yinelenen kayıt ve ekler tekrar sayılmaz, açıklamalar korunur', () => {
  const r = record('a', 'a', { measurements: { confidential: 'do not show' }, attachments: [attachment('a'), attachment('a'), { ...attachment('unsafe'), url: 'javascript:alert(1)' }] });
  const groups = buildQCPhotoReport([r, r, record('empty', 'a', { attachments: [] })], [template('a', '9 mm')], '2026-10-29', '2026-10-29');
  assert.equal(groups[0].templates[0].photos.length, 1);
  assert.equal(groups[0].templates[0].photos[0].note, 'Kovan yüzeyinde çizik');
  assert.doesNotMatch(JSON.stringify(groups), /confidential/);
});

test('silinmiş şablonun fotoğrafları kayıt anındaki grupta kaybolmadan gösterilir', () => {
  const groups = buildQCPhotoReport([record('old', 'gone', { templateSnapshot: template('gone', 'Arşiv Grubu') }), record('legacy', '', { templateName: 'Eski form' })], [], '2026-10-29', '2026-10-29');
  assert.ok(groups.some(g => g.name === 'Arşiv Grubu'));
  assert.ok(groups.flatMap(g => g.templates).some(t => t.name === 'Eski form'));
});

test('görseller tarih-saate göre sıralanır, tarih bilgisi eksikse uydurma saat yazılmaz', () => {
  const records = [record('late', 'a', { attachments: [attachment('late', '2026-10-29T20:00:00Z')] }), record('early', 'a', { attachments: [attachment('early', '2026-10-29T08:00:00Z')] }), record('missing', 'a', { attachments: [attachment('missing', '')] })];
  const groups = buildQCPhotoReport(records, [template('a', '9 mm')], '2026-10-29', '2026-10-29');
  assert.deepEqual(groups[0].templates[0].photos.map(p => p.recordId), ['missing', 'early', 'late']);
  const html = renderToStaticMarkup(React.createElement(QCPhotoReportDocument, { groups, start: '2026-10-29', end: '2026-10-29' }));
  assert.match(html, /Eklenme tarihi: Belirtilmemiş/);
  assert.match(html, /10:00/); // UTC+2 in KKTC on 29 October.
});

test('basılı rapor form ve grup karıştırmadan her sayfaya en fazla dört görsel koyar', () => {
  const records = Array.from({ length: 9 }, (_, i) => record(`r${i}`, 'a'));
  records.push(record('b', 'b'));
  const groups = buildQCPhotoReport(records, [template('a', '9 mm'), template('b', '5.56 mm', 1)], '2026-10-29', '2026-10-29');
  const sheets = qcPhotoReportSheets(groups);
  assert.deepEqual(sheets.map(s => s.photos.length), [4, 4, 1, 1]);
  assert.equal(sheets[0].groupName, '9 mm');
  assert.equal(sheets[3].groupName, '5.56 mm');
  const html = renderToStaticMarkup(React.createElement(QCPhotoReportDocument, { groups, start: '2026-10-29', end: '2026-10-29' }));
  assert.equal((html.match(/<figure/g) || []).length, 10);
  assert.match(html, /Ekleyen: <!-- -->Personel|Ekleyen: Personel/);
  assert.doesNotMatch(html, /Kontrol Noktası|Tolerans|Min|Maks/);
  assert.match(QC_PHOTO_REPORT_CSS, /size:A4 landscape/);
  assert.match(QC_PHOTO_REPORT_PRINT_SCRIPT, /Görsel yüklenemedi/);
});

test('rapor metni HTML olarak çalışmaz ve uzun açıklama kesilmez', () => {
  const note = '<script>alert(1)</script>' + ' Uzun açıklama'.repeat(50);
  const groups = buildQCPhotoReport([record('a', 'a', { attachmentNotes: { a: note } })], [template('a', '9 mm')], '2026-10-29', '2026-10-29');
  const html = renderToStaticMarkup(React.createElement(QCPhotoReportDocument, { groups, start: '2026-10-29', end: '2026-10-29' }));
  assert.match(html, /&lt;script&gt;/);
  assert.ok(html.includes(' Uzun açıklama'.repeat(50)));
});

test('menü ve yetki yönetiminde ayrı rapor yetkisi vardır; sınırlı, istek üzerine okuma yapılır', () => {
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol-formlari/raporlar/page.tsx'), 'utf8');
  const nav = fs.readFileSync(path.resolve(__dirname, '../src/components/main-nav.tsx'), 'utf8');
  const permissions = fs.readFileSync(path.resolve(__dirname, '../src/lib/permissions.ts'), 'utf8');
  assert.match(nav, /name: "Kalite Raporları".*permission: 'view_qc_reports'/);
  assert.match(permissions, /id: 'view_qc_reports'/);
  assert.match(page, /if \(!canView \|\| lock.current \|\| pdfController.current\) return/);
  assert.match(page, /limit\(QC_PHOTO_REPORT_RECORD_LIMIT \+ 1\)/);
  assert.match(page, /snapshot.size >|recordSnapshot.size >/);
  assert.match(page, /loading="lazy"/);
  assert.match(page, /QC_PHOTO_REPORT_CACHE_MS/);
  assert.doesNotMatch(page, /onSnapshot|useEffect\(\(\) => \{.*load\(/);
  assert.match(page, /token !== sequence.current/);
});

test('ekleyen kişi görselin kendi kaydından alınır; eksikse başka kişinin adı atanmaz', () => {
  assert.equal(qcPhotoUploader({ attachment: attachment('a') }), 'Personel');
  assert.equal(qcPhotoUploader({ attachment: { ...attachment('a'), uploadedBy: '' } }), 'Belirtilmemiş');
  assert.equal(qcPhotoUploader({ attachment: { ...attachment('a'), uploadedBy: undefined } }), 'Belirtilmemiş');
});

test('ekran galerisi geniş ekranda beş sütun, telefon ve tablette uyarlanabilir düzen kullanır', () => {
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol-formlari/raporlar/page.tsx'), 'utf8');
  assert.match(page, /grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5/);
  assert.match(QC_PHOTO_REPORT_CSS, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

test('PDF doğrudan oluşturulur, gruplar korunur, her görsel ve ekleyen kişi kaydedilir', async () => {
  const records = Array.from({ length: 5 }, (_, i) => record(`r${i}`, 'a'));
  records.push(record('second', 'b'));
  const groups = buildQCPhotoReport(records, [template('a', '9 mm'), template('b', '5.56 mm', 1)], '2026-10-29', '2026-10-29');
  const fontBase64 = fs.readFileSync(path.resolve(__dirname, '../public/fonts/NotoSans-Regular.ttf')).toString('base64');
  const image = { data: 'data:image/png;base64,' + fs.readFileSync(path.resolve(__dirname, '../public/MEDEF_LOGO.png')).toString('base64'), format: 'PNG', width: 600, height: 200 };
  const progress = [];
  const { pdf, warnings } = await createQCPhotoReportPdf(groups, '2026-10-29', '2026-10-29', { fontBase64, logo: image, loadPhoto: async () => image, onProgress: (done, total) => progress.push([done, total]) });
  assert.equal(pdf.getNumberOfPages(), 3);
  assert.equal(warnings.length, 0);
  assert.equal(pdf.internal.pageSize.getWidth(), 297.0000833333333);
  assert.deepEqual(progress.at(-1), [6, 6]);
  assert.ok(pdf.output('arraybuffer').byteLength > 1000);
});

test('indirilemeyen görsel PDF’de eksikliği işaretler, iptal edilen rapor üretilmez', async () => {
  const groups = buildQCPhotoReport([record('a', 'a')], [template('a', '9 mm')], '2026-10-29', '2026-10-29');
  const fontBase64 = fs.readFileSync(path.resolve(__dirname, '../public/fonts/NotoSans-Regular.ttf')).toString('base64');
  const { pdf, warnings } = await createQCPhotoReportPdf(groups, '2026-10-29', '2026-10-29', { fontBase64, loadPhoto: async () => { throw new Error('network'); } });
  assert.equal(pdf.getNumberOfPages(), 1);
  assert.equal(warnings.length, 1);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(createQCPhotoReportPdf(groups, '2026-10-29', '2026-10-29', { fontBase64, signal: controller.signal, loadPhoto: async () => { throw new Error('should not load'); } }), /iptal/);
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol-formlari/raporlar/page.tsx'), 'utf8');
  assert.match(page, /PDF İndir/);
  assert.match(page, /import\('@\/lib\/quality-photo-report-download'\)/);
  assert.match(page, /Ekleyen: \{qcPhotoUploader\(photo\)\}/);
});
