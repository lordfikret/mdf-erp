"use client";

import * as React from 'react';
import { useStore, type GkkProduct } from '@/lib/store';
import { ALL_GKK_PRODUCTS, UNGROUPED_GKK_PRODUCTS, filterGkkProducts, gkkProductGroupId, type GkkProductGroup } from '@/lib/gkk-product-groups';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { FolderCog, Pencil, Plus, Search, Trash2 } from 'lucide-react';

export function GkkProductCatalog({ groups, loaded, error, reload, saveGroup, onNew, onEdit, onDelete }: {
  groups: GkkProductGroup[]; loaded: boolean; error: string; reload: () => void;
  saveGroup: (id: string | null, name: string) => Promise<void>;
  onNew: () => void; onEdit: (product: GkkProduct) => void; onDelete: (id: string) => void;
}) {
  const { gkkProducts, updateGkkProduct, hasPermission } = useStore();
  const canManage = hasPermission('manage_gkk_definitions');
  const { toast } = useToast();
  const [group, setGroup] = React.useState(ALL_GKK_PRODUCTS);
  const [search, setSearch] = React.useState('');
  const [manager, setManager] = React.useState(false);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [name, setName] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [pending, setPending] = React.useState<string[]>([]);
  const visible = filterGkkProducts(gkkProducts, groups, group, search);
  const counts = new Map<string, number>();
  gkkProducts.forEach(product => { const id = gkkProductGroupId(product, groups); counts.set(id, (counts.get(id) || 0) + 1); });
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try { await saveGroup(editing, name); setName(''); setEditing(null); toast({ title: 'Grup kaydedildi' }); }
    catch (error) { toast({ title: 'Kaydedilemedi', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' }); }
    finally { setSaving(false); }
  };
  const move = async (product: GkkProduct, id: string) => {
    setPending(current => [...current, product.id]);
    try { await updateGkkProduct(product.id, { groupId: id === UNGROUPED_GKK_PRODUCTS ? '' : id }); }
    catch { toast({ title: 'Ürün grubu değiştirilemedi', variant: 'destructive' }); }
    finally { setPending(current => current.filter(value => value !== product.id)); }
  };
  return <Card>
    <CardHeader className="gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><CardTitle>Gelen Ürünler <span className="text-sm font-normal text-muted-foreground">({gkkProducts.length})</span></CardTitle>
        {canManage && <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setManager(true)}><FolderCog className="mr-2 h-4 w-4" />Grupları Yönet</Button><Button size="sm" onClick={onNew}><Plus className="mr-2 h-4 w-4" />Ürün Ekle</Button></div>}
      </div>
      <div className="relative max-w-lg"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Ürün ara" placeholder="Ürün adı veya kodu ara…" className="pl-9" value={search} onChange={event => setSearch(event.target.value)} /></div>
      {error ? <div className="flex items-center gap-2 text-sm text-destructive">{error}<Button variant="outline" size="sm" onClick={reload}>Tekrar dene</Button></div> : <div className="flex flex-wrap gap-2">
        {[{ id: ALL_GKK_PRODUCTS, name: 'Tümü' }, ...groups, { id: UNGROUPED_GKK_PRODUCTS, name: 'Gruplanmamış' }].map(item => <Button key={item.id} size="sm" disabled={!loaded} variant={group === item.id ? 'default' : 'outline'} aria-pressed={group === item.id} onClick={() => { setGroup(item.id); setSearch(''); }}>{item.name}<span className="ml-2 opacity-60">{item.id === ALL_GKK_PRODUCTS ? gkkProducts.length : counts.get(item.id) || 0}</span></Button>)}
      </div>}
    </CardHeader>
    <CardContent className="px-2 sm:px-6"><Table><TableHeader><TableRow><TableHead>Kod</TableHead><TableHead>Ürün</TableHead><TableHead>Grup</TableHead>{canManage && <TableHead className="text-right">Eylemler</TableHead>}</TableRow></TableHeader><TableBody>
      {visible.map(product => <TableRow key={product.id}><TableCell className="font-mono">{product.code}</TableCell><TableCell className="min-w-36 whitespace-normal font-medium">{product.name}</TableCell><TableCell>
        <select aria-label={`${product.name} ürün grubu`} className="h-10 w-full min-w-36 max-w-64 rounded-md border bg-background px-2 text-sm" disabled={!canManage || !loaded || !!error || pending.includes(product.id)} value={gkkProductGroupId(product, groups)} onChange={event => move(product, event.target.value)}>
          <option value={UNGROUPED_GKK_PRODUCTS}>Gruplanmamış</option>{groups.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </TableCell>{canManage && <TableCell className="text-right"><div className="flex justify-end gap-1"><Button variant="ghost" size="icon" aria-label={`${product.name} düzenle`} onClick={() => onEdit(product)}><Pencil className="h-4 w-4" /></Button><Button variant="ghost" size="icon" aria-label={`${product.name} sil`} onClick={() => onDelete(product.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button></div></TableCell>}</TableRow>)}
      {!visible.length && <TableRow><TableCell colSpan={canManage ? 4 : 3} className="h-24 text-center text-muted-foreground">Ürün bulunamadı.</TableCell></TableRow>}
    </TableBody></Table></CardContent>
    <Dialog open={manager} onOpenChange={open => { if (!saving) { setManager(open); setEditing(null); setName(''); } }}><DialogContent className="flex max-h-[90dvh] w-[calc(100%-1rem)] flex-col rounded-xl sm:max-w-lg"><DialogHeader><DialogTitle>Ürün Grupları</DialogTitle><DialogDescription>Grupları ekleyin veya adlarını düzenleyin.</DialogDescription></DialogHeader>
      <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); void save(); }}><Input className="min-w-40 flex-1" aria-label="Grup adı" placeholder="Grup adı" value={name} maxLength={80} disabled={saving} onChange={event => setName(event.target.value)} /><Button type="submit" disabled={saving || !loaded || !!error || !name.trim()}>{saving ? 'Kaydediliyor…' : editing ? 'Kaydet' : 'Grup Ekle'}</Button>{editing && <Button type="button" variant="outline" disabled={saving} onClick={() => { setEditing(null); setName(''); }}>Vazgeç</Button>}</form>
      <div className="min-h-0 overflow-y-auto divide-y rounded-lg border">{groups.map(item => <div key={item.id} className="flex items-center justify-between gap-2 p-3"><span className="min-w-0 break-words font-medium">{item.name} <span className="text-xs font-normal text-muted-foreground">({counts.get(item.id) || 0})</span></span><Button disabled={saving} size="sm" variant="outline" onClick={() => { setEditing(item.id); setName(item.name); }}>Düzenle</Button></div>)}{!groups.length && <p className="p-4 text-sm text-muted-foreground">Henüz grup eklenmedi.</p>}</div>
    </DialogContent></Dialog>
  </Card>;
}
