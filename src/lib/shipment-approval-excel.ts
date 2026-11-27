import type { Border, Borders, Workbook, Worksheet } from 'exceljs';
import type { Shipment } from '@/lib/store';
import { getPalletBoxCount, getPalletQuantity, groupPalletAllocations } from '@/lib/shipment-planning';

const gray = 'FFD0CECE';
const thin: Partial<Border> = { style: 'thin', color: { argb: 'FF000000' } };
const medium: Partial<Border> = { ...thin, style: 'medium' };
const outline: Partial<Borders> = { top: medium, bottom: medium, left: medium, right: medium };
const qualityColumns = [[2, 6], [7, 9], [10, 12], [13, 15]] as const;
const palletColumns = [[2, 2], [3, 4], [5, 5], [6, 6], [7, 8], [9, 9], [10, 11], [12, 13], [14, 15]] as const;

function cellBlock(sheet: Worksheet, top: number, left: number, bottom: number, right: number,
  value: string | number | null, options: {
    fill?: string; bold?: boolean; size?: number; center?: boolean; wrap?: boolean; border?: Partial<Borders>;
  } = {}) {
  if (bottom > top || right > left) sheet.mergeCellsWithoutStyle(top, left, bottom, right);
  const master = sheet.getCell(top, left);
  master.value = value;
  const border = { top: thin, bottom: thin, left: thin, right: thin, ...options.border };
  for (let row = top; row <= bottom; row++) {
    for (let column = left; column <= right; column++) {
      const cell = sheet.getCell(row, column);
      // Store the full outline on the merge master and the exposed sides on its edges.
      cell.border = cell === master ? border : {
        ...(row === top ? { top: border.top } : {}),
        ...(row === bottom ? { bottom: border.bottom } : {}),
        ...(column === left ? { left: border.left } : {}),
        ...(column === right ? { right: border.right } : {}),
      };
      if (options.fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: options.fill } };
    }
  }
  master.font = { name: 'Arial', size: options.size ?? 11, bold: options.bold };
  master.alignment = { vertical: 'middle', wrapText: options.wrap ?? false, horizontal: options.center ? 'center' : typeof value === 'number' ? 'right' : 'left' };
  return master;
}

export async function buildShipmentApprovalWorkbook(shipment: Shipment, marking: string, logo?: ArrayBuffer): Promise<Workbook> {
  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'MEDEF';
  const logoId = logo ? workbook.addImage({ buffer: logo as unknown as Parameters<Workbook['addImage']>[0]['buffer'], extension: 'png' }) : undefined;

  (shipment.pallets || []).forEach((pallet, index) => {
    const name = `Palet ${index + 1}`;
    const sheet = workbook.addWorksheet(name, {
      pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1, horizontalCentered: true, margins: { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0, footer: 0 } },
      properties: { defaultRowHeight: 20 },
      views: [{ showGridLines: false }],
    });
    sheet.columns = [2.63, 10, 17, 17, 30, 15, 8, 8, 10, 7, 7, 7, 7, 8, 8].map(width => ({ width }));
    cellBlock(sheet, 1, 2, 1, 4, null, { border: { ...outline, right: undefined } });
    cellBlock(sheet, 1, 5, 1, 15, 'MEDEF SAVUNMA SANAYİ VE DIŞ TİCARET A.Ş.', {
      bold: true, center: true, size: 20, border: { ...outline, left: undefined },
    });
    cellBlock(sheet, 2, 2, 2, 15, 'SHIPMENT APPROVAL FORM', {
      bold: true, center: true, size: 14, fill: gray, border: outline,
    });
    sheet.getRow(1).height = 48;
    sheet.getRow(2).height = 26;
    if (logoId !== undefined) sheet.addImage(logoId, { tl: { col: 1.18, row: 0.06 }, ext: { width: 155, height: 55 } });
    const form = pallet.approvalForm || {};
    const info: [string, string | number | null][] = [
      ['SENDER', 'MEDEF SAVUNMA SANAYİ VE DIŞ TİCARET A.Ş. - TÜRKİYE'],
      ['RECEIVER', form.receiver || shipment.customerName || ''],
      ['NET WEIGHT (kg)', form.netWeightKg ?? null],
      ['GROSS WEIGHT (kg)', form.grossWeightKg ?? null],
      ['PRODUCT (S)', shipment.productName || shipment.product || ''],
    ];
    info.forEach(([label, value], i) => {
      const row = 3 + i;
      const edges = { top: i === 0 ? medium : thin, bottom: i === info.length - 1 ? medium : thin };
      cellBlock(sheet, row, 2, row, 6, label, { bold: true, size: 12, border: { ...edges, left: medium } });
      const cell = cellBlock(sheet, row, 7, row, 15, value, { border: { ...edges, right: medium } });
      if (typeof value === 'number') {
        cell.numFmt = '#,##0.###';
        cell.alignment = { ...cell.alignment, horizontal: 'left' };
      }
    });
    ['QUALITY CHECK', 'APPROVED', 'NOT APPROVED', 'SIGNATURE'].forEach((label, index) => {
      const [left, right] = qualityColumns[index];
      cellBlock(sheet, 8, left, 8, right, label, { bold: true, size: 12, center: true, fill: gray, border: outline });
    });
    ['Weight Check', 'Dimensional Check', 'Visual Check', 'Ballistic Check'].forEach((label, i) => {
      const row = 9 + i;
      qualityColumns.forEach(([left, right], index) => cellBlock(sheet, row, left, row, right, index === 0 ? label : null, {
        size: index === 0 ? 12 : 11,
        border: { top: i === 0 ? medium : thin, bottom: i === 3 ? medium : thin, left: index <= 1 ? medium : thin, right: index === 3 || index === 0 ? medium : thin },
      }));
    });
    sheet.getRow(13).height = 8;
    const headerRow = 14;
    const firstLotRow = headerRow + 1;
    const headers = ['PALLET', 'PRODUCT', 'Case Headstamp / FMJ Type', 'SKU', 'LOT', 'BOX', 'PCS', 'TOTAL BOX', 'TOTAL PCS'];
    headers.forEach((label, i) => {
      const [left, right] = palletColumns[i];
      cellBlock(sheet, headerRow, left, headerRow, right, label, { fill: gray, bold: true, center: true, size: 11 });
    });
    sheet.getRow(headerRow).height = 24;
    const grouped = groupPalletAllocations(pallet.allocations);
    const rows = grouped.length ? grouped : [null];
    rows.forEach((item, i) => {
      const row = firstLotRow + i;
      cellBlock(sheet, row, 2, row, 2, name, { center: true });
      const values = [item?.productName || shipment.productName || shipment.product || '', marking, shipment.sku || '', item?.lotNumber || '', item?.boxCount || 0, item?.quantity || 0];
      values.forEach((value, column) => {
        const [left, right] = palletColumns[column + 1];
        const cell = cellBlock(sheet, row, left, row, right, value, { center: true });
        if (typeof value === 'number') cell.numFmt = '#,##0';
        else if (column === 2 || column === 3) cell.numFmt = '@'; // SKU and lot are identifiers, not numbers.
      });
      sheet.getRow(row).height = 20;
      cellBlock(sheet, row, 12, row, 13, null, { bold: true, center: true });
      cellBlock(sheet, row, 14, row, 15, null, { bold: true, center: true });
    });
    const lastRow = headerRow + rows.length;
    const totalBox = sheet.getCell(firstLotRow, 12);
    const totalPcs = sheet.getCell(firstLotRow, 14);
    totalBox.value = { formula: `SUM(I${firstLotRow}:I${lastRow})`, result: getPalletBoxCount(pallet) };
    totalPcs.value = { formula: `SUM(J${firstLotRow}:J${lastRow})`, result: getPalletQuantity(pallet) };
    totalBox.numFmt = totalPcs.numFmt = '#,##0';
    let endRow = lastRow;
    const notes = [pallet.qualityNotes ? `Quality: ${pallet.qualityNotes}` : '', pallet.notes ? `Pallet: ${pallet.notes}` : ''].filter(Boolean).join('\n');
    if (notes) {
      endRow += 2;
      cellBlock(sheet, endRow, 2, endRow, 15, `NOTES\n${notes}`, { wrap: true });
      sheet.getRow(endRow).height = 8 + 15 * (1 + notes.split('\n').reduce((lines, line) => lines + Math.max(1, Math.ceil(line.length / 115)), 0));
    }
    sheet.pageSetup.printArea = `B1:O${endRow}`;
  });
  workbook.calcProperties.fullCalcOnLoad = true;
  return workbook;
}
