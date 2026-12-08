import { FieldPath, FieldValue, type Firestore } from 'firebase-admin/firestore';
import { notificationAllowed } from './notification-preferences';
import { shipmentNoticeMatches, workflowCandidatePermissions, workflowCollections, workflowPublisher, workflowRecipient, type WorkflowEvent } from './workflow-notifications';
import { equalPushSecret, openSubscription, PushError, pushDatabase, pushSettings, sendDevicePush, retirePushDevice } from './push-server';
import { sendTaskSmtp, taskSmtpPassword, taskSmtpRecipients } from './task-smtp';
import { taskEmailPublicOrigin } from './task-assignment-email';
import { isNotificationsGloballyMuted } from './notification-mute-server';

const validId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,128}$/.test(value);
const profileFields = ['role', 'customPermissions', 'notificationPreferences', 'email', 'name'];
const permissionsFor = (profile: FirebaseFirestore.DocumentData, roles: Map<string, any>) => ({ ...roles.get(profile.role), ...profile.customPermissions });
export async function workflowTargets(db: Firestore, event: WorkflowEvent, roles: Map<string, any>, overtimeSource?: import('./overtime').OvertimeRecord, knownParticipants?: string[]) {
  const overtimePending = event.kind === 'overtime_pending';
  const approver = (role: string, permissions: Record<string, boolean>) => role === 'Admin' || (permissions.view_overtime === true && permissions.approve_overtime === true);
  let participants: string[] = [];
  if (event.module === 'overtime') {
    const { overtimeTargets } = await import('./overtime-delivery-server');
    const source = overtimeSource || { ...(await db.collection('overtimeRequests').doc(event.sourceId).get()).data(), id: event.sourceId } as import('./overtime').OvertimeRecord;
    participants = knownParticipants ?? await overtimeTargets(db, event, source);
    if (!overtimePending) return participants;
  }
  if (event.module === 'issue' && event.kind === 'issue_updated') {
    const ticket = (await db.collection('issueTickets').doc(event.sourceId).get()).data();
    const reporterId = typeof ticket?.reporterId === 'string' ? ticket.reporterId : '';
    if (validId(reporterId) && reporterId !== event.actorId) {
      participants = [reporterId];
    }
  }
  const eligible = (role: string, permissions: Record<string, boolean>) => overtimePending ? approver(role, permissions) : workflowRecipient(event, role, permissions);
  const roleIds = [...new Set(['Admin', ...[...roles].filter(([role, permissions]) => eligible(role, permissions)).map(([role]) => role)])];
  const candidates = new Map<string, FirebaseFirestore.DocumentData>();
  const collect = async (base: FirebaseFirestore.Query) => {
    let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    while (true) {
      let q = base.orderBy(FieldPath.documentId()).limit(200).select(...profileFields);
      if (cursor) q = q.startAfter(cursor);
      const page = await q.get();
      page.docs.forEach(doc => candidates.set(doc.id, doc.data()));
      if (candidates.size > 1000) throw new PushError('Bildirim alıcı sayısı sınırı aşıldı; kayıt korunuyor.', 503);
      if (page.size < 200) break;
      cursor = page.docs.at(-1);
    }
  };
  for (let i = 0; i < roleIds.length; i += 10) await collect(db.collection('users').where('role', 'in', roleIds.slice(i, i + 10)));
  // Kişiye özel izinler farklı bir roldeki yetkiliyi de alıcı yapabilir.
  for (const key of overtimePending ? ['view_overtime', 'approve_overtime'] : workflowCandidatePermissions(event.module)) await collect(db.collection('users').where(`customPermissions.${key}`, '==', true));
  return [...new Set([...participants, ...[...candidates].filter(([id, data]) => id !== event.actorId && eligible(String(data.role || ''), permissionsFor(data, roles)) &&
    (event.module !== 'shipment' || (['site', 'push', 'email'] as const).some(channel => notificationAllowed(data.notificationPreferences, event.kind, channel)))).map(([id]) => id)])];
}

export async function dispatchWorkflowNotification(eventId: unknown, secret: unknown) {
  if (!validId(eventId) || typeof secret !== 'string') throw new PushError('Bildirim isteği geçersiz.');
  const db = pushDatabase(), ref = db.collection('workflowNotificationEvents').doc(eventId);
  const snapshot = await ref.get(), event = snapshot.data() as WorkflowEvent | undefined;
  const age = event ? Date.now() - Date.parse(event.createdAt) : NaN;
  const moduleKinds = { cup: ['cup_pending', 'cup_conditional', 'cup_result'], gkk: ['gkk_created', 'gkk_result'], quarantine: ['quarantine_created', 'quarantine_request', 'quarantine_result', 'quarantine_released'], overtime: ['overtime_result', 'overtime_pending'], shipment: ['shipment_production', 'shipment_warehouse'], issue: ['issue_created', 'issue_updated'] };
  if (!event || !Object.hasOwn(moduleKinds, event.module) || !moduleKinds[event.module].includes(event.kind) || typeof event.created !== 'boolean' || typeof event.previousStatus !== 'string' || !validId(event.sourceId) || !validId(event.actorId) || !Number.isFinite(age) || age < -60000 || age > 30 * 60000 || !equalPushSecret(secret, event.pushDispatchHash)) throw new PushError('Bildirim doğrulanamadı veya süresi doldu.', 403);
  if (snapshot.data()?.complete) return true;
  if (await isNotificationsGloballyMuted(db)) {
    await ref.update({ complete: true, mutedSkipped: true });
    return true;
  }
  const [source, actor, roleSnapshot] = await Promise.all([db.collection(workflowCollections[event.module]).doc(event.sourceId).get(), db.collection('users').doc(event.actorId).get(), db.collection('roles').select('permissions').get()]);
  const roles = new Map(roleSnapshot.docs.map(doc => [doc.id, doc.data().permissions || {}]));
  const actorProfile = actor.data();
  if (!source.exists || source.data()?.deletedAt || source.data()?.deleted === true || !actorProfile || !workflowPublisher(event, String(actorProfile.role || ''), permissionsFor(actorProfile, roles))) throw new PushError('Bildirim kaydına erişim yetkisi bulunmuyor.', 403);
  if (event.module === 'shipment' && !shipmentNoticeMatches(event, source.data()!)) {
    await ref.update({ complete: true });
    return true;
  }
  const shipment = event.module === 'shipment' ? source.data() : undefined;
  const shipmentPallet = shipment?.pallets?.find((pallet: { id: string }) => pallet.id === event.palletId);
  const overtimeSource = event.module === 'overtime' ? { ...source.data(), id: source.id } as import('./overtime').OvertimeRecord : undefined;
  const overtimePending = event.kind === 'overtime_pending';
  let pendingParticipants: string[] = [];
  if (overtimeSource) {
    const { overtimeEventSource, overtimeTargets } = await import('./overtime-delivery-server');
    const rows = await overtimeEventSource(db, eventId, event, overtimeSource);
    if (overtimePending) {
      if (!rows.length) { await ref.update({ complete: true }); return true; }
      overtimeSource.rows = rows;
      pendingParticipants = await overtimeTargets(db, event, overtimeSource);
    }
  }
  const claim = await db.runTransaction(async tx => {
    const saved = await tx.get(ref), data = saved.data();
    if (data?.complete) return 'complete';
    if (Number(data?.leaseUntil) > Date.now()) return 'busy';
    tx.update(ref, { leaseUntil: Date.now() + 180000 }); return 'claimed';
  });
  if (claim === 'complete') return true;
  if (claim === 'busy') return false;
  let pending = false;
  try {
    const ids: string[] = Array.isArray(snapshot.data()?.recipientIds) ? snapshot.data()!.recipientIds : await workflowTargets(db, event, roles, overtimeSource, overtimePending ? pendingParticipants : undefined);
    await ref.update({ recipientIds: ids });
    const completed = new Set<string>(snapshot.data()?.completedRecipients || []), startedAt = Date.now();
    for (const id of ids) {
      if (!validId(id) || id === event.actorId || completed.has(id)) continue;
      if (Date.now() - startedAt > 20000) { pending = true; break; }
      let recipientPending = false;
      const userSnapshot = await db.collection('users').doc(id).get(), user = userSnapshot.data();
      if (!user || !workflowRecipient(event, String(user.role || ''), permissionsFor(user, roles))) continue;
      const permissions = permissionsFor(user, roles);
      const canApproveOvertime = user.role === 'Admin' || (permissions.view_overtime === true && permissions.approve_overtime === true);
      if (overtimePending && !canApproveOvertime && !pendingParticipants.includes(id)) continue;
      const ledger = ref.collection('deliveries').doc(id), notification = db.collection('users').doc(id).collection('taskNotifications').doc(`wf-${eventId}`);
      const path = event.module === 'issue' ? '/issue-tickets' : event.module === 'cup' ? '/cup-ors-sevkiyat' : event.module === 'gkk' ? '/kalite-kontrol/gkk-takip' : '/karantina';
      const overtime = overtimeSource ? (await import('./overtime-delivery-server')).overtimeNotice(overtimeSource, overtimeSource.rows.filter(row => event.overtimeRowIds?.includes(row.id)), id, user.role === 'Admin' || permissions.view_overtime === true, overtimePending, canApproveOvertime) : null;
      const url = overtime?.url || (event.module === 'shipment' ? '/shipments' : `${path}?notificationRecord=${encodeURIComponent(event.sourceId)}`);
      const shipmentTitle = shipment ? (event.kind === 'shipment_production' ? 'Palet üretimi tamamlandı' : 'Palet depoya sevk edildi') : null;
      const shipmentBody = shipment ? [shipment.workOrderNumber, shipmentPallet?.name, actorProfile.name].filter(Boolean).join(' · ') : null;
      const title = String(overtime?.title || shipmentTitle || event.title || 'ERP bildirimi').slice(0, 180), body = String(shipmentBody ?? overtime?.body ?? event.body ?? '').slice(0, 240);
      await db.runTransaction(async tx => {
        const state = (await tx.get(ledger)).data();
        if (!state?.siteDone) {
          if (notificationAllowed(user.notificationPreferences, event.kind, 'site')) tx.set(notification, { id: notification.id, recipientId: id, title, body, url, kind: event.kind, createdAt: event.createdAt, read: false });
          tx.set(ledger, { siteDone: true }, { merge: true });
        }
      });
      const delivery = (await ledger.get()).data() || {};
      if (user.pushDevicePreference?.enabled !== false && notificationAllowed(user.notificationPreferences, event.kind, 'push') && !delivery.pushDone) {
        if (!pushSettings().enabled) recipientPending = true;
        else {
          const devices = await db.collection('privatePushDevices').where('ownerId', '==', id).limit(10).get();
          let failed = false;
          for (const device of devices.docs) {
            if (delivery.pushDevices?.includes(device.id)) continue;
            try {
              const value = device.data();
              // Remove only provider-revoked subscriptions, not valid idle devices.
              const subscription = openSubscription(value.encrypted, device.id);
              if (subscription.ownerId !== id) throw new Error('Cihaz hesabı uyuşmuyor.');
              await sendDevicePush(subscription, { title, body, url, tag: `workflow-${eventId}`, ownerId: id });
              await ledger.set({ pushDevices: FieldValue.arrayUnion(device.id) }, { merge: true });
            } catch (error) {
              if ([404, 410].includes(Number((error as any).statusCode))) await retirePushDevice(device.id, id, db); else failed = true;
            }
          }
          if (!failed) await ledger.set({ pushDone: true }, { merge: true });
          recipientPending ||= failed;
        }
      }
      if (notificationAllowed(user.notificationPreferences, event.kind, 'email') && !delivery.smtpDelivery) {
        const addresses = typeof user.email === 'string' && user.email.length <= 254 && !/[\u0000-\u001f]/.test(user.email) && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(user.email) ? taskSmtpRecipients([user.email]) : [];
        if (addresses.length) {
          let password: string;
          try { password = taskSmtpPassword(); } catch { pending = true; continue; }
          // SMTP sonucu belirsizse otomatik tekrar gönderilmez.
          await ledger.set({ smtpDelivery: 'sending' }, { merge: true });
          try {
            await sendTaskSmtp(password, addresses, { subject: `MEDEF ERP · ${title.replace(/[\r\n\u0000-\u001f]/g, ' ')}`, text: `${title}\n\n${body}\n\nKaydı aç: ${event.module === 'overtime' ? 'https://medeferp.com' : taskEmailPublicOrigin(process.env.TASK_EMAIL_PUBLIC_URL)}${url}` });
            await ledger.set({ smtpDelivery: 'sent' }, { merge: true });
          } catch { await ledger.set({ smtpDelivery: 'unconfirmed' }, { merge: true }); }
        }
      }
      pending ||= recipientPending;
      await ref.update({ leaseUntil: Date.now() + 180000, ...(!recipientPending ? { completedRecipients: FieldValue.arrayUnion(id) } : {}) });
    }
    if (overtimeSource && !overtimePending) {
      const { automaticOvertimeMail } = await import('./overtime-delivery-server');
      const mail = await automaticOvertimeMail(db, event, overtimeSource);
      await ref.update({ overtimeMailState: mail.state });
      pending ||= mail.state === 'busy';
    }
    await ref.update({ complete: !pending, leaseUntil: 0 });
    return !pending;
  } catch (error) { await ref.update({ leaseUntil: 0 }).catch(() => {}); throw error; }
}
