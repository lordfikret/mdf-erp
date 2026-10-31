"use client";

import { renderToStaticMarkup } from 'react-dom/server';
import { useState } from 'react';
import { Printer } from 'lucide-react';
import type { Shipment, ShipmentPallet } from '@/lib/data';
import { getPalletWitnessSampleCount, getShipmentPlanningTotals, getShipmentWitnessLots } from '@/lib/shipment-planning';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

export function WitnessSampleLabel({ shipment, pallet }: { shipment: Shipment; pallet?: ShipmentPallet }) {
  const rows = getShipmentWitnessLots(shipment, pallet);
  const total = pallet ? getPalletWitnessSampleCount(shipment, pallet) : getShipmentPlanningTotals(shipment).witnessSampleCount;
  const legacy = !rows.some(row => row.count !== null) && total > 0;
  return <section className="sample-label" style={{ border: '2px solid #111', borderRadius: 16, padding: 22, color: '#111', background: '#fff', fontFamily: 'Arial, sans-serif', boxSizing: 'border-box', width: '100%' }}>
    <h1 style={{ fontSize: 26, margin: '0 0 16px', textAlign: 'center' }}>ŞAHİT NUMUNE</h1>
    <div style={{ fontSize: 17, lineHeight: 1.5, overflowWrap: 'anywhere' }}><div><strong>İş Emri:</strong> {shipment.workOrderNumber}</div><div><strong>Ürün:</strong> {shipment.productName || shipment.product || '—'}</div><div><strong>SKU:</strong> {shipment.sku || '—'}</div>{pallet && <div><strong>Palet:</strong> {pallet.name} · {pallet.code}</div>}</div>
    <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 18, fontSize: 17, tableLayout: 'fixed' }}><thead><tr><th style={{ textAlign: 'left', borderBottom: '2px solid #111', padding: 9 }}>Lot Numarası</th><th style={{ textAlign: 'left', borderBottom: '2px solid #111', padding: 9 }}>Ürün</th><th style={{ textAlign: 'right', borderBottom: '2px solid #111', padding: 9, width: '22%' }}>Numune Adedi</th></tr></thead><tbody>{rows.map(row => <tr key={row.lotId}><td style={{ padding: 9, borderBottom: '1px solid #999', overflowWrap: 'anywhere', fontWeight: 700 }}>{row.lotNumber}</td><td style={{ padding: 9, borderBottom: '1px solid #999', overflowWrap: 'anywhere' }}>{row.productName}</td><td style={{ padding: 9, borderBottom: '1px solid #999', textAlign: 'right' }}>{row.count === null ? '—' : row.count.toLocaleString('tr-TR')}</td></tr>)}</tbody></table>
    {legacy && <p>Eski kayıt numune toplamı; lot bazında adet bilgisi bulunmuyor.</p>}
    <div style={{ marginTop: 18, fontSize: 22, fontWeight: 700, textAlign: 'right' }}>Toplam: {total.toLocaleString('tr-TR')} adet</div>
    {pallet && <p style={{ fontSize: 12, marginBottom: 0 }}>Adetler lot oluşturulurken girilen numune toplamlarıdır.</p>}
  </section>;
}

export const witnessSamplePrintCss = '@page{size:A4 portrait;margin:8mm}html,body{margin:0;background:white;color:black}.sample-print-page{position:relative;width:194mm;height:280mm;box-sizing:border-box;overflow:hidden;break-inside:avoid}.sample-print-page>.sample-label{position:absolute;left:0;top:0}.sample-label{transform-origin:top left;break-inside:avoid}.sample-label th,.sample-label td{overflow-wrap:anywhere}';

export function witnessSampleFitScale(pageWidth: number, pageHeight: number, labelWidth: number, labelHeight: number, enlarge = false) {
  if (![pageWidth, pageHeight, labelWidth, labelHeight].every(value => Number.isFinite(value) && value > 2)) throw new Error('Etiket ölçüleri geçersiz.');
  return Math.min(enlarge ? Infinity : 1, (pageWidth - 2) / labelWidth, (pageHeight - 2) / labelHeight);
}

// Print pagination must use the scaled layout size. A transform only scales paint,
// so Chromium can fragment/clip the original tall box and hide its total/footer.
// Batch SVG viewports follow the final paper size even if it changes after beforeprint.
export const witnessSamplePrintScript = `const scaleForLabel=${witnessSampleFitScale.toString()};
const fitLabel=()=>{document.querySelectorAll('.sample-print-page').forEach(page=>{const label=page.querySelector('.sample-label');if(!label)return;const svg=page.querySelector('.sample-print-svg');if(svg){const width=Number(page.dataset.labelWidth);label.style.width=width+'px';const height=Math.max(label.offsetHeight,label.scrollHeight)+4;svg.setAttribute('viewBox','0 0 '+width+' '+height);const content=svg.querySelector('foreignObject');content.setAttribute('width',String(width));content.setAttribute('height',String(height));return;}const area=page;label.style.transform='none';label.style.zoom='1';label.style.left='0';label.style.top='0';label.style.width=area.clientWidth+'px';const rect=label.getBoundingClientRect();const width=Math.max(rect.width,label.scrollWidth);const height=Math.max(rect.height,label.scrollHeight);let ratio=scaleForLabel(area.clientWidth,area.clientHeight,width,height);for(let pass=0;pass<6;pass++){label.style.zoom=String(ratio);const scaled=label.getBoundingClientRect();const correction=Math.min(1,(area.clientWidth-4)/scaled.width,(area.clientHeight-4)/scaled.height);if(correction>=1)break;ratio*=correction*0.99;}label.style.zoom=String(ratio);const fitted=label.getBoundingClientRect();const left=Math.max(0,(area.clientWidth-fitted.width)/2);const top=Math.max(0,(area.clientHeight-fitted.height)/2);label.style.left=(left/ratio)+'px';label.style.top=(top/ratio)+'px'})};
window.addEventListener('beforeprint',fitLabel);
window.onload=async()=>{if(document.fonts)await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));fitLabel();window.onafterprint=()=>window.close();window.print()}`;

export function buildWitnessSampleLabels(shipment: Shipment, pallet: ShipmentPallet | undefined, batchSize: 500 | 1000) {
  if (batchSize !== 500 && batchSize !== 1000) throw new Error('Etiket adedi 500 veya 1.000 olmalıdır.');
  const rows = getShipmentWitnessLots(shipment, pallet);
  const result: { rows: { lotId: string; lotNumber: string; productName: string; count: number }[]; count: number; part: number; parts: number }[] = [];
  for (const row of rows) {
    let remaining = row.count || 0;
    if (!Number.isSafeInteger(remaining) || remaining < 0) throw new Error('Numune adedi geçersiz.');
    while (remaining > 0) {
      let label = result[result.length - 1];
      if (!label || label.count === batchSize) {
        if (result.length >= 2000) throw new Error('Tek seferde en fazla 2.000 etiket yazdırılabilir. Palet seçerek yazdırın.');
        label = { rows: [], count: 0, part: result.length + 1, parts: 0 };
        result.push(label);
      }
      const count = Math.min(remaining, batchSize - label.count);
      label.rows.push({ ...row, count });
      label.count += count;
      remaining -= count;
    }
  }
  result.forEach(label => { label.parts = result.length; });
  return result;
}

export function WitnessSampleBatchLabel({ shipment, pallet, label, size = '70x100' }: { shipment: Shipment; pallet?: ShipmentPallet; label: ReturnType<typeof buildWitnessSampleLabels>[number]; size?: '70x100' | '100x70' }) {
  return <section className="sample-label" style={{ width: '100%', boxSizing: 'border-box', padding: 10, border: '1.5px solid black', borderRadius: 9, fontFamily: 'Arial, sans-serif', overflowWrap: 'anywhere', color: '#000', background: '#fff' }}>
    <h1 style={{ margin: '0 0 8px', textAlign: 'center', fontSize: 18 }}>ŞAHİT NUMUNE</h1>
    <div style={{ fontSize: 14, lineHeight: 1.3, display: 'grid', gridTemplateColumns: size === '100x70' ? 'minmax(0,1fr) minmax(0,1fr)' : 'minmax(0,1fr)', gap: '2px 8px' }}><div style={{ gridColumn: '1 / -1' }}><strong>Ürün:</strong> {shipment.productName || shipment.product || '—'}</div><div><strong>İş Emri:</strong> {shipment.workOrderNumber}</div><div><strong>SKU:</strong> {shipment.sku || '—'}</div>{pallet && <div><strong>Palet:</strong> {pallet.name}</div>}</div>
    <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', marginTop: 6, fontSize: label.rows.length > 8 ? 12 : 14 }}><thead><tr><th style={{ textAlign: 'left', borderBottom: '1px solid black', padding: '3px 0' }}>Lot Numarası</th><th style={{ textAlign: 'right', borderBottom: '1px solid black', width: '30%' }}>Adet</th></tr></thead><tbody>{label.rows.map((row, index) => <tr key={`${row.lotId}-${index}`}><td style={{ borderBottom: '1px solid #999', padding: '3px 0', overflowWrap: 'anywhere' }}><strong>{row.lotNumber}</strong>{row.productName && row.productName !== (shipment.productName || shipment.product) && <div style={{ fontSize: 11 }}>{row.productName}</div>}</td><td style={{ textAlign: 'right', borderBottom: '1px solid #999' }}>{row.count.toLocaleString('tr-TR')}</td></tr>)}</tbody></table>
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4, marginTop: 6 }}><strong style={{ fontSize: 22 }}>Toplam: {label.count.toLocaleString('tr-TR')} adet</strong><span style={{ fontSize: 12 }}>Etiket {label.part} / {label.parts}</span></div>
  </section>;
}

export function witnessSampleBatchPrintCss(size: '70x100' | '100x70') {
  const [width, height] = size === '100x70' ? [100, 70] : [70, 100];
  return `@page{size:auto;margin:0}html,body{margin:0;background:white;color:black}.sample-print-page{position:relative;width:${width}mm;height:${height}mm;box-sizing:border-box;overflow:hidden;break-inside:avoid;break-after:page;page-break-after:always}.sample-print-page:last-child{break-after:auto;page-break-after:auto}.sample-print-area{position:absolute;inset:2mm;border:1.5px solid black;border-radius:3mm;overflow:hidden}.sample-print-svg{position:absolute;inset:2px;width:calc(100% - 4px);height:calc(100% - 4px)}.sample-print-svg .sample-label{border:0!important}.sample-label{transform-origin:top left;break-inside:avoid}@media print{.sample-print-page{width:100vw;height:calc(100vh - 1px)}}`;
}

export function WitnessSamplePrintButton({ shipment, pallet, batchSize, size = '70x100' }: { shipment: Shipment; pallet?: ShipmentPallet; batchSize?: 500 | 1000; size?: '70x100' | '100x70' }) {
  const { toast } = useToast();
  const print = () => {
    let labels: ReturnType<typeof buildWitnessSampleLabels> = [];
    if (batchSize) {
      try { labels = buildWitnessSampleLabels(shipment, pallet, batchSize); }
      catch (error) { toast({ title: 'Etiket oluşturulamadı', description: error instanceof Error ? error.message : 'Adetleri kontrol edin.', variant: 'destructive' }); return; }
      if (!labels.length) { toast({ title: 'Etiketlenecek numune yok', description: 'Lot bazında şahit numune adedi bulunamadı.', variant: 'destructive' }); return; }
    }
    const popup = window.open('', '_blank', 'width=850,height=900');
    if (!popup) { toast({ title: 'Yazdırma penceresi açılamadı', description: 'Tarayıcıda açılır pencerelere izin verin.', variant: 'destructive' }); return; }
    const markup = batchSize ? labels.map((label, index) => {
      const width = ((size === '100x70' ? 100 : 70) - 4) * 96 / 25.4;
      return renderToStaticMarkup(<div key={index} className="sample-print-page" data-label-width={width}><div className="sample-print-area"><svg className="sample-print-svg" viewBox={`0 0 ${width} 1000`} preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg"><foreignObject width={width} height={100000}><WitnessSampleBatchLabel shipment={shipment} pallet={pallet} label={label} size={size} /></foreignObject></svg></div></div>);
    }).join('') : renderToStaticMarkup(<div className="sample-print-page"><WitnessSampleLabel shipment={shipment} pallet={pallet} /></div>);
    popup.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Şahit Numune</title><style>${batchSize ? witnessSampleBatchPrintCss(size) : witnessSamplePrintCss}</style></head><body>${markup}<script>${witnessSamplePrintScript}<\/script></body></html>`);
    popup.document.close();
  };
  return <Button variant="outline" onClick={print}><Printer className="mr-2 h-4 w-4" />{batchSize ? 'Etiketleri Yazdır' : 'Bilgileri Yazdır (1 sayfa)'}</Button>;
}

export function WitnessSampleDialog({ shipment, pallet, open, onOpenChange }: { shipment: Shipment; pallet?: ShipmentPallet; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [batchSize, setBatchSize] = useState<500 | 1000>(500);
  const [size, setSize] = useState<'70x100' | '100x70'>('70x100');
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>Şahit Numune Bilgileri{pallet ? ` · ${pallet.name}` : ''}</DialogTitle></DialogHeader><WitnessSampleLabel shipment={shipment} pallet={pallet} /><div className="space-y-3 rounded-lg border p-3"><div className="flex flex-wrap items-center gap-2"><span className="mr-2 text-sm font-medium">Etiket başına</span>{([500, 1000] as const).map(count => <Button key={count} size="sm" variant={batchSize === count ? 'default' : 'outline'} aria-pressed={batchSize === count} onClick={() => setBatchSize(count)}>{count.toLocaleString('tr-TR')} adet</Button>)}</div><div className="flex flex-wrap items-center gap-2"><span className="mr-2 text-sm font-medium">Etiket yönü</span>{(['70x100', '100x70'] as const).map(format => <Button key={format} size="sm" variant={size === format ? 'default' : 'outline'} aria-pressed={size === format} onClick={() => setSize(format)}>{format === '100x70' ? 'Yatay' : 'Dikey'}</Button>)}</div><WitnessSamplePrintButton shipment={shipment} pallet={pallet} batchSize={batchSize} size={size} /></div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button><WitnessSamplePrintButton shipment={shipment} pallet={pallet} /></DialogFooter></DialogContent></Dialog>;
}
