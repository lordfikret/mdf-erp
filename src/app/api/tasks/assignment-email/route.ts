import { normalizeTaskPermissions } from '@/lib/task-permissions';
import { notificationAllowed } from '@/lib/notification-preferences';
import { readTaskComments } from '@/lib/task-comments-data';
import { NextResponse } from 'next/server';
import { canDiscussTask } from '@/lib/task-access';
import { PushError, pushActor, pushDatabase, readPushBody } from '@/lib/push-server';
import { taskAssignmentMailText, taskEmailPublicOrigin, type TaskEmailIssue } from '@/lib/task-assignment-email';
import { taskNotificationUrl } from '@/lib/task-notifications';
import { sendTaskSmtp, taskSmtpPassword, taskSmtpRecipients } from '@/lib/task-smtp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const validId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,128}$/.test(value);

export async function POST(request: Request) {
  try {
    const actor = await pushActor(request);
    const { taskId, assignmentId } = await readPushBody(request);
    if (!validId(taskId) || !validId(assignmentId)) throw new PushError('Atama bilgisi geçersiz.');
    const db = pushDatabase();
    const roles = new Map<string, Promise<Record<string, boolean>>>();
    const permissions = async (profile: FirebaseFirestore.DocumentData) => {
      if (profile.role === 'Admin') return { manage_tasks: true, view_tasks: true, create_tasks: true, edit_own_tasks: true, comment_tasks: true };
      if (typeof profile.role !== 'string' || !profile.role || profile.role.length > 128 || profile.role.includes('/')) return profile.customPermissions || {};
      if (!roles.has(profile.role)) roles.set(profile.role, db.collection('roles').doc(profile.role).get().then(snapshot => snapshot.data()?.permissions || {}));
      return normalizeTaskPermissions({ ...await roles.get(profile.role), ...profile.customPermissions });
    };
    const actorPermissions = await permissions(actor.data);
    if (actorPermissions.view_tasks !== true) throw new PushError('Görev görüntüleme yetkiniz yok.', 403);
    const taskRef = db.collection('tasks').doc(taskId);
    const assignmentRef = taskRef.collection('emailAssignments').doc(assignmentId);
    const [taskSnapshot, assignmentSnapshot] = await db.getAll(taskRef, assignmentRef);
    const task = taskSnapshot.data(), assignment = assignmentSnapshot.data();
    const isComment = assignment?.kind === 'comment';
    const isUpdate = assignment?.kind === 'update';
    if (isUpdate && (!Array.isArray(assignment.changes) || !assignment.changes.length || assignment.changes.length > 6 || !assignment.changes.every((line: unknown) => typeof line === 'string' && line.length <= 1000))) throw new PushError('Düzenleme içeriği geçersiz.');
    if (isComment && !validId(assignment?.commentId)) throw new PushError('Yorum bilgisi geçersiz.');
    const commentRef = isComment ? taskRef.collection('comments').doc(assignment.commentId) : null;
    const comment = isComment ? (await commentRef!.get()).data() || readTaskComments(task?.comments).find(item => item.id === assignment.commentId) : null;
    const isParticipant = (data: FirebaseFirestore.DocumentData | undefined) => canDiscussTask(data, actor.id);
    if (isComment ? actorPermissions.comment_tasks !== true || comment?.authorId !== actor.id || !isParticipant(task) : task?.creatorId !== actor.id || (actorPermissions.create_tasks !== true && actorPermissions.edit_own_tasks !== true)) throw new PushError('Görev bildirimini gönderme yetkiniz yok.', 403);
    if (typeof assignment?.deliveryJobId === 'string') {
      const expected = isComment ? `${taskId}--comment--${assignment.commentId}` : isUpdate ? `${taskId}--update--${assignmentId}` : `${taskId}--assignment`;
      if (assignment.deliveryJobId !== expected || assignment.actorId !== actor.id) throw new PushError('Gönderim işi atamayla eşleşmiyor.', 403);
      const { runTaskDeliveryJob } = await import('@/lib/task-delivery-server');
      const outcome = await runTaskDeliveryJob(assignment.deliveryJobId, db, { budgetMs: 12000 });
      return NextResponse.json(outcome, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    const age = Date.now() - Number(assignment?.assignedAt);
    if (!task || !assignment || assignment.actorId !== actor.id || !Number.isFinite(age) || age < -60000 || age > 30 * 60000) throw new PushError('Görev ataması doğrulanamadı veya süresi doldu.', 403);
    if (assignment.smtpDelivery === 'sent' || assignment.gmailDelivery === 'sent') return NextResponse.json({ sent: 0, skipped: 0, alreadySent: true });
    if (assignment.smtpDelivery === 'partial' || assignment.smtpDelivery === 'rejected') return NextResponse.json({ sent: 0, skipped: 0, alreadyProcessed: true, issues: assignment.smtpIssues || [] });
    if (assignment.smtpDelivery || assignment.gmailDelivery) throw new PushError('Bu atamanın e-postası zaten işleme alınmış; çift maili önlemek için tekrar gönderilmeyecek.', 409);
    if (!Array.isArray(assignment.recipientIds) || assignment.recipientIds.length > 100 || !Array.isArray(task.assigneeIds)) throw new PushError('Görev alıcıları geçersiz.');
    const ids = [...new Set<unknown>(assignment.recipientIds)].filter(validId).filter(id => id !== actor.id && (task.assigneeIds.includes(id) || (isComment && task.creatorId === id))).sort();
    if (!ids.length) return NextResponse.json({ sent: 0, skipped: 0 });
    const profiles = await db.getAll(...ids.map(id => db.collection('users').doc(id)));
    const issues: TaskEmailIssue[] = [];
    const addresses = await Promise.all(profiles.map(async (snapshot, index) => {
      const profile = snapshot.data();
      const email = typeof profile?.email === 'string' ? profile.email.trim().toLowerCase() : '';
      const issue = (reason: TaskEmailIssue['reason']) => { issues.push({ id: ids[index], name: String(profile?.name || ids[index]).slice(0, 150), email: email.slice(0, 254), reason }); return null; };
      if (!profile) return issue('missing_account');
      if (!notificationAllowed(profile.notificationPreferences, isComment ? 'comment' : 'assignment', 'email')) return null;
      const allowed = await permissions(profile);
      if (allowed.view_tasks !== true) return issue('no_task_access');
      if (email.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) return issue('invalid_email');
      return email;
    }));
    issues.sort((a, b) => a.id.localeCompare(b.id));
    const summary = (sent: number) => ({ sent, skipped: ids.length - sent, ...(issues.length ? { issues } : {}) });
    const unique = taskSmtpRecipients([...new Set(addresses.filter((email): email is string => !!email))]);
    if (!unique.length) return NextResponse.json(summary(0));
    const password = taskSmtpPassword();
    const url = `${taskEmailPublicOrigin(process.env.TASK_EMAIL_PUBLIC_URL)}${taskNotificationUrl(taskId)}`;
    const content = taskAssignmentMailText(task.title, actor.data.name, task.dueDate, url, task.description);
    if (isUpdate) {
      content.subject = `MEDEF ERP · Görev güncellendi: ${String(task.title).replace(/[\r\n\u0000-\u001f]/g, ' ').slice(0, 160)}`;
      content.text = `${actor.data.name || 'Personel'} görevi düzenledi.\n\nGörev: ${task.title}\n\n${assignment.changes.join('\n')}${task.description ? '\n\nGüncel açıklama:\n' + task.description : ''}\n\nGörevi aç: ${url}`;
    }
    if (isComment && comment) {
      content.subject = content.subject.replace('Görev ataması:', 'Göreve yorum eklendi:');
      content.text = `${actor.data.name || 'Personel'} göreve yorum ekledi.\n\nGörev: ${task.title}\n\n${String(comment.text || '').slice(0, 5000)}\n\nGörevi aç: ${url}`;
      if (comment.attachments?.length) content.text += `\n\nBu yoruma ${comment.attachments.length} dosya eklenmiştir. Dosyaları görev ekranından, yetkiniz varsa açabilirsiniz.`;
    }
    // SMTP has no idempotency key. Claim once before contacting the server and
    // never replay an ambiguous delivery (for example, after a network timeout).
    const claimed = await db.runTransaction(async tx => {
      const [currentTask, currentAssignment, currentCommentSnapshot] = await tx.getAll(taskRef, assignmentRef, ...(commentRef ? [commentRef] : []));
      const saved = currentAssignment.data();
      const currentIds = currentTask.data()?.assigneeIds;
      const current = currentTask.data();
      const currentComment = isComment ? currentCommentSnapshot?.data() || readTaskComments(current?.comments).find(item => item.id === assignment.commentId) : null;
      if ((isComment ? !isParticipant(current) || currentComment?.authorId !== actor.id : current?.creatorId !== actor.id) || saved?.actorId !== actor.id || saved.smtpDelivery || saved.gmailDelivery || saved.assignedAt !== assignment.assignedAt || saved.kind !== assignment.kind || (isUpdate && JSON.stringify(saved.changes) !== JSON.stringify(assignment.changes)) || !Array.isArray(currentIds) || ids.some(id => !currentIds.includes(id) && !(isComment && current?.creatorId === id))) return false;
      tx.update(assignmentRef, { smtpDelivery: 'sending' });
      return true;
    });
    if (!claimed) throw new PushError('Atama değişti veya e-posta zaten işleme alındı.', 409);
    let accepted = unique;
    try {
      const delivery = await sendTaskSmtp(password, unique, content, true);
      if (delivery && Array.isArray(delivery.accepted)) {
        accepted = delivery.accepted;
        profiles.forEach((snapshot, index) => {
          const profile = snapshot.data(), email = typeof profile?.email === 'string' ? profile.email.trim().toLowerCase() : '';
          if (delivery.rejected.includes(email)) issues.push({ id: ids[index], name: String(profile?.name || ids[index]).slice(0, 150), email, reason: 'smtp_rejected' });
        });
      }
    }
    catch (error) { await assignmentRef.update({ smtpDelivery: 'unconfirmed' }).catch(() => {}); throw error; }
    // A definitive rejected address is recorded, not retried with the already
    // accepted recipients. Network uncertainty still follows the old lock.
    await assignmentRef.update({ smtpDelivery: accepted.length === unique.length ? 'sent' : accepted.length ? 'partial' : 'rejected', smtpAccepted: accepted, smtpRejected: issues.filter(issue => issue.reason === 'smtp_rejected').map(issue => issue.email), smtpIssues: issues });
    return NextResponse.json(summary(accepted.length));
  } catch (error) {
    return NextResponse.json({ error: error instanceof PushError ? error.message : 'Görev e-postası gönderilemedi.' }, { status: error instanceof PushError ? error.status : 503 });
  }
}
