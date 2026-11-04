import * as React from 'react';
import type { GkkItem } from '@/lib/data';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';

export function GkkLabelStatus({ status }: { status?: GkkItem['status'] }) {
  const Icon = status === 'Onaylandı' ? CheckCircle2 : status === 'Reddedildi' ? XCircle : status === 'Şartlı Kabul' ? AlertTriangle : null;
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: '1mm', maxWidth: '100%', verticalAlign: 'middle' }}>
    {Icon && <Icon aria-hidden="true" size="3.5mm" strokeWidth={2.5} style={{ flexShrink: 0 }} />}
    <span>{status || '—'}</span>
  </span>;
}

export function GkkSampleLabel({ item, width, height, quantity, date, description = '' }: {
  item: GkkItem; width: number; height: number; quantity: string; date: string; description?: string;
}) {
  const landscape = width > height;
  const fontSize = Math.max(9, Math.min(12, Math.min(width, height) / 7));
  const formatDate = (value?: string) => {
    if (!value) return '—';
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleDateString('tr-TR');
  };
  const materialQuantity = [item.quantityKg != null && `${item.quantityKg.toLocaleString('tr-TR')} kg`, item.quantityUnits != null && `${item.quantityUnits.toLocaleString('tr-TR')} adet`].filter(Boolean).join(' / ');
  const fields: [string, React.ReactNode][] = [
    ['Ürün', [item.product, item.productType].filter(Boolean).join(' · ')],
    ['Tedarikçi', item.supplier],
    ['Fatura No', item.invoiceNumber],
    ['Sevk Tarihi', formatDate(item.shipmentDate)],
    ['Kontrol Tarihi', formatDate(item.acceptanceDate)],
    ['Gelen Miktar', materialQuantity],
    ['Onay Durumu', <GkkLabelStatus status={item.status} />],
    ...(quantity.trim() ? [['Numune Adedi', quantity.trim()] as [string, string]] : []),
    ['Numune Tarihi', date ? date.split('-').reverse().join('.') : '—'],
  ];
  return <div data-gkk-sample-label className="printable-label" style={{
    width: width + 'mm', height: height + 'mm', boxSizing: 'border-box',
    padding: '3mm', border: '2px solid black', color: 'black', background: 'white',
    fontFamily: 'sans-serif', display: 'flex', flexDirection: 'column', fontSize, lineHeight: 1.15,
  }}>
    <header style={{ textAlign: 'center', fontWeight: 800, fontSize: fontSize + 3, borderBottom: '2px solid black', paddingBottom: '2mm' }}>GKK NUMUNE ETİKETİ</header>
    <div style={{ display: 'grid', gridTemplateColumns: landscape ? '1fr 1fr' : '1fr', gap: '1mm 2mm', padding: '1.5mm 0' }}>{fields.map(([label, value]) =>
      <div key={label} style={{ display: 'grid', gridTemplateColumns: '42% 1fr', gap: '1mm', minWidth: 0, overflowWrap: 'anywhere' }}><strong>{label}</strong><span>{value || '—'}</span></div>)}</div>
    {description.trim() && <div style={{ borderTop: '1px dotted black', padding: '1mm 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: Math.max(7, fontSize - Math.floor(description.length / 120)) }}><strong>Açıklama: </strong>{description.trim()}</div>}
    <div style={{ marginTop: 'auto', flexShrink: 0, border: '2px solid black', borderRadius: '2mm', padding: '1.5mm', textAlign: 'center' }}>
      <strong style={{ display: 'block', fontSize: fontSize - 1 }}>LOT NUMARASI</strong>
      <div style={{ fontSize: fontSize + 6, fontWeight: 800, overflowWrap: 'anywhere' }}>{item.rawMaterialLot}</div>
    </div>
  </div>;
}
