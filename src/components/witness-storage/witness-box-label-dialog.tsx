"use client"

import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import QRCode from 'qrcode';
import { Printer } from 'lucide-react';
import {
  type WitnessSlotItem,
  type WitnessStoragePallet,
} from '@/lib/witness-pallet-storage';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export type WitnessBoxLabelTarget = {
  pallet: WitnessStoragePallet;
  slotCode: string;
  items: WitnessSlotItem[];
};

type LabelFormat = 'thermal-100x70' | 'thermal-70x100';

type ProductGroup = {
  productName: string;
  items: WitnessSlotItem[];
};

function groupItemsByProduct(items: WitnessSlotItem[]): ProductGroup[] {
  const map = new Map<string, WitnessSlotItem[]>();
  for (const item of items) {
    const key = (item.productName || 'Ürün Belirtilmedi').trim();
    const list = map.get(key) || [];
    list.push(item);
    map.set(key, list);
  }
  return Array.from(map.entries()).map(([productName, groupItems]) => ({
    productName,
    items: groupItems,
  }));
}

function computeLabelMetrics(groups: ProductGroup[], format: LabelFormat) {
  const isPortrait = format === 'thermal-70x100';
  const usableHeightMm = isPortrait ? 78 : 49;
  const totalLotRows = groups.reduce((sum, g) => sum + Math.ceil(g.items.length / 2), 0);
  const effectiveRows = Math.max(1, totalLotRows + groups.length * 1.45);
  const targetRowMm = Math.max(2.5, Math.min(8.5, usableHeightMm / effectiveRows));

  // Dikey (70mm genişlik) 2 sütunda taşmaması için max 9.2pt, yatay (100mm genişlik) max 11.2pt
  const maxLotPt = isPortrait ? 9.2 : 11.2;
  const lotFontPt = Number(Math.max(6, Math.min(maxLotPt, targetRowMm * 1.65)).toFixed(2));
  const titleFontPt = Number(Math.max(6.8, Math.min(isPortrait ? 9.6 : 11.5, lotFontPt * 1.04)).toFixed(2));
  const rowGapMm = Number(Math.max(0.35, Math.min(2.8, targetRowMm - lotFontPt * 0.41)).toFixed(2));
  const groupGapMm = Number(Math.max(1.2, Math.min(3.2, rowGapMm * 1.35)).toFixed(2));

  return { isPortrait, lotFontPt, titleFontPt, rowGapMm, groupGapMm };
}

function WitnessBoxLabelCard({
  target,
  qrDataUrl,
  format,
}: {
  target: WitnessBoxLabelTarget;
  qrDataUrl?: string;
  format: LabelFormat;
}) {
  const groups = groupItemsByProduct(target.items);
  const { isPortrait, lotFontPt, titleFontPt, rowGapMm, groupGapMm } = computeLabelMetrics(groups, format);

  return (
    <div
      className="wbl-card"
      style={{
        width: isPortrait ? '70mm' : '100mm',
        height: isPortrait ? '100mm' : '70mm',
        padding: isPortrait ? '2.5mm 2.6mm' : '2.2mm 3mm',
      }}
    >
      <div className="wbl-header">
        <div className="wbl-brand">
          <div className="wbl-title" style={{ fontSize: isPortrait ? '9pt' : '10pt' }}>ŞAHİT NUMUNE KOLİSİ</div>
          <div className="wbl-pallet" style={{ fontSize: isPortrait ? '7.2pt' : '7.8pt' }}>
            {target.pallet.name}
            {target.pallet.code?.trim() ? ` · ${target.pallet.code}` : ''}
          </div>
        </div>
        <div className="wbl-right-head">
          <div className="wbl-slot-badge" style={{ fontSize: isPortrait ? '11.5pt' : '13pt' }}>{target.slotCode}</div>
          {qrDataUrl && <img src={qrDataUrl} alt={`${target.slotCode} QR`} className="wbl-qr" />}
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="wbl-empty">Boş Koli Konumu</div>
      ) : (
        <div className="wbl-groups" style={{ gap: `${groupGapMm}mm` }}>
          {groups.map(group => (
            <div key={group.productName} className="wbl-group" style={{ gap: `${Math.max(0.7, rowGapMm * 0.55).toFixed(2)}mm` }}>
              <div className="wbl-group-title" style={{ fontSize: `${titleFontPt}pt` }}>{group.productName}</div>
              <div
                className="wbl-lot-grid"
                style={{
                  columnGap: isPortrait ? '3mm' : '5mm',
                  rowGap: `${rowGapMm}mm`,
                }}
              >
                {group.items.map(item => (
                  <div key={item.id} className="wbl-lot-row" style={{ fontSize: `${lotFontPt}pt` }}>
                    <span className="wbl-mono">{item.lotNumber}</span>
                    <span className="wbl-qty">{item.quantity.toLocaleString('tr-TR')}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const buildPrintCss = (format: LabelFormat) => {
  const isPortrait = format === 'thermal-70x100';
  const w = isPortrait ? '70mm' : '100mm';
  const h = isPortrait ? '100mm' : '70mm';

  return `
    @page { size: ${w} ${h}; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html, body { margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; }
    .wbl-page { width: ${w}; height: ${h}; page-break-after: always; break-after: page; overflow: hidden; }
    .wbl-page:last-child { page-break-after: auto; break-after: auto; }
    .wbl-card {
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      gap: 1.6mm;
      background: #fff;
      overflow: hidden;
    }
    .wbl-header { display: flex; align-items: center; justify-content: space-between; gap: 2mm; border-bottom: 1.3px solid #000; padding-bottom: 1.2mm; flex-shrink: 0; }
    .wbl-brand { min-width: 0; }
    .wbl-title { font-weight: 900; line-height: 1.05; }
    .wbl-pallet { font-weight: 700; margin-top: 0.5mm; color: #111; }
    .wbl-right-head { display: flex; align-items: center; gap: 1.5mm; flex-shrink: 0; }
    .wbl-slot-badge { background: #000; color: #fff; font-family: monospace; font-weight: 900; padding: 1mm 2.2mm; border-radius: 2px; line-height: 1; }
    .wbl-qr { width: 10.5mm; height: 10.5mm; display: block; }
    .wbl-groups { display: flex; flex-direction: column; }
    .wbl-group { display: flex; flex-direction: column; }
    .wbl-group-title {
      font-weight: 800;
      line-height: 1.15;
      border-bottom: 0.9px solid #000;
      padding-bottom: 0.5mm;
      word-break: break-word;
    }
    .wbl-lot-grid { display: grid; grid-template-columns: 1fr 1fr; }
    .wbl-lot-row { display: flex; align-items: baseline; justify-content: space-between; gap: 1.5mm; line-height: 1.12; }
    .wbl-mono { font-family: monospace; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .wbl-qty { font-weight: 800; white-space: nowrap; flex-shrink: 0; }
    .wbl-empty { text-align: center; padding: 8mm 0; font-size: 8.5pt; font-style: italic; color: #555; }
  `;
};

export function WitnessBoxLabelDialog({
  open,
  onOpenChange,
  targets,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targets: WitnessBoxLabelTarget[];
}) {
  const [format, setFormat] = React.useState<LabelFormat>('thermal-100x70');
  const [qrMap, setQrMap] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (!open || targets.length === 0) return;
    let active = true;
    Promise.all(
      targets.map(async t => {
        const key = `${t.pallet.id}:${t.slotCode}`;
        const payload = `${t.pallet.code?.trim() || t.pallet.name}|${t.slotCode}`;
        const url = await QRCode.toDataURL(payload, { width: 140, margin: 1 });
        return [key, url] as const;
      })
    ).then(entries => {
      if (active) setQrMap(Object.fromEntries(entries));
    });
    return () => { active = false; };
  }, [open, targets]);

  const handlePrint = () => {
    if (!targets.length) return;
    const markup = renderToStaticMarkup(
      <>
        {targets.map(t => (
          <div key={`${t.pallet.id}:${t.slotCode}`} className="wbl-page">
            <WitnessBoxLabelCard
              target={t}
              qrDataUrl={qrMap[`${t.pallet.id}:${t.slotCode}`]}
              format={format}
            />
          </div>
        ))}
      </>
    );

    const win = window.open('', '_blank', 'width=860,height=780');
    if (!win) return;
    win.document.write(
      `<!doctype html><html><head><meta charset="utf-8" /><title>Şahit Numune Koli Etiketi</title><style>${buildPrintCss(format)}</style></head><body>${markup}<script>window.onload=()=>{setTimeout(()=>{window.print();},200);}<\/script></body></html>`
    );
    win.document.close();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100vw-1rem)] max-w-3xl flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Printer className="h-4 w-4 text-primary" />
            Şahit Numune Koli Tanıtım Etiketi ({targets.length} Koli)
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/20 p-2.5">
          <span className="text-xs font-medium text-muted-foreground">Etiket Boyutu:</span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={format === 'thermal-100x70' ? 'default' : 'outline'}
              className="h-8 text-xs"
              onClick={() => setFormat('thermal-100x70')}
            >
              100 × 70 mm (Yatay)
            </Button>
            <Button
              type="button"
              size="sm"
              variant={format === 'thermal-70x100' ? 'default' : 'outline'}
              className="h-8 text-xs"
              onClick={() => setFormat('thermal-70x100')}
            >
              70 × 100 mm (Dikey)
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-lg border bg-slate-100/80 p-3 dark:bg-slate-950/60">
          {targets.map(t => {
            const key = `${t.pallet.id}:${t.slotCode}`;
            const groups = groupItemsByProduct(t.items);
            const { isPortrait, lotFontPt, titleFontPt, rowGapMm, groupGapMm } = computeLabelMetrics(groups, format);
            return (
              <div
                key={key}
                style={{
                  width: isPortrait ? '70mm' : '100mm',
                  height: isPortrait ? '100mm' : '70mm',
                  padding: isPortrait ? '2.5mm 2.6mm' : '2.2mm 3mm',
                  gap: '1.6mm',
                }}
                className="mx-auto flex flex-col justify-start overflow-hidden rounded border border-slate-300 bg-white text-slate-950 shadow-sm"
              >
                <div className="flex shrink-0 items-center justify-between gap-2 border-b-[1.3px] border-slate-900 pb-[1.2mm]">
                  <div className="min-w-0">
                    <div className="font-black leading-tight" style={{ fontSize: isPortrait ? '9pt' : '10pt' }}>ŞAHİT NUMUNE KOLİSİ</div>
                    <div className="truncate font-bold text-slate-700" style={{ fontSize: isPortrait ? '7.2pt' : '7.8pt', marginTop: '0.4mm' }}>
                      {t.pallet.name}{t.pallet.code?.trim() ? ` · ${t.pallet.code}` : ''}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-[1.5mm]">
                    <div className="rounded bg-slate-950 px-[2.2mm] py-[1mm] font-mono font-black leading-none text-white" style={{ fontSize: isPortrait ? '11.5pt' : '13pt' }}>{t.slotCode}</div>
                    {qrMap[key] && <img src={qrMap[key]} alt={`${t.slotCode} QR`} style={{ width: '10.5mm', height: '10.5mm' }} />}
                  </div>
                </div>

                {groups.length === 0 ? (
                  <div className="py-6 text-center text-xs italic text-slate-500">Boş Koli Konumu</div>
                ) : (
                  <div className="flex flex-col" style={{ gap: `${groupGapMm}mm` }}>
                    {groups.map(group => (
                      <div key={group.productName} className="flex flex-col" style={{ gap: `${Math.max(0.7, rowGapMm * 0.55).toFixed(2)}mm` }}>
                        <div className="border-b border-slate-900 pb-[0.5mm] font-extrabold leading-tight" style={{ fontSize: `${titleFontPt}pt` }}>
                          {group.productName}
                        </div>
                        <div
                          className="grid grid-cols-2"
                          style={{
                            columnGap: isPortrait ? '3mm' : '5mm',
                            rowGap: `${rowGapMm}mm`,
                          }}
                        >
                          {group.items.map(item => (
                            <div key={item.id} className="flex items-baseline justify-between gap-1.5 leading-tight" style={{ fontSize: `${lotFontPt}pt` }}>
                              <span className="truncate font-mono font-bold">{item.lotNumber}</span>
                              <span className="shrink-0 font-extrabold tabular-nums">{item.quantity.toLocaleString('tr-TR')}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button>
          <Button type="button" disabled={targets.length === 0} onClick={handlePrint}>
            <Printer className="mr-2 h-4 w-4" />
            {targets.length === 1 ? 'Etiketi Yazdır' : `${targets.length} Koli Etiketini Yazdır`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
