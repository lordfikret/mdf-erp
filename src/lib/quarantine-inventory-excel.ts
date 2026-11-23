import * as XLSX from 'xlsx'
import type { QuarantineItem } from './data'
import { quarantineEntryDay } from './quarantine-entry-date'

const columns = [
  'Tarih', 'Karantina Kodu', 'İş Emri No', 'Ürün Türü', 'Kalibre', 'Lot No', 'Markalama', 'Grain',
  'Yaklaşık Adet', 'Ağırlık (kg)', 'Karantina Sebebi', 'Durum', 'Red Notu', 'Karantinaya Alan', 'Kaydeden',
]

const releaseStatus = {
  pending: 'Direktör onayı bekliyor',
  approved: 'Çıkış onaylandı',
  rejected: 'Talep reddedildi',
}

function excelDate(value: string) {
  const day = quarantineEntryDay(value)
  return day ? (Date.parse(day) - Date.UTC(1899, 11, 30)) / 86_400_000 : null
}

export function buildActiveQuarantineWorkbook(items: readonly QuarantineItem[]) {
  const rows = items.map(item => [
    excelDate(item.entryDate), item.quarantineCode, item.workOrderNumber, item.productType, item.caliber,
    item.lotNumber, item.marking, item.grain, item.approxQuantity, item.weightKg, item.reason,
    item.releaseRequest ? releaseStatus[item.releaseRequest.status] : 'Karantinada',
    item.releaseRequest?.status === 'rejected' ? item.releaseRequest.reviewNote : undefined,
    item.quarantineTakenBy || item.enteredBy, item.enteredBy,
  ])
  const sheet = XLSX.utils.aoa_to_sheet([columns, ...rows])
  sheet['!cols'] = [13, 20, 16, 22, 13, 18, 18, 12, 17, 15, 52, 27, 35, 24, 24].map(wch => ({ wch }))
  sheet['!autofilter'] = { ref: sheet['!ref']! }
  for (let row = 2; row <= rows.length + 1; row++) {
    if (sheet[`A${row}`]) sheet[`A${row}`].z = 'dd\\.mm\\.yyyy'
    if (sheet[`I${row}`]) sheet[`I${row}`].z = '#,##0'
    if (sheet[`J${row}`]) sheet[`J${row}`].z = '#,##0.###'
  }
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, 'Aktif Karantina')
  return workbook
}

export function downloadActiveQuarantineWorkbook(items: readonly QuarantineItem[]) {
  const day = quarantineEntryDay(new Date().toISOString())
  XLSX.writeFile(buildActiveQuarantineWorkbook(items), `Aktif_Karantina_${day}.xlsx`)
}
