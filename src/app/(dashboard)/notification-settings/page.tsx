"use client";

import * as React from 'react';
import Link from 'next/link';
import { Bell, BellOff, CheckCheck, Clock3, Loader2, RefreshCw, Save, ShieldAlert, Smartphone, Trash2 } from 'lucide-react';
import { collection, deleteDoc, doc, getDocs, limit, orderBy, query, writeBatch } from 'firebase/firestore';
import { useStore } from '@/lib/store';
import { auth, db } from '@/lib/firebase/config';
import { normalizeNotificationPreferences, notificationAllowed, notificationKind, notificationKinds, notificationGroups, notificationVisible, canUseNotifications, type NotificationChannel, type NotificationPreferences } from '@/lib/notification-preferences';
import { notificationDestination, type TaskNotification } from '@/lib/task-notifications';
import { TaskNotificationBell } from '@/components/task-notification-bell';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';

const channels: { id: NotificationChannel; label: string }[] = [{ id: 'site', label: 'Bildirim İkonu' }, { id: 'push', label: 'Telefon' }, { id: 'email', label: 'E-posta' }];

export default function NotificationSettingsPage() {
  const { currentUser, hasPermission, saveNotificationPreferences } = useStore();
  const { toast } = useToast();
  const [draft, setDraft] = React.useState<NotificationPreferences>(() => normalizeNotificationPreferences(undefined));
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [items, setItems] = React.useState<TaskNotification[]>([]);
  const [error, setError] = React.useState('');
  const [selectedGroup, setSelectedGroup] = React.useState('Görevlerim');
  const [muteState, setMuteState] = React.useState<{ muted: boolean; expiresAt: string | null; mutedByName: string | null } | null>(null);
  const [muteDuration, setMuteDuration] = React.useState<string>('60');
  const [muteBusy, setMuteBusy] = React.useState(false);
  const isAdmin = currentUser?.role === 'Admin';
  const lock = React.useRef(false), owner = React.useRef<string>(), requestVersion = React.useRef(0);
  const allowed = !!currentUser && canUseNotifications(hasPermission);
  const preferences = normalizeNotificationPreferences(currentUser?.notificationPreferences);
  const siteEnabled = notificationKinds.some(kind => notificationVisible(kind, hasPermission) && preferences[kind].site);
  const groups = notificationGroups.filter(group => group.rows.some(row => notificationVisible(row.kind, hasPermission)));
  const activeGroup = groups.find(group => group.label === selectedGroup) || groups[0];
  React.useEffect(() => {
    if (new URLSearchParams(window.location.search).get('group') === 'shipments') setSelectedGroup('Sevkiyatlar');
  }, []);
  React.useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    (async () => {
      try {
        const user = auth.currentUser;
        if (!user) return;
        const token = await user.getIdToken();
        const res = await fetch('/api/notifications/global-mute', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (active) setMuteState({ muted: Boolean(data.muted), expiresAt: data.expiresAt || null, mutedByName: data.mutedByName || null });
      } catch { /* silent */ }
    })();
    return () => { active = false; };
  }, [isAdmin, currentUser?.id]);
  const toggleGlobalMute = async (nextMuted: boolean) => {
    if (!isAdmin || muteBusy) return;
    setMuteBusy(true);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('E-posta oturumu bulunamadı.');
      const token = await user.getIdToken();
      const durationMinutes = nextMuted && muteDuration !== 'none' ? Number(muteDuration) : null;
      const res = await fetch('/api/notifications/global-mute', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ muted: nextMuted, durationMinutes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'İşlem tamamlanamadı.');
      setMuteState({ muted: Boolean(data.muted), expiresAt: data.expiresAt || null, mutedByName: data.mutedByName || null });
      toast({
        title: data.muted ? 'Bildirimler ve e-postalar duraklatıldı' : 'Bildirimler ve e-postalar tekrar aktif',
        description: data.muted
          ? (data.expiresAt ? `${new Date(data.expiresAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} saatine kadar kimseye bildirim veya e-posta gitmeyecek.` : 'Siz tekrar açana kadar kimseye bildirim veya e-posta gitmeyecek.')
          : 'Sistem normal bildirim ve e-posta gönderimine döndü.',
      });
    } catch (e) {
      toast({ title: 'İşlem yapılamadı', description: e instanceof Error ? e.message : 'Tekrar deneyin.', variant: 'destructive' });
    } finally {
      setMuteBusy(false);
    }
  };
  React.useEffect(() => {
    if (owner.current !== currentUser?.id || !dirty) {
      setDraft(normalizeNotificationPreferences(currentUser?.notificationPreferences));
      if (owner.current !== currentUser?.id) setDirty(false);
      owner.current = currentUser?.id;
    }
  }, [currentUser?.id, currentUser?.notificationPreferences, dirty]);
  const load = React.useCallback(async () => {
    if (!currentUser || !allowed || !siteEnabled) return;
    const version = ++requestVersion.current;
    setLoading(true); setError('');
    try {
      const snapshot = await getDocs(query(collection(db, 'users', currentUser.id, 'taskNotifications'), orderBy('createdAt', 'desc'), limit(30)));
      if (version === requestVersion.current) setItems(snapshot.docs.map(item => ({ ...item.data(), id: item.id } as TaskNotification)));
    } catch { if (version === requestVersion.current) setError('Bildirimler yüklenemedi. Yeniden deneyin.'); }
    finally { if (version === requestVersion.current) setLoading(false); }
  }, [currentUser?.id, allowed, siteEnabled]);
  React.useEffect(() => { setItems([]); void load(); return () => { requestVersion.current++; }; }, [load]);
  if (!allowed) return <div role="alert" className="rounded-xl border p-6 text-sm">Bildirim ayarlarını görüntüleme yetkiniz bulunmuyor.</div>;
  const visible = items.filter(item => notificationVisible(notificationKind(item), hasPermission) && notificationAllowed(preferences, notificationKind(item), 'site'));
  const save = async () => {
    if (lock.current) return; lock.current = true; setSaving(true);
    try { await saveNotificationPreferences(draft); setDirty(false); toast({ title: 'Bildirim tercihleri kaydedildi' }); }
    catch (error) { toast({ title: 'Tercihler kaydedilemedi', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' }); }
    finally { lock.current = false; setSaving(false); }
  };
  const manage = async (action: 'read' | 'clean' | 'delete', id?: string) => {
    if (lock.current) return; lock.current = true; setSaving(true);
    try {
      if (action === 'delete' && id) await deleteDoc(doc(db, 'users', currentUser.id, 'taskNotifications', id));
      else {
        const batch = writeBatch(db);
        visible.filter(item => action === 'read' ? !item.read : item.read).forEach(item => {
          const ref = doc(db, 'users', currentUser.id, 'taskNotifications', item.id);
          if (action === 'read') batch.update(ref, { read: true }); else batch.delete(ref);
        });
        await batch.commit();
      }
      setItems(previous => action === 'delete' ? previous.filter(item => item.id !== id) : action === 'clean' ? previous.filter(item => !visible.some(row => row.id === item.id && row.read)) : previous.map(item => visible.some(row => row.id === item.id) ? { ...item, read: true } : item));
    } catch { toast({ title: 'Bildirim işlemi tamamlanamadı', variant: 'destructive' }); }
    finally { lock.current = false; setSaving(false); }
  };
  return <div className="mx-auto max-w-6xl space-y-5 pb-8">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="flex items-center gap-2 text-2xl font-bold"><Bell className="h-6 w-6" />Bildirim Ayarları</h1><div className="flex items-center gap-3">{dirty && <span role="status" className="text-xs text-amber-600">Kaydedilmemiş değişiklikler</span>}<Button disabled={!dirty || saving} onClick={() => void save()}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Kaydet</Button></div></header>
    {isAdmin && (
      <section className={`rounded-2xl border p-4 shadow-sm transition-colors ${muteState?.muted ? 'border-amber-500/60 bg-amber-500/10' : 'bg-card'}`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl ${muteState?.muted ? 'bg-amber-500 text-white' : 'bg-muted text-muted-foreground'}`}>
              {muteState?.muted ? <BellOff className="size-5" /> : <ShieldAlert className="size-5" />}
            </div>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold">Admin Test / Sessiz Modu</h2>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${muteState?.muted ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'}`}>
                  {muteState?.muted ? 'Duraklatıldı' : 'Normal (Aktif)'}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {muteState?.muted
                  ? `Tüm kullanıcılara giden telefon bildirimleri, iş akışı bildirimleri ve e-postalar geçici olarak engellendi.${muteState.expiresAt ? ` Otomatik bitiş: ${new Date(muteState.expiresAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}` : ' (Elle kapatana kadar)'}${muteState.mutedByName ? ` · ${muteState.mutedByName}` : ''}`
                  : 'Deneme veya test yaparken diğer kullanıcılara bildirim ve e-posta gitmesini tek tıkla geçici olarak duraklatabilirsiniz.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {!muteState?.muted && (
              <select
                aria-label="Duraklatma süresi"
                value={muteDuration}
                disabled={muteBusy}
                onChange={e => setMuteDuration(e.target.value)}
                className="h-9 rounded-lg border bg-background px-2.5 text-xs font-medium shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="30">30 dakika</option>
                <option value="60">1 saat</option>
                <option value="120">2 saat</option>
                <option value="240">4 saat</option>
                <option value="none">Ben kapatana kadar</option>
              </select>
            )}
            <Button
              type="button"
              size="sm"
              disabled={muteBusy}
              variant={muteState?.muted ? 'default' : 'outline'}
              onClick={() => void toggleGlobalMute(!muteState?.muted)}
              className={muteState?.muted ? 'h-9 gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700' : 'h-9 gap-1.5 border-amber-500/50 text-amber-700 hover:bg-amber-500/10 dark:text-amber-400'}
            >
              {muteBusy ? <Loader2 className="size-4 animate-spin" /> : muteState?.muted ? <Bell className="size-4" /> : <BellOff className="size-4" />}
              {muteState?.muted ? 'Bildirimleri Tekrar Aç' : 'Bildirim & Mailleri Duraklat'}
            </Button>
          </div>
        </div>
      </section>
    )}
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
    <div className="min-w-0 space-y-5">
    <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <nav aria-label="Bildirim kategorileri" className="grid grid-cols-2 gap-2 border-b bg-muted/30 p-3 sm:grid-cols-3 xl:grid-cols-5">{groups.map(group => <button key={group.label} type="button" aria-pressed={activeGroup?.label === group.label} onClick={() => setSelectedGroup(group.label)} className={`min-h-11 rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeGroup?.label === group.label ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}>{group.label}</button>)}</nav>
      <h2 className="px-4 py-4 text-lg font-semibold">{activeGroup?.label}</h2>
      <div className="hidden grid-cols-[minmax(0,1fr)_repeat(3,86px)] gap-2 border-y bg-muted/30 px-4 py-3 text-center text-xs font-semibold md:grid"><span className="text-left">Bildirim türü</span>{channels.map(channel => <span key={channel.id}>{channel.label}</span>)}</div>
      {activeGroup?.rows.filter(row => notificationVisible(row.kind, hasPermission)).map(row => <div key={row.kind} className="grid grid-cols-3 gap-3 border-b p-4 last:border-0 md:grid-cols-[minmax(0,1fr)_repeat(3,86px)] md:items-center md:gap-2"><div className="col-span-3 text-sm font-medium md:col-span-1">{row.label}</div>{channels.map(channel => <label key={channel.id} className="flex min-h-14 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg bg-muted/30 px-1 py-2 text-center text-xs md:min-h-10 md:bg-transparent md:px-0"><span className="md:hidden">{channel.label}</span><Switch checked={draft[row.kind][channel.id]} disabled={saving} aria-label={`${row.label} · ${channel.label}`} onCheckedChange={checked => { setDraft(previous => ({ ...previous, [row.kind]: { ...previous[row.kind], [channel.id]: checked } })); setDirty(true); }} /></label>)}</div>)}
      {activeGroup?.label === 'Görevlerim' && <div className="flex items-start gap-2 border-t bg-muted/20 p-4 text-xs leading-relaxed text-muted-foreground"><Clock3 className="mt-0.5 h-4 w-4 shrink-0" /><p>Yaklaşan: bir gün önce; aynı gün için de kontrol edilir. Geciken: tamamlanana kadar günde bir kez. Kontrol saati 09:00, Kıbrıs saati.</p></div>}
    </section>
    <section className="overflow-hidden rounded-xl border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b p-3"><h2 className="font-semibold">Son Bildirimler <span className="text-xs font-normal text-muted-foreground">(son 30 kayıt)</span></h2><div className="flex flex-wrap gap-1"><Button variant="ghost" size="sm" disabled={saving || !visible.some(item => !item.read)} onClick={() => void manage('read')}><CheckCheck className="mr-1 h-4 w-4" />Okundu</Button><Button variant="ghost" size="sm" disabled={saving || !visible.some(item => item.read)} onClick={() => void manage('clean')}>Okunanları temizle</Button><Button variant="ghost" size="icon" aria-label="Bildirimleri yenile" disabled={loading || !siteEnabled} onClick={() => void load()}><RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} /></Button></div></header>
      <div className="max-h-[50dvh] divide-y overflow-y-auto">{visible.map(item => <div key={item.id} className={`flex items-start gap-2 p-3 ${item.read ? '' : 'bg-primary/5'}`}><Link className="min-w-0 flex-1" href={notificationDestination(item)} onClick={() => { if (!item.read) { const batch = writeBatch(db); batch.update(doc(db, 'users', currentUser.id, 'taskNotifications', item.id), { read: true }); void batch.commit().catch(() => {}); } }}><div className="text-sm font-semibold">{item.title}</div><p className="break-words text-sm text-muted-foreground">{item.body}</p><time className="text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleString('tr-TR', { timeZone: 'Asia/Famagusta' })}</time></Link><Button size="icon" variant="ghost" aria-label="Bildirimi sil" disabled={saving} onClick={() => void manage('delete', item.id)}><Trash2 className="h-4 w-4" /></Button></div>)}</div>
      {error && <p role="alert" className="p-4 text-sm text-destructive">{error}</p>}
      {!loading && !visible.length && <p className="p-4 text-sm text-muted-foreground">{siteEnabled ? 'Gösterilecek bildirim yok.' : 'Bildirim ikonuna gelen bildirimler kapalı.'}</p>}
    </section>
    </div>
    <aside className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm lg:sticky lg:top-4"><h2 className="flex items-center gap-2 border-b p-4 font-semibold"><Smartphone className="h-4 w-4" />Telefon Bildirimleri</h2><TaskNotificationBell settingsMode /></aside>
    </div>
  </div>;
}
