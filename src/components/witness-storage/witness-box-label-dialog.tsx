"use client"

import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import QRCode from 'qrcode';
import { Printer } from 'lucide-react';
import {
  getSlotQuantity,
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

const formatTrDate = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('tr-TR');
};

function WitnessBoxLabelCard({
  target,
  qrDataUrl,
  format,
}: {
  target: WitnessBoxLabelTarget;
  qrDataUrl?: string;
  format: LabelFormat;
}) {
  const totalQty = getSlotQuantity(target.items);
  const earliestExpiry = target.items
    .map(i => i.expiresAt)
    .filter((v): v is string => Boolean(v))
    .sort()[0];

  return (
    <div className={`wbl-card ${format === 'thermal-70x100' ? 'wbl-portrait' : 'wbl-landscape'}`}>
      <div className="wbl-header">
        <div className="wbl-brand">
          <div className="wbl-company">MEDEF DEFENCE</div>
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

      <div className="wbl-meta-bar">
        <span><strong>{target.items.length}</strong> Lot</span>
        <span>Toplam: <strong>{totalQty.toLocaleString('tr-TR')}</strong> ad</span>
        <span>Saklama: <strong>{formatTrDate(earliestExpiry)}</strong></span>
      </div>

      <table className="wbl-table">
        <thead>
          <tr>
            <th className="wbl-col-lot">Lot</th>
            <th className="wbl-col-prod">Ürün Adı</th>
            <th className="wbl-col-qty wbl-r">Adet</th>
          </tr>
        </thead>
        <tbody>
          {target.items.length === 0 ? (
            <tr>
              <td colSpan={3} className="wbl-empty">Boş Koli Konumu</td>
            </tr>
          ) : (
            target.items.map(item => (
              <tr key={item.id}>
                <td className="wbl-mono">{item.lotNumber}</td>
                <td className="wbl-prod">{item.productName || '—'}</td>
                <td className="wbl-r wbl-bold">{item.quantity.toLocaleString('tr-TR')}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

const buildPrintCss = (format: LabelFormat) => {
  const isPortrait = format === 'thermal-70x100';
  const pageRule = isPortrait
    ? '@page { size: 70mm 100mm; margin: 2mm; }'
    : '@page { size: 100mm 70mm; margin: 2mm; }';

  return `
    ${pageRule}
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; }
    .wbl-page { page-break-after: always; break-after: page; width: 100%; }
    .wbl-page:last-child { page-break-after: auto; break-after: auto; }
    .wbl-card {
      width: 100%;
      min-height: ${isPortrait ? '94mm' : '64mm'};
      border: 1.5px solid #000;
      border-radius: 2.5px;
      padding: ${isPortrait ? '2.2mm' : '2.4mm'};
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      gap: 1.6mm;
      background: #fff;
    }
    .wbl-header { display: flex; align-items: center; justify-content: space-between; gap: 1.8mm; border-bottom: 1.3px solid #000; padding-bottom: 1.4mm; }
    .wbl-company { font-size: ${isPortrait ? '6pt' : '6.6pt'}; font-weight: 800; letter-spacing: 0.12em; color: #222; }
    .wbl-title { font-size: ${isPortrait ? '8.5pt' : '9.5pt'}; font-weight: 900; line-height: 1.1; margin-top: 0.4mm; }
    .wbl-pallet { font-size: ${isPortrait ? '6.8pt' : '7.4pt'}; font-weight: 700; margin-top: 0.4mm; color: #111; }
    .wbl-right-head { display: flex; align-items: center; gap: 1.5mm; shrink: 0; }
    .wbl-slot-badge { background: #000; color: #fff; font-family: monospace; font-size: ${isPortrait ? '11.5pt' : '13pt'}; font-weight: 900; padding: 1mm 2.2mm; border-radius: 2px; line-height: 1; }
    .wbl-qr { width: ${isPortrait ? '10.5mm' : '11.5mm'}; height: ${isPortrait ? '10.5mm' : '11.5mm'}; display: block; }
    .wbl-meta-bar { display: flex; justify-content: space-between; gap: 1.5mm; background: #f1f5f9; border: 1px solid #000; padding: 0.8mm 1.6mm; font-size: ${isPortrait ? '6.2pt' : '6.8pt'}; white-space: nowrap; }
    .wbl-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    .wbl-col-lot { width: ${isPortrait ? '25%' : '21%'}; }
    .wbl-col-prod { width: ${isPortrait ? '59%' : '66%'}; }
    .wbl-col-qty { width: ${isPortrait ? '16%' : '13%'}; }
    .wbl-table th, .wbl-table td {
      border: 1px solid #000;
      padding: 0.65mm 1.1mm;
      text-align: left;
      vertical-align: middle;
      font-size: ${isPortrait ? '6.2pt' : '6.7pt'};
      line-height: 1.15;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .wbl-table th { background: #e2e8f0; font-weight: 800; }
    .wbl-mono { font-family: monospace; font-weight: 700; font-size: ${isPortrait ? '5.8pt' : '6.2pt'} !important; }
    .wbl-prod { font-weight: 600; }
    .wbl-r { text-align: right !important; }
    .wbl-bold { font-weight: 800; }
    .wbl-empty { text-align: center !important; padding: 4mm !important; font-style: italic; color: #555; }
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
          <Badge variant="secondary" className="text-xs">QR Kodlu · Tek Satır Liste</Badge>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-lg border bg-slate-100/80 p-3 dark:bg-slate-950/60">
          {targets.map(t => {
            const key = `${t.pallet.id}:${t.slotCode}`;
            const totalQty = getSlotQuantity(t.items);
            const earliestExpiry = t.items
              .map(i => i.expiresAt)
              .filter((v): v is string => Boolean(v))
              .sort()[0];
            return (
              <div
                key={key}
                className={`mx-auto rounded-md border-2 border-slate-900 bg-white p-3 text-slate-950 shadow-sm ${isPortrait ? 'max-w-[330px]' : 'max-w-[460px]'}`}
              >
                <div className="flex items-center justify-between gap-2 border-b-2 border-slate-900 pb-2">
                  <div className="min-w-0">
                    <div className="text-[9px] font-extrabold tracking-widest text-slate-600">MEDEF DEFENCE</div>
                    <div className="text-xs font-black sm:text-sm">ŞAHİT NUMUNE KOLİSİ</div>
                    <div className="truncate text-[11px] font-semibold text-slate-700">
                      {t.pallet.name}{t.pallet.code?.trim() ? ` · ${t.pallet.code}` : ''}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <div className="rounded bg-slate-950 px-2 py-0.5 font-mono text-base font-black text-white">{t.slotCode}</div>
                    {qrMap[key] && <img src={qrMap[key]} alt={`${t.slotCode} QR`} className="h-11 w-11" />}
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 rounded border border-slate-900 bg-slate-100 px-2 py-1 text-[10px]">
                  <span><strong>{t.items.length}</strong> Lot</span>
                  <span>Toplam: <strong>{totalQty.toLocaleString('tr-TR')}</strong> ad</span>
                  <span>Saklama: <strong>{formatTrDate(earliestExpiry)}</strong></span>
                </div>

                <table className="mt-2 w-full table-fixed border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-slate-200">
                      <th className={`border border-slate-900 px-1.5 py-1 text-left ${isPortrait ? 'w-[26%]' : 'w-[21%]'}`}>Lot</th>
                      <th className={`border border-slate-900 px-1.5 py-1 text-left ${isPortrait ? 'w-[57%]' : 'w-[66%]'}`}>Ürün Adı</th>
                      <th className={`border border-slate-900 px-1.5 py-1 text-right ${isPortrait ? 'w-[17%]' : 'w-[13%]'}`}>Adet</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.items.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="border border-slate-900 px-2 py-3 text-center italic text-slate-500">Boş Koli Konumu</td>
                      </tr>
                    ) : (
                      t.items.map(item => (
                        <tr key={item.id}>
                          <td className="truncate border border-slate-900 px-1.5 py-1 font-mono text-[9.5px] font-bold">
                            {item.lotNumber}
                          </td>
                          <td className="truncate border border-slate-900 px-1.5 py-1 font-medium">
                            {item.productName || '—'}
                          </td>
                          <td className="whitespace-nowrap border border-slate-900 px-1.5 py-1 text-right font-bold tabular-nums">
                            {item.quantity.toLocaleString('tr-TR')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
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
