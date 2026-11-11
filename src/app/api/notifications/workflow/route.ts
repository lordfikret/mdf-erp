import { NextResponse } from 'next/server';
import { PushError, readPushBody } from '@/lib/push-server';
import { dispatchWorkflowNotification } from '@/lib/workflow-notification-server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    const body = await readPushBody(request);
    const complete = await dispatchWorkflowNotification(body.eventId, body.secret);
    return NextResponse.json({ ok: complete }, { status: complete ? 200 : 202 });
  } catch (error) { return NextResponse.json({ error: error instanceof PushError ? error.message : 'Bildirim gönderimi tamamlanamadı.' }, { status: error instanceof PushError ? error.status : 503 }); }
}
