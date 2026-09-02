import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import path from 'path';
import fs from 'fs';

export const dynamic = 'force-dynamic';

// Excel dosyasının konumu
const EXCEL_FILE_PATH = path.join(process.cwd(), 'Quality Control Form.xlsx');

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sheetName = searchParams.get('sheet');

    if (!fs.existsSync(EXCEL_FILE_PATH)) {
      return NextResponse.json({ error: 'Quality Control Form.xlsx dosyası bulunamadı.' }, { status: 404 });
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(EXCEL_FILE_PATH);

    // 1. Eğer sayfa adı belirtilmemişse, geçerli tüm kalite sayfalarını listele
    if (!sheetName) {
      const ignoredSheets = ['STATISTICS', 'MENÜ', 'BACKUP', 'HATALAR', 'VERİ'];
      const sheets = workbook.worksheets
        .map(w => w.name)
        .filter(name => !ignoredSheets.includes(name));
      return NextResponse.json({ sheets });
    }

    // 2. Belirli bir sayfayı detaylı olarak oku ve parametreleri parse et
    const worksheet = workbook.getWorksheet(sheetName);
    if (!worksheet) {
      return NextResponse.json({ error: `"${sheetName}" sayfası bulunamadı.` }, { status: 404 });
    }

    const parameters: any[] = [];
    const controlHours: string[] = [];

    // Satır 8'den kontrol saatlerini topla (Kolon 6 ve sonrasından başlar)
    const hourRow = worksheet.getRow(8);
    let hourColIndex = 6;
    
    // Bazı sayfalarda (örneğin Lead Core) "Hat" kolonu olmayabilir, bu durumda saat kolonlarının başlangıç indeksini dinamik bulalım.
    // Satır 7'deki başlıkları kontrol edelim
    const headerRow = worksheet.getRow(7);
    let hatColumnExists = false;
    let tolerancesColIndex = 4;
    let equipmentColIndex = 5;

    headerRow.eachCell((cell, colNumber) => {
      const val = String(cell.value || '').toLowerCase();
      if (val.includes('hat')) {
        hatColumnExists = true;
      }
      if (val.includes('tolerans')) {
        tolerancesColIndex = colNumber;
      }
      if (val.includes('ekipman')) {
        equipmentColIndex = colNumber;
      }
      if (val.includes('saat')) {
        // Kontrol saatlerinin başladığı kolon indexini bulalım (ilk saat kelimesi)
        if (colNumber < hourColIndex) {
          hourColIndex = colNumber;
        }
      }
    });

    // Kontrol saatlerini listele (Min/Max birleşik sütunları için tekilleştirerek alıyoruz)
    const seenHours = new Set<string>();
    hourRow.eachCell((cell, colNumber) => {
      if (colNumber >= hourColIndex) {
        let val = cell.value;
        if (val) {
          let timeStr = '';
          if (val instanceof Date) {
            // Tarih objesiyse saati al (Örn: 09:30)
            const hours = String(val.getUTCHours()).padStart(2, '0');
            const minutes = String(val.getUTCMinutes()).padStart(2, '0');
            timeStr = `${hours}:${minutes}`;
          } else {
            timeStr = String(val).trim();
          }
          if (timeStr && !seenHours.has(timeStr)) {
            seenHours.add(timeStr);
            controlHours.push(timeStr);
          }
        }
      }
    });

    // Satır 10 ve sonrasını parametre olarak parse et
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber >= 10) {
        const paramName = String(row.getCell(1).value || '').trim();
        const machineNo = String(row.getCell(2).value || '').trim();
        let hatNo = '';
        let tolerance = '';
        let equipment = '';

        if (hatColumnExists) {
          hatNo = String(row.getCell(3).value || '').trim();
          tolerance = String(row.getCell(tolerancesColIndex).value || '').trim();
          equipment = String(row.getCell(equipmentColIndex).value || '').trim();
        } else {
          tolerance = String(row.getCell(tolerancesColIndex).value || '').trim();
          equipment = String(row.getCell(equipmentColIndex).value || '').trim();
        }

        // Eğer parametre adı boş değilse listeye ekle
        if (paramName) {
          parameters.push({
            id: `${rowNumber}`,
            rowNumber,
            paramName,
            machineNo,
            hatNo,
            tolerance,
            equipment
          });
        }
      }
    });

    return NextResponse.json({
      sheetName,
      controlHours,
      parameters,
      hatColumnExists
    });

  } catch (error: any) {
    console.error("Kalite şablonu okuma API hatası:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
