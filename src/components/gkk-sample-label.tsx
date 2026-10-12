import * as React from 'react';
import type { GkkItem } from '@/lib/data';

export function GkkSampleLabel({ item, width, height, quantity, date }: {
  item: GkkItem; width: number; height: number; quantity: string; date: string;
}) {
  const fontSize = Math.max(9, Math.min(13, Math.min(width, height) / 6));
  const fields = [
    ['Ürün', [item.product, item.productType].filter(Boolean).join(' · ')],
    ['Tedarikçi', item.supplier],
    ['Fatura No', item.invoiceNumber],
    ...(quantity.trim() ? [['Numune Adedi', quantity.trim()]] : []),
    ['Numune Tarihi', date ? date.split('-').reverse().join('.') : '—'],
  ];
  return <div data-gkk-sample-label className="printable-label" style={{
    width: width + 'mm', height: height + 'mm', boxSizing: 'border-box',
    padding: '3mm', border: '2px solid black', color: 'black', background: 'white',
    fontFamily: 'sans-serif', display: 'flex', flexDirection: 'column', fontSize,
  }}>
    <header style={{ textAlign: 'center', fontWeight: 800, fontSize: fontSize + 3, borderBottom: '2px solid black', paddingBottom: '2mm' }}>GKK NUMUNE ETİKETİ</header>
    <div style={{ display: 'grid', gap: '1.5mm', padding: '2mm 0' }}>{fields.map(([label, value]) =>
      <div key={label} style={{ display: 'grid', gridTemplateColumns: '32% 1fr', gap: '2mm', overflowWrap: 'anywhere' }}><strong>{label}</strong><span>{value || '—'}</span></div>)}</div>
    <div style={{ marginTop: 'auto', border: '2px solid black', borderRadius: '2mm', padding: '2mm', textAlign: 'center' }}>
      <strong style={{ display: 'block', fontSize: fontSize - 1 }}>LOT NUMARASI</strong>
      <div style={{ fontSize: fontSize + 6, fontWeight: 800, overflowWrap: 'anywhere' }}>{item.rawMaterialLot}</div>
    </div>
  </div>;
}
