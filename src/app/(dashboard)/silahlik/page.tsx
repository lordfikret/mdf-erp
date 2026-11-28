"use client";
import { useEffect, useState } from 'react';
import { onIdTokenChanged } from 'firebase/auth';
import { auth } from '@/lib/firebase/config';
import { useStore } from '@/lib/store';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Archive, List, Pencil, Plus, RotateCcw, Search, ShieldCheck } from 'lucide-react';
import { catalogFields, type CatalogRow } from '@/lib/armory-catalog';

type Row = CatalogRow;
type Editor = { action:'add'|'edit'|'archive'|'restore'; row?:Row };
const columns = [
  ['number','No'],['image','Görsel'],['brand','Marka'],['model','Model'],['type','Türü'],
  ['caliber','Kalibre'],['barrelLength','Namlu Uzunluğu'],['serial','Seri No'],['person','Zimmetli Personel'],
  ['status','Durumu'],['location','Bulunduğu Yer'],['cabinet','Bulunduğu Dolap'],['barrel','Yedek Namlu'],
  ['magazine','Şarjör'],['optic','Dürbün / Aparat'],['case','Silah Kutusu'],['sling','Askı Kayışı'],
  ['grip','Tutamak'],['stock','Yedek Dipçik/ Tampon'],['maintenanceKit','Bakım Kiti'],['notes','AÇIKLAMALAR']
] as const;
export default function ArmoryPage() {
  const {currentUser, hasPermission} = useStore();
  const email = currentUser?.email?.trim().toLowerCase();
  if (!email || !hasPermission('view_armory')) return <p role="status">Listeyi görüntüleme yetkiniz yok.</p>;
  return <Catalog key={currentUser?.id + ':' + email} email={email}/>;
}
function Catalog({email}:{email:string}) {
  const [rows,setRows] = useState<Row[]>([]), [message,setMessage] = useState('Liste yükleniyor…'), [query,setQuery] = useState('');
  const [archived,setArchived] = useState(false), [full,setFull] = useState(false);
  const [editable,setEditable] = useState<Editor|null>(null), [busy,setBusy] = useState(false);
  const [status,setStatus] = useState(''), [error,setError] = useState('');
  useEffect(() => {
    let pending: AbortController | undefined;
    const stop = onIdTokenChanged(auth, async user => {
      pending?.abort();
      const controller = new AbortController(); pending = controller;
      setRows([]); setEditable(null); setStatus('');
      if (!user || user.email?.toLowerCase() !== email) { setMessage('Bu liste için hesabınızla e-posta oturumu açın.'); return; }
      setMessage('Liste yükleniyor…');
      try {
        const token = await user.getIdToken();
        const response = await fetch('/api/armory-preview',{signal:controller.signal, cache:'no-store', headers:{Authorization:'Bearer '+token}});
        if (!response.ok) throw Error(response.status === 403 ? 'Bu hesap yerel listeyi okumaya yetkili değil.' : response.status === 401 ? 'Oturum doğrulanamadı.' : 'Yerel katalog açılamadı.');
        const data = await response.json();
        if (!controller.signal.aborted && auth.currentUser === user) { setRows(data.rows); setMessage(''); }
      } catch(e) { if (!controller.signal.aborted) setMessage(e instanceof Error ? e.message : 'Liste alınamadı.'); }
    });
    return () => { stop(); pending?.abort(); };
  },[email]);
  const filter=query.trim().toLocaleLowerCase('tr');
  const active = rows.filter(r=>!r.archived).length;
  const visible=rows.filter(r=>Boolean(r.archived) === archived && [r.number,r.brand,r.model,r.type,r.caliber,r.serial].join(' ').toLocaleLowerCase('tr').includes(filter));
  const shown = full ? columns : columns.filter(([key])=>['number','brand','model','type','caliber','serial'].includes(key));
  const open = (editor:Editor) => {setError(''); setStatus(''); setEditable(editor);};
  async function save(fields:Record<string,FormDataEntryValue>) {
    if (!editable || busy) return;
    const user=auth.currentUser;
    if (!user || user.email?.toLowerCase() !== email) return setError('Oturum değişti. Yeniden giriş yapın.');
    setBusy(true); setError('');
    try {
      const token=await user.getIdToken();
      if (auth.currentUser!==user) return;
      const response=await fetch('/api/armory-preview',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:editable.action,number:editable.row?.number,revision:editable.row?.revision??0,fields})});
      const result=await response.json();
      if (auth.currentUser!==user) return;
      if (!response.ok) throw new Error(result?.error || 'İşlem kaydedilemedi.');
      setRows(result.rows); setEditable(null);
      if (editable.action==='add') {setArchived(false); setQuery('');}
      setStatus(editable.action==='archive'?'Kayıt arşive taşındı.':editable.action==='restore'?'Kayıt aktif listeye alındı.':'Kayıt kaydedildi.');
    } catch(e) { if(auth.currentUser===user) setError(e instanceof Error?e.message:'İşlem kaydedilemedi.'); }
    finally {setBusy(false);}
  }
  const isForm=editable?.action==='edit'||editable?.action==='add';
  return <main className="min-w-0 max-w-full space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-center gap-3"><ShieldCheck aria-hidden className="size-10 rounded-lg bg-primary/10 p-2 text-primary"/><div><h1 className="text-2xl font-semibold tracking-tight">Silahlık</h1><p className="text-sm text-muted-foreground">Envanter listesi</p></div></div>
      <Button disabled={!!message} onClick={()=>open({action:'add'})}><Plus className="mr-2 size-4"/>Yeni kayıt</Button>
    </header>
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={!archived?'secondary':'ghost'} aria-pressed={!archived} onClick={()=>setArchived(false)}>Aktif ({active})</Button>
          <Button size="sm" variant={archived?'secondary':'ghost'} aria-pressed={archived} onClick={()=>setArchived(true)}>Arşiv ({rows.length-active})</Button>
          <Button size="sm" variant="outline" aria-pressed={full} onClick={()=>setFull(!full)}><List className="mr-1.5 size-4"/>{full?'Özet sütunlar':'Excel sütunları'}</Button>
        </div>
        <div className="relative w-full sm:w-64"><Search aria-hidden className="absolute left-2.5 top-2.5 size-4 text-muted-foreground"/><Input className="h-9 pl-8" aria-label="Listede ara" placeholder="Envanterde ara…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
      </div>
      {message ? <p role="status" className="p-4 text-sm">{message}</p> : <div role="region" tabIndex={0} aria-label="Silahlık listesi, yatay kaydırılabilir" className="max-h-[72vh] overflow-auto"><table className="w-max min-w-full text-left text-sm"><thead className="sticky top-0 z-10 border-b bg-muted"><tr>{shown.map(([key,label])=><th scope="col" key={key} className="whitespace-nowrap px-3 py-2.5">{label}</th>)}<th scope="col" className="px-3 py-2.5">İşlemler</th></tr></thead>
      <tbody className="divide-y">{visible.map(r=><tr key={r.number} className="even:bg-muted/20 hover:bg-muted/40">{shown.map(([key])=><td key={key} className={'whitespace-nowrap px-3 py-2 '+(key==='number'?'sticky left-0 bg-card font-medium':'')}>{r[key as keyof Row] || <span className="text-xs text-muted-foreground">—</span>}</td>)}
      <td className="whitespace-nowrap px-3 py-1">{archived ? <Button size="sm" variant="ghost" onClick={()=>open({action:'restore',row:r})}><RotateCcw className="mr-1.5 size-4"/>Geri al</Button> : <>
        <Button size="icon" variant="ghost" className="size-9" title="Düzenle" aria-label={r.number+' numaralı kaydı düzenle'} onClick={()=>open({action:'edit',row:r})}><Pencil className="size-4"/></Button>
        <Button size="icon" variant="ghost" className="size-9" title="Arşive taşı" aria-label={r.number+' numaralı kaydı arşive taşı'} onClick={()=>open({action:'archive',row:r})}><Archive className="size-4"/></Button>
      </>}</td></tr>)}{!visible.length && <tr><td colSpan={shown.length+1} className="p-6 text-center text-muted-foreground">{query?'Aramayla eşleşen kayıt yok.':archived?'Arşiv boş.':'Henüz kayıt yok.'}</td></tr>}</tbody></table></div>}
      {!message && <footer className="border-t px-3 py-2 text-xs text-muted-foreground"><span>{visible.length} kayıt</span>{status&&<span className="ml-3" role="status">{status}</span>}</footer>}
    </section>
    <Dialog open={!!editable} onOpenChange={value=>{if(!value&&!busy)setEditable(null);}}>
      {editable&&<DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-xl">
        <DialogHeader><DialogTitle>{{add:'Yeni kayıt',edit:'Kaydı düzenle',archive:'Kaydı listeden çıkar',restore:'Kaydı geri al'}[editable.action]}</DialogTitle>
        <DialogDescription>{isForm?'Katalog bilgilerini girin.':editable.action==='archive'?'Kayıt silinmez. Arşivden geri alınabilir.':'Kayıt aktif listede tekrar görünür.'}</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={e=>{e.preventDefault();void save(Object.fromEntries(new FormData(e.currentTarget)));}}>
          {isForm?<div className="grid grid-cols-2 gap-3">{catalogFields.map(([key,label])=><label key={key} className="grid gap-1 text-sm font-medium">{label}{key==='model'?' *':''}<Input name={key} defaultValue={editable.row?.[key]??''} required={key==='model'} maxLength={120}/></label>)}</div>:<p className="rounded-md border bg-muted/40 px-3 py-2 text-sm">#{editable.row?.number} · {editable.row?.brand} {editable.row?.model}</p>}
          {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>setEditable(null)}>Vazgeç</Button><Button type="submit" disabled={busy}>{busy?'Kaydediliyor…':isForm?'Kaydet':editable.action==='archive'?'Arşive taşı':'Geri al'}</Button></DialogFooter>
        </form>
      </DialogContent>}
    </Dialog>
  </main>;
}
