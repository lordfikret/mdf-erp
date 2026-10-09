export const GKK_REPORT_LOGO = "/MEDEF_LOGO.png";

/** Embed the local brand asset before html2canvas snapshots the hidden report. */
export async function prepareGkkReportLogo(report: HTMLElement) {
  const logo = report.querySelector<HTMLImageElement>("[data-gkk-report-logo]");
  if (!logo) throw new Error("Rapor logosu bulunamadı.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(GKK_REPORT_LOGO, { cache: "force-cache", signal: controller.signal });
    if (!response.ok) throw new Error("Rapor logosu yüklenemedi.");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length < 8 || ![137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) {
      throw new Error("Rapor logosu geçerli bir PNG değil.");
    }
    let binary = "";
    bytes.forEach(byte => { binary += String.fromCharCode(byte); });
    logo.src = "data:image/png;base64," + btoa(binary);
    await logo.decode();
    if (!logo.naturalWidth || !logo.naturalHeight) throw new Error("Rapor logosu okunamadı.");
  } finally {
    clearTimeout(timeout);
  }
}
