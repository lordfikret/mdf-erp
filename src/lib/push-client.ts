import { auth } from './firebase/config';

const DEVICE_KEY = 'medef.push.device.v1';
const OUTBOX_KEY = 'medef.push.outbox.v1';
type Device = { ownerId: string; deviceId: string; revokeSecret: string; syncedAt?: number; pending?: boolean };
let operation: Promise<unknown> = Promise.resolve();
let desiredOwner: string | null | undefined;
let lastRegistrationAttempt: { ownerId: string; at: number } | undefined;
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
async function disable() {
  const saved = device(), reg = 'serviceWorker' in navigator ? await registration() : undefined;
  if (reg) { await bindWorker(reg, null).catch(() => {}); await (await reg.pushManager.getSubscription())?.unsubscribe(); }
  if (saved) {
    const response = await fetch('/api/notifications/push', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(saved), signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('Bu cihazın sunucu aboneliği kaldırılamadı. İnternet bağlantısında tekrar denenecek.');
    localStorage.removeItem(DEVICE_KEY);
  }
}
export const disableDevicePush = () => serial(disable);
export async function testDevicePush(ownerId: string) {
  const saved = device(), user = auth.currentUser;
  if (!saved || saved.ownerId !== ownerId || !user?.email) throw new Error('Önce bu cihazda bildirimleri açın.');
  const response = await fetch('/api/notifications/test', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ deviceId: saved.deviceId }), signal: AbortSignal.timeout(20000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Test bildirimi gönderilemedi.');
}
export function synchronizePushAccount(ownerId: string | null | undefined, ownerEmail?: string) {
  desiredOwner = ownerId;
  if ((!ownerId || device()?.ownerId !== ownerId) && 'serviceWorker' in navigator) void registration().then(reg => desiredOwner === ownerId && reg ? bindWorker(reg, null) : undefined).catch(() => {});
  return serial(async () => {
    if (desiredOwner !== ownerId || !('serviceWorker' in navigator)) return;
    const saved = device(), reg = await registration();
    if (desiredOwner !== ownerId) return;
    // Unknown/loading and logged-out states silence delivery, not the saved opt-in.
    // Re-opening the same account restores the existing worker/subscription.
    if (!ownerId) { if (reg) await bindWorker(reg, null); return; }
    if (!saved) { if (reg) await bindWorker(reg, null); return; }
    if (saved.ownerId !== ownerId) { await disable(); return; }
    if (!reg || !('Notification' in window) || Notification.permission !== 'granted') return;
    const subscription = await reg.pushManager.getSubscription();
    if (!subscription || desiredOwner !== ownerId) return;
    await bindWorker(reg, ownerId);
    // Keep server registrations alive without prompting, resubscribing or writing preferences.
    const user = auth.currentUser;
    if (ownerEmail && user?.email?.toLowerCase() === ownerEmail.toLowerCase() && (saved.pending || !saved.syncedAt || Date.now() - saved.syncedAt >= 86400000) && (lastRegistrationAttempt?.ownerId !== ownerId || Date.now() - lastRegistrationAttempt.at >= 300000)) {
      lastRegistrationAttempt = { ownerId, at: Date.now() };
      await saveSubscription(subscription, saved, user);
    }
  });
}
export async function devicePushEnabled(ownerId: string) {
  if (!('serviceWorker' in navigator) || !('Notification' in window) || Notification.permission !== 'granted' || device()?.ownerId !== ownerId || device()?.pending) return false;
  const reg = await registration(); return !!await reg?.pushManager.getSubscription();
}
async function saveSubscription(subscription: PushSubscription, record: Device, user: NonNullable<typeof auth.currentUser>) {
  if (desiredOwner !== undefined && desiredOwner !== record.ownerId) throw new Error('Hesap değişti.');
  const token = await user.getIdToken();
  if (auth.currentUser !== user || (desiredOwner !== undefined && desiredOwner !== record.ownerId)) throw new Error('Hesap değişti.');
  const response = await fetch('/api/notifications/push', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ subscription: subscription.toJSON(), revokeSecret: record.revokeSecret }), signal: AbortSignal.timeout(20000) });
  const result = await response.json();
  if (!response.ok || result.ownerId !== record.ownerId || result.deviceId !== record.deviceId) throw new Error(result.error || 'Cihaz hesaba bağlanamadı.');
  if (desiredOwner !== undefined && desiredOwner !== record.ownerId) throw new Error('Hesap değişti.');
  localStorage.setItem(DEVICE_KEY, JSON.stringify({ ...record, pending: false, syncedAt: Date.now() }));
}
export async function enableDevicePush(owner: { id: string; email: string }, publicKey: string) {
  // Must be called before any await: iOS requires the permission prompt to originate from the tap.
  const permissionPromise = Notification.permission === 'default' ? Notification.requestPermission() : Promise.resolve(Notification.permission);
  const permission = await permissionPromise;
  if (permission !== 'granted') throw new Error(permission === 'denied' ? 'Bildirim izni kapalı. Telefonun tarayıcı/bildirim ayarlarından izin verin.' : 'Bildirim izni verilmedi. İsterseniz daha sonra açabilirsiniz.');
  return serial(async () => {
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
    const record: Device = saved?.ownerId === owner.id && saved.deviceId === deviceId ? saved : { ownerId: owner.id, deviceId, revokeSecret: secret(), pending: true };
    try {
      if (desiredOwner !== undefined && desiredOwner !== owner.id) throw new Error('Hesap değişti. Bildirimi mevcut hesabınızda yeniden açın.');
      localStorage.setItem(DEVICE_KEY, JSON.stringify(record));
      await bindWorker(reg, owner.id);
      if (desiredOwner !== undefined && desiredOwner !== owner.id) throw new Error('Hesap değişti.');
      await saveSubscription(subscription, record, user);
      return true;
    } catch (error) {
      // A transient HTTP/deploy failure must never revoke a working browser subscription.
      // Keep the same revoke secret for a safe retry, including a response lost after acceptance.
      if (desiredOwner !== undefined && desiredOwner !== owner.id) await bindWorker(reg, null).catch(() => {});
      throw error;
    }
  });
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
