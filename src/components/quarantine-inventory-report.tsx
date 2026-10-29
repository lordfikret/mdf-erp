import * as React from 'react'
import type { QuarantineItem } from '@/lib/data'

export const QUARANTINE_INVENTORY_CSS = `
@page { size: A4 landscape; margin: 10mm; }
.q-inventory { box-sizing:border-box; width:277mm; color:#111; background:white; font:10pt Arial,sans-serif; }
.q-inventory * { box-sizing:border-box; }
.q-inventory .q-inventory-header { display:grid; grid-template-columns:35mm 1fr 35mm; align-items:center; gap:3mm; margin-bottom:4mm; }
.q-inventory .q-inventory-logo { width:35mm; height:17mm; object-fit:contain; }
.q-inventory h1 { margin:0; text-align:center; font-size:16pt; font-weight:800; letter-spacing:.3px; }
.q-inventory-single-page { position:relative; width:277mm; height:189mm; break-inside:avoid; page-break-inside:avoid; }
.q-inventory-single-page > .q-inventory { position:absolute; top:0; left:0; width:277mm; transform-origin:top left; }
.q-inventory .q-inventory-meta { display:flex; justify-content:space-between; gap:4mm; margin-bottom:3mm; font-size:9pt; }
.q-inventory table { width:100%; table-layout:fixed; border-collapse:collapse; }
.q-inventory th,.q-inventory td { border:1px solid #333; padding:2.5mm 1.5mm; vertical-align:middle; overflow-wrap:anywhere; white-space:pre-wrap; }
.q-inventory th { background:#e9e9e9; text-align:center; font-size:9pt; line-height:1.35; font-weight:700; }
.q-inventory td { font-size:9pt; line-height:1.4; text-align:center; }
.q-inventory td:last-child { text-align:left; }
.q-inventory .q-inventory-number { font-variant-numeric:tabular-nums; }
.q-inventory .q-inventory-totals { margin-top:3mm; text-align:right; font-weight:700; break-inside:avoid; }
@media print {
  html,body { margin:0!important; padding:0!important; background:white!important; }
  .q-inventory { width:100%; }
  .q-inventory thead { display:table-header-group; }
  .q-inventory tr { break-inside:avoid; page-break-inside:avoid; }
  .q-inventory th { print-color-adjust:exact; -webkit-print-color-adjust:exact; }
}
`

const columns = [
  ['S.N.', 4], ['TARİH', 8], ['KARANTİNA\nKODU', 10], ['İŞ EMRİ NO', 8],
  ['KALİBRE', 7], ['ÜRÜN TÜRÜ', 10], ['MARKALAMA /\nGRAİN', 11],
  ['YAKLAŞIK ADET', 9], ['AĞIRLIK', 7], ['KARANTİNAYA ALINMA SEBEBİ', 26],
] as const

function reportDate(value: string, withTime = false) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return '-'
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Asia/Famagusta', day: '2-digit', month: '2-digit', year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } as const : {}),
  }).format(date)
}

const number = (value: number) => (Number.isFinite(value) ? value : 0).toLocaleString('tr-TR', { maximumFractionDigits: 3 })

// Self-contained so the print window can apply the same fit after fonts and images load.
export function fitQuarantineInventory(frame: HTMLElement | null) {
  const content = frame?.querySelector<HTMLElement>('.q-inventory')
  if (!frame || !content) return
  content.style.transform = ''
  const scale = Math.min(1, frame.clientWidth / Math.max(content.scrollWidth, 1), frame.clientHeight / Math.max(content.scrollHeight, 1))
  content.style.transform = `scale(${scale})`
}

export function QuarantineInventoryReport({ items, generatedAt, singlePage = false }: { items: QuarantineItem[]; generatedAt: string; singlePage?: boolean }) {
  const frame = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (!singlePage) return
    const fit = () => fitQuarantineInventory(frame.current)
    fit()
    void document.fonts?.ready.then(fit)
    const observer = new ResizeObserver(fit)
    const content = frame.current?.querySelector('.q-inventory')
    if (content) observer.observe(content)
    return () => observer.disconnect()
  }, [singlePage, items, generatedAt])
  const active = items.filter(item => item.status === 'active' && !item.deletedAt)
    .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.quarantineCode.localeCompare(b.quarantineCode, 'tr'))
  const totalQuantity = active.reduce((sum, item) => sum + (Number.isFinite(item.approxQuantity) ? item.approxQuantity : 0), 0)
  const totalWeight = active.reduce((sum, item) => sum + (Number.isFinite(item.weightKg) ? item.weightKg : 0), 0)

  return <>
    <style dangerouslySetInnerHTML={{ __html: QUARANTINE_INVENTORY_CSS }} />
    <div ref={frame} className={singlePage ? 'q-inventory-single-page' : undefined}>
    <section className="q-inventory" aria-label="Karantina alanı ürün listesi">
      <header className="q-inventory-header"><img className="q-inventory-logo" src="/MEDEF_LOGO.png" alt="Medefence Logo" /><h1>KARANTİNA ALANI ÜRÜN LİSTESİ</h1><span /></header>
      <div className="q-inventory-meta"><span>Karantinadaki ürün: {active.length}</span><span>Rapor tarihi: {reportDate(generatedAt, true)}</span></div>
      <table>
        <colgroup>{columns.map(([label, width]) => <col key={label} style={{ width: `${width}%` }} />)}</colgroup>
        <thead><tr>{columns.map(([label]) => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{active.length ? active.map((item, index) => <tr key={item.id}>
          <td>{index + 1}</td><td>{reportDate(item.entryDate)}</td><td>{item.quarantineCode || '-'}</td>
          <td>{item.workOrderNumber || '-'}</td><td>{item.caliber || '-'}</td><td>{item.productType || '-'}</td>
          <td>{[item.marking, item.grain].filter(Boolean).join(' / ') || '-'}</td>
          <td className="q-inventory-number">{number(item.approxQuantity)}</td>
          <td className="q-inventory-number">{number(item.weightKg)} kg</td><td>{item.reason || '-'}</td>
        </tr>) : <tr><td colSpan={10}>Aktif karantina kaydı bulunmuyor.</td></tr>}</tbody>
      </table>
      <div className="q-inventory-totals">Toplam: {number(totalQuantity)} adet · {number(totalWeight)} kg</div>
    </section>
    </div>
  </>
}
