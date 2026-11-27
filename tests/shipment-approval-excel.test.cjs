const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const ExcelJS = require('exceljs');

function load(file) {
  const filename = path.resolve(__dirname, '../src/lib', file + '.ts');
  const compiled = new Module(filename, module);
  compiled.paths = module.paths;
  const original = compiled.require.bind(compiled);
  compiled.require = id => id === '@/lib/shipment-planning' ? load('shipment-planning') : original(id);
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  return compiled.exports;
}

test('Excel formu referansın dolgularını, dış çizgilerini ve ayrı palet sekmelerini korur', async () => {
  const { buildShipmentApprovalWorkbook } = load('shipment-approval-excel');
  const allocation = (lotNumber, boxCount) => ({
    lotId: lotNumber, lotNumber, productName: 'Örnek Ürün', boxCount, totalQuantity: boxCount * 100,
  });
  const source = {
    sku: 'SKU-001', productName: 'Örnek Ürün', customerName: 'Varsayılan Alıcı',
    pallets: [
      { allocations: [allocation('LOT-001', 4), allocation('00001234', 6)], notes: 'Örnek not', approvalForm: { receiver: 'Örnek Alıcı', netWeightKg: 120, grossWeightKg: 145 } },
      { allocations: [] },
    ],
  };
  const logo = fs.readFileSync(path.resolve(__dirname, '../public/MEDEF_LOGO.png'));
  const workbook = await buildShipmentApprovalWorkbook(source, 'Örnek Markalama', logo.buffer.slice(logo.byteOffset, logo.byteOffset + logo.byteLength));
  const data = await workbook.xlsx.writeBuffer();
  const reopened = new ExcelJS.Workbook();
  await reopened.xlsx.load(data);
  assert.deepEqual(reopened.worksheets.map(sheet => sheet.name), ['Palet 1', 'Palet 2']);
  const [first, second] = reopened.worksheets;
  for (const sheet of [first, second]) {
    for (const address of ['B2', 'G8', 'J8', 'M8', 'B14', 'N14']) {
      assert.equal(sheet.getCell(address).fill.fgColor.argb, 'FFD0CECE');
    }
    assert.equal(sheet.getCell('O2').border.right.style, 'medium');
    assert.equal(sheet.getCell('O12').border.bottom.style, 'medium');
    assert.equal(sheet.getCell('C15').border.bottom.style, 'thin');
    assert.equal(sheet.getImages().length, 1);
    assert.deepEqual(sheet.getImages()[0].range.ext, { width: 155, height: 55 });
    assert.equal(sheet.pageSetup.paperSize, 9);
    assert.equal(sheet.pageSetup.fitToWidth, 1);
    assert.equal(sheet.pageSetup.fitToHeight, 1);
    assert.equal(sheet.properties.defaultRowHeight, 20);
    assert.equal(sheet.getRow(1).height, 48);
    assert.equal(sheet.getRow(2).height, 26);
    assert.equal(sheet.getRow(13).height, 8);
    assert.equal(sheet.getRow(14).height, 24);
    assert.equal(sheet.getRow(15).height, 20);
    assert.equal(sheet.getCell('C15').alignment.wrapText ?? false, false);
    for (const merge of sheet.model.merges) {
      const [start, end] = merge.split(':').map(cell => cell.match(/\d+$/)[0]);
      assert.equal(start, end, `Dikey birleşim olmamalı: ${merge}`);
    }
    for (const row of [9, 10, 11, 12]) {
      for (const column of ['G', 'J', 'M']) assert.equal(sheet.getCell(column + row).value, null);
    }
  }
  assert.equal(first.getCell('G4').value, 'Örnek Alıcı');
  assert.equal(first.getCell('G5').value, 120);
  assert.equal(first.getCell('G6').value, 145);
  assert.equal(first.getCell('G5').alignment.horizontal, 'left');
  assert.equal(first.getCell('G6').alignment.horizontal, 'left');
  assert.equal(first.getCell('I15').alignment.horizontal, 'center');
  assert.equal(first.getCell('F15').value, 'SKU-001');
  assert.equal(first.getCell('F15').numFmt, '@');
  assert.equal(first.getCell('G16').value, '00001234');
  assert.equal(first.getCell('G16').numFmt, '@');
  assert.deepEqual(first.getCell('L15').value, { formula: 'SUM(I15:I16)', result: 10 });
  assert.deepEqual(first.getCell('N15').value, { formula: 'SUM(J15:J16)', result: 1000 });
  assert.equal(first.getCell('N16').value, null);
  assert.match(first.getCell('B18').value, /Örnek not/);
  assert.equal(first.getRow(18).height, 38);
  assert.equal(first.pageSetup.printArea, 'B1:O18');
  assert.equal(second.getCell('G4').value, 'Varsayılan Alıcı');
  assert.equal(second.getCell('G15').value, '');
  assert.equal(second.getCell('N15').result, 0);
});
