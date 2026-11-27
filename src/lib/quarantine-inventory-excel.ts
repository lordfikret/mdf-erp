import * as XLSX from 'xlsx'
import { format, isValid } from 'date-fns'
import { tr } from 'date-fns/locale'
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

export type QuarantineExcelFormat = 'detailed' | 'summary'

const summaryColumns = ['Ürün Kaydı', 'Ürün / Lot', 'Miktar', 'Karantina Sebebi', 'Durum', 'Karantinaya Alan']

function statusText(item: QuarantineItem) {
  const request = item.releaseRequest
  if (request?.generalManagerDecision?.status === 'rejected') return 'Genel Müdür reddetti'
  if (request?.status === 'approved' && !request.completedAt && !request.generalManagerDecision) return 'Genel Müdür onayı bekliyor'
  return (item.releaseRequest && releaseStatus[item.releaseRequest.status]) || 'Karantinada'
}

function rejectionNote(item: QuarantineItem) {
  const request = item.releaseRequest
  if (request?.status !== 'rejected') return undefined
  return request.generalManagerDecision ? request.generalManagerDecision.note : request.reviewNote
}

function buildSummarySheet(items: readonly QuarantineItem[]) {
  const rows = items.map(item => {
    const entry = new Date(item.entryDate)
    const date = isValid(entry) ? format(entry, 'dd MMM yyyy HH:mm', { locale: tr }) : '—'
    const note = rejectionNote(item)
    return [
      `${item.quarantineCode} · ${date} · İE ${item.workOrderNumber || '—'}`,
      `${item.productType} (${item.caliber}) · Lot: ${item.lotNumber} · ${item.marking || '—'} · ${item.grain || '—'}`,
      `${item.approxQuantity.toLocaleString('tr-TR')} adet · ${item.weightKg.toLocaleString('tr-TR')} kg`,
      item.reason,
      [statusText(item), note].filter(Boolean).join(' · '),
      `${item.quarantineTakenBy || item.enteredBy} · Kaydeden: ${item.enteredBy}`,
    ]
  })
  const sheet = XLSX.utils.aoa_to_sheet([summaryColumns, ...rows])
  sheet['!cols'] = [49, 56, 28, 52, 39, 42].map(wch => ({ wch }))
  sheet['!autofilter'] = { ref: sheet['!ref']! }
  return sheet
}

function excelDate(value: string) {
  const day = quarantineEntryDay(value)
  return day ? (Date.parse(day) - Date.UTC(1899, 11, 30)) / 86_400_000 : null
}

export function buildActiveQuarantineWorkbook(items: readonly QuarantineItem[], variant: QuarantineExcelFormat = 'detailed') {
  const workbook = XLSX.utils.book_new()
  if (variant === 'summary') {
    XLSX.utils.book_append_sheet(workbook, buildSummarySheet(items), 'Aktif Karantina Özeti')
    return workbook
  }

  const rows = items.map(item => [
    excelDate(item.entryDate), item.quarantineCode, item.workOrderNumber, item.productType, item.caliber,
    item.lotNumber, item.marking, item.grain, item.approxQuantity, item.weightKg, item.reason,
    statusText(item),
    rejectionNote(item),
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
  XLSX.utils.book_append_sheet(workbook, sheet, 'Aktif Karantina')
  return workbook
}

export function downloadActiveQuarantineWorkbook(items: readonly QuarantineItem[], variant: QuarantineExcelFormat) {
  const day = quarantineEntryDay(new Date().toISOString())
  const suffix = variant === 'summary' ? '_Ozet' : ''
  XLSX.writeFile(buildActiveQuarantineWorkbook(items, variant), `Aktif_Karantina${suffix}_${day}.xlsx`)
}
