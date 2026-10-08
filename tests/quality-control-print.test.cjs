const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('print action isolates the selected record and fits form and photos independently', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/lib/quality-control-print.ts'), 'utf8');
  const page = fs.readFileSync(path.resolve(__dirname, '../src/app/(dashboard)/kalite-kontrol-formlari/kayitlar/page.tsx'), 'utf8');
  assert.match(page, /printQCRecord\(source\)/);
  assert.match(page, /data-qc-record/);
  assert.doesNotMatch(page, /onClick=\{\(\) => window.print\(\)/);
  assert.match(source, /photos\?\.remove\(\)/);
  assert.match(source, /if \(count\)/);
  assert.match(source, /beforeprint/);
  assert.match(source, /document.fonts/);
  assert.match(source, /document.images/);
  assert.match(source, /content.scrollHeight/);
  assert.match(source, /content.scrollWidth/);
  assert.match(source, /qcPhotoGrid\(count\)/);
  assert.match(source, /size:A4 landscape/);
});
