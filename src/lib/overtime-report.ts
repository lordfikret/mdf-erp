import type { OvertimeRecord } from './overtime';
import { overtimeSheetModel, overtimeSheetHeaders, overtimeSheetWidths } from './overtime-sheet';

const escape = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const css = `*{box-sizing:border-box}body{margin:0;background:#fff;color:#000;font:9pt Arial,sans-serif}.sheet{position:relative;width:210mm;height:297mm;margin:0 auto;padding:8mm 10mm}header{display:flex;height:15mm;justify-content:space-between;align-items:center;border-bottom:1.5px solid #000}header img{width:32mm;height:12mm;object-fit:contain}h1{font-size:15pt;margin:0;color:#000}.meta{display:flex;justify-content:space-between;padding:2mm 0 1mm;gap:5mm}.meta b,.maker{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.maker{font-weight:700}.date-cell{font-size:8pt;white-space:nowrap}.weekend-date{font-weight:700}.sunday-date{font-size:11.5pt;font-weight:700;color:#b91c1c;text-decoration:underline}.reason{height:8mm;line-height:4mm;margin:1mm 0 0;overflow:hidden;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.head{height:41mm}table{border-collapse:collapse;table-layout:fixed;width:100%}th,td{text-align:left;padding:0 1.5mm;color:#000}th{height:8mm;background:#000;color:#fff}td{height:10mm;border-bottom:1px solid #c8c8c8}td span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;line-height:4mm}tr:nth-child(odd){background:#f5f5f5}.totals{margin-top:4mm;padding:2mm;background:#f0f0f0;border:1px solid #000;line-height:4.5mm;color:#000}footer{position:absolute;right:10mm;bottom:10mm;font-size:8pt;color:#000}@page{size:A4 portrait;margin:0}@media print{.sheet{width:100%;height:296.5mm;break-after:page}.sheet:last-child{break-after:auto}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}`;

export function overtimeReportPages(record: OvertimeRecord, personId?: string) {
  const sheet = overtimeSheetModel(personId ? { ...record, rows: record.rows.filter(row => row.personId === personId) } : record);
  return sheet.pages.map((rows, index) => `<section class="sheet"><div class="head"><header><img src="/MEDEF_LOGO.png" alt="MEDEF"><h1>FAZLA MESAİ RAPORU</h1></header><div class="meta"><b>${escape(record.number)}</b><span${sheet.datesSunday ? ' class="sunday-date"' : sheet.datesWeekend ? ' class="weekend-date"' : ''}>${escape(sheet.dates)}</span></div><div class="maker">${record.createdByName ? 'Mesai Talep Eden: ' + escape(record.createdByName) : ''}</div><p class="reason">${record.reason?.trim() ? '<b>Mesai Gereği:</b> ' + escape(record.reason.trim()) : ''}</p></div><table><colgroup>${overtimeSheetWidths.map(width => `<col style="width:${width}mm">`).join('')}</colgroup><thead><tr>${overtimeSheetHeaders.map(label => `<th>${label}</th>`).join('')}</tr></thead><tbody>${rows.map((cells, rowIdx) => `<tr>${cells.map((value, colIdx) => `<td><span${colIdx === 2 ? ` class="date-cell${sheet.pageWeekends[index]?.[rowIdx] ? ' weekend-date' : ''}"` : ''}>${escape(value)}</span></td>`).join('')}</tr>`).join('')}</tbody></table><div class="totals"><b>Toplam: ${sheet.count} kayıt · ${sheet.total}</b><br>Hafta içi: ${sheet.weekday} / Hafta sonu: ${sheet.weekend}</div><footer>Sayfa ${index + 1} / ${sheet.pages.length}</footer></section>`);
}

export function overtimeReportHtml(pages: string[]) {
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Mesai raporu</title><style>${css}</style></head><body>${pages.join('')}</body></html>`;
}

export async function exportOvertimeReport(record: OvertimeRecord, mode: 'pdf' | 'print', personId?: string) {
  if (mode === 'print') {
    const html = overtimeReportHtml(overtimeReportPages(record, personId));
    const frame = document.createElement('iframe');
    frame.title = 'Mesai raporu';
    frame.style.cssText = 'position:fixed;left:-10000px;width:800px;height:1124px;border:0';
    document.body.append(frame);
    try {
      const target = frame.contentDocument!;
      target.open();
      target.write(html);
      target.close();
      await Promise.all(Array.from(target.images).map(img => img.decode().catch(() => {})));
      frame.contentWindow!.addEventListener('afterprint', () => frame.remove(), { once: true });
      frame.contentWindow!.focus();
      frame.contentWindow!.print();
      setTimeout(() => frame.remove(), 120000);
    } catch (error) { frame.remove(); throw error; }
    return;
  }
  const [{ buildOvertimePdf }, font, logo] = await Promise.all([import('./overtime-pdf'), reportAsset('/fonts/NotoSans-Regular.ttf'), reportAsset('/MEDEF_LOGO.png')]);
  const selected = personId ? { ...record, rows: record.rows.filter(row => row.personId === personId) } : record;
  buildOvertimePdf(selected, { font, logo }).save(`${record.number}${personId ? '-personel' : ''}.pdf`);
}
async function reportAsset(path: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Rapor yazı tipi veya logosu yüklenemedi.');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Rapor dosyası okunamadı.'));
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(blob);
  });
}
