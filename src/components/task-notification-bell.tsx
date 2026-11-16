"use client";

import * as React from "react";
import Link from "next/link";
import { normalizeNotificationPreferences, notificationAllowed, notificationKind, notificationKinds, notificationVisible, canUseNotifications } from "@/lib/notification-preferences";
import { useRouter } from "next/navigation";
import { Bell, BellOff, CheckCheck, Loader2, Trash2 } from "lucide-react";
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  writeBatch,
  deleteDoc,
} from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Switch } from '@/components/ui/switch';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { useStore } from "@/lib/store";
import { auth, db } from "@/lib/firebase/config";
import { onAuthStateChanged } from 'firebase/auth';
import { pushAccountOwner } from '@/lib/push-account-state';
import {
  devicePushEnabled,
  disableDevicePush,
  enableDevicePush,
  flushTaskPushOutbox,
  synchronizePushAccount,
  testDevicePush,
  pushAfterLogoutEnabled,
  setPushAfterLogout,
} from "@/lib/push-client";
import {
  notificationDeviceSupport,
  notificationDestination,
  type TaskNotification,
} from "@/lib/task-notifications";

/** Observe session restoration without changing login/persistence. Logout silences the worker. */
export function PushAccountGuard() {
  const { currentUser, isLoading } = useStore();
  const [session, setSession] = React.useState<{ ready: boolean; email: string | null }>({ ready: false, email: null });
  React.useEffect(() => onAuthStateChanged(auth, user => setSession({ ready: true, email: user?.email || null })), []);
  React.useEffect(() => {
    if ('serviceWorker' in navigator) void navigator.serviceWorker.getRegistration('/').then(registration => registration?.update()).catch(() => {});
  }, []);
  React.useEffect(() => {
    const owner = pushAccountOwner(currentUser, isLoading, session);
    const sync = () => {
      const differentSession = !!(session.ready && session.email && currentUser?.email && session.email.toLowerCase() !== currentUser.email.toLowerCase());
      void synchronizePushAccount(owner, currentUser?.email, differentSession).catch(() => {});
      if (owner) void flushTaskPushOutbox(owner);
    };
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("focus", sync);
    navigator.serviceWorker?.addEventListener('controllerchange', sync);
    const timer = window.setInterval(sync, 60000);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", sync);
      navigator.serviceWorker?.removeEventListener('controllerchange', sync);
      clearInterval(timer);
    };
  }, [currentUser?.id, currentUser?.email, isLoading, session]);
  return null;
}

export function TaskNotificationBell({ settingsMode = false }: { settingsMode?: boolean } = {}) {
  const { currentUser, hasPermission } = useStore();
  const nextRouter = useRouter(),
    { toast } = useToast();
  const router = {
    push: (url: string) => {
      const destination = new URL(url, window.location.origin);
      if (destination.pathname === '/mesailer') window.dispatchEvent(new CustomEvent('medef:open-overtime', { detail: destination.searchParams.get('notificationRecord') || '' }));
      window.dispatchEvent(
        new CustomEvent("medef:open-task", {
          detail:
            new URL(url, window.location.origin).searchParams.get("task") || "",
        }),
      );
      nextRouter.push(url);
    },
  };
  const [open, setOpen] = React.useState(false);
  const [storedItems, setItems] = React.useState<TaskNotification[]>([]);
  const [error, setError] = React.useState("");
  const [config, setConfig] = React.useState<{
    enabled: boolean;
    publicKey: string | null;
  } | null>(null);
  const [active, setActive] = React.useState(false);
  const [keepAfterLogout, setKeepAfterLogout] = React.useState(false);
  const [browserPermission, setBrowserPermission] = React.useState('default');
  const [busy, setBusy] = React.useState(false);
  const [support, setSupport] =
    React.useState<ReturnType<typeof notificationDeviceSupport>>("unsupported");
  const lock = React.useRef(false);
  const canView = canUseNotifications(hasPermission);
  const preferences = normalizeNotificationPreferences(currentUser?.notificationPreferences);
  const listen = canView && !settingsMode && notificationKinds.some(kind => notificationVisible(kind, hasPermission) && preferences[kind].site);
  const items = storedItems.filter(item => notificationVisible(notificationKind(item), hasPermission) && notificationAllowed(preferences, notificationKind(item), "site"));
  React.useEffect(() => {
    if (!currentUser) return;
    const refresh = () => { void devicePushEnabled(currentUser.id).then(setActive).catch(() => {}); setKeepAfterLogout(pushAfterLogoutEnabled(currentUser.id)); };
    refresh(); window.addEventListener('medef:push-state', refresh); window.addEventListener('focus', refresh);
    return () => { window.removeEventListener('medef:push-state', refresh); window.removeEventListener('focus', refresh); };
  }, [currentUser?.id]);
  React.useEffect(() => {
    setItems([]);
    setError("");
    if (!currentUser?.id || !listen) return;
    return onSnapshot(
      query(
        collection(db, "users", currentUser.id, "taskNotifications"),
        orderBy("createdAt", "desc"),
        limit(20),
      ),
      (snapshot) => {
        setItems(
          snapshot.docs.map(
            (item) => ({ ...item.data(), id: item.id }) as TaskNotification,
          ),
        );
        setError("");
      },
      () => setError("Bildirimler yüklenemedi."),
    );
  }, [currentUser?.id, listen]);
  React.useEffect(() => {
    if ((!open && !settingsMode) || !currentUser) return;
    setBrowserPermission('Notification' in window ? Notification.permission : 'unavailable');
    let cancelled = false;
    setConfig(null);
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      !!(navigator as Navigator & { standalone?: boolean }).standalone;
    setSupport(
      notificationDeviceSupport(
        navigator.userAgent,
        standalone,
        navigator.maxTouchPoints,
        window.isSecureContext,
        "Notification" in window &&
          "serviceWorker" in navigator &&
          "PushManager" in window,
      ),
    );
    void devicePushEnabled(currentUser.id)
      .then((value) => {
        if (!cancelled) setActive(value);
      })
      .catch(() => {
        if (!cancelled) setActive(false);
      });
    void fetch("/api/notifications/push", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((value) => {
        if (!cancelled) setConfig(value);
      })
      .catch(() => {
        if (!cancelled) setConfig({ enabled: false, publicKey: null });
      });
    return () => {
      cancelled = true;
    };
  }, [open, settingsMode, currentUser?.id]);
  if (!currentUser || !canView) return null;
  const unread = items.filter((item) => !item.read).length;
  const readAll = async () => {
    try {
      const batch = writeBatch(db);
      items
        .filter((item) => !item.read)
        .forEach((item) =>
          batch.update(
            doc(db, "users", currentUser.id, "taskNotifications", item.id),
            { read: true },
          ),
        );
      await batch.commit();
    } catch {
      toast({
        title: "Bildirimler okundu olarak işaretlenemedi",
        variant: "destructive",
      });
    }
  };
  const remove = async (id: string) => {
    try { await deleteDoc(doc(db, 'users', currentUser.id, 'taskNotifications', id)); }
    catch { toast({ title: 'Bildirim silinemedi', variant: 'destructive' }); }
  };
  const removeRead = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try {
      const batch = writeBatch(db);
      items.filter(item => item.read).forEach(item => batch.delete(doc(db, 'users', currentUser.id, 'taskNotifications', item.id)));
      await batch.commit();
    } catch { toast({ title: 'Okunan bildirimler silinemedi', variant: 'destructive' }); }
    finally { lock.current = false; setBusy(false); }
  };
  const togglePush = async () => {
    if (lock.current) return;
    if (
      !active &&
      (!config?.enabled || !config.publicKey || support !== "supported")
    )
      return;
    if (
      !active &&
      (!auth.currentUser?.email ||
        auth.currentUser.email.toLowerCase() !==
          currentUser.email.toLowerCase())
    ) {
      toast({
        title: "Telefon bildirimleri e-posta oturumunuzla kullanılabilir",
        description:
          "Giriş yönteminiz değiştirilmez. Site içi bildirimler kullanılmaya devam eder.",
        variant: "destructive",
      });
      return;
    }
    lock.current = true;
    setBusy(true);
    try {
      // The permission request begins inside enableDevicePush before its first await.
      if (active) {
        await disableDevicePush();
        setActive(false);
      } else {
        await enableDevicePush(currentUser, config!.publicKey!);
        setActive(true);
      }
      toast({
        title: active
          ? "Bu cihazda telefon bildirimleri kapatıldı"
          : "Bu cihazda telefon bildirimleri açıldı",
      });
    } catch (cause) {
      toast({
        title: "Bildirim ayarı tamamlanamadı",
        description: cause instanceof Error ? cause.message : "Tekrar deneyin.",
        variant: "destructive",
      });
    } finally {
      lock.current = false;
      setBusy(false);
      setBrowserPermission('Notification' in window ? Notification.permission : 'unavailable');
    }
  };
  const pushPanel = (<div className="space-y-2 bg-muted/30 p-3">
          <strong className="block text-sm">Bu cihazda telefon bildirimleri</strong>
          <p className="text-xs text-muted-foreground">{active ? 'Cihaz aboneliği açık' : 'Cihaz aboneliği kapalı'} · {browserPermission === 'granted' ? 'Tarayıcı izni verildi' : browserPermission === 'denied' ? 'Tarayıcı izni engelli' : browserPermission === 'unavailable' ? 'Tarayıcı desteklemiyor' : 'Tarayıcı izni bekleniyor'}</p>
          {support === "install" ? (
            <p className="text-xs text-muted-foreground">
              iPhone’da Safari → Paylaş → Ana Ekrana Ekle. Sonra ERP’yi ana
              ekran ikonundan açıp bu düğmeye basın.
            </p>
          ) : support === "https" ? (
            <p className="text-xs text-muted-foreground">
              Telefon bildirimi için canlı HTTPS adresini kullanın.
            </p>
          ) : support === "unsupported" ? (
            <p className="text-xs text-muted-foreground">
              Bu tarayıcı telefon bildirimlerini desteklemiyor.
            </p>
          ) : (
            !config?.enabled && (
              <p className="text-xs text-muted-foreground">
                {config
                  ? "Telefon bildirimi sunucuda henüz hazır değil. Site içi bildirimler çalışır."
                  : "Bildirim ayarları kontrol ediliyor…"}
              </p>
            )
          )}
          <Button
            className="w-full"
            variant={active ? "outline" : "default"}
            disabled={
              busy || (!active && (support !== "supported" || !config?.enabled))
            }
            onClick={togglePush}
          >
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : active ? (
              <BellOff className="mr-2 h-4 w-4" />
            ) : (
              <Bell className="mr-2 h-4 w-4" />
            )}
            {active ? "Bu cihazda bildirimleri kapat" : "Bildirimleri aç"}
          </Button>
          <Button className="w-full" variant="outline" disabled={!active || busy} onClick={async () => { if (lock.current) return; lock.current = true; setBusy(true); try { await testDevicePush(currentUser.id); toast({ title: "Test bildirimi gönderim servisine iletildi" }); } catch (error) { toast({ title: "Test gönderilemedi", description: error instanceof Error ? error.message : "Tekrar deneyin.", variant: "destructive" }); } finally { lock.current = false; setBusy(false); } }}>Test bildirimi gönder</Button>
          <label className="flex items-start justify-between gap-3 rounded-lg border p-2 text-xs"><span>Çıkış yaptıktan sonra da bildirim al<span className="mt-1 block text-muted-foreground">Yalnızca kişisel cihazınızda açın. Başka bir hesapla girişte önceki hesabın bildirimleri durur.</span></span><Switch checked={keepAfterLogout} disabled={!active || busy} aria-label="Çıkış yaptıktan sonra da bildirim al" onCheckedChange={async value => { if (lock.current) return; lock.current = true; setBusy(true); try { await setPushAfterLogout(currentUser.id, value); setKeepAfterLogout(value); } catch (error) { toast({ title: (error as Error).message, variant: 'destructive' }); } finally { lock.current = false; setBusy(false); } }} /></label>
        </div>);
  if (settingsMode) return pushPanel;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={`Bildirimler${unread ? `, ${unread} okunmamış` : ""}`}
        >
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-[10px] font-bold leading-5 text-white">
              {unread > 19 ? "20+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(380px,calc(100vw-24px))] p-0"
      >
        <div className="flex items-center justify-between border-b px-3 py-2">
          <strong className="text-sm">Bildirimler</strong>
          <Button
            variant="ghost"
            size="sm"
            disabled={!unread}
            onClick={readAll}
            title="Tümünü okundu işaretle"
          >
            <CheckCheck className="mr-1 h-4 w-4" />
            Okundu
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between border-b px-3 py-1"><Button size="sm" variant="ghost" disabled={busy || !items.some(item => item.read)} onClick={removeRead}>Okunanları temizle</Button><Button asChild size="sm" variant="ghost"><Link href="/notification-settings" onClick={() => setOpen(false)}>Bildirim Ayarları</Link></Button></div>
        <div className="max-h-[45vh] overflow-y-auto">
          {error ? (
            <p className="p-4 text-sm text-destructive">{error}</p>
          ) : !items.length ? (
            <p className="p-4 text-sm text-muted-foreground">
              Henüz bildirim yok.
            </p>
          ) : (
            items.map((item) => (
              <div key={item.id} className={`flex items-start border-b ${item.read ? '' : 'bg-primary/5'}`}><button
                className="min-w-0 flex-1 px-3 py-3 text-left hover:bg-muted"
                onClick={() => {
                  void updateDoc(
                    doc(
                      db,
                      "users",
                      currentUser.id,
                      "taskNotifications",
                      item.id,
                    ),
                    { read: true },
                  ).catch(() => {});
                  setOpen(false);
                  router.push(notificationDestination(item));
                }}
              >
                <div className="text-xs font-semibold">{item.title}</div>
                <div className="mt-1 break-words text-sm">{item.body}</div>
                <time className="mt-1 block text-[11px] text-muted-foreground">
                  {new Date(item.createdAt).toLocaleString("tr-TR", {
                    timeZone: "Asia/Famagusta",
                  })}
                </time>
              </button><Button size="icon" variant="ghost" className="mr-1 mt-2 shrink-0" aria-label={`${item.title} bildirimini sil`} onClick={() => void remove(item.id)}><Trash2 className="h-4 w-4" /></Button></div>
            ))
          )}
        </div>
        {pushPanel}
      </PopoverContent>
    </Popover>
  );
}
