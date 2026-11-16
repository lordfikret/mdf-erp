import { NextResponse } from 'next/server';
import { pushActor, pushDatabase, PushError, readPushBody } from '@/lib/push-server';
import { manualOvertimeMail } from '@/lib/overtime-delivery-server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    const actor = await pushActor(request);
    const result = await manualOvertimeMail(pushDatabase(), actor.id, await readPushBody(request));
    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return NextResponse.json({ error: error instanceof PushError ? error.message : 'Mesai raporu gönderilemedi.' }, { status: error instanceof PushError ? error.status : 503, headers: { 'Cache-Control': 'private, no-store' } }); }
}
