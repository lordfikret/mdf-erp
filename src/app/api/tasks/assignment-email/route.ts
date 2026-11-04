import { NextResponse } from 'next/server';
import { PushError, pushActor, pushDatabase, readPushBody } from '@/lib/push-server';
import { taskAssignmentMailText } from '@/lib/task-assignment-email';
import { taskNotificationUrl } from '@/lib/task-notifications';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const validId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,128}$/.test(value);

export async function POST(request: Request) {
  try {
    const key = process.env.TASK_EMAIL_RESEND_API_KEY;
    const from = process.env.TASK_EMAIL_FROM?.trim() || 'MEDEF ERP <info@medefence.net>';
    if (!key) throw new PushError('Görev e-postası için servis anahtarı henüz tanımlanmadı.', 503);
    const actor = await pushActor(request);
    const { taskId, assignmentId } = await readPushBody(request);
    if (!validId(taskId) || !validId(assignmentId)) throw new PushError('Atama bilgisi geçersiz.');
    const db = pushDatabase();
    const roles = new Map<string, Promise<Record<string, boolean>>>();
    const permissions = async (profile: FirebaseFirestore.DocumentData) => {
      if (profile.role === 'Admin') return { manage_tasks: true, view_tasks: true };
      if (typeof profile.role !== 'string' || !profile.role || profile.role.length > 128 || profile.role.includes('/')) return profile.customPermissions || {};
      if (!roles.has(profile.role)) roles.set(profile.role, db.collection('roles').doc(profile.role).get().then(snapshot => snapshot.data()?.permissions || {}));
      return { ...await roles.get(profile.role), ...profile.customPermissions };
    };
    if ((await permissions(actor.data)).manage_tasks !== true) throw new PushError('Görev atama yetkiniz yok.', 403);
    const taskRef = db.collection('tasks').doc(taskId);
    const [taskSnapshot, assignmentSnapshot] = await db.getAll(taskRef, taskRef.collection('emailAssignments').doc(assignmentId));
    const task = taskSnapshot.data(), assignment = assignmentSnapshot.data();
    const age = Date.now() - Number(assignment?.assignedAt);
    if (!task || !assignment || assignment.actorId !== actor.id || !Number.isFinite(age) || age < -60000 || age > 30 * 60000) throw new PushError('Görev ataması doğrulanamadı veya süresi doldu.', 403);
    if (!Array.isArray(assignment.recipientIds) || assignment.recipientIds.length > 100 || !Array.isArray(task.assigneeIds)) throw new PushError('Görev alıcıları geçersiz.');
    const ids = [...new Set<unknown>(assignment.recipientIds)].filter(validId).filter(id => id !== actor.id && task.assigneeIds.includes(id)).sort();
    if (!ids.length) return NextResponse.json({ sent: 0, skipped: 0 });
    const profiles = await db.getAll(...ids.map(id => db.collection('users').doc(id)));
    const addresses = await Promise.all(profiles.map(async snapshot => {
      const profile = snapshot.data();
      const email = typeof profile?.email === 'string' ? profile.email.trim().toLowerCase() : '';
      if (!profile || email.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) return null;
      const allowed = await permissions(profile);
      return allowed.view_tasks === true || allowed.manage_tasks === true ? email : null;
    }));
    const unique = [...new Set(addresses.filter((email): email is string => !!email))];
    if (!unique.length) return NextResponse.json({ sent: 0, skipped: ids.length });
    const url = `https://studio--retim-takip.us-central1.hosted.app${taskNotificationUrl(taskId)}`;
    const content = taskAssignmentMailText(task.title, actor.data.name, task.dueDate, url);
    const result = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `task-assignment/${assignmentId}` },
      body: JSON.stringify(unique.map(to => ({ from, to: [to], ...content }))), signal: AbortSignal.timeout(12000),
    });
    if (!result.ok) throw new PushError('E-posta servisi gönderimi kabul etmedi. Görev kaydı korunuyor.', 503);
    return NextResponse.json({ sent: unique.length, skipped: addresses.filter(email => !email).length });
  } catch (error) {
    return NextResponse.json({ error: error instanceof PushError ? error.message : 'Görev e-postası gönderilemedi.' }, { status: error instanceof PushError ? error.status : 503 });
  }
}
