import type { Shipment, ShipmentPallet } from './data';
import { getPalletWitnessSampleCount, getShipmentPlanningTotals, getShipmentWitnessLots } from './shipment-planning';

export async function buildWitnessSampleWorkbook(shipment: Shipment, pallet?: ShipmentPallet) {
  const { Workbook } = await import('exceljs');
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet('Şahit Numune', { views: [{ showGridLines: false, state: 'frozen', ySplit: pallet ? 6 : 5 }] });
  sheet.columns = [{ width: 28 }, { width: 24 }];
  sheet.addRow(['ŞAHİT NUMUNE BİLGİLERİ']);
  sheet.mergeCells('A1:B1');
  sheet.getCell('A1').font = { size: 15, bold: true };
  sheet.getRow(1).height = 24;
  const addInfo = (label: string, value: string) => {
    const row = sheet.addRow([label, value]);
    row.getCell(1).font = { bold: true };
    row.getCell(2).numFmt = '@';
    row.getCell(2).alignment = { horizontal: 'left' };
  };
  addInfo('İş Emri', shipment.workOrderNumber);
  addInfo('Ürün', shipment.productName || shipment.product || '—');
  addInfo('SKU', shipment.sku || '—');
  if (pallet) addInfo('Palet', `${pallet.name} · ${pallet.code}`);

  const header = sheet.addRow(['Lot Numarası', 'Numune Adedi']);
  header.eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FF182230' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE9EEF3' } };
  });
  const rows = getShipmentWitnessLots(shipment, pallet);
  for (const lot of rows) {
    const row = sheet.addRow([lot.lotNumber, lot.count]);
    row.getCell(1).numFmt = '@';
    row.getCell(2).numFmt = '#,##0';
  }
  if (rows.length) sheet.autoFilter = { from: `A${header.number}`, to: `B${header.number + rows.length}` };
  const total = pallet ? getPalletWitnessSampleCount(shipment, pallet) : getShipmentPlanningTotals(shipment).witnessSampleCount;
  const hasLotCounts = rows.some(row => row.count !== null);
  const totalRow = sheet.addRow(['Toplam', hasLotCounts ? { formula: `SUM(B${header.number + 1}:B${header.number + rows.length})`, result: total } : total]);
  totalRow.font = { bold: true };
  totalRow.getCell(2).numFmt = '#,##0';
  if (!hasLotCounts && total > 0) {
    const note = sheet.addRow(['Eski kayıtta lot bazında numune adedi bulunmuyor; yalnızca toplam kayıtlı.']);
    sheet.mergeCells(note.number, 1, note.number, 2);
  }
  return workbook;
}
