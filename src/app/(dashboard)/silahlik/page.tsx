"use client";

import * as React from 'react';
import QRCode from 'qrcode';
import { createPortal } from 'react-dom';
import { Archive, ClipboardList, Plus, Printer, QrCode, Search, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useStore } from '@/lib/store';
import { archiveArmoryItem, armoryDemoKey, armoryListRows, armoryPdfFields, armoryPrintRows, createArmoryDemo, findArmoryQr, isArmoryDemoHost, recordArmoryCustody, rotateArmoryQr, withoutArmorySeeds, type ArmoryDemo, type ArmoryEvent, type ArmoryItem, type ArmoryPdfField } from '@/lib/armory-demo';

const readDemo = () => {
  const saved = localStorage.getItem(armoryDemoKey);
  return saved ? withoutArmorySeeds(JSON.parse(saved) as ArmoryDemo) : createArmoryDemo();
};
const emptyItem = (): ArmoryItem => ({ id: '', name: '', serial: '', cabinet: '', accessories: '', maintenance: 'Bakım bekliyor', custody: 'available' });
const dateTime = (value: string) => new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Famagusta' }).format(new Date(value));
const custodyText = (value: ArmoryItem['custody']) => value === 'out' ? 'Teslim kaydı var' : 'İade edilmiş';
type InventoryColumn = { key: ArmoryPdfField | 'image' | 'serial' | 'maintenance' | 'cabinet'; label: string; sensitive?: boolean };
const columns: InventoryColumn[] = [
  armoryPdfFields[0], { key: 'image', label: 'Görsel' }, ...armoryPdfFields.slice(1, 6),
  { key: 'serial', label: 'Seri No', sensitive: true }, armoryPdfFields[6],
  { key: 'maintenance', label: 'Durumu' }, armoryPdfFields[7],
  { key: 'cabinet', label: 'Bulunduğu Dolap', sensitive: true }, ...armoryPdfFields.slice(8),
];

export default function ArmoryDemoPage() {
  const { currentUser, hasPermission } = useStore();
  const [local, setLocal] = React.useState(false);
  const [demo, setDemo] = React.useState<ArmoryDemo | null>(null);
  const [selection, setSelection] = React.useState<{ id: string; action: 'Teslim' | 'İade'; token?: string } | null>(null);
  const [editing, setEditing] = React.useState<ArmoryItem | null>(null);
  const [qr, setQr] = React.useState<{ id: string; url: string; image: string } | null>(null);
  const [note, setNote] = React.useState('');
  const [corrects, setCorrects] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [archived, setArchived] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [previewCount, setPreviewCount] = React.useState(0);
  const [showPreview, setShowPreview] = React.useState(false);
  const canView = !!currentUser && hasPermission('view_armory');
  const canLog = hasPermission('record_armory_custody');
  const canEdit = hasPermission('manage_armory_inventory');
  const canQr = hasPermission('manage_armory_qr');
  const sensitive = hasPermission('view_armory_sensitive');

  React.useEffect(() => { setLocal(process.env.NODE_ENV === 'development' && isArmoryDemoHost(window.location.hostname)); }, []);
  React.useEffect(() => {
    if (!local || !canView) return;
    const controller = new AbortController();
    void fetch('/api/armory-preview', { signal: controller.signal, cache: 'no-store' }).then(async response => {
      if (!response.ok || controller.signal.aborted) return;
      const { rowCount } = await response.json();
      if (!controller.signal.aborted && Number.isSafeInteger(rowCount) && rowCount > 0 && rowCount <= 2000) {
        setPreviewCount(rowCount);
        if (!new URLSearchParams(window.location.search).has('qr')) setShowPreview(true);
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [local, canView, currentUser?.id]);
  React.useEffect(() => {
    if (!local || !canView) { setDemo(null); setSelection(null); setEditing(null); setQr(null); return; }
    const reload = () => {
      try { setDemo(readDemo()); }
      catch { setMessage('Yerel deneme verileri okunamadı.'); }
    };
    reload();
    const token = new URLSearchParams(window.location.search).get('qr');
    if (token) {
      try {
        const item = findArmoryQr(readDemo(), token);
        if (item && canLog) setSelection({ id: item.id, token, action: item.custody === 'out' ? 'İade' : 'Teslim' });
        else setMessage(item ? 'Teslim ve iade kaydı yetkiniz yok.' : 'QR geçersiz veya bu tarayıcıda kayıtlı değil.');
      } catch { setMessage('QR kaydı okunamadı.'); }
    }
    const sync = (event: StorageEvent) => { if (event.key === armoryDemoKey) reload(); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [local, canView, canLog, currentUser?.id]);
  React.useEffect(() => {
    if (!local || !canView || !demo) return;
    document.body.classList.add('armory-demo-printing');
    return () => document.body.classList.remove('armory-demo-printing');
  }, [local, canView, !!demo]);

  const change = (allowed: boolean, apply: (before: ArmoryDemo) => ArmoryDemo) => {
    if (!local || !canView || !allowed) return false;
    try {
      const next = apply(readDemo());
      localStorage.setItem(armoryDemoKey, JSON.stringify(next));
      setDemo(next);
      setMessage('');
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Yerel kayıt kaydedilemedi.');
      return false;
    }
  };
  const event = (itemId: string, action: ArmoryEvent['action'], method: ArmoryEvent['method'] = 'Manuel', detail = ''): ArmoryEvent => ({
    id: crypto.randomUUID(), itemId, action, method, note: detail.trim().slice(0, 500), actor: currentUser?.name || 'Demo kullanıcı', timestamp: new Date().toISOString(),
  });
  const closeForms = () => { setSelection(null); setEditing(null); setCorrects(''); setNote(''); };
  if (!local || !canView) return <p className="rounded-lg border p-5 text-sm">Silahlık denemesi yalnızca localhost’ta ve görüntüleme yetkisiyle açılır.</p>;
  if (!demo) return <p className="text-sm">{message || 'Deneme kayıtları yükleniyor…'}</p>;
  const selected = demo.items.find(item => item.id === selection?.id && !item.archived);
  const list = armoryListRows(demo, archived, search, sensitive);
  const previewRows = showPreview ? Array.from({ length: previewCount }, (_, index) => index + 1)
    .filter(index => !search.trim() || `Anonim kayıt ${index}`.toLocaleLowerCase('tr-TR').includes(search.trim().toLocaleLowerCase('tr-TR'))) : [];
  const visibleColumns = columns.filter(column => !column.sensitive || sensitive);
  const record = (action: 'Teslim' | 'İade') => {
    if (!selection) return;
    if (change(canLog, before => {
      if (selection.token && findArmoryQr(before, selection.token)?.id !== selection.id) throw new Error('QR artık geçerli değil.');
      return recordArmoryCustody(before, event(selection.id, action, selection.token ? 'QR' : 'Manuel', note));
    })) { setSelection(null); setNote(''); setMessage(`${action} kaydı işlendi.`); }
  };
  const saveItem = () => {
    if (!editing || ![editing.details?.brand, editing.details?.model].some(value => value?.trim())) return;
    const id = editing.id || crypto.randomUUID();
    if (change(canEdit, before => {
      const current = before.items.find(item => item.id === id);
      if (editing.id && (!current || current.archived)) throw new Error('Kayıt artık düzenlenemiyor.');
      const details = Object.fromEntries(Object.entries(editing.details || {}).map(([key, value]) => [key, value.trim()])) as ArmoryItem['details'];
      if (!sensitive && details) for (const key of ['assignedPerson', 'location'] as const) {
        if (current?.details?.[key]) details[key] = current.details[key];
        else delete details[key];
      }
      const item: ArmoryItem = { ...editing, details, id, name: [details?.brand, details?.model].filter(Boolean).join(' '), serial: sensitive ? editing.serial.trim() : current?.serial || '', cabinet: sensitive ? editing.cabinet.trim() : current?.cabinet || '', custody: current?.custody || 'available', qr: current?.qr, archived: current?.archived };
      if (item.serial && before.items.some(row => row.id !== id && row.serial.toLocaleUpperCase('tr-TR') === item.serial.toLocaleUpperCase('tr-TR'))) throw new Error('Bu seri numarası zaten kayıtlı.');
      const action = item.maintenance === 'Arızalı' ? 'Arıza' : 'Bakım';
      return {
        items: current ? before.items.map(row => row.id === id ? item : row) : [...before.items, item],
        events: current && current.maintenance === item.maintenance && !note.trim() ? before.events : [event(id, action, 'Manuel', note || item.maintenance), ...before.events],
      };
    })) { setEditing(null); setNote(''); }
  };
  const showQr = async (item: ArmoryItem, renew: boolean) => {
    if (!canQr) return;
    let token = item.qr;
    if (!token || renew) {
      const next = crypto.randomUUID();
      if (!change(canQr, before => rotateArmoryQr(before, item.id, next, event(item.id, token ? 'QR yenilendi' : 'QR oluşturuldu')))) return;
      token = next;
    }
    try {
      const url = new URL('/silahlik', location.origin);
      url.searchParams.set('qr', token);
      setQr({ id: item.id, url: url.toString(), image: await QRCode.toDataURL(url.toString(), { margin: 2, width: 240 }) });
    } catch { setMessage('QR görseli hazırlanamadı.'); }
  };

  return <main className="min-w-0 space-y-4 pb-8">
    <style>{`#armory-demo-print{display:none}@media print{@page{size:A4 portrait;margin:12mm}body.armory-demo-printing>*:not(#armory-demo-print){display:none!important}body.armory-demo-printing>#armory-demo-print{display:block!important;color:#111;background:#fff;font:12pt Arial,sans-serif}#armory-demo-print table{width:100%;border-collapse:collapse}#armory-demo-print th,#armory-demo-print td{border-bottom:1px solid #bbb;text-align:left;padding:8px}#armory-demo-print tr{break-inside:avoid}}`}</style>
    {createPortal(<section id="armory-demo-print" aria-hidden="true"><h1>Silahlık · Envanter Listesi</h1><p>Yerel önizleme</p><table><thead><tr><th>Kayıt</th><th>Teslim / İade</th><th>Bakım</th></tr></thead><tbody>{armoryPrintRows(demo).map((item, index) => <tr key={index}><td>{item.name}</td><td>{custodyText(item.custody)}</td><td>{item.maintenance}</td></tr>)}</tbody></table></section>, document.body)}
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
      <div><h1 className="flex items-center gap-2 text-2xl font-bold"><ShieldCheck className="h-6 w-6" />Silahlık</h1><p className="text-sm text-muted-foreground">Envanter ve gerçekleşen teslim / iade kayıtları</p></div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={showPreview} onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />A4 Liste</Button>
        {canEdit && <Button onClick={() => { closeForms(); setShowPreview(false); setArchived(false); setEditing(emptyItem()); }}><Plus className="mr-2 h-4 w-4" />Kayıt Ekle</Button>}
      </div>
    </header>
    <p className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">Yerel önizleme · Gerçek envanter kaydı girilmemelidir.</p>
    {message && <p role="status" className="rounded-lg border bg-muted p-3 text-sm">{message}</p>}
    <div className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
        <div className="flex flex-wrap items-center gap-2">
          {previewCount > 0 && <Button size="sm" variant={showPreview ? 'default' : 'outline'} aria-pressed={showPreview} onClick={() => { closeForms(); setSearch(''); setShowPreview(true); }}>Excel Önizleme</Button>}
          <Button size="sm" variant={!showPreview && !archived ? 'default' : 'outline'} aria-pressed={!showPreview && !archived} onClick={() => { setShowPreview(false); setArchived(false); }}>Aktif</Button>
          <Button size="sm" variant={!showPreview && archived ? 'default' : 'outline'} aria-pressed={!showPreview && archived} onClick={() => { setShowPreview(false); setArchived(true); }}>Arşiv</Button>
          <span className="text-xs text-muted-foreground">{showPreview ? `${previewRows.length} anonim satır` : `${list.length} kayıt`}</span>
        </div>
        <label className="relative w-full sm:w-64"><Search aria-hidden="true" className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Envanter listesinde ara" className="h-9 pl-8" placeholder="Listede ara…" value={search} onChange={e => setSearch(e.target.value)} /></label>
      </div>
      {showPreview && <p className="border-b bg-muted/30 px-3 py-2 text-xs">Salt okunur önizleme: Excel’deki satır sayısı gösterilir. Gerçek alanlar aktarılmadı.</p>}
      <div role="region" tabIndex={0} aria-label="Envanter tablosu" className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="whitespace-nowrap border-b bg-muted/50 text-xs text-muted-foreground">
          <tr>{visibleColumns.map(column => <th scope="col" key={column.key} className={`px-3 py-3 ${column.key === 'number' ? 'sticky left-0 z-10 bg-muted' : ''}`}>{column.label}</th>)}<th scope="col" className="px-3 py-3">Teslim / İade</th><th scope="col" className="px-3 py-3">İşlemler</th></tr>
        </thead>
        <tbody className="divide-y">
      {showPreview ? previewRows.map(number => <tr key={number} className="even:bg-muted/20">
        {visibleColumns.map(({ key }) => key === 'number'
          ? <th key={key} scope="row" className="sticky left-0 bg-card px-3 py-2 font-semibold">{number}</th>
          : <td key={key} className="whitespace-nowrap px-3 py-2 text-muted-foreground">{key === 'model' ? 'Anonim kayıt' : '—'}</td>)}
        <td className="px-3 py-2 text-muted-foreground">—</td><td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">Salt okunur</td>
      </tr>) : list.map(item => <tr key={item.id} className="align-middle even:bg-muted/20">
        {visibleColumns.map(({ key }) => {
          if (key === 'number') return <th key={key} scope="row" className="sticky left-0 bg-card px-3 py-2 font-semibold">{item.details?.number || demo.items.findIndex(row => row.id === item.id) + 1}</th>;
          if (key === 'image') return <td key={key} className="px-3 py-2">{item.image && /^data:image\/(?:png|jpeg|webp);base64,/.test(item.image) ? <img className="h-9 w-9 min-w-9 rounded object-cover" src={item.image} alt="" /> : '—'}</td>;
          const value = key === 'serial' || key === 'cabinet' || key === 'maintenance' ? item[key] : item.details?.[key] || (key === 'model' && !item.details?.brand ? item.name : key === 'optic' ? item.accessories : '');
          return <td key={key} className="max-w-48 whitespace-normal break-words px-3 py-2">{value || '—'}</td>;
        })}
        <td className="px-3 py-2"><span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium ${item.custody === 'out' ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'}`}>{custodyText(item.custody)}</span></td>
        <td className="min-w-40 px-3 py-2">{!item.archived && <div className="flex flex-wrap gap-1.5">
          {canLog && <Button size="sm" onClick={() => { closeForms(); setSelection({ id: item.id, action: item.custody === 'out' ? 'İade' : 'Teslim' }); }}>{item.custody === 'out' ? 'İade Kaydı' : 'Teslim Kaydı'}</Button>}
          {canQr && <Button size="sm" variant="outline" onClick={() => void showQr(item, false)}><QrCode className="mr-1 h-4 w-4" />{item.qr ? 'QR Göster' : 'QR Oluştur'}</Button>}
          {canEdit && <Button size="sm" variant="outline" onClick={() => { closeForms(); setEditing({ ...item, details: item.details || { model: item.name, optic: item.accessories }, ...(!sensitive ? { serial: '', cabinet: '' } : {}) }); }}>Düzenle</Button>}
          {canEdit && <Button size="sm" variant="ghost" disabled={item.custody === 'out'} onClick={() => {
            if (window.confirm('Kayıt arşive alınsın mı? İşlem geçmişi korunur.')) change(canEdit, before => archiveArmoryItem(before, event(item.id, 'Arşiv')));
          }}><Archive className="mr-1 h-4 w-4" />Arşivle</Button>}
        </div>}</td>
      </tr>)}
      {!(showPreview ? previewRows.length : list.length) && <tr><td colSpan={visibleColumns.length + 2} className="p-5 text-muted-foreground">{search.trim() ? 'Aramayla eşleşen kayıt yok.' : 'Henüz envanter kaydı yok.'}</td></tr>}
        </tbody>
      </table>
      </div>
    </div>
    {selected && selection && canLog && <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">{selected.name} · {selection?.token ? 'QR kaydı' : 'Manuel kayıt'}</h2>
      <p className="text-sm text-muted-foreground">Yalnızca gerçekleşmiş işlemi kaydedin.</p>
      <Input aria-label="Açıklama" placeholder="İsteğe bağlı açıklama" maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
      <div className="flex gap-2"><Button variant="outline" onClick={() => { setSelection(null); setNote(''); }}>Vazgeç</Button><Button onClick={() => record(selection.action)}>{selection.action === 'İade' ? 'İadeyi Kaydet' : 'Teslimi Kaydet'}</Button></div>
    </section>}
    {editing && canEdit && <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">{editing.id ? 'Envanter / Bakım Düzenle' : 'Yeni Envanter Kaydı'}</h2>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {armoryPdfFields.filter(field => !('sensitive' in field) || sensitive).map(field => <label key={field.key} className="space-y-1 text-xs font-medium">{field.label}<Input maxLength={field.key === 'description' ? 500 : 100} value={editing.details?.[field.key] || ''} onChange={e => setEditing({ ...editing, details: { ...editing.details, [field.key]: e.target.value } })} /></label>)}
        {sensitive && <><Input aria-label="Seri numarası" placeholder="Örnek seri numarası" maxLength={60} value={editing.serial} onChange={e => setEditing({ ...editing, serial: e.target.value })} /><Input aria-label="Dolap" placeholder="Örnek dolap" maxLength={60} value={editing.cabinet} onChange={e => setEditing({ ...editing, cabinet: e.target.value })} /></>}
        <label className="flex items-center gap-2 text-sm">Bakım durumu<select className="rounded-md border bg-background p-2" value={editing.maintenance} onChange={e => setEditing({ ...editing, maintenance: e.target.value as ArmoryItem['maintenance'] })}>{['Kontrol edildi', 'Bakım bekliyor', 'Arızalı'].map(status => <option key={status}>{status}</option>)}</select></label>
        <Input aria-label="Demo görseli" type="file" accept="image/png,image/jpeg,image/webp" onChange={e => {
          const file = e.target.files?.[0];
          if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 200 * 1024) { if (file) setMessage('En fazla 200 KB PNG, JPEG veya WebP seçin.'); return; }
          const reader = new FileReader();
          reader.onload = () => setEditing(value => value?.id === editing.id && value ? { ...value, image: String(reader.result) } : value);
          reader.readAsDataURL(file);
        }} />
        <Input className="sm:col-span-2" aria-label="Bakım veya arıza notu" placeholder="Bakım / arıza notu (isteğe bağlı)" maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
      </div>
      <div className="flex gap-2"><Button variant="outline" onClick={() => { setEditing(null); setNote(''); }}>Vazgeç</Button><Button onClick={saveItem} disabled={![editing.details?.brand, editing.details?.model].some(value => value?.trim())}>Kaydet</Button></div>
    </section>}
    {qr && canQr && <section className="space-y-2 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">Deneme QR Kodu</h2><img src={qr.image} alt="Teslim / iade kayıt QR kodu" className="h-44 w-44" />
      <p className="text-sm text-muted-foreground">Localhost QR kodu yalnızca bu cihaz ve tarayıcıdaki deneme kaydıyla çalışır.</p>
      <div className="flex flex-wrap gap-2"><Button variant="outline" asChild><a href={qr.url}>QR Bağlantısını Dene</a></Button><Button variant="outline" onClick={() => {
        const item = demo.items.find(row => row.id === qr.id);
        if (item && window.confirm('Eski QR kodu geçersiz olacak. Yenilensin mi?')) void showQr(item, true);
      }}>QR Yenile</Button><Button variant="ghost" onClick={() => setQr(null)}>Kapat</Button></div>
    </section>}
    <section className="rounded-xl border bg-card p-4">
      <h2 className="mb-2 flex items-center gap-2 font-semibold"><ClipboardList className="h-4 w-4" />İşlem Geçmişi</h2>
      {!demo.events.length && <p className="text-sm text-muted-foreground">Henüz işlem kaydı yok.</p>}
      <div className="max-h-72 divide-y overflow-auto">
        {demo.events.map(row => <div key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm"><div><strong>{row.action}</strong> · {demo.items.find(item => item.id === row.itemId)?.name} · {row.method}<p className="whitespace-pre-wrap break-words text-muted-foreground">{row.note}</p></div><div className="text-right"><div>{row.actor}</div><time dateTime={row.timestamp}>{dateTime(row.timestamp)}</time>{canEdit && <Button size="sm" variant="ghost" onClick={() => { closeForms(); setCorrects(row.id); }}>Düzeltme Ekle</Button>}</div></div>)}
      </div>
      {corrects && canEdit && <div className="mt-3 flex flex-wrap gap-2"><Input aria-label="Düzeltme notu" placeholder="Düzeltme notu" maxLength={500} value={note} onChange={e => setNote(e.target.value)} /><Button variant="outline" onClick={() => { setNote(''); setCorrects(''); }}>Vazgeç</Button><Button disabled={!note.trim()} onClick={() => {
        if (change(canEdit, before => {
          const previous = before.events.find(row => row.id === corrects);
          if (!previous) throw new Error('İşlem bulunamadı.');
          return { ...before, events: [{ ...event(previous.itemId, 'Düzeltme', 'Manuel', note), corrects }, ...before.events] };
        })) { setNote(''); setCorrects(''); }
      }}>Düzeltmeyi Kaydet</Button></div>}
    </section>
  </main>;
}
