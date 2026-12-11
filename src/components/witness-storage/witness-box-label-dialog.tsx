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

function getDensityClass(count: number, format: LabelFormat) {
  if (format === 'thermal-100x70') {
    if (count > 16) return 'wbl-dense-xs';
    if (count > 10) return 'wbl-dense-sm';
    return 'wbl-dense-md';
  }
  if (count > 24) return 'wbl-dense-xs';
  if (count > 15) return 'wbl-dense-sm';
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
  const density = getDensityClass(target.items.length, format);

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
      gap: 1.2mm;
      background: #fff;
      overflow: hidden;
    }
    .wbl-header { display: flex; align-items: center; justify-content: space-between; gap: 1.6mm; border-bottom: 1.2px solid #000; padding-bottom: 1mm; flex-shrink: 0; }
    .wbl-brand { min-width: 0; }
    .wbl-title { font-size: ${isPortrait ? '8.2pt' : '9.2pt'}; font-weight: 900; line-height: 1.05; }
    .wbl-pallet { font-size: ${isPortrait ? '6.6pt' : '7.2pt'}; font-weight: 700; margin-top: 0.4mm; color: #111; }
    .wbl-right-head { display: flex; align-items: center; gap: 1.4mm; flex-shrink: 0; }
    .wbl-slot-badge { background: #000; color: #fff; font-family: monospace; font-size: ${isPortrait ? '11pt' : '12.5pt'}; font-weight: 900; padding: 0.9mm 2mm; border-radius: 2px; line-height: 1; }
    .wbl-qr { width: ${isPortrait ? '9.5mm' : '10mm'}; height: ${isPortrait ? '9.5mm' : '10mm'}; display: block; }
    .wbl-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    .wbl-col-lot { width: ${isPortrait ? '25%' : '20%'}; }
    .wbl-col-prod { width: ${isPortrait ? '59%' : '68%'}; }
    .wbl-col-qty { width: ${isPortrait ? '16%' : '12%'}; }
    .wbl-table th {
      border: 0;
      border-bottom: 0.9px solid #000;
      padding: 0.4mm 0.8mm 0.6mm;
      text-align: left;
      font-weight: 800;
      font-size: 6.4pt;
      line-height: 1.1;
      white-space: nowrap;
    }
    .wbl-table td {
      border: 0;
      padding: 0.55mm 0.8mm;
      text-align: left;
      vertical-align: middle;
      font-size: 6.6pt;
      line-height: 1.12;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .wbl-dense-sm .wbl-table td { padding: 0.35mm 0.8mm; font-size: 5.9pt; line-height: 1.08; }
    .wbl-dense-sm .wbl-mono { font-size: 5.5pt !important; }
    .wbl-dense-xs .wbl-header { padding-bottom: 0.7mm; }
    .wbl-dense-xs .wbl-qr { width: 8.5mm; height: 8.5mm; }
    .wbl-dense-xs .wbl-table th { padding: 0.25mm 0.6mm 0.45mm; font-size: 5.5pt; }
    .wbl-dense-xs .wbl-table td { padding: 0.2mm 0.6mm; font-size: 5.2pt; line-height: 1.04; }
    .wbl-dense-xs .wbl-mono { font-size: 4.9pt !important; }
    .wbl-mono { font-family: monospace; font-weight: 700; font-size: 6pt; }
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
          <Badge variant="secondary" className="text-xs">Termal Baskı İçin Optimize</Badge>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-lg border bg-slate-100/80 p-3 dark:bg-slate-950/60">
          {targets.map(t => {
            const key = `${t.pallet.id}:${t.slotCode}`;
            const denseXs = (isPortrait && t.items.length > 24) || (!isPortrait && t.items.length > 16);
            const denseSm = !denseXs && ((isPortrait && t.items.length > 15) || (!isPortrait && t.items.length > 10));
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

                <table className={`mt-1.5 w-full table-fixed border-collapse ${denseXs ? 'text-[8.5px]' : denseSm ? 'text-[9.5px]' : 'text-[10.5px]'}`}>
                  <thead>
                    <tr className="border-b border-slate-900">
                      <th className={`px-1 py-0.5 text-left font-bold ${isPortrait ? 'w-[25%]' : 'w-[20%]'}`}>Lot</th>
                      <th className={`px-1 py-0.5 text-left font-bold ${isPortrait ? 'w-[59%]' : 'w-[68%]'}`}>Ürün Adı</th>
                      <th className={`px-1 py-0.5 text-right font-bold ${isPortrait ? 'w-[16%]' : 'w-[12%]'}`}>Adet</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.items.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-2 py-3 text-center italic text-slate-500">Boş Koli Konumu</td>
                      </tr>
                    ) : (
                      t.items.map(item => (
                        <tr key={item.id}>
                          <td className={`truncate px-1 font-mono font-bold ${denseXs ? 'py-0 text-[8px]' : denseSm ? 'py-[1px] text-[9px]' : 'py-0.5 text-[9.5px]'}`}>
                            {item.lotNumber}
                          </td>
                          <td className={`truncate px-1 font-medium ${denseXs ? 'py-0' : denseSm ? 'py-[1px]' : 'py-0.5'}`}>
                            {item.productName || '—'}
                          </td>
                          <td className={`whitespace-nowrap px-1 text-right font-bold tabular-nums ${denseXs ? 'py-0' : denseSm ? 'py-[1px]' : 'py-0.5'}`}>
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
