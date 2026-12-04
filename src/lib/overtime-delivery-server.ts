import 'server-only';
import { randomBytes } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { PushError, pushHash } from './push-server';
import { overtimeMailSettings, overtimeApprovedNames, OVERTIME_MAIL_URL } from './overtime-mail';
import { overtimeMailPdf } from './overtime-mail-pdf';
import { sendOvertimeSmtp, taskSmtpPassword, taskSmtpRecipients } from './task-smtp';
import { matchesOvertimeReportFilters } from './overtime-personnel';
import type { OvertimeRecord, OvertimeRow } from './overtime';
import type { WorkflowEvent } from './workflow-notifications';
const validId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,128}$/.test(value);
const automaticMailKey = (id: string) => `${process.env.NODE_ENV === 'development' ? 'local-' : ''}auto-${id}`;

// The on-screen status endpoint requires full overtime access, not name matching.
async function automaticMailAccess(db: Firestore, actorId: string, sourceId: unknown, send: boolean) {
  if (!validId(sourceId)) throw new PushError('Mesai talebi geçersiz.');
  const actor = (await db.collection('users').doc(actorId).get()).data();
  const role = actor?.role && actor.role !== 'Admin' ? (await db.collection('roles').doc(actor.role).get()).data() : null;
  const permissions = { ...role?.permissions, ...actor?.customPermissions };
  if (!actor || actor.role !== 'Admin' && (permissions.view_overtime !== true || send && permissions.approve_overtime !== true && permissions.send_overtime_email !== true)) throw new PushError('Mesai e-posta işlemine erişim yetkiniz yok.', 403);
  const snapshot = await db.collection('overtimeRequests').doc(sourceId).get();
  const source = snapshot.data() as OvertimeRecord | undefined;
  if (!source || source.deleted) throw new PushError('Mesai talebi bulunamadı.', 404);
  if (!Array.isArray(source.rows) || !source.rows.length || source.rows.length > 100) throw new PushError('Mesai satırları geçersiz.');
  return { ...source, id: sourceId };
}

export async function automaticOvertimeMailStatus(db: Firestore, actorId: string, sourceId: unknown) {
  const source = await automaticMailAccess(db, actorId, sourceId, false);
  const localTest = process.env.NODE_ENV === 'development';
  if (source.rows.some(row => row.decision === 'pending')) return { state: 'not_final', localTest };
  if (!source.rows.some(row => row.decision === 'approved')) return { state: 'no_approved', localTest };
  const saved = (await db.collection('overtimeMailDeliveries').doc(automaticMailKey(source.id)).get()).data();
  if (saved) {
    const state = saved.state === 'preparing' && Number(saved.leaseUntil) <= Date.now() ? 'failed' : saved.state === 'sending' && Date.now() - Date.parse(saved.updatedAt) > 120000 ? 'unconfirmed' : saved.state;
    return { state, localTest, ...(typeof saved.updatedAt === 'string' ? { updatedAt: saved.updatedAt } : {}) };
  }
  const settings = overtimeMailSettings((await db.doc('settings/overtime-email').get()).data());
  if (settings.autoSend && !settings.to.length && !settings.cc.length) return { state: 'no_recipients', localTest };
  return { state: settings.autoSend ? 'not_started' : 'disabled', localTest };
}

export async function requestAutomaticOvertimeMail(db: Firestore, actorId: string, sourceId: unknown) {
  const source = await automaticMailAccess(db, actorId, sourceId, true);
  // Works even when an old browser did not create a notification event. The
  // immutable approval audit, not client-provided row data, is the authority.
  const audit = await db.collection('overtimeRequests').doc(source.id).collection('events').orderBy('at', 'desc').limit(1).get();
  const last = audit.docs[0]?.data();
  if (!last || !['Mesai onaylandı', 'Mesai reddedildi'].includes(last.action) || last.revision !== source.revision) throw new PushError('Mesai onay kaydı doğrulanamadı.', 409);
  const result = await automaticOvertimeMail(db, { sourceId: source.id, actorId } as WorkflowEvent, source);
  if (result.state === 'skipped_local') return { ...result, localTest: true };
  return automaticOvertimeMailStatus(db, actorId, source.id);
}
export async function overtimeEventSource(db: Firestore, eventId: string, event: WorkflowEvent, source: OvertimeRecord) {
  if (!validId(event.auditId) || !Number.isInteger(event.overtimeRevision) || !Array.isArray(event.overtimeRowIds) || !event.overtimeRowIds.length || event.overtimeRowIds.length > 100 || event.overtimeRowIds.some(id => !validId(id))) throw new PushError('Mesai bildirim kaydı geçersiz.', 403);
  const audit = (await db.collection('overtimeRequests').doc(event.sourceId).collection('events').doc(event.auditId).get()).data();
  const pending = event.kind === 'overtime_pending';
  if (!audit || audit.actorId !== event.actorId || audit.revision !== event.overtimeRevision || audit.notificationEventId !== eventId ||
    (pending ? audit.action !== 'Talep oluşturuldu' || event.created !== true || event.overtimeRevision !== 1 || source.createdBy !== event.actorId : !['Mesai onaylandı', 'Mesai reddedildi'].includes(audit.action))) throw new PushError('Mesai işlemi doğrulanamadı.', 403);
  const rows = source.rows.filter(row => event.overtimeRowIds!.includes(row.id));
  if (pending) return rows.filter(row => row.decision === 'pending');
  const expected = audit.action === 'Mesai onaylandı' ? 'approved' : 'rejected';
  if (rows.length !== event.overtimeRowIds.length || rows.some(row =>
    row.decision !== expected || (typeof audit.at === 'string' && row.reviewedAt !== audit.at)))
    throw new PushError('Mesai kararı değişti veya geri alındı.', 403);
  return rows;
}
export async function overtimeTargets(db: Firestore, event: WorkflowEvent, source: OvertimeRecord) {
  const ids = new Set<string>([source.createdBy]);
  const seen = new Set<string>();
  for (const row of source.rows.filter(row => event.overtimeRowIds?.includes(row.id))) {
    if (seen.has(row.personId)) continue;
    seen.add(row.personId);
    if (row.personId.startsWith('user-')) { const id = row.personId.slice(5); if (validId(id)) ids.add(id); continue; }
    const person = (await db.collection('overtimePersonnel').doc(row.personId).get()).data();
    // Name equality is never identity. Only an explicitly confirmed binding is used.
    if (validId(person?.userId)) {
      const link = (await db.collection('overtimeAccountLinks').doc(person.userId).get()).data();
      if (Array.isArray(link?.personIds) && link.personIds.includes(row.personId)) ids.add(person.userId);
    }
  }
  return [...ids].filter(id => validId(id) && id !== event.actorId);
}
export function overtimeNotice(source: OvertimeRecord, changed: OvertimeRow[], userId: string, hasFullView: boolean, pending = false, canApprove = false) {
  if (pending) return { title: 'Onay bekleyen mesai', body: canApprove ? `${source.number} · ${changed.length} personel satırı onay bekliyor.` : 'Mesai talebiniz onay bekliyor. Mesailerim sayfasından görüntüleyebilirsiniz.', url: canApprove ? `/mesailer?notificationRecord=${source.id}` : '/mesailerim' };
  const creator = source.createdBy === userId;
  return { title: 'Mesai onay / red sonucu', body: creator || hasFullView ? `${source.number} · ${changed.filter(r => r.decision === 'approved').length} onay · ${changed.filter(r => r.decision === 'rejected').length} red` : 'Mesai talebinizin sonucu güncellendi. Mesailerim sayfasından görüntüleyebilirsiniz.', url: creator && hasFullView ? `/mesailer?notificationRecord=${source.id}` : '/mesailerim' };
}
async function deliver(db: Firestore, key: string, record: OvertimeRecord, actorId: string, expectedRevision?: number) {
  const settings = overtimeMailSettings((await db.doc('settings/overtime-email').get()).data());
  if (key.startsWith('auto-') && !settings.autoSend) return { state: 'disabled' };
  if (expectedRevision !== undefined && settings.revision !== expectedRevision) throw new PushError('Alıcı / CC ayarları değişti. Sayfayı yenileyip yeni adresleri kontrol edin.', 409);
  if (!settings.to.length && !settings.cc.length) return { state: 'no_recipients' };
  const to = taskSmtpRecipients(settings.to), cc = taskSmtpRecipients(settings.cc);
  if (!to.length && !cc.length) return { state: 'skipped_local' };
  // Local previews must never consume the production automatic-delivery key.
  const localTest = process.env.NODE_ENV === 'development';
  const password = taskSmtpPassword(), ref = db.collection('overtimeMailDeliveries').doc(localTest ? `local-${key}` : key);
  const signature = pushHash(JSON.stringify([record.number, record.rows, settings.to, settings.cc]));
  const auto = key.startsWith('auto-');
  const leaseUntil = Date.now() + 120000;
  const pdfToken = randomBytes(32).toString('hex');
  const pdfFilename = `${record.number.replace(/[^\w\u00c0-\u024f-]/g, '_').slice(0, 100)}.pdf`;
  const pdfUrl = `${new URL(OVERTIME_MAIL_URL).origin}/api/overtime-mail/pdf?id=${encodeURIComponent(ref.id)}&token=${pdfToken}`;
  const state = await db.runTransaction(async tx => {
    const old = (await tx.get(ref)).data();
    if (key.startsWith('auto-') && old && ['sent', 'sending', 'unconfirmed'].includes(old.state)) return old.state as string;
    if (!auto && old && old.signature !== signature) throw new PushError('Gönderim içeriği değişti. Yeni gönderim başlatın.', 409);
    if (old && ['sent', 'sending', 'unconfirmed'].includes(old.state)) return old.state as string;
    if (old?.leaseUntil > Date.now()) return 'busy';
    tx.set(ref, { signature, state: 'preparing', leaseUntil, actorId, to: settings.to, cc: settings.cc, envelopeRecipients: [...to, ...cc], localTest: process.env.NODE_ENV === 'development', number: record.number, pdfToken, pdfFilename, pdfRecord: record, updatedAt: new Date().toISOString() });
    return 'claimed';
  });
  if (state !== 'claimed') return { state, localTest };
  let pdf: Buffer;
  try { pdf = overtimeMailPdf(record); }
  catch { await ref.update({ state: 'failed', leaseUntil: 0 }); throw new PushError('Mesai PDF raporu oluşturulamadı.', 503); }
  // Mark before SMTP: a lost acknowledgement must not cause automatic duplicate mail.
  if (auto) {
    const sourceRef = db.collection('overtimeRequests').doc(record.id);
    const ready = await db.runTransaction(async tx => {
      const [job, request] = await Promise.all([tx.get(ref), tx.get(sourceRef)]);
      const claim = job.data(), source = request.data() as OvertimeRecord | undefined;
      if (!claim || claim.state !== 'preparing' || claim.signature !== signature || claim.leaseUntil !== leaseUntil) return false;
      const current = !!source && !source.deleted && source.revision === record.revision
        && Array.isArray(source.rows) && source.rows.some(row => row.decision === 'approved') && !source.rows.some(row => row.decision === 'pending');
      tx.set(ref, { ...claim, state: current ? 'sending' : 'failed', leaseUntil: 0 });
      return current;
    });
    if (!ready) return { state: 'not_final', localTest };
  } else await ref.update({ state: 'sending', leaseUntil: 0 });
  try {
    const startLabel = record.startDate.split('-').reverse().join('.');
    const endLabel = record.endDate.split('-').reverse().join('.');
    const dateLabel = startLabel === endLabel ? startLabel : `${startLabel} – ${endLabel}`;
    const departments = [...new Set(record.rows.map(row => row.department?.trim()).filter(Boolean))].join(', ') || record.department || '—';
    const approvers = [...new Set(record.rows.map(row => row.reviewedBy?.trim()).filter(Boolean))].join(', ') || '—';
    await sendOvertimeSmtp(password, settings.to, settings.cc, {
      subject: `MEDEF ERP · Onaylı Mesai Raporu · ${record.number}`.replace(/[\r\n\u0000-\u001f]/g, ' '),
      text: `Onaylı mesai raporu PDF belgesi olarak ektedir.\n\nTarih: ${dateLabel}\nBölüm: ${departments}\nMesaiyi Talep Eden: ${record.createdByName || '—'}\nMesai Açıklaması: ${record.reason?.trim() || '—'}\nMesaiyi Onaylayan: ${approvers}\n\nPDF Rapor Bağlantısı:\n${pdfUrl}`,
      filename: pdfFilename,
      pdf,
    });
    await ref.update({ state: 'sent', updatedAt: new Date().toISOString() });
    return { state: 'sent', localTest: process.env.NODE_ENV === 'development' };
  } catch { await ref.update({ state: 'unconfirmed', updatedAt: new Date().toISOString() }); return { state: 'unconfirmed' }; }
}
export async function automaticOvertimeMail(db: Firestore, event: WorkflowEvent, source: OvertimeRecord) {
  if (source.rows.some(row => row.decision === 'pending') || !source.rows.some(row => row.decision === 'approved')) return { state: 'not_final' };
  const settings = overtimeMailSettings((await db.doc('settings/overtime-email').get()).data());
  if (!settings.autoSend) return { state: 'disabled' };
  // One final report per immutable request, not one mail per approver click/retry.
  return deliver(db, `auto-${event.sourceId}`, { ...source, rows: source.rows.filter(row => row.decision === 'approved') }, event.actorId);
}
export async function manualOvertimeMail(db: Firestore, actorId: string, input: any) {
  if (!validId(input?.operationId) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month || '') || input.personId && !/^[\w-]{1,200}$/.test(input.personId) || input.search && (typeof input.search !== 'string' || input.search.length > 150)) throw new PushError('Rapor bilgileri geçersiz.');
  if (!Number.isSafeInteger(input.settingsRevision) || input.settingsRevision < 0) throw new PushError('E-posta ayar sürümü gerekli.');
  if (input.department !== undefined && (typeof input.department !== 'string' || input.department.length > 200)) throw new PushError('Hat/departman filtresi geçersiz.');
  const department = input.department?.trim();
  const actor = (await db.collection('users').doc(actorId).get()).data();
  const role = actor?.role === 'Admin' ? null : actor?.role ? await db.collection('roles').doc(actor.role).get() : null;
  const permissions = { ...role?.data()?.permissions, ...actor?.customPermissions };
  if (!actor || actor.role !== 'Admin' && (permissions.view_overtime !== true || permissions.send_overtime_email !== true)) throw new PushError('Mesai raporu gönderme yetkiniz yok.', 403);
  const from = input.month + '-01', [year, month] = input.month.split('-').map(Number), until = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  const page = await db.collection('overtimeApprovedRows').where('date', '>=', from).where('date', '<', until).orderBy('date').limit(1001).get();
  if (page.size > 1000) throw new PushError('Aylık e-posta raporu 1.000 satırı aşıyor. Daha dar rapor kullanın.');
  const rows = page.docs.map(doc => doc.data().row as OvertimeRow).filter(row => row?.decision === 'approved' && matchesOvertimeReportFilters(row, { personId: input.personId, search: input.search, department }));
  if (!rows.length) throw new PushError('Gönderilecek onaylı mesai bulunamadı.');
  const record: OvertimeRecord = { id: input.operationId, number: `MESAİ-${input.month}`, department: department || 'Aylık Mesai', reason: input.search ? `Personel filtresi: ${input.search}` : 'Onaylanan mesailer', rows, startDate: from, endDate: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10), createdBy: actorId, createdByName: actor.name, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), revision: 1, deleted: false };
  return deliver(db, `manual-${actorId}-${input.operationId}`, record, actorId, input.settingsRevision);
}
