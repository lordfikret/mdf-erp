import { jsPDF } from 'jspdf';
import { overtimeDuration, overtimeMinutes, type OvertimeRecord } from './overtime';
import { compareOvertimePersonnel } from './overtime-personnel';

/** One layout for browser downloads and e-mail attachments. No live data reads. */
export function buildOvertimePdf(record: OvertimeRecord, assets: { font: string; logo: string }, approvedOnly = false) {
  const rows = record.rows.filter(row => !approvedOnly || row.decision === 'approved').sort(compareOvertimePersonnel);
  if (!rows.length || rows.length > 1000) throw new Error('Rapor satır sayısı geçersiz.');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape', compress: true });
  pdf.addFileToVFS('NotoSans.ttf', assets.font); pdf.addFont('NotoSans.ttf', 'NotoSans', 'normal'); pdf.setFont('NotoSans');
  const widths = [6, 42, 34, 28, 28, 18, 16, 16, 12, 18, 37, 22];
  const columns = widths.map((_, i) => 10 + widths.slice(0, i).reduce((sum, value) => sum + value, 0));
  const date = (value: string) => value.split('-').reverse().join('.');
  const at = (value: string) => value ? new Date(value).toLocaleString('tr-TR', { timeZone: 'Asia/Famagusta' }) : '';
  const audits = [...new Set(rows.filter(row => row.reviewedAt).map(row => `${row.reviewedBy || '-'}: ${at(row.reviewedAt)}`))];
  const shortReason = (record.reason || '').length <= 180;
  const totalMinutes = rows.reduce((sum, row) => sum + overtimeMinutes(row), 0);
  const weekendMinutes = rows.reduce((sum, row) => [0, 6].includes(new Date(`${row.date}T12:00:00Z`).getUTCDay()) ? sum + overtimeMinutes(row) : sum, 0);
  let y = 0, count = 0, pageMinutes = 0;
  const lineHeight = 3.05, fontSize = 8.2, lineFactor = lineHeight / (fontSize * .352778);
  const header = (detail = false) => {
    pdf.addImage(assets.logo, 'PNG', 10, 7, 31, 11);
    pdf.setTextColor(25, 43, 63); pdf.setFontSize(15); pdf.text(detail ? 'MESAİ AÇIKLAMALARI' : 'FAZLA MESAİ ONAY FORMU', 166, 15, { align: 'center' });
    pdf.setDrawColor(36, 62, 87); pdf.setLineWidth(.5); pdf.line(10, 22, 287, 22);
    pdf.setFontSize(9); pdf.text(record.number, 10, 27); pdf.text(`${date(record.startDate)} - ${date(record.endDate)}`, 287, 27, { align: 'right' });
    const meta = pdf.splitTextToSize([`Hazırlayan: ${record.createdByName || '-'}    Hat/Departman: ${record.department || '-'}`, !detail && shortReason && record.reason ? `Açıklama: ${record.reason}` : '', !detail && audits.length === 1 ? `Onay / red: ${audits[0]}` : ''].filter(Boolean).join('\n'), 277) as string[];
    pdf.text(meta, 10, 32); y = 33 + meta.length * 3.5;
    if (!detail) {
      pdf.setFillColor(36, 62, 87); pdf.rect(10, y, 277, 9, 'F'); pdf.setTextColor(255); pdf.setFontSize(8);
      ['No', 'Ad Soyad', 'Hat/Departman', 'Kısım', 'Görev', 'Tarih', 'İş Başl.', 'İş Bitiş', 'Mola', 'Fazla Mesai', 'Durum / Onaylayan', 'İmza'].forEach((label, i) => pdf.text(pdf.splitTextToSize(label, widths[i] - 2), columns[i] + 1, y + 3.3));
      y += 9;
    }
    pdf.setTextColor(30, 40, 52); pdf.setFontSize(fontSize); pdf.setLineWidth(.15);
  };
  const summary = () => {
    pdf.setFontSize(9); pdf.setFillColor(237, 242, 247); pdf.rect(10, 190, 277, 7, 'F');
    pdf.text(`Bu sayfa: ${count} satır - ${overtimeDuration(pageMinutes)}`, 13, 194.6);
    pdf.text(`Genel toplam: ${rows.length} satır - ${overtimeDuration(totalMinutes)}`, 284, 194.6, { align: 'right' });
    pdf.setFontSize(7.5); pdf.text(`Hafta içi: ${overtimeDuration(totalMinutes - weekendMinutes)}    Hafta sonu: ${overtimeDuration(weekendMinutes)}`, 148.5, 199, { align: 'center' });
  };
  const next = () => { summary(); pdf.addPage(); count = 0; pageMinutes = 0; header(); };
  header();
  rows.forEach((row, index) => {
    const state = row.decision === 'approved' ? 'Onaylandı' : row.decision === 'rejected' ? 'Reddedildi' : 'Bekliyor';
    const cells = [String(index + 1), row.name, row.department || '-', row.section || '-', row.job || '-', date(row.date), row.start, `${row.end}${row.endDate !== row.date ? ' (+1)' : ''}`, `${row.breakMinutes} dk`, overtimeDuration(overtimeMinutes(row)), [state, row.reviewedBy].filter(Boolean).join('\n'), ''];
    const lines = cells.map((value, i) => pdf.splitTextToSize(value, widths[i] - 2) as string[]);
    const maxLines = 40;
    for (let offset = 0; offset < Math.max(...lines.map(value => value.length)); offset += maxLines) {
      const block = lines.map(value => value.slice(offset, offset + maxLines));
      const height = Math.max(5.5, .4 + Math.max(...block.map(value => value.length)) * lineHeight);
      if (count >= 20 || y + height > 187) next();
      if (index % 2 === 0) { pdf.setFillColor(248, 250, 252); pdf.rect(10, y, 277, height, 'F'); }
      block.forEach((value, i) => { pdf.setDrawColor(190, 200, 210); pdf.rect(columns[i], y, widths[i], height); if (value.length) pdf.text(value, columns[i] + 1, y + 3, { lineHeightFactor: lineFactor }); });
      y += height;
      if (offset === 0) { count++; pageMinutes += overtimeMinutes(row); }
    }
  });
  summary();
  // Long notes never squeeze the personnel table or disappear from the report.
  const notes = [!shortReason && record.reason ? `Mesai açıklaması: ${record.reason}` : '', ...rows.filter(row => row.note || row.decisionNote).map(row => `${row.name} (${date(row.date)}): ${[row.note, row.decisionNote && `Karar: ${row.decisionNote}`].filter(Boolean).join(' / ')}`)].filter(Boolean);
  const auditTimes = audits.length > 1 ? rows.filter(row => row.reviewedAt).map(row => `${row.name}: ${at(row.reviewedAt)}`) : [];
  if (notes.length || auditTimes.length) {
    pdf.addPage(); header(true);
    for (const note of [...notes, ...(auditTimes.length ? ['Onay / red kayıt saatleri', ...auditTimes] : [])]) {
      const lines = pdf.splitTextToSize(note, 277) as string[];
      for (const line of lines) {
        if (y > 195) { pdf.addPage(); header(true); }
        pdf.text(line, 10, y + 3); y += 4;
      }
      y += 2;
    }
  }
  const total = pdf.getNumberOfPages();
  for (let page = 1; page <= total; page++) { pdf.setPage(page); pdf.setDrawColor(200, 208, 217); pdf.line(10, 201, 287, 201); pdf.setTextColor(95, 107, 120); pdf.setFontSize(7.5); pdf.text(`Revizyon ${record.revision}`, 10, 205); pdf.text(`Sayfa ${page} / ${total}`, 287, 205, { align: 'right' }); }
  return pdf;
}
