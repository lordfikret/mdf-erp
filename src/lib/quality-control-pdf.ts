import { formatQCDate, isMasterParameter, isValueWithinTolerance, type QCRecord, type QCTemplate } from './quality-control';
import { auth } from './firebase/config';
import { QC_REPORT_PHOTO_FRAME, qcReportImageSize, readQCReportImage } from './quality-control-report-images';

// Render each sheet separately: Turkish characters, repeated headers and photos
// remain readable without cutting a measurement row across pages.
export type QCReportEntry = { record: QCRecord; template: QCTemplate; hours: string[] };

export async function createQCReportsPdf(entries: QCReportEntry[]) {
  if (!entries.length) throw new Error('Rapor oluşturulacak kayıt bulunamadı.');
  let { record, template, hours } = entries[0];
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:1120px;background:white;color:#172033;font:14px Arial,sans-serif;';
  document.body.appendChild(host);
  let pageNumber = 0;
  const warnings: string[] = [];
  const objectUrls: string[] = [];
  const loadImage = async (response: Response) => {
    const blob = await readQCReportImage(response);
    const source = URL.createObjectURL(blob); objectUrls.push(source);
    const image = document.createElement('img');
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Görsel okunamadı.')), 15000);
      image.onload = () => { clearTimeout(timeout); image.naturalWidth ? resolve() : reject(new Error('Görsel okunamadı.')); };
      image.onerror = () => { clearTimeout(timeout); reject(new Error('Görsel okunamadı.')); };
      image.src = source;
    });
    image.onload = null; image.onerror = null;
    return image;
  };
  let logo: HTMLImageElement | null = null;
  const node = (tag: string, text = '', css = '') => {
    const element = document.createElement(tag); element.textContent = text; element.style.cssText = css; return element;
  };
  const startSheet = (title: string) => {
    host.replaceChildren();
    const sheet = node('section', '', 'padding:24px;background:white;box-sizing:border-box;width:1120px;');
    const header = node('header', '', 'display:flex;align-items:center;gap:24px;border-bottom:2px solid #172033;padding-bottom:14px;margin-bottom:18px;');
    if (logo) { logo.style.cssText = `width:130px;height:${Math.round(130 * logo.naturalHeight / logo.naturalWidth)}px;`; header.append(logo); }
    else header.append(node('div', 'MEDEF', 'font-size:22px;font-weight:bold;'));
    const block = node('div'); block.append(node('h1', title, 'font-size:22px;font-weight:bold;margin:0 0 8px;'), node('div', `${template.name} · ${formatQCDate(record.date)} · ${record.shift}`, 'font-size:15px;')); header.append(block); sheet.append(header); host.append(sheet); return sheet;
  };
  const capture = async (photos = false) => {
    const canvas = await html2canvas(host, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, width: 1120, windowWidth: 1400, imageTimeout: 15000 });
    if (pageNumber++) pdf.addPage();
    const ratio = Math.min(281 / canvas.width, 194 / canvas.height);
    pdf.addImage(canvas.toDataURL(photos ? 'image/jpeg' : 'image/png', 0.94), photos ? 'JPEG' : 'PNG', 8, 8, canvas.width * ratio, canvas.height * ratio, undefined, 'FAST');
  };
  try {
    try { logo = await loadImage(await fetch('/MEDEF_LOGO.png', { signal: AbortSignal.timeout(15000) })); }
    catch { warnings.push('Firma logosu'); }
    for (const entry of entries) {
    ({ record, template, hours } = entry);
    // A form is always one page; only photographs start additional pages.
    {
      const sheet = startSheet('KALİTE KONTROL FORMU');
      const table = document.createElement('table'); table.style.cssText = 'width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px;';
      const cell = (row: HTMLTableRowElement, text: string, header = false, css = '') => {
        const item = node(header ? 'th' : 'td', text, `border:1px solid #64748b;padding:7px;overflow-wrap:anywhere;text-align:center;${css}`); row.append(item); return item;
      };
      const thead = table.createTHead(); const headings = thead.insertRow();
      ['Kontrol Noktası', 'Tolerans', 'Makine / Hat', 'Cihaz', ...hours.flatMap(hour => [`${hour} Min`, `${hour} Maks`]), 'Açıklama'].forEach((text, index) => cell(headings, text, true, `background:#e2e8f0;font-weight:bold;${index === 0 ? 'width:170px;' : index === 1 ? 'width:95px;' : index === 2 || index === 3 ? 'width:70px;' : ''}`));
      const body = table.createTBody();
      template.parameters.forEach(parameter => {
        const row = body.insertRow(); cell(row, parameter.name, false, 'text-align:left;font-weight:bold;'); cell(row, parameter.tolerance); cell(row, [parameter.machineNo, parameter.hatNo].filter(Boolean).join(' / ')); cell(row, parameter.equipment || '—');
        hours.forEach(hour => {
          const value = record.measurements?.[hour]?.[parameter.id] || { min: '', max: '' };
          const master = isMasterParameter(parameter);
          (master ? [value.min, value.min] : [value.min, value.max]).forEach(text => cell(row, text || '—', false, text && !isValueWithinTolerance(text, parameter.tolerance, master) ? 'background:#fee2e2;color:#991b1b;' : ''));
        });
        cell(row, record.paramNotes?.[parameter.id] || '—', false, 'text-align:left;');
      });
      const inspectors = body.insertRow(); const label = cell(inspectors, 'Kontrol Eden Personel', true); label.setAttribute('colspan', '4');
      hours.forEach(hour => { const item = cell(inspectors, record.inspectors?.[hour] || '—'); item.setAttribute('colspan', '2'); }); cell(inspectors, '');
      sheet.append(table); await capture();
    }
    const attachments = record.attachments || [];
    for (let offset = 0; offset < attachments.length; offset += QC_REPORT_PHOTO_FRAME.perPage) {
      const sheet = startSheet('KONTROL GÖRSELLERİ');
      sheet.style.height = `${QC_REPORT_PHOTO_FRAME.sheetHeight}px`;
      const grid = node('div', '', 'display:grid;grid-template-columns:500px 500px;gap:16px 28px;');
      for (const attachment of attachments.slice(offset, offset + QC_REPORT_PHOTO_FRAME.perPage)) {
        const figure = node('figure', '', 'margin:0;width:500px;border:1px solid #cbd5e1;padding:10px;box-sizing:border-box;');
        const frame = node('div', '', `width:100%;height:${QC_REPORT_PHOTO_FRAME.height}px;display:flex;align-items:center;justify-content:center;background:#f8fafc;overflow:hidden;`);
        try {
          const user = auth.currentUser;
          const response = user ? await fetch('/api/quality-control/report-image', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ recordId: record.id, attachmentId: attachment.id }), signal: AbortSignal.timeout(35000) }) : await fetch(attachment.url, { signal: AbortSignal.timeout(15000) });
          const image = await loadImage(response); const size = qcReportImageSize(image.naturalWidth, image.naturalHeight); image.style.cssText = `display:block;flex-shrink:0;width:${size.width}px;height:${size.height}px;`; frame.append(image);
        } catch { warnings.push(`${template.name}: ${attachment.name}`); frame.append(node('div', 'Görsel yüklenemedi', 'font-size:16px;color:#991b1b;')); }
        figure.append(frame, node('figcaption', `${offset + grid.childElementCount + 1}. ${record.attachmentNotes?.[attachment.id]?.trim() || attachment.name}`, 'height:62px;padding-top:8px;font-size:14px;line-height:18px;white-space:pre-wrap;overflow:hidden;overflow-wrap:anywhere;'));
        grid.append(figure);
      }
      sheet.append(grid); await capture(true);
    }
    }
    for (let page = 1; page <= pageNumber; page++) {
      pdf.setPage(page); pdf.setFontSize(8); pdf.setTextColor(100);
      pdf.text(`${page} / ${pageNumber}`, 289, 205, { align: 'right' });
    }
    return { pdf, warnings };
  } finally { host.remove(); objectUrls.forEach(url => URL.revokeObjectURL(url)); }
}

export async function downloadQCReport(record: QCRecord, template: QCTemplate, hours: string[]) {
  const { pdf, warnings } = await createQCReportsPdf([{ record, template, hours }]);
  pdf.save(`${template.name}-${record.date}-${record.shift}.pdf`.replace(/[/\\?%*:|"<>]/g, '-'));
  return { warnings };
}
