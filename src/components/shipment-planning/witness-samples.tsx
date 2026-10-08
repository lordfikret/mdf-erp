"use client";

import { renderToStaticMarkup } from 'react-dom/server';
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

export const witnessSamplePrintCss = '@page{size:A4 portrait;margin:8mm}html,body{margin:0;background:white;color:black}.sample-print-page{width:194mm;height:280mm;box-sizing:border-box;overflow:hidden;break-inside:avoid}.sample-label{transform-origin:top left;break-inside:avoid}.sample-label th,.sample-label td{overflow-wrap:anywhere}';

export function witnessSampleFitScale(pageWidth: number, pageHeight: number, labelWidth: number, labelHeight: number) {
  if (![pageWidth, pageHeight, labelWidth, labelHeight].every(value => Number.isFinite(value) && value > 2)) throw new Error('Etiket ölçüleri geçersiz.');
  return Math.min(1, (pageWidth - 2) / labelWidth, (pageHeight - 2) / labelHeight);
}

export const witnessSamplePrintScript = `const scaleForLabel=${witnessSampleFitScale.toString()};
const fitLabel=()=>{const page=document.querySelector('.sample-print-page');const label=document.querySelector('.sample-label');label.style.transform='none';const rect=label.getBoundingClientRect();const ratio=scaleForLabel(page.clientWidth,page.clientHeight,Math.max(rect.width,label.scrollWidth),Math.max(rect.height,label.scrollHeight));const left=Math.max(0,(page.clientWidth-rect.width*ratio)/2);label.style.transform='translateX('+left+'px) scale('+ratio+')'};
window.addEventListener('beforeprint',fitLabel);
window.onload=async()=>{if(document.fonts)await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));fitLabel();window.onafterprint=()=>window.close();window.print()}`;

export function WitnessSamplePrintButton({ shipment, pallet }: { shipment: Shipment; pallet?: ShipmentPallet }) {
  const { toast } = useToast();
  const print = () => {
    const popup = window.open('', '_blank', 'width=850,height=900');
    if (!popup) { toast({ title: 'Yazdırma penceresi açılamadı', description: 'Tarayıcıda açılır pencerelere izin verin.', variant: 'destructive' }); return; }
    const markup = renderToStaticMarkup(<WitnessSampleLabel shipment={shipment} pallet={pallet} />);
    popup.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Şahit Numune Etiketi</title><style>${witnessSamplePrintCss}</style></head><body><div class="sample-print-page">${markup}</div><script>${witnessSamplePrintScript}<\/script></body></html>`);
    popup.document.close();
  };
  return <Button variant="outline" onClick={print}><Printer className="mr-2 h-4 w-4" />Şahit Numune Etiketi</Button>;
}

export function WitnessSampleDialog({ shipment, pallet, open, onOpenChange }: { shipment: Shipment; pallet?: ShipmentPallet; open: boolean; onOpenChange: (open: boolean) => void }) {
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>Şahit Numune Bilgileri{pallet ? ` · ${pallet.name}` : ''}</DialogTitle></DialogHeader><WitnessSampleLabel shipment={shipment} pallet={pallet} /><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button><WitnessSamplePrintButton shipment={shipment} pallet={pallet} /></DialogFooter></DialogContent></Dialog>;
}
