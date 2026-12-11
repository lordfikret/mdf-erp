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
import { Badge } from '@/components/ui/badge';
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

function getDensityClass(totalItems: number, groupCount: number, format: LabelFormat) {
  const effectiveRows = Math.ceil(totalItems / 2) + groupCount * 1.4;
  if (format === 'thermal-100x70') {
    if (effectiveRows > 14) return 'wbl-dense-xs';
    if (effectiveRows > 10) return 'wbl-dense-sm';
    return 'wbl-dense-md';
  }
  if (effectiveRows > 20) return 'wbl-dense-xs';
  if (effectiveRows > 14) return 'wbl-dense-sm';
  return 'wbl-dense-md';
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
  const density = getDensityClass(target.items.length, groups.length, format);

  return (
    <div className={`wbl-card ${format === 'thermal-70x100' ? 'wbl-portrait' : 'wbl-landscape'} ${density}`}>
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
          {groups.map(group => {
            const useTwoCols = group.items.length > 4;
            return (
              <div key={group.productName} className="wbl-group">
                <div className="wbl-group-title">{group.productName}</div>
                <div className={useTwoCols ? 'wbl-lot-grid-2' : 'wbl-lot-grid-1'}>
                  {group.items.map(item => (
                    <div key={item.id} className="wbl-lot-row">
                      <span className="wbl-mono">{item.lotNumber}</span>
                      <span className="wbl-qty">{item.quantity.toLocaleString('tr-TR')}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const buildPrintCss = (format: LabelFormat) => {
  const isPortrait = format === 'thermal-70x100';
  const pageRule = isPortrait
    ? '@page { size: 70mm 100mm; margin: 1.5mm; }'
    : '@page { size: 100mm 70mm; margin: 1.5mm; }';

  return `
    ${pageRule}
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; }
    .wbl-page { page-break-after: always; break-after: page; width: 100%; }
    .wbl-page:last-child { page-break-after: auto; break-after: auto; }
    .wbl-card {
      width: 100%;
      height: ${isPortrait ? '96.5mm' : '66.5mm'};
      padding: 1.4mm 1.8mm;
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      gap: 1.3mm;
      background: #fff;
      overflow: hidden;
    }
    .wbl-header { display: flex; align-items: center; justify-content: space-between; gap: 1.6mm; border-bottom: 1.2px solid #000; padding-bottom: 1mm; flex-shrink: 0; }
    .wbl-brand { min-width: 0; }
    .wbl-title { font-size: ${isPortrait ? '8.4pt' : '9.4pt'}; font-weight: 900; line-height: 1.05; }
    .wbl-pallet { font-size: ${isPortrait ? '6.8pt' : '7.4pt'}; font-weight: 700; margin-top: 0.4mm; color: #111; }
    .wbl-right-head { display: flex; align-items: center; gap: 1.4mm; flex-shrink: 0; }
    .wbl-slot-badge { background: #000; color: #fff; font-family: monospace; font-size: ${isPortrait ? '11pt' : '12.5pt'}; font-weight: 900; padding: 0.9mm 2mm; border-radius: 2px; line-height: 1; }
    .wbl-qr { width: ${isPortrait ? '9.5mm' : '10mm'}; height: ${isPortrait ? '9.5mm' : '10mm'}; display: block; }
    .wbl-groups { display: flex; flex-direction: column; gap: 1.4mm; }
    .wbl-group { display: flex; flex-direction: column; gap: 0.7mm; }
    .wbl-group-title {
      font-size: ${isPortrait ? '7pt' : '7.6pt'};
      font-weight: 800;
      line-height: 1.15;
      border-bottom: 0.8px solid #000;
      padding-bottom: 0.45mm;
      word-break: break-word;
    }
    .wbl-lot-grid-1 { display: grid; grid-template-columns: 1fr; gap: 0.5mm; }
    .wbl-lot-grid-2 { display: grid; grid-template-columns: 1fr 1fr; column-gap: 3.5mm; row-gap: 0.55mm; }
    .wbl-lot-row { display: flex; align-items: baseline; justify-content: space-between; gap: 1.5mm; font-size: ${isPortrait ? '7pt' : '7.4pt'}; line-height: 1.15; }
    .wbl-mono { font-family: monospace; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .wbl-qty { font-weight: 800; white-space: nowrap; flex-shrink: 0; }
    .wbl-dense-sm .wbl-group-title { font-size: 6.8pt; }
    .wbl-dense-sm .wbl-lot-row { font-size: 6.6pt; line-height: 1.1; }
    .wbl-dense-sm .wbl-lot-grid-2 { row-gap: 0.35mm; }
    .wbl-dense-xs .wbl-qr { width: 8.5mm; height: 8.5mm; }
    .wbl-dense-xs .wbl-group-title { font-size: 6.2pt; }
    .wbl-dense-xs .wbl-lot-row { font-size: 5.8pt; line-height: 1.05; }
    .wbl-dense-xs .wbl-lot-grid-2 { row-gap: 0.25mm; }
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

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-2.5">
          <div className="flex items-center gap-2">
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
          <Badge variant="secondary" className="text-xs">Ürüne Göre Gruplu · Tam İsim</Badge>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-lg border bg-slate-100/80 p-3 dark:bg-slate-950/60">
          {targets.map(t => {
            const key = `${t.pallet.id}:${t.slotCode}`;
            const groups = groupItemsByProduct(t.items);
            return (
              <div
                key={key}
                className={`mx-auto rounded-md border border-slate-300 bg-white p-2.5 text-slate-950 shadow-sm ${isPortrait ? 'max-w-[310px]' : 'max-w-[440px]'}`}
              >
                <div className="flex items-center justify-between gap-2 border-b-2 border-slate-900 pb-1.5">
                  <div className="min-w-0">
                    <div className="text-xs font-black sm:text-sm">ŞAHİT NUMUNE KOLİSİ</div>
                    <div className="truncate text-[11px] font-semibold text-slate-700">
                      {t.pallet.name}{t.pallet.code?.trim() ? ` · ${t.pallet.code}` : ''}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <div className="rounded bg-slate-950 px-2 py-0.5 font-mono text-base font-black text-white">{t.slotCode}</div>
                    {qrMap[key] && <img src={qrMap[key]} alt={`${t.slotCode} QR`} className="h-10 w-10" />}
                  </div>
                </div>

                {groups.length === 0 ? (
                  <div className="py-4 text-center text-xs italic text-slate-500">Boş Koli Konumu</div>
                ) : (
                  <div className="mt-2 space-y-2">
                    {groups.map(group => {
                      const useTwoCols = group.items.length > 4;
                      return (
                        <div key={group.productName} className="space-y-1">
                          <div className="border-b border-slate-900 pb-0.5 text-[11px] font-extrabold leading-tight">
                            {group.productName}
                          </div>
                          <div className={useTwoCols ? 'grid grid-cols-2 gap-x-4 gap-y-0.5' : 'space-y-0.5'}>
                            {group.items.map(item => (
                              <div key={item.id} className="flex items-baseline justify-between gap-2 text-[11px] leading-tight">
                                <span className="truncate font-mono font-bold">{item.lotNumber}</span>
                                <span className="shrink-0 font-extrabold tabular-nums">{item.quantity.toLocaleString('tr-TR')}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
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
