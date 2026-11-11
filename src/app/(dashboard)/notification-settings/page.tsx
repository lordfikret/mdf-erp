"use client";

import * as React from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, Loader2, RefreshCw, Save, Trash2 } from 'lucide-react';
import { collection, deleteDoc, doc, getDocs, limit, orderBy, query, writeBatch } from 'firebase/firestore';
import { useStore } from '@/lib/store';
import { db } from '@/lib/firebase/config';
import { normalizeNotificationPreferences, notificationAllowed, notificationKind, notificationKinds, notificationGroups, notificationVisible, canUseNotifications, type NotificationChannel, type NotificationPreferences } from '@/lib/notification-preferences';
import { notificationDestination, type TaskNotification } from '@/lib/task-notifications';
import { TaskNotificationBell } from '@/components/task-notification-bell';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';

const channels: { id: NotificationChannel; label: string }[] = [{ id: 'site', label: 'Site içi' }, { id: 'push', label: 'Telefon' }, { id: 'email', label: 'E-posta' }];

export default function NotificationSettingsPage() {
  const { currentUser, hasPermission, saveNotificationPreferences } = useStore();
  const { toast } = useToast();
  const [draft, setDraft] = React.useState<NotificationPreferences>(() => normalizeNotificationPreferences(undefined));
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [items, setItems] = React.useState<TaskNotification[]>([]);
  const [error, setError] = React.useState('');
  const lock = React.useRef(false), owner = React.useRef<string>(), requestVersion = React.useRef(0);
  const allowed = !!currentUser && canUseNotifications(hasPermission);
  const preferences = normalizeNotificationPreferences(currentUser?.notificationPreferences);
  const siteEnabled = notificationKinds.some(kind => notificationVisible(kind, hasPermission) && preferences[kind].site);
  const groups = notificationGroups.filter(group => group.rows.some(row => notificationVisible(row.kind, hasPermission)));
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
  return <div className="mx-auto max-w-5xl space-y-5 pb-8">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="flex items-center gap-2 text-2xl font-bold"><Bell className="h-6 w-6" />Bildirim Ayarları</h1><Button disabled={!dirty || saving} onClick={() => void save()}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Kaydet</Button></header>
    {groups.map(group => <section key={group.label} className="overflow-hidden rounded-xl border bg-card">
      <div className="border-b px-4 py-3 font-semibold">{group.label}</div>
      <div className="hidden grid-cols-[1fr_repeat(3,100px)] gap-2 border-b bg-muted/40 px-4 py-3 text-center text-sm font-medium sm:grid"><span className="text-left">Bildirim türü</span>{channels.map(channel => <span key={channel.id}>{channel.label}</span>)}</div>
      {group.rows.map(row => <div key={row.kind} className="grid gap-3 border-b p-4 last:border-0 sm:grid-cols-[1fr_repeat(3,100px)] sm:items-center sm:gap-2"><span className="text-sm font-medium">{row.label}</span><div className="grid grid-cols-3 gap-3 sm:contents">{channels.map(channel => <label key={channel.id} className="flex flex-col items-center gap-2 text-xs"><span className="sm:hidden">{channel.label}</span><Switch checked={draft[row.kind][channel.id]} disabled={saving} aria-label={`${row.label} · ${channel.label}`} onCheckedChange={checked => { setDraft(previous => ({ ...previous, [row.kind]: { ...previous[row.kind], [channel.id]: checked } })); setDirty(true); }} /></label>)}</div></div>)}
    </section>)}
    <div className="overflow-hidden rounded-xl border bg-card"><TaskNotificationBell settingsMode /></div>
    <section className="overflow-hidden rounded-xl border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b p-3"><h2 className="font-semibold">Son Bildirimler <span className="text-xs font-normal text-muted-foreground">(son 30 kayıt)</span></h2><div className="flex flex-wrap gap-1"><Button variant="ghost" size="sm" disabled={saving || !visible.some(item => !item.read)} onClick={() => void manage('read')}><CheckCheck className="mr-1 h-4 w-4" />Okundu</Button><Button variant="ghost" size="sm" disabled={saving || !visible.some(item => item.read)} onClick={() => void manage('clean')}>Okunanları temizle</Button><Button variant="ghost" size="icon" aria-label="Bildirimleri yenile" disabled={loading || !siteEnabled} onClick={() => void load()}><RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} /></Button></div></header>
      <div className="max-h-[50dvh] divide-y overflow-y-auto">{visible.map(item => <div key={item.id} className={`flex items-start gap-2 p-3 ${item.read ? '' : 'bg-primary/5'}`}><Link className="min-w-0 flex-1" href={notificationDestination(item)} onClick={() => { if (!item.read) { const batch = writeBatch(db); batch.update(doc(db, 'users', currentUser.id, 'taskNotifications', item.id), { read: true }); void batch.commit().catch(() => {}); } }}><div className="text-sm font-semibold">{item.title}</div><p className="break-words text-sm text-muted-foreground">{item.body}</p><time className="text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleString('tr-TR', { timeZone: 'Asia/Famagusta' })}</time></Link><Button size="icon" variant="ghost" aria-label="Bildirimi sil" disabled={saving} onClick={() => void manage('delete', item.id)}><Trash2 className="h-4 w-4" /></Button></div>)}</div>
      {error && <p role="alert" className="p-4 text-sm text-destructive">{error}</p>}
      {!loading && !visible.length && <p className="p-4 text-sm text-muted-foreground">{siteEnabled ? 'Gösterilecek bildirim yok.' : 'Site içi bildirimler kapalı.'}</p>}
    </section>
  </div>;
}
