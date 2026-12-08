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

const shipmentColumns = [[1, 1], [2, 3], [4, 4], [5, 5], [6, 7], [8, 8], [9, 10], [11, 12], [13, 14]] as const;

function buildShipmentSummarySheet(workbook: Workbook, shipment: Shipment, marking: string, fields: ShipmentApprovalExcelFields) {
  const sheet = workbook.addWorksheet('SHIPMENT', {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0, footer: 0 },
    },
    properties: { defaultRowHeight: rowHeight(24) },
    views: [{ showGridLines: false }],
  });
  sheet.columns = [9.5, 25.5, 10, 24.5, 13, 10, 6, 10, 7.5, 8.5, 6.5, 6.5, 7.5, 8.5].map(width => ({ width }));

  const columns = shipmentColumns.map(([left, right], index) => ({
    left,
    right: index === 2 && fields.sku === false ? 5 : right,
    index,
  })).filter(({ index }) => index !== 3 || fields.sku !== false);

  const headers = ['PALLET', 'PRODUCT', 'Case Headstamp / FMJ Type', 'SKU', 'LOT', 'BOX', 'PCS', 'TOTAL BOX', 'TOTAL PCS'];
  columns.forEach(({ left, right, index }) => {
    cellBlock(sheet, 1, left, 1, right, headers[index], {
      fill: gray,
      bold: true,
      center: true,
      size: 12,
      border: { top: medium, bottom: medium, left: index === 0 ? medium : thin, right: index === 8 ? medium : thin },
    });
  });
  sheet.getRow(1).height = rowHeight(34);

  let currentRow = 2;
  let grandBoxes = 0;
  let grandPcs = 0;

  (shipment.pallets || []).forEach((pallet, palletIndex) => {
    const grouped = groupPalletAllocations(pallet.allocations);
    const rows = grouped.length ? grouped : [null];
    const firstRow = currentRow;

    rows.forEach((item) => {
      const row = currentRow++;
      const values = [
        item?.productName || shipment.productName || shipment.product || '',
        marking,
        shipment.sku || '',
        item?.lotNumber || '',
        item?.boxCount || 0,
        item?.quantity || 0,
      ];
      columns.filter(({ index }) => index >= 1 && index <= values.length).forEach(({ left, right, index }) => {
        const value = values[index - 1];
        const cell = cellBlock(sheet, row, left, row, right, value, { center: true, size: 11 });
        if (typeof value === 'number') cell.numFmt = index === 5 ? '#,##0.##' : '#,##0';
      });
      sheet.getRow(row).height = rowHeight(28);
    });

    const lastRow = currentRow - 1;
    const palletBoxes = getPalletBoxCount(pallet);
    const palletPcs = getPalletQuantity(pallet);
    grandBoxes += palletBoxes;
    grandPcs += palletPcs;

    cellBlock(sheet, firstRow, 1, lastRow, 1, palletIndex + 1, {
      bold: true,
      center: true,
      size: 12,
      border: { left: medium, top: thin, bottom: medium },
    });
    const totalBox = cellBlock(sheet, firstRow, 11, lastRow, 12, null, {
      bold: true,
      center: true,
      size: 11,
      border: { bottom: medium },
    });
    const totalPcs = cellBlock(sheet, firstRow, 13, lastRow, 14, null, {
      bold: true,
      center: true,
      size: 11,
      border: { right: medium, bottom: medium },
    });
    totalBox.value = { formula: `SUM(H${firstRow}:H${lastRow})`, result: palletBoxes };
    totalPcs.value = { formula: `SUM(I${firstRow}:I${lastRow})`, result: palletPcs };
    totalBox.numFmt = totalPcs.numFmt = '#,##0';
  });

  const lastDataRow = Math.max(2, currentRow - 1);
  const grandRow = currentRow;
  cellBlock(sheet, grandRow, 1, grandRow, 7, 'GRAND TOTAL', {
    bold: true,
    center: true,
    size: 15,
    fill: gray,
    border: { top: medium, bottom: medium, left: medium, right: thin },
  });
  const grandBoxCell = cellBlock(sheet, grandRow, 8, grandRow, 8, null, {
    bold: true,
    center: true,
    size: 15,
    fill: gray,
    border: { top: medium, bottom: medium },
  });
  const grandPcsCell = cellBlock(sheet, grandRow, 9, grandRow, 10, null, {
    bold: true,
    center: true,
    size: 15,
    fill: gray,
    border: { top: medium, bottom: medium },
  });
  const grandTotalBoxCell = cellBlock(sheet, grandRow, 11, grandRow, 12, null, {
    bold: true,
    center: true,
    size: 15,
    fill: gray,
    border: { top: medium, bottom: medium },
  });
  const grandTotalPcsCell = cellBlock(sheet, grandRow, 13, grandRow, 14, null, {
    bold: true,
    center: true,
    size: 15,
    fill: gray,
    border: { top: medium, bottom: medium, right: medium },
  });

  if (currentRow > 2) {
    grandBoxCell.value = { formula: `SUM(H2:H${lastDataRow})`, result: grandBoxes };
    grandPcsCell.value = { formula: `SUM(I2:I${lastDataRow})`, result: grandPcs };
    grandTotalBoxCell.value = { formula: `SUM(K2:K${lastDataRow})`, result: grandBoxes };
    grandTotalPcsCell.value = { formula: `SUM(M2:M${lastDataRow})`, result: grandPcs };
  } else {
    grandBoxCell.value = grandBoxes;
    grandPcsCell.value = grandPcs;
    grandTotalBoxCell.value = grandBoxes;
    grandTotalPcsCell.value = grandPcs;
  }
  grandBoxCell.numFmt = grandPcsCell.numFmt = grandTotalBoxCell.numFmt = grandTotalPcsCell.numFmt = '#,##0';
  sheet.getRow(grandRow).height = rowHeight(42);
  sheet.pageSetup.printArea = `A1:N${grandRow}`;
}

export async function buildShipmentApprovalWorkbook(shipment: Shipment, marking: string, logo?: ArrayBuffer, fields: ShipmentApprovalExcelFields = {}): Promise<Workbook> {
  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'MEDEF';
  buildShipmentSummarySheet(workbook, shipment, marking, fields);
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
