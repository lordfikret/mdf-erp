import { NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import ExcelJS from 'exceljs';

function argbToHex(colorObj: any): string | undefined {
  if (!colorObj) return undefined;
  let argb = "";
  if (typeof colorObj === 'string') {
    argb = colorObj;
  } else if (colorObj.argb) {
    argb = colorObj.argb;
  } else if (colorObj.theme !== undefined) {
    // If it is a theme color, we can return a default fallback gray/indigo style or try to parse
    return undefined;
  }
  
  if (argb && argb.length === 8) {
    return `#${argb.substring(2)}`; // Skip alpha
  }
  return undefined;
}

function resolveTemplatePath(workspaceRoot: string, filename: string): string | null {
  const dirPath = path.join(workspaceRoot, "Üretim Kontrol Formları");
  if (!fs.existsSync(dirPath)) return null;

  const directPath = path.join(dirPath, filename);
  if (fs.existsSync(directPath)) return directPath;

  const files = fs.readdirSync(dirPath);
  const matchedFile = files.find(f => f.startsWith(filename) && !f.startsWith('~$'));
  if (matchedFile) return path.join(dirPath, matchedFile);

  const normalizedSearch = filename.trim().toLowerCase();
  const matchedFileNormalized = files.find(f => 
    f.toLowerCase().startsWith(normalizedSearch) && !f.startsWith('~$')
  );
  if (matchedFileNormalized) return path.join(dirPath, matchedFileNormalized);

  return null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const filename = searchParams.get('filename');
  const sheetIndexStr = searchParams.get('sheetIndex') || '0';

  if (!filename) {
    return new NextResponse("Filename parametresi zorunludur", { status: 400 });
  }

  try {
    const workspaceRoot = process.cwd();
    const filePath = resolveTemplatePath(workspaceRoot, filename);

    if (!filePath) {
      return new NextResponse("Excel dosyası bulunamadı", { status: 404 });
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);

    const sheetIndex = parseInt(sheetIndexStr, 10);
    const worksheet = workbook.worksheets[sheetIndex] || workbook.worksheets[0];

    if (!worksheet) {
      return new NextResponse("Çalışma sayfası bulunamadı", { status: 404 });
    }

    // Merged Cells Map oluşturma
    const mergesMap: Record<string, { isMaster: boolean, masterAddress: string, rowSpan?: number, colSpan?: number }> = {};
    
    // ExcelJS'te birleştirilmiş hücreler worksheet.model.merges içinde bulunur
    const merges = worksheet.model.merges || [];
    merges.forEach(mergeRangeStr => {
      // Örn: "A1:B2" -> startCell A1, endCell B2
      const parts = mergeRangeStr.split(':');
      if (parts.length === 2) {
        const startCell = worksheet.getCell(parts[0]);
        const endCell = worksheet.getCell(parts[1]);
        
        const startRow = Number(startCell.row);
        const startCol = Number(startCell.col);
        const endRow = Number(endCell.row);
        const endCol = Number(endCell.col);

        const masterAddress = parts[0];
        
        // Bu aralıktaki tüm hücreleri işaretleyelim
        for (let r = startRow; r <= endRow; r++) {
          for (let c = startCol; c <= endCol; c++) {
            const cellAddress = worksheet.getRow(r).getCell(c).address;
            const isMaster = r === startRow && c === startCol;
            
            mergesMap[cellAddress] = {
              isMaster,
              masterAddress,
              rowSpan: isMaster ? (endRow - startRow + 1) : undefined,
              colSpan: isMaster ? (endCol - startCol + 1) : undefined
            };
          }
        }
      }
    });

    // Satır ve Sütun sınırlarını belirleyelim (Max 100 satır, 30 sütun güvenlik sınırı)
    let maxRow = Math.min(worksheet.rowCount || 50, 100);
    let maxCol = Math.min(worksheet.columnCount || 20, 35);

    // Eğer sayfa boş görünüyorsa default sınırlar verelim
    if (maxRow < 10) maxRow = 45;
    if (maxCol < 5) maxCol = 25;

    // Sütun genişliklerini hesaplayalım
    const colWidths: number[] = [];
    for (let c = 1; c <= maxCol; c++) {
      const col = worksheet.getColumn(c);
      const widthInChars = col.width !== undefined ? Number(col.width) : 10;
      const widthInPx = Math.round(widthInChars * 8.5); // 1 karakter ~ 8.5px
      colWidths.push(widthInPx);
    }

    const rowsData: any[] = [];

    for (let r = 1; r <= maxRow; r++) {
      const row = worksheet.getRow(r);
      const rowCells: any[] = [];

      // Satır yüksekliğini hesaplayalım
      const heightInPoints = row.height !== undefined ? Number(row.height) : 20;
      const heightInPx = Math.round(heightInPoints * 1.33); // 1 pt ~ 1.33px

      for (let c = 1; c <= maxCol; c++) {
        const cell = row.getCell(c);
        const address = cell.address;
        const mergeInfo = mergesMap[address];

        // Eğer bu hücre bir birleştirmenin parçasıysa ve master değilse, HTML'de yer kaplamayacak (colSpan/rowSpan master hücresinde çözülecek)
        const isHidden = mergeInfo ? !mergeInfo.isMaster : false;

        let cellValue = cell.value;
        let displayValue = "";
        let formula = undefined;

        // Formülleri ve zengin metinleri ayıklayalım
        if (cellValue && typeof cellValue === 'object') {
          if ('formula' in cellValue) {
            formula = cellValue.formula;
            cellValue = cellValue.result !== undefined ? cellValue.result : '';
          } else if ('richText' in cellValue) {
            cellValue = (cellValue.richText as any[]).map(t => t.text).join('');
          }
        }

        if (cellValue !== null && cellValue !== undefined) {
          // Saat kesirlerini formatlama
          if (c === 1 && typeof cellValue === 'number' && cellValue < 1 && cellValue > 0) {
            const totalMinutes = Math.round(cellValue * 24 * 60);
            const hrs = Math.floor(totalMinutes / 60) % 24;
            const mins = totalMinutes % 60;
            displayValue = `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
          } else if (cellValue instanceof Date) {
            displayValue = cellValue.toLocaleDateString('tr-TR');
          } else {
            displayValue = String(cellValue);
          }
        }

        // Stilleri çekelim
        const style: any = {};
        if (cell.font) {
          if (cell.font.bold) style.bold = true;
          if (cell.font.italic) style.italic = true;
          if (cell.font.size) style.fontSize = cell.font.size;
          const fontColor = argbToHex(cell.font.color);
          if (fontColor) style.fontColor = fontColor;
        }

        if (cell.fill && cell.fill.type === 'pattern' && cell.fill.pattern === 'solid') {
          const bgColor = argbToHex(cell.fill.fgColor);
          if (bgColor) style.bgColor = bgColor;
        }

        if (cell.alignment) {
          if (cell.alignment.horizontal) style.align = cell.alignment.horizontal;
          if (cell.alignment.vertical) style.valign = cell.alignment.vertical;
        }

        if (cell.border) {
          style.border = true;
        }

        rowCells.push({
          address,
          row: r,
          col: c,
          value: cellValue,
          displayValue,
          formula,
          style,
          isHidden,
          rowSpan: mergeInfo?.rowSpan,
          colSpan: mergeInfo?.colSpan
        });
      }

      rowsData.push({
        rowNumber: r,
        rowHeight: heightInPx,
        cells: rowCells
      });
    }

    return NextResponse.json({
      sheetName: worksheet.name,
      sheetNames: workbook.worksheets.map(w => w.name),
      rowCount: maxRow,
      colCount: maxCol,
      colWidths,
      rows: rowsData
    });

  } catch (error: any) {
    console.error("Excel şablonu çözümlenirken hata:", error);
    return new NextResponse(`Çözümleme hatası: ${error.message}`, { status: 500 });
  }
}
