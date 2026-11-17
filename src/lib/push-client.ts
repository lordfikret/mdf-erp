import { auth } from './firebase/config';

const DEVICE_KEY = 'medef.push.device.v1';
const OUTBOX_KEY = 'medef.push.outbox.v1';
type Device = { ownerId: string; deviceId: string; revokeSecret: string; syncedAt?: number; pending?: boolean; disabled?: boolean; disableRequested?: boolean };
let operation: Promise<unknown> = Promise.resolve();
let desiredOwner: string | null | undefined;
let lastRegistrationAttempt: { ownerId: string; at: number } | undefined;
let lastDisableAttempt: { ownerId: string; at: number } | undefined;
const accountChoices = new Map<string, { enabled: boolean; checkedAt: number }>();
const serial = <T>(work: () => Promise<T>): Promise<T> => { const result = operation.then(work, work); operation = result.catch(() => {}); return result; };
const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), value => value.toString(16).padStart(2, '0')).join('');
const hash = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), byte => byte.toString(16).padStart(2, '0')).join('');
export async function taskPushCapability() {
  if (!globalThis.crypto?.subtle) return null;
  const token = secret(); return { secret: token, hash: await hash(token) };
}
function device(): Device | null {
  try { const saved = JSON.parse(localStorage.getItem(DEVICE_KEY) || 'null'); return saved?.deviceId && saved?.revokeSecret && saved?.ownerId ? saved : null; } catch { return null; }
}
async function registration() { return navigator.serviceWorker.getRegistration('/'); }
async function bindWorker(reg: ServiceWorkerRegistration, ownerId: string | null) {
  const worker = reg.active;
  if (!worker) return;
  await new Promise<void>((resolve, reject) => {
    const channel = new MessageChannel(), timeout = setTimeout(() => reject(new Error('Bildirim cihazı hazırlanamadı.')), 5000);
    channel.port1.onmessage = event => { clearTimeout(timeout); channel.port1.close(); event.data?.ok ? resolve() : reject(new Error('Cihaz hesabı kaydedilemedi.')); };
    worker.postMessage({ type: 'PUSH_ACCOUNT', ownerId }, [channel.port2]);
  });
}
async function accountChoice(ownerId: string, enabled?: boolean) {
  const cached = accountChoices.get(ownerId);
  if (enabled === undefined && cached && Date.now() - cached.checkedAt < 300000) return cached.enabled;
  const user = auth.currentUser;
  if (!user?.email) throw new Error('Hesap bildirim tercihi için mevcut e-posta oturumu gerekli.');
  const token = await user.getIdToken();
  if (auth.currentUser !== user || desiredOwner !== undefined && desiredOwner !== ownerId) throw new Error('Hesap değişti.');
  const response = await fetch('/api/notifications/push-preference', { method: enabled === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, ...(enabled === undefined ? {} : { body: JSON.stringify({ enabled, expectedOwnerId: ownerId }) }), cache: 'no-store', signal: AbortSignal.timeout(12000) });
  const value = await response.json();
  if (!response.ok || value.ownerId !== ownerId || typeof value.enabled !== 'boolean') throw new Error(value.error || 'Hesap bildirim tercihi doğrulanamadı.');
  accountChoices.set(ownerId, { enabled: value.enabled, checkedAt: Date.now() });
  return value.enabled as boolean;
}
async function disable(explicit = false, ownerId?: string) {
  const saved = device(), reg = 'serviceWorker' in navigator ? await registration() : undefined;
  if (ownerId && saved && ownerId !== saved.ownerId) throw new Error('Hesap değişti.');
  // Persist explicit opt-out before any network call. Recovery must not undo it.
  if (saved) { localStorage.setItem(DEVICE_KEY, JSON.stringify({ ...saved, disabled: true, disableRequested: explicit || saved.disableRequested === true })); window.dispatchEvent?.(new Event('medef:push-state')); }
  if (reg) { await bindWorker(reg, null).catch(() => {}); await (await reg.pushManager.getSubscription())?.unsubscribe(); }
  if (explicit && (ownerId || saved?.ownerId)) await accountChoice(ownerId || saved!.ownerId, false);
  if (saved) {
    const response = await fetch('/api/notifications/push', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(saved), signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('Bu cihazın sunucu aboneliği kaldırılamadı. İnternet bağlantısında tekrar denenecek.');
    localStorage.removeItem(DEVICE_KEY);
  }
}
export const disableDevicePush = (ownerId?: string) => serial(() => disable(true, ownerId));
export async function testDevicePush(ownerId: string) {
  const saved = device(), user = auth.currentUser;
  if (!saved || saved.ownerId !== ownerId || !user?.email) throw new Error('Önce bu cihazda bildirimleri açın.');
  const response = await fetch('/api/notifications/test', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ deviceId: saved.deviceId }), signal: AbortSignal.timeout(20000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Test bildirimi gönderilemedi.');
}
export function synchronizePushAccount(ownerId: string | null | undefined, ownerEmail?: string, forceSilence = false) {
  desiredOwner = ownerId;
  const remembered = device();
  const silence = forceSilence || remembered?.disabled || ownerId !== undefined && ownerId !== null && remembered?.ownerId !== ownerId;
  if (silence && 'serviceWorker' in navigator) void registration().then(reg => desiredOwner === ownerId && reg ? bindWorker(reg, null) : undefined).catch(() => {});
  return serial(async () => {
    if (desiredOwner !== ownerId || !('serviceWorker' in navigator)) return;
    const saved = device(), reg = await registration();
    if (desiredOwner !== ownerId) return;
    if (forceSilence) { if (reg) await bindWorker(reg, null); return; }
    if (saved?.disabled) {
      if (reg) await bindWorker(reg, null);
      // An offline explicit opt-out must eventually reach the account too. A
      // device/account switch is not an instruction to disable that account.
      if (saved.disableRequested && ownerId === saved.ownerId && ownerEmail && auth.currentUser?.email?.toLowerCase() === ownerEmail.toLowerCase() && (lastDisableAttempt?.ownerId !== ownerId || Date.now() - lastDisableAttempt.at >= 300000)) {
        lastDisableAttempt = { ownerId, at: Date.now() };
        await disable(true, ownerId);
      }
      return;
    }
    // Session restoration is not a logout; do not erase a valid worker binding.
    if (ownerId === undefined) return;
    // Enabling the device is the durable opt-in. Logout does not revoke or mute it.
    // A different account (below) still silences/revokes the previous owner's binding.
    if (ownerId === null) { if (reg) await bindWorker(reg, saved?.ownerId || null); return; }
    if (!saved) {
      if (reg) await bindWorker(reg, null);
      const user = auth.currentUser;
      if (!ownerEmail || user?.email?.toLowerCase() !== ownerEmail.toLowerCase() || !('Notification' in window) || Notification.permission !== 'granted') return;
      if (lastRegistrationAttempt?.ownerId === ownerId && Date.now() - lastRegistrationAttempt.at < 300000) return;
      lastRegistrationAttempt = { ownerId, at: Date.now() };
      if (!await accountChoice(ownerId) || desiredOwner !== ownerId) return;
      const response = await fetch('/api/notifications/push', { cache: 'no-store', signal: AbortSignal.timeout(12000) });
      if (!response.ok) return;
      const settings = await response.json();
      if (settings.enabled && settings.publicKey && desiredOwner === ownerId) await activateGrantedDevice({ id: ownerId, email: ownerEmail }, settings.publicKey, true);
      return;
    }
    if (saved.ownerId !== ownerId) { await disable(); return; }
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const subscription = reg ? await reg.pushManager.getSubscription() : null;
    const user = auth.currentUser;
    if ((!reg || !subscription) && ownerEmail && user?.email?.toLowerCase() === ownerEmail.toLowerCase()) {
      if (lastRegistrationAttempt?.ownerId === ownerId && Date.now() - lastRegistrationAttempt.at < 300000) return;
      lastRegistrationAttempt = { ownerId, at: Date.now() };
      const response = await fetch('/api/notifications/push', { cache: 'no-store', signal: AbortSignal.timeout(12000) });
      if (!response.ok) return;
      const settings = await response.json();
      if (settings.enabled && settings.publicKey && desiredOwner === ownerId) await activateGrantedDevice({ id: ownerId, email: ownerEmail }, settings.publicKey, true);
      return;
    }
    if (!subscription || !reg || desiredOwner !== ownerId) return;
    await bindWorker(reg, ownerId);
    // Keep server registrations alive without prompting, resubscribing or writing preferences.
    if (ownerEmail && user?.email?.toLowerCase() === ownerEmail.toLowerCase() && (saved.pending || !saved.syncedAt || Date.now() - saved.syncedAt >= 86400000) && (lastRegistrationAttempt?.ownerId !== ownerId || Date.now() - lastRegistrationAttempt.at >= 300000)) {
      lastRegistrationAttempt = { ownerId, at: Date.now() };
      await saveSubscription(subscription, saved, user);
    }
  });
}
export async function devicePushEnabled(ownerId: string) {
  if (!('serviceWorker' in navigator) || !('Notification' in window) || Notification.permission !== 'granted' || device()?.ownerId !== ownerId || device()?.pending || device()?.disabled || accountChoices.get(ownerId)?.enabled === false) return false;
  const reg = await registration(); return !!await reg?.pushManager.getSubscription();
}
async function saveSubscription(subscription: PushSubscription, record: Device, user: NonNullable<typeof auth.currentUser>, recovery = true) {
  if (desiredOwner !== undefined && desiredOwner !== record.ownerId) throw new Error('Hesap değişti.');
  const token = await user.getIdToken();
  if (auth.currentUser !== user || (desiredOwner !== undefined && desiredOwner !== record.ownerId)) throw new Error('Hesap değişti.');
  const response = await fetch('/api/notifications/push', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ subscription: subscription.toJSON(), revokeSecret: record.revokeSecret, recovery, activate: !recovery, pendingActivation: record.pending === true, expectedOwnerId: record.ownerId }), signal: AbortSignal.timeout(20000) });
  const result = await response.json();
  if (!response.ok || result.ownerId !== record.ownerId || result.deviceId !== record.deviceId) throw new Error(result.error || 'Cihaz hesaba bağlanamadı.');
  if (desiredOwner !== undefined && desiredOwner !== record.ownerId) throw new Error('Hesap değişti.');
  localStorage.setItem(DEVICE_KEY, JSON.stringify({ ...record, pending: false, syncedAt: Date.now() }));
  accountChoices.set(record.ownerId, { enabled: true, checkedAt: Date.now() });
  window.dispatchEvent?.(new Event('medef:push-state'));
}
export async function enableDevicePush(owner: { id: string; email: string }, publicKey: string) {
  // Must be called before any await: iOS requires the permission prompt to originate from the tap.
  const permissionPromise = Notification.permission === 'default' ? Notification.requestPermission() : Promise.resolve(Notification.permission);
  const permission = await permissionPromise;
  if (permission !== 'granted') throw new Error(permission === 'denied' ? 'Bildirim izni kapalı. Telefonun tarayıcı/bildirim ayarlarından izin verin.' : 'Bildirim izni verilmedi. İsterseniz daha sonra açabilirsiniz.');
  return serial(() => activateGrantedDevice(owner, publicKey));
}
async function activateGrantedDevice(owner: { id: string; email: string }, publicKey: string, recovery = false) {
    const user = auth.currentUser;
    if (!user?.email || user.email.toLowerCase() !== owner.email.toLowerCase()) throw new Error('Telefon bildirimleri için mevcut e-posta hesabınızla oturum açık olmalı.');
    const saved = device(); if (saved && saved.ownerId !== owner.id) await disable();
    const reg = await navigator.serviceWorker.register('/api/notifications/worker', { scope: '/' });
    await navigator.serviceWorker.ready;
    const previous = await reg.pushManager.getSubscription();
    const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
    const existingKey = previous?.options?.applicationServerKey;
    if (existingKey && (existingKey.byteLength !== key.byteLength || new Uint8Array(existingKey).some((value, index) => value !== key[index]))) throw new Error('Bildirim sunucusu anahtarı mevcut abonelikle uyuşmuyor. Aboneliğiniz korunuyor; yönetici kontrolü gerekli.');
    const subscription = previous || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const deviceId = await hash(subscription.endpoint);
    const record: Device = saved?.ownerId === owner.id && saved.deviceId === deviceId ? saved.disabled ? { ...saved, disabled: false, disableRequested: false } : saved : { ownerId: owner.id, deviceId, revokeSecret: secret(), pending: true };
    try {
      if (desiredOwner !== undefined && desiredOwner !== owner.id) throw new Error('Hesap değişti. Bildirimi mevcut hesabınızda yeniden açın.');
      localStorage.setItem(DEVICE_KEY, JSON.stringify(record));
      await bindWorker(reg, owner.id);
      if (desiredOwner !== undefined && desiredOwner !== owner.id) throw new Error('Hesap değişti.');
      await saveSubscription(subscription, record, user, recovery);
      return true;
    } catch (error) {
      // A transient HTTP/deploy failure must never revoke a working browser subscription.
      // Keep the same revoke secret for a safe retry, including a response lost after acceptance.
      if (desiredOwner !== undefined && desiredOwner !== owner.id) await bindWorker(reg, null).catch(() => {});
      throw error;
    }
}
type DispatchJob = { ownerId: string; taskId: string; secret: string; createdAt: number; commentId?: string; workflowEventId?: string; updateId?: string };
const sameDispatchJob = (a: Pick<DispatchJob, 'taskId' | 'commentId' | 'updateId' | 'workflowEventId'>, b: Pick<DispatchJob, 'taskId' | 'commentId' | 'updateId' | 'workflowEventId'>) => a.taskId === b.taskId && a.commentId === b.commentId && a.updateId === b.updateId && a.workflowEventId === b.workflowEventId;
let sending = false;
export async function enqueueTaskPush(job: Omit<DispatchJob, 'createdAt'>) {
  try {
    const jobs: DispatchJob[] = JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]');
    localStorage.setItem(OUTBOX_KEY, JSON.stringify([...jobs.filter(item => !sameDispatchJob(item, job) && Date.now() - item.createdAt < 30 * 60000), { ...job, createdAt: Date.now() }].slice(-50)));
    await flushTaskPushOutbox(job.ownerId);
  } catch { /* A task is already saved; push retries must never make users create it again. */ }
}
export async function flushTaskPushOutbox(ownerId: string) {
  if (sending) return; sending = true;
  try {
    const jobs: DispatchJob[] = JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]');
    for (const job of jobs.filter(item => item.ownerId === ownerId && Date.now() - item.createdAt < 30 * 60000)) {
      const response = await fetch(job.workflowEventId ? '/api/notifications/workflow' : '/api/notifications/dispatch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(job.workflowEventId ? { eventId: job.workflowEventId, secret: job.secret } : { taskId: job.taskId, secret: job.secret, ...(job.commentId ? { commentId: job.commentId } : {}), ...(job.updateId ? { updateId: job.updateId } : {}) }), keepalive: true, signal: AbortSignal.timeout(60000) });
      if (response.status === 200 || response.status === 403 || response.status === 404) {
        const latest: DispatchJob[] = JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]');
        localStorage.setItem(OUTBOX_KEY, JSON.stringify(latest.filter(item => !sameDispatchJob(item, job) && Date.now() - item.createdAt < 30 * 60000)));
      }
    }
  } catch { /* Retained for the next online/focus event. */ }
  finally { sending = false; }
}
