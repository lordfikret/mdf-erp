"use client";

import * as React from 'react';
import type { GkkProduct } from '@/lib/data';
import { useGkkProductGroups } from '@/hooks/use-gkk-product-groups';
import { ALL_GKK_PRODUCTS, UNGROUPED_GKK_PRODUCTS, filterGkkProducts, gkkProductGroupId } from '@/lib/gkk-product-groups';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Check, ChevronDown, Loader2, Search } from 'lucide-react';

export function GkkProductPicker({ products, value, onChange }: { products: GkkProduct[]; value: string; onChange: (name: string) => void }) {
  const [open, setOpen] = React.useState(false);
  const [group, setGroup] = React.useState(ALL_GKK_PRODUCTS);
  const [search, setSearch] = React.useState('');
  const { groups, loaded, error, reload } = useGkkProductGroups(open);
  const selected = products.find(product => product.name === value);
  const visible = filterGkkProducts(products, groups, group, search);
  const counts = new Map<string, number>();
  products.forEach(product => { const id = gkkProductGroupId(product, groups); counts.set(id, (counts.get(id) || 0) + 1); });
  return <>
    <Button type="button" variant="outline" className="h-auto min-h-10 w-full justify-between gap-2 px-3 text-left font-normal" onClick={() => { setSearch(''); setGroup(ALL_GKK_PRODUCTS); setOpen(true); }} aria-label="Gelen ürün seç">
      <span className="min-w-0 break-words">{selected ? `${selected.code} - ${selected.name}` : value || 'Ürün seçin'}</span><ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1rem)] flex-col gap-3 rounded-xl p-4 sm:max-w-2xl" onOpenAutoFocus={event => event.preventDefault()}>
        <DialogHeader><DialogTitle>Gelen Ürün</DialogTitle><DialogDescription>Grup seçin veya ürün adı / koduyla arayın.</DialogDescription></DialogHeader>
        <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Ürün adı veya kodu ara" placeholder="Ürün adı veya kodu ara…" className="pl-9" value={search} onChange={event => setSearch(event.target.value)} /></div>
        {error ? <div className="flex items-center justify-between text-sm text-destructive">{error}<Button variant="outline" size="sm" onClick={reload}>Tekrar dene</Button></div> : !loaded ? <Loader2 className="h-4 w-4 animate-spin" /> : <div className="flex max-h-[22dvh] shrink-0 flex-wrap gap-2 overflow-y-auto">
          {[{ id: ALL_GKK_PRODUCTS, name: 'Tümü' }, ...groups, { id: UNGROUPED_GKK_PRODUCTS, name: 'Gruplanmamış' }].map(item => <Button type="button" key={item.id} size="sm" variant={group === item.id ? 'default' : 'outline'} aria-pressed={group === item.id} onClick={() => { setGroup(item.id); setSearch(''); }}>{item.name} <span className="ml-2 opacity-60">{item.id === ALL_GKK_PRODUCTS ? products.length : counts.get(item.id) || 0}</span></Button>)}
        </div>}
        <div className="min-h-0 overflow-y-auto overscroll-contain rounded-lg border" role="group" aria-label="Ürünler">
          {visible.map(product => <button type="button" key={product.id} onClick={() => { onChange(product.name); setOpen(false); }} className="flex min-h-12 w-full items-center gap-3 border-b px-3 py-2 text-left last:border-0 hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
            <span className="rounded bg-muted px-2 py-1 font-mono text-xs">{product.code}</span><span className="min-w-0 flex-1 break-words text-sm font-medium">{product.name}<span className="block text-xs font-normal text-muted-foreground">{groups.find(item => item.id === product.groupId)?.name || 'Gruplanmamış'}</span></span>{value === product.name && <Check className="h-4 w-4 shrink-0 text-primary" />}
          </button>)}
          {!visible.length && <p className="p-6 text-center text-sm text-muted-foreground">Ürün bulunamadı.</p>}
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
