import * as React from 'react';
import type { GkkItem } from '@/lib/data';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';

export function GkkLabelStatus({ status }: { status?: GkkItem['status'] }) {
  const Icon = status === 'Onaylandı' ? CheckCircle2 : status === 'Reddedildi' ? XCircle : status === 'Şartlı Kabul' ? AlertTriangle : null;
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: '1.2mm', maxWidth: '100%', verticalAlign: 'middle', fontWeight: 700 }}>
    {Icon && <Icon aria-hidden="true" size="3.4mm" strokeWidth={2.5} style={{ flexShrink: 0 }} />}
    <span>{status || '—'}</span>
  </span>;
}

export function GkkSampleLabel({ item, width, height, quantity, date, description = '' }: {
  item: GkkItem; width: number; height: number; quantity: string; date: string; description?: string;
}) {
  const landscape = width > height;
  const minDim = Math.min(width, height);
  const fontSize = Math.max(8.2, Math.min(10.5, minDim / 7.5));
  const formatDate = (value?: string) => {
    if (!value) return '—';
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleDateString('tr-TR');
  };
  const materialQuantity = [
    item.quantityKg != null && `${item.quantityKg.toLocaleString('tr-TR')} kg`,
    item.quantityUnits != null && `${item.quantityUnits.toLocaleString('tr-TR')} adet`,
  ].filter(Boolean).join(' / ');

  const fields: [string, React.ReactNode][] = [
    ['Ürün', [item.product, item.productType].filter(Boolean).join(' · ')],
    ['Tedarikçi', item.supplier],
    ['Fatura No', item.invoiceNumber],
    ['Sevk Tarihi', formatDate(item.shipmentDate)],
    ['Kontrol Tarihi', formatDate(item.acceptanceDate)],
    ['Gelen Miktar', materialQuantity],
    ['Onay Durumu', <GkkLabelStatus key="status" status={item.status} />],
    ...(quantity.trim() ? [['Numune Adedi', quantity.trim()] as [string, string]] : []),
    ['Numune Tarihi', date ? date.split('-').reverse().join('.') : '—'],
  ];

  // For landscape (e.g. 100x70), pair fields into 2 columns in a real HTML table so print CSS never collapses them
  const landscapeRows: Array<[[string, React.ReactNode], [string, React.ReactNode] | null]> = [];
  if (landscape) {
    for (let i = 0; i < fields.length; i += 2) {
      landscapeRows.push([fields[i], fields[i + 1] ?? null]);
    }
  }

  const labelCellStyle: React.CSSProperties = {
    fontWeight: 700,
    whiteSpace: 'nowrap',
    padding: landscape ? '0.75mm 1.8mm 0.75mm 0' : '0.9mm 2.2mm 0.9mm 0',
    borderBottom: '0.25mm solid #d1d5db',
    verticalAlign: 'top',
    color: '#111827',
    width: landscape ? '19%' : '35%',
  };

  const valueCellStyle: React.CSSProperties = {
    fontWeight: 500,
    padding: landscape ? '0.75mm 2mm 0.75mm 0' : '0.9mm 0',
    borderBottom: '0.25mm solid #d1d5db',
    verticalAlign: 'top',
    overflowWrap: 'anywhere',
    color: '#000000',
  };

  return (
    <div
      data-gkk-sample-label=""
      className="printable-label gkk-sample-label"
      style={{
        width: `${width}mm`,
        height: `${height}mm`,
        boxSizing: 'border-box',
        padding: '2.5mm',
        border: '1.8px solid #000000',
        borderRadius: '1.5mm',
        color: '#000000',
        background: '#ffffff',
        fontFamily: 'Arial, Helvetica, sans-serif',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        fontSize: `${fontSize}pt`,
        lineHeight: 1.18,
        overflow: 'hidden',
      }}
    >
      <div className="gkk-sample-top" style={{ display: 'flex', flexDirection: 'column', gap: '1.4mm', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <header
          style={{
            textAlign: 'center',
            fontWeight: 800,
            fontSize: `${fontSize + 2.4}pt`,
            letterSpacing: '0.4px',
            borderBottom: '1.6px solid #000000',
            paddingBottom: '1.3mm',
            flexShrink: 0,
          }}
        >
          GKK NUMUNE ETİKETİ
        </header>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'inherit', lineHeight: 1.2, flexShrink: 0 }}>
          <tbody>
            {landscape
              ? landscapeRows.map(([left, right]) => (
                  <tr key={left[0]}>
                    <td style={labelCellStyle}>{left[0]}:</td>
                    <td style={{ ...valueCellStyle, width: '31%' }}>{left[1] || '—'}</td>
                    {right ? (
                      <>
                        <td style={{ ...labelCellStyle, paddingLeft: '1.8mm', borderLeft: '0.25mm solid #d1d5db' }}>{right[0]}:</td>
                        <td style={{ ...valueCellStyle, width: '31%', paddingRight: 0 }}>{right[1] || '—'}</td>
                      </>
                    ) : (
                      <td colSpan={2} style={{ ...valueCellStyle, paddingRight: 0 }} />
                    )}
                  </tr>
                ))
              : fields.map(([label, value]) => (
                  <tr key={label}>
                    <td style={labelCellStyle}>{label}:</td>
                    <td style={valueCellStyle}>{value || '—'}</td>
                  </tr>
                ))}
          </tbody>
        </table>

        {description.trim() && (
          <div
            style={{
              marginTop: '0.5mm',
              padding: '1mm 1.6mm',
              background: '#f8fafc',
              border: '0.35mm solid #94a3b8',
              borderRadius: '1.2mm',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
              fontSize: `${Math.max(6.2, fontSize - 1.8 - Math.floor(description.length / 140))}pt`,
              lineHeight: 1.18,
              flex: 1,
              minHeight: 0,
              overflow: 'hidden',
            }}
          >
            <strong>Açıklama: </strong>
            {description.trim()}
          </div>
        )}
      </div>

      <div
        className="gkk-sample-lot"
        style={{
          marginTop: '1.4mm',
          flexShrink: 0,
          border: '1.8px solid #000000',
          borderRadius: '1.8mm',
          padding: '1.2mm 2mm',
          textAlign: 'center',
          background: '#ffffff',
        }}
      >
        <div style={{ fontWeight: 700, fontSize: `${Math.max(7, fontSize - 1.2)}pt`, letterSpacing: '0.5px', color: '#374151' }}>
          LOT NUMARASI
        </div>
        <div style={{ fontSize: `${fontSize + 5.2}pt`, fontWeight: 800, letterSpacing: '0.5px', lineHeight: 1.12, overflowWrap: 'anywhere' }}>
          {item.rawMaterialLot || '—'}
        </div>
      </div>
    </div>
  );
}
