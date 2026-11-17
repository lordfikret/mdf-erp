import {
  overtimeDuration,
  overtimeMinutes,
  overtimeStatus,
  overtimeStatuses,
  type OvertimeRecord,
  type OvertimeRow,
} from "./overtime";
import { compareOvertimePersonnel } from './overtime-personnel';

const escape = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const date = (value: string) => value.split("-").reverse().join(".");
const formatAt = (value: string) =>
  value
    ? new Date(value).toLocaleString("tr-TR", { timeZone: "Asia/Famagusta" })
    : "";
const css = `*{box-sizing:border-box}body{margin:0;font:11px Arial,sans-serif;color:#172033;background:white}.sheet{width:277mm;padding:0;background:white;margin:0 auto}header{display:flex;align-items:center;gap:18px;border-bottom:2px solid #172033;padding-bottom:7px}header img{width:100px;height:43px;object-fit:contain}h1{font-size:18px;margin:0 0 5px}p{white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0}table{width:100%;border-collapse:collapse;table-layout:fixed;margin:8px 0;font-size:10px;line-height:1.05}th,td{border:1px solid #9ca8b4;padding:1px 3px;overflow-wrap:anywhere;vertical-align:middle}th{background:#e5eaf0;text-align:center}td{text-align:center}td:nth-child(2),td:nth-child(3),td:nth-child(4),td:nth-child(5){text-align:left}.sign{display:flex;justify-content:space-between;margin-top:8px;gap:30px}.sign>div{flex:1;min-height:20px}.muted{color:#526071;font-size:9px}.reason{font-size:10px}footer{border-top:1px solid #aaa;padding-top:5px;margin-top:7px;font-size:9px}@page{size:A4 landscape;margin:10mm}@media print{.sheet{width:100%;margin:0;break-after:page}.sheet:last-child{break-after:auto}tr{break-inside:avoid}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}`;
function page(
  record: OvertimeRecord,
  rows: OvertimeRow[],
  index: number,
  count: number,
) {
  const status = (row: OvertimeRow) =>
    row.decision === "pending"
      ? "Bekliyor"
      : row.decision === "approved"
        ? "Onaylandı"
        : "Reddedildi";
  return `<section class="sheet"><header><img src="/MEDEF_LOGO.png" alt="MEDEF"><div><h1>FAZLA MESAİ ONAY FORMU</h1><b>${escape(record.number)}</b> · ${escape(overtimeStatuses[overtimeStatus(record.rows)])}</div></header><p><b>Hat/Departman:</b> ${escape(record.department)} &nbsp; <b>Tarih:</b> ${date(record.startDate)} – ${date(record.endDate)}</p><table><colgroup><col style="width:2.166064981949458%"><col style="width:15.162454873646208%"><col style="width:12.274368231046932%"><col style="width:10.108303249097473%"><col style="width:10.108303249097473%"><col style="width:6.4981949458483745%"><col style="width:5.776173285198556%"><col style="width:5.776173285198556%"><col style="width:4.332129963898916%"><col style="width:6.4981949458483745%"><col style="width:13.357400722021662%"><col style="width:7.9422382671480145%"></colgroup><thead><tr>${["No", "Ad Soyad", "Hat/Departman", "Kısım", "Görev", "Tarih", "İş Başl.", "İş Bitiş", "Mola", "Fazla Mesai", "Durum / Onaylayan", "İmza"].map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr><td>${record.rows.indexOf(row) + 1}</td><td><b>${escape(row.name)}</b>${row.note ? `<br>${escape(row.note)}` : ""}</td><td>${escape(row.department)}</td><td>${escape(row.section || "—")}</td><td>${escape(row.job || "—")}</td><td>${date(row.date)}</td><td>${row.start}</td><td>${row.end}${row.endDate !== row.date ? `<br>${date(row.endDate)}` : ""}</td><td>${row.breakMinutes} dk</td><td>${overtimeDuration(overtimeMinutes(row))}</td><td>${status(row)}<br>${escape(row.reviewedBy)}${row.decisionNote ? `<br>${escape(row.decisionNote)}` : ""}</td><td></td></tr>`).join("")}</tbody></table><p><b>Bu sayfa:</b> ${rows.length} satır · Planlanan ${overtimeDuration(rows.reduce((n, row) => n + overtimeMinutes(row), 0))}<br><b>Genel toplam:</b> ${new Set(record.rows.map((row) => row.personId)).size} personel · Planlanan ${overtimeDuration(record.rows.reduce((n, row) => n + overtimeMinutes(row), 0))}</p><p class="reason"><b>Mesai Gerekçesi:</b> ${escape(record.reason || "—")}</p><div class="sign"><div><b>Hazırlayan</b><p>${escape(record.createdByName)}</p><span class="muted">${escape(formatAt(record.createdAt))}</span></div><div><b>Onaylayan / Üretim Direktörü</b><p>${escape([...new Set(record.rows.filter((row) => row.reviewedBy).map((row) => row.reviewedBy))].join(", ") || "Henüz onaylanmadı")}</p></div></div><footer>Revizyon ${record.revision} · Sayfa ${index + 1} / ${count}</footer></section>`;
}
export function overtimeReportPages(record: OvertimeRecord, personId?: string) {
  const filtered = personId
    ? {
        ...record,
        rows: record.rows.filter((row) => row.personId === personId),
      }
    : record;
  const selected = { ...filtered, rows: [...filtered.rows].sort(compareOvertimePersonnel) };
  if (!selected.rows.length) throw new Error("Rapor satırı bulunamadı.");
  // Bound row count and text budget; long explanations get their own continuation
  // sheet rather than being shrunk to an unreadable size or clipped.
  const groups: OvertimeRow[][] = [];
  let batch: OvertimeRow[] = [],
    weight = 0;
  for (const row of selected.rows) {
    const next =
      1 + Math.ceil((row.note.length + row.decisionNote.length) / 90);
    if (batch.length && (batch.length >= 20 || weight + next > 20)) {
      groups.push(batch);
      batch = [];
      weight = 0;
    }
    batch.push(row);
    weight += next;
  }
  if (batch.length) groups.push(batch);
  return groups.map((rows, i) => page(selected, rows, i, groups.length));
}
export async function exportOvertimeReport(
  record: OvertimeRecord,
  mode: "pdf" | "print",
  personId?: string,
) {
  if (mode === "print") {
    const pages = overtimeReportPages(record, personId);
    const frame = document.createElement("iframe");
    frame.title = "Mesai formu";
    frame.style.cssText =
      "position:fixed;left:-10000px;width:800px;height:1100px;border:0";
    document.body.append(frame);
    try {
      const target = frame.contentDocument!;
      target.open();
      target.write(
        `<!doctype html><html lang="tr"><head><title>${escape(record.number)}</title><style>${css}</style></head><body>${pages.join("")}</body></html>`,
      );
      target.close();
      await Promise.all(
        Array.from(target.images).map((img) => img.decode().catch(() => {})),
      );
      frame.contentWindow!.addEventListener(
        "afterprint",
        () => frame.remove(),
        { once: true },
      );
      frame.contentWindow!.focus();
      frame.contentWindow!.print();
      setTimeout(() => frame.remove(), 120000);
    } catch (error) {
      frame.remove();
      throw error;
    }
    return;
  }
  const [{ buildOvertimePdf }, font, logo] = await Promise.all([
    import('./overtime-pdf'),
    reportAsset('/fonts/NotoSans-Regular.ttf'),
    reportAsset('/MEDEF_LOGO.png'),
  ]);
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
