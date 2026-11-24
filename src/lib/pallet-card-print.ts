export const palletCardLotFitCss = `
[data-pallet-card-lots]{box-sizing:border-box;max-width:100%;min-width:0}
.pallet-lot-head,.pallet-lot-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.45fr) minmax(0,.45fr) minmax(0,.7fr) minmax(0,.8fr);column-gap:6px;padding-inline:12px}
.pallet-lot-head>* ,.pallet-lot-row>*{min-width:0;overflow-wrap:anywhere}
.pallet-lot-head{font-size:calc(12px * var(--pallet-lot-scale,1));line-height:calc(16px * var(--pallet-lot-scale,1));padding-block:calc(12px * var(--pallet-lot-scale,1))}
.pallet-lot-row{font-size:calc(14px * var(--pallet-lot-scale,1));line-height:calc(20px * var(--pallet-lot-scale,1));padding-block:calc(16px * var(--pallet-lot-scale,1));border-top-width:calc(1px * var(--pallet-lot-scale,1))}
`;

// A4 is 297 mm high. The popup uses 10 mm margins on both ends; leave
// another 1 mm for print-engine rounding at the bottom of the card.
export const palletCardLotFitScript = `
function fitPalletCardLots() {
  const maxHeight = 276 * 96 / 25.4;
  document.querySelectorAll('.pallet-card-page').forEach(page => {
    const lots = page.querySelector('[data-pallet-card-lots]');
    if (!lots) return;
    const setScale = scale => lots.style.setProperty('--pallet-lot-scale', String(scale));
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
window.addEventListener('beforeprint', fitPalletCardLots);
window.addEventListener('load', async () => {
  if (document.fonts) await document.fonts.ready;
  fitPalletCardLots();
});`;
