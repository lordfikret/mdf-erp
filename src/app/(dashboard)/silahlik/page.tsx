"use client";
import { useEffect, useState } from 'react';
import { onIdTokenChanged } from 'firebase/auth';
import { auth } from '@/lib/firebase/config';
import { useStore } from '@/lib/store';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertTriangle, Archive, Box, ClipboardList, Columns3, List, LogIn, LogOut, Pencil, Plus,
  QrCode, RotateCcw, ScanLine, Search, ShieldCheck, Wrench, X,
} from 'lucide-react';
import { ARMORY_STATUSES, catalogFields, type ArmoryHistoryType, type CatalogRow } from '@/lib/armory-catalog';
import { ArmoryQrReader } from '@/components/armory-qr-reader';
import { ArmoryDetailDialog, statusBadgeStyle } from '@/components/armory-detail-dialog';
import { ArmoryQrActionCard } from '@/components/armory-qr-action-card';
import { ArmoryMovementLogs, buildPairedRecords } from '@/components/armory-movement-logs';

type Row = CatalogRow;
type Editor = { action:'add'|'edit'|'archive'|'restore'; row?:Row };
const columns = [
  ['number','No'],['image','Görsel'],['brand','Marka'],['model','Model'],['type','Türü'],
  ['caliber','Kalibre'],['barrelLength','Namlu Uzunluğu'],['serial','Seri No'],
  ['status','Faal Durumu'],['historySummary','Bakım / Arıza'],['notes','Açıklama'],
  ['case','Silah Kutusu'],['sling','Askı Kayışı'],['maintenanceKit','Bakım Kiti'],
] as const;

async function resizePhoto(file:File) {
  if (file.size>15*1024*1024) throw new Error('Görsel en fazla 15 MB olabilir.');
  const url=URL.createObjectURL(file);
  try {
    const image=new window.Image();
    image.src=url;
    await image.decode().catch(()=>{throw new Error('Görsel okunamadı. JPEG, PNG veya WebP deneyin.');});
    const scale=Math.min(1,640/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const context=canvas.getContext('2d',{alpha:false});
    if(!context) throw new Error('Görsel hazırlanamadı.');
    context.fillStyle='#fff'; context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',0.75);
  } finally { URL.revokeObjectURL(url); }
}

export default function ArmoryPage() {
  const {currentUser, hasPermission} = useStore();
  const email = currentUser?.email?.trim().toLowerCase();
  if (!email || !hasPermission('view_armory')) return <p role="status">Listeyi görüntüleme yetkiniz yok.</p>;
  const canManageInventory = hasPermission('manage_armory_inventory');
  const canRecordCustody = hasPermission('record_armory_custody') || canManageInventory;
  const canManageQr = hasPermission('manage_armory_qr') || canManageInventory;
  return <Catalog key={currentUser?.id + ':' + email} email={email} actorName={currentUser?.name || email} canManageInventory={canManageInventory} canRecordCustody={canRecordCustody} canManageQr={canManageQr}/>;
}

function Catalog({email, actorName, canManageInventory, canRecordCustody, canManageQr}:{email:string; actorName:string; canManageInventory:boolean; canRecordCustody:boolean; canManageQr:boolean}) {
  const [rows,setRows] = useState<Row[]>([]), [message,setMessage] = useState('Liste yükleniyor…'), [query,setQuery] = useState('');
  const [view,setView] = useState<'inventory'|'logs'>('inventory');
  const [archived,setArchived] = useState(false), [full,setFull] = useState(false);
  const [statusFilter,setStatusFilter] = useState<string>('all');
  const [checkoutFilter,setCheckoutFilter] = useState<'all'|'out'|'in'>('all');
  const [brandFilter,setBrandFilter] = useState<string>('all');
  const [typeFilter,setTypeFilter] = useState<string>('all');
  const [caliberFilter,setCaliberFilter] = useState<string>('all');
  const [editable,setEditable] = useState<Editor|null>(null), [busy,setBusy] = useState(false);
  const [status,setStatus] = useState(''), [error,setError] = useState('');
  const [scan,setScan]=useState<number|null>(null);
  const [scanner,setScanner]=useState(false);
  const [qr,setQr]=useState<{number:number; photo:string; framedPhoto:string; style:'black'|'framed'; url:string}|null>(null);
  const [preview,setPreview]=useState<{src:string; title:string}|null>(null);
  const [detailNumber,setDetailNumber]=useState<number|null>(null);
  const [removePhoto,setRemovePhoto]=useState(false);

  useEffect(()=>{
    const params=new URLSearchParams(location.search);
    const value=params.get('kayit');
    setScanner(params.get('tara')==='1');
    if(value&&/^[1-9]\d{0,14}$/.test(value)) setScan(Number(value));
  },[]);

  useEffect(() => {
    let pending: AbortController | undefined;
    const stop = onIdTokenChanged(auth, async user => {
      pending?.abort();
      const controller = new AbortController(); pending = controller;
      setRows([]); setEditable(null); setQr(null); setDetailNumber(null); setStatus('');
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
  const activeRows = rows.filter(r=>!r.archived);
  const active = activeRows.length;
  const archivedCount = rows.length - active;
  const faalCount = activeRows.filter(r=>(r.status || 'Faal') === 'Faal').length;
  const checkedOutCount = activeRows.filter(r=>Boolean(r.activeCheckout)).length;
  const movementCount = buildPairedRecords(rows).length;
  const maintStatusCount = activeRows.filter(r=>r.status === 'Bakımda').length;
  const faultStatusCount = activeRows.filter(r=>r.status === 'Arızalı').length;

  const scopeRows = rows.filter(r => Boolean(r.archived) === archived);
  const brandOptions = Array.from(new Set(scopeRows.map(r => r.brand?.trim()).filter((v): v is string => Boolean(v)))).sort((a,b)=>a.localeCompare(b,'tr'));
  const typeOptions = Array.from(new Set(scopeRows.map(r => r.type?.trim()).filter((v): v is string => Boolean(v)))).sort((a,b)=>a.localeCompare(b,'tr'));
  const caliberOptions = Array.from(new Set(scopeRows.map(r => r.caliber?.trim()).filter((v): v is string => Boolean(v)))).sort((a,b)=>a.localeCompare(b,'tr'));
  const hasFilters = statusFilter !== 'all' || checkoutFilter !== 'all' || brandFilter !== 'all' || typeFilter !== 'all' || caliberFilter !== 'all';
  const resetFilters = () => { setStatusFilter('all'); setCheckoutFilter('all'); setBrandFilter('all'); setTypeFilter('all'); setCaliberFilter('all'); };

  const visible=rows.filter(r=>{
    if (Boolean(r.archived) !== archived) return false;
    if (!archived && statusFilter !== 'all' && (r.status || 'Faal') !== statusFilter) return false;
    if (!archived && checkoutFilter === 'out' && !r.activeCheckout) return false;
    if (!archived && checkoutFilter === 'in' && r.activeCheckout) return false;
    if (brandFilter !== 'all' && (r.brand?.trim() || '') !== brandFilter) return false;
    if (typeFilter !== 'all' && (r.type?.trim() || '') !== typeFilter) return false;
    if (caliberFilter !== 'all' && (r.caliber?.trim() || '') !== caliberFilter) return false;
    if (!filter) return true;
    return [r.number,r.brand,r.model,r.type,r.caliber,r.serial,r.status||'Faal',r.notes,r.activeCheckout?.reason,r.activeCheckout?.takenBy].join(' ').toLocaleLowerCase('tr').includes(filter);
  });

  const shown = full ? columns : columns.filter(([key])=>['number','image','brand','model','type','caliber','serial','status','historySummary','notes'].includes(key));
  const open = (editor:Editor) => {setError(''); setStatus(''); setRemovePhoto(false); setEditable(editor);};

  function toggleScanner(shown:boolean){
    setScanner(shown);
    const url=new URL(location.href);
    if(shown) {url.searchParams.set('tara','1');url.searchParams.delete('kayit');setScan(null);setQuery('');}
    else url.searchParams.delete('tara');
    history.replaceState(history.state,'',url);
  }
  function scanned(number:number){
    if(!rows.some(row=>row.number===number)) return false;
    setScanner(false);setScan(number);setQuery('');
    const url=new URL(location.href);url.searchParams.delete('tara');url.searchParams.set('kayit',String(number));
    history.replaceState(history.state,'',url);
    return true;
  }
  function clearScan(){
    setScan(null);
    const url=new URL(location.href); url.searchParams.delete('kayit'); history.replaceState(history.state,'',url);
  }
  async function showQr(number:number) {
    const user=auth.currentUser;
    const url=new URL('/silahlik',location.origin);url.searchParams.set('kayit',String(number));
    try {
      const {toDataURL}=await import('qrcode');
      const [blackQr, classicQr] = await Promise.all([
        toDataURL(url.href,{width:480,margin:4,color:{dark:'#ffffff',light:'#000000'}}),
        toDataURL(url.href,{width:420,margin:2,color:{dark:'#000000',light:'#ffffff'}}),
      ]);
      // Build a black-bordered version around classic QR for maximum scanner compatibility on black surfaces
      let framedPhoto = classicQr;
      try {
        const img = new window.Image();
        img.src = classicQr;
        await img.decode();
        const size = 480;
        const pad = Math.round((size - img.width) / 2);
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, size, size);
          ctx.drawImage(img, pad, pad);
          framedPhoto = canvas.toDataURL('image/png');
        }
      } catch { /* fallback to classicQr */ }
      if(user&&auth.currentUser===user) setQr({number,photo:blackQr,framedPhoto,style:'black',url:url.href});
    } catch {setStatus('QR oluşturulamadı.');}
  }

  async function mutateCatalog(payload: Record<string, unknown>, successText: string) {
    if (busy) return false;
    const user=auth.currentUser;
    if (!user || user.email?.toLowerCase() !== email) { setError('Oturum değişti. Yeniden giriş yapın.'); return false; }
    setBusy(true); setError('');
    try {
      const token=await user.getIdToken();
      if (auth.currentUser!==user) return false;
      const response=await fetch('/api/armory-preview',{
        method:'POST',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify(payload),
      });
      const result=await response.json();
      if (auth.currentUser!==user) return false;
      if (!response.ok) throw new Error(result?.error || 'İşlem kaydedilemedi.');
      setRows(result.rows);
      setStatus(successText);
      return true;
    } catch(e) {
      if(auth.currentUser===user) setError(e instanceof Error?e.message:'İşlem kaydedilemedi.');
      return false;
    } finally { setBusy(false); }
  }

  async function save(fields:Record<string,FormDataEntryValue>) {
    if (!editable || busy) return;
    try {
      const {photo,...values}=fields;
      const image=photo instanceof File&&photo.size ? await resizePhoto(photo) : removePhoto && editable.action==='edit' ? null : undefined;
      const ok = await mutateCatalog(
        {action:editable.action,number:editable.row?.number,revision:editable.row?.revision??0,fields:values,image},
        editable.action==='archive'?'Kayıt arşive taşındı.':editable.action==='restore'?'Kayıt aktif listeye alındı.':'Kayıt kaydedildi.'
      );
      if (ok) {
        setEditable(null);
        if (editable.action==='add') {setArchived(false); setStatusFilter('all'); setQuery(''); clearScan();}
      }
    } catch(e) { setError(e instanceof Error?e.message:'İşlem kaydedilemedi.'); }
  }

  async function handleAddHistory(args: {
    row: Row;
    entry: { type: ArmoryHistoryType; date: string; title: string; description: string; performedBy: string; resolved?: boolean };
    newStatus?: string;
  }) {
    return mutateCatalog(
      { action: 'add_history', number: args.row.number, revision: args.row.revision ?? 0, entry: args.entry, newStatus: args.newStatus },
      args.entry.type === 'fault' ? 'Arıza kaydı eklendi.' : args.entry.type === 'maintenance' ? 'Bakım kaydı eklendi.' : 'Not kaydı eklendi.'
    );
  }

  async function handleToggleResolved(row: Row, entryId: string) {
    await mutateCatalog(
      { action: 'toggle_history_resolved', number: row.number, revision: row.revision ?? 0, entryId },
      'Arıza durumu güncellendi.'
    );
  }

  async function handleDeleteHistory(row: Row, entryId: string) {
    await mutateCatalog(
      { action: 'delete_history', number: row.number, revision: row.revision ?? 0, entryId },
      'Geçmiş kaydı silindi.'
    );
  }

  async function handleDeleteMovement(args: { number: number; entryIds: string[]; clearActiveCheckout: boolean }) {
    const target = rows.find(r => r.number === args.number);
    if (!target) return;
    await mutateCatalog(
      {
        action: 'delete_movement',
        number: target.number,
        revision: target.revision ?? 0,
        entryIds: args.entryIds,
        clearActiveCheckout: args.clearActiveCheckout,
      },
      'Silah hareket kaydı silindi.'
    );
  }

  async function handleCheckout(args: {
    row: Row; reasonType: string; customReason?: string; takenBy: string; notes: string;
  }) {
    const ok = await mutateCatalog(
      {
        action: 'checkout',
        number: args.row.number,
        revision: args.row.revision ?? 0,
        reasonType: args.reasonType,
        customReason: args.customReason,
        takenBy: args.takenBy,
        notes: args.notes,
      },
      `#${args.row.number} çıkış yapıldı.`
    );
    if (ok) clearScan();
    return ok;
  }

  async function handleCheckin(args: {
    row: Row; returnedBy: string; maintenanceDone: boolean; maintenanceNotes: string; nextStatus: string; notes: string;
  }) {
    const ok = await mutateCatalog(
      {
        action: 'checkin',
        number: args.row.number,
        revision: args.row.revision ?? 0,
        returnedBy: args.returnedBy,
        maintenanceDone: args.maintenanceDone,
        maintenanceNotes: args.maintenanceNotes,
        nextStatus: args.nextStatus,
        notes: args.notes,
      },
      args.maintenanceDone ? `#${args.row.number} giriş yapıldı ve bakım kaydedildi.` : `#${args.row.number} giriş yapıldı.`
    );
    if (ok) clearScan();
    return ok;
  }

  function openCheckoutPanel(number: number) {
    setError('');
    setScanner(false);
    setScan(number);
    const url=new URL(location.href);
    url.searchParams.delete('tara');
    url.searchParams.set('kayit',String(number));
    history.replaceState(history.state,'',url);
  }

  const isForm=editable?.action==='edit'||editable?.action==='add';
  const selected=scan===null?undefined:rows.find(row=>row.number===scan);
  const detailRow=detailNumber===null?null:(rows.find(r=>r.number===detailNumber) ?? null);

  function renderHistoryCell(r: Row) {
    const list = r.history ?? [];
    const maint = list.filter(h => h.type === 'maintenance').length;
    const faults = list.filter(h => h.type === 'fault').length;
    const openFaults = list.filter(h => h.type === 'fault' && !h.resolved).length;
    return (
      <button
        type="button"
        onClick={() => { setError(''); setDetailNumber(r.number); }}
        className="group/hist inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2 py-1 text-left transition hover:border-border hover:bg-background"
        title="Bakım ve arıza geçmişini görüntüle"
      >
        {openFaults > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-400">
            <AlertTriangle className="size-3" /> {openFaults} arıza
          </span>
        )}
        {openFaults === 0 && faults > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
            {faults} arıza
          </span>
        )}
        {maint > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-400">
            <Wrench className="size-3" /> {maint} bakım
          </span>
        )}
        {list.length === 0 && (
          <span className="text-xs text-muted-foreground group-hover/hist:text-primary">Geçmiş ekle</span>
        )}
      </button>
    );
  }

  const actions=(row:Row)=><div className="flex items-center justify-end gap-1">
    {canRecordCustody && !row.archived&&(row.activeCheckout
      ?<Button size="sm" variant="outline" className="h-8 gap-1 rounded-lg border-emerald-500/40 bg-emerald-500/10 px-2 text-xs text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400" title="Silah giriş yap" onClick={()=>openCheckoutPanel(row.number)}><LogIn className="size-3.5"/>Giriş</Button>
      :<Button size="sm" variant="outline" className="h-8 gap-1 rounded-lg px-2 text-xs" title="Silah çıkış yap" onClick={()=>openCheckoutPanel(row.number)}><LogOut className="size-3.5"/>Çıkış</Button>
    )}
    <Button size="icon" variant="ghost" className="size-9 rounded-lg text-muted-foreground hover:bg-sky-500/10 hover:text-sky-600 dark:hover:text-sky-400 md:size-8" title="Künye, bakım ve arıza geçmişi" aria-label={row.number+' numaralı kaydın detay ve geçmişi'} onClick={()=>{setError('');setDetailNumber(row.number);}}><ClipboardList className="size-4"/></Button>
    {canManageQr && <Button size="icon" variant="ghost" className="size-9 rounded-lg text-muted-foreground hover:bg-primary/10 hover:text-primary md:size-8" title="QR oluştur" aria-label={row.number+' numaralı kaydın QR kodu'} onClick={()=>void showQr(row.number)}><QrCode className="size-4"/></Button>}
    {canManageInventory && (row.archived?<Button size="sm" variant="outline" className="h-8 gap-1.5 rounded-lg px-2.5 text-xs" onClick={()=>open({action:'restore',row})}><RotateCcw className="size-3.5"/>Geri al</Button>:<>
      <Button size="icon" variant="ghost" className="size-9 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground md:size-8" title="Düzenle" aria-label={row.number+' numaralı kaydı düzenle'} onClick={()=>open({action:'edit',row})}><Pencil className="size-4"/></Button>
      <Button size="icon" variant="ghost" className="size-9 rounded-lg text-muted-foreground hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-400 md:size-8" title="Arşive taşı" aria-label={row.number+' numaralı kaydı arşive taşı'} onClick={()=>open({action:'archive',row})}><Archive className="size-4"/></Button>
    </>)}
  </div>;

  const emptyText=scan!==null?'QR koduyla eşleşen kayıt yok.':query||hasFilters?'Seçili filtrelerle eşleşen kayıt yok.':archived?'Arşivde kayıt bulunmuyor.':'Henüz envanter kaydı yok.';

  return <main className="min-w-0 max-w-full space-y-3 pb-6 sm:space-y-4">
    <header className="rounded-2xl border bg-card p-3 text-card-foreground shadow-sm sm:p-5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <ShieldCheck aria-hidden className="size-8 shrink-0 rounded-lg bg-primary/10 p-1.5 text-primary sm:size-11 sm:rounded-xl sm:p-2.5"/>
          <div>
            <h1 className="text-lg font-semibold leading-tight tracking-tight sm:text-3xl">Silahlık</h1>
            <p className="hidden text-xs text-muted-foreground sm:block sm:text-sm">Envanter, faal durumu, bakım ve arıza takibi</p>
          </div>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
          <Button className="h-9 text-xs sm:h-10 sm:text-sm" disabled={!!message} onClick={()=>toggleScanner(!scanner)} aria-expanded={scanner}><ScanLine className="mr-1.5 size-4 shrink-0 sm:mr-2"/>{scanner?'QR’ı kapat':'QR Oku'}</Button>
          {canManageInventory && <Button className="h-9 text-xs sm:h-10 sm:text-sm" variant="outline" disabled={!!message} onClick={()=>open({action:'add'})}><Plus className="mr-1.5 size-4 shrink-0 sm:mr-2"/>Yeni kayıt</Button>}
        </div>
      </div>
      {!message&&<div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5 sm:mt-3.5 sm:grid sm:grid-cols-7 sm:gap-2 sm:overflow-visible sm:pb-0">
        {([
          { label: 'Toplam', count: rows.length, active: false, cls: 'text-foreground', onClick: () => { clearScan(); setArchived(false); resetFilters(); } },
          { label: 'Aktif', count: active, active: !archived && statusFilter === 'all' && checkoutFilter === 'all' && !scan, cls: 'text-foreground', onClick: () => { clearScan(); setArchived(false); resetFilters(); } },
          { label: 'Çıkışta', count: checkedOutCount, active: !archived && checkoutFilter === 'out', cls: 'text-amber-600 dark:text-amber-400', onClick: () => { clearScan(); setArchived(false); setCheckoutFilter(checkoutFilter === 'out' ? 'all' : 'out'); } },
          { label: 'Faal', count: faalCount, active: !archived && statusFilter === 'Faal', cls: 'text-emerald-600 dark:text-emerald-400', onClick: () => { clearScan(); setArchived(false); setStatusFilter(statusFilter === 'Faal' ? 'all' : 'Faal'); } },
          { label: 'Bakımda', count: maintStatusCount, active: !archived && statusFilter === 'Bakımda', cls: 'text-amber-600 dark:text-amber-400', onClick: () => { clearScan(); setArchived(false); setStatusFilter(statusFilter === 'Bakımda' ? 'all' : 'Bakımda'); } },
          { label: 'Arızalı', count: faultStatusCount, active: !archived && statusFilter === 'Arızalı', cls: 'text-rose-600 dark:text-rose-400', onClick: () => { clearScan(); setArchived(false); setStatusFilter(statusFilter === 'Arızalı' ? 'all' : 'Arızalı'); } },
          { label: 'Arşiv', count: archivedCount, active: archived && !scan, cls: 'text-muted-foreground', onClick: () => { clearScan(); setArchived(true); resetFilters(); } },
        ]).map(item=>(
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            className={`flex shrink-0 flex-row items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-center transition hover:bg-muted/50 sm:flex-col-reverse sm:gap-0 sm:rounded-xl sm:px-2 sm:py-2 ${item.active ? 'border-primary/40 bg-primary/5 ring-1 ring-primary/20' : 'bg-muted/25'}`}
          >
            <span className="text-[11px] text-muted-foreground">{item.label}</span>
            <span className={`text-xs font-semibold tabular-nums sm:text-base ${item.cls}`}>{item.count}</span>
          </button>
        ))}
      </div>}
    </header>

    {scanner&&!message&&<ArmoryQrReader onFound={scanned} onClose={()=>toggleScanner(false)}/>}

    <Dialog open={Boolean(selected && !message)} onOpenChange={open => { if (!open && !busy) clearScan(); }}>
      <DialogContent className="w-[calc(100%-1rem)] max-w-lg gap-0 overflow-hidden rounded-2xl p-0 [&>button]:hidden">
        <DialogTitle className="sr-only">
          {selected?.activeCheckout ? 'Silah Giriş Onayı' : 'Silah Çıkış Onayı'}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Silah giriş veya çıkış işlemini onaylayın.
        </DialogDescription>
        {selected && <ArmoryQrActionCard
          row={selected}
          defaultActor={actorName}
          busy={busy}
          error={error}
          onCheckout={handleCheckout}
          onCheckin={handleCheckin}
          onOpenDetail={num=>{clearScan();setError('');setDetailNumber(num);}}
          onPreviewImage={(src,title)=>setPreview({src,title})}
          onRescan={()=>{clearScan();toggleScanner(true);}}
          onClose={clearScan}
        />}
      </DialogContent>
    </Dialog>

    {!message&&<div className="inline-flex items-center gap-1 rounded-xl border bg-card p-1 shadow-sm">
      <Button
        size="sm"
        variant="ghost"
        onClick={()=>setView('inventory')}
        className={'h-9 gap-2 rounded-lg px-3.5 text-xs font-semibold transition-all '+(view==='inventory'?'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 hover:text-primary-foreground':'text-muted-foreground hover:text-foreground')}
      >
        <List className="size-4"/> Envanter Listesi
        <span className={'rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums '+(view==='inventory'?'bg-primary-foreground/20 text-primary-foreground':'bg-muted text-muted-foreground')}>{active}</span>
      </Button>
      <Button
        size="sm"
        variant="ghost"
        onClick={()=>setView('logs')}
        className={'h-9 gap-2 rounded-lg px-3.5 text-xs font-semibold transition-all '+(view==='logs'?'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 hover:text-primary-foreground':'text-muted-foreground hover:text-foreground')}
      >
        <ClipboardList className="size-4"/> Silah Kayıtları
        <span className={'rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums '+(view==='logs'?'bg-primary-foreground/20 text-primary-foreground':'bg-muted text-muted-foreground')}>{movementCount}</span>
      </Button>
    </div>}

    {!message && view === 'logs' ? (
      <ArmoryMovementLogs
        rows={rows}
        onOpenDetail={num=>{setError('');setDetailNumber(num);}}
        canDelete={canManageInventory}
        busy={busy}
        onDeleteRecord={handleDeleteMovement}
      />
    ) : (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="flex flex-col gap-3 border-b bg-muted/20 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight">Envanter listesi</h2>
            {!message&&<span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium tabular-nums text-primary">{visible.length} kayıt</span>}
          </div>
          <Button size="sm" className="h-8 gap-1.5 rounded-lg px-2.5 text-xs" variant={full?'secondary':'outline'} aria-pressed={full} onClick={()=>setFull(!full)}>
            {full?<List className="size-3.5 shrink-0"/>:<Columns3 className="size-3.5 shrink-0"/>}
            {full?'Özet görünüm':'Tüm sütunlar'}
          </Button>
        </div>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex w-fit items-center gap-1 rounded-xl border bg-muted/50 p-1">
            <Button size="sm" className={'h-8 gap-1.5 rounded-lg px-3 text-xs font-medium transition-all '+(!archived&&!scan?'bg-background text-foreground shadow-sm':'text-muted-foreground hover:text-foreground')} variant="ghost" aria-pressed={!archived&&!scan} onClick={()=>{clearScan();setArchived(false);resetFilters();}}>
              Aktif
              {!message&&<span className={'rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums '+(!archived&&!scan?'bg-primary/10 text-primary':'bg-muted text-muted-foreground')}>{active}</span>}
            </Button>
            <Button size="sm" className={'h-8 gap-1.5 rounded-lg px-3 text-xs font-medium transition-all '+(archived&&!scan?'bg-background text-foreground shadow-sm':'text-muted-foreground hover:text-foreground')} variant="ghost" aria-pressed={archived&&!scan} onClick={()=>{clearScan();setArchived(true);resetFilters();}}>
              Arşiv
              {!message&&<span className={'rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums '+(archived&&!scan?'bg-primary/10 text-primary':'bg-muted text-muted-foreground')}>{archivedCount}</span>}
            </Button>
          </div>
          <div className="relative w-full sm:w-72">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/>
            <Input className="h-10 rounded-xl bg-background pl-9 pr-8 text-sm sm:h-9" type="search" aria-label="Listede ara" placeholder="Marka, model, seri no, açıklama…" value={query} onChange={e=>setQuery(e.target.value)}/>
            {query&&<button type="button" aria-label="Aramayı temizle" onClick={()=>setQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="size-3.5"/></button>}
          </div>
        </div>
        {!message&&<div className="grid grid-cols-2 gap-1.5 pt-0.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
          <select
            aria-label="Markaya göre filtrele"
            value={brandFilter}
            onChange={e=>setBrandFilter(e.target.value)}
            className={'h-8 w-full min-w-0 truncate rounded-lg border px-2 text-xs font-medium shadow-sm transition focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:w-auto sm:px-2.5 '+(brandFilter!=='all'?'border-primary/40 bg-primary/10 text-primary':'bg-background text-foreground')}
          >
            <option value="all">Tüm markalar</option>
            {brandOptions.map(b=><option key={b} value={b}>{b}</option>)}
          </select>
          <select
            aria-label="Türe göre filtrele"
            value={typeFilter}
            onChange={e=>setTypeFilter(e.target.value)}
            className={'h-8 w-full min-w-0 truncate rounded-lg border px-2 text-xs font-medium shadow-sm transition focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:w-auto sm:px-2.5 '+(typeFilter!=='all'?'border-primary/40 bg-primary/10 text-primary':'bg-background text-foreground')}
          >
            <option value="all">Tüm türler</option>
            {typeOptions.map(t=><option key={t} value={t}>{t}</option>)}
          </select>
          <select
            aria-label="Kalibreye göre filtrele"
            value={caliberFilter}
            onChange={e=>setCaliberFilter(e.target.value)}
            className={'h-8 w-full min-w-0 truncate rounded-lg border px-2 text-xs font-medium shadow-sm transition focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:w-auto sm:px-2.5 '+(caliberFilter!=='all'?'border-primary/40 bg-primary/10 text-primary':'bg-background text-foreground')}
          >
            <option value="all">Tüm kalibreler</option>
            {caliberOptions.map(c=><option key={c} value={c}>{c}</option>)}
          </select>
          {!archived&&<select
            aria-label="Duruma göre filtrele"
            value={statusFilter}
            onChange={e=>setStatusFilter(e.target.value)}
            className={'h-8 w-full min-w-0 truncate rounded-lg border px-2 text-xs font-medium shadow-sm transition focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:w-auto sm:px-2.5 '+(statusFilter!=='all'?'border-primary/40 bg-primary/10 text-primary':'bg-background text-foreground')}
          >
            <option value="all">Tüm durumlar</option>
            {ARMORY_STATUSES.map(s=><option key={s} value={s}>{s}</option>)}
          </select>}
          {(hasFilters||query)&&<Button size="sm" variant="ghost" className="col-span-2 h-8 gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground sm:col-span-1" onClick={()=>{resetFilters();setQuery('');}}>
            <X className="size-3.5"/> Filtreleri temizle
          </Button>}
        </div>}
      </div>

      {!message&&!full&&<ul className="space-y-2 bg-muted/20 p-2.5 md:hidden">{visible.map(row=>{
        const b = statusBadgeStyle(row.status);
        return <li key={row.number} className="overflow-hidden rounded-xl border bg-card shadow-sm transition-colors">
          <div className="flex min-w-0 items-center gap-2.5 p-2.5">
            {row.image?<button type="button" onClick={()=>setPreview({src:row.image!,title:[row.brand,row.model].filter(Boolean).join(' ')||`#${row.number}`})} className="shrink-0 overflow-hidden rounded-lg border bg-white p-0.5 shadow-sm transition hover:opacity-90"><img src={row.image} alt="" loading="lazy" className="h-14 w-16 object-contain"/></button>:<div className="flex h-14 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed bg-muted/40 text-muted-foreground/60"><Box aria-hidden className="size-5"/></div>}
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center justify-between gap-1.5">
                <p className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{row.brand || 'Envanter kaydı'}</p>
                <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-muted-foreground">#{row.number}</span>
              </div>
              <button type="button" onClick={()=>{setError('');setDetailNumber(row.number);}} className="block w-full truncate text-left text-sm font-semibold leading-tight text-foreground hover:text-primary">{row.model||'—'}</button>
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                <span className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0 text-[10px] font-medium ${b.cls}`}><span className={`size-1.5 rounded-full ${b.dot}`}/>{b.label}</span>
                {row.activeCheckout&&<button type="button" onClick={()=>openCheckoutPanel(row.number)} className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0 text-[10px] font-semibold text-amber-700 dark:text-amber-400"><LogOut className="size-2.5"/> Çıkışta</button>}
                {row.caliber&&<span className="inline-flex items-center rounded border bg-background px-1.5 py-0 text-[10px] text-muted-foreground">{row.caliber}</span>}
                {row.serial&&<span className="truncate font-mono text-[10px] text-muted-foreground">SN: {row.serial}</span>}
              </div>
              {row.notes&&<p className="line-clamp-1 text-[11px] text-muted-foreground">{row.notes}</p>}
            </div>
          </div>
          <div className="flex items-center justify-between gap-1.5 border-t bg-muted/15 px-2.5 py-1.5">
            <div className="flex min-w-0 items-center gap-0.5">
              <Button size="icon" variant="ghost" className="size-7 rounded-lg text-muted-foreground hover:bg-sky-500/10 hover:text-sky-600 dark:hover:text-sky-400" title="Künye, bakım ve arıza geçmişi" aria-label={row.number+' numaralı kaydın detay ve geçmişi'} onClick={()=>{setError('');setDetailNumber(row.number);}}><ClipboardList className="size-3.5"/></Button>
              {canManageQr && <Button size="icon" variant="ghost" className="size-7 rounded-lg text-muted-foreground hover:bg-primary/10 hover:text-primary" title="QR oluştur" aria-label={row.number+' numaralı kaydın QR kodu'} onClick={()=>void showQr(row.number)}><QrCode className="size-3.5"/></Button>}
              {canManageInventory && (row.archived?<Button size="sm" variant="outline" className="h-7 gap-1 rounded-lg px-2 text-[11px]" onClick={()=>open({action:'restore',row})}><RotateCcw className="size-3"/>Geri al</Button>:<>
                <Button size="icon" variant="ghost" className="size-7 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" title="Düzenle" aria-label={row.number+' numaralı kaydı düzenle'} onClick={()=>open({action:'edit',row})}><Pencil className="size-3.5"/></Button>
                <Button size="icon" variant="ghost" className="size-7 rounded-lg text-muted-foreground hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-400" title="Arşive taşı" aria-label={row.number+' numaralı kaydı arşive taşı'} onClick={()=>open({action:'archive',row})}><Archive className="size-3.5"/></Button>
              </>)}
            </div>
            {canRecordCustody && !row.archived && (
              row.activeCheckout ? (
                <Button size="sm" className="h-8 shrink-0 gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700" onClick={()=>openCheckoutPanel(row.number)}>
                  <LogIn className="size-3.5"/> Giriş
                </Button>
              ) : (
                <Button size="sm" variant="outline" className="h-8 shrink-0 gap-1 rounded-lg border-primary/30 bg-primary/5 px-3 text-xs font-semibold text-primary hover:bg-primary/10" onClick={()=>openCheckoutPanel(row.number)}>
                  <LogOut className="size-3.5"/> Çıkış
                </Button>
              )
            )}
          </div>
        </li>;
      })}{!visible.length&&<li className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-card/60 px-4 py-10 text-center">
        <Box aria-hidden className="size-8 text-muted-foreground/50"/>
        <p className="text-sm font-medium text-muted-foreground">{emptyText}</p>
        {(query||scan!==null||hasFilters)&&<Button size="sm" variant="outline" className="mt-1 h-8 text-xs" onClick={()=>{setQuery('');resetFilters();clearScan();}}>Filtreyi temizle</Button>}
      </li>}</ul>}

      {message ? <div role="status" className="flex items-center justify-center p-10 text-sm text-muted-foreground">{message}</div> : <div role="region" tabIndex={0} aria-label="Silahlık listesi, yatay kaydırılabilir" className={'max-h-[72vh] overflow-auto '+(full?'':'hidden md:block')}>
        <table className="w-max min-w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-20 border-b bg-muted/80 backdrop-blur-sm">
            <tr>
              {shown.map(([key,label])=><th scope="col" key={key} className={'whitespace-nowrap px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground '+(key==='number'?'sticky left-0 z-30 border-r bg-muted/95 text-center':'')+(key==='image'?' text-center':'')}>{label}</th>)}
              <th scope="col" className="sticky right-0 z-30 whitespace-nowrap border-l bg-muted/95 px-3.5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">İşlemler</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {visible.map(r=><tr key={r.number} className="group transition-colors even:bg-muted/20 hover:bg-muted/45">
              {shown.map(([key])=>{
                const val = key === 'historySummary' ? undefined : r[key as keyof Row];
                const isStickyNo = key==='number';
                const badge = key==='status' ? statusBadgeStyle(r.status) : null;
                return <td key={key} className={'whitespace-nowrap px-3.5 py-2.5 align-middle '+(isStickyNo?'sticky left-0 z-10 border-r bg-card text-center font-mono text-xs font-semibold tabular-nums text-muted-foreground transition-colors group-hover:bg-muted':'')}>
                  {key==='number' ? `#${r.number}` :
                   key==='image' ? (r.image
                     ? <button type="button" onClick={()=>setPreview({src:r.image!,title:[r.brand,r.model].filter(Boolean).join(' ')||`#${r.number}`})} className="mx-auto block overflow-hidden rounded-xl border bg-white p-1 shadow-sm transition hover:scale-[1.03] hover:shadow-md"><img src={r.image} alt={r.model || 'Kayıt görseli'} loading="lazy" className="h-20 w-32 object-contain"/></button>
                     : <div className="mx-auto flex h-20 w-32 items-center justify-center rounded-xl border border-dashed bg-muted/30 text-muted-foreground/50"><Box aria-hidden className="size-6"/></div>) :
                   key==='model' ? (val ? <button type="button" onClick={()=>{setError('');setDetailNumber(r.number);}} className="font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline">{String(val)}</button> : <span className="text-xs text-muted-foreground/60">—</span>) :
                   key==='brand' ? (val ? <span className="font-medium text-foreground/90">{String(val)}</span> : <span className="text-xs text-muted-foreground/60">—</span>) :
                   key==='serial' ? (val ? <span className="inline-flex rounded-md border bg-muted/40 px-2 py-0.5 font-mono text-xs text-foreground">{String(val)}</span> : <span className="text-xs text-muted-foreground/60">—</span>) :
                   key==='type' ? (val ? <span className="inline-flex rounded-md bg-secondary/80 px-2 py-0.5 text-xs font-medium text-secondary-foreground">{String(val)}</span> : <span className="text-xs text-muted-foreground/60">—</span>) :
                   key==='status' && badge ? <div className="flex flex-col items-start gap-1">
                     <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.cls}`}><span className={`size-1.5 rounded-full ${badge.dot}`}/>{badge.label}</span>
                     {r.activeCheckout&&<button type="button" onClick={()=>openCheckoutPanel(r.number)} className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 hover:bg-amber-500/25 dark:text-amber-400" title={`${r.activeCheckout.takenBy} · ${r.activeCheckout.reason}`}><LogOut className="size-3"/> Çıkışta · {r.activeCheckout.reasonType}</button>}
                   </div> :
                   key==='historySummary' ? renderHistoryCell(r) :
                   key==='notes' ? (r.notes ? <button type="button" onClick={()=>{setError('');setDetailNumber(r.number);}} className="block max-w-[200px] truncate text-left text-xs text-muted-foreground hover:text-foreground" title={r.notes}>{r.notes}</button> : <span className="text-xs text-muted-foreground/60">—</span>) :
                   (typeof val === 'string' && val) ? val : <span className="text-xs text-muted-foreground/60">—</span>}
                </td>;
              })}
              <td className="sticky right-0 z-10 whitespace-nowrap border-l bg-card px-3 py-2 align-middle transition-colors group-hover:bg-muted">{actions(r)}</td>
            </tr>)}
            {!visible.length && <tr><td colSpan={shown.length+1} className="px-6 py-12 text-center">
              <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
                <Box aria-hidden className="size-8 text-muted-foreground/45"/>
                <p className="text-sm font-medium text-muted-foreground">{emptyText}</p>
                {(query||scan!==null||hasFilters)&&<Button size="sm" variant="outline" className="mt-1 h-8 text-xs" onClick={()=>{setQuery('');resetFilters();clearScan();}}>Filtreyi temizle</Button>}
              </div>
            </td></tr>}
          </tbody>
        </table>
      </div>}

      {!message && <footer className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/15 px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
        <div className="flex items-center gap-2">
          <span>Toplam <strong className="font-medium tabular-nums text-foreground">{visible.length}</strong> kayıt listeleniyor</span>
          {full&&<span className="hidden rounded-md bg-muted px-1.5 py-0.5 text-[11px] sm:inline">Tüm sütunlar</span>}
        </div>
        {status&&<span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-400" role="status">{status}</span>}
      </footer>}
    </section>
    )}

    <ArmoryDetailDialog
      row={detailRow}
      defaultActor={actorName}
      busy={busy}
      error={error}
      onClose={()=>setDetailNumber(null)}
      onEdit={row=>{setDetailNumber(null); open({action:'edit',row});}}
      onPreviewImage={(src,title)=>setPreview({src,title})}
      onAddHistory={handleAddHistory}
      onToggleResolved={handleToggleResolved}
      onDeleteHistory={handleDeleteHistory}
    />

    <Dialog open={!!editable} onOpenChange={value=>{if(!value&&!busy)setEditable(null);}}>
      {editable&&<DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-xl overflow-y-auto rounded-xl">
        <DialogHeader><DialogTitle>{{add:'Yeni kayıt',edit:'Kaydı düzenle',archive:'Kaydı listeden çıkar',restore:'Kaydı geri al'}[editable.action]}</DialogTitle>
        <DialogDescription>{isForm?'Katalog bilgilerini, faal durumunu ve açıklamasını girin.':editable.action==='archive'?'Kayıt silinmez. Arşivden geri alınabilir.':'Kayıt aktif listede tekrar görünür.'}</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={e=>{e.preventDefault();void save(Object.fromEntries(new FormData(e.currentTarget)));}}>
          {isForm?<>
            <div className="grid grid-cols-2 gap-3">
              {catalogFields.map(([key,label])=><label key={key} className="grid gap-1 text-sm font-medium">{label}{key==='model'?' *':''}<Input name={key} defaultValue={editable.row?.[key]??''} required={key==='model'} maxLength={120}/></label>)}
              <label className="col-span-2 grid gap-1 text-sm font-medium sm:col-span-1">
                Faal Durumu
                <select
                  name="status"
                  defaultValue={editable.row?.status || 'Faal'}
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {ARMORY_STATUSES.map(s=><option key={s} value={s}>{s}</option>)}
                </select>
              </label>
            </div>
            <label className="grid gap-1 text-sm font-medium">
              Açıklama / Notlar
              <textarea
                name="notes"
                defaultValue={editable.row?.notes ?? ''}
                rows={3}
                maxLength={1000}
                placeholder="Silahın genel durumu, zimmet veya özel notlar…"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </label>
          </>:<p className="rounded-md border bg-muted/40 px-3 py-2 text-sm">#{editable.row?.number} · {editable.row?.brand} {editable.row?.model}</p>}
          {isForm&&<div className="grid gap-2 rounded-md border p-3"><label className="grid gap-1 text-sm font-medium">Kayıt görseli<Input name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif" onChange={()=>setRemovePhoto(false)}/></label>
            <p className="text-xs text-muted-foreground">En fazla 15 MB. Görsel kaydedilmeden önce küçültülür.</p>
            {editable.row?.image&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={removePhoto} onChange={e=>setRemovePhoto(e.target.checked)}/>Mevcut görseli kaldır</label>}
          </div>}
          {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>setEditable(null)}>Vazgeç</Button><Button type="submit" disabled={busy}>{busy?'Kaydediliyor…':isForm?'Kaydet':editable.action==='archive'?'Arşive taşı':'Geri al'}</Button></DialogFooter>
        </form>
      </DialogContent>}
    </Dialog>

    <Dialog open={!!qr} onOpenChange={open=>{if(!open)setQr(null);}}>
      {qr&&<DialogContent className="w-[calc(100%-1.5rem)] max-w-sm rounded-xl">
        <DialogHeader>
          <DialogTitle>Envanter QR · #{qr.number}</DialogTitle>
          <DialogDescription>Siyah yüzeyler için siyah zeminli veya siyah çerçeveli QR seçip indirebilirsiniz.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-muted p-1">
          <button type="button" onClick={()=>setQr({...qr,style:'black'})} className={'rounded-md px-2.5 py-1.5 text-xs font-medium transition '+(qr.style==='black'?'bg-background text-foreground shadow-sm':'text-muted-foreground hover:text-foreground')}>Siyah Zemin</button>
          <button type="button" onClick={()=>setQr({...qr,style:'framed'})} className={'rounded-md px-2.5 py-1.5 text-xs font-medium transition '+(qr.style==='framed'?'bg-background text-foreground shadow-sm':'text-muted-foreground hover:text-foreground')}>Siyah Çerçeve</button>
        </div>
        <img src={qr.style==='black'?qr.photo:qr.framedPhoto} alt="Envanter kaydının QR kodu" width="240" height="240" className="mx-auto rounded-lg border border-black bg-black shadow-sm"/>
        <DialogFooter>
          <Button asChild variant="outline"><a href={qr.url}>Kaydı aç</a></Button>
          <Button asChild><a href={qr.style==='black'?qr.photo:qr.framedPhoto} download={`envanter-${qr.number}-${qr.style==='black'?'siyah':'cerceve'}.png`}>QR indir</a></Button>
        </DialogFooter>
      </DialogContent>}
    </Dialog>

    <Dialog open={!!preview} onOpenChange={open=>{if(!open)setPreview(null);}}>
      {preview&&<DialogContent className="w-[calc(100%-1.5rem)] max-w-2xl rounded-xl">
        <DialogHeader><DialogTitle>{preview.title}</DialogTitle></DialogHeader>
        <img src={preview.src} alt={preview.title} className="max-h-[75dvh] w-full rounded-lg border bg-white object-contain p-2"/>
      </DialogContent>}
    </Dialog>
  </main>;
}
