const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
function load(relative) {
  const filename = path.resolve(__dirname, '../src', relative);
  const compiled = new Module(filename, module); compiled.paths = module.paths;
  const original = compiled.require.bind(compiled);
  compiled.require = id => id === '@/components/ui/button' ? { Button: props => React.createElement('button', props) }
    : id === '@/components/ui/textarea' ? { Textarea: props => React.createElement('textarea', props) }
    : id === './quality-control' || id === '@/lib/quality-control' ? load('lib/quality-control.ts')
    : id === '@/components/qc-attachment-timestamp' ? load('components/qc-attachment-timestamp.tsx')
    : id === '@/lib/quality-control-report-images' ? load('lib/quality-control-report-images.ts') : original(id);
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
  return compiled.exports;
}
const { QCAttachmentGallery } = load('components/qc-attachment-gallery.tsx');
const { expandQCChanges } = load('lib/quality-control-autosave.ts');
const { qcBackupSnapshot } = load('lib/quality-control-backup.ts');
const attachment = { id: 'photo', name: 'original.jpg', url: 'https://example.com/photo', storagePath: 'quality-control/record/photo', uploadedAt: '', uploadedBy: '' };
const noop = () => {};
test('giriş ve form kayıtlarında görselin eklenme tarihi KKTC saatine göre gösterilir', () => {
  const { QCRecordPhotos } = load('components/qc-record-photos.tsx');
  const photo = { ...attachment, uploadedAt: '2026-10-29T18:16:00Z', uploadedBy: 'Kalite Personeli' };
  const entry = renderToStaticMarkup(React.createElement(QCAttachmentGallery, { attachments: [photo], notes: {}, editable: false, onNoteChange: noop, onRemove: noop }));
  const record = renderToStaticMarkup(React.createElement(QCRecordPhotos, { record: { attachments: [photo] } }));
  for (const html of [entry, record]) {
    assert.match(html, /29.10.2026/);
    assert.match(html, /20:16/);
    assert.match(html, /dateTime="2026-10-29T18:16:00.000Z"/);
    assert.match(html, /KKTC saati/);
  }
  const { QCAttachmentTimestamp } = load('components/qc-attachment-timestamp.tsx');
  for (const uploadedAt of ['', undefined, 'invalid']) assert.match(renderToStaticMarkup(React.createElement(QCAttachmentTimestamp, { uploadedAt })), /Belirtilmemiş/);
});
test('each photo has a labelled multiline caption without overwriting the original filename', () => {
  const html = renderToStaticMarkup(React.createElement(QCAttachmentGallery, { attachments: [attachment], notes: { photo: 'Kovan yüzeyinde çizik' }, editable: true, onNoteChange: noop, onRemove: noop }));
  assert.match(html, /<textarea/); assert.match(html, /maxLength="150"/i);
  assert.match(html, /Kovan yüzeyinde çizik/); assert.match(html, /original.jpg/);
  assert.match(html, /for="qc-photo-note-photo"/);
  assert.match(html, /ekini kaldır/); assert.doesNotMatch(html, /disabled/);
});
test('read-only users can see captions but cannot edit or remove photos', () => {
  const html = renderToStaticMarkup(React.createElement(QCAttachmentGallery, { attachments: [attachment], notes: { photo: 'Açıklama' }, editable: false, onNoteChange: noop, onRemove: noop }));
  assert.match(html, /disabled/); assert.match(html, /Açıklama/); assert.doesNotMatch(html, /ekini kaldır/);
});
test('caption autosave uses per-photo leaf fields, not replacement of the whole attachment list', () => {
  assert.deepEqual(expandQCChanges({ 'attachmentNotes.photo': 'Çizik' }), { attachmentNotes: { photo: 'Çizik' } });
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol-formlari/giris/page.tsx'), 'utf8');
  assert.match(source, /queue\(\{ \[`attachmentNotes\.\$\{id\}`\]: value \}\)/);
  assert.match(source, /setAttachmentNotes\(saved\?\.attachmentNotes \|\| \{\}\)/);
  assert.match(source, /\[`attachmentNotes\.\$\{attachment.id\}`\]: deleteField\(\)/);
});
test('caption changes alter backup content and survive record normalization', () => {
  const template = { id: 't', name: 'Test', process: 'Test', controlHours: [], parameters: [] };
  const record = { id: 'record', date: '2026-10-07', shift: 'Vardiya 1', templateId: 't', templateName: 'Test', templateSnapshot: template, attachments: [attachment] };
  const before = qcBackupSnapshot([record]);
  const after = qcBackupSnapshot([{ ...record, attachmentNotes: { photo: 'Uygunsuzluk açıklaması' } }]);
  assert.notEqual(before, after); assert.match(after, /Uygunsuzluk açıklaması/);
});
test('manual and scheduled PDFs use caption text, with original filename fallback', () => {
  const browser = fs.readFileSync(path.resolve(__dirname, '../src/lib/quality-control-pdf.ts'), 'utf8');
  const server = fs.readFileSync(path.resolve(__dirname, '../src/lib/quality-control-server-pdf.ts'), 'utf8');
  assert.match(browser, /record.attachmentNotes\?\.\[attachment.id\]\?\.trim\(\) \|\| attachment.name/);
  assert.match(server, /record.attachmentNotes\?\.\[photo.id\]\?\.trim\(\) \|\| photo.name/);
});
