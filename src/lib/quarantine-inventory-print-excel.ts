import type { QuarantineItem } from '@/lib/data';

const COLUMNS = [
  { header: 'S.N.', width: 6 },
  { header: 'TARİH', width: 12 },
  { header: 'KARANTİNA\nKODU', width: 15 },
  { header: 'İŞ EMRİ NO', width: 13 },
  { header: 'KALİBRE', width: 11 },
  { header: 'ÜRÜN TÜRÜ', width: 16 },
  { header: 'MARKALAMA /\nGRAİN', width: 18 },
  { header: 'YAKLAŞIK ADET', width: 14 },
  { header: 'AĞIRLIK', width: 12 },
  { header: 'KARANTİNAYA ALINMA SEBEBİ', width: 44 },
] as const;

function reportDate(value: string, withTime = false) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '-';
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Asia/Famagusta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } as const : {}),
  }).format(date);
}

const fmtNum = (value: number) =>
  (Number.isFinite(value) ? value : 0).toLocaleString('tr-TR', { maximumFractionDigits: 3 });

function estimateRowHeight(texts: string[], widths: number[]): number {
  let maxLines = 1;
  texts.forEach((txt, idx) => {
    const colW = Math.max(6, widths[idx] - 2);
    const parts = String(txt || '').split(/\r?\n/);
    let lines = 0;
    for (const part of parts) {
      lines += Math.max(1, Math.ceil(part.length / colW));
    }
    if (lines > maxLines) maxLines = lines;
  });
  return Math.max(22, maxLines * 14 + 8);
}

export async function downloadQuarantinePrintableExcel(items: QuarantineItem[]) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'MEDEF ERP';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Karantina Listesi', {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.35, right: 0.35, top: 0.35, bottom: 0.35, header: 0.2, footer: 0.2 },
    },
  });

  sheet.columns = COLUMNS.map(c => ({ width: c.width }));

  const active = items
    .filter(item => item.status === 'active' && !item.deletedAt)
    .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.quarantineCode.localeCompare(b.quarantineCode, 'tr'));

  const totalQuantity = active.reduce((sum, item) => sum + (Number.isFinite(item.approxQuantity) ? item.approxQuantity : 0), 0);
  const totalWeight = active.reduce((sum, item) => sum + (Number.isFinite(item.weightKg) ? item.weightKg : 0), 0);
  const generatedAt = new Date().toISOString();

  // Row 1-2: Header with Logo + Title (matching QuarantineInventoryReport)
  sheet.mergeCells('A1:B2');
  sheet.mergeCells('C1:I2');
  sheet.mergeCells('J1:J2');
  sheet.getRow(1).height = 27;
  sheet.getRow(2).height = 27;

  const titleCell = sheet.getCell('C1');
  titleCell.value = 'KARANTİNA ALANI ÜRÜN LİSTESİ';
  titleCell.font = { name: 'Arial', size: 16, bold: true, color: { argb: 'FF111111' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // Fetch and embed /MEDEF_LOGO.png
  try {
    const res = await fetch('/MEDEF_LOGO.png');
    if (res.ok) {
      const arrayBuffer = await res.arrayBuffer();
      const imageId = workbook.addImage({
        buffer: arrayBuffer,
        extension: 'png',
      });
      sheet.addImage(imageId, {
        tl: { col: 0.12, row: 0.15 },
        ext: { width: 122, height: 58 },
      });
    }
  } catch {
    // Logo optional if offline
  }

  // Row 3: Meta info
  sheet.mergeCells('A3:E3');
  sheet.mergeCells('F3:J3');
  sheet.getRow(3).height = 20;
  const metaLeft = sheet.getCell('A3');
  metaLeft.value = `Karantinadaki ürün: ${active.length}`;
  metaLeft.font = { name: 'Arial', size: 9, color: { argb: 'FF111111' } };
  metaLeft.alignment = { horizontal: 'left', vertical: 'middle' };

  const metaRight = sheet.getCell('F3');
  metaRight.value = `Rapor tarihi: ${reportDate(generatedAt, true)}`;
  metaRight.font = { name: 'Arial', size: 9, color: { argb: 'FF111111' } };
  metaRight.alignment = { horizontal: 'right', vertical: 'middle' };

  // Row 4: Table header
  const thinBorder = { style: 'thin' as const, color: { argb: 'FF333333' } };
  const cellBorder = { top: thinBorder, left: thinBorder, bottom: thinBorder, right: thinBorder };

  const headerRow = sheet.getRow(4);
  headerRow.height = 30;
  COLUMNS.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = col.header;
    cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF111111' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE9E9E9' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = cellBorder;
  });

  // Repeat rows 1..4 on every printed page
  sheet.pageSetup.printTitlesRow = '1:4';

  const colWidths = COLUMNS.map(c => c.width);

  // Data rows
  if (active.length === 0) {
    const emptyRow = sheet.getRow(5);
    sheet.mergeCells('A5:J5');
    emptyRow.height = 28;
    const cell = emptyRow.getCell(1);
    cell.value = 'Aktif karantina kaydı bulunmuyor.';
    cell.font = { name: 'Arial', size: 9, color: { argb: 'FF444444' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    for (let c = 1; c <= 10; c++) emptyRow.getCell(c).border = cellBorder;
  } else {
    active.forEach((item, index) => {
      const rowNum = 5 + index;
      const row = sheet.getRow(rowNum);
      const markingGrain = [item.marking, item.grain].filter(Boolean).join(' / ') || '-';
      const qty = Number.isFinite(item.approxQuantity) ? item.approxQuantity : 0;
      const weight = Number.isFinite(item.weightKg) ? item.weightKg : 0;
      const reason = item.reason || '-';

      const rawValues: (string | number)[] = [
        index + 1,
        reportDate(item.entryDate),
        item.quarantineCode || '-',
        item.workOrderNumber || '-',
        item.caliber || '-',
        item.productType || '-',
        markingGrain,
        qty,
        `${fmtNum(weight)} kg`,
        reason,
      ];

      row.height = estimateRowHeight(rawValues.map(String), colWidths);

      rawValues.forEach((val, idx) => {
        const cell = row.getCell(idx + 1);
        cell.value = val;
        cell.font = { name: 'Arial', size: 9, color: { argb: 'FF111111' } };
        cell.border = cellBorder;
        cell.alignment = {
          horizontal: idx === 9 ? 'left' : 'center',
          vertical: 'middle',
          wrapText: true,
        };
        if (idx === 7) {
          cell.numFmt = '#,##0';
        }
      });
    });
  }

  // Totals row
  const totalsRowIdx = 5 + Math.max(1, active.length) + 1;
  sheet.mergeCells(`A${totalsRowIdx}:J${totalsRowIdx}`);
  const totalsRow = sheet.getRow(totalsRowIdx);
  totalsRow.height = 22;
  const totalsCell = totalsRow.getCell(1);
  totalsCell.value = `Toplam: ${fmtNum(totalQuantity)} adet · ${fmtNum(totalWeight)} kg`;
  totalsCell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF111111' } };
  totalsCell.alignment = { horizontal: 'right', vertical: 'middle' };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `karantina-alani-urun-listesi-${today}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
