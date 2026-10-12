/** Reflow columns horizontally before one-page fitting, rather than narrowing the whole report. */
export async function fitGkkReportWidth(report: HTMLElement, pageWidth: number, pageHeight: number) {
  const originalWidth = report.style.width;
  const restore = () => { report.style.width = originalWidth; };
  try {
    const drawing = report.querySelector<HTMLImageElement>('[data-gkk-report-drawing]');
    if (drawing) await drawing.decode();
    for (let attempt = 0; attempt < 4; attempt++) {
      const box = report.getBoundingClientRect();
      if (!box.width || !box.height) throw new Error('Rapor boyutları hesaplanamadı.');
      const requiredWidth = Math.ceil(box.height * pageWidth / pageHeight);
      if (requiredWidth <= box.width) break;
      report.style.width = requiredWidth + 'px';
    }
    return restore;
  } catch (error) {
    restore();
    throw error;
  }
}

/** Technical drawings bypass the report's JPEG compression; other images do not. */
export async function prepareGkkReportDrawing(report: HTMLElement) {
  const image = report.querySelector<HTMLImageElement>('[data-gkk-report-drawing]');
  if (!image) return null;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('Teknik resim yüklenemedi.');
  const reportBox = report.getBoundingClientRect();
  const box = image.getBoundingClientRect();
  if (!reportBox.width || !reportBox.height || !box.width || !box.height) throw new Error('Teknik resim alanı hesaplanamadı.');
  // Native detail up to 4096px: no enlargement of low-resolution originals.
  const ratio = Math.min(1, 4096 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Teknik resim hazırlanamadı.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const fit = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
  const width = image.naturalWidth * fit, height = image.naturalHeight * fit;
  return {
    canvas,
    x: (box.left - reportBox.left + (box.width - width) / 2) / reportBox.width,
    y: (box.top - reportBox.top + (box.height - height) / 2) / reportBox.height,
    width: width / reportBox.width,
    height: height / reportBox.height,
  };
}
