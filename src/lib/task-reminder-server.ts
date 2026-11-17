import { randomUUID } from 'node:crypto';
import { FieldPath, FieldValue, type Firestore } from 'firebase-admin/firestore';
import { notificationAllowed } from './notification-preferences';
import { openSubscription, pushDatabase, pushHash, pushSettings, sendDevicePush, retirePushDevice } from './push-server';
import { taskNotificationUrl } from './task-notifications';
import { reminderDay, reminderIdentity, reminderRecipients, taskReminder, TASK_REMINDER_STATUSES, type ReminderTask } from './task-reminders';
import { sendTaskSmtp, taskSmtpPassword, taskSmtpRecipients } from './task-smtp';
import { taskEmailPublicOrigin } from './task-assignment-email';

const kinds = ['task_due_soon', 'task_overdue'] as const;
const channels = ['site', 'push', 'email'] as const;

// Opt-in recipients only. No user/task live listeners, comment reads or file downloads.
async function optedInUsers(db: Firestore) {
  const users = new Set<string>();
  for (const kind of kinds) for (const channel of channels) {
    let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    while (true) {
      let query = db.collection('users').where(`notificationPreferences.${kind}.${channel}`, '==', true).orderBy(FieldPath.documentId()).select().limit(200);
      if (cursor) query = query.startAfter(cursor);
      const page = await query.get();
      page.docs.forEach(doc => users.add(doc.id));
      if (users.size > 5000) throw new Error('REMINDER_RECIPIENT_LIMIT');
      if (page.size < 200) break;
      cursor = page.docs.at(-1);
    }
  }
  return users;
}

async function deliver(db: Firestore, taskId: string, recipientId: string, now: Date, deadline: number) {
  const checkBudget = () => { if (Date.now() >= deadline) throw new Error('REMINDER_CONTINUE'); };
  checkBudget();
  const taskRef = db.collection('tasks').doc(taskId), userRef = db.collection('users').doc(recipientId);
  const payload = await db.runTransaction(async tx => {
    const [taskDoc, userDoc] = await Promise.all([tx.get(taskRef), tx.get(userRef)]);
    const task = taskDoc.data() as ReminderTask | undefined, user = userDoc.data();
    if (!task || !user || !reminderRecipients(task).includes(recipientId)) return null;
    const signal = taskReminder(task, now);
    if (!signal || !channels.some(channel => notificationAllowed(user.notificationPreferences, signal.kind, channel))) return null;
    if (user.role !== 'Admin') {
      if (typeof user.role !== 'string' || !/^[^/]{1,128}$/.test(user.role)) return null;
      const role = await tx.get(db.collection('roles').doc(user.role));
      if ({ ...role.data()?.permissions, ...user.customPermissions }.view_tasks !== true) return null;
    }
    const key = 'deadline-' + pushHash(reminderIdentity(taskId, signal));
    const ledger = db.collection('taskReminderDeliveries').doc(key).collection('recipients').doc(recipientId);
    const previous = (await tx.get(ledger)).data() || {};
    const title = signal.kind === 'task_due_soon' ? 'Görevin süresi yaklaşıyor' : 'Görevin süresi geçti';
    const body = `${String(task.title || 'Görev').slice(0, 180)} · Son tarih: ${signal.dueDay.split('-').reverse().join('.')}`;
    const url = taskNotificationUrl(taskId);
    if (!previous.siteDone && notificationAllowed(user.notificationPreferences, signal.kind, 'site')) {
      tx.set(userRef.collection('taskNotifications').doc(key), { id: key, taskId, recipientId, kind: signal.kind, title, body, url, createdAt: now.toISOString(), read: false });
      tx.set(ledger, { siteDone: true, createdAt: now.toISOString() }, { merge: true });
    }
    return { key, ledger, previous, title, body, url, user, signal };
  });
  if (!payload) return;
  const { key, ledger, previous, title, body, url, user, signal } = payload;
  let pushFailure: unknown;
  if (user.pushDevicePreference?.enabled !== false && !previous.pushDone && notificationAllowed(user.notificationPreferences, signal.kind, 'push')) {
    try {
    if (!pushSettings().enabled) throw new Error('REMINDER_PUSH_NOT_CONFIGURED');
    const devices = await db.collection('privatePushDevices').where('ownerId', '==', recipientId).limit(10).get();
    for (const device of devices.docs) {
      checkBudget();
      if (previous.pushDevices?.includes(device.id)) continue;
      try {
        const value = device.data();
        // A valid idle device remains subscribed; provider 404/410 revokes it.
        const subscription = openSubscription(value.encrypted, device.id);
        if (subscription.ownerId !== recipientId) throw new Error('REMINDER_DEVICE_OWNER');
        await sendDevicePush(subscription, { title, body, url, tag: key, ownerId: recipientId });
        await ledger.set({ pushDevices: FieldValue.arrayUnion(device.id) }, { merge: true });
      } catch (error) {
        if ([404, 410].includes(Number((error as any).statusCode))) await retirePushDevice(device.id, recipientId, db); else throw error;
      }
    }
    await ledger.set({ pushDone: true }, { merge: true });
    } catch (error) { pushFailure = error; }
  }
  if (!previous.smtpDelivery && notificationAllowed(user.notificationPreferences, signal.kind, 'email')) {
    checkBudget();
    const email = user.email;
    const addresses = typeof email === 'string' && email.length <= 254 && !/[\u0000-\u001f]/.test(email) && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email) ? taskSmtpRecipients([email]) : [];
    if (addresses.length) {
      const password = taskSmtpPassword();
      // SMTP may accept a message before a connection fails: never resend an ambiguous delivery.
      await ledger.set({ smtpDelivery: 'sending' }, { merge: true });
      try {
        await sendTaskSmtp(password, addresses, { subject: `MEDEF ERP · ${title}`, text: `${title}\n\n${body}\n\nGörevi aç: ${taskEmailPublicOrigin(process.env.TASK_EMAIL_PUBLIC_URL)}${url}` });
        await ledger.set({ smtpDelivery: 'sent' }, { merge: true });
      } catch { await ledger.set({ smtpDelivery: 'unconfirmed' }, { merge: true }); }
    }
  }
  if (pushFailure) throw pushFailure;
}

export async function runTaskReminders(now = new Date(), db: Firestore = pushDatabase()) {
  const day = reminderDay(now)!;
  const run = db.collection('taskReminderRuns').doc(day), lease = randomUUID();
  const claim = await db.runTransaction(async tx => {
    const saved = (await tx.get(run)).data() || {};
    if (saved.complete) return { state: 'complete' as const };
    if (Number(saved.leaseUntil) > Date.now()) return { state: 'busy' as const };
    tx.set(run, { lease, leaseUntil: Date.now() + 360000 }, { merge: true });
    return { state: 'claimed' as const, cursor: typeof saved.cursor === 'string' ? saved.cursor : '' };
  });
  if (claim.state !== 'claimed') return { complete: claim.state === 'complete', scanned: 0 };
  const started = Date.now(); let cursor = claim.cursor, scanned = 0, complete = false;
  try {
    const users = await optedInUsers(db);
    if (!users.size) complete = true;
    while (!complete && Date.now() - started < 45000) {
      let query = db.collection('tasks').where('status', 'in', TASK_REMINDER_STATUSES).orderBy(FieldPath.documentId()).select('title', 'status', 'dueDate', 'creatorId', 'assigneeIds').limit(50);
      if (cursor) query = query.startAfter(cursor);
      const page = await query.get();
      if (!page.size) { complete = true; break; }
      for (const doc of page.docs) {
        const task = doc.data() as ReminderTask;
        if (taskReminder(task, now)) for (const id of reminderRecipients(task).filter(id => users.has(id))) await deliver(db, doc.id, id, now, started + 45000);
        cursor = doc.id; scanned++;
        if (Date.now() - started >= 45000) break;
      }
      await run.set({ cursor }, { merge: true });
      if (cursor === page.docs.at(-1)?.id && page.size < 50) complete = true;
    }
    return { complete, scanned };
  } finally {
    await db.runTransaction(async tx => {
      const saved = (await tx.get(run)).data();
      if (saved?.lease === lease) tx.set(run, { complete, cursor, leaseUntil: 0, updatedAt: new Date().toISOString() }, { merge: true });
    });
  }
}
