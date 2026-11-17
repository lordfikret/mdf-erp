import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { drainTaskDeliveries } from '@/lib/task-delivery-server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;
const TASK_DELIVERY_URL = 'https://studio--retim-takip.us-central1.hosted.app/api/notifications/task-deliveries';
const TASK_DELIVERY_JOB = 'projects/retim-takip/locations/us-central1/jobs/task-delivery-outbox';
export async function POST(request: NextRequest) {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return NextResponse.json({ error: 'Yetkisiz istek.' }, { status: 401 });
  try {
    const ticket = await new google.auth.OAuth2().verifyIdToken({ idToken: token, audience: TASK_DELIVERY_URL });
    const claims = ticket.getPayload(), job = request.headers.get('x-cloudscheduler-jobname');
    if (claims?.email !== 'medef-drive@retim-takip.iam.gserviceaccount.com' || claims.email_verified !== true || !['accounts.google.com','https://accounts.google.com'].includes(claims.iss) || job && job !== TASK_DELIVERY_JOB) throw new Error('AUTH');
  } catch { return NextResponse.json({ error: 'Yetkisiz zamanlayıcı.' }, { status: 403 }); }
  try {
    const result = await drainTaskDeliveries();
    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch { return NextResponse.json({ error: 'Gönderim kuyruğu tamamlanamadı; sunucu tekrar deneyecek.' }, { status: 503 }); }
}
