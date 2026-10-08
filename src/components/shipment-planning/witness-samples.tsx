"use client";

import { renderToStaticMarkup } from 'react-dom/server';
import * as React from 'react';
import { Printer } from 'lucide-react';
import type { Shipment, ShipmentPallet } from '@/lib/data';
import { getLotAllocatedWitnessSamples, getPalletWitnessSampleCount, getShipmentPlanningTotals, getShipmentWitnessLots, groupPalletAllocations } from '@/lib/shipment-planning';
import { useStore } from '@/lib/store';
import { CountInput, parseCountInput } from './count-input';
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
    {pallet && !pallet.witnessSamplesByLot && <p style={{ fontSize: 12, marginBottom: 0 }}>Palet için lot bazında numune dağılımı henüz girilmedi.</p>}
  </section>;
}

export const witnessSamplePrintCss = '@page{size:A4 portrait;margin:8mm}html,body{margin:0;background:white;color:black}.sample-print-page{width:194mm;height:280mm;box-sizing:border-box;overflow:hidden}.sample-label{transform-origin:top left;break-inside:avoid}';
export const witnessSamplePrintScript = `window.onload=()=>{const page=document.querySelector('.sample-print-page');const label=document.querySelector('.sample-label');const ratio=Math.min(1,(page.clientHeight-2)/label.getBoundingClientRect().height);const left=(page.clientWidth-label.offsetWidth*ratio)/2;label.style.transform='translateX('+left+'px) scale('+ratio+')';window.onafterprint=()=>window.close();window.print()}`;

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

export function ShipmentWitnessSamples({ shipment }: { shipment: Shipment }) {
  const rows = getShipmentWitnessLots(shipment);
  return <div className="rounded-xl border bg-card p-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">Şahit Numuneler</h3><WitnessSamplePrintButton shipment={shipment} /></div><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="p-2">Lot Numarası</th><th className="p-2">Ürün</th><th className="p-2 text-right">Numune Adedi</th></tr></thead><tbody>{rows.map(row => <tr key={row.lotId} className="border-b"><td className="p-2 font-mono font-semibold">{row.lotNumber}</td><td className="p-2">{row.productName}</td><td className="p-2 text-right font-semibold">{row.count === null ? 'Girilmedi' : row.count.toLocaleString('tr-TR')}</td></tr>)}{!rows.length && <tr><td colSpan={3} className="p-3 text-muted-foreground">Lot eklenmedi.</td></tr>}</tbody><tfoot><tr><th colSpan={2} className="p-2 text-left">Toplam Şahit Numune</th><th className="p-2 text-right">{getShipmentPlanningTotals(shipment).witnessSampleCount.toLocaleString('tr-TR')}</th></tr></tfoot></table></div></div>;
}

export function PalletWitnessSampleEditor({ shipment, pallet, canEdit }: { shipment: Shipment; pallet: ShipmentPallet; canEdit: boolean }) {
  const { updateShipmentPallet } = useStore();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);
  const rows = groupPalletAllocations(pallet.allocations);
  const start = () => { setValues(Object.fromEntries(rows.map(row => [row.lotId, String(pallet.witnessSamplesByLot?.[row.lotId] || 0)]))); setOpen(true); };
  const save = async () => {
    setSaving(true);
    try {
      await updateShipmentPallet(shipment.id, pallet.id, { witnessSamplesByLot: Object.fromEntries(rows.map(row => [row.lotId, parseCountInput(values[row.lotId] || '')])) });
      setOpen(false); toast({ title: 'Şahit numuneler kaydedildi' });
    } catch (error) { toast({ title: 'Numuneler kaydedilemedi', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' }); }
    finally { setSaving(false); }
  };
  if (!canEdit) return null;
  return <><Button variant="outline" onClick={start} disabled={!rows.length}>Şahit Numune Gir</Button><Dialog open={open} onOpenChange={value => { if (!saving) setOpen(value); }}><DialogContent className="max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>{pallet.name} · Şahit Numune</DialogTitle></DialogHeader>{!pallet.witnessSamplesByLot && pallet.witnessSampleCount > 0 && <p className="rounded-lg border bg-muted p-3 text-sm">Eski kayıt toplamı: {pallet.witnessSampleCount} adet. Kaydetmeden önce bu numuneleri aşağıdaki lotlara dağıtın.</p>}<div className="space-y-3">{rows.map(row => {
    const lot = shipment.lots?.find(item => item.id === row.lotId);
    const available = Math.max(0, (lot?.witnessSampleCount || 0) - getLotAllocatedWitnessSamples(shipment, row.lotId, pallet.id));
    return <div key={row.lotId} className="rounded-lg border p-3"><label htmlFor={`sample-${pallet.id}-${row.lotId}`} className="block font-mono font-semibold">{lot?.lotNumber || row.lotNumber}</label><p className="mb-2 text-xs text-muted-foreground">{lot?.productName || row.productName} · Bu palete ayrılabilir: {available.toLocaleString('tr-TR')} adet</p><CountInput id={`sample-${pallet.id}-${row.lotId}`} value={values[row.lotId] || ''} onValueChange={value => setValues(previous => ({ ...previous, [row.lotId]: value }))} disabled={saving} /></div>;
  })}</div><DialogFooter><Button variant="outline" disabled={saving} onClick={() => setOpen(false)}>İptal</Button><Button disabled={saving} onClick={save}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</Button></DialogFooter></DialogContent></Dialog></>;
}
