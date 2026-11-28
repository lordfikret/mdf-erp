import { NextResponse } from 'next/server';
import { PushError, pushActor, pushDatabase, readPushBody } from '@/lib/push-server';
import { getGlobalNotificationMuteState, setGlobalNotificationMuteState } from '@/lib/notification-mute-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const actor = await pushActor(request);
    if (actor.data.role !== 'Admin') throw new PushError('Bu ayar yalnızca Admin kullanıcılarına açıktır.', 403);
    const state = await getGlobalNotificationMuteState(pushDatabase(), true);
    return NextResponse.json(state, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof PushError ? error.message : 'Sessiz mod durumu alınamadı.' },
      { status: error instanceof PushError ? error.status : 503 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const actor = await pushActor(request);
    if (actor.data.role !== 'Admin') throw new PushError('Bu ayar yalnızca Admin kullanıcılarına açıktır.', 403);
    const body = await readPushBody(request, 2000);
    if (typeof body.muted !== 'boolean') throw new PushError('Geçersiz istek.');
    const durationMinutes = body.durationMinutes === null || body.durationMinutes === undefined
      ? null
      : Number(body.durationMinutes);
    const state = await setGlobalNotificationMuteState(pushDatabase(), {
      muted: body.muted,
      durationMinutes: Number.isFinite(durationMinutes) ? durationMinutes : null,
      actorEmail: String(actor.data.email || ''),
      actorName: String(actor.data.name || actor.data.email || 'Admin'),
    });
    return NextResponse.json(state, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof PushError ? error.message : 'Sessiz mod güncellenemedi.' },
      { status: error instanceof PushError ? error.status : 503 },
    );
  }
}
