import { groupQCTemplates, normalizeQCRecord, shiftQCDate, QC_TIME_ZONE, type QCAttachment, type QCRecord, type QCTemplate } from './quality-control'

export const QC_PHOTO_REPORT_RECORD_LIMIT = 500
export const QC_PHOTO_REPORT_CACHE_MS = 5 * 60 * 1000
export type QCReportPhoto = { key: string; recordId: string; attachment: QCAttachment; note: string; controlDate: string }
export type QCPhotoReportGroup = { name: string; templates: Array<{ id: string; name: string; photos: QCReportPhoto[] }> }

export const qcPhotoUploader = (photo: QCReportPhoto) => photo.attachment.uploadedBy?.trim() || 'Belirtilmemiş'
export function qcPhotoUploadedAt(photo: QCReportPhoto) {
  const date = new Date(photo.attachment.uploadedAt || '')
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('tr-TR', { timeZone: QC_TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date) : 'Belirtilmemiş'
}

export function validateQCPhotoReportDates(start: string, end: string) {
  for (const value of [start, end]) {
    const date = new Date(`${value}T00:00:00Z`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error('Başlangıç ve bitiş tarihlerini seçin.')
  }
  if (start > end) throw new Error('Başlangıç tarihi bitiş tarihinden sonra olamaz.')
  // Legacy night-shift forms use the following calendar date in storage.
  return { start, end, queryEnd: shiftQCDate(end, 1) }
}

function reportTemplate(template: Partial<QCTemplate>, id: string, fallback: string): QCTemplate {
  return { ...template, id, name: template.name?.trim() || fallback || 'Tanımsız Şablon', process: template.process || '', parameters: [], controlHours: [] }
}

export function buildQCPhotoReport(records: QCRecord[], templates: QCTemplate[], start: string, end: string): QCPhotoReportGroup[] {
  validateQCPhotoReportDates(start, end)
  const templateMap = new Map(templates.map(item => [item.id, reportTemplate(item, item.id, '')]))
  const photos = new Map<string, QCReportPhoto[]>()
  const seen = new Set<string>()
  for (const record of records) {
    // Normalize only date fields: measurement grids are not part of this report.
    const controlDate = normalizeQCRecord({ date: record.date, dateBasis: record.dateBasis, shift: record.shift } as QCRecord).date
    if (controlDate < start || controlDate > end) continue
    const templateId = record.templateId || `legacy-${record.id}`
    for (const [index, attachment] of (record.attachments || []).entries()) {
      if (!attachment || !/^https?:\/\//i.test(attachment.url || '')) continue
      const key = `${record.id}/${attachment.id || index}`
      if (seen.has(key)) continue
      seen.add(key)
      if (!templateMap.has(templateId)) templateMap.set(templateId, reportTemplate(record.templateSnapshot || {}, templateId, record.sheetName || record.templateName))
      photos.set(templateId, [...(photos.get(templateId) || []), { key, recordId: record.id, attachment, controlDate, note: record.attachmentNotes?.[attachment.id]?.trim() || '' }])
    }
  }
  const timestamp = (photo: QCReportPhoto) => {
    const value = Date.parse(photo.attachment.uploadedAt || '')
    return Number.isFinite(value) ? value : Date.parse(`${photo.controlDate}T00:00:00Z`)
  }
  return groupQCTemplates([...templateMap.values()].filter(template => photos.has(template.id))).map(group => ({ name: group.name, templates: group.templates.map(template => ({
    id: template.id, name: template.name, photos: photos.get(template.id)!.sort((a, b) => timestamp(a) - timestamp(b) || a.key.localeCompare(b.key)),
  })) }))
}

export function qcPhotoReportSheets(groups: QCPhotoReportGroup[]) {
  return groups.flatMap(group => group.templates.flatMap(template => {
    const sheets: Array<{ groupName: string; templateName: string; photos: QCReportPhoto[] }> = []
    for (let offset = 0; offset < template.photos.length; offset += 4) sheets.push({ groupName: group.name, templateName: template.name, photos: template.photos.slice(offset, offset + 4) })
    return sheets
  }))
}
