import type { ReactNode } from 'react';
import type { GkkItem } from '@/lib/data';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

export function GkkMobileRecord({ item, actions }: { item: GkkItem; actions?: ReactNode }) {
  const quantity = [item.quantityKg != null && `${item.quantityKg} kg`, item.quantityUnits != null && `${item.quantityUnits.toLocaleString('tr-TR')} adet`].filter(Boolean).join(' / ') || '—';
  return <article aria-label={`${item.product} · ${item.rawMaterialLot}`} className="min-w-0 rounded-xl border bg-card p-3">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0"><h2 className="break-words text-sm font-semibold">{item.product}</h2><p className="mt-0.5 break-words text-xs text-muted-foreground">{[item.productType, item.supplier].filter(Boolean).join(' · ')}</p></div>
      {actions}
    </div>
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
      <span className="break-all font-mono text-sm font-semibold">{item.rawMaterialLot || '—'}</span>
      <Badge className={cn('shrink-0', { 'bg-green-600 text-white': item.status === 'Onaylandı', 'bg-yellow-500 text-black': item.status === 'Şartlı Kabul', 'bg-red-600 text-white': item.status === 'Reddedildi' })}>{item.status}</Badge>
    </div>
    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t pt-2 text-xs">
      {[['Kabul Tarihi', format(new Date(item.acceptanceDate), 'dd.MM.yyyy')], ['Miktar', quantity], ['Fatura No', item.invoiceNumber || '—'], ['Oluşturan', item.createdBy || '—']].map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-muted-foreground">{label}</dt><dd className="mt-0.5 break-words font-medium">{value}</dd></div>)}
    </dl>
    {item.description && <details className="mt-3 border-t pt-2 text-xs"><summary className="cursor-pointer py-2 font-medium">Açıklama</summary><p className="whitespace-pre-wrap break-words pb-1 leading-5">{item.description}</p></details>}
  </article>;
}
