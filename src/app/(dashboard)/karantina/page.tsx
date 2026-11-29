"use client"

import * as React from "react"
import { format } from "date-fns"
import { tr } from "date-fns/locale"
import {
  Activity,
  BadgeCheck,
  Ban,
  Box,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  FileCheck2,
  FileDown,
  FileText,
  History,
  Loader2,
  MoreHorizontal,
  PackageCheck,
  PackagePlus,
  Pencil,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  Undo2,
  X,
} from "lucide-react"

import { useStore, type QuarantineItem } from "@/lib/store"
import type { QuarantineHistoryAction, QuarantineHistoryEntry } from "@/lib/data"
import { approvedQuarantineDecisions, awaitsQuarantineGeneralManager, hasFinalQuarantineApproval, isOpenQuarantineRelease, isQuarantineGeneralManager, quarantineHistory, quarantineReleaseVersion, type QuarantineHistoryChange } from "@/lib/quarantine-history"
import { loadQuarantineHistoryRange, quarantineEventsInRange, validQuarantineHistoryRange, type ArchivedQuarantineItem, type QuarantineHistoryRange } from "@/lib/quarantine-history-range"
import type { QuarantineExcelFormat } from "@/lib/quarantine-inventory-excel"
import { changeQuarantineEntryDay, quarantineElapsedDays, quarantineEntryDay } from '@/lib/quarantine-entry-date'
import { QuarantineAttachments } from "@/components/quarantine-attachments"
import { QuarantineInventoryReport, fitQuarantineInventory } from "@/components/quarantine-inventory-report"
import { fitQuarantineLabel, quarantineLabelPageStyle } from "@/lib/quarantine-label"
import { useToast } from "@/hooks/use-toast"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"

type ItemFormData = {
  entryDay: string
  quarantineCode: string
  workOrderNumber: string
  caliber: string
  lotNumber: string
  productType: string
  marking: string
  grain: string
  approxQuantity: string
  weightKg: string
  reason: string
  quarantineTakenBy: string
  qualityControllerName: string
  qualityControllerRole: string
  qualityControlExplanation: string
}

type ActivityRow = QuarantineHistoryEntry & {
  itemId: string
  quarantineCode: string
  productType: string
  lotNumber: string
}

const emptyForm: ItemFormData = {
  entryDay: '',
  quarantineCode: "",
  workOrderNumber: "",
  caliber: "9mm",
  lotNumber: "",
  productType: "",
  marking: "",
  grain: "",
  approxQuantity: "",
  weightKg: "",
  reason: "",
  quarantineTakenBy: "",
  qualityControllerName: "",
  qualityControllerRole: "Kalite Kontrol",
  qualityControlExplanation: "",
}

const parseNumber = (value: string) => {
  const normalized = value.trim().replace(/\s/g, "")
  return Number(normalized.includes(",") ? normalized.replace(/\./g, "").replace(",", ".") : normalized)
}
const dateTime = (value?: string) => value ? format(new Date(value), "dd MMM yyyy HH:mm", { locale: tr }) : "—"
const dateOnly = (value?: string) => value ? format(new Date(value), "dd.MM.yyyy", { locale: tr }) : "—"
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "İşlem sırasında beklenmeyen bir hata oluştu."

const actionLabels: Record<QuarantineHistoryAction, string> = {
  entry: "Karantinaya alındı",
  update: "Kayıt güncellendi",
  release_requested: "Çıkış talebi oluşturuldu",
  release_request_removed: "Talep listeden kaldırıldı",
  release_approved: "Üretim Direktörü onayladı",
  release_rejected: "Üretim Direktörü reddetti",
  general_manager_approved: "Genel Müdür onayladı",
  general_manager_rejected: "Genel Müdür reddetti",
  released: "Karantinadan çıkarıldı",
  deleted: "Ürün kaydı silindi",
}

const actionStyles: Record<QuarantineHistoryAction, string> = {
  entry: "bg-blue-50 text-blue-700 border-blue-200",
  update: "bg-slate-50 text-slate-700 border-slate-200",
  release_requested: "bg-amber-50 text-amber-800 border-amber-200",
  release_request_removed: "bg-slate-50 text-slate-700 border-slate-200",
  release_approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  release_rejected: "bg-red-50 text-red-700 border-red-200",
  general_manager_approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  general_manager_rejected: "bg-red-50 text-red-700 border-red-200",
  released: "bg-violet-50 text-violet-700 border-violet-200",
  deleted: "bg-red-50 text-red-700 border-red-200",
}

const statusBadge = (item: QuarantineItem) => {
  const compactBadge = "w-max gap-1 whitespace-nowrap px-2 [&>svg]:size-3 [&>svg]:shrink-0"
  if (item.releaseRequest?.status === "pending") return <Badge className={`${compactBadge} border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-50`}><Clock3 />Direktör onayı bekliyor</Badge>
  if (awaitsQuarantineGeneralManager(item)) return <Badge className={`${compactBadge} border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-50`}><Clock3 />GM onayı bekliyor</Badge>
  if (item.releaseRequest?.status === "approved") return <Badge className={`${compactBadge} border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50`}><BadgeCheck />Çıkış onaylandı</Badge>
  if (item.releaseRequest?.status === "rejected") return <Badge className={`${compactBadge} border-red-200 bg-red-50 text-red-700 hover:bg-red-50`}><Ban />{item.releaseRequest.generalManagerDecision ? "GM reddetti" : "Talep reddedildi"}</Badge>
  return <Badge variant="outline" className={`${compactBadge} border-blue-200 bg-blue-50 text-blue-700`}><ShieldCheck />Karantinada</Badge>
}

const FORM_CSS = `
  .q-print-root,.q-print-root *{box-sizing:border-box}.q-print-root{background:#fff;color:#111827;font-family:Arial,sans-serif}
  .q-form{width:190mm;min-height:270mm;margin:0 auto;padding:8mm;font-size:11px}
  .q-head{display:grid;grid-template-columns:31mm 1fr 50mm;border:1.5px solid #111827}
  .q-logo img{max-width:26mm;max-height:20mm;object-fit:contain}.q-logo{display:flex;align-items:center;justify-content:center;border-right:1px solid #111827;font-size:22px;font-weight:900}
  .q-title{display:flex;align-items:center;justify-content:center;text-align:center;font-size:18px;font-weight:800;padding:6mm;border-right:1px solid #111827}
  .q-meta{display:grid;grid-template-columns:1fr 1fr}.q-meta div{padding:2mm;border-bottom:1px solid #111827}.q-meta div:nth-child(odd){font-weight:700;background:#f3f4f6}.q-meta div:nth-last-child(-n+2){border-bottom:0}
  .q-section{margin-top:5mm}.q-section-title{padding:2mm 3mm;background:#111827;color:#fff;font-weight:800;letter-spacing:.04em}
  .q-grid{display:grid;grid-template-columns:1fr 1fr;border:1px solid #111827;border-top:0}.q-field{display:grid;grid-template-columns:39mm 1fr;min-height:9mm;border-bottom:1px solid #d1d5db}.q-field:nth-child(odd){border-right:1px solid #d1d5db}.q-field:nth-last-child(-n+2){border-bottom:0}.q-field b,.q-field span{padding:2mm 3mm}.q-field b{background:#f8fafc}
  .q-box{border:1px solid #111827;border-top:0;min-height:20mm;padding:3mm;white-space:pre-wrap}.q-box.tall{min-height:35mm}
  .q-signatures{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm;margin-top:8mm}.q-sign{border:1px solid #111827;border-radius:3mm;min-height:42mm;padding:3mm;text-align:center}.q-sign h4{margin:0 0 2mm;font-size:11px;text-transform:uppercase}.q-sign .name{font-weight:800;margin-top:3mm}.q-sign .stamp{margin-top:2.5mm;display:inline-block;padding:1mm 2.5mm;border-radius:2mm;font-size:9px;font-weight:800;border:1px solid #059669;color:#047857;background:#ecfdf5}.q-sign .stamp.rejected{border-color:#dc2626;color:#b91c1c;background:#fef2f2}.q-sign .line{margin:10mm 5mm 0;border-top:1px solid #111827;padding-top:2mm;color:#4b5563}
  .q-approval-banner{margin-top:4mm;padding:2.5mm 4mm;border:1.5px solid #059669;background:#ecfdf5;color:#065f46;border-radius:2mm;display:flex;justify-content:space-between;align-items:center;font-weight:800;font-size:11px}
  .q-approval-banner.rejected{border-color:#dc2626;background:#fef2f2;color:#991b1b}
  .q-approval-table{width:100%;border-collapse:collapse;border:1px solid #111827;border-top:0;font-size:10.5px}.q-approval-table th,.q-approval-table td{border:1px solid #d1d5db;padding:2mm 2.5mm;text-align:left;vertical-align:top}.q-approval-table th{background:#f3f4f6;font-weight:700}
  .q-label{margin:0 auto;border:1.5px solid #111827;border-radius:4mm;padding:3mm;font-size:var(--q-label-font,12px)}.q-label h1{font-size:1.4em;text-align:center;margin:0 0 .8em;border-bottom:1px solid #111827;padding-bottom:.6em}.q-label-grid{display:grid;grid-template-columns:40% minmax(0,1fr);gap:.5em;font-size:1em;overflow-wrap:anywhere}.q-label-grid b{color:#374151}.q-reason{margin-top:.8em;border-top:1px solid #111827;padding-top:.6em;font-size:.95em;white-space:pre-wrap;overflow-wrap:anywhere}
  @media print{body{print-color-adjust:exact;-webkit-print-color-adjust:exact}.q-form{page-break-after:avoid}.q-label{page-break-after:avoid}}
`

function PrintHeader({ title, documentNo }: { title: string; documentNo: string }) {
  return <div className="q-head"><div className="q-logo"><img src="/MEDEF_LOGO.png" alt="MEDEF DEFENCE" /></div><div className="q-title">{title}</div><div className="q-meta"><div>Doküman No</div><div>{documentNo}</div><div>Tarih</div><div>{dateOnly(new Date().toISOString())}</div></div></div>
}

function ProductFields({ item }: { item: QuarantineItem }) {
  const fields = [
    ["Karantina Kodu", item.quarantineCode], ["Giriş Tarihi", dateOnly(item.entryDate)],
    ["Ürün / Kalibre", `${item.productType} / ${item.caliber}`], ["Lot Numarası", item.lotNumber],
    ["İş Emri", item.workOrderNumber || "—"], ["Markalama / Grain", `${item.marking || "—"} / ${item.grain || "—"}`],
    ["Miktar", `${item.approxQuantity.toLocaleString("tr-TR")} adet`], ["Ağırlık", `${item.weightKg.toLocaleString("tr-TR")} kg`],
  ]
  return <div className="q-grid">{fields.map(([label, value]) => <div className="q-field" key={label}><b>{label}</b><span>{value}</span></div>)}</div>
}

function QuarantineReportsButton({ item, editable }: { item: QuarantineItem; editable: boolean }) {
  const [open, setOpen] = React.useState(false)
  const [uploading, setUploading] = React.useState(false)
  return <Dialog open={open} onOpenChange={value => { if (!uploading) setOpen(value) }}>
    <Button type="button" variant="outline" size="sm" className="h-8 whitespace-nowrap px-2 text-xs" onClick={() => setOpen(true)}>
      <FileText className="mr-1.5 h-4 w-4" />Raporlar ve Görseller
    </Button>
    <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>Raporlar ve Görseller</DialogTitle><DialogDescription>{item.quarantineCode} · {item.productType} · Lot {item.lotNumber}</DialogDescription></DialogHeader>
      {open && <QuarantineAttachments item={item} editable={editable} downloadable onUploadingChange={setUploading} />}
      <DialogFooter><Button variant="outline" disabled={uploading} onClick={() => setOpen(false)}>Kapat</Button></DialogFooter>
    </DialogContent>
  </Dialog>
}

function CeoDecisionList({ items, onReview, onPrintReport, onRemove }: { items: readonly QuarantineItem[]; onReview?: (item: QuarantineItem) => void; onPrintReport?: (item: QuarantineItem) => void; onRemove?: (item: QuarantineItem) => void }) {
  return <Card>
    <CardHeader className="space-y-1 border-b bg-muted/20 px-4 py-3">
      <CardTitle className="text-base">Genel Müdür Kararları</CardTitle>
      <p className="text-xs text-muted-foreground">Üretim Direktörü ve Genel Müdür kararları, onay tarih/saatleri ve onaylı çıkış raporları.</p>
    </CardHeader>
    <CardContent className="divide-y p-0">
      {!items.length && <p className="p-4 text-center text-sm text-muted-foreground">Henüz onaylanmış karar yok.</p>}
      {items.map(item => {
        const request = item.releaseRequest
        if (!request) return null
        const gmDecision = request.generalManagerDecision
        return <article key={item.id} className="flex flex-col justify-between gap-2 px-3 py-2.5 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">{item.quarantineCode} · {item.productType}</h3>
              <Badge variant="outline" className="border-emerald-200 text-emerald-700">Direktör onayladı</Badge>
              {awaitsQuarantineGeneralManager(item) && <Badge variant="outline" className="border-amber-200 text-amber-800">Genel Müdür onayı bekliyor</Badge>}
              {gmDecision && <Badge variant="outline" className={gmDecision.status === 'approved' ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-red-300 bg-red-50 text-red-700'}>{gmDecision.status === 'approved' ? 'Genel Müdür onayladı' : 'Genel Müdür reddetti'}</Badge>}
              {item.status === 'released' && <Badge variant="outline" className="border-violet-200 bg-violet-50 text-violet-700">Karantinadan çıktı</Badge>}
            </div>
            <p className="text-xs text-muted-foreground">
              Lot {item.lotNumber} · {request.quantity.toLocaleString("tr-TR")} adet · Direktör: {request.reviewedByName || 'Üretim Direktörü'} ({dateTime(request.reviewedAt)})
              {gmDecision && <> · GM: {gmDecision.reviewedByName} ({dateTime(gmDecision.reviewedAt)})</>}
            </p>
            <details className="text-xs">
              <summary className="w-fit cursor-pointer rounded px-1 py-0.5 font-medium hover:bg-muted">Ayrıntılar</summary>
              <div className="space-y-1 rounded-md bg-muted/20 p-2">
                <p className="whitespace-pre-line"><strong>Çıkış sebebi:</strong> {request.reason || '—'}</p>
                <p className="whitespace-pre-line"><strong>Kalite kontrol açıklaması:</strong> {request.qualityControlExplanation || '—'}</p>
                {!!request.reviewNote && <p className="whitespace-pre-line"><strong>Direktör notu:</strong> {request.reviewNote}</p>}
                {gmDecision?.note && <p className="whitespace-pre-line"><strong>Genel Müdür notu:</strong> {gmDecision.note}</p>}
              </div>
            </details>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <QuarantineReportsButton item={item} editable={false} />
            {onPrintReport && gmDecision?.status === 'approved' && (
              <Button size="sm" variant="outline" className="h-8 gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400" onClick={() => onPrintReport(item)}>
                <Printer className="h-3.5 w-3.5" /> Onaylı Rapor
              </Button>
            )}
            {onReview && awaitsQuarantineGeneralManager(item) && <Button size="sm" className="h-8" onClick={() => onReview(item)}>Karar Ver</Button>}
            {onRemove && <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => onRemove(item)} title="Listeden kaldır" aria-label={`${item.quarantineCode} kararını listeden kaldır`}><Trash2 className="h-4 w-4" /></Button>}
          </div>
        </article>
      })}
    </CardContent>
  </Card>
}

function GeneralManagerDecisionDialog({ item, onClose, onSave }: { item: QuarantineItem | null; onClose: () => void; onSave: (decision: 'approved' | 'rejected', note: string) => Promise<void> }) {
  const [note, setNote] = React.useState('')
  const [saving, setSaving] = React.useState<'approved' | 'rejected' | null>(null)
  const submit = async (decision: 'approved' | 'rejected') => {
    if (saving) return
    setSaving(decision)
    try { await onSave(decision, note) } finally { setSaving(null) }
  }
  return <Dialog open={!!item} onOpenChange={open => { if (!open && !saving) onClose() }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-xl">
      <DialogHeader><DialogTitle>Genel Müdür Kararı</DialogTitle><DialogDescription>{item?.quarantineCode} · Onay verildiğinde ürün otomatik olarak karantinadan çıkarılır. Ret halinde ürün karantinada kalır ve yeni çıkış talebi gerekir.</DialogDescription></DialogHeader>
      {item?.releaseRequest && <div className="space-y-2 rounded-md border bg-muted/20 p-3 text-sm [overflow-wrap:anywhere]">
        <p><strong>Ürün / Lot:</strong> {item.productType} · {item.lotNumber} · {item.releaseRequest.quantity.toLocaleString("tr-TR")} adet</p>
        <p className="whitespace-pre-line"><strong>Çıkış sebebi:</strong> {item.releaseRequest.reason || "—"}</p>
        <p className="whitespace-pre-line"><strong>Kalite kontrol açıklaması:</strong> {item.releaseRequest.qualityControlExplanation || "—"}</p>
        {item.releaseRequest.reviewNote && <p className="whitespace-pre-line"><strong>Direktör notu:</strong> {item.releaseRequest.reviewNote}</p>}
      </div>}
      <Field label="Karar notu (isteğe bağlı)"><Textarea rows={3} maxLength={2000} value={note} disabled={!!saving} onChange={event => setNote(event.target.value)} /></Field>
      <DialogFooter className="gap-2">
        <Button variant="outline" disabled={!!saving} onClick={onClose}>Vazgeç</Button>
        <Button variant="destructive" disabled={!!saving} onClick={() => void submit('rejected')}>{saving === 'rejected' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Reddet</Button>
        <Button className="bg-emerald-600 text-white hover:bg-emerald-700" disabled={!!saving} onClick={() => void submit('approved')}>{saving === 'approved' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Onayla ve Karantinadan Çıkar</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

function Signature({ title, name, role, stamp, rejected }: { title: string; name: string; role: string; stamp?: string; rejected?: boolean }) {
  return <div className="q-sign">
    <h4>{title}</h4>
    <div className="name">{name || "—"}</div>
    <div>{role || "—"}</div>
    {stamp && <div className={`stamp${rejected ? ' rejected' : ''}`}>{stamp}</div>}
    <div className="line">Tarih / İmza</div>
  </div>
}

function LabelDocument({ item, width, height }: { item: QuarantineItem; width: number; height: number }) {
  const root = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => { const fit = () => fitQuarantineLabel(root.current); fit(); void document.fonts?.ready.then(fit) }, [item, width, height])
  return <><style dangerouslySetInnerHTML={{ __html: FORM_CSS }} /><div ref={root} className="q-label q-print-root" style={{ width: `${width}mm`, height: `${height}mm`, minHeight: 0 }}><div data-q-label-content><h1>KARANTİNA ETİKETİ</h1><div className="q-label-grid"><b>Kod</b><strong>{item.quarantineCode}</strong><b>Ürün</b><span>{item.productType} / {item.caliber}</span><b>Lot</b><strong>{item.lotNumber}</strong><b>Miktar</b><span>{item.approxQuantity.toLocaleString("tr-TR")} adet</span><b>Ağırlık</b><span>{item.weightKg.toLocaleString("tr-TR")} kg</span><b>Karantinaya Alan</b><span>{item.quarantineTakenBy || item.enteredBy}</span></div><div className="q-reason"><b>Karantina Sebebi</b><br />{item.reason}</div></div></div></>
}

function DecisionAndReleaseDocument({ item, values }: { item: QuarantineItem; values: Record<string, string> }) {
  const request = item.releaseRequest
  const gmDecision = request?.generalManagerDecision
  const fullyApproved = request?.status === 'approved' && gmDecision?.status === 'approved'
  const rejected = request?.status === 'rejected' || gmDecision?.status === 'rejected'
  const directorApproved = Boolean(request?.reviewedAt && (request.status === 'approved' || gmDecision))
  const directorStamp = request?.reviewedAt
    ? `${directorApproved ? '✓ ONAYLANDI' : '✕ REDDEDİLDİ'} · ${dateTime(request.reviewedAt)}`
    : undefined
  const gmStamp = gmDecision?.reviewedAt
    ? `${gmDecision.status === 'approved' ? '✓ ONAYLANDI' : '✕ REDDEDİLDİ'} · ${dateTime(gmDecision.reviewedAt)}`
    : undefined

  return <><style dangerouslySetInnerHTML={{ __html: FORM_CSS }} /><div className="q-form q-print-root">
    <PrintHeader title="KARANTİNA ÜRÜN KARAR VE ÇIKIŞ FORMU" documentNo="KK-FR-24 / KK-FR-25" />
    {(fullyApproved || rejected) && (
      <div className={`q-approval-banner${rejected ? ' rejected' : ''}`}>
        <span>{fullyApproved ? '✓ DİJİTAL ONAYLI KARANTİNA ÇIKIŞ RAPORU' : '✕ ÇIKIŞ TALEBİ REDDEDİLDİ'}</span>
        <span>{dateTime(gmDecision?.reviewedAt || request?.completedAt || item.releaseDate)}</span>
      </div>
    )}
    <div className="q-section"><div className="q-section-title">ÜRÜN BİLGİLERİ</div><ProductFields item={item} /></div>
    <div className="q-section"><div className="q-section-title">KARANTİNA SEBEBİ</div><div className="q-box">{item.reason}</div></div>
    <div className="q-section"><div className="q-section-title">KALİTE KONTROL AÇIKLAMASI</div><div className="q-box">{values.qcExplanation || "—"}</div></div>
    <div className="q-section"><div className="q-section-title">ÜRÜN KARARI VE ÇIKIŞ BİLGİLERİ</div>
      <div className="q-grid">
        <div className="q-field"><b>Çıkış Tarihi / Saati</b><span>{values.releaseDate ? dateTime(values.releaseDate) : "—"}</span></div>
        <div className="q-field"><b>Çıkış Miktarı</b><span>{values.quantity ? `${Number(values.quantity).toLocaleString("tr-TR")} adet` : "—"}</span></div>
      </div>
      <div className="q-box">
        <b>Direktör Kararı / Talimatı:</b> {values.decision || "—"}<br />
        {gmDecision?.note && <><b>Genel Müdür Karar Notu:</b> {gmDecision.note}<br /></>}
        <b>Çıkış Sebebi:</b> {values.reason || "—"}
      </div>
    </div>
    {request && (
      <div className="q-section">
        <div className="q-section-title">ONAY SÜRECİ VE TARİH / SAAT KAYITLARI</div>
        <table className="q-approval-table">
          <thead>
            <tr>
              <th>Aşama</th>
              <th>Yetkili Kişi</th>
              <th>Durum</th>
              <th>Tarih / Saat</th>
              <th>Not</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><b>Çıkış Talebi</b></td>
              <td>{request.requestedByName || "—"}</td>
              <td>Talep Oluşturuldu</td>
              <td>{dateTime(request.requestedAt)}</td>
              <td>{request.reason || "—"}</td>
            </tr>
            <tr>
              <td><b>Üretim Direktörü</b></td>
              <td>{request.reviewedByName || values.directorName || "—"}</td>
              <td>{request.reviewedAt ? (directorApproved ? "Onaylandı" : "Reddedildi") : "Bekliyor"}</td>
              <td>{dateTime(request.reviewedAt)}</td>
              <td>{request.reviewNote || "—"}</td>
            </tr>
            <tr>
              <td><b>Genel Müdür</b></td>
              <td>{gmDecision?.reviewedByName || values.gmName || "—"}</td>
              <td>{gmDecision ? (gmDecision.status === 'approved' ? "Onaylandı" : "Reddedildi") : "Bekliyor"}</td>
              <td>{dateTime(gmDecision?.reviewedAt)}</td>
              <td>{gmDecision?.note || "—"}</td>
            </tr>
            {(request.completedAt || item.releaseDate) && (
              <tr>
                <td><b>Karantinadan Çıkış</b></td>
                <td>{request.completedByName || item.releasedBy || gmDecision?.reviewedByName || "—"}</td>
                <td>Çıkış Tamamlandı</td>
                <td>{dateTime(request.completedAt || item.releaseDate)}</td>
                <td>{request.quantity.toLocaleString("tr-TR")} adet çıkarıldı</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    )}
    <div className="q-signatures" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
      <Signature title="Karantinaya Alan" name={values.quarantineTakenBy} role="Karantina Teslimi" stamp={item.entryDate ? dateTime(item.entryDate) : undefined} />
      <Signature title="Kalite Kontrol" name={values.qcName} role={values.qcRole} stamp={request?.requestedAt ? dateTime(request.requestedAt) : undefined} />
      <Signature title="Üretim Direktörü" name={values.directorName} role="Üretim Direktörü" stamp={directorStamp} rejected={Boolean(request?.reviewedAt && !directorApproved)} />
      <Signature title="Genel Müdür" name={values.gmName} role="Genel Müdür" stamp={gmStamp} rejected={gmDecision?.status === 'rejected'} />
    </div>
  </div></>
}

function printElement(elementId: string, title: string, labelSize?: { width: number; height: number }) {
  const content = document.getElementById(elementId)
  const popup = window.open("", "_blank", "width=1000,height=800")
  if (!content || !popup) return
  const pageStyle = labelSize ? quarantineLabelPageStyle(labelSize.width, labelSize.height) : ''
  popup.document.write(`<!doctype html><html><head><title>${title}</title><style>body{margin:0;background:#fff}${pageStyle}</style></head><body>${content.innerHTML}<script>window.onload=async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images).map(image=>image.decode().catch(()=>{})));(${fitQuarantineLabel.toString()})(document.querySelector('.q-label'));(${fitQuarantineInventory.toString()})(document.querySelector('.q-inventory-single-page'));window.onafterprint=()=>window.close();window.print()}<\/script></body></html>`)
  popup.document.close()
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-2"><Label>{label}</Label>{children}</div>
}

function ItemDialog({ open, onOpenChange, item, defaultPerson, onSave }: { open: boolean; onOpenChange: (open: boolean) => void; item: QuarantineItem | null; defaultPerson: string; onSave: (itemId: string | null, values: ItemFormData) => Promise<void> }) {
  const [values, setValues] = React.useState<ItemFormData>(emptyForm)
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setValues(item ? {
      entryDay: quarantineEntryDay(item.entryDate),
      quarantineCode: item.quarantineCode, workOrderNumber: item.workOrderNumber, caliber: item.caliber, lotNumber: item.lotNumber,
      productType: item.productType, marking: item.marking, grain: item.grain, approxQuantity: String(item.approxQuantity), weightKg: String(item.weightKg),
      reason: item.reason, quarantineTakenBy: item.quarantineTakenBy || item.enteredBy, qualityControllerName: item.qualityControllerName || "",
      qualityControllerRole: item.qualityControllerRole || "Kalite Kontrol", qualityControlExplanation: item.qualityControlExplanation || "",
    } : { ...emptyForm, quarantineTakenBy: defaultPerson })
  }, [open, item, defaultPerson])

  const field = (key: keyof ItemFormData, value: string) => setValues(previous => ({ ...previous, [key]: value }))
  const submit = async () => { setSaving(true); try { await onSave(item?.id || null, values) } finally { setSaving(false) } }

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto"><DialogHeader><DialogTitle>{item ? "Karantina Kaydını Düzenle" : "Karantinaya Ürün Ekle"}</DialogTitle></DialogHeader><div className="grid gap-5 py-2 md:grid-cols-2 lg:grid-cols-3">
    <Field label="Karantina Kodu"><Input className="font-mono font-semibold" maxLength={80} value={values.quarantineCode} onChange={e => field("quarantineCode", e.target.value)} placeholder="Boşsa QA formatında otomatik verilir" /></Field>
    {item && <Field label="Kayıt Tarihi"><Input aria-label="Kayıt tarihi" type="date" value={values.entryDay} onChange={e => field('entryDay', e.target.value)} disabled={saving} /></Field>}
    <Field label="İş Emri"><Input value={values.workOrderNumber} onChange={e => field("workOrderNumber", e.target.value)} /></Field>
    <Field label="Lot Numarası *"><Input value={values.lotNumber} onChange={e => field("lotNumber", e.target.value)} /></Field>
    <Field label="Ürün Türü *"><Input value={values.productType} onChange={e => field("productType", e.target.value)} /></Field>
    <Field label="Kalibre"><Input value={values.caliber} onChange={e => field("caliber", e.target.value)} /></Field>
    <Field label="Markalama"><Input value={values.marking} onChange={e => field("marking", e.target.value)} /></Field>
    <Field label="Grain"><Input value={values.grain} onChange={e => field("grain", e.target.value)} /></Field>
    <Field label="Yaklaşık Adet *"><Input type="number" min="1" value={values.approxQuantity} onChange={e => field("approxQuantity", e.target.value)} /></Field>
    <Field label="Ağırlık (kg)"><Input inputMode="decimal" value={values.weightKg} onChange={e => field("weightKg", e.target.value)} /></Field>
    <Field label="Karantinaya Alan Kişi *"><Input value={values.quarantineTakenBy} onChange={e => field("quarantineTakenBy", e.target.value)} /></Field>
    <Field label="Kalite Kontrol Personeli"><Input value={values.qualityControllerName} onChange={e => field("qualityControllerName", e.target.value)} /></Field>
    <Field label="Kalite Kontrol Görevi"><Input value={values.qualityControllerRole} onChange={e => field("qualityControllerRole", e.target.value)} /></Field>
    <div className="space-y-2 md:col-span-2 lg:col-span-3"><Label>Karantina Sebebi *</Label><Textarea rows={3} value={values.reason} onChange={e => field("reason", e.target.value)} /></div>
    <div className="space-y-2 md:col-span-2 lg:col-span-3"><Label>Kalite Kontrol İlk Açıklaması</Label><Textarea rows={3} value={values.qualityControlExplanation} onChange={e => field("qualityControlExplanation", e.target.value)} /></div>
  </div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button><Button onClick={submit} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{item ? "Kaydı Güncelle" : "Karantinaya Al"}</Button></DialogFooter></DialogContent></Dialog>
}

function ReleaseRequestDialog({ item, open, onOpenChange, onSubmit }: { item: QuarantineItem | null; open: boolean; onOpenChange: (open: boolean) => void; onSubmit: (values: { quantity: number; reason: string; qualityControlExplanation: string; qualityControllerName?: string; qualityControllerRole?: string }) => Promise<void> }) {
  const [quantity, setQuantity] = React.useState("")
  const [reason, setReason] = React.useState("")
  const [qcExplanation, setQcExplanation] = React.useState("")
  const [qcName, setQcName] = React.useState("")
  const [qcRole, setQcRole] = React.useState("Kalite Kontrol")
  const [saving, setSaving] = React.useState(false)
  React.useEffect(() => { if (open && item) { setQuantity(String(item.approxQuantity)); setReason(item.releaseRequest?.reason || ""); setQcExplanation(item.qualityControlExplanation || ""); setQcName(item.qualityControllerName || ""); setQcRole(item.qualityControllerRole || "Kalite Kontrol") } }, [open, item])
  const submit = async () => { setSaving(true); try { await onSubmit({ quantity: Number(quantity), reason, qualityControlExplanation: qcExplanation, qualityControllerName: qcName, qualityControllerRole: qcRole }) } finally { setSaving(false) } }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[94dvh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>Ürün Çıkış Talebi</DialogTitle><DialogDescription>{item?.quarantineCode} numaralı ürün için talep üretim direktörünün onayına gönderilecektir.</DialogDescription></DialogHeader><div className="rounded-lg border bg-muted/30 p-4 text-sm"><div className="grid grid-cols-2 gap-3"><div><span className="text-muted-foreground">Ürün</span><div className="font-semibold">{item?.productType} / {item?.caliber}</div></div><div><span className="text-muted-foreground">Mevcut miktar</span><div className="font-semibold">{item?.approxQuantity.toLocaleString("tr-TR")} adet</div></div></div></div><div className="grid gap-4 md:grid-cols-2"><Field label="Çıkış Miktarı *"><Input type="number" min="1" max={item?.approxQuantity} value={quantity} onChange={e => setQuantity(e.target.value)} /></Field><Field label="Kalite Kontrol Personeli"><Input value={qcName} onChange={e => setQcName(e.target.value)} /></Field><Field label="Kalite Kontrol Görevi"><Input value={qcRole} onChange={e => setQcRole(e.target.value)} /></Field><div /><div className="space-y-2 md:col-span-2"><Label>Çıkış Sebebi *</Label><Textarea rows={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="Ürünün neden karantinadan çıkarılmak istendiğini yazın." /></div><div className="space-y-2 md:col-span-2"><Label>Kalite Kontrol Açıklaması *</Label><Textarea rows={4} value={qcExplanation} onChange={e => setQcExplanation(e.target.value)} placeholder="Kontrol sonucu, karar dayanağı ve varsa şartları yazın." /></div></div>{item && <QuarantineAttachments item={item} />}<DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button><Button onClick={submit} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Direktör Onayına Gönder</Button></DialogFooter></DialogContent></Dialog>
}

function ReviewDialog({ item, open, canDecide, onOpenChange, onReview }: { item: QuarantineItem | null; open: boolean; canDecide: boolean; onOpenChange: (open: boolean) => void; onReview: (decision: "approved" | "rejected", note: string) => Promise<void> }) {
  const [note, setNote] = React.useState("")
  const [saving, setSaving] = React.useState<"approved" | "rejected" | null>(null)
  React.useEffect(() => { if (open) setNote("") }, [open])
  const review = async (decision: "approved" | "rejected") => { setSaving(decision); try { await onReview(decision, note) } finally { setSaving(null) } }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[94dvh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>{canDecide ? "Üretim Direktörü Çıkış Kararı" : "Çıkış Talebi Ayrıntıları"}</DialogTitle><DialogDescription>Onaylanan talep Genel Müdür kararına sunulur. Ürün bu aşamada karantinada kalır.</DialogDescription></DialogHeader>{item?.releaseRequest && <div className="space-y-4"><div className="grid gap-3 rounded-xl border bg-muted/30 p-4 text-sm sm:grid-cols-3"><div><span className="text-muted-foreground">Ürün</span><div className="font-semibold">{item.productType}</div></div><div><span className="text-muted-foreground">Lot</span><div className="font-semibold">{item.lotNumber}</div></div><div><span className="text-muted-foreground">Talep miktarı</span><div className="font-semibold">{item.releaseRequest.quantity.toLocaleString("tr-TR")} adet</div></div></div><div><Label>Çıkış Sebebi</Label><p className="mt-2 rounded-lg border p-3 text-sm">{item.releaseRequest.reason}</p></div><div><Label>Kalite Kontrol Açıklaması</Label><p className="mt-2 whitespace-pre-wrap rounded-lg border p-3 text-sm">{item.releaseRequest.qualityControlExplanation}</p></div>{canDecide && <Field label="Direktör Notu (red işleminde zorunlu)"><Textarea rows={3} value={note} onChange={e => setNote(e.target.value)} /></Field>}</div>}{item && <QuarantineAttachments item={item} />}<DialogFooter className="gap-2 sm:justify-between">{canDecide && <Button variant="destructive" onClick={() => review("rejected")} disabled={!!saving}>{saving === "rejected" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Talebi Reddet</Button>}<div className="flex gap-2"><Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button>{canDecide && <Button onClick={() => review("approved")} disabled={!!saving}>{saving === "approved" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Genel Müdüre Sun</Button>}</div></DialogFooter></DialogContent></Dialog>
}

function DocumentDialog({ item, kind, open, onOpenChange }: { item: QuarantineItem | null; kind: "label" | "decision-and-release"; open: boolean; onOpenChange: (open: boolean) => void }) {
  const request = item?.releaseRequest
  const [values, setValues] = React.useState<Record<string, string>>({})
  const [labelSize, setLabelSize] = React.useState({ width: 100, height: 70 })
  React.useEffect(() => { if (open && item) setValues({
    quarantineTakenBy: item.quarantineTakenBy || item.enteredBy,
    qcName: request?.qualityControllerName || item.qualityControllerName || "",
    qcRole: request?.qualityControllerRole || item.qualityControllerRole || "Kalite Kontrol",
    qcExplanation: request?.qualityControlExplanation || item.qualityControlExplanation || "",
    decision: request?.reviewNote || "",
    directorName: request?.reviewedByName || "Mehmet Samir IŞIK",
    gmName: request?.generalManagerDecision?.reviewedByName || "",
    releaseDate: request?.completedAt || item.releaseDate || request?.generalManagerDecision?.reviewedAt || "",
    quantity: request?.quantity?.toString() || "",
    reason: request?.reason || item.releaseReason || "",
  }) }, [open, item, request])
  if (!item) return null
  const set = (key: string, value: string) => setValues(previous => ({ ...previous, [key]: value }))
  const id = `quarantine-document-${kind}`
  const title = kind === "label" ? "Karantina Etiketi" : "Ürün Karar ve Çıkış Formu"
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[94vh] max-w-6xl overflow-y-auto" aria-describedby={kind === 'label' ? `${id}-description` : undefined}><DialogHeader><DialogTitle>{title}</DialogTitle>{kind === "label" && <DialogDescription id={`${id}-description`}>{labelSize.width}×{labelSize.height} mm</DialogDescription>}</DialogHeader>{kind !== "label" && <div className="grid gap-4 rounded-xl border bg-muted/20 p-4 md:grid-cols-3">
    {<Field label="Karantinaya Alan"><Input value={values.quarantineTakenBy || ""} onChange={e => set("quarantineTakenBy", e.target.value)} /></Field>}
    <Field label="Kalite Kontrol Personeli"><Input value={values.qcName || ""} onChange={e => set("qcName", e.target.value)} /></Field><Field label="Kalite Kontrol Görevi"><Input value={values.qcRole || ""} onChange={e => set("qcRole", e.target.value)} /></Field>
    {<><Field label="Çıkış Tarihi"><Input type="date" value={(values.releaseDate || "").slice(0, 10)} onChange={e => set("releaseDate", e.target.value)} /></Field><Field label="Çıkış Miktarı"><Input type="number" value={values.quantity || ""} onChange={e => set("quantity", e.target.value)} /></Field><div /></>}
    <div className="space-y-2 md:col-span-3"><Label>Kalite Kontrol Açıklaması</Label><Textarea rows={3} value={values.qcExplanation || ""} onChange={e => set("qcExplanation", e.target.value)} /></div>
    {<div className="space-y-2 md:col-span-3"><Label>Ürün Hakkında Karar / Talimat</Label><Textarea rows={3} value={values.decision || ""} onChange={e => set("decision", e.target.value)} /></div>}{<div className="space-y-2 md:col-span-3"><Label>Çıkış Sebebi</Label><Textarea rows={3} value={values.reason || ""} onChange={e => set("reason", e.target.value)} /></div>}
    <Field label="Üretim Direktörü"><Input value={values.directorName || ""} onChange={e => set("directorName", e.target.value)} /></Field><Field label="Genel Müdür"><Input value={values.gmName || ""} onChange={e => set("gmName", e.target.value)} /></Field>
  </div>}{kind === 'label' && <div className="flex flex-wrap items-center gap-2" aria-label="Karantina etiketi boyutu"><Button variant={labelSize.width === 70 ? 'default' : 'outline'} onClick={() => setLabelSize({ width: 70, height: 100 })}>70×100 mm</Button><Button variant={labelSize.width === 100 ? 'default' : 'outline'} onClick={() => setLabelSize({ width: 100, height: 70 })}>100×70 mm</Button><Button variant="outline" onClick={() => fitQuarantineLabel(document.getElementById(id)?.querySelector<HTMLElement>('.q-label') || null)}>Sayfaya Sığdır</Button></div>}<div className="overflow-auto rounded-xl border bg-slate-100 p-4"><div id={id} className="mx-auto w-fit bg-white shadow-sm">{kind === "label" ? <LabelDocument item={item} width={labelSize.width} height={labelSize.height} /> : <DecisionAndReleaseDocument item={item} values={values} />}</div></div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button><Button onClick={() => printElement(id, title, kind === 'label' ? labelSize : undefined)}><Printer className="mr-2 h-4 w-4" />Yazdır</Button></DialogFooter></DialogContent></Dialog>
}

function HistoryEditor({ entry, onClose, onSave, saving }: { entry: ActivityRow | null; onClose: () => void; onSave: (change: QuarantineHistoryChange) => Promise<boolean>; saving: boolean }) {
  const [note, setNote] = React.useState('')
  const [quantity, setQuantity] = React.useState('')
  React.useEffect(() => { setNote(entry?.note || ''); setQuantity(entry?.quantity == null ? '' : String(entry.quantity)) }, [entry])
  return <Dialog open={!!entry} onOpenChange={open => { if (!open && !saving) onClose() }}><DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-lg"><DialogHeader><DialogTitle>İşlem Geçmişini Düzenle</DialogTitle><DialogDescription>{entry?.quarantineCode} · {entry && actionLabels[entry.action]}. Bu değişiklik yalnızca geçmiş satırını günceller; stok miktarı ve çıkış onayı değişmez.</DialogDescription></DialogHeader><Field label="Miktar (adet)"><Input inputMode="numeric" type="number" min="0" step="1" value={quantity} disabled={saving} onChange={event => setQuantity(event.target.value)} /></Field><Field label="Açıklama"><Textarea value={note} disabled={saving} onChange={event => setNote(event.target.value)} /></Field><DialogFooter className="gap-2"><Button variant="outline" disabled={saving} onClick={onClose}>İptal</Button><Button disabled={saving} onClick={async () => { if (await onSave({ action: 'edit', note, quantity: quantity.trim() ? Number(quantity) : null })) onClose() }}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</Button></DialogFooter></DialogContent></Dialog>
}

export default function KarantinaPage() {
  const { quarantineItems, fetchQuarantineItems, addQuarantineItem, updateQuarantineItem, manageQuarantineHistory, requestQuarantineRelease, reviewQuarantineRelease, reviewQuarantineGeneralManager, completeQuarantineRelease, removeQuarantineReleaseApproval, hasPermission, currentUser, dataLoaded } = useStore()
  const { toast } = useToast()
  const [tab, setTab] = React.useState("active")
  const now = new Date()
  const [editorOpen, setEditorOpen] = React.useState(false)
  const [editingItem, setEditingItem] = React.useState<QuarantineItem | null>(null)
  const [editingHistory, setEditingHistory] = React.useState<ActivityRow | null>(null)
  const [deletingHistory, setDeletingHistory] = React.useState<ActivityRow | null>(null)
  const [historyBusy, setHistoryBusy] = React.useState(false)
  const [showDeletedHistory, setShowDeletedHistory] = React.useState(false)
  const [historyRange, setHistoryRange] = React.useState<QuarantineHistoryRange>({ from: '', to: '' })
  const [historyArchive, setHistoryArchive] = React.useState<{ owner: string; range: QuarantineHistoryRange; items: ArchivedQuarantineItem[] } | null>(null)
  const [historyLimit, setHistoryLimit] = React.useState(30)
  const [historyReading, setHistoryReading] = React.useState(false)
  const [historyError, setHistoryError] = React.useState('')
  const historyQuery = React.useRef<AbortController | null>(null)
  const [requestItem, setRequestItem] = React.useState<QuarantineItem | null>(null)
  const [reviewItem, setReviewItem] = React.useState<QuarantineItem | null>(null)
  const [gmReviewItem, setGmReviewItem] = React.useState<QuarantineItem | null>(null)
  const [approvalToRemove, setApprovalToRemove] = React.useState<QuarantineItem | null>(null)
  const [removingApproval, setRemovingApproval] = React.useState(false)
  const [completeItem, setCompleteItem] = React.useState<QuarantineItem | null>(null)
  const [documentItem, setDocumentItem] = React.useState<QuarantineItem | null>(null)
  const [documentKind, setDocumentKind] = React.useState<"label" | "decision-and-release">("label")
  const [inventoryReportDate, setInventoryReportDate] = React.useState<string | null>(null)
  const [inventorySinglePage, setInventorySinglePage] = React.useState(false)
  const [exportingInventory, setExportingInventory] = React.useState(false)
  const [activeSearch, setActiveSearch] = React.useState("")
  const [activeStatusFilter, setActiveStatusFilter] = React.useState<"all" | "quarantine" | "pending" | "gm" | "approved" | "rejected">("all")

  const isCeo = isQuarantineGeneralManager(currentUser?.role)
  const canViewQuarantine = hasPermission("view_quarantine")
  const archive = canViewQuarantine && historyArchive?.owner === currentUser?.id ? historyArchive : null
  const resetHistory = React.useCallback(() => {
    historyQuery.current?.abort()
    historyQuery.current = null
    setHistoryArchive(null)
    setHistoryReading(false)
    setHistoryLimit(30)
    setHistoryError('')
    setHistoryRange({ from: '', to: '' })
  }, [])
  React.useEffect(() => {
    resetHistory()
    return () => {
      historyQuery.current?.abort()
      historyQuery.current = null
    }
  }, [currentUser?.id, canViewQuarantine, resetHistory])
  React.useEffect(() => {
    if (!isCeo || canViewQuarantine) fetchQuarantineItems()
  }, [fetchQuarantineItems, isCeo, canViewQuarantine])

  const canManage = hasPermission("manage_quarantine")
  const isAdmin = currentUser?.role === 'Admin'
  const canGmApprove = isCeo || isAdmin || hasPermission("approve_quarantine_gm")
  const isProductionDirector = currentUser?.role?.toLocaleLowerCase("tr-TR").includes("üretim direktör")
  const canApprove = hasPermission("approve_quarantine_release") || !!isProductionDirector
  const activeItems = React.useMemo(() => quarantineItems.filter(item => item.status === "active" && !item.deletedAt).sort((a, b) => b.entryDate.localeCompare(a.entryDate)), [quarantineItems])
  const pendingItems = React.useMemo(() => activeItems.filter(item => item.releaseRequest?.status === "pending"), [activeItems])
  const gmPendingItems = React.useMemo(() => activeItems.filter(awaitsQuarantineGeneralManager), [activeItems])
  const ceoDecisions = React.useMemo(() => approvedQuarantineDecisions(quarantineItems), [quarantineItems])
  React.useEffect(() => {
    if (isCeo) setTab("gm-approvals")
  }, [isCeo])
  const releasedItems = React.useMemo(() => quarantineItems.filter(item => item.status === "released"), [quarantineItems])
  const totalQuantity = React.useMemo(() => activeItems.reduce((sum, item) => sum + item.approxQuantity, 0), [activeItems])
  const filteredActiveItems = React.useMemo(() => {
    const q = activeSearch.trim().toLocaleLowerCase("tr-TR")
    return activeItems.filter(item => {
      if (activeStatusFilter === "pending" && item.releaseRequest?.status !== "pending") return false
      if (activeStatusFilter === "gm" && !awaitsQuarantineGeneralManager(item)) return false
      if (activeStatusFilter === "approved" && !hasFinalQuarantineApproval(item.releaseRequest)) return false
      if (activeStatusFilter === "rejected" && item.releaseRequest?.status !== "rejected") return false
      if (activeStatusFilter === "quarantine" && (item.releaseRequest?.status === "pending" || awaitsQuarantineGeneralManager(item) || item.releaseRequest?.status === "approved" || item.releaseRequest?.status === "rejected")) return false
      if (!q) return true
      return [
        item.quarantineCode, item.productType, item.caliber, item.lotNumber,
        item.workOrderNumber, item.reason, item.quarantineTakenBy, item.enteredBy, item.marking,
      ].join(" ").toLocaleLowerCase("tr-TR").includes(q)
    })
  }, [activeItems, activeSearch, activeStatusFilter])
  const exportInventory = async (variant: QuarantineExcelFormat) => {
    if (!activeItems.length || exportingInventory) return
    setExportingInventory(true)
    try {
      const { downloadActiveQuarantineWorkbook } = await import('@/lib/quarantine-inventory-excel')
      downloadActiveQuarantineWorkbook(activeItems, variant)
    } catch (error) {
      toast({ title: 'Excel indirilemedi', description: errorMessage(error), variant: 'destructive' })
    } finally {
      setExportingInventory(false)
    }
  }
  const loadHistory = async () => {
    if (!currentUser || !canViewQuarantine || historyQuery.current || historyBusy) return
    if (!validQuarantineHistoryRange(historyRange)) {
      setHistoryError('Geçerli bir başlangıç ve bitiş tarihi seçin.')
      return
    }
    const controller = new AbortController()
    historyQuery.current = controller
    setHistoryReading(true)
    setHistoryError('')
    try {
      const items = await loadQuarantineHistoryRange(historyRange, controller.signal)
      if (controller.signal.aborted) return
      setHistoryArchive({ owner: currentUser.id, range: historyRange, items })
      setHistoryLimit(30)
    } catch {
      if (!controller.signal.aborted) setHistoryError('İşlem geçmişi yüklenemedi. Lütfen tekrar deneyin.')
    } finally {
      if (historyQuery.current === controller) {
        historyQuery.current = null
        setHistoryReading(false)
      }
    }
  }
  const activities = React.useMemo<ActivityRow[]>(() => {
    const map = new Map<string, ActivityRow>()
    const addEntries = (item: Pick<QuarantineItem, 'id' | 'quarantineCode' | 'productType' | 'lotNumber'>, entries: QuarantineHistoryEntry[]) => {
      entries.filter(entry => !entry.deletedAt || (isAdmin && showDeletedHistory)).forEach(entry => map.set(`${item.id}:${entry.id}`, { ...entry, itemId: item.id, quarantineCode: item.quarantineCode, productType: item.productType, lotNumber: item.lotNumber }))
    }
    if (archive) archive.items.forEach(item => addEntries(item, item.history))
    else quarantineItems.forEach(item => addEntries(item, quarantineHistory(item)))
    return [...map.values()].sort((a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0))
  }, [archive, quarantineItems, isAdmin, showDeletedHistory])
  const visibleActivities = activities.slice(0, archive ? historyLimit : 30)

  const changeActivity = async (entry: ActivityRow, change: QuarantineHistoryChange) => {
    if (!isAdmin || historyBusy || historyReading) return false
    setHistoryBusy(true)
    try {
      const updated = await manageQuarantineHistory(entry.itemId, entry.id, change)
      setHistoryArchive(previous => previous && previous.owner === currentUser?.id ? {
        ...previous,
        items: previous.items.map(item => item.id === entry.itemId ? { ...item, history: quarantineEventsInRange(updated, previous.range) } : item),
      } : previous)
      toast({ title: change.action === 'edit' ? 'Geçmiş kaydı güncellendi' : change.action === 'delete' ? 'Geçmiş kaydı silindi' : 'Geçmiş kaydı geri alındı' })
      return true
    }
    catch (error) { toast({ title: 'İşlem tamamlanamadı', description: errorMessage(error), variant: 'destructive' }); return false }
    finally { setHistoryBusy(false) }
  }

  const showDocument = (item: QuarantineItem, kind: "label" | "decision-and-release") => { setDocumentItem(item); setDocumentKind(kind) }
  const saveItem = async (itemId: string | null, values: ItemFormData) => {
    const quantity = parseNumber(values.approxQuantity)
    const weight = values.weightKg.trim() ? parseNumber(values.weightKg) : 0
    if (!values.productType.trim() || !values.lotNumber.trim() || !values.reason.trim() || !values.quarantineTakenBy.trim()) throw new Error("Ürün, lot, karantina sebebi ve karantinaya alan kişi zorunludur.")
    if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Yaklaşık adet sıfırdan büyük olmalıdır.")
    if (!Number.isFinite(weight) || weight < 0) throw new Error("Ağırlık bilgisi geçerli değil.")
    const payload = {
      quarantineCode: values.quarantineCode.trim(),
      workOrderNumber: values.workOrderNumber.trim(), caliber: values.caliber.trim(), lotNumber: values.lotNumber.trim(), productType: values.productType.trim(), marking: values.marking.trim(), grain: values.grain.trim(),
      approxQuantity: Math.round(quantity), weightKg: weight, reason: values.reason.trim(), quarantineTakenBy: values.quarantineTakenBy.trim(), qualityControllerName: values.qualityControllerName.trim(), qualityControllerRole: values.qualityControllerRole.trim(), qualityControlExplanation: values.qualityControlExplanation.trim(),
    }
    try {
      if (itemId) {
        if (!editingItem || editingItem.id !== itemId) throw new Error('Düzenlenen kayıt bulunamadı.')
        const entryDate = changeQuarantineEntryDay(values.entryDay, editingItem.entryDate)
        await updateQuarantineItem(itemId, { ...payload, ...(entryDate !== editingItem.entryDate ? { entryDate } : {}) })
      }
      else await addQuarantineItem(payload)
      toast({ title: itemId ? "Kayıt güncellendi" : "Ürün karantinaya alındı", description: "İşlem hareket geçmişine kaydedildi." })
      setEditorOpen(false); setEditingItem(null)
    } catch (error) { toast({ title: "İşlem tamamlanamadı", description: errorMessage(error), variant: "destructive" }); throw error }
  }

  if (isCeo && !canViewQuarantine) return <p className="text-sm text-muted-foreground">Karantina görüntüleme yetkiniz bulunmuyor.</p>
  if (!dataLoaded.quarantineItems) return <div className="flex min-h-[55vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>

  return <div className="min-w-0 space-y-4 pb-8 sm:space-y-6">
    <header className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:size-11">
            <ShieldCheck className="size-5 sm:size-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight sm:text-3xl">Karantina Yönetimi</h1>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">Ürün kabulü, kalite değerlendirmesi, direktör onayı ve kontrollü çıkış işlemleri.</p>
          </div>
        </div>
        <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <Button className="h-10 w-full sm:w-auto" variant="outline" onClick={() => setInventoryReportDate(new Date().toISOString())}><Printer className="mr-2 h-4 w-4" />Listeyi Yazdır</Button>
          {canManage && <Button className="h-10 w-full sm:w-auto" onClick={() => { setEditingItem(null); setEditorOpen(true) }}><PackagePlus className="mr-2 h-4 w-4" />Karantinaya Ürün Ekle</Button>}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <StatCard icon={<Box />} label="Aktif ürün" value={activeItems.length.toLocaleString("tr-TR")} color="blue" />
        <StatCard icon={<PackageCheck />} label="Karantina miktarı" value={`${totalQuantity.toLocaleString("tr-TR")} adet`} color="violet" />
        <StatCard icon={<Clock3 />} label="Onay bekleyen" value={pendingItems.length.toLocaleString("tr-TR")} color="amber" />
        <StatCard icon={<History />} label="Tamamlanan çıkış" value={releasedItems.length.toLocaleString("tr-TR")} color="emerald" />
      </div>
    </header>

    <Tabs value={tab} onValueChange={setTab} className="space-y-4">
      <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:grid-cols-4">
        <TabsTrigger value="active" className="gap-1.5 px-2 py-2 text-xs sm:gap-2 sm:py-2.5 sm:text-sm">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span className="truncate">Aktif Karantina</span>
        </TabsTrigger>
        <TabsTrigger value="approvals" className="gap-1.5 px-2 py-2 text-xs sm:gap-2 sm:py-2.5 sm:text-sm">
          <ClipboardCheck className="h-4 w-4 shrink-0" />
          <span className="truncate">Çıkış Onayları</span>
          {pendingItems.length > 0 && <Badge className="ml-0.5 h-5 min-w-5 justify-center px-1.5 text-[11px]">{pendingItems.length}</Badge>}
        </TabsTrigger>
        <TabsTrigger value="gm-approvals" className="gap-1.5 px-2 py-2 text-xs sm:gap-2 sm:py-2.5 sm:text-sm">
          <BadgeCheck className="h-4 w-4 shrink-0" />
          <span className="truncate">GM Onayı</span>
          {gmPendingItems.length > 0 && <Badge className="ml-0.5 h-5 min-w-5 justify-center bg-amber-600 px-1.5 text-[11px] text-white hover:bg-amber-600">{gmPendingItems.length}</Badge>}
        </TabsTrigger>
        <TabsTrigger value="history" className="gap-1.5 px-2 py-2 text-xs sm:gap-2 sm:py-2.5 sm:text-sm">
          <Activity className="h-4 w-4 shrink-0" />
          <span className="truncate">İşlem Geçmişi</span>
        </TabsTrigger>
      </TabsList>

      <TabsContent value="active"><Card className="overflow-hidden rounded-2xl shadow-sm"><CardHeader className="space-y-3 border-b bg-muted/20 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base sm:text-lg">Aktif Karantina Listesi</CardTitle>
            <Badge variant="secondary" className="tabular-nums">{filteredActiveItems.length}</Badge>
          </div>
          <div className="inline-flex shrink-0 items-center" role="group" aria-label="Karantina Excel indirme">
            <Button type="button" variant="outline" size="sm" className="h-8 rounded-r-none px-2.5 text-xs sm:h-9 sm:px-3" title="Detaylı Excel indir" onClick={() => void exportInventory('detailed')} disabled={exportingInventory || !activeItems.length}>
              {exportingInventory ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileDown className="mr-1.5 h-4 w-4" />}Excel
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="-ml-px h-8 w-8 rounded-l-none px-0 focus-visible:z-10 sm:h-9 sm:w-9" aria-label="Excel indirme seçenekleri" disabled={exportingInventory || !activeItems.length}>
                  <ChevronDown className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => void exportInventory('detailed')}>Detaylı Excel</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void exportInventory('summary')}>Özet Excel</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {([
              ["all", "Tümü"],
              ["quarantine", "Karantinada"],
              ["pending", "Direktör Onayı"],
              ["gm", "GM Onayı"],
              ["approved", "Onaylandı"],
              ["rejected", "Reddedildi"],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveStatusFilter(key)}
                className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${activeStatusFilter === key ? "border-primary bg-primary text-primary-foreground shadow-sm" : "bg-background text-muted-foreground hover:text-foreground"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Aktif karantinada ara"
              placeholder="Kod, ürün, lot, iş emri ara…"
              value={activeSearch}
              onChange={e => setActiveSearch(e.target.value)}
              className="h-9 rounded-xl bg-background pl-9 pr-8 text-sm"
            />
            {activeSearch && (
              <button type="button" aria-label="Aramayı temizle" onClick={() => setActiveSearch("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {/* Mobil Kart Görünümü */}
        <ul className="space-y-3 bg-muted/20 p-3 lg:hidden">
          {filteredActiveItems.length === 0 ? (
            <li className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-card px-4 py-10 text-center">
              <ShieldCheck className="size-8 text-muted-foreground/45" />
              <p className="text-sm font-medium text-muted-foreground">
                {activeSearch || activeStatusFilter !== "all" ? "Filtreyle eşleşen karantina kaydı yok." : "Aktif karantina kaydı bulunmuyor."}
              </p>
              {(activeSearch || activeStatusFilter !== "all") && (
                <Button size="sm" variant="outline" className="mt-1 h-8 text-xs" onClick={() => { setActiveSearch(""); setActiveStatusFilter("all") }}>
                  Filtreleri temizle
                </Button>
              )}
            </li>
          ) : filteredActiveItems.map(item => {
            const days = quarantineElapsedDays(item.entryDate, now)
            const takenBy = item.quarantineTakenBy || item.enteredBy
            const lotMeta = [item.marking, item.grain].filter(Boolean).join(" · ")
            const entryDay = quarantineEntryDay(item.entryDate)
            const releaseLocked = item.releaseRequest?.status === "pending" || item.releaseRequest?.status === "approved"
            const borderTone = item.releaseRequest?.status === "pending" || awaitsQuarantineGeneralManager(item)
              ? "border-l-amber-500"
              : item.releaseRequest?.status === "approved"
                ? "border-l-emerald-500"
                : item.releaseRequest?.status === "rejected"
                  ? "border-l-red-500"
                  : "border-l-blue-500"
            return (
              <li key={item.id} className={`overflow-hidden rounded-xl border border-l-4 bg-card shadow-sm ${borderTone}`}>
                <div className="space-y-2.5 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-primary">{item.quarantineCode}</span>
                      {days !== null && <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">{days} gün</span>}
                    </div>
                    {statusBadge(item)}
                  </div>

                  <div>
                    <h3 className="text-base font-semibold leading-snug text-foreground">
                      {item.productType} <span className="text-sm font-normal text-muted-foreground">({item.caliber})</span>
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="rounded bg-muted/70 px-1.5 py-0.5 font-mono font-medium text-foreground">Lot: {item.lotNumber}</span>
                      {item.workOrderNumber && <span className="rounded border bg-background px-1.5 py-0.5">İE {item.workOrderNumber}</span>}
                      {lotMeta && <span>{lotMeta}</span>}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/30 p-2.5 text-xs">
                    <div>
                      <span className="text-[11px] text-muted-foreground">Miktar / Ağırlık</span>
                      <p className="mt-0.5 font-semibold tabular-nums text-foreground">{item.approxQuantity.toLocaleString("tr-TR")} adet</p>
                      <p className="text-[11px] tabular-nums text-muted-foreground">{item.weightKg.toLocaleString("tr-TR")} kg</p>
                    </div>
                    <div>
                      <span className="text-[11px] text-muted-foreground">Karantinaya Alan</span>
                      <p className="mt-0.5 truncate font-medium text-foreground">{takenBy}</p>
                      <p className="text-[11px] tabular-nums text-muted-foreground">{entryDay ? dateTime(item.entryDate) : "—"}</p>
                    </div>
                  </div>

                  <div className="rounded-lg border bg-background/60 p-2.5 text-xs">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Karantina Sebebi</span>
                    <p className="mt-0.5 whitespace-pre-line leading-relaxed text-foreground">{item.reason}</p>
                  </div>

                  {item.releaseRequest?.status === "rejected" && (
                    <div className="rounded-lg border border-red-200 bg-red-50/70 p-2.5 text-xs text-red-700">
                      <span className="font-semibold">Ret Notu: </span>
                      <span className="whitespace-pre-line">{item.releaseRequest.generalManagerDecision ? item.releaseRequest.generalManagerDecision.note : item.releaseRequest.reviewNote}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/15 px-3 py-2">
                  <QuarantineReportsButton item={item} editable={canManage} />
                  <div className="flex items-center gap-1.5">
                    {canApprove && item.releaseRequest?.status === "pending" && (
                      <Button size="sm" className="h-8 gap-1 px-2.5 text-xs" onClick={() => setReviewItem(item)}>
                        <ClipboardCheck className="size-3.5" /> Direktör Kararı
                      </Button>
                    )}
                    {canGmApprove && awaitsQuarantineGeneralManager(item) && (
                      <Button size="sm" className="h-8 gap-1 bg-amber-600 px-2.5 text-xs text-white hover:bg-amber-700" onClick={() => setGmReviewItem(item)}>
                        <BadgeCheck className="size-3.5" /> GM Kararı
                      </Button>
                    )}
                    {canManage && hasFinalQuarantineApproval(item.releaseRequest) && (
                      <Button size="sm" className="h-8 gap-1 bg-emerald-600 px-2.5 text-xs text-white hover:bg-emerald-700" onClick={() => setCompleteItem(item)}>
                        <CheckCircle2 className="size-3.5" /> Çıkışı Tamamla
                      </Button>
                    )}
                    {canManage && !releaseLocked && (
                      <Button size="sm" variant="outline" className="h-8 gap-1 px-2.5 text-xs" onClick={() => setRequestItem(item)}>
                        <FileCheck2 className="size-3.5" /> Çıkış Talebi
                      </Button>
                    )}
                    <ItemActions item={item} canManage={canManage} canApprove={canApprove} canGmApprove={canGmApprove} onEdit={() => { setEditingItem(item); setEditorOpen(true) }} onRequest={() => setRequestItem(item)} onReview={() => setReviewItem(item)} onGmReview={() => setGmReviewItem(item)} onComplete={() => setCompleteItem(item)} onPrint={kind => showDocument(item, kind)} />
                  </div>
                </div>
              </li>
            )
          })}
        </ul>

        {/* Masaüstü Tablo Görünümü */}
        <div className="hidden overflow-x-auto lg:block">
        <Table className="min-w-[1360px] table-fixed">
          <colgroup>
            <col className="w-[138px]" /><col className="w-[168px]" /><col className="w-[142px]" /><col className="w-[96px]" />
            <col /><col className="w-[174px]" /><col className="w-[60px]" /><col className="w-[192px]" /><col className="w-[165px]" /><col className="w-16" />
          </colgroup>
          <TableHeader>
            <TableRow className="bg-muted/60 hover:bg-muted/60 [&>th]:h-10 [&>th]:px-3 [&>th]:text-xs [&>th]:font-semibold [&>th]:text-foreground/80">
              <TableHead>Ürün Kaydı</TableHead><TableHead>Ürün</TableHead><TableHead>Lot</TableHead><TableHead>Miktar</TableHead>
              <TableHead>Karantina Sebebi</TableHead><TableHead>Raporlar</TableHead><TableHead>Süre</TableHead><TableHead>Durum</TableHead>
              <TableHead>Karantinaya Alan</TableHead><TableHead className="text-right">İşlem</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredActiveItems.length === 0 ? <EmptyRow colSpan={10} text={activeSearch || activeStatusFilter !== "all" ? "Filtreyle eşleşen karantina kaydı yok." : "Aktif karantina kaydı bulunmuyor."} /> : filteredActiveItems.map(item => {
              const days = quarantineElapsedDays(item.entryDate, now)
              const takenBy = item.quarantineTakenBy || item.enteredBy
              const lotMeta = [item.marking, item.grain].filter(Boolean).join(" · ")
              const entryDay = quarantineEntryDay(item.entryDate)
              return <TableRow key={item.id} className="even:bg-muted/20 hover:bg-muted/45 [&>td]:px-3 [&>td]:py-2.5 [&>td]:align-middle [&>td]:[overflow-wrap:anywhere]">
                <TableCell>
                  <div className="font-mono text-sm font-semibold text-primary">{item.quarantineCode}</div>
                  <div className="text-xs leading-snug text-muted-foreground">{entryDay ? dateTime(item.entryDate) : "—"}<span className="block">İE {item.workOrderNumber || "—"}</span></div>
                </TableCell>
                <TableCell><div className="text-sm font-semibold leading-snug">{item.productType} <span className="font-normal text-muted-foreground">({item.caliber})</span></div></TableCell>
                <TableCell><div className="font-mono text-sm font-medium">{item.lotNumber}</div>{lotMeta && <div className="text-xs leading-snug text-muted-foreground">{lotMeta}</div>}</TableCell>
                <TableCell><div className="text-sm font-semibold tabular-nums">{item.approxQuantity.toLocaleString("tr-TR")} adet</div><div className="text-xs text-muted-foreground">{item.weightKg.toLocaleString("tr-TR")} kg</div></TableCell>
                <TableCell><p className="whitespace-pre-line text-sm leading-relaxed">{item.reason}</p></TableCell>
                <TableCell><QuarantineReportsButton item={item} editable={canManage} /></TableCell>
                <TableCell className="whitespace-nowrap text-xs">{days === null ? "—" : `${days} gün`}</TableCell>
                <TableCell>{statusBadge(item)}{item.releaseRequest?.status === "rejected" && <p className="mt-1 whitespace-pre-line text-xs leading-snug text-red-700">{item.releaseRequest.generalManagerDecision ? item.releaseRequest.generalManagerDecision.note : item.releaseRequest.reviewNote}</p>}</TableCell>
                <TableCell><div className="text-sm font-medium leading-snug">{takenBy}</div>{takenBy !== item.enteredBy && <div className="mt-0.5 text-xs leading-snug text-muted-foreground">Kaydeden: {item.enteredBy}</div>}</TableCell>
                <TableCell className="text-right"><ItemActions item={item} canManage={canManage} canApprove={canApprove} canGmApprove={canGmApprove} onEdit={() => { setEditingItem(item); setEditorOpen(true) }} onRequest={() => setRequestItem(item)} onReview={() => setReviewItem(item)} onGmReview={() => setGmReviewItem(item)} onComplete={() => setCompleteItem(item)} onPrint={kind => showDocument(item, kind)} /></TableCell>
              </TableRow>
            })}
          </TableBody>
        </Table>
        </div>
      </CardContent></Card></TabsContent>

      <TabsContent value="approvals" className="space-y-3">
        <Card className="overflow-hidden">
          <CardHeader className="space-y-1 border-b bg-muted/20 px-4 py-3">
            <CardTitle className="text-base">Üretim Direktörü Onayı Bekleyen Çıkışlar</CardTitle>
            <p className="text-xs text-muted-foreground">Oluşturuldu → Çıkış talebi → Direktör kararı → Genel Müdür onayı (otomatik çıkış)</p>
          </CardHeader>
          <CardContent className="grid items-start gap-2 p-3 lg:grid-cols-2 2xl:grid-cols-3">
            {!pendingItems.length && <p className="col-span-full p-4 text-center text-sm text-muted-foreground">Bekleyen direktör çıkış talebi yok.</p>}
            {pendingItems.map(item => {
              const request = item.releaseRequest
              if (!request) return null
              return <article key={item.id} className="grid min-w-0 gap-2 rounded-lg border bg-card p-3 min-[480px]:grid-cols-[minmax(0,1fr)_auto] min-[480px]:items-center">
                <div className="min-w-0 space-y-0.5 [overflow-wrap:anywhere]">
                  <div className="font-mono text-xs font-semibold text-primary">{item.quarantineCode}</div>
                  <h3 className="text-sm font-semibold leading-snug">{item.productType} / {item.caliber}</h3>
                  <p className="text-xs text-muted-foreground">Lot {item.lotNumber} · {request.quantity.toLocaleString("tr-TR")} adet</p>
                  <p className="text-xs text-muted-foreground">Talep eden: {request.requestedByName}</p>
                </div>
                <Button type="button" variant={canApprove ? "default" : "outline"} size="sm" className="h-8 justify-self-start"
                  onClick={() => setReviewItem(item)}><ClipboardCheck className="mr-1.5 h-4 w-4" />{canApprove ? "Talebi İncele" : "Ayrıntılar"}</Button>
              </article>
            })}
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="gm-approvals" className="space-y-3">
        <Card className="overflow-hidden">
          <CardHeader className="space-y-1 border-b bg-amber-50/60 px-4 py-3 dark:bg-amber-950/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Genel Müdür Onayı Bekleyenler</CardTitle>
                <p className="text-xs text-muted-foreground">Üretim Direktörünün onayladığı ürünler. Genel Müdür onayladığında ürün otomatik olarak karantinadan çıkarılır.</p>
              </div>
              <Badge variant="outline" className="border-amber-300 bg-amber-100/70 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                {gmPendingItems.length} bekliyor
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="grid items-start gap-3 p-3 lg:grid-cols-2">
            {!gmPendingItems.length && <p className="col-span-full p-6 text-center text-sm text-muted-foreground">Genel Müdür onayı bekleyen ürün bulunmuyor.</p>}
            {gmPendingItems.map(item => {
              const request = item.releaseRequest
              if (!request) return null
              return <article key={item.id} className="space-y-3 rounded-xl border border-l-4 border-l-amber-500 bg-card p-3.5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5 [overflow-wrap:anywhere]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-primary">{item.quarantineCode}</span>
                      <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">Direktör onayladı</Badge>
                    </div>
                    <h3 className="text-base font-semibold leading-snug">{item.productType} <span className="text-sm font-normal text-muted-foreground">({item.caliber})</span></h3>
                    <p className="text-xs text-muted-foreground">Lot {item.lotNumber} · <strong>{request.quantity.toLocaleString("tr-TR")} adet</strong> · {request.reviewedByName || 'Üretim Direktörü'} ({dateTime(request.reviewedAt)})</p>
                  </div>
                </div>
                <div className="space-y-1.5 rounded-lg bg-muted/30 p-2.5 text-xs [overflow-wrap:anywhere]">
                  <p className="whitespace-pre-line"><strong>Çıkış sebebi:</strong> {request.reason || '—'}</p>
                  <p className="whitespace-pre-line"><strong>Kalite kontrol:</strong> {request.qualityControlExplanation || '—'}</p>
                  {request.reviewNote && <p className="whitespace-pre-line"><strong>Direktör notu:</strong> {request.reviewNote}</p>}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
                  <QuarantineReportsButton item={item} editable={false} />
                  {canGmApprove ? (
                    <Button size="sm" className="h-8 gap-1.5 bg-amber-600 text-white hover:bg-amber-700" onClick={() => setGmReviewItem(item)}>
                      <BadgeCheck className="h-4 w-4" /> Onayla / Reddet
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">Genel Müdür kararı bekleniyor</span>
                  )}
                </div>
              </article>
            })}
          </CardContent>
        </Card>
        <CeoDecisionList items={ceoDecisions} onReview={canGmApprove ? setGmReviewItem : undefined} onPrintReport={item => showDocument(item, "decision-and-release")} onRemove={isAdmin ? setApprovalToRemove : undefined} />
      </TabsContent>

      <TabsContent value="history"><Card className="overflow-hidden">
        <CardHeader className="border-b bg-muted/20">
          <CardTitle className="text-lg">Ürün Ekleme, Onay ve Çıkış Geçmişi</CardTitle>
          <p className="text-sm text-muted-foreground" aria-live="polite">{archive
            ? `${archive.range.from.split('-').reverse().join('.')} – ${archive.range.to.split('-').reverse().join('.')} · ${activities.length} kayıt bulundu.`
            : 'En yeni 30 kayıt gösterilir.'}</p>
          {canViewQuarantine && <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void loadHistory() }}>
            <label className="min-w-0 flex-1 space-y-1 text-sm sm:flex-none">
              Başlangıç tarihi
              <Input type="date" required className="h-9 min-w-0" value={historyRange.from} disabled={historyReading} onChange={event => setHistoryRange({ ...historyRange, from: event.target.value })} />
            </label>
            <label className="min-w-0 flex-1 space-y-1 text-sm sm:flex-none">
              Bitiş tarihi
              <Input type="date" required className="h-9 min-w-0" value={historyRange.to} min={historyRange.from || undefined} disabled={historyReading} onChange={event => setHistoryRange({ ...historyRange, to: event.target.value })} />
            </label>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <Button size="sm" type="submit" disabled={historyReading || historyBusy || !historyRange.from || !historyRange.to}>{historyReading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Yükleniyor…</> : 'Geçmişi Getir'}</Button>
              {(archive || historyReading || historyError) && <Button size="sm" type="button" variant="outline" onClick={resetHistory}>Son 30 Kayda Dön</Button>}
            </div>
          </form>}
          {historyError && <p role="alert" className="text-sm text-destructive">{historyError}</p>}
          {isAdmin && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showDeletedHistory} onChange={event => setShowDeletedHistory(event.target.checked)} />Silinen kayıtları göster</label>}
        </CardHeader>
        <CardContent className="p-0">
          {/* İşlem Geçmişi Mobil Kart Görünümü */}
          <ul className="space-y-2.5 bg-muted/20 p-3 md:hidden">
            {visibleActivities.length === 0 ? (
              <li className="rounded-xl border border-dashed bg-card px-4 py-10 text-center text-sm text-muted-foreground">
                {archive ? "Seçilen tarihlerde işlem bulunmuyor." : "Henüz işlem geçmişi bulunmuyor."}
              </li>
            ) : visibleActivities.map(activity => (
              <li key={`${activity.itemId}:${activity.id}`} className={`rounded-xl border bg-card p-3 shadow-sm ${activity.deletedAt ? 'opacity-70' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="outline" className={actionStyles[activity.action]}>{actionLabels[activity.action]}</Badge>
                  <span className="text-[11px] tabular-nums text-muted-foreground">{dateTime(activity.timestamp)}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-sm font-bold text-primary">{activity.quarantineCode}</span>
                    <p className="text-xs text-muted-foreground">{activity.productType} · Lot {activity.lotNumber}</p>
                  </div>
                  {activity.quantity != null && (
                    <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums">{activity.quantity.toLocaleString("tr-TR")} adet</span>
                  )}
                </div>
                {activity.note && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-muted/30 p-2 text-xs leading-relaxed text-foreground">{activity.note}</p>}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[11px] text-muted-foreground">
                  <div>
                    <span className="font-medium text-foreground">{activity.userName}</span>
                    {activity.deletedAt && <span className="ml-2 text-destructive">Silindi · {activity.deletedBy}</span>}
                    {activity.editedAt && <span className="block">Düzenleyen: {activity.editedBy} · {dateTime(activity.editedAt)}</span>}
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-1">
                      {activity.deletedAt ? (
                        <Button variant="outline" size="sm" className="h-7 px-2 text-xs" disabled={historyBusy || historyReading} onClick={() => { void changeActivity(activity, { action: 'restore' }) }}><Undo2 className="mr-1 h-3.5 w-3.5" />Geri Al</Button>
                      ) : (
                        <>
                          <Button variant="ghost" size="icon" className="size-8" disabled={historyBusy || historyReading} aria-label={`${activity.quarantineCode} geçmiş kaydını düzenle`} onClick={() => setEditingHistory(activity)}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="size-8 text-destructive" disabled={historyBusy || historyReading} aria-label={`${activity.quarantineCode} geçmiş kaydını sil`} onClick={() => setDeletingHistory(activity)}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {/* İşlem Geçmişi Masaüstü Tablo */}
          <div className="hidden overflow-x-auto md:block"><Table><TableHeader><TableRow className="bg-muted/40 hover:bg-muted/40"><TableHead>Tarih</TableHead><TableHead>İşlem</TableHead><TableHead>Kayıt / Ürün</TableHead><TableHead>Miktar</TableHead><TableHead>İşlemi Yapan</TableHead><TableHead>Açıklama</TableHead>{isAdmin && <TableHead className="text-right">İşlemler</TableHead>}</TableRow></TableHeader>
        <TableBody>{visibleActivities.length === 0 ? <EmptyRow colSpan={isAdmin ? 7 : 6} text={archive ? "Seçilen tarihlerde işlem bulunmuyor." : "Henüz işlem geçmişi bulunmuyor."} /> : visibleActivities.map(activity => <TableRow key={`${activity.itemId}:${activity.id}`} className={activity.deletedAt ? 'bg-muted/40' : undefined}>
          <TableCell className="whitespace-nowrap text-sm">{dateTime(activity.timestamp)}</TableCell><TableCell><Badge variant="outline" className={actionStyles[activity.action]}>{actionLabels[activity.action]}</Badge>{activity.deletedAt && <div className="mt-1 text-xs text-destructive">Silindi · {activity.deletedBy}</div>}</TableCell><TableCell><div className="font-mono text-sm font-semibold">{activity.quarantineCode}</div><div className="text-xs text-muted-foreground">{activity.productType} · Lot {activity.lotNumber}</div></TableCell><TableCell className="tabular-nums">{activity.quantity != null ? `${activity.quantity.toLocaleString("tr-TR")} adet` : '—'}</TableCell><TableCell>{activity.userName}</TableCell><TableCell className="max-w-[360px] whitespace-pre-wrap text-sm">{activity.note || '—'}{activity.editedAt && <div className="mt-1 text-xs text-muted-foreground">Düzenleyen: {activity.editedBy} · {dateTime(activity.editedAt)}</div>}</TableCell>
          {isAdmin && <TableCell><div className="flex justify-end gap-1">{activity.deletedAt ? <Button variant="outline" size="sm" disabled={historyBusy || historyReading} onClick={() => { void changeActivity(activity, { action: 'restore' }) }}><Undo2 className="mr-1 h-4 w-4" />Geri Al</Button> : <><Button variant="ghost" size="icon" disabled={historyBusy || historyReading} aria-label={`${activity.quarantineCode} geçmiş kaydını düzenle`} onClick={() => setEditingHistory(activity)}><Pencil className="h-4 w-4" /></Button><Button variant="ghost" size="icon" disabled={historyBusy || historyReading} className="text-destructive" aria-label={`${activity.quarantineCode} geçmiş kaydını sil`} onClick={() => setDeletingHistory(activity)}><Trash2 className="h-4 w-4" /></Button></>}</div></TableCell>}
        </TableRow>)}</TableBody></Table></div>
          {archive && historyLimit < activities.length && <div className="flex justify-center border-t p-3"><Button variant="outline" size="sm" onClick={() => setHistoryLimit(value => value + 30)}>30 Kayıt Daha Göster</Button></div>}
        </CardContent>
      </Card></TabsContent>
    </Tabs>

    <Dialog open={!!inventoryReportDate} onOpenChange={open => { if (!open) setInventoryReportDate(null) }}><DialogContent className="flex max-h-[94dvh] max-w-[96vw] flex-col" aria-describedby={undefined}><DialogHeader><DialogTitle>Karantina Listesi · A4 Yatay</DialogTitle></DialogHeader><div className="min-h-0 flex-1 overflow-auto rounded-md border bg-muted p-3"><div id="quarantine-inventory-report" className="mx-auto w-fit bg-white p-4">{inventoryReportDate && <QuarantineInventoryReport items={activeItems} generatedAt={inventoryReportDate} singlePage={inventorySinglePage} />}</div></div><DialogFooter className="flex-wrap gap-2"><Button variant="outline" onClick={() => setInventoryReportDate(null)}>Kapat</Button><Button variant={inventorySinglePage ? 'default' : 'outline'} aria-pressed={inventorySinglePage} onClick={() => setInventorySinglePage(value => !value)}>{inventorySinglePage ? 'Normal Boyuta Dön' : 'Tek Sayfaya Sığdır'}</Button><Button onClick={() => printElement('quarantine-inventory-report', 'Karantina Alanı Ürün Listesi')}><Printer className="mr-2 h-4 w-4" />Yazdır</Button></DialogFooter></DialogContent></Dialog>
    <ItemDialog open={editorOpen} onOpenChange={setEditorOpen} item={editingItem} defaultPerson={currentUser?.name || ""} onSave={saveItem} />
    {isAdmin && <HistoryEditor entry={editingHistory} saving={historyBusy} onClose={() => setEditingHistory(null)} onSave={change => editingHistory ? changeActivity(editingHistory, change) : Promise.resolve(false)} />}
    <AlertDialog open={isAdmin && !!approvalToRemove} onOpenChange={open => { if (!open && !removingApproval) setApprovalToRemove(null) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Çıkış kaydı listeden kaldırılsın mı?</AlertDialogTitle>
          <AlertDialogDescription>
            {approvalToRemove?.quarantineCode} · {approvalToRemove && isOpenQuarantineRelease(approvalToRemove) ? 'Açık talep iptal edilir. Ürün karantinada kalır; gerekirse yeni talep açılabilir.' : 'Karar yalnızca bu listeden kaldırılır.'} Stok ve işlem geçmişi korunur.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={removingApproval}>Vazgeç</AlertDialogCancel>
          <AlertDialogAction disabled={removingApproval} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={async event => {
            event.preventDefault()
            if (!isAdmin || !approvalToRemove || removingApproval) return
            setRemovingApproval(true)
            try {
              await removeQuarantineReleaseApproval(approvalToRemove.id, quarantineReleaseVersion(approvalToRemove.releaseRequest))
              setApprovalToRemove(null)
              toast({ title: 'Çıkış kaydı listeden kaldırıldı' })
            } catch (error) {
              toast({ title: 'Kayıt kaldırılamadı', description: errorMessage(error), variant: 'destructive' })
            } finally { setRemovingApproval(false) }
          }}>{removingApproval ? 'Kaldırılıyor…' : 'Kaldır'}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <AlertDialog open={isAdmin && !!deletingHistory} onOpenChange={open => { if (!open && !historyBusy) setDeletingHistory(null) }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Geçmiş kaydı silinsin mi?</AlertDialogTitle><AlertDialogDescription>Yalnızca bu işlem geçmişi satırı listeden kaldırılır. Ürün ve stok bilgileri değişmez. Silinen kayıtları göster seçeneğinden geri alabilirsiniz.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={historyBusy}>Vazgeç</AlertDialogCancel><AlertDialogAction disabled={historyBusy} onClick={async event => { event.preventDefault(); if (deletingHistory && await changeActivity(deletingHistory, { action: 'delete' })) setDeletingHistory(null) }}>{historyBusy ? 'Siliniyor…' : 'Sil'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <ReleaseRequestDialog item={requestItem} open={!!requestItem} onOpenChange={open => !open && setRequestItem(null)} onSubmit={async values => { if (!requestItem) return; try { await requestQuarantineRelease(requestItem.id, values); toast({ title: "Çıkış talebi gönderildi", description: "Ürün, üretim direktörü onay verene kadar karantinada kalır." }); setRequestItem(null); setTab("approvals") } catch (error) { toast({ title: "Talep oluşturulamadı", description: errorMessage(error), variant: "destructive" }); throw error } }} />
    <ReviewDialog item={reviewItem} canDecide={canApprove} open={!!reviewItem} onOpenChange={open => !open && setReviewItem(null)} onReview={async (decision, note) => { if (!reviewItem) return; try { await reviewQuarantineRelease(reviewItem.id, decision, note); toast({ title: decision === "approved" ? "Genel Müdür onayına sunuldu" : "Çıkış talebi reddedildi", description: decision === "approved" ? "Genel Müdür onay verdiğinde ürün karantinadan çıkarılacaktır." : "Ürün aktif karantinada kalmaya devam ediyor." }); setReviewItem(null); setTab(decision === "approved" ? "gm-approvals" : "active") } catch (error) { toast({ title: "Karar kaydedilemedi", description: errorMessage(error), variant: "destructive" }); throw error } }} />
    <GeneralManagerDecisionDialog key={gmReviewItem?.id || 'closed'} item={gmReviewItem} onClose={() => setGmReviewItem(null)} onSave={async (decision, note) => {
      const request = gmReviewItem?.releaseRequest
      if (!gmReviewItem || !request) return
      try {
        await reviewQuarantineGeneralManager(gmReviewItem.id, request.requestedAt, decision, note)
        toast({
          title: decision === 'approved' ? 'Genel Müdür onayladı · Ürün karantinadan çıkarıldı' : 'Genel Müdür talebi reddetti',
          description: decision === 'approved' ? 'Onaylanan miktar otomatik olarak karantinadan çıkarıldı ve geçmişe işlendi.' : 'Ürün karantinada kaldı. Yeni çıkış talebi açılabilir.',
        })
        setGmReviewItem(null)
      } catch (error) { toast({ title: 'Karar kaydedilemedi', description: errorMessage(error), variant: 'destructive' }) }
    }} />
    <AlertDialog open={!!completeItem} onOpenChange={open => !open && setCompleteItem(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Onaylı çıkış tamamlansın mı?</AlertDialogTitle><AlertDialogDescription>{completeItem?.releaseRequest?.quantity.toLocaleString("tr-TR")} adet ürün karantinadan çıkarılacak. Bu işlem miktarı stoktan düşürür ve hareket geçmişine kaydeder.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Vazgeç</AlertDialogCancel><AlertDialogAction onClick={async event => { event.preventDefault(); if (!completeItem) return; try { await completeQuarantineRelease(completeItem.id); toast({ title: "Karantina çıkışı tamamlandı", description: "Onaylı miktar karantinadan çıkarıldı." }); setCompleteItem(null) } catch (error) { toast({ title: "Çıkış tamamlanamadı", description: errorMessage(error), variant: "destructive" }) } }}>Çıkışı Tamamla</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <DocumentDialog item={documentItem} kind={documentKind} open={!!documentItem} onOpenChange={open => !open && setDocumentItem(null)} />
  </div>
}

function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string; color: "blue" | "violet" | "amber" | "emerald" }) {
  const colors = { blue: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300", violet: "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300", amber: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300", emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" }
  return <div className="flex items-center gap-3 rounded-xl border bg-background p-3 sm:p-4"><div className={`flex size-9 shrink-0 items-center justify-center rounded-xl sm:size-11 [&>svg]:size-4 sm:[&>svg]:size-5 ${colors[color]}`}>{icon}</div><div className="min-w-0"><p className="truncate text-[11px] text-muted-foreground sm:text-xs">{label}</p><p className="truncate text-base font-bold tabular-nums sm:text-xl">{value}</p></div></div>
}

function EmptyRow({ colSpan, text }: { colSpan: number; text: string }) {
  return <TableRow><TableCell colSpan={colSpan} className="h-52 text-center text-muted-foreground">{text}</TableCell></TableRow>
}

function ItemActions({ item, canManage, canApprove, canGmApprove, onEdit, onRequest, onReview, onGmReview, onComplete, onPrint }: { item: QuarantineItem; canManage: boolean; canApprove: boolean; canGmApprove?: boolean; onEdit: () => void; onRequest: () => void; onReview: () => void; onGmReview?: () => void; onComplete: () => void; onPrint: (kind: "label" | "decision-and-release") => void }) {
  const { currentUser, deleteQuarantineItem } = useStore()
  const { toast } = useToast()
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [filesOpen, setFilesOpen] = React.useState(false)
  const [filesUploading, setFilesUploading] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const releaseLocked = item.releaseRequest?.status === "pending" || item.releaseRequest?.status === "approved"
  return <>
    <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /><span className="sr-only">İşlemler</span></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-64"><DropdownMenuLabel>Karantina İşlemleri</DropdownMenuLabel>
      {canManage && !releaseLocked && <DropdownMenuItem onSelect={onRequest}><FileCheck2 className="mr-2 h-4 w-4" />Çıkış Talebi Oluştur</DropdownMenuItem>}
      {canApprove && item.releaseRequest?.status === "pending" && <DropdownMenuItem onSelect={onReview}><ClipboardCheck className="mr-2 h-4 w-4" />Direktör Kararı Ver</DropdownMenuItem>}
      {canGmApprove && awaitsQuarantineGeneralManager(item) && onGmReview && <DropdownMenuItem onSelect={onGmReview} className="text-amber-700"><BadgeCheck className="mr-2 h-4 w-4" />Genel Müdür Kararı Ver</DropdownMenuItem>}
      {canManage && hasFinalQuarantineApproval(item.releaseRequest) && <DropdownMenuItem onSelect={onComplete} className="text-emerald-700"><CheckCircle2 className="mr-2 h-4 w-4" />Onaylı Çıkışı Tamamla</DropdownMenuItem>}
      {canManage && !releaseLocked && <DropdownMenuItem onSelect={onEdit}><Pencil className="mr-2 h-4 w-4" />Kaydı Düzenle</DropdownMenuItem>}
      {currentUser?.role === 'Admin' && !releaseLocked && <DropdownMenuItem className="text-destructive" onSelect={() => setDeleteOpen(true)}><Trash2 className="mr-2 h-4 w-4" />Ürünü Sil</DropdownMenuItem>}
      <DropdownMenuSeparator /><DropdownMenuItem onSelect={() => setFilesOpen(true)}><FileText className="mr-2 h-4 w-4" />Rapor ve Görseller</DropdownMenuItem><DropdownMenuItem onSelect={() => onPrint("label")}><Printer className="mr-2 h-4 w-4" />Karantina Etiketi</DropdownMenuItem><DropdownMenuItem onSelect={() => onPrint("decision-and-release")}><FileText className="mr-2 h-4 w-4" />Ürün Karar ve Çıkış Formu</DropdownMenuItem>
    </DropdownMenuContent></DropdownMenu>
    <Dialog open={filesOpen} onOpenChange={open => { if (!filesUploading) setFilesOpen(open) }}><DialogContent className="max-h-[94dvh] overflow-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Rapor ve Görseller</DialogTitle><DialogDescription>{item.quarantineCode} · {item.productType} · Lot {item.lotNumber}</DialogDescription></DialogHeader><QuarantineAttachments item={item} editable onUploadingChange={setFilesUploading} /><DialogFooter><Button variant="outline" disabled={filesUploading} onClick={() => setFilesOpen(false)}>Kapat</Button></DialogFooter></DialogContent></Dialog>
    <AlertDialog open={deleteOpen} onOpenChange={open => { if (!deleting) setDeleteOpen(open) }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Aktif ürün kaydı silinsin mi?</AlertDialogTitle><AlertDialogDescription>{item.quarantineCode} · {item.productType} · Lot {item.lotNumber}. Ürün aktif karantina listesinden kaldırılır. İşlem geçmişi ve karantina kodu korunur. Bu işlem fiziksel ürün çıkışı veya direktör onayı yerine geçmez.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={deleting}>Vazgeç</AlertDialogCancel><AlertDialogAction disabled={deleting} onClick={async event => { event.preventDefault(); if (deleting) return; setDeleting(true); try { await deleteQuarantineItem(item.id); setDeleteOpen(false); toast({ title: 'Ürün aktif listeden silindi', description: 'İşlem geçmişi korunmuştur.' }) } catch (error) { toast({ title: 'Ürün silinemedi', description: errorMessage(error), variant: 'destructive' }) } finally { setDeleting(false) } }}>{deleting ? 'Siliniyor…' : 'Ürünü Sil'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </>
}
