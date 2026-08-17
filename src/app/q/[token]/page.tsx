import { redirect } from 'next/navigation';

type ShortCupShipmentQrPageProps = {
  params: {
    token: string;
  };
};

export default function ShortCupShipmentQrPage({ params }: ShortCupShipmentQrPageProps) {
  const token = params.token.trim();

  if (!/^[a-zA-Z0-9-]{16,64}$/.test(token)) {
    redirect('/cup-ors-sevkiyat');
  }

  redirect(`/cup-ors-sevkiyat/qr/${encodeURIComponent(token)}`);
}
