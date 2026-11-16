import { NextResponse } from 'next/server';
import { pushActor, pushDatabase, PushError, readPushBody } from '@/lib/push-server';
import { automaticOvertimeMailStatus, requestAutomaticOvertimeMail } from '@/lib/overtime-delivery-server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
function failure(error: unknown) {
  return NextResponse.json({ error: error instanceof PushError ? error.message : 'Mesai e-postasının gönderimi doğrulanamadı. Onay kaydı korunuyor.' }, { status: error instanceof PushError ? error.status : 503, headers });
}
export async function GET(request: Request) {
  try {
    const actor = await pushActor(request);
    return NextResponse.json(await automaticOvertimeMailStatus(pushDatabase(), actor.id, new URL(request.url).searchParams.get('sourceId')), { headers });
  } catch (error) { return failure(error); }
}
export async function POST(request: Request) {
  try {
    const actor = await pushActor(request), body = await readPushBody(request);
    return NextResponse.json(await requestAutomaticOvertimeMail(pushDatabase(), actor.id, body.sourceId), { headers });
  } catch (error) { return failure(error); }
}
