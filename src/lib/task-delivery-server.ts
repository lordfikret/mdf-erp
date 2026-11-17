import { randomUUID } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { pushDatabase, pushHash, pushSettings, openSubscription, sendDevicePush, retirePushDevice } from './push-server';
import { normalizeTaskPermissions } from './task-permissions';
import { notificationAllowed } from './notification-preferences';
import { taskAssignmentMailText, taskEmailPublicOrigin, type TaskEmailIssue } from './task-assignment-email';
import { taskSmtpPassword, taskSmtpRecipients, sendTaskSmtp } from './task-smtp';
import { taskNotificationUrl } from './task-notifications';

const validId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,128}$/.test(value);
const terminal = new Set(['complete', 'attention', 'cancelled', 'failed']);
const MAX_AGE = 7 * 86400000;
const queueCollection = () => process.env.NODE_ENV === 'development' ? 'taskDeliveryOutboxLocal' : 'taskDeliveryOutbox';
type Job = { version: number; taskId: string; kind: 'assignment' | 'comment' | 'update'; sourceId: string; actorId: string; recipientIds: string[]; assignmentId: string; mailRequested: boolean; createdAt: number; attempts: number; state: string; leaseUntil?: number; lease?: string; nextAttemptAt?: number };
type Result = { state: string; queued: boolean; sent: number; pushSent: number; issues: TaskEmailIssue[]; uncertain: number };
const result = (state: string, data: any = {}): Result => ({ state, queued: !terminal.has(state), sent: Number(data.sent) || 0, pushSent: Number(data.pushSent) || 0, issues: Array.isArray(data.issues) ? data.issues : [], uncertain: Number(data.uncertain) || 0 });

async function permissions(db: Firestore, user: FirebaseFirestore.DocumentData) {
  if (user.role === 'Admin') return { view_tasks: true, create_tasks: true, edit_own_tasks: true, comment_tasks: true };
  const role = typeof user.role === 'string' && /^[^/]{1,128}$/.test(user.role) ? await db.collection('roles').doc(user.role).get() : null;
  return normalizeTaskPermissions({ ...role?.data()?.permissions, ...user.customPermissions });
}

/** Called by authenticated fast-paths or the OIDC-only scheduler. Never scans tasks. */
export async function runTaskDeliveryJob(id: string, db: Firestore = pushDatabase(), options: { budgetMs?: number; now?: () => number } = {}): Promise<Result> {
  if (!/^[\w-]{1,420}$/.test(id)) throw new Error('INVALID_DELIVERY_ID');
  const now = options.now || Date.now, deadline = now() + (options.budgetMs || 15000), lease = randomUUID();
  const ref = db.collection(queueCollection()).doc(id);
  const claim = await db.runTransaction(async tx => {
    const saved = (await tx.get(ref)).data();
    if (!saved) return { done: result('cancelled') };
    if (terminal.has(saved.state)) return { done: result(saved.state, saved) };
    if (Number(saved.leaseUntil) > now() || Number(saved.nextAttemptAt) > now()) return { done: result('pending', saved) };
    tx.update(ref, { lease, leaseUntil: now() + 120000, nextAttemptAt: now() + 120000, attempts: (Number(saved.attempts) || 0) + 1, state: 'processing' });
    return { job: saved as Job };
  });
  if (claim.done) return claim.done;
  const job = claim.job!;
  let pending = false, sent = 0, pushSent = 0, uncertain = 0;
  const issues: TaskEmailIssue[] = [];
  const recipientProfiles = new Map<string, FirebaseFirestore.DocumentData>();
  const counted = new Set<string>();
  const count = (key: string, channel: 'email' | 'push') => { if (!counted.has(key)) { counted.add(key); if (channel === 'email') sent++; else pushSent++; } };
  const finish = async (state: string) => {
    await db.runTransaction(async tx => {
      const saved = (await tx.get(ref)).data();
      if (saved?.lease !== lease) return;
      const retryAt = now() + Math.min(3600000, 60000 * 2 ** Math.min(Number(job.attempts) || 0, 6));
      tx.update(ref, { state, leaseUntil: 0, nextAttemptAt: terminal.has(state) ? FieldValue.delete() : retryAt, updatedAt: now(), sent, pushSent, uncertain, issues });
    });
    return result(state, { sent, pushSent, uncertain, issues });
  };
  try {
    const expectedId = job.kind === 'assignment' ? `${job.taskId}--assignment` : `${job.taskId}--${job.kind}--${job.sourceId}`;
    if (job.version !== 1 || expectedId !== id || !validId(job.taskId) || !validId(job.actorId) || !validId(job.sourceId) || !['assignment','comment','update'].includes(job.kind) || typeof job.mailRequested !== 'boolean' || !Array.isArray(job.recipientIds) || job.recipientIds.length > 100 || !job.recipientIds.every(validId) || new Set(job.recipientIds).size !== job.recipientIds.length || !Number.isFinite(job.createdAt) || job.createdAt > now() + 60000) return finish('cancelled');
    if (now() - job.createdAt > MAX_AGE) return finish('failed');
    const taskRef = db.collection('tasks').doc(job.taskId);
    const sourceRef = job.kind === 'assignment' ? taskRef : taskRef.collection(job.kind === 'comment' ? 'comments' : 'emailAssignments').doc(job.sourceId);
    const [taskDoc, sourceDoc, actorDoc] = await db.getAll(taskRef, sourceRef, db.collection('users').doc(job.actorId));
    const task = taskDoc.data(), source = sourceDoc.data(), actor = actorDoc.data();
    if (!task || !source || !actor || task.deleted || !Array.isArray(task.assigneeIds) || source.deliveryJobId !== id) return finish('cancelled');
    const actorPermission = await permissions(db, actor);
    const participant = (userId: string) => task.creatorId === userId || task.assigneeIds.includes(userId);
    if (!actorPermission.view_tasks || (job.kind === 'comment' ? source.authorId !== job.actorId || !participant(job.actorId) || !actorPermission.comment_tasks : task.creatorId !== job.actorId || (!actorPermission.create_tasks && !actorPermission.edit_own_tasks))) return finish('cancelled');
    if (job.kind === 'update' && (source.kind !== 'update' || source.actorId !== job.actorId || !Array.isArray(source.changes) || !source.changes.length || source.changes.length > 6 || !source.changes.every((value: unknown) => typeof value === 'string' && value.length <= 1000))) return finish('cancelled');
    const sourceTime = job.kind === 'update' ? Number(source.assignedAt) : Date.parse(job.kind === 'comment' ? source.timestamp : task.createdAt);
    if (!Number.isFinite(sourceTime) || Math.abs(sourceTime - job.createdAt) > 300000) return finish('cancelled');
    if (job.mailRequested) {
      if (!validId(job.assignmentId)) return finish('cancelled');
      const assignment = (await taskRef.collection('emailAssignments').doc(job.assignmentId).get()).data();
      if (!assignment || assignment.actorId !== job.actorId || assignment.deliveryJobId !== id || !Array.isArray(assignment.recipientIds) || JSON.stringify([...assignment.recipientIds].sort()) !== JSON.stringify([...job.recipientIds].sort()) || (job.kind === 'comment' && (assignment.kind !== 'comment' || assignment.commentId !== job.sourceId)) || (job.kind === 'update' && job.assignmentId !== job.sourceId)) return finish('cancelled');
      // Never replay mail already handled by an older implementation.
      if (assignment.smtpDelivery || assignment.gmailDelivery) job.mailRequested = false;
    }
    const url = `${taskEmailPublicOrigin(process.env.TASK_EMAIL_PUBLIC_URL)}${taskNotificationUrl(job.taskId)}`;
    const content = taskAssignmentMailText(task.title, actor.name, task.dueDate, url, task.description);
    const title = job.kind === 'update' ? 'Görev güncellendi' : job.kind === 'comment' ? 'Göreve yorum eklendi' : 'Yeni görev';
    if (job.kind !== 'assignment') {
      content.subject = `MEDEF ERP · ${title}: ${String(task.title).replace(/[\r\n\u0000-\u001f]/g, ' ').slice(0,160)}`;
      content.text = `${actor.name || 'Personel'} · ${title}\n\nGörev: ${task.title}\n\n${job.kind === 'update' ? source.changes.join('\n') : String(source.text || '').slice(0,5000)}${job.kind === 'update' && task.description ? '\n\nGüncel açıklama:\n'+task.description : ''}\n\nGörevi aç: ${url}`;
      if (job.kind === 'comment' && source.attachments?.length) content.text += `\n\nBu yoruma ${source.attachments.length} dosya eklenmiştir.`;
    }
    const kind = job.kind === 'comment' ? 'comment' : 'assignment';
    const issue = (recipientId: string, user: any, reason: TaskEmailIssue['reason']) => issues.push({ id: recipientId, name: String(user?.name || recipientId).slice(0,150), email: String(user?.email || '').slice(0,254), reason });

    const deliver = async (key: string, recipientId: string, channel: 'email' | 'push', address: string, provider: () => Promise<'sent' | 'rejected'>) => {
      if (now() >= deadline) { pending = true; return; }
      const ledger = ref.collection('targets').doc(key);
      const reservation = await db.runTransaction(async tx => {
        const [lockedJob, targetDoc, profileDoc, currentTask] = await tx.getAll(ref, ledger, db.collection('users').doc(recipientId), taskRef);
        if (lockedJob.data()?.lease !== lease || Number(lockedJob.data()?.leaseUntil) <= now()) return 'retry';
        const previous = targetDoc.data(), user = profileDoc.data(), current = currentTask.data();
        if (!current || current.deleted || !user || !(current.assigneeIds?.includes(recipientId) || job.kind === 'comment' && current.creatorId === recipientId)) return 'skipped';
        const role = user.role === 'Admin' ? null : typeof user.role === 'string' && /^[^/]{1,128}$/.test(user.role) ? await tx.get(db.collection('roles').doc(user.role)) : null;
        if (user.role !== 'Admin' && ({ ...role?.data()?.permissions, ...user.customPermissions }).view_tasks !== true || !notificationAllowed(user.notificationPreferences, kind, channel) || channel === 'push' && user.pushDevicePreference?.enabled === false) return 'skipped';
        if (channel === 'email' && String(user.email || '').trim().toLowerCase() !== address) return 'retry';
        if (previous?.state === 'sending') { tx.set(ledger, { ...previous, state: 'unconfirmed', updatedAt: now() }); return 'unconfirmed'; }
        if (['sent','rejected','unconfirmed'].includes(previous?.state)) return previous!.state as string;
        tx.set(ledger, { state: 'sending', recipientId, channel, lease, startedAt: now(), attempts: (Number(previous?.attempts) || 0) + 1 });
        return 'claimed';
      });
      if (reservation !== 'claimed') {
        if (reservation === 'sent') count(key, channel);
        if (reservation === 'unconfirmed') uncertain++;
        if (reservation === 'retry') pending = true;
        if (reservation === 'rejected' && channel === 'email') issue(recipientId, recipientProfiles.get(recipientId) || { email: address }, 'smtp_rejected');
        return;
      }
      let state: 'sent' | 'rejected' | 'retry' | 'unconfirmed';
      try { state = await provider(); }
      catch (error) {
        const status = Number((error as any)?.statusCode);
        state = (error as any)?.safeToRetry === true || channel === 'push' && (status === 429 || status >= 500 && status < 600) ? 'retry' : 'unconfirmed';
      }
      // If recording an accepted provider response fails, the durable 'sending'
      // record is NOT resent on recovery; it becomes 'unconfirmed' for review.
      await ledger.update({ state, updatedAt: now() });
      if (state === 'sent') count(key, channel);
      if (state === 'retry') pending = true;
      if (state === 'unconfirmed') uncertain++;
      if (state === 'rejected' && channel === 'email') issue(recipientId, recipientProfiles.get(recipientId) || { email: address }, 'smtp_rejected');
    };

    for (const recipientId of job.recipientIds) {
      if (now() >= deadline) { pending = true; break; }
      if (recipientId === job.actorId || !participant(recipientId) || job.kind !== 'comment' && !task.assigneeIds.includes(recipientId)) continue;
      const user = (await db.collection('users').doc(recipientId).get()).data();
      if (!user) { if (job.mailRequested) issue(recipientId, user, 'missing_account'); continue; }
      recipientProfiles.set(recipientId, user);
      const allowed = await permissions(db, user);
      if (!allowed.view_tasks) { if (job.mailRequested && notificationAllowed(user.notificationPreferences, kind, 'email')) issue(recipientId, user, 'no_task_access'); continue; }
      if (job.mailRequested && notificationAllowed(user.notificationPreferences, kind, 'email')) {
        const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
        if (email.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) issue(recipientId, user, 'invalid_email');
        else if (taskSmtpRecipients([email]).length) {
          // Resolve configuration BEFORE reserving an irreversible SMTP attempt.
          let password: string | undefined;
          try { password = taskSmtpPassword(); } catch { pending = true; }
          if (password) await deliver(`mail-${pushHash(email)}`, recipientId, 'email', email, async () => {
            const delivery = await sendTaskSmtp(password!, [email], { ...content, messageId: `<task-${pushHash(id+'|'+email)}@medeferp.com>` }, true);
            return delivery.rejected.includes(email) ? 'rejected' : 'sent';
          });
        }
      }
      if (user.pushDevicePreference?.enabled !== false && notificationAllowed(user.notificationPreferences, kind, 'push')) {
        if (!pushSettings().enabled) { pending = true; continue; }
        const devices = await db.collection('privatePushDevices').where('ownerId','==',recipientId).limit(10).get();
        for (const device of devices.docs) {
          if (now() >= deadline) { pending = true; break; }
          let subscription: ReturnType<typeof openSubscription>;
          try { subscription = openSubscription(device.data().encrypted, device.id); if (subscription.ownerId !== recipientId) throw new Error(); }
          catch { pending = true; continue; }
          await deliver(`push-${pushHash(recipientId+'|'+device.id)}`, recipientId, 'push', '', async () => {
            try { await sendDevicePush(subscription, { title, body: `${actor.name || 'Personel'}: ${job.kind === 'update' ? source.changes.join(' · ') : task.title}`.slice(0,240), url: taskNotificationUrl(job.taskId), tag: `task-delivery-${id}`, ownerId: recipientId }); return 'sent'; }
            catch (error) { if ([404,410].includes(Number((error as any)?.statusCode))) { await retirePushDevice(device.id, recipientId, db); return 'rejected'; } throw error; }
          });
        }
      }
    }
    return finish(pending ? 'pending' : uncertain || issues.length ? 'attention' : 'complete');
  } catch {
    // No authentication tokens, SMTP credentials or subscription data are logged.
    return finish('pending');
  }
}

export async function drainTaskDeliveries(db: Firestore = pushDatabase(), options: { budgetMs?: number; now?: () => number } = {}) {
  const now = options.now || Date.now, deadline = now() + (options.budgetMs || 45000);
  const page = await db.collection(queueCollection()).where('nextAttemptAt','<=',now()).orderBy('nextAttemptAt').limit(20).get();
  let processed = 0;
  for (const job of page.docs) { if (now() >= deadline) break; await runTaskDeliveryJob(job.id, db, { now, budgetMs: Math.min(15000,deadline-now()) }); processed++; }
  return { processed, more: processed < page.size || page.size === 20 };
}
