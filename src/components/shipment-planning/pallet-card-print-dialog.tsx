"use client";

import * as React from 'react';
import QRCode from 'qrcode';
import { createPortal } from 'react-dom';
import { Loader2, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { Shipment, ShipmentPallet } from '@/lib/data';
import { fitPalletCardLots, palletCardInPagePrintCss } from '@/lib/pallet-card-print';
import { PalletIntroductionCard } from './pallet-introduction-card';

export type PalletCardPrintTarget = { shipment: Shipment; pallets: readonly ShipmentPallet[]; marking: string };

function loadPrintImage(url: string) {
  return new Promise<void>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('QR görseli yüklenemedi.'));
    image.src = url;
  });
}

export function PalletCardPrintDialog({ target, onClose }: { target: PalletCardPrintTarget | null; onClose: () => void }) {
  const [prepared, setPrepared] = React.useState<{ target: PalletCardPrintTarget; urls: string[] } | null>(null);
  const [failed, setFailed] = React.useState<PalletCardPrintTarget | null>(null);
  const printRoot = React.useRef<HTMLDivElement>(null);
  const ready = target !== null && prepared?.target === target;
  React.useEffect(() => {
    if (!target) return;
    let active = true;
    const prepare = async () => {
      const urls: string[] = [];
      for (const pallet of target.pallets) {
        if (!active) return;
        const url = `${window.location.origin}/shipments/pallet/${encodeURIComponent(target.shipment.id)}/${encodeURIComponent(pallet.id)}?t=${encodeURIComponent(pallet.qrToken)}`;
        const dataUrl = await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 2, width: 1000 });
        await loadPrintImage(dataUrl);
        urls.push(dataUrl);
      }
      if (active) setPrepared({ target, urls });
    };
    void prepare().catch(() => { if (active) setFailed(target); });
    return () => { active = false; };
  }, [target]);
  React.useEffect(() => {
    if (!ready) return;
    const fit = () => { if (printRoot.current) fitPalletCardLots(printRoot.current); };
    document.body.classList.add('pallet-card-printing');
    window.addEventListener('beforeprint', fit);
    return () => {
      window.removeEventListener('beforeprint', fit);
      document.body.classList.remove('pallet-card-printing');
    };
  }, [ready]);

  if (!target) return null;
  const cards = ready && prepared ? target.pallets.map((pallet, index) => (
    <section key={pallet.id} className="pallet-card-page">
      <PalletIntroductionCard shipment={target.shipment} pallet={pallet} qrDataUrl={prepared.urls[index]} marking={target.marking} />
    </section>
  )) : null;
  const print = () => {
    const root = printRoot.current;
    if (!root) return;
    fitPalletCardLots(root);
    window.print();
  };
  return <>
    <style>{palletCardInPagePrintCss}</style>
    {cards && createPortal(<div ref={printRoot} className="pallet-card-print-root" aria-hidden="true">{cards}</div>, document.body)}
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="flex max-h-[88dvh] w-[calc(100%_-_1.5rem)] max-w-3xl flex-col p-3 sm:p-6">
        <DialogHeader>
          <DialogTitle>{target.pallets.length === 1 ? 'Palet Tanıtım Kartı' : 'Palet Tanıtım Kartları'}</DialogTitle>
          <DialogDescription>Önizleme hazır olduğunda Yazdır’a dokun.</DialogDescription>
        </DialogHeader>
        <div className="pallet-card-preview min-h-0 space-y-3 overflow-auto">
          {cards || (failed === target
            ? <p role="alert" className="p-4 text-sm text-destructive">Kart hazırlanamadı. Kapatıp yeniden deneyin.</p>
            : <div role="status" className="flex items-center justify-center gap-2 p-6 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Kart hazırlanıyor…</div>)}
        </div>
        <DialogFooter className="flex-row justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Kapat</Button>
          <Button disabled={!ready} onClick={print}><Printer className="mr-2 h-4 w-4" />Yazdır</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
