import { qcPhotoGrid } from './quality-control-report-images';

export const qcPrintCss = `@page{size:A4 landscape;margin:8mm}html,body{margin:0;padding:0;background:white;color:#0f172a;font-family:Arial,sans-serif}body *{visibility:visible!important;box-sizing:border-box}.qc-print-sheet{position:relative;width:281mm;height:193mm;overflow:hidden;break-after:page;break-inside:avoid}.qc-print-sheet:last-child{break-after:auto}.qc-print-content{display:flow-root;break-inside:avoid;width:281mm;transform-origin:top left}.qc-print-content table{width:100%;table-layout:fixed;border-collapse:collapse}.qc-print-content th,.qc-print-content td{overflow-wrap:anywhere}.qc-print-content .overflow-x-auto{overflow:visible}.qc-record-photo-sheet{break-before:auto!important;break-inside:avoid;height:auto!important;margin:0!important}.qc-record-photo-grid{display:grid!important;height:620px!important;gap:12px!important}.qc-record-photo-grid figure{margin:0;min-height:0;padding:5px!important;display:flex;flex-direction:column;border:1px solid #cbd5e1}.qc-record-photo-frame{display:block;flex:1;min-height:0;height:auto!important}.qc-record-photo-frame img{width:100%;height:100%!important;object-fit:contain}.qc-record-photo-grid figcaption{flex-shrink:0;overflow-wrap:anywhere;line-height:1.1}`;

export const qcPrintScript = `const fit=()=>{document.querySelectorAll('.qc-print-sheet').forEach(page=>{const content=page.firstElementChild;content.style.zoom='1';const rect=content.getBoundingClientRect();let scale=Math.min(1,(page.clientWidth-2)/Math.max(rect.width,content.scrollWidth),(page.clientHeight-2)/Math.max(rect.height,content.scrollHeight));content.style.zoom=String(scale);for(let i=0;i<8;i++){const bounds=content.getBoundingClientRect();const adjust=Math.min(1,(page.clientHeight-4)/bounds.height,(page.clientWidth-4)/bounds.width);if(adjust>=1)break;scale*=adjust;content.style.zoom=String(scale)}})};window.addEventListener('beforeprint',fit);window.onload=async()=>{if(document.fonts)await document.fonts.ready;await Promise.all(Array.from(document.images).map(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.onload=resolve;img.onerror=resolve;setTimeout(resolve,15000)})));await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));fit();window.onafterprint=()=>window.close();window.print()};`;

/** Isolate the report from dashboard layout and fit each logical sheet independently. */
export function printQCRecord(source: HTMLElement) {
  const popup = window.open('', '_blank');
  if (!popup) throw new Error('Yazdırma penceresi açılamadı. Açılır pencerelere izin verin.');
  const form = source.cloneNode(true) as HTMLElement;
  const photos = form.querySelector<HTMLElement>('.qc-record-photo-sheet');
  photos?.remove();
  // The dedicated page owns all print layout, not the on-screen gallery rules.
  form.querySelectorAll('style').forEach(style => style.remove());
  photos?.querySelectorAll('style').forEach(style => style.remove());
  let photoHtml = '';
  if (photos) {
    const count = photos.querySelectorAll('figure').length;
    if (count) {
      const layout = qcPhotoGrid(count);
      const grid = photos.querySelector<HTMLElement>('.qc-record-photo-grid');
      if (grid) { grid.style.gridTemplateColumns = `repeat(${layout.columns},minmax(0,1fr))`; grid.style.gridTemplateRows = `repeat(${layout.rows},minmax(0,1fr))`; }
      photos.querySelectorAll<HTMLElement>('figcaption').forEach(caption => { caption.style.fontSize = `${Math.min(12, layout.cellWidth / 40, layout.cellHeight / 20)}px`; });
      photoHtml = `<section class="qc-print-sheet"><div class="qc-print-content">${photos.outerHTML}</div></section>`;
    }
  }
  const styles = Array.from(document.styleSheets).map(sheet => { try { return Array.from(sheet.cssRules).map(rule => rule.cssText).join('\n'); } catch { return ''; } }).join('\n');
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Kalite Kontrol Formu</title><style>${styles}\n${qcPrintCss}</style></head><body><section class="qc-print-sheet"><div class="qc-print-content">${form.outerHTML}</div></section>${photoHtml}<script>${qcPrintScript}</script></body></html>`);
  popup.document.close();
}
