/** Self-contained so the same fitting logic can run in the print window. */
export function fitQuarantineLabel(root: HTMLElement | null) {
  if (!root) return;
  const content = root.querySelector<HTMLElement>('[data-q-label-content]');
  if (!content) return;
  const styles = getComputedStyle(root);
  const available = root.clientHeight - parseFloat(styles.paddingTop) - parseFloat(styles.paddingBottom);
  for (let size = 12; size >= 2; size -= 0.25) {
    root.style.setProperty('--q-label-font', `${size}px`);
    if (content.scrollHeight <= available && content.scrollWidth <= root.clientWidth) break;
  }
}

export function quarantineLabelPageStyle(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error('Etiket boyutu geçersiz.');
  return `@page{size:${width}mm ${height}mm;margin:0}html,body{margin:0;padding:0;width:${width}mm;height:${height}mm}.q-label{margin:0!important;break-inside:avoid;page-break-after:avoid}`;
}
