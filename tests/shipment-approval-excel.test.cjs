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
      { allocations: [allocation('LOT-001', 4), allocation('LOT-002', 6)], notes: 'Örnek not', approvalForm: { receiver: 'Örnek Alıcı', netWeightKg: 120, grossWeightKg: 145 } },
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
    for (const address of ['B4', 'G15', 'J15', 'M15', 'B26', 'N26']) {
      assert.equal(sheet.getCell(address).fill.fgColor.argb, 'FFD0CECE');
    }
    assert.equal(sheet.getCell('O4').border.right.style, 'medium');
    assert.equal(sheet.getCell('O24').border.bottom.style, 'medium');
    assert.equal(sheet.getCell('C27').border.bottom.style, 'thin');
    assert.equal(sheet.getImages().length, 1);
    assert.deepEqual(sheet.getImages()[0].range.ext, { width: 155, height: 55 });
    assert.equal(sheet.pageSetup.paperSize, 9);
    assert.equal(sheet.pageSetup.fitToWidth, 1);
    assert.equal(sheet.pageSetup.fitToHeight, 1);
    assert.equal(sheet.properties.defaultRowHeight, 31.2);
    assert.deepEqual([1, 2, 3].map(row => sheet.getRow(row).height), [33, 33, 33]);
    assert.equal(sheet.getRow(4).height, 40.8);
    assert.equal(sheet.getRow(25).height, 28.8);
    assert.equal(sheet.getRow(26).height, 52.8);
    assert.equal(sheet.getRow(27).height, 57.6);
    for (const row of [17, 19, 21, 23]) {
      for (const column of ['G', 'J', 'M']) assert.equal(sheet.getCell(column + row).value, null);
    }
  }
  assert.equal(first.getCell('G7').value, 'Örnek Alıcı');
  assert.equal(first.getCell('G9').value, 120);
  assert.equal(first.getCell('G11').value, 145);
  assert.equal(first.getCell('G9').alignment.horizontal, 'left');
  assert.equal(first.getCell('G11').alignment.horizontal, 'left');
  assert.equal(first.getCell('I27').alignment.horizontal, 'center');
  assert.equal(first.getCell('F27').value, 'SKU-001');
  assert.equal(first.getCell('G28').value, 'LOT-002');
  assert.deepEqual(first.getCell('L27').value, { formula: 'SUM(I27:I28)', result: 10 });
  assert.deepEqual(first.getCell('N27').value, { formula: 'SUM(J27:J28)', result: 1000 });
  assert.match(first.getCell('B30').value, /Örnek not/);
  assert.equal(first.getRow(30).height, 66);
  assert.equal(first.pageSetup.printArea, 'B1:O30');
  assert.equal(second.getCell('G7').value, 'Varsayılan Alıcı');
  assert.equal(second.getCell('G27').value, '');
  assert.equal(second.getCell('N27').result, 0);
});
