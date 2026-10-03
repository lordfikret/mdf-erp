import { formatQCDate, isMasterParameter, isValueWithinTolerance, type QCRecord, type QCTemplate } from './quality-control';

// Render each sheet separately: Turkish characters, repeated headers and photos
// remain readable without cutting a measurement row across pages.
export async function downloadQCReport(record: QCRecord, template: QCTemplate, hours: string[]) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:1120px;background:white;color:#172033;font:14px Arial,sans-serif;';
  document.body.appendChild(host);
  let pageNumber = 0;
  const node = (tag: string, text = '', css = '') => {
    const element = document.createElement(tag); element.textContent = text; element.style.cssText = css; return element;
  };
  const startSheet = (title: string) => {
    host.replaceChildren();
    const sheet = node('section', '', 'padding:24px;background:white;box-sizing:border-box;width:1120px;');
    const header = node('header', '', 'display:flex;align-items:center;gap:24px;border-bottom:2px solid #172033;padding-bottom:14px;margin-bottom:18px;');
    const logo = document.createElement('img'); logo.src = '/MEDEF_LOGO.png'; logo.style.cssText = 'width:130px;height:58px;object-fit:contain;'; header.append(logo);
    const block = node('div'); block.append(node('h1', title, 'font-size:22px;font-weight:bold;margin:0 0 8px;'), node('div', `${template.name} · ${formatQCDate(record.date)} · ${record.shift}`, 'font-size:15px;')); header.append(block); sheet.append(header); host.append(sheet); return sheet;
  };
  const capture = async () => {
    await Promise.all(Array.from(host.querySelectorAll('img')).map(image => new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Rapor görseli yüklenemedi. Tekrar deneyin.')), 20000);
      const done = () => { clearTimeout(timeout); image.naturalWidth ? resolve() : reject(new Error('Rapor görseli okunamadı.')); };
      if (image.complete) done(); else { image.onload = done; image.onerror = () => { clearTimeout(timeout); reject(new Error('Rapor görseli yüklenemedi.')); }; }
    })));
    const canvas = await html2canvas(host, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, width: 1120, windowWidth: 1400 });
    if (pageNumber++) pdf.addPage();
    const ratio = Math.min(281 / canvas.width, 194 / canvas.height);
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 8, 8, canvas.width * ratio, canvas.height * ratio);
  };
  try {
    for (let offset = 0; offset < Math.max(1, template.parameters.length); offset += 12) {
      const sheet = startSheet('KALİTE KONTROL FORMU');
      const table = document.createElement('table'); table.style.cssText = 'width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px;';
      const cell = (row: HTMLTableRowElement, text: string, header = false, css = '') => {
        const item = node(header ? 'th' : 'td', text, `border:1px solid #64748b;padding:7px;overflow-wrap:anywhere;text-align:center;${css}`); row.append(item); return item;
      };
      const thead = table.createTHead(); const headings = thead.insertRow();
      ['Kontrol Noktası', 'Tolerans', 'Makine / Hat', 'Cihaz', ...hours.flatMap(hour => [`${hour} Min`, `${hour} Maks`]), 'Açıklama'].forEach((text, index) => cell(headings, text, true, `background:#e2e8f0;font-weight:bold;${index === 0 ? 'width:170px;' : index === 1 ? 'width:95px;' : index === 2 || index === 3 ? 'width:70px;' : ''}`));
      const body = table.createTBody();
      template.parameters.slice(offset, offset + 12).forEach(parameter => {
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
    for (const attachment of record.attachments || []) {
      const sheet = startSheet('KONTROL GÖRSELLERİ');
      sheet.append(node('div', attachment.name, 'font-size:16px;font-weight:bold;margin-bottom:12px;overflow-wrap:anywhere;'));
      const image = document.createElement('img'); image.crossOrigin = 'anonymous'; image.src = attachment.url; image.style.cssText = 'display:block;width:100%;height:570px;object-fit:contain;'; sheet.append(image); await capture();
    }
    pdf.save(`${template.name}-${record.date}-${record.shift}.pdf`.replace(/[/\\?%*:|"<>]/g, '-'));
  } finally { host.remove(); }
}
