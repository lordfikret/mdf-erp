import { NextResponse } from 'next/server';
import { PushError, equalPushSecret, mayReceiveTasks, parseSubscription, pushActor, pushDatabase, pushHash, pushSettings, readPushBody, sealSubscription } from '@/lib/push-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const respondError = (error: unknown) => NextResponse.json({ error: error instanceof PushError ? error.message : 'Bildirim servisine ulaşılamadı.' }, { status: error instanceof PushError ? error.status : 503 });
export async function GET() {
  const config = pushSettings();
  return NextResponse.json({ enabled: config.enabled, publicKey: config.enabled ? config.publicKey : null }, { headers: { 'Cache-Control': 'no-store' } });
}
export async function POST(request: Request) {
  try {
    if (!pushSettings().enabled) throw new PushError('Telefon bildirimleri sunucuda henüz yapılandırılmadı.', 503);
    const actor = await pushActor(request);
    if (!await mayReceiveTasks(actor.id)) throw new PushError('Bildirimlere erişim yetkisi gerekli.', 403);
    const body = await readPushBody(request), subscription = parseSubscription(body.subscription);
    if (body.expectedOwnerId && body.expectedOwnerId !== actor.id) throw new PushError('Hesap değişti.', 403);
    if (!/^[a-f0-9]{64}$/.test(body.revokeSecret || '')) throw new PushError('Cihaz anahtarı geçersiz.');
    const deviceId = pushHash(subscription.endpoint), db = pushDatabase();
    const devices = await db.collection('privatePushDevices').where('ownerId', '==', actor.id).limit(11).get();
    if (devices.size >= 10 && !devices.docs.some(doc => doc.id === deviceId)) throw new PushError('En fazla 10 cihaz kullanılabilir.', 409);
    const userRef = db.collection('users').doc(actor.id), deviceRef = db.collection('privatePushDevices').doc(deviceId);
    await db.runTransaction(async tx => {
      const user = await tx.get(userRef);
      if (!user.exists) throw new PushError('ERP hesabı bulunamadı.', 403);
      const preference = user.data()?.pushDevicePreference?.enabled;
      if (preference === false && body.activate !== true) throw new PushError('Hesap bildirimleri kapalı; Aç düğmesiyle etkinleştirin.', 403);
      if (body.recovery === true && (preference === false || preference !== true && devices.size === 0 && body.pendingActivation !== true)) throw new PushError('Hesap bildirimleri kapalı; otomatik açılmadı.', 403);
      tx.set(deviceRef, { ownerId: actor.id, uid: actor.uid, encrypted: sealSubscription({ ...subscription, ownerId: actor.id }, deviceId), revokeHash: pushHash(body.revokeSecret), updatedAt: new Date().toISOString() });
      if (preference !== true) tx.update(userRef, { pushDevicePreference: { enabled: true, updatedAt: new Date().toISOString() } });
    });
    return NextResponse.json({ deviceId, ownerId: actor.id });
  } catch (error) { return respondError(error); }
}
export async function DELETE(request: Request) {
  try {
    const body = await readPushBody(request);
    if (!/^[a-f0-9]{64}$/.test(body.deviceId || '')) throw new PushError('Cihaz geçersiz.');
    const db = pushDatabase(), ref = db.collection('privatePushDevices').doc(body.deviceId);
    await db.runTransaction(async transaction => {
      const saved = await transaction.get(ref);
      if (!saved.exists) return;
      if (!equalPushSecret(body.revokeSecret, saved.data()?.revokeHash)) throw new PushError('Cihaz doğrulanamadı.', 403);
      const ownerId = saved.data()?.ownerId;
      if (typeof ownerId !== 'string' || !ownerId || ownerId.includes('/') || Buffer.byteLength(ownerId, 'utf8') > 1500) throw new PushError('Cihaz sahibi doğrulanamadı.', 403);
      const userRef = db.collection('users').doc(ownerId), user = await transaction.get(userRef);
      if (user.exists && typeof user.data()?.pushDevicePreference?.enabled !== 'boolean') transaction.update(userRef, { pushDevicePreference: { enabled: true, updatedAt: new Date().toISOString() } });
      transaction.delete(ref);
    });
    return NextResponse.json({ ok: true });
  } catch (error) { return respondError(error); }
}
