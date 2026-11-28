"use client";
import { useEffect, useState } from 'react';
import { onIdTokenChanged } from 'firebase/auth';
import { auth } from '@/lib/firebase/config';
import { useStore } from '@/lib/store';
import { Input } from '@/components/ui/input';
import { ShieldCheck } from 'lucide-react';

type Row = { number:number; brand:string; model:string; type:string; [key:string]:string|number|undefined };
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
  useEffect(() => {
    let pending: AbortController | undefined;
    const stop = onIdTokenChanged(auth, async user => {
      pending?.abort();
      const controller = new AbortController(); pending = controller;
      setRows([]);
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
  const visible=rows.filter(r=>[r.number,r.brand,r.model,r.type].join(' ').toLocaleLowerCase('tr').includes(filter));
  return <main className="min-w-0 max-w-full space-y-4">
    <header className="flex items-center gap-3"><ShieldCheck className="h-9 w-9 rounded-lg bg-muted p-2"/><div><h1 className="text-2xl font-semibold">Silahlık</h1><p className="text-sm text-muted-foreground">Envanter listesi</p></div></header>
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3"><strong>{message ? 'Katalog' : visible.length+' kayıt'}</strong><Input className="h-9 w-full sm:w-72" aria-label="Listede ara" placeholder="Marka, model veya tür ara…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
      {message ? <p role="status" className="p-4 text-sm">{message}</p> : <div role="region" tabIndex={0} aria-label="Silahlık listesi, yatay kaydırılabilir" className="max-h-[72vh] overflow-auto"><table className="w-max min-w-full text-left text-sm"><thead className="sticky top-0 z-10 border-b bg-muted"><tr>{columns.map(([key,label])=><th scope="col" key={key} className="whitespace-nowrap px-3 py-2">{label}</th>)}</tr></thead>
      <tbody className="divide-y">{visible.map(r=><tr key={r.number} className="even:bg-muted/20">{columns.map(([key])=><td key={key} className={'whitespace-nowrap px-3 py-2 '+(key==='number'?'sticky left-0 bg-card font-medium':'')}>{r[key] ?? <span className="text-xs text-muted-foreground">{key==='serial'?'Yetki gerekli':'Aktarılmadı'}</span>}{r[key]==='' && '—'}</td>)}</tr>)}{!visible.length && <tr><td colSpan={columns.length} className="p-4">Kayıt bulunamadı.</td></tr>}</tbody></table></div>}
    </section></main>;
}
