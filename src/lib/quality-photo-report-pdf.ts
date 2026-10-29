import { jsPDF } from 'jspdf'
import { formatQCDate } from './quality-control'
import { qcPhotoReportSheets, qcPhotoUploadedAt, qcPhotoUploader, validateQCPhotoReportDates, type QCPhotoReportGroup, type QCReportPhoto } from './quality-photo-reports'

export type QCPhotoPdfImage = { data: string; width: number; height: number; format: 'JPEG' | 'PNG' }
type PDFOptions = {
  fontBase64: string
  logo?: QCPhotoPdfImage
  loadPhoto: (photo: QCReportPhoto) => Promise<QCPhotoPdfImage>
  onProgress?: (done: number, total: number) => void
  signal?: AbortSignal
}

/** Real text and contained photos, four per A4 sheet, matching the report groups. */
export async function createQCPhotoReportPdf(groups: QCPhotoReportGroup[], start: string, end: string, options: PDFOptions) {
  validateQCPhotoReportDates(start, end)
  const pages = qcPhotoReportSheets(groups)
  if (!pages.length) throw new Error('PDF oluşturulacak görsel bulunamadı.')
  const assertActive = () => { if (options.signal?.aborted) throw new Error('PDF oluşturma iptal edildi.') }
  assertActive()
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true })
  pdf.addFileToVFS('NotoSans.ttf', options.fontBase64)
  pdf.addFont('NotoSans.ttf', 'NotoSans', 'normal'); pdf.setFont('NotoSans')
  const warnings: string[] = []
  const total = pages.reduce((sum, page) => sum + page.photos.length, 0)
  let done = 0
  options.onProgress?.(0, total)
  for (const [index, page] of pages.entries()) {
    assertActive()
    if (index) pdf.addPage()
    pdf.setTextColor(23, 32, 51)
    if (options.logo) {
      const ratio = Math.min(30 / options.logo.width, 12 / options.logo.height)
      const w = options.logo.width * ratio, h = options.logo.height * ratio
      pdf.addImage(options.logo.data, options.logo.format, 8, 8 + (12 - h) / 2, w, h)
    } else { pdf.setFontSize(13); pdf.text('MEDEF', 8, 15) }
    pdf.setFontSize(15); pdf.text('Kalite Raporları', 42, 12)
    pdf.setFontSize(8); pdf.text(`${formatQCDate(start)} - ${formatQCDate(end)}`, 289, 12, { align: 'right' })
    let headingSize = 9
    pdf.setFontSize(headingSize)
    const heading = `${page.groupName} / ${page.templateName}`
    let headingLines: string[] = pdf.splitTextToSize(heading, 246)
    while (headingLines.length > 2 && headingSize > 1) { headingSize *= 0.9; pdf.setFontSize(headingSize); headingLines = pdf.splitTextToSize(heading, 246) }
    pdf.text(headingLines, 42, 18, { lineHeightFactor: 1.2 })
    pdf.setDrawColor(130); pdf.setLineWidth(0.25); pdf.line(8, 25, 289, 25)
    // Bounded concurrency: only this page's (at most four) images are in memory.
    const images = await Promise.all(page.photos.map(async photo => {
      try { return await options.loadPhoto(photo) }
      catch (error) { assertActive(); warnings.push(`${page.templateName}: ${photo.attachment.name || photo.attachment.id}`); return null }
      finally { done++; options.onProgress?.(done, total) }
    }))
    assertActive()
    for (const [position, photo] of page.photos.entries()) {
      const x = 8 + (position % 2) * 142.5, y = 28 + Math.floor(position / 2) * 86
      const width = 138.5, height = 82, padding = 3
      const text = [`Eklenme: ${qcPhotoUploadedAt(photo)}`, `Ekleyen: ${qcPhotoUploader(photo)}`, photo.note || 'Açıklama eklenmemiş.']
      let size = 8.5
      pdf.setFontSize(size)
      let lines: string[] = text.flatMap(line => pdf.splitTextToSize(line, width - padding * 2))
      const lineHeight = () => size * 0.352778 * 1.22
      while (lines.length * lineHeight() > height * 0.44 && size > 1) { size *= 0.9; pdf.setFontSize(size); lines = text.flatMap(line => pdf.splitTextToSize(line, width - padding * 2)) }
      const captionHeight = lines.length * lineHeight()
      const captionY = y + height - padding - captionHeight
      const imageHeight = captionY - y - padding - 2
      pdf.setDrawColor(180); pdf.rect(x, y, width, height)
      const image = images[position]
      if (image && Number.isFinite(image.width) && Number.isFinite(image.height) && image.width > 0 && image.height > 0 && imageHeight > 0) {
        const ratio = Math.min((width - 2 * padding) / image.width, imageHeight / image.height)
        const w = image.width * ratio, h = image.height * ratio
        pdf.addImage(image.data, image.format, x + (width - w) / 2, y + padding + (imageHeight - h) / 2, w, h)
      } else { pdf.setTextColor(153, 27, 27); pdf.text('Görsel yüklenemedi', x + padding, y + 12) }
      pdf.setTextColor(23, 32, 51); pdf.setFontSize(size)
      pdf.text(lines, x + padding, captionY + lineHeight() * 0.8, { lineHeightFactor: 1.22 })
    }
    pdf.setFontSize(8); pdf.setTextColor(100); pdf.text(`${index + 1} / ${pages.length}`, 289, 204, { align: 'right' })
  }
  return { pdf, warnings }
}
