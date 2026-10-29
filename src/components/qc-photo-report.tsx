import * as React from 'react'
import { QCAttachmentTimestamp } from '@/components/qc-attachment-timestamp'
import { formatQCDate } from '@/lib/quality-control'
import { qcPhotoReportSheets, qcPhotoUploader, type QCPhotoReportGroup } from '@/lib/quality-photo-reports'

export const QC_PHOTO_REPORT_CSS = `
@page{size:A4 landscape;margin:8mm}
html,body{margin:0;padding:0;background:white;color:#111;font:11pt Arial,sans-serif}
*{box-sizing:border-box}
.qc-photo-sheet{width:281mm;height:193mm;padding:3mm;display:flex;flex-direction:column;break-after:page;break-inside:avoid}
.qc-photo-sheet:last-child{break-after:auto}
.qc-photo-heading{display:flex;align-items:center;justify-content:space-between;gap:8mm;border-bottom:1px solid #444;padding-bottom:3mm;margin-bottom:3mm}
.qc-photo-heading img{width:28mm;height:12mm;object-fit:contain}
.qc-photo-heading h1{margin:0;font-size:15pt;font-weight:800}
.qc-photo-heading p{margin:1mm 0 0;font-size:10pt}
.qc-photo-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:3mm;flex:1;min-height:0}
.qc-photo-grid figure{margin:0;padding:2mm;min-width:0;min-height:0;border:1px solid #999;display:flex;flex-direction:column}
.qc-photo-frame{flex:1;min-height:0;display:flex;align-items:center;justify-content:center}
.qc-photo-frame img{width:100%;height:100%;object-fit:contain;min-height:0}
.qc-photo-grid figcaption{flex-shrink:0;font-size:10pt;line-height:1.25;padding-top:2mm;overflow-wrap:anywhere;white-space:pre-wrap}
.qc-photo-grid figcaption .text-muted-foreground{color:#333}
.qc-photo-page-number{text-align:right;font-size:8pt;margin-top:2mm}
`

export function QCPhotoReportDocument({ groups, start, end }: { groups: QCPhotoReportGroup[]; start: string; end: string }) {
  const pages = qcPhotoReportSheets(groups)
  return <>{pages.map((page, index) => <section className="qc-photo-sheet" key={`${page.groupName}-${page.templateName}-${index}`}>
    <header className="qc-photo-heading"><img src="/MEDEF_LOGO.png" alt="Medefence Logo" /><div><h1>Kalite Raporları</h1><p>{page.groupName} · {page.templateName}</p></div><span>{formatQCDate(start)} - {formatQCDate(end)}</span></header>
    <div className="qc-photo-grid">{page.photos.map(photo => <figure key={photo.key}><div className="qc-photo-frame"><img src={photo.attachment.url} alt={photo.note || 'Kontrol görseli'} /></div><figcaption><QCAttachmentTimestamp uploadedAt={photo.attachment.uploadedAt} /><div>Ekleyen: {qcPhotoUploader(photo)}</div><div>{photo.note || 'Açıklama eklenmemiş.'}</div></figcaption></figure>)}</div>
    <footer className="qc-photo-page-number">{index + 1} / {pages.length}</footer>
  </section>)}</>
}

// Wait for original photos before printing. Missing photos remain explicit on paper.
export const QC_PHOTO_REPORT_PRINT_SCRIPT = `
window.onload=async()=>{
if(document.fonts)await document.fonts.ready;
await Promise.all(Array.from(document.images).map(image=>new Promise(resolve=>{
let finished=false,timer;const done=()=>{if(finished)return;finished=true;clearTimeout(timer);image.onload=null;image.onerror=null;if(!image.naturalWidth){const message=document.createElement('span');message.textContent='Görsel yüklenemedi';image.replaceWith(message)}resolve()};
if(image.complete){done();return}image.onload=done;image.onerror=done;timer=setTimeout(done,20000)
})));
document.querySelectorAll('.qc-photo-grid figure').forEach(figure=>{const caption=figure.querySelector('figcaption');let size=13.33;while(caption&&caption.getBoundingClientRect().height>figure.clientHeight*.55&&size>1){size*=.9;caption.style.fontSize=size+'px'}});
window.onafterprint=()=>window.close();window.print()
};`
