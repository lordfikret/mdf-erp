import type { CupShipment } from '@/lib/store';

type CupShipmentQrLabelProps = {
  shipment: CupShipment;
  qrDataUrl: string;
};

export function CupShipmentQrLabel({ shipment, qrDataUrl }: CupShipmentQrLabelProps) {
  return (
    <div className="mx-auto w-[360px] rounded-2xl border-2 border-slate-900 bg-white p-5 text-slate-950 shadow-sm">
      <div className="border-b-2 border-slate-900 pb-3 text-center">
        <p className="text-xs font-bold tracking-[0.2em]">MEDEF</p>
        <h2 className="text-lg font-black">CUP-ÖRS SEVKİYAT ONAYI</h2>
      </div>
      <div className="flex justify-center py-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qrDataUrl} alt="Sevkiyat onay QR kodu" className="h-52 w-52" />
      </div>
      <dl className="grid grid-cols-[90px_1fr] gap-x-3 gap-y-1 border-t border-slate-300 pt-3 text-sm">
        <dt className="font-semibold text-slate-600">Ürün</dt>
        <dd className="font-bold">{shipment.productName}</dd>
        <dt className="font-semibold text-slate-600">Lot</dt>
        <dd className="font-bold">{shipment.lotNumber}</dd>
        <dt className="font-semibold text-slate-600">Miktar</dt>
        <dd className="font-bold">{shipment.quantity.toLocaleString('tr-TR')} kg</dd>
        <dt className="font-semibold text-slate-600">Kayıt</dt>
        <dd className="break-all font-mono text-[11px]">{shipment.id}</dd>
      </dl>
      <p className="mt-4 text-center text-xs font-semibold text-slate-600">
        ERP &gt; QR Tara ekranından okutun
      </p>
    </div>
  );
}
