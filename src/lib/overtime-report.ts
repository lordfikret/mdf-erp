import {
  overtimeDuration,
  overtimeMinutes,
  overtimeStatus,
  overtimeStatuses,
  type OvertimeRecord,
  type OvertimeRow,
} from "./overtime";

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
const css = `*{box-sizing:border-box}body{margin:0;font:12px Arial,sans-serif;color:#172033;background:white}.sheet{width:190mm;padding:4mm;background:white;margin:0 auto}header{display:flex;align-items:center;gap:20px;border-bottom:2px solid #172033;padding-bottom:12px}header img{width:95px;height:60px;object-fit:contain}h1{font-size:20px;margin:0 0 8px}p{white-space:pre-wrap;overflow-wrap:anywhere;margin:10px 0}table{width:100%;border-collapse:collapse;table-layout:fixed;margin:12px 0;font-size:10px}th,td{border:1px solid #88919f;padding:6px 4px;overflow-wrap:anywhere;vertical-align:top}th{background:#e5e7eb;text-align:center}td{text-align:center}td:first-child{text-align:left}.sign{display:flex;justify-content:space-between;margin-top:22px;gap:30px}.sign>div{flex:1;min-height:60px}.muted{color:#526071;font-size:10px}.reason{font-size:11px}footer{border-top:1px solid #aaa;padding-top:8px;margin-top:14px;font-size:10px}@page{size:A4 portrait;margin:10mm}@media print{.sheet{width:100%;margin:0;break-after:page}.sheet:last-child{break-after:auto}tr{break-inside:avoid}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}`;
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
  return `<section class="sheet"><header><img src="/MEDEF_LOGO.png" alt="MEDEF"><div><h1>FAZLA MESAİ ONAY FORMU</h1><b>${escape(record.number)}</b> · ${escape(overtimeStatuses[overtimeStatus(record.rows)])}</div></header><p><b>Bölüm:</b> ${escape(record.department)}<br><b>Tarih:</b> ${date(record.startDate)} – ${date(record.endDate)}</p><table><colgroup><col style="width:19%"><col style="width:12%"><col style="width:11%"><col style="width:10%"><col style="width:10%"><col style="width:11%"><col style="width:17%"><col style="width:10%"></colgroup><thead><tr>${["Personel / Sicil", "Tarih", "Başlangıç", "Bitiş", "Mola", "Fazla Mesai", "Durum / Onaylayan", "İmza"].map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr><td><b>${escape(row.name)}</b><br>${escape(row.code)}<br>${escape(row.department)} · ${escape(row.job || "")}${row.note ? `<br>${escape(row.note)}` : ""}</td><td>${date(row.date)}</td><td>${row.start}</td><td>${row.end}${row.endDate !== row.date ? `<br>${date(row.endDate)}` : ""}</td><td>${row.breakMinutes} dk</td><td>${overtimeDuration(overtimeMinutes(row))}</td><td>${status(row)}<br>${escape(row.reviewedBy)}<br>${escape(formatAt(row.reviewedAt))}${row.decisionNote ? `<br>${escape(row.decisionNote)}` : ""}</td><td></td></tr>`).join("")}</tbody></table><p><b>Bu sayfa:</b> ${rows.length} satır · Planlanan ${overtimeDuration(rows.reduce((n, row) => n + overtimeMinutes(row), 0))}<br><b>Genel toplam:</b> ${new Set(record.rows.map((row) => row.personId)).size} personel · Planlanan ${overtimeDuration(record.rows.reduce((n, row) => n + overtimeMinutes(row), 0))}</p><p class="reason"><b>Mesai Gerekçesi:</b> ${escape(record.reason || "—")}</p><div class="sign"><div><b>Hazırlayan</b><p>${escape(record.createdByName)}</p><span class="muted">${escape(formatAt(record.createdAt))}</span></div><div><b>Onaylayan / Üretim Direktörü</b><p>${escape([...new Set(record.rows.filter((row) => row.reviewedBy).map((row) => row.reviewedBy))].join(", ") || "Henüz onaylanmadı")}</p></div></div><footer>Revizyon ${record.revision} · Sayfa ${index + 1} / ${count} · Tarihler ve saatler: KKTC yerel saati</footer></section>`;
}
export function overtimeReportPages(record: OvertimeRecord, personId?: string) {
  const selected = personId
    ? {
        ...record,
        rows: record.rows.filter((row) => row.personId === personId),
      }
    : record;
  if (!selected.rows.length) throw new Error("Rapor satırı bulunamadı.");
  // Bound row count and text budget; long explanations get their own continuation
  // sheet rather than being shrunk to an unreadable size or clipped.
  const groups: OvertimeRow[][] = [];
  let batch: OvertimeRow[] = [],
    weight = 0;
  for (const row of selected.rows) {
    const next =
      1 + Math.ceil((row.note.length + row.decisionNote.length) / 90);
    if (batch.length && (batch.length >= 12 || weight + next > 14)) {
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
  const pages = overtimeReportPages(record, personId);
  if (mode === "print") {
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
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf"),
  ]);
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });
  const frame = document.createElement("iframe");
  frame.title = "Mesai PDF hazırlama";
  frame.style.cssText =
    "position:fixed;left:-10000px;top:0;width:800px;height:1200px;border:0";
  document.body.append(frame);
  const target = frame.contentDocument!;
  target.open();
  target.write(
    `<!doctype html><html lang="tr"><head><style>${css}</style></head><body></body></html>`,
  );
  target.close();
  const host = target.body;
  try {
    for (let index = 0; index < pages.length; index++) {
      host.innerHTML = pages[index];
      await Promise.all(
        Array.from(host.querySelectorAll("img")).map((img) =>
          img.decode().catch(() => {}),
        ),
      );
      const canvas = await html2canvas(
        host.querySelector<HTMLElement>(".sheet")!,
        { scale: 2, backgroundColor: "#ffffff", logging: false },
      );
      if (index) pdf.addPage();
      const scale = Math.min(190 / canvas.width, 277 / canvas.height);
      pdf.addImage(
        canvas.toDataURL("image/png"),
        "PNG",
        10,
        10,
        canvas.width * scale,
        canvas.height * scale,
        undefined,
        "FAST",
      );
    }
    pdf.save(`${record.number}${personId ? "-personel" : ""}.pdf`);
  } finally {
    frame.remove();
  }
}
