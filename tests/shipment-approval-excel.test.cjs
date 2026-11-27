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
    for (const address of ['B4', 'G10', 'J10', 'M10', 'B16', 'N16']) {
      assert.equal(sheet.getCell(address).fill.fgColor.argb, 'FFD0CECE');
    }
    assert.equal(sheet.getCell('O4').border.right.style, 'medium');
    assert.equal(sheet.getCell('O14').border.bottom.style, 'medium');
    assert.equal(sheet.getCell('C17').border.bottom.style, 'thin');
    assert.equal(sheet.getCell('C17').alignment.wrapText, true);
    for (const merge of sheet.model.merges) {
      const [start, end] = merge.split(':').map(cell => Number(cell.match(/\d+$/)[0]));
      if (start >= 5 && start <= 14) assert.equal(start, end, `Alan tek Excel satırında olmalı: ${merge}`);
    }
    assert.equal(sheet.getImages().length, 1);
    assert.deepEqual(sheet.getImages()[0].range.ext, { width: 155, height: 55 });
    assert.equal(sheet.pageSetup.paperSize, 9);
    assert.equal(sheet.pageSetup.fitToWidth, 1);
    assert.equal(sheet.pageSetup.fitToHeight, 1);
    assert.equal(sheet.properties.defaultRowHeight, 31.2);
    assert.deepEqual([1, 2, 3].map(row => sheet.getRow(row).height), [30, 30, 30]);
    assert.equal(sheet.getRow(4).height, 40.8);
    assert.equal(sheet.getRow(15).height, 28.8);
    assert.equal(sheet.getRow(16).height, 52.8);
    assert.equal(sheet.getCell('B16').font.size, 10);
    assert.equal(sheet.getCell('B16').alignment.wrapText ?? false, false);
    assert.equal(sheet.getRow(17).height, 57.6);
    for (const row of [11, 12, 13, 14]) {
      for (const column of ['G', 'J', 'M']) assert.equal(sheet.getCell(column + row).value, null);
    }
  }
  assert.equal(first.getCell('G6').value, 'Örnek Alıcı');
  assert.equal(first.getCell('G7').value, 120);
  assert.equal(first.getCell('G8').value, 145);
  assert.equal(first.getCell('G7').alignment.horizontal, 'left');
  assert.equal(first.getCell('G8').alignment.horizontal, 'left');
  assert.equal(first.getCell('I17').alignment.horizontal, 'center');
  assert.equal(first.getCell('F17').value, 'SKU-001');
  assert.equal(first.getCell('G18').value, '00001234');
  assert.equal(first.getCell('B18').master.address, 'B17');
  assert.deepEqual(first.getCell('L17').value, { formula: 'SUM(I17:I18)', result: 10 });
  assert.deepEqual(first.getCell('N17').value, { formula: 'SUM(J17:J18)', result: 1000 });
  assert.match(first.getCell('B20').value, /Örnek not/);
  assert.equal(first.getRow(20).height, 66);
  assert.equal(first.pageSetup.printArea, 'B1:O20');
  assert.equal(second.getCell('G6').value, 'Varsayılan Alıcı');
  assert.equal(second.getCell('G17').value, '');
  assert.equal(second.getCell('N17').result, 0);
});

test('beş Excel alanı birbirinden bağımsız çıkarılabilir; lot ve toplamlar korunur', async () => {
  const { buildShipmentApprovalWorkbook } = load('shipment-approval-excel');
  const source = {
    sku: 'SKU-ÖZEL', productName: 'Örnek Ürün', customerName: 'Örnek Alıcı',
    pallets: [{ allocations: [{ lotId: 'lot-1', lotNumber: '00001234', boxCount: 4, totalQuantity: 400 }], approvalForm: { netWeightKg: 120 } }],
  };
  const options = [
    ['heading', 'MEDEF SAVUNMA SANAYİ VE DIŞ TİCARET A.Ş.'], ['sender', 'SENDER'], ['receiver', 'RECEIVER'],
    ['sku', 'SKU'], ['ballisticCheck', 'Ballistic Check'],
  ];
  const cases = options.map(([key]) => ({ [key]: false }));
  cases.push(Object.fromEntries(options.map(([key]) => [key, false])));
  for (const fields of cases) {
    const output = await buildShipmentApprovalWorkbook(source, 'Örnek Markalama', undefined, fields);
    const reopened = new ExcelJS.Workbook();
    await reopened.xlsx.load(await output.xlsx.writeBuffer());
    const sheet = reopened.getWorksheet(1);
    const values = new Set();
    sheet.eachRow(row => row.eachCell(cell => values.add(cell.value)));
    for (const [key, label] of options) assert.equal(values.has(label), fields[key] !== false, label);
    assert.equal(values.has(source.sku), fields.sku !== false);
    assert.equal(values.has(source.customerName), fields.receiver !== false);
    const title = sheet.getCell(fields.heading === false ? 'B1' : 'B4');
    assert.equal(title.value, 'SHIPMENT APPROVAL FORM');
    assert.equal(title.fill.fgColor.argb, 'FFD0CECE');
    if (fields.heading === false) assert.equal(sheet.getCell('B2').value, fields.sender === false ? 'NET WEIGHT (kg)' : 'SENDER');
    const headerRow = 16 - (fields.heading === false ? 3 : 0) - ['sender', 'receiver', 'ballisticCheck'].filter(key => fields[key] === false).length;
    assert.equal(sheet.getCell(`B${headerRow}`).value, 'PALLET');
    assert.equal(sheet.getCell(`G${headerRow + 1}`).value, '00001234');
    assert.equal(sheet.getCell(`E${headerRow + 1}`).value, 'Örnek Markalama');
    assert.deepEqual(sheet.getCell(`N${headerRow + 1}`).value, { formula: `SUM(J${headerRow + 1}:J${headerRow + 1})`, result: 400 });
  }
});
