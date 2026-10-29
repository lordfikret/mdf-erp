"use client"

import * as React from 'react'
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import { renderToStaticMarkup } from 'react-dom/server'
import { Download, FileImage, ImageOff, Loader2, Printer, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { QCAttachmentTimestamp } from '@/components/qc-attachment-timestamp'
import { QCPhotoReportDocument, QC_PHOTO_REPORT_CSS, QC_PHOTO_REPORT_PRINT_SCRIPT } from '@/components/qc-photo-report'
import { db } from '@/lib/firebase/config'
import { useStore } from '@/lib/store'
import { formatQCDate, qcProductionContext, type QCRecord, type QCTemplate } from '@/lib/quality-control'
import { buildQCPhotoReport, qcPhotoUploader, validateQCPhotoReportDates, QC_PHOTO_REPORT_CACHE_MS, QC_PHOTO_REPORT_RECORD_LIMIT, type QCPhotoReportGroup, type QCReportPhoto } from '@/lib/quality-photo-reports'

type Report = { start: string; end: string; groups: QCPhotoReportGroup[]; loadedAt: number }

export default function QualityPhotoReportsPage() {
  const { hasPermission, currentUser, dataLoaded, fetchUsers } = useStore()
  const canView = dataLoaded.users && hasPermission('view_qc_reports')
  const [start, setStart] = React.useState(() => qcProductionContext().date)
  const [end, setEnd] = React.useState(() => qcProductionContext().date)
  const [report, setReport] = React.useState<Report | null>(null)
  const [groupName, setGroupName] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState('')
  const [exportingPdf, setExportingPdf] = React.useState(false)
  const [pdfProgress, setPdfProgress] = React.useState('')
  const pdfController = React.useRef<AbortController | null>(null)
  const lock = React.useRef(false)
  const sequence = React.useRef(0)
  const cache = React.useRef<{ key: string; report: Report } | null>(null)
  React.useEffect(() => { void fetchUsers() }, [fetchUsers])
  React.useEffect(() => { sequence.current++; cache.current = null; setReport(null); setError(''); setLoading(false); lock.current = false; pdfController.current?.abort() }, [currentUser?.id, canView])
  React.useEffect(() => () => { sequence.current++; pdfController.current?.abort() }, [])
  const working = loading || exportingPdf

  const load = async (refresh = false) => {
    if (!canView || lock.current || pdfController.current) return
    const token = ++sequence.current
    lock.current = true; setLoading(true); setError('')
    try {
      const range = validateQCPhotoReportDates(start, end)
      const key = `${currentUser?.id}:${start}:${end}`
      if (!refresh && cache.current?.key === key && Date.now() - cache.current.report.loadedAt < QC_PHOTO_REPORT_CACHE_MS) { setReport(cache.current.report); setGroupName(null); return }
      setReport(null)
      const [recordSnapshot, templateSnapshot] = await Promise.all([
        getDocs(query(collection(db, 'qualityControlRecords'), where('date', '>=', range.start), where('date', '<=', range.queryEnd), orderBy('date', 'desc'), limit(QC_PHOTO_REPORT_RECORD_LIMIT + 1))),
        getDocs(collection(db, 'qualityControlTemplates')),
      ])
      if (token !== sequence.current) return
      if (recordSnapshot.size > QC_PHOTO_REPORT_RECORD_LIMIT) throw new Error('Bu aralıkta 500’den fazla form var. Eksik rapor oluşturmamak için tarih aralığını daraltın.')
      const records = recordSnapshot.docs.map(item => ({ ...item.data(), id: item.id } as QCRecord))
      const templates = templateSnapshot.docs.map(item => ({ ...item.data(), id: item.id } as QCTemplate))
      const result = { start, end, groups: buildQCPhotoReport(records, templates, start, end), loadedAt: Date.now() }
      cache.current = { key, report: result }; setReport(result); setGroupName(null)
    } catch (failure) { if (token === sequence.current) setError(failure instanceof Error ? failure.message : 'Rapor yüklenemedi.') }
    finally { if (token === sequence.current) { lock.current = false; setLoading(false) } }
  }
  const groups = report?.groups.filter(group => groupName === null || group.name === groupName) || []
  const photoCount = groups.reduce((sum, group) => sum + group.templates.reduce((count, template) => count + template.photos.length, 0), 0)
  const downloadPdf = async () => {
    if (!canView || !report || !photoCount || loading || pdfController.current) return
    const controller = new AbortController()
    pdfController.current = controller; setExportingPdf(true); setPdfProgress(''); setError('')
    try {
      const { downloadQCPhotoReport } = await import('@/lib/quality-photo-report-download')
      const { warnings } = await downloadQCPhotoReport(groups, report.start, report.end, { signal: controller.signal, onProgress: (done, total) => { if (!controller.signal.aborted) setPdfProgress(`${done}/${total}`) } })
      if (!controller.signal.aborted && warnings.length) setError(`PDF indirildi; ${warnings.length} görsel yüklenemedi ve raporda işaretlendi: ${warnings.join(', ')}`)
    } catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'PDF oluşturulamadı.') }
    finally { if (pdfController.current === controller) { pdfController.current = null; setExportingPdf(false); setPdfProgress('') } }
  }
  const print = () => {
    if (!canView || !report || !photoCount || working) return
    const popup = window.open('', '_blank')
    if (!popup) { setError('Yazdırma için açılır pencerelere izin verin.'); return }
    const html = renderToStaticMarkup(<QCPhotoReportDocument groups={groups} start={report.start} end={report.end} />)
    popup.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Kalite Raporları</title><style>${QC_PHOTO_REPORT_CSS}</style></head><body>${html}<script>${QC_PHOTO_REPORT_PRINT_SCRIPT}<\/script></body></html>`)
    popup.document.close()
  }

  if (!dataLoaded.users) return <div className="flex items-center gap-2 p-6"><Loader2 className="h-5 w-5 animate-spin" />Yetkiler yükleniyor…</div>
  if (!canView) return <Card><CardContent className="p-6">Kalite raporlarını görüntüleme yetkiniz bulunmuyor.</CardContent></Card>
  return <div className="min-w-0 space-y-4 pb-8">
    <div className="flex items-center gap-2"><FileImage className="h-6 w-6 text-primary" /><h1 className="text-2xl font-bold">Kalite Raporları</h1></div>
    <Card><CardContent className="flex flex-wrap items-end gap-3 p-4">
      <div className="min-w-0 space-y-2"><Label htmlFor="qc-photo-start">Başlangıç Tarihi</Label><Input id="qc-photo-start" type="date" value={start} disabled={working} onChange={event => setStart(event.target.value)} /></div>
      <div className="min-w-0 space-y-2"><Label htmlFor="qc-photo-end">Bitiş Tarihi</Label><Input id="qc-photo-end" type="date" value={end} disabled={working} onChange={event => setEnd(event.target.value)} /></div>
      <Button className="min-h-11" disabled={working} onClick={() => void load()}>{loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Rapor Oluştur</Button>
      {report && <Button className="min-h-11" variant="outline" disabled={working} onClick={() => void load(true)}><RefreshCw className="mr-2 h-4 w-4" />Yenile</Button>}
      <Button className="min-h-11" variant="outline" disabled={working || !photoCount} onClick={print}><Printer className="mr-2 h-4 w-4" />Yazdır</Button>
      <Button className="min-h-11" variant="outline" disabled={working || !photoCount} onClick={() => void downloadPdf()}>{exportingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}{exportingPdf ? `PDF Hazırlanıyor ${pdfProgress}` : 'PDF İndir'}</Button>
    </CardContent></Card>
    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    {!report && !loading && <Card><CardContent className="p-8 text-center text-muted-foreground">Tarih aralığını seçip raporu oluşturun.</CardContent></Card>}
    {loading && <div role="status" className="flex justify-center gap-2 p-8 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Rapor hazırlanıyor…</div>}
    {report && <>
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{formatQCDate(report.start)} - {formatQCDate(report.end)}</p><span className="text-sm text-muted-foreground">{photoCount} görsel</span></div>
      {!!report.groups.length && <div className="flex flex-wrap gap-2" aria-label="Ürün grupları"><Button disabled={working} variant={groupName === null ? 'default' : 'outline'} aria-pressed={groupName === null} onClick={() => setGroupName(null)}>Tüm Gruplar</Button>{report.groups.map(group => <Button key={group.name} disabled={working} variant={groupName === group.name ? 'default' : 'outline'} aria-pressed={groupName === group.name} onClick={() => setGroupName(group.name)}>{group.name}</Button>)}</div>}
      {!photoCount && <Card><CardContent className="p-8 text-center text-muted-foreground">Seçilen tarih aralığında kontrol görseli bulunamadı.</CardContent></Card>}
      {groups.map(group => <section key={group.name} aria-label={group.name} className="min-w-0 overflow-hidden rounded-xl border bg-card">
        <h2 className="border-b bg-muted/50 px-4 py-3 text-lg font-bold">{group.name}</h2>
        <div className="space-y-5 p-3 sm:p-4">{group.templates.map(template => <section key={template.id} aria-label={template.name} className="space-y-3"><h3 className="border-l-4 border-primary pl-3 text-base font-semibold">{template.name}</h3><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{template.photos.map(photo => <PhotoCard key={photo.key} photo={photo} />)}</div></section>)}</div>
      </section>)}
    </>}
  </div>
}

function PhotoCard({ photo }: { photo: QCReportPhoto }) {
  const [failed, setFailed] = React.useState(false)
  return <figure className="min-w-0 overflow-hidden rounded-xl border bg-background"><a href={photo.attachment.url} target="_blank" rel="noreferrer" className="flex aspect-[4/3] items-center justify-center bg-muted/20" aria-label={photo.note || 'Kontrol görselini aç'}>{failed ? <span className="flex items-center gap-2 text-sm text-muted-foreground"><ImageOff className="h-5 w-5" />Görsel yüklenemedi</span> : <img src={photo.attachment.url} alt={photo.note || 'Kontrol görseli'} loading="lazy" decoding="async" className="h-full w-full object-contain" onError={() => setFailed(true)} />}</a><figcaption className="space-y-2 border-t p-3 text-sm"><QCAttachmentTimestamp uploadedAt={photo.attachment.uploadedAt} /><p className="break-words text-muted-foreground">Ekleyen: {qcPhotoUploader(photo)}</p><p className="whitespace-pre-wrap break-words">{photo.note || 'Açıklama eklenmemiş.'}</p></figcaption></figure>
}
