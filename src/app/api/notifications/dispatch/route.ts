import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { PushError, equalPushSecret, mayReceiveTasks, openSubscription, pushDatabase, pushSettings, readPushBody, sendDevicePush } from '@/lib/push-server';
import { taskNotificationRecipients, taskNotificationUrl } from '@/lib/task-notifications';
import type { Task } from '@/lib/data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    if (!pushSettings().enabled) throw new PushError('Telefon bildirimleri henüz yapılandırılmadı.', 503);
    const body = await readPushBody(request);
    if (typeof body.taskId !== 'string' || !/^[\w-]{1,128}$/.test(body.taskId)) throw new PushError('Görev geçersiz.');
    const db = pushDatabase(), task = await db.collection('tasks').doc(body.taskId).get();
    const data = task.data();
    const createdAt = Date.parse(data?.createdAt);
    if (!data || !Number.isFinite(createdAt) || !equalPushSecret(body.secret, data.pushDispatchHash) || Date.now() - createdAt > 30 * 60 * 1000 || createdAt > Date.now() + 60000) throw new PushError('Gönderim doğrulanamadı veya süresi doldu.', 403);
    const recipients = taskNotificationRecipients(data as Task);
    if (recipients.length > 100) throw new PushError('Çok fazla alıcı.');
    let pending = false;
    for (const recipientId of recipients) {
      const ref = db.collection('users').doc(recipientId).collection('taskNotifications').doc(body.taskId);
      const claimed = await db.runTransaction(async transaction => {
        const notification = await transaction.get(ref), info = notification.data();
        if (!notification.exists || info?.taskId !== task.id || info.recipientId !== recipientId || info.pushComplete) return null;
        if (Number(info.pushLeaseUntil) > Date.now()) { pending = true; return null; }
        transaction.update(ref, { pushLeaseUntil: Date.now() + 180000 });
        return new Set<string>(info.pushDeliveredDevices || []);
      });
      if (!claimed) continue;
      try {
        if (!await mayReceiveTasks(recipientId)) { await ref.update({ pushComplete: true, pushLeaseUntil: 0 }); continue; }
        const devices = await db.collection('privatePushDevices').where('ownerId', '==', recipientId).limit(10).get();
        let failed = false;
        for (const device of devices.docs) {
          if (claimed.has(device.id)) continue;
          try {
            const saved = device.data();
            // Expire stale installations without downloading any task history.
            if (Date.now() - Date.parse(saved.updatedAt) > 90 * 86400000) { await device.ref.delete(); continue; }
            const subscription = openSubscription(saved.encrypted, device.id);
            if (subscription.ownerId !== recipientId) throw new Error('Owner mismatch');
            await sendDevicePush(subscription, { title: 'Yeni görev', body: `${data.creatorName}: ${data.title}`.slice(0, 240), url: taskNotificationUrl(task.id), tag: `task-${task.id}`, ownerId: recipientId });
            await ref.update({ pushDeliveredDevices: FieldValue.arrayUnion(device.id) });
          } catch (error) {
            const status = (error as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) await device.ref.delete();
            else failed = true;
          }
        }
        await ref.update({ pushComplete: !failed, pushLeaseUntil: 0 });
        pending ||= failed;
      } catch { await ref.update({ pushLeaseUntil: 0 }).catch(() => {}); pending = true; }
    }
    return NextResponse.json({ ok: !pending }, { status: pending ? 202 : 200 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof PushError ? error.message : 'Bildirim gönderilemedi.' }, { status: error instanceof PushError ? error.status : 503 });
  }
}
