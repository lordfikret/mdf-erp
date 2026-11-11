import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { TASK_REMINDER_ACCOUNT, TASK_REMINDER_JOB, TASK_REMINDER_URL } from '@/lib/task-reminders';
import { runTaskReminders } from '@/lib/task-reminder-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;
export async function POST(request: NextRequest) {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return NextResponse.json({ error: 'Yetkisiz istek.' }, { status: 401 });
  try {
    const ticket = await new google.auth.OAuth2().verifyIdToken({ idToken: token, audience: TASK_REMINDER_URL });
    const claims = ticket.getPayload();
    if (claims?.email !== TASK_REMINDER_ACCOUNT || claims.email_verified !== true || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)) throw new Error('AUTH');
    const job = request.headers.get('x-cloudscheduler-jobname');
    if (job && job !== TASK_REMINDER_JOB) throw new Error('JOB');
  } catch { return NextResponse.json({ error: 'Yetkisiz zamanlayıcı.' }, { status: 403 }); }
  try {
    const result = await runTaskReminders();
    return NextResponse.json(result, { status: result.complete ? 200 : 503 });
  } catch {
    console.error('Görev hatırlatmaları tamamlanamadı; zamanlayıcı tekrar deneyecek.');
    return NextResponse.json({ error: 'Hatırlatmalar tamamlanamadı.' }, { status: 503 });
  }
}
