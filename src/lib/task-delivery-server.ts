import { randomUUID } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { pushDatabase, pushHash, pushSettings, openSubscription, sendDevicePush, retirePushDevice } from './push-server';
import { normalizeTaskPermissions } from './task-permissions';
import { notificationAllowed } from './notification-preferences';
import { taskAssignmentMailText, taskEmailPublicOrigin, type TaskEmailIssue } from './task-assignment-email';
import { taskSmtpPassword, taskSmtpRecipients, sendTaskSmtp } from './task-smtp';
import { taskNotificationUrl } from './task-notifications';
import { verifyTaskMail, type TaskMailPermit } from './task-delivery-permit';
import { canDiscussTask } from './task-access';

const validId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,128}$/.test(value);
const validProfileId = (value: unknown): value is string => typeof value === 'string' && !!value && value !== '.' && value !== '..' && !/[\/\u0000-\u001f]/.test(value) && Buffer.byteLength(value, 'utf8') <= 1500;
const terminal = new Set(['complete', 'attention', 'cancelled', 'failed']);
const MAX_AGE = 7 * 86400000;
const queueCollection = () => process.env.NODE_ENV === 'development' ? 'taskDeliveryOutboxLocal' : 'taskDeliveryOutbox';
type Job = { version: number; taskId: string; kind: 'assignment' | 'comment' | 'update'; sourceId: string; actorId: string; recipientIds: string[]; assignmentId: string; mailRequested: boolean; mailPermit?: TaskMailPermit; createdAt: number; attempts: number; state: string; leaseUntil?: number; lease?: string; nextAttemptAt?: number; completedRecipients?: string[]; acceptedTargets?: string[]; finishedTargets?: string[]; uncertainTargets?: string[]; issues?: TaskEmailIssue[]; cursor?: number; recipientAttempts?: Record<string,number> };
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
  let pending = false, recipientPending = false, continueSoon = false, mailUnavailable = false;
  const targetSet = (value: unknown) => new Set<string>(Array.isArray(value) ? value.filter(key => typeof key === 'string' && /^(mail|push)-[a-f0-9]{64}$/.test(key)).slice(0,1100) : []);
  const counted = targetSet(job.acceptedTargets), finished = targetSet(job.finishedTargets), unknown = targetSet(job.uncertainTargets);
  const completed = new Set(Array.isArray(job.completedRecipients) ? job.completedRecipients.filter(validProfileId).slice(0,100) : []);
  const recipientAttempts = new Map(Object.entries(job.recipientAttempts || {}).filter(([id,value]) => validProfileId(id) && Number.isSafeInteger(value) && value >= 0).slice(0,100));
  let cursor = Number.isSafeInteger(job.cursor) && Number(job.cursor) >= 0 && Number(job.cursor) < (job.recipientIds?.length || 0) ? job.cursor! : 0;
  const issues: TaskEmailIssue[] = Array.isArray(job.issues) ? job.issues.slice(0,100) : [];
  const recipientProfiles = new Map<string, FirebaseFirestore.DocumentData>();
  const retry = () => { pending = true; recipientPending = true; };
  const count = (key: string) => { counted.add(key); finished.add(key); };
  const finish = async (state: string) => {
    const sent = [...counted].filter(key => key.startsWith('mail-')).length, pushSent = counted.size - sent, uncertain = unknown.size;
    await db.runTransaction(async tx => {
      const saved = (await tx.get(ref)).data();
      if (saved?.lease !== lease) return;
      const retryAt = now() + (continueSoon ? 60000 : Math.min(3600000, 60000 * 2 ** Math.min(Number(job.attempts) || 0, 6)));
      tx.update(ref, { state, leaseUntil: 0, nextAttemptAt: terminal.has(state) ? FieldValue.delete() : retryAt, updatedAt: now(), sent, pushSent, uncertain, issues, acceptedTargets: [...counted], finishedTargets: [...finished], uncertainTargets: [...unknown], completedRecipients: [...completed], cursor, recipientAttempts: Object.fromEntries(recipientAttempts) });
    });
    return result(state, { sent, pushSent, uncertain, issues });
  };
  try {
    const expectedId = job.kind === 'assignment' ? `${job.taskId}--assignment` : `${job.taskId}--${job.kind}--${job.sourceId}`;
    if (job.version !== 1 || expectedId !== id || !validId(job.taskId) || !validProfileId(job.actorId) || !validId(job.sourceId) || !['assignment','comment','update'].includes(job.kind) || typeof job.mailRequested !== 'boolean' || !Array.isArray(job.recipientIds) || job.recipientIds.length > 100 || !job.recipientIds.every(validProfileId) || new Set(job.recipientIds).size !== job.recipientIds.length || !Number.isFinite(job.createdAt) || job.createdAt > now() + 60000) return finish('cancelled');
    if (now() - job.createdAt > MAX_AGE) return finish('failed');
    if (job.mailRequested && !verifyTaskMail(job,job.mailPermit,pushSettings().privateKey,now())) return finish('cancelled');
    const taskRef = db.collection('tasks').doc(job.taskId);
    const sourceRef = job.kind === 'assignment' ? taskRef : taskRef.collection(job.kind === 'comment' ? 'comments' : 'emailAssignments').doc(job.sourceId);
    const [taskDoc, sourceDoc, actorDoc] = await db.getAll(taskRef, sourceRef, db.collection('users').doc(job.actorId));
    const task = taskDoc.data(), source = sourceDoc.data(), actor = actorDoc.data();
    if (!task || !source || !actor || task.deleted || !Array.isArray(task.assigneeIds) || source.deliveryJobId !== id) return finish('cancelled');
    const actorPermission = await permissions(db, actor);
    const isCcOf = (t: FirebaseFirestore.DocumentData, userId: string) => Array.isArray(t.ccIds) && t.ccIds.includes(userId);
    const isCcOnlyOf = (t: FirebaseFirestore.DocumentData, userId: string) => t.creatorId !== userId && !t.assigneeIds?.includes(userId) && isCcOf(t, userId);
    const participant = (userId: string) => task.creatorId === userId || task.assigneeIds.includes(userId) || isCcOf(task, userId);
    if (!actorPermission.view_tasks || (job.kind === 'comment' ? source.authorId !== job.actorId || !canDiscussTask(task, job.actorId) || !actorPermission.comment_tasks : task.creatorId !== job.actorId || (!actorPermission.create_tasks && !actorPermission.edit_own_tasks))) return finish('cancelled');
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
    const issue = (recipientId: string, user: any, reason: TaskEmailIssue['reason']) => { if (!issues.some(item => item.id === recipientId && item.reason === reason)) issues.push({ id: recipientId, name: String(user?.name || recipientId).slice(0,150), email: String(user?.email || '').slice(0,254), reason }); };

    const deliver = async (key: string, recipientId: string, channel: 'email' | 'push', address: string, provider: () => Promise<'sent' | 'rejected'>) => {
      if (finished.has(key)) return;
      if (now() >= deadline) { continueSoon = true; retry(); return; }
      const ledger = ref.collection('targets').doc(key);
      const reservation = await db.runTransaction(async tx => {
        const [lockedJob, targetDoc, profileDoc, currentTask] = await tx.getAll(ref, ledger, db.collection('users').doc(recipientId), taskRef);
        if (lockedJob.data()?.lease !== lease || Number(lockedJob.data()?.leaseUntil) <= now()) return 'retry';
        const previous = targetDoc.data(), user = profileDoc.data(), current = currentTask.data();
        if (!current || current.deleted || !user || !(current.assigneeIds?.includes(recipientId) || isCcOf(current, recipientId) || job.kind === 'comment' && current.creatorId === recipientId)) return 'skipped';
        const effectiveKind = isCcOnlyOf(current, recipientId) ? 'task_cc' : kind;
        const role = user.role === 'Admin' ? null : typeof user.role === 'string' && /^[^/]{1,128}$/.test(user.role) ? await tx.get(db.collection('roles').doc(user.role)) : null;
        if (user.role !== 'Admin' && ({ ...role?.data()?.permissions, ...user.customPermissions }).view_tasks !== true || !notificationAllowed(user.notificationPreferences, effectiveKind, channel) || channel === 'push' && user.pushDevicePreference?.enabled === false) return 'skipped';
        if (channel === 'email' && String(user.email || '').trim().toLowerCase() !== address) return 'retry';
        if (previous?.state === 'sending') { tx.set(ledger, { ...previous, state: 'unconfirmed', updatedAt: now() }); return 'unconfirmed'; }
        if (['sent','rejected','unconfirmed'].includes(previous?.state)) return previous!.state as string;
        tx.set(ledger, { state: 'sending', recipientId, channel, lease, startedAt: now(), attempts: (Number(previous?.attempts) || 0) + 1 });
        return 'claimed';
      });
      if (reservation !== 'claimed') {
        if (reservation === 'sent') count(key);
        if (reservation === 'unconfirmed') unknown.add(key);
        if (reservation === 'retry') retry(); else finished.add(key);
        if (reservation === 'rejected' && channel === 'email') issue(recipientId, recipientProfiles.get(recipientId) || { email: address }, 'smtp_rejected');
        return;
      }
      let state: 'sent' | 'rejected' | 'retry' | 'unconfirmed';
      try { state = await provider(); }
      catch (error) {
        const status = Number((error as any)?.statusCode);
        state = (error as any)?.safeToRetry === true || channel === 'push' && (status === 429 || status >= 500 && status < 600) ? 'retry' : 'unconfirmed';
        if (channel === 'email' && state === 'retry') mailUnavailable = true;
      }
      // If recording an accepted provider response fails, the durable 'sending'
      // record is NOT resent on recovery; it becomes 'unconfirmed' for review.
      await ledger.update({ state, updatedAt: now() });
      if (state === 'sent') count(key);
      if (state === 'retry') retry(); else finished.add(key);
      if (state === 'unconfirmed') unknown.add(key);
      if (state === 'rejected' && channel === 'email') issue(recipientId, recipientProfiles.get(recipientId) || { email: address }, 'smtp_rejected');
    };

    const startCursor = cursor;
    for (let offset = 0; offset < job.recipientIds.length; offset++) {
      const index = (startCursor + offset) % job.recipientIds.length, recipientId = job.recipientIds[index];
      if (completed.has(recipientId)) continue;
      if (now() >= deadline) { pending = true; continueSoon = true; break; }
      cursor = (index + 1) % job.recipientIds.length;
      const attempt = recipientAttempts.get(recipientId) || 0;
      recipientAttempts.set(recipientId, attempt + 1);
      recipientPending = false;
      // Re-check profile/permission problems for unfinished recipients; keep
      // definitive provider rejections as historical delivery evidence.
      for (let i = issues.length - 1; i >= 0; i--) if (issues[i].id === recipientId && issues[i].reason !== 'smtp_rejected') issues.splice(i, 1);
      if (recipientId === job.actorId || !participant(recipientId) || job.kind !== 'comment' && !task.assigneeIds.includes(recipientId) && !isCcOf(task, recipientId)) { completed.add(recipientId); continue; }
      const recipientKind = isCcOnlyOf(task, recipientId) ? 'task_cc' : kind;
      const user = (await db.collection('users').doc(recipientId).get()).data();
      if (!user) { if (job.mailRequested) issue(recipientId, user, 'missing_account'); completed.add(recipientId); continue; }
      recipientProfiles.set(recipientId, user);
      const allowed = await permissions(db, user);
      if (!allowed.view_tasks) { if (job.mailRequested && notificationAllowed(user.notificationPreferences, recipientKind, 'email')) issue(recipientId, user, 'no_task_access'); completed.add(recipientId); continue; }
      const mail = async () => {
      if (job.mailRequested && notificationAllowed(user.notificationPreferences, recipientKind, 'email')) {
        if (mailUnavailable) { retry(); return; }
        const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
        if (email.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) issue(recipientId, user, 'invalid_email');
        else if (job.mailPermit && !job.mailPermit.recipients.some(person=>person.id===recipientId&&person.email===email)) issue(recipientId,user,'email_changed');
        else if (taskSmtpRecipients([email]).length) {
          // Resolve configuration BEFORE reserving an irreversible SMTP attempt.
          let password: string | undefined;
          try { password = taskSmtpPassword(); } catch { mailUnavailable = true; retry(); }
          if (password) await deliver(`mail-${pushHash(email)}`, recipientId, 'email', email, async () => {
            const delivery = await sendTaskSmtp(password!, [email], { ...content, messageId: `<task-${pushHash(id+'|'+email)}@medeferp.com>` }, true);
            return delivery.rejected.includes(email) ? 'rejected' : 'sent';
          });
        }
      }
      };
      const push = async () => {
      if (user.pushDevicePreference?.enabled !== false && notificationAllowed(user.notificationPreferences, recipientKind, 'push')) {
        if (!pushSettings().enabled) { retry(); return; }
        const devices = await db.collection('privatePushDevices').where('ownerId','==',recipientId).limit(10).get();
        for (const device of devices.docs) {
          const key = `push-${pushHash(recipientId+'|'+device.id)}`;
          if (finished.has(key)) continue;
          if (now() >= deadline) { continueSoon = true; retry(); break; }
          let subscription: ReturnType<typeof openSubscription>;
          try { subscription = openSubscription(device.data().encrypted, device.id); if (subscription.ownerId !== recipientId) throw new Error(); }
          catch { retry(); continue; }
          await deliver(key, recipientId, 'push', '', async () => {
            try { await sendDevicePush(subscription, { title, body: `${actor.name || 'Personel'}: ${job.kind === 'update' ? source.changes.join(' · ') : task.title}`.slice(0,240), url: taskNotificationUrl(job.taskId), tag: `task-delivery-${id}`, ownerId: recipientId }); return 'sent'; }
            catch (error) { if ([404,410].includes(Number((error as any)?.statusCode))) { await retirePushDevice(device.id, recipientId, db); return 'rejected'; } throw error; }
          });
        }
      }
      };
      // Slow/retrying mail cannot permanently starve phone delivery (or vice
      // versa). Rotate the first channel and recipient between server runs.
      for (const send of attempt % 2 ? [mail, push] : [push, mail]) await send();
      if (!recipientPending) completed.add(recipientId);
    }
    return finish(pending ? 'pending' : unknown.size || issues.length ? 'attention' : 'complete');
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
