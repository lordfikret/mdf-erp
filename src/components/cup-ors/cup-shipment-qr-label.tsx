import type { CupShipment } from '@/lib/store';

type CupShipmentQrLabelProps = {
  shipment: CupShipment;
  qrDataUrl: string;
};

export function CupShipmentQrLabel({ shipment, qrDataUrl }: CupShipmentQrLabelProps) {
  return (
    <div className="cup-shipment-qr-label mx-auto w-[400px] max-w-full rounded-2xl border-2 border-slate-900 bg-white p-3 text-slate-950 shadow-sm">
      <div className="cup-shipment-qr-code flex justify-center pb-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qrDataUrl} alt="Sevkiyat onay QR kodu" className="h-[368px] w-[368px] max-w-full" />
      </div>
      <dl className="cup-shipment-qr-details grid grid-cols-[80px_1fr] gap-x-3 gap-y-1.5 border-t-2 border-slate-900 pt-3 text-base">
        <dt className="font-semibold text-slate-600">Ürün</dt>
        <dd className="font-bold">{shipment.productName}</dd>
        <dt className="font-semibold text-slate-600">Lot</dt>
        <dd className="font-bold">{shipment.lotNumber}</dd>
        <dt className="font-semibold text-slate-600">Miktar</dt>
        <dd className="font-bold">{shipment.quantity.toLocaleString('tr-TR')} kg</dd>
      </dl>
    </div>
  );
}
