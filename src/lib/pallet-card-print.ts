export const palletCardLotFitCss = `
[data-pallet-card-lots]{box-sizing:border-box;max-width:100%;min-width:0}
.pallet-lot-head,.pallet-lot-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.45fr) minmax(0,.45fr) minmax(0,.7fr) minmax(0,.8fr);column-gap:6px;padding-inline:12px}
.pallet-lot-head>* ,.pallet-lot-row>*{min-width:0;overflow-wrap:anywhere}
.pallet-lot-head{font-size:calc(12px * var(--pallet-lot-scale,1));line-height:calc(16px * var(--pallet-lot-scale,1));padding-block:calc(12px * var(--pallet-lot-scale,1))}
.pallet-lot-row{font-size:calc(14px * var(--pallet-lot-scale,1));line-height:calc(20px * var(--pallet-lot-scale,1));padding-block:calc(16px * var(--pallet-lot-scale,1));border-top-width:calc(1px * var(--pallet-lot-scale,1))}
`;

// Leave 1 mm below the printable card for print-engine rounding.
export function fitPalletCardLots(root: ParentNode = document) {
  const maxHeight = 276 * 96 / 25.4;
  root.querySelectorAll('.pallet-card-page').forEach(page => {
    const lots = page.querySelector<HTMLElement>('[data-pallet-card-lots]');
    if (!lots) return;
    const setScale = (scale: number) => lots.style.setProperty('--pallet-lot-scale', String(scale));
    const fits = () => page.getBoundingClientRect().height <= maxHeight;
    setScale(1);
    if (fits()) return;
    let low = 0.01;
    let high = 1;
    for (let step = 0; step < 12; step++) {
      const scale = (low + high) / 2;
      setScale(scale);
      if (fits()) low = scale;
      else high = scale;
    }
    setScale(low);
  });
}

export const palletCardLotFitScript = `
const fitPalletCardLots = (${fitPalletCardLots.toString()});
window.addEventListener('beforeprint', () => fitPalletCardLots());
window.addEventListener('load', async () => {
  if (document.fonts) await document.fonts.ready;
  fitPalletCardLots();
});`;

export const palletCardInPagePrintCss = `
${palletCardLotFitCss}
.pallet-card-print-root{position:fixed;left:-10000px;top:0;width:190mm;visibility:hidden;pointer-events:none}
.pallet-card-preview .pallet-card-sheet{width:100%;min-height:0;padding:0}
@media screen and (max-width:640px){
  .pallet-card-preview .pallet-card-border{padding:12px}
  .pallet-card-preview .pallet-card-heading{gap:12px;padding-bottom:12px}
  .pallet-card-preview .pallet-card-heading img{width:70px;height:70px;flex-shrink:0}
  .pallet-card-preview .pallet-card-heading h1{font-size:16px;line-height:1.15}
  .pallet-card-preview .pallet-card-heading .pallet-card-code{font-size:13px;overflow-wrap:anywhere}
  .pallet-card-preview .pallet-card-fields{margin-top:12px;gap:8px}
  .pallet-card-preview .pallet-lot-head,.pallet-card-preview .pallet-lot-row{font-size:10px;line-height:1.2;padding:6px 4px;column-gap:3px}
}
@media print{
  @page{size:A4 portrait;margin:10mm}
  body.pallet-card-printing{display:block!important;margin:0!important;padding:0!important;overflow:visible!important;background:#fff!important;color:#0f172a;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body.pallet-card-printing>*:not(.pallet-card-print-root){display:none!important}
  body.pallet-card-printing>.pallet-card-print-root{display:block!important;position:static;width:190mm;visibility:visible;pointer-events:auto}
  .pallet-card-print-root .pallet-card-page+.pallet-card-page{page-break-before:always;break-before:page}
}
`;
