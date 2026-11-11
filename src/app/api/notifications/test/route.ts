import { NextResponse } from 'next/server';
import { PushError, mayReceiveTasks, openSubscription, pushActor, pushDatabase, pushSettings, readPushBody, sendDevicePush } from '@/lib/push-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    if (!pushSettings().enabled) throw new PushError('Telefon bildirimi sunucusu hazır değil.', 503);
    const actor = await pushActor(request);
    if (!await mayReceiveTasks(actor.id)) throw new PushError('Bildirimlere erişim yetkisi gerekli.', 403);
    const body = await readPushBody(request);
    if (typeof body.deviceId !== 'string' || !/^[a-f0-9]{64}$/.test(body.deviceId)) throw new PushError('Cihaz geçersiz.');
    const db = pushDatabase(), ref = db.collection('privatePushDevices').doc(body.deviceId);
    const saved = await db.runTransaction(async tx => {
      const snapshot = await tx.get(ref), device = snapshot.data();
      if (!snapshot.exists || device?.ownerId !== actor.id) throw new PushError('Bu cihaz hesabınıza bağlı değil.', 403);
      if (Date.now() - Number(device.lastTestAt || 0) < 60000) throw new PushError('Yeni test için bir dakika bekleyin.', 429);
      tx.update(ref, { lastTestAt: Date.now() });
      return device;
    });
    const subscription = openSubscription(saved.encrypted, body.deviceId);
    if (subscription.ownerId !== actor.id) throw new PushError('Cihaz hesabı doğrulanamadı.', 403);
    await sendDevicePush(subscription, { title: 'MEDEF ERP', body: 'Test bildirimi başarıyla ulaştı.', url: '/notification-settings', tag: 'medef-notification-test', ownerId: actor.id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof PushError ? error.message : 'Test bildirimi gönderilemedi. Cihaz bildirimlerini yeniden açmayı deneyin.' }, { status: error instanceof PushError ? error.status : 503 });
  }
}
