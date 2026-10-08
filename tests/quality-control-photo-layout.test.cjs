const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const sharp = require('sharp');
function load(name) {
  const filename = path.resolve(__dirname, '../src/lib', `${name}.ts`);
  const compiled = new Module(filename, module); compiled.paths = module.paths;
  const original = compiled.require.bind(compiled);
  compiled.require = id => id.startsWith('./quality-control') ? load(id.slice(2)) : original(id);
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
  return compiled.exports;
}
const { qcPhotoGrid } = load('quality-control-report-images');
test('all photo cells fit one sheet for any tested attachment count', () => {
  for (const count of [1, 4, 5, 12, 40, 100, 1000]) {
    const grid = qcPhotoGrid(count, 281, 168, 4);
    assert.ok(grid.columns * grid.rows >= count);
    assert.ok(grid.cellWidth > 0 && grid.cellHeight > 0);
    assert.ok(grid.columns * grid.cellWidth + (grid.columns - 1) * grid.gap <= 281.000001);
    assert.ok(grid.rows * grid.cellHeight + (grid.rows - 1) * grid.gap <= 168.000001);
  }
});
test('server PDF keeps twelve photos with uploader names on one additional page', async () => {
  const { createServerQCReport } = load('quality-control-server-pdf');
  const image = await sharp({ create: { width: 700, height: 400, channels: 3, background: '#a8c4da' } }).png().toBuffer();
  const previous = global.fetch;
  global.fetch = async () => new Response(image, { headers: { 'Content-Type': 'image/png' } });
  try {
    const template = { id: 'template', name: '9 mm Kontrol', process: 'Test', controlHours: ['09:30'], parameters: [{ id: 'a', name: 'Boy ölçümü', tolerance: '10 ± 1', machineNo: '1', equipment: 'Kumpas' }] };
    const record = { id: 'record', templateId: template.id, templateName: template.name, date: '2026-10-08', shift: 'Vardiya 1', measurements: { '09:30': { a: { min: '10', max: '10.1' } } }, inspectors: {}, paramNotes: {}, attachments: Array.from({ length: 12 }, (_, index) => ({ id: `image${index}`, name: `Görsel ${index + 1}`, storagePath: `quality-control/record/image${index}`, url: `https://firebasestorage.googleapis.com/v0/b/retim-takip.firebasestorage.app/o/${encodeURIComponent(`quality-control/record/image${index}`)}?alt=media&token=test`, uploadedBy: `Personel ${index + 1}` })), attachmentNotes: {} };
    const pdf = await createServerQCReport([record], [template]);
    assert.equal((pdf.toString('latin1').match(/\/Type \/Page\b/g) || []).length, 2);
    if (process.env.QC_PHOTO_QA_OUTPUT) fs.writeFileSync(process.env.QC_PHOTO_QA_OUTPUT, pdf);
    const client = fs.readFileSync(path.resolve(__dirname, '../src/lib/quality-control-pdf.ts'), 'utf8');
    assert.doesNotMatch(client, /attachments.slice\(offset|offset < attachments.length/);
    assert.match(client, /attachment.uploadedBy/);
  } finally { global.fetch = previous; }
});
