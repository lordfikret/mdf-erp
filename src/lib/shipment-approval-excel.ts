import type { Workbook, Worksheet } from 'exceljs';
import type { Shipment } from '@/lib/store';
import { getPalletBoxCount, getPalletQuantity, groupPalletAllocations } from '@/lib/shipment-planning';

export async function buildShipmentApprovalWorkbook(shipment: Shipment, marking: string, logo?: ArrayBuffer): Promise<Workbook> {
  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'MEDEF';
  const logoId = logo ? workbook.addImage({ buffer: logo as unknown as Parameters<Workbook['addImage']>[0]['buffer'], extension: 'png' }) : undefined;
  const border = { style: 'thin' as const, color: { argb: 'FF334155' } };
  const shade = 'FFD1D5DB';
  const cellBlock = (sheet: Worksheet, row: number, first: number, last: number, value: string | number | null, fill?: string) => {
    if (last > first) sheet.mergeCells(row, first, row, last);
    const cell = sheet.getCell(row, first);
    cell.value = value;
    cell.alignment = { vertical: 'middle', wrapText: true, horizontal: typeof value === 'number' ? 'right' : 'left' };
    cell.border = { top: border, bottom: border, left: border, right: border };
    if (fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
    return cell;
  };

  (shipment.pallets || []).forEach((pallet, index) => {
    const name = `Palet ${index + 1}`;
    const sheet = workbook.addWorksheet(name, {
      pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1, horizontalCentered: true, margins: { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0, footer: 0 } },
      properties: { defaultRowHeight: 28 },
      views: [{ showGridLines: false }],
    });
    sheet.columns = [10, 24, 24, 14, 18, 10, 14, 12, 16].map(width => ({ width }));
    sheet.mergeCells('A1:B2');
    sheet.mergeCells('C1:I1');
    sheet.mergeCells('C2:I2');
    sheet.getCell('C1').value = 'MEDEF SAVUNMA SANAYİ VE DIŞ TİCARET A.Ş.';
    sheet.getCell('C2').value = 'SHIPMENT APPROVAL FORM';
    for (const address of ['C1', 'C2']) {
      sheet.getCell(address).font = { name: 'Arial', size: address === 'C2' ? 16 : 11, bold: true };
      sheet.getCell(address).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    }
    if (logoId !== undefined) sheet.addImage(logoId, { tl: { col: 0.15, row: 0.15 }, ext: { width: 145, height: 52 } });
    const form = pallet.approvalForm || {};
    const info: [string, string | number | null][] = [
      ['SENDER', 'MEDEF SAVUNMA SANAYİ VE DIŞ TİCARET A.Ş. - TÜRKİYE'],
      ['RECEIVER', form.receiver || shipment.customerName || ''],
      ['NET WEIGHT (kg)', form.netWeightKg ?? null],
      ['GROSS WEIGHT (kg)', form.grossWeightKg ?? null],
      ['PRODUCT (S)', shipment.productName || shipment.product || ''],
    ];
    info.forEach(([label, value], i) => {
      const row = i + 4;
      cellBlock(sheet, row, 1, 3, label).font = { name: 'Arial', size: 11, bold: true };
      const cell = cellBlock(sheet, row, 4, 9, value);
      if (typeof value === 'number') cell.numFmt = '#,##0.###';
      sheet.getRow(row).height = 32;
    });
    [['QUALITY CHECK', 1, 3], ['APPROVED', 4, 5], ['NOT APPROVED', 6, 7], ['SIGNATURE', 8, 9]].forEach(([label, first, last]) => {
      const cell = cellBlock(sheet, 10, Number(first), Number(last), String(label), shade);
      cell.font = { name: 'Arial', size: 11, bold: true };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });
    ['Weight Check', 'Dimensional Check', 'Visual Check', 'Ballistic Check'].forEach((label, i) => {
      const row = i + 11;
      cellBlock(sheet, row, 1, 3, label);
      for (const [first, last] of [[4, 5], [6, 7], [8, 9]]) cellBlock(sheet, row, first, last, null);
      sheet.getRow(row).height = 38;
    });
    sheet.getRow(15).height = 20;
    const headers = ['PALLET', 'PRODUCT', 'CASE HEADSTAMP / FMJ TYPE', 'SKU', 'LOT', 'BOX', 'PCS', 'TOTAL BOX', 'TOTAL PCS'];
    headers.forEach((label, i) => {
      const cell = cellBlock(sheet, 16, i + 1, i + 1, label, shade);
      cell.font = { name: 'Arial', size: 10, bold: true };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });
    sheet.getRow(16).height = 42;
    const grouped = groupPalletAllocations(pallet.allocations);
    const rows = grouped.length ? grouped : [null];
    rows.forEach((item, i) => {
      const row = 17 + i;
      const values = [i === 0 ? name : null, item?.productName || shipment.productName || shipment.product || '', marking, shipment.sku || '', item?.lotNumber || '', item?.boxCount || 0, item?.quantity || 0, null, null];
      values.forEach((value, column) => {
        const cell = cellBlock(sheet, row, column + 1, column + 1, value);
        if (typeof value === 'number') cell.numFmt = '#,##0';
      });
      sheet.getRow(row).height = 42;
    });
    const lastRow = 16 + rows.length;
    for (const column of [1, 8, 9]) if (rows.length > 1) sheet.mergeCells(17, column, lastRow, column);
    sheet.getCell('H17').value = { formula: `SUM(F17:F${lastRow})`, result: getPalletBoxCount(pallet) };
    sheet.getCell('I17').value = { formula: `SUM(G17:G${lastRow})`, result: getPalletQuantity(pallet) };
    for (const address of ['H17', 'I17']) {
      sheet.getCell(address).numFmt = '#,##0';
      sheet.getCell(address).font = { name: 'Arial', size: 11, bold: true };
    }
    let endRow = lastRow;
    const notes = [pallet.qualityNotes ? `Quality: ${pallet.qualityNotes}` : '', pallet.notes ? `Pallet: ${pallet.notes}` : ''].filter(Boolean).join('\n');
    if (notes) {
      endRow += 2;
      cellBlock(sheet, endRow, 1, 9, `NOTES\n${notes}`);
      sheet.getRow(endRow).height = Math.max(55, Math.ceil(notes.length / 95) * 16 + 24);
    }
    sheet.eachRow(row => row.eachCell(cell => {
      if (!cell.font?.name) cell.font = { name: 'Arial', size: 11 };
    }));
    sheet.pageSetup.printArea = `A1:I${endRow}`;
  });
  workbook.calcProperties.fullCalcOnLoad = true;
  return workbook;
}
