"use client";

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type Criterion = { name: string; type?: string; min?: string; max?: string; unit?: string };
type Sample = { id: string; numuneNo: number; [key: string]: any };
type Props = {
  criteria: Criterion[];
  samples: Sample[];
  onChange: (id: string, name: string, value: string) => void;
  onRemove: (id: string) => void;
  isInvalid: (value: string | undefined, min: any, max: any, type?: string) => string;
};

export function GkkMobileMeasurements({ criteria, samples, onChange, onRemove, isInvalid }: Props) {
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const sample = samples.find(row => row.id === selectedId) || samples[0];
  return <section aria-label="Mobil numune ölçümleri" className="min-w-0 space-y-3 md:hidden">
    <div className="flex flex-wrap gap-2" role="group" aria-label="Numune seçimi">{samples.map(row => <Button key={row.id} type="button" variant={row.id === sample?.id ? 'default' : 'outline'} className="h-11 px-3 text-xs" aria-pressed={row.id === sample?.id} onClick={() => setSelectedId(row.id)}>Numune {row.numuneNo}</Button>)}</div>
    {sample ? <div key={sample.id} className="space-y-3 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Numune {sample.numuneNo}</h3><Button type="button" variant="ghost" className="h-11 text-xs text-destructive" aria-label={`Numune ${sample.numuneNo} sil`} onClick={() => onRemove(sample.id)}>Numuneyi Sil</Button></div>
      <div className="grid grid-cols-2 gap-3">{criteria.map((criterion, index) => {
        const id = `gkk-mobile-${sample.id}-${index}`;
        const invalid = isInvalid(sample[criterion.name], criterion.min, criterion.max, criterion.type) === 'out-of-tolerance';
        return <div key={index} className="min-w-0 space-y-1">
          <label htmlFor={criterion.type === 'boolean' ? undefined : id} className="block break-words text-xs font-semibold">{criterion.name}{criterion.unit && criterion.type !== 'boolean' ? ` (${criterion.unit})` : ''}</label>
          {criterion.type === 'boolean' ? <div role="group" aria-label={`${criterion.name} sonucu`} className="flex gap-1">{(['OK', 'RET'] as const).map(value => <Button key={value} type="button" aria-pressed={(sample[criterion.name] || 'OK') === value} variant={(sample[criterion.name] || 'OK') === value ? (value === 'RET' ? 'destructive' : 'default') : 'outline'} className="h-11 min-w-0 flex-1 px-1 text-xs" onClick={() => onChange(sample.id, criterion.name, value)}>{value}</Button>)}</div> : <>
            <p className="break-words text-[11px] text-muted-foreground">{criterion.min} – {criterion.max}</p>
            <Input id={id} inputMode="decimal" autoComplete="off" aria-invalid={invalid} value={sample[criterion.name] || ''} onChange={event => onChange(sample.id, criterion.name, event.target.value)} className={cn('h-11 min-w-0 text-base', invalid && 'border-rose-500 bg-rose-50 text-rose-700')} />
          </>}
        </div>;
      })}</div>
      <div className="space-y-1"><label htmlFor={`gkk-mobile-note-${sample.id}`} className="text-xs font-semibold">Açıklama / Notlar</label><Input id={`gkk-mobile-note-${sample.id}`} value={sample.notlar || ''} onChange={event => onChange(sample.id, 'notlar', event.target.value)} className="h-11 text-base" /></div>
    </div> : <p className="py-3 text-center text-sm text-muted-foreground">Numune satırı ekleyin.</p>}
  </section>;
}
