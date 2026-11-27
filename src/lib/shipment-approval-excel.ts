import type { Border, Borders, Workbook, Worksheet } from 'exceljs';
import type { Shipment } from '@/lib/store';
import { getPalletBoxCount, getPalletQuantity, groupPalletAllocations } from '@/lib/shipment-planning';

const gray = 'FFD0CECE';
const rowHeight = (points: number) => Math.round(points * 12) / 10;
const thin: Partial<Border> = { style: 'thin', color: { argb: 'FF000000' } };
const medium: Partial<Border> = { ...thin, style: 'medium' };
const outline: Partial<Borders> = { top: medium, bottom: medium, left: medium, right: medium };
const qualityColumns = [[2, 6], [7, 9], [10, 12], [13, 15]] as const;
const palletColumns = [[2, 2], [3, 4], [5, 5], [6, 6], [7, 8], [9, 9], [10, 11], [12, 13], [14, 15]] as const;
export type ShipmentApprovalExcelFields = Partial<Record<'heading' | 'sender' | 'receiver' | 'sku' | 'ballisticCheck', boolean>>;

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
  master.alignment = { vertical: 'middle', wrapText: options.wrap ?? true, horizontal: options.center ? 'center' : typeof value === 'number' ? 'right' : 'left' };
  return master;
}

export async function buildShipmentApprovalWorkbook(shipment: Shipment, marking: string, logo?: ArrayBuffer, fields: ShipmentApprovalExcelFields = {}): Promise<Workbook> {
  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'MEDEF';
  const includeHeading = fields.heading !== false;
  const logoId = logo && includeHeading ? workbook.addImage({ buffer: logo as unknown as Parameters<Workbook['addImage']>[0]['buffer'], extension: 'png' }) : undefined;
  const columns = palletColumns.map(([left, right], index) => ({
    left, right: index === 2 && fields.sku === false ? 6 : right, index,
  })).filter(({ index }) => index !== 3 || fields.sku !== false);

  (shipment.pallets || []).forEach((pallet, index) => {
    const name = `Palet ${index + 1}`;
    const sheet = workbook.addWorksheet(name, {
      pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1, horizontalCentered: true, margins: { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0, footer: 0 } },
      properties: { defaultRowHeight: rowHeight(26) },
      views: [{ showGridLines: false }],
    });
    sheet.columns = [2.63, 8.75, 10.38, 10.38, 17, 12, 5.88, 5.88, 10.88, 6.38, 6.38, 7, 7, 7, 7].map(width => ({ width }));
    if (includeHeading) {
      cellBlock(sheet, 1, 2, 3, 4, null, { border: { ...outline, right: undefined } });
      cellBlock(sheet, 1, 5, 3, 15, 'MEDEF SAVUNMA SANAYİ VE DIŞ TİCARET A.Ş.', {
        bold: true, center: true, size: 20, border: { ...outline, left: undefined },
      });
      for (const row of [1, 2, 3]) sheet.getRow(row).height = 30;
      if (logoId !== undefined) sheet.addImage(logoId, { tl: { col: 1.18, row: 0.875 }, ext: { width: 155, height: 55 } });
    }
    const titleRow = includeHeading ? 4 : 1;
    cellBlock(sheet, titleRow, 2, titleRow, 15, 'SHIPMENT APPROVAL FORM', {
      bold: true, center: true, size: 14, fill: gray, border: outline,
    });
    sheet.getRow(titleRow).height = rowHeight(34);
    const firstInfoRow = titleRow + 1;
    const form = pallet.approvalForm || {};
    const info: [string, string | number | null][] = [
      ['NET WEIGHT (kg)', form.netWeightKg ?? null],
      ['GROSS WEIGHT (kg)', form.grossWeightKg ?? null],
      ['PRODUCT (S)', shipment.productName || shipment.product || ''],
    ];
    if (fields.receiver !== false) info.unshift(['RECEIVER', form.receiver || shipment.customerName || '']);
    if (fields.sender !== false) info.unshift(['SENDER', 'MEDEF SAVUNMA SANAYİ VE DIŞ TİCARET A.Ş. - TÜRKİYE']);
    info.forEach(([label, value], i) => {
      const row = firstInfoRow + i;
      const edges = { top: i === 0 ? medium : thin, bottom: i === info.length - 1 ? medium : thin };
      cellBlock(sheet, row, 2, row, 6, label, { bold: true, size: 14, border: { ...edges, left: medium } });
      const cell = cellBlock(sheet, row, 7, row, 15, value, { border: { ...edges, right: medium } });
      if (typeof value === 'number') {
        cell.numFmt = '#,##0.###';
        cell.alignment = { ...cell.alignment, horizontal: 'left' };
      }
    });
    const qualityHeaderRow = firstInfoRow + info.length;
    ['QUALITY CHECK', 'APPROVED', 'NOT APPROVED', 'SIGNATURE'].forEach((label, index) => {
      const [left, right] = qualityColumns[index];
      cellBlock(sheet, qualityHeaderRow, left, qualityHeaderRow, right, label, { bold: true, size: 14, center: true, fill: gray, border: outline });
    });
    const checks = ['Weight Check', 'Dimensional Check', 'Visual Check'];
    if (fields.ballisticCheck !== false) checks.push('Ballistic Check');
    checks.forEach((label, i) => {
      const row = qualityHeaderRow + 1 + i;
      qualityColumns.forEach(([left, right], index) => cellBlock(sheet, row, left, row, right, index === 0 ? label : null, {
        size: index === 0 ? 14 : 11,
        border: { top: i === 0 ? medium : thin, bottom: i === checks.length - 1 ? medium : thin, left: index <= 1 ? medium : thin, right: index === 3 || index === 0 ? medium : thin },
      }));
    });
    const spacerRow = qualityHeaderRow + checks.length + 1;
    const palletHeaderRow = spacerRow + 1;
    sheet.getRow(spacerRow).height = rowHeight(24);
    const headers = ['PALLET', 'PRODUCT', 'Case Headstamp / FMJ Type', 'SKU', 'LOT', 'BOX', 'PCS', 'TOTAL BOX', 'TOTAL PCS'];
    columns.forEach(({ left, right, index }) => {
      cellBlock(sheet, palletHeaderRow, left, palletHeaderRow, right, headers[index], { fill: gray, bold: true, center: true, size: index === 0 ? 10 : 12, wrap: index !== 0 });
    });
    sheet.getRow(palletHeaderRow).height = rowHeight(44);
    const firstLotRow = palletHeaderRow + 1;
    const grouped = groupPalletAllocations(pallet.allocations);
    const rows = grouped.length ? grouped : [null];
    rows.forEach((item, i) => {
      const row = firstLotRow + i;
      const values = [item?.productName || shipment.productName || shipment.product || '', marking, shipment.sku || '', item?.lotNumber || '', item?.boxCount || 0, item?.quantity || 0];
      columns.filter(({ index }) => index >= 1 && index <= values.length).forEach(({ left, right, index }) => {
        const value = values[index - 1];
        const cell = cellBlock(sheet, row, left, row, right, value, { center: true });
        if (typeof value === 'number') cell.numFmt = '#,##0';
      });
      sheet.getRow(row).height = rowHeight(48);
    });
    const lastRow = firstLotRow + rows.length - 1;
    cellBlock(sheet, firstLotRow, 2, lastRow, 2, name, { center: true });
    const totalBox = cellBlock(sheet, firstLotRow, 12, lastRow, 13, null, { bold: true, center: true });
    const totalPcs = cellBlock(sheet, firstLotRow, 14, lastRow, 15, null, { bold: true, center: true });
    totalBox.value = { formula: `SUM(I${firstLotRow}:I${lastRow})`, result: getPalletBoxCount(pallet) };
    totalPcs.value = { formula: `SUM(J${firstLotRow}:J${lastRow})`, result: getPalletQuantity(pallet) };
    totalBox.numFmt = totalPcs.numFmt = '#,##0';
    let endRow = lastRow;
    const notes = [pallet.qualityNotes ? `Quality: ${pallet.qualityNotes}` : '', pallet.notes ? `Pallet: ${pallet.notes}` : ''].filter(Boolean).join('\n');
    if (notes) {
      endRow += 2;
      cellBlock(sheet, endRow, 2, endRow, 15, `NOTES\n${notes}`);
      sheet.getRow(endRow).height = rowHeight(Math.max(55, Math.ceil(notes.length / 95) * 16 + 24));
    }
    sheet.pageSetup.printArea = `B1:O${endRow}`;
  });
  workbook.calcProperties.fullCalcOnLoad = true;
  return workbook;
}
