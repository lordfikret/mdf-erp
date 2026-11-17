import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { PushError, equalPushSecret, mayReceiveTasks, openSubscription, pushDatabase, pushSettings, readPushBody, sendDevicePush, retirePushDevice } from '@/lib/push-server';
import { taskNotificationRecipients, taskNotificationUrl } from '@/lib/task-notifications';
import type { Task } from '@/lib/data';
import { readTaskComments } from '@/lib/task-comments-data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    const body = await readPushBody(request);
    if (typeof body.taskId !== 'string' || !/^[\w-]{1,128}$/.test(body.taskId)) throw new PushError('Görev geçersiz.');
    if (body.commentId !== undefined && (typeof body.commentId !== 'string' || !/^[\w-]{1,128}$/.test(body.commentId))) throw new PushError('Yorum geçersiz.');
    if (body.updateId !== undefined && (body.commentId !== undefined || typeof body.updateId !== 'string' || !/^[\w-]{1,128}$/.test(body.updateId))) throw new PushError('Düzenleme bildirimi geçersiz.');
    const db = pushDatabase(), task = await db.collection('tasks').doc(body.taskId).get();
    const data = task.data();
    const storedComment = body.commentId && data ? (await db.collection('tasks').doc(body.taskId).collection('comments').doc(body.commentId).get()).data() : null;
    const comment = body.commentId ? storedComment || readTaskComments(data?.comments).find(item => item.id === body.commentId) : null;
    const update = body.updateId ? (await db.collection('tasks').doc(body.taskId).collection('emailAssignments').doc(body.updateId).get()).data() : null;
    const source = (body.updateId ? update : body.commentId ? comment : data) as FirebaseFirestore.DocumentData | undefined;
    if (typeof source?.deliveryJobId === 'string') {
      const expected = body.updateId ? `${body.taskId}--update--${body.updateId}` : body.commentId ? `${body.taskId}--comment--${body.commentId}` : `${body.taskId}--assignment`;
      if (source.deliveryJobId !== expected) throw new PushError('Gönderim işi eşleşmiyor.', 403);
      if (!equalPushSecret(body.secret, source.pushDispatchHash)) throw new PushError('Gönderim doğrulanamadı.', 403);
      const { runTaskDeliveryJob } = await import('@/lib/task-delivery-server');
      const outcome = await runTaskDeliveryJob(source.deliveryJobId, db, { budgetMs: 12000 });
      return NextResponse.json({ ok: !outcome.queued }, { status: outcome.queued ? 202 : 200 });
    }
    if (!pushSettings().enabled) throw new PushError('Telefon bildirimleri henüz yapılandırılmadı.', 503);
    if (body.updateId && (!update || update.kind !== 'update' || update.actorId !== data?.creatorId || !Array.isArray(update.changes) || !update.changes.length || update.changes.length > 6 || !update.changes.every((line: unknown) => typeof line === 'string' && line.length <= 1000) || !Array.isArray(update.recipientIds))) throw new PushError('Düzenleme doğrulanamadı.', 403);
    const createdAt = body.updateId ? Number(update?.assignedAt) : Date.parse(body.commentId ? comment?.timestamp : data?.createdAt);
    if (!data || !Number.isFinite(createdAt) || !equalPushSecret(body.secret, body.updateId ? update?.pushDispatchHash : body.commentId ? comment?.pushDispatchHash : data.pushDispatchHash) || Date.now() - createdAt > 30 * 60 * 1000 || createdAt > Date.now() + 60000) throw new PushError('Gönderim doğrulanamadı veya süresi doldu.', 403);
    const recipients = body.updateId ? [...new Set<string>(update!.recipientIds)].filter(id => typeof id === 'string' && /^[\w-]{1,128}$/.test(id) && id !== update!.actorId && data.assigneeIds?.includes(id)) : body.commentId ? [...new Set<string>([data.creatorId, ...data.assigneeIds])].filter(id => id && id !== comment?.authorId) : taskNotificationRecipients(data as Task);
    const notificationId = body.updateId ? `${body.taskId}--update--${body.updateId}` : body.commentId ? `${body.taskId}--${body.commentId}` : body.taskId;
    if (recipients.length > 100) throw new PushError('Çok fazla alıcı.');
    let pending = false;
    for (const recipientId of recipients) {
      const ref = db.collection('users').doc(recipientId).collection('taskNotifications').doc(notificationId);
      const claimed = await db.runTransaction(async transaction => {
        const notification = await transaction.get(ref), info = notification.data();
        if (!notification.exists || info?.taskId !== task.id || info.recipientId !== recipientId || info.pushComplete) return null;
        if (Number(info.pushLeaseUntil) > Date.now()) { pending = true; return null; }
        transaction.update(ref, { pushLeaseUntil: Date.now() + 180000 });
        return new Set<string>(info.pushDeliveredDevices || []);
      });
      if (!claimed) continue;
      try {
        if (!await mayReceiveTasks(recipientId, body.commentId ? 'comment' : 'assignment')) { await ref.update({ pushComplete: true, pushLeaseUntil: 0 }); continue; }
        const devices = await db.collection('privatePushDevices').where('ownerId', '==', recipientId).limit(10).get();
        let failed = false;
        for (const device of devices.docs) {
          if (claimed.has(device.id)) continue;
          try {
            const saved = device.data();
            // Expire stale installations without downloading any task history.
            // A deployment or inactivity must not revoke a valid subscription.
            const subscription = openSubscription(saved.encrypted, device.id);
            if (subscription.ownerId !== recipientId) throw new Error('Owner mismatch');
            await sendDevicePush(subscription, { title: body.updateId ? 'Görev güncellendi' : body.commentId ? 'Göreve yorum eklendi' : 'Yeni görev', body: (body.updateId ? update!.changes.join(' · ') : `${body.commentId ? comment?.authorName : data.creatorName}: ${data.title}`).slice(0, 240), url: taskNotificationUrl(task.id), tag: `task-${notificationId}`, ownerId: recipientId });
            await ref.update({ pushDeliveredDevices: FieldValue.arrayUnion(device.id) });
          } catch (error) {
            const status = (error as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) await retirePushDevice(device.id, recipientId, db);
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
