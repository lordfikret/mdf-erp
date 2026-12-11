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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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

  return (
    <div className={`wbl-card ${format === 'thermal-70x100' ? 'wbl-portrait' : 'wbl-landscape'}`}>
      <div className="wbl-header">
        <div className="wbl-brand">
          <div className="wbl-title">ŞAHİT NUMUNE KOLİSİ</div>
          <div className="wbl-pallet">
            {target.pallet.name}
            {target.pallet.code?.trim() ? ` · ${target.pallet.code}` : ''}
          </div>
        </div>
        <div className="wbl-right-head">
          <div className="wbl-slot-badge">{target.slotCode}</div>
          {qrDataUrl && <img src={qrDataUrl} alt={`${target.slotCode} QR`} className="wbl-qr" />}
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="wbl-empty">Boş Koli Konumu</div>
      ) : (
        <div className="wbl-groups">
          {groups.map(group => (
            <div key={group.productName} className="wbl-group">
              <div className="wbl-group-title">{group.productName}</div>
              <div className="wbl-lot-grid">
                {group.items.map(item => (
                  <div key={item.id} className="wbl-lot-row">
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
      width: ${w};
      height: ${h};
      padding: ${isPortrait ? '2.5mm 2.5mm' : '2.2mm 3mm'};
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      gap: 1.5mm;
      background: #fff;
      overflow: hidden;
    }
    .wbl-header { display: flex; align-items: center; justify-content: space-between; gap: 2mm; border-bottom: 1.2px solid #000; padding-bottom: 1.2mm; flex-shrink: 0; }
    .wbl-brand { min-width: 0; }
    .wbl-title { font-size: ${isPortrait ? '8.5pt' : '9.5pt'}; font-weight: 900; line-height: 1.05; }
    .wbl-pallet { font-size: ${isPortrait ? '7pt' : '7.5pt'}; font-weight: 700; margin-top: 0.5mm; color: #111; }
    .wbl-right-head { display: flex; align-items: center; gap: 1.5mm; flex-shrink: 0; }
    .wbl-slot-badge { background: #000; color: #fff; font-family: monospace; font-size: ${isPortrait ? '11pt' : '12.5pt'}; font-weight: 900; padding: 1mm 2.2mm; border-radius: 2px; line-height: 1; }
    .wbl-qr { width: ${isPortrait ? '10mm' : '10.5mm'}; height: ${isPortrait ? '10mm' : '10.5mm'}; display: block; }
    .wbl-groups { display: flex; flex-direction: column; gap: 1.5mm; }
    .wbl-group { display: flex; flex-direction: column; gap: 0.7mm; }
    .wbl-group-title {
      font-size: ${isPortrait ? '6.8pt' : '7.4pt'};
      font-weight: 800;
      line-height: 1.15;
      border-bottom: 0.8px solid #000;
      padding-bottom: 0.45mm;
      word-break: break-word;
    }
    .wbl-lot-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      column-gap: ${isPortrait ? '3mm' : '4.5mm'};
      row-gap: 0.45mm;
    }
    .wbl-lot-row { display: flex; align-items: baseline; justify-content: space-between; gap: 1.5mm; font-size: ${isPortrait ? '6.6pt' : '7pt'}; line-height: 1.15; }
    .wbl-mono { font-family: monospace; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .wbl-qty { font-weight: 800; white-space: nowrap; flex-shrink: 0; }
    .wbl-empty { text-align: center; padding: 6mm 0; font-size: 8pt; font-style: italic; color: #555; }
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

  const isPortrait = format === 'thermal-70x100';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100vw-1rem)] max-w-3xl flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Printer className="h-4 w-4 text-primary" />
            Şahit Numune Koli Tanıtım Etiketi ({targets.length} Koli)
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2 rounded-lg border bg-muted/20 p-2.5">
          <span className="text-xs font-medium text-muted-foreground">Etiket Boyutu:</span>
          <Select value={format} onValueChange={v => setFormat(v as LabelFormat)}>
            <SelectTrigger className="h-8 w-[200px] bg-background text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="thermal-100x70">100 × 70 mm (Yatay)</SelectItem>
              <SelectItem value="thermal-70x100">70 × 100 mm (Dikey)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-lg border bg-slate-100/80 p-3 dark:bg-slate-950/60">
          {targets.map(t => {
            const key = `${t.pallet.id}:${t.slotCode}`;
            const groups = groupItemsByProduct(t.items);
            return (
              <div
                key={key}
                style={{ width: isPortrait ? '70mm' : '100mm', height: isPortrait ? '100mm' : '70mm' }}
                className="mx-auto flex flex-col justify-start gap-1.5 overflow-hidden rounded border border-slate-300 bg-white p-2.5 text-slate-950 shadow-sm"
              >
                <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-slate-900 pb-1">
                  <div className="min-w-0">
                    <div className="text-xs font-black leading-tight">ŞAHİT NUMUNE KOLİSİ</div>
                    <div className="truncate text-[10px] font-semibold text-slate-700">
                      {t.pallet.name}{t.pallet.code?.trim() ? ` · ${t.pallet.code}` : ''}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <div className="rounded bg-slate-950 px-2 py-0.5 font-mono text-sm font-black text-white">{t.slotCode}</div>
                    {qrMap[key] && <img src={qrMap[key]} alt={`${t.slotCode} QR`} className="h-10 w-10" />}
                  </div>
                </div>

                {groups.length === 0 ? (
                  <div className="py-4 text-center text-xs italic text-slate-500">Boş Koli Konumu</div>
                ) : (
                  <div className="space-y-1.5">
                    {groups.map(group => (
                      <div key={group.productName} className="space-y-0.5">
                        <div className="border-b border-slate-900 pb-0.5 text-[10px] font-extrabold leading-tight">
                          {group.productName}
                        </div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-[2px]">
                          {group.items.map(item => (
                            <div key={item.id} className="flex items-baseline justify-between gap-1.5 text-[9.5px] leading-tight">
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
