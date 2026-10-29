import { auth } from './firebase/config'
import { readQCReportImage } from './quality-control-report-images'
import { createQCPhotoReportPdf, type QCPhotoPdfImage } from './quality-photo-report-pdf'
import type { QCPhotoReportGroup, QCReportPhoto } from './quality-photo-reports'

const base64 = (bytes: Uint8Array) => {
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768))
  return btoa(binary)
}
let fontPromise: Promise<string> | null = null
function loadFont() {
  if (!fontPromise) fontPromise = fetch('/fonts/NotoSans-Regular.ttf', { signal: AbortSignal.timeout(20000) }).then(async response => {
    if (!response.ok) throw new Error('PDF yazı tipi yüklenemedi. Tekrar deneyin.')
    return base64(new Uint8Array(await response.arrayBuffer()))
  }).catch(error => { fontPromise = null; throw error })
  return fontPromise
}

async function imageData(blob: Blob): Promise<QCPhotoPdfImage> {
  const source = URL.createObjectURL(blob)
  const image = new Image()
  const canvas = document.createElement('canvas')
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Görsel okunamadı.')), 15000)
      image.onload = () => { clearTimeout(timer); image.naturalWidth ? resolve() : reject(new Error('Görsel okunamadı.')) }
      image.onerror = () => { clearTimeout(timer); reject(new Error('Görsel okunamadı.')) }
      image.src = source
    })
    const scale = Math.min(1, 1200 / image.naturalWidth, 900 / image.naturalHeight)
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Görsel hazırlanamadı.')
    context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return { data: canvas.toDataURL('image/jpeg', 0.85), width: canvas.width, height: canvas.height, format: 'JPEG' }
  } finally { image.onload = null; image.onerror = null; image.src = ''; URL.revokeObjectURL(source); canvas.width = 0; canvas.height = 0 }
}

export async function downloadQCPhotoReport(groups: QCPhotoReportGroup[], start: string, end: string, options: { signal: AbortSignal; onProgress: (done: number, total: number) => void }) {
  const user = auth.currentUser
  const token = user ? await user.getIdToken() : null
  const fontBase64 = await loadFont()
  const loadPhoto = async (photo: QCReportPhoto) => {
    const controller = new AbortController()
    const abort = () => controller.abort()
    if (options.signal.aborted) abort()
    options.signal.addEventListener('abort', abort, { once: true })
    const timer = setTimeout(abort, 35000)
    try {
      // Existing authenticated image route avoids Storage CORS problems on mobile.
      const response = token ? await fetch('/api/quality-control/report-image', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ recordId: photo.recordId, attachmentId: photo.attachment.id }), signal: controller.signal }) : await fetch(photo.attachment.url, { signal: controller.signal })
      return await imageData(await readQCReportImage(response))
    } finally { clearTimeout(timer); options.signal.removeEventListener('abort', abort) }
  }
  let logo: QCPhotoPdfImage | undefined
  try { const response = await fetch('/MEDEF_LOGO.png', { signal: options.signal }); if (response.ok) logo = await imageData(await response.blob()) } catch { /* The report title remains readable without a logo. */ }
  const { pdf, warnings } = await createQCPhotoReportPdf(groups, start, end, { fontBase64, logo, loadPhoto, ...options })
  if (options.signal.aborted) throw new Error('PDF oluşturma iptal edildi.')
  pdf.save(`Kalite-Raporlari-${start}-${end}.pdf`)
  return { warnings }
}
