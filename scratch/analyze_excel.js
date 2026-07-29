const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

const EXCEL_FILE_PATH = path.join(__dirname, '..', 'Quality Control Form.xlsx');

async function analyze() {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(EXCEL_FILE_PATH);

  const sheets = ['ÖRS 9 mm', 'CUP 9 mm', 'Paketleme'];

  for (const sheetName of sheets) {
    const ws = workbook.getWorksheet(sheetName);
    if (!ws) continue;

    console.log(`\n=== SAYFA: ${sheetName} ===`);
    for (let r = 1; r <= 15; r++) {
      const row = ws.getRow(r);
      const rowVals = [];
      for (let c = 1; c <= 15; c++) {
        rowVals.push(String(row.getCell(c).value || '').trim());
      }
      console.log(`  Row ${r}:`, rowVals.map((v, i) => `${i+1}: "${v}"`).filter(v => !v.endsWith('""')));
    }
  }
}

analyze().catch(err => console.error(err));
