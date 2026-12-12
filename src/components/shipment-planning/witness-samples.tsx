"use client";

import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useState } from 'react';
import { FileDown, Loader2, Pencil, Printer, Save } from 'lucide-react';
import type { Shipment, ShipmentPallet } from '@/lib/data';
import { getPalletWitnessSampleCount, getShipmentPlanningTotals, getShipmentWitnessLots } from '@/lib/shipment-planning';
import { useStore } from '@/lib/store';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';

const ink = '#182230';
const rule = '#aab4bf';
const band = '#e9eef3';

function SampleHeading({ shipment, pallet, compact = false }: { shipment: Shipment; pallet?: ShipmentPallet; compact?: boolean }) {
  const metadata = [
    ['İş Emri:', shipment.workOrderNumber],
    ['SKU:', shipment.sku || '—'],
    ...(pallet ? [['Palet:', compact ? pallet.name : `${pallet.name} · ${pallet.code}`]] : []),
  ];
  return <header className="sample-heading" style={{ overflowWrap: 'anywhere', border: `1px solid ${rule}`, borderRadius: compact ? 4 : 6, overflow: 'hidden' }}>
    <h1 style={{ margin: 0, padding: compact ? '4px 6px' : '10px 12px', textAlign: 'center', fontSize: compact ? 16 : 23, letterSpacing: '0.06em', background: band, borderBottom: `1px solid ${rule}` }}>ŞAHİT NUMUNE{!compact && ' BİLGİLERİ'}</h1>
    <div style={{ padding: compact ? '5px 6px' : '8px 12px', lineHeight: 1.25 }}>
      <div style={{ fontSize: compact ? 11 : 14 }}><strong>Ürün:</strong> {shipment.productName || shipment.product || '—'}</div>
      <div style={{ marginTop: compact ? 4 : 6, paddingTop: compact ? 4 : 6, borderTop: `1px solid ${band}`, display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: '2px 8px', fontSize: compact ? 10 : 13 }}>
        {metadata.map(([key, value], index) => <div key={key} style={index === 2 ? { gridColumn: '1 / -1' } : undefined}><strong>{key}</strong> {value}</div>)}
      </div>
    </div>
  </header>;
}

export function WitnessSampleLabel({ shipment, pallet, a4 = false }: { shipment: Shipment; pallet?: ShipmentPallet; a4?: boolean }) {
  const rows = getShipmentWitnessLots(shipment, pallet);
  const total = pallet ? getPalletWitnessSampleCount(shipment, pallet) : getShipmentPlanningTotals(shipment).witnessSampleCount;
  const legacy = !rows.some(row => row.count !== null) && total > 0;
  const twoColumns = a4 && rows.length > 10;
  const mid = Math.ceil(rows.length / 2);
  const columns = twoColumns ? [rows.slice(0, mid), rows.slice(mid)] : [rows];
  return <section className="sample-label" style={{ border: `1px solid ${rule}`, borderRadius: 8, padding: 12, color: ink, background: '#fff', fontFamily: 'Arial, sans-serif', boxSizing: 'border-box', width: '100%' }}>
    <SampleHeading shipment={shipment} pallet={pallet} />
    <div className="sample-report-columns" style={{ display: twoColumns ? 'grid' : 'block', gridTemplateColumns: twoColumns ? 'repeat(2, minmax(0,1fr))' : undefined, alignItems: 'start', gap: 12, marginTop: 10 }}>
      {columns.map((column, i) => <table key={i} style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
        <thead><tr style={{ background: band, borderBottom: `2px solid ${rule}` }}><th style={{ textAlign: 'left', padding: '6px 8px' }}>{twoColumns ? 'Lot No' : 'Lot Numarası'}</th><th style={{ textAlign: 'right', padding: '6px 8px', width: twoColumns ? '34%' : '30%' }}>{twoColumns ? 'Adet' : 'Numune Adedi'}</th></tr></thead>
        <tbody>{column.map((row, index) => <tr key={row.lotId} style={{ background: index % 2 ? '#f4f6f8' : '#fff', borderBottom: `1px solid ${rule}` }}><td style={{ padding: '5px 8px', overflowWrap: 'anywhere', fontFamily: 'Consolas, monospace', fontWeight: 700 }}>{row.lotNumber}</td><td style={{ padding: '5px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{row.count === null ? '—' : row.count.toLocaleString('tr-TR')}</td></tr>)}</tbody>
      </table>)}
    </div>
    {legacy && <p>Eski kayıt numune toplamı; lot bazında adet bilgisi bulunmuyor.</p>}
    <div style={{ marginTop: 8, fontSize: 15, fontWeight: 700, textAlign: 'right' }}>Toplam: {total.toLocaleString('tr-TR')} adet</div>
    {pallet && <p style={{ fontSize: 12, marginBottom: 0 }}>Adetler lot oluşturulurken girilen numune toplamlarıdır.</p>}
  </section>;
}

export const witnessSamplePrintCss = '@page{size:A4 portrait;margin:8mm}html,body{margin:0;background:white;color:black;-webkit-print-color-adjust:exact;print-color-adjust:exact}.sample-print-page{position:relative;width:193mm;height:280mm;box-sizing:border-box;overflow:hidden;break-inside:avoid}.sample-print-page>.sample-label{position:absolute;left:0;top:0!important}.sample-label{transform-origin:top left;break-inside:avoid}.sample-label th,.sample-label td{overflow-wrap:anywhere}';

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

export function WitnessSampleBatchLabel({ shipment, pallet, label, size = '70x100', batchSize = 500 }: { shipment: Shipment; pallet?: ShipmentPallet; label: ReturnType<typeof buildWitnessSampleLabels>[number]; size?: '70x100' | '100x70'; batchSize?: 500 | 1000 }) {
  const dense = size === '100x70' || label.rows.length > 8;
  const twoColumns = batchSize === 1000 && label.rows.length > 10;
  const split = Math.ceil(label.rows.length / 2);
  const columns = twoColumns ? [label.rows.slice(0, split), label.rows.slice(split)] : [label.rows];
  return <section className="sample-label" style={{ width: '100%', boxSizing: 'border-box', padding: 8, border: `1px solid ${rule}`, borderRadius: 6, fontFamily: 'Arial, sans-serif', overflowWrap: 'anywhere', color: ink, background: '#fff', printColorAdjust: 'exact' }}>
    <SampleHeading shipment={shipment} pallet={pallet} compact />
    <div className="sample-lot-columns" style={{ display: twoColumns ? 'grid' : 'block', gridTemplateColumns: twoColumns ? 'repeat(2, minmax(0,1fr))' : undefined, alignItems: 'start', gap: 6, marginTop: 6 }}>
      {columns.map((rows, column) => <table key={column} style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: dense ? 12 : 14, lineHeight: 1.2 }}>
        <thead><tr style={{ background: band, borderBottom: `1px solid ${ink}` }}><th style={{ textAlign: 'left', padding: twoColumns ? '3px 3px' : '3px 5px' }}>{twoColumns ? 'Lot No' : 'Lot Numarası'}</th><th style={{ textAlign: 'right', width: twoColumns ? '34%' : '26%', padding: twoColumns ? '3px 3px' : '3px 5px' }}>Adet</th></tr></thead>
        <tbody>{rows.map((row, index) => <tr key={`${row.lotId}-${index}`} style={{ background: index % 2 ? '#f4f6f8' : '#fff', borderBottom: `1px solid ${rule}` }}>
          <td style={{ padding: twoColumns ? '2px 3px' : dense ? '2px 5px' : '3px 5px', overflowWrap: 'anywhere' }}><strong style={{ fontFamily: 'Consolas, monospace' }}>{row.lotNumber}</strong></td>
          <td style={{ padding: twoColumns ? '0 3px' : '0 5px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{row.count.toLocaleString('tr-TR')}</td>
        </tr>)}</tbody>
      </table>)}
    </div>
    <footer style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4, marginTop: 5, padding: '3px 5px', borderTop: `1px solid ${ink}`, background: twoColumns ? band : undefined }}><strong style={{ fontSize: 13 }}>Toplam: {label.count.toLocaleString('tr-TR')} adet</strong><span style={{ fontSize: 10 }}>Etiket {label.part} / {label.parts}</span></footer>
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
      return renderToStaticMarkup(<div key={index} className="sample-print-page" data-label-width={width}><div className="sample-print-area"><svg className="sample-print-svg" viewBox={`0 0 ${width} 1000`} preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg"><foreignObject width={width} height={100000}><WitnessSampleBatchLabel shipment={shipment} pallet={pallet} label={label} size={size} batchSize={batchSize} /></foreignObject></svg></div></div>);
    }).join('') : renderToStaticMarkup(<div className="sample-print-page"><WitnessSampleLabel shipment={shipment} pallet={pallet} a4 /></div>);
    popup.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Şahit Numune</title><style>${batchSize ? witnessSampleBatchPrintCss(size) : witnessSamplePrintCss}</style></head><body>${markup}<script>${witnessSamplePrintScript}<\/script></body></html>`);
    popup.document.close();
  };
  return <Button variant="outline" onClick={print}><Printer className="mr-2 h-4 w-4" />{batchSize ? 'Etiketleri Yazdır' : 'Bilgileri Yazdır (A4)'}</Button>;
}

export function WitnessSampleDialog({ shipment, pallet, open, onOpenChange }: { shipment: Shipment; pallet?: ShipmentPallet; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { updateShipment, hasPermission } = useStore();
  const canEdit = hasPermission('edit_shipments') || hasPermission('manage_shipments');
  const [batchSize, setBatchSize] = useState<500 | 1000>(500);
  const [size, setSize] = useState<'70x100' | '100x70'>('70x100');
  const [exporting, setExporting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [savingBulk, setSavingBulk] = useState(false);
  const [applyAllValue, setApplyAllValue] = useState('');
  const [draftCounts, setDraftCounts] = useState<Record<string, string>>({});
  const { toast } = useToast();

  const editableRows = React.useMemo(() => getShipmentWitnessLots(shipment, pallet), [shipment, pallet]);

  React.useEffect(() => {
    if (!open) {
      setEditing(false);
      return;
    }
    const next: Record<string, string> = {};
    for (const row of editableRows) {
      next[row.lotId] = String(row.count ?? 0);
    }
    setDraftCounts(next);
    setApplyAllValue('');
  }, [open, editableRows]);

  const handleApplyAll = () => {
    const parsed = Math.max(0, Math.floor(Number(applyAllValue) || 0));
    const next: Record<string, string> = {};
    for (const row of editableRows) {
      next[row.lotId] = String(parsed);
    }
    setDraftCounts(next);
  };

  const handleSaveBulk = async () => {
    if (!canEdit || savingBulk) return;
    setSavingBulk(true);
    try {
      const targetIds = new Set(editableRows.map(r => r.lotId));
      const nextLots = (shipment.lots || []).map(lot => {
        if (!targetIds.has(lot.id)) return lot;
        const parsed = Math.max(0, Math.floor(Number(draftCounts[lot.id]) || 0));
        return { ...lot, witnessSampleCount: parsed };
      });
      await updateShipment(shipment.id, { lots: nextLots });
      toast({ title: 'Şahit numune adetleri güncellendi', description: `${targetIds.size} lotun şahit numune adedi kaydedildi.` });
      setEditing(false);
    } catch (error) {
      toast({ title: 'Kaydedilemedi', description: error instanceof Error ? error.message : 'Şahit numune adetleri güncellenemedi.', variant: 'destructive' });
    } finally {
      setSavingBulk(false);
    }
  };

  const draftTotal = editableRows.reduce((sum, row) => sum + Math.max(0, Math.floor(Number(draftCounts[row.lotId]) || 0)), 0);

  const downloadExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { buildWitnessSampleWorkbook } = await import('@/lib/shipment-witness-excel');
      const workbook = await buildWitnessSampleWorkbook(shipment, pallet);
      const blob = new Blob([await workbook.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const identifier = [shipment.workOrderNumber, pallet?.code].filter(Boolean).join('_').replace(/[^a-zA-Z0-9_-]/g, '-');
      link.href = url;
      link.download = `SahitNumune_${identifier}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast({ title: 'Excel indirilemedi', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' });
    } finally {
      setExporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <DialogTitle>Şahit Numune Bilgileri{pallet ? ` · ${pallet.name}` : ''}</DialogTitle>
            {canEdit && editableRows.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant={editing ? 'secondary' : 'outline'}
                className="h-8 text-xs"
                onClick={() => setEditing(prev => !prev)}
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                {editing ? 'Önizlemeye Dön' : 'Adetleri Toplu Düzenle'}
              </Button>
            )}
          </div>
        </DialogHeader>

        {editing ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/25 p-2.5">
              <span className="text-xs font-medium text-muted-foreground">Tüm lotlara tek değer uygula:</span>
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  min="0"
                  className="h-8 w-24 bg-background text-right text-xs tabular-nums"
                  placeholder="Örn. 50"
                  value={applyAllValue}
                  onChange={e => setApplyAllValue(e.target.value)}
                />
                <Button type="button" size="sm" variant="outline" className="h-8 text-xs" disabled={applyAllValue === ''} onClick={handleApplyAll}>
                  Tümüne Uygula
                </Button>
              </div>
            </div>

            <div className="max-h-[340px] overflow-y-auto rounded-lg border">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b bg-muted/60 text-[11px] text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Lot Numarası</th>
                    <th className="px-3 py-2 font-semibold">Ürün</th>
                    <th className="w-32 px-3 py-2 text-right font-semibold">Şahit Adedi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {editableRows.map(row => (
                    <tr key={row.lotId} className="hover:bg-muted/20">
                      <td className="px-3 py-1.5 font-mono font-semibold">{row.lotNumber}</td>
                      <td className="max-w-[240px] truncate px-3 py-1.5 text-muted-foreground">{row.productName || '—'}</td>
                      <td className="px-3 py-1.5 text-right">
                        <Input
                          type="number"
                          min="0"
                          className="ml-auto h-7 w-24 text-right text-xs tabular-nums"
                          value={draftCounts[row.lotId] ?? '0'}
                          onChange={e => setDraftCounts(prev => ({ ...prev, [row.lotId]: e.target.value }))}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2 text-xs">
              <span className="text-muted-foreground">{editableRows.length} lot düzenleniyor</span>
              <span className="font-semibold tabular-nums">Toplam: {draftTotal.toLocaleString('tr-TR')} adet</span>
            </div>
          </div>
        ) : (
          <>
            <WitnessSampleLabel shipment={shipment} pallet={pallet} />
            <div className="space-y-3 rounded-lg border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-2 text-sm font-medium">Etiket başına</span>
                {([500, 1000] as const).map(count => (
                  <Button key={count} size="sm" variant={batchSize === count ? 'default' : 'outline'} aria-pressed={batchSize === count} onClick={() => setBatchSize(count)}>
                    {count.toLocaleString('tr-TR')} adet
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-2 text-sm font-medium">Etiket yönü</span>
                {(['70x100', '100x70'] as const).map(format => (
                  <Button key={format} size="sm" variant={size === format ? 'default' : 'outline'} aria-pressed={size === format} onClick={() => setSize(format)}>
                    {format === '100x70' ? 'Yatay' : 'Dikey'}
                  </Button>
                ))}
              </div>
              <WitnessSamplePrintButton shipment={shipment} pallet={pallet} batchSize={batchSize} size={size} />
            </div>
          </>
        )}

        <DialogFooter>
          {editing ? (
            <>
              <Button variant="outline" disabled={savingBulk} onClick={() => setEditing(false)}>İptal</Button>
              <Button disabled={savingBulk} onClick={() => void handleSaveBulk()}>
                {savingBulk ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Değişiklikleri Kaydet
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button>
              <Button variant="outline" disabled={exporting} onClick={() => void downloadExcel()}>
                <FileDown className="mr-2 h-4 w-4" />{exporting ? 'Hazırlanıyor…' : 'Excel İndir'}
              </Button>
              <WitnessSamplePrintButton shipment={shipment} pallet={pallet} />
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
