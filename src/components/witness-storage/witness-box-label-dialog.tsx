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

type LabelFormat = 'thermal-100x70' | 'thermal-100x100' | 'a4-4up';

const formatTrDate = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('tr-TR');
};

function WitnessBoxLabelCard({
  target,
  qrDataUrl,
  compact,
}: {
  target: WitnessBoxLabelTarget;
  qrDataUrl?: string;
  compact: boolean;
}) {
  const totalQty = getSlotQuantity(target.items);
  const printDate = new Date().toLocaleDateString('tr-TR');
  const earliestExpiry = target.items
    .map(i => i.expiresAt)
    .filter((v): v is string => Boolean(v))
    .sort()[0];

  return (
    <div className={`wbl-card ${compact ? 'wbl-compact' : ''}`}>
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
        <span>Toplam: <strong>{totalQty.toLocaleString('tr-TR')}</strong> adet</span>
        <span>Son Saklama: <strong>{formatTrDate(earliestExpiry)}</strong></span>
      </div>

      <table className="wbl-table">
        <thead>
          <tr>
            <th>Lot No</th>
            <th>Ürün / Kaynak</th>
            <th className="wbl-r">Adet</th>
            <th className="wbl-r">Tarih</th>
          </tr>
        </thead>
        <tbody>
          {target.items.length === 0 ? (
            <tr>
              <td colSpan={4} className="wbl-empty">Boş Koli Konumu</td>
            </tr>
          ) : (
            target.items.map(item => (
              <tr key={item.id}>
                <td className="wbl-mono">
                  {item.lotNumber}
                  {item.sourceKey?.startsWith('gkk:') ? ' [GKK]' : ''}
                </td>
                <td>
                  <div className="wbl-prod">{item.productName || '—'}</div>
                  <div className="wbl-sub">
                    {item.workOrderNumber ? `${item.workOrderNumber} · ` : ''}
                    {item.customerName || '—'}
                  </div>
                </td>
                <td className="wbl-r wbl-bold">{item.quantity.toLocaleString('tr-TR')}</td>
                <td className="wbl-r wbl-date">
                  <div>{formatTrDate(item.placedAt)}</div>
                  {item.expiresAt && <div className="wbl-exp">{formatTrDate(item.expiresAt)}</div>}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <div className="wbl-footer">
        <span>YETKİSİZ AÇILAMAZ · ŞAHİT NUMUNE</span>
        <span>Basım: {printDate}</span>
      </div>
    </div>
  );
}

const buildPrintCss = (format: LabelFormat) => {
  const pageRule =
    format === 'thermal-100x70'
      ? '@page { size: 100mm 70mm; margin: 2mm; }'
      : format === 'thermal-100x100'
        ? '@page { size: 100mm 100mm; margin: 2.5mm; }'
        : '@page { size: A4 portrait; margin: 8mm; }';

  const layoutRule =
    format === 'a4-4up'
      ? `
        .wbl-sheet { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; page-break-after: always; break-after: page; }
        .wbl-sheet:last-child { page-break-after: auto; break-after: auto; }
        .wbl-card { min-height: 128mm; }
      `
      : `
        .wbl-page { page-break-after: always; break-after: page; width: 100%; }
        .wbl-page:last-child { page-break-after: auto; break-after: auto; }
        .wbl-card { width: 100%; min-height: ${format === 'thermal-100x70' ? '64mm' : '93mm'}; }
      `;

  return `
    ${pageRule}
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; }
    ${layoutRule}
    .wbl-card {
      border: 1.6px solid #000;
      border-radius: 3px;
      padding: 2.8mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 2mm;
      background: #fff;
    }
    .wbl-header { display: flex; align-items: center; justify-content: space-between; gap: 2mm; border-bottom: 1.4px solid #000; padding-bottom: 1.8mm; }
    .wbl-company { font-size: 6.8pt; font-weight: 800; letter-spacing: 0.14em; color: #222; }
    .wbl-title { font-size: 10pt; font-weight: 900; line-height: 1.1; margin-top: 0.5mm; }
    .wbl-pallet { font-size: 7.8pt; font-weight: 700; margin-top: 0.5mm; color: #111; }
    .wbl-right-head { display: flex; align-items: center; gap: 2mm; }
    .wbl-slot-badge { background: #000; color: #fff; font-family: monospace; font-size: 15pt; font-weight: 900; padding: 1.5mm 3mm; border-radius: 2.5px; line-height: 1; }
    .wbl-qr { width: 14mm; height: 14mm; display: block; }
    .wbl-compact .wbl-qr { width: 11.5mm; height: 11.5mm; }
    .wbl-compact .wbl-slot-badge { font-size: 13pt; padding: 1.2mm 2.4mm; }
    .wbl-meta-bar { display: flex; justify-content: space-between; gap: 2mm; background: #f1f5f9; border: 1px solid #000; padding: 1mm 2mm; font-size: 7.2pt; }
    .wbl-table { width: 100%; border-collapse: collapse; flex: 1; }
    .wbl-table th, .wbl-table td { border: 1px solid #000; padding: 1mm 1.4mm; text-align: left; vertical-align: top; font-size: 7.2pt; line-height: 1.15; }
    .wbl-compact .wbl-table th, .wbl-compact .wbl-table td { padding: 0.75mm 1.1mm; font-size: 6.6pt; }
    .wbl-table th { background: #e2e8f0; font-weight: 800; }
    .wbl-mono { font-family: monospace; font-weight: 800; white-space: nowrap; }
    .wbl-prod { font-weight: 700; }
    .wbl-sub { font-size: 6pt; color: #333; margin-top: 0.3mm; }
    .wbl-r { text-align: right !important; white-space: nowrap; }
    .wbl-bold { font-weight: 800; }
    .wbl-date { font-size: 6.2pt; }
    .wbl-exp { font-weight: 700; }
    .wbl-empty { text-align: center !important; padding: 4mm !important; font-style: italic; color: #555; }
    .wbl-footer { display: flex; justify-content: space-between; border-top: 1px solid #000; padding-top: 1mm; font-size: 6.2pt; font-weight: 700; color: #222; }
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
        const payload = `SHN|${t.pallet.code?.trim() || t.pallet.name}|${t.slotCode}`;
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
    const compact = format === 'thermal-100x70';
    let markup = '';

    if (format === 'a4-4up') {
      const sheets: WitnessBoxLabelTarget[][] = [];
      for (let i = 0; i < targets.length; i += 4) {
        sheets.push(targets.slice(i, i + 4));
      }
      markup = renderToStaticMarkup(
        <>
          {sheets.map((sheet, idx) => (
            <div key={idx} className="wbl-sheet">
              {sheet.map(t => (
                <WitnessBoxLabelCard
                  key={`${t.pallet.id}:${t.slotCode}`}
                  target={t}
                  qrDataUrl={qrMap[`${t.pallet.id}:${t.slotCode}`]}
                  compact={false}
                />
              ))}
            </div>
          ))}
        </>
      );
    } else {
      markup = renderToStaticMarkup(
        <>
          {targets.map(t => (
            <div key={`${t.pallet.id}:${t.slotCode}`} className="wbl-page">
              <WitnessBoxLabelCard
                target={t}
                qrDataUrl={qrMap[`${t.pallet.id}:${t.slotCode}`]}
                compact={compact}
              />
            </div>
          ))}
        </>
      );
    }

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

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Etiket Boyutu:</span>
            <Select value={format} onValueChange={v => setFormat(v as LabelFormat)}>
              <SelectTrigger className="h-8 w-[220px] bg-background text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="thermal-100x70">100 × 70 mm (Termal / TSC)</SelectItem>
                <SelectItem value="thermal-100x100">100 × 100 mm (Büyük Termal)</SelectItem>
                <SelectItem value="a4-4up">A4 (Sayfada 4 Etiket)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Badge variant="secondary" className="text-xs">QR Kodlu · Baskıya Hazır</Badge>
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
              <div key={key} className="mx-auto max-w-[460px] rounded-md border-2 border-slate-900 bg-white p-3 text-slate-950 shadow-sm">
                <div className="flex items-center justify-between gap-2 border-b-2 border-slate-900 pb-2">
                  <div>
                    <div className="text-[10px] font-extrabold tracking-widest text-slate-600">MEDEF DEFENCE</div>
                    <div className="text-sm font-black">ŞAHİT NUMUNE KOLİSİ</div>
                    <div className="text-xs font-semibold text-slate-700">
                      {t.pallet.name}{t.pallet.code?.trim() ? ` · ${t.pallet.code}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="rounded bg-slate-950 px-2.5 py-1 font-mono text-lg font-black text-white">{t.slotCode}</div>
                    {qrMap[key] && <img src={qrMap[key]} alt={`${t.slotCode} QR`} className="h-12 w-12" />}
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between rounded border border-slate-900 bg-slate-100 px-2 py-1 text-[11px]">
                  <span><strong>{t.items.length}</strong> Lot</span>
                  <span>Toplam: <strong>{totalQty.toLocaleString('tr-TR')}</strong> adet</span>
                  <span>Son Saklama: <strong>{formatTrDate(earliestExpiry)}</strong></span>
                </div>

                <table className="mt-2 w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-200">
                      <th className="border border-slate-900 px-1.5 py-1 text-left">Lot No</th>
                      <th className="border border-slate-900 px-1.5 py-1 text-left">Ürün / Kaynak</th>
                      <th className="border border-slate-900 px-1.5 py-1 text-right">Adet</th>
                      <th className="border border-slate-900 px-1.5 py-1 text-right">Tarih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.items.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="border border-slate-900 px-2 py-3 text-center italic text-slate-500">Boş Koli Konumu</td>
                      </tr>
                    ) : (
                      t.items.map(item => (
                        <tr key={item.id}>
                          <td className="whitespace-nowrap border border-slate-900 px-1.5 py-1 font-mono font-bold">
                            {item.lotNumber}{item.sourceKey?.startsWith('gkk:') ? ' [GKK]' : ''}
                          </td>
                          <td className="border border-slate-900 px-1.5 py-1">
                            <div className="font-semibold">{item.productName || '—'}</div>
                            <div className="text-[10px] text-slate-600">
                              {item.workOrderNumber ? `${item.workOrderNumber} · ` : ''}{item.customerName || '—'}
                            </div>
                          </td>
                          <td className="whitespace-nowrap border border-slate-900 px-1.5 py-1 text-right font-bold tabular-nums">
                            {item.quantity.toLocaleString('tr-TR')}
                          </td>
                          <td className="whitespace-nowrap border border-slate-900 px-1.5 py-1 text-right text-[10px] tabular-nums">
                            <div>{formatTrDate(item.placedAt)}</div>
                            {item.expiresAt && <div className="font-bold">{formatTrDate(item.expiresAt)}</div>}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                <div className="mt-2 flex items-center justify-between border-t border-slate-900 pt-1 text-[9px] font-bold text-slate-700">
                  <span>YETKİSİZ AÇILAMAZ · ŞAHİT NUMUNE</span>
                  <span>Basım: {new Date().toLocaleDateString('tr-TR')}</span>
                </div>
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
