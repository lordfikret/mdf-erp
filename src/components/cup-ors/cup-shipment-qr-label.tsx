import type { CupShipment } from '@/lib/store';

type CupShipmentQrLabelProps = {
  shipment: CupShipment;
  qrDataUrl: string;
};

export function CupShipmentQrLabel({ shipment, qrDataUrl }: CupShipmentQrLabelProps) {
  const operatorNote = shipment.operatorNotes?.trim();
  const noteLength = operatorNote?.length ?? 0;
  const noteDensity = noteLength > 240 ? 'very-long' : noteLength > 120 ? 'long' : 'normal';

  return (
    <div className={`cup-shipment-qr-label cup-shipment-qr-label--note-${noteDensity} mx-auto w-[400px] max-w-full rounded-2xl border-2 border-slate-900 bg-white p-2 text-slate-950 shadow-sm`}>
      <div className="cup-shipment-qr-code flex justify-center pb-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qrDataUrl} alt="Sevkiyat onay QR kodu" className="h-[384px] w-[384px] max-w-full" />
      </div>
      <dl className="cup-shipment-qr-details grid grid-cols-[72px_1fr] gap-x-3 gap-y-1 border-t-2 border-slate-900 pt-2 text-base">
        <dt className="font-semibold text-slate-600">Ürün</dt>
        <dd className="font-bold">{shipment.productName}</dd>
        <dt className="font-semibold text-slate-600">Lot</dt>
        <dd className="font-bold">{shipment.lotNumber}</dd>
        <dt className="font-semibold text-slate-600">Miktar</dt>
        <dd className="font-bold">{shipment.quantity.toLocaleString('tr-TR')} kg</dd>
        <dt className="font-semibold text-slate-600">Kalınlık</dt>
        <dd className="font-bold">{shipment.stripThickness ? `${String(shipment.stripThickness).replace('.', ',')} mm` : '—'}</dd>
        <dt className="font-semibold text-slate-600">Operatör</dt>
        <dd className="font-bold">{shipment.operatorName}</dd>
        {operatorNote && (
          <>
            <dt className="cup-shipment-qr-note-label col-span-2 mt-1 border-t border-slate-400 pt-1 text-xs font-semibold uppercase text-slate-600">Açıklama</dt>
            <dd className={`cup-shipment-qr-note-value col-span-2 whitespace-pre-wrap break-words font-semibold ${noteDensity === 'very-long' ? 'text-[10px] leading-3' : noteDensity === 'long' ? 'text-xs leading-4' : 'text-sm leading-5'}`}>{operatorNote}</dd>
          </>
        )}
      </dl>
    </div>
  );
}
