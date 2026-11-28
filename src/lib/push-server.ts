import { createCipheriv, createDecipheriv, createECDH, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import webpush from 'web-push';
import { validPushEndpoint } from './task-notifications';
import { notificationAllowed } from './notification-preferences';
import { hasNotificationAccess } from './workflow-notifications';
import { isNotificationsGloballyMuted } from './notification-mute-server';

export class PushError extends Error { constructor(message: string, public status = 400) { super(message); } }
export function pushAuthFailure(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (code === 'auth/insufficient-permission') return new PushError('Bildirim sunucusunun Firebase Authentication okuma yetkisi eksik. Yönetici kurulumu gerekli.', 503);
  if (code === 'auth/id-token-expired') return new PushError('E-posta oturumunun süresi dolmuş. Sayfayı yenileyip tekrar deneyin.', 401);
  if (['auth/id-token-revoked', 'auth/user-disabled', 'auth/user-not-found', 'auth/invalid-id-token', 'auth/argument-error', 'auth/invalid-argument'].includes(code || '')) return new PushError('E-posta oturumu doğrulanamadı. Yeniden giriş yapıp deneyin.', 401);
  return new PushError('Bildirim sunucusu oturumu doğrulayamıyor. Lütfen daha sonra tekrar deneyin.', 503);
}
export function pushSettings() {
  const publicKey = process.env.WEB_PUSH_PUBLIC_KEY || '';
  const privateKey = process.env.WEB_PUSH_PRIVATE_KEY || '';
  const subject = process.env.WEB_PUSH_SUBJECT || '';
  let enabled = false;
  try {
    const key = createECDH('prime256v1'); key.setPrivateKey(Buffer.from(privateKey, 'base64url'));
    enabled = key.getPublicKey().toString('base64url') === publicKey && /^mailto:[^\s@]+@[^\s@]+$/.test(subject);
  } catch { /* Fail closed rather than request permission with invalid keys. */ }
  return { publicKey, privateKey, subject, enabled };
}
function adminApp() {
  const existing = getApps().find(app => app.name === 'medef-notifications');
  if (existing) return existing;
  const file = path.join(process.cwd(), 'google-service-account.json');
  const credentials = process.env.GOOGLE_SERVICE_ACCOUNT_JSON ? JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON) : fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  return initializeApp({ projectId: 'retim-takip', credential: credentials ? cert(credentials) : applicationDefault() }, 'medef-notifications');
}
export const pushDatabase = () => getFirestore(adminApp());
/** Retire one unusable endpoint, not the account's durable opt-in. */
export async function retirePushDevice(deviceId: string, ownerId: string, db = pushDatabase()) {
  const device = db.collection('privatePushDevices').doc(deviceId), user = db.collection('users').doc(ownerId);
  await db.runTransaction(async tx => {
    const [saved, profile] = await tx.getAll(device, user);
    if (!saved.exists || saved.data()?.ownerId !== ownerId) return;
    if (profile.exists && typeof profile.data()?.pushDevicePreference?.enabled !== 'boolean') tx.update(user, { pushDevicePreference: { enabled: true, updatedAt: new Date().toISOString() } });
    tx.delete(device);
  });
}
export const pushHash = (value: string) => createHash('sha256').update(value).digest('hex');
export function equalPushSecret(secret: unknown, hash: unknown) {
  if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret) || typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) return false;
  return timingSafeEqual(Buffer.from(pushHash(secret), 'hex'), Buffer.from(hash, 'hex'));
}
function storageKey() { return createHash('sha256').update('MEDEF web push encrypted storage v1\0' + pushSettings().privateKey).digest(); }
export function sealSubscription(value: unknown, deviceId: string) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', storageKey(), iv);
  cipher.setAAD(Buffer.from(deviceId));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
}
export function openSubscription(value: string, deviceId: string): webpush.PushSubscription & { ownerId: string } {
  const data = Buffer.from(value, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', storageKey(), data.subarray(0, 12));
  decipher.setAAD(Buffer.from(deviceId)); decipher.setAuthTag(data.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8'));
}
export async function pushActor(request: Request) {
  const bearer = request.headers.get('authorization');
  if (!bearer?.startsWith('Bearer ')) throw new PushError('Mevcut e-posta oturumu gerekli.', 401);
  let token;
  try { token = await getAuth(adminApp()).verifyIdToken(bearer.slice(7), true); }
  catch (error) { throw pushAuthFailure(error); }
  if (!token.email) throw new PushError('Telefon bildirimi için e-posta oturumu gerekli.', 401);
  const db = pushDatabase();
  const direct = await db.collection('users').doc(token.uid).get();
  const user = direct.exists && String(direct.data()?.email).toLowerCase() === token.email.toLowerCase() ? direct : (await db.collection('users').where('email', '==', token.email).limit(2).get()).docs;
  const profile = Array.isArray(user) ? user.length === 1 ? user[0] : null : user;
  if (!profile) throw new PushError('ERP hesabı bulunamadı.', 403);
  return { id: profile.id, uid: token.uid, data: profile.data()! };
}
export async function mayReceiveTasks(id: string, kind?: import('./notification-preferences').NotificationKind) {
  const db = pushDatabase(), user = await db.collection('users').doc(id).get();
  if (!user.exists) return false;
  const data = user.data()!;
  if (kind && data.pushDevicePreference?.enabled === false) return false;
  if (kind && !notificationAllowed(data.notificationPreferences, kind, 'push')) return false;
  if (data.role === 'Admin') return true;
  const role = await db.collection('roles').doc(data.role).get();
  const permissions = { ...role.data()?.permissions, ...data.customPermissions };
  return kind ? permissions.view_tasks === true : hasNotificationAccess(data.role, permissions);
}
export async function readPushBody(request: Request, maxBytes = 12000) {
  if (Number(request.headers.get('content-length')) > maxBytes) throw new PushError('İstek çok büyük.', 413);
  const reader = request.body?.getReader(); if (!reader) throw new PushError('İstek boş.');
  const chunks: Uint8Array[] = []; let size = 0;
  try { while (true) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > maxBytes) { await reader.cancel(); throw new PushError('İstek çok büyük.', 413); } chunks.push(part.value); } }
  finally { reader.releaseLock(); }
  try { const value = JSON.parse(Buffer.concat(chunks).toString('utf8')); if (!value || typeof value !== 'object') throw new Error(); return value; }
  catch { throw new PushError('Geçersiz istek.'); }
}
export function parseSubscription(value: any) {
  if (!validPushEndpoint(value?.endpoint) || !/^[\w-]{87,88}=?$/.test(value?.keys?.p256dh || '') || !/^[\w-]{22}={0,2}$/.test(value?.keys?.auth || '')) throw new PushError('Telefon aboneliği geçersiz.');
  if (Buffer.from(value.keys.p256dh, 'base64url').length !== 65 || Buffer.from(value.keys.auth, 'base64url').length !== 16) throw new PushError('Telefon anahtarları geçersiz.');
  return { endpoint: value.endpoint as string, keys: { p256dh: value.keys.p256dh as string, auth: value.keys.auth as string } };
}
export async function sendDevicePush(subscription: webpush.PushSubscription, payload: unknown) {
  if (await isNotificationsGloballyMuted()) {
    return { statusCode: 200, body: 'globally-muted', headers: {} } as webpush.SendResult;
  }
  const { enabled, publicKey, privateKey, subject } = pushSettings();
  if (!enabled) throw new PushError('Telefon bildirim anahtarları henüz tanımlı değil.', 503);
  return webpush.sendNotification(subscription, JSON.stringify(payload), { vapidDetails: { subject, publicKey, privateKey }, TTL: 3600, timeout: 10000, urgency: 'normal' });
}
