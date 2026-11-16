import { NextResponse } from 'next/server';
import { mayReceiveTasks, pushActor, pushDatabase, PushError, readPushBody } from '@/lib/push-server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
export async function GET(request: Request) {
  try {
    const actor = await pushActor(request);
    const saved = actor.data.pushDevicePreference?.enabled;
    // Existing subscriptions are durable proof of an old opt-in; no mass migration.
    const enabled = typeof saved === 'boolean' ? saved : !(await pushDatabase().collection('privatePushDevices').where('ownerId', '==', actor.id).limit(1).get()).empty;
    return NextResponse.json({ ownerId: actor.id, enabled }, { headers });
  } catch (error) { return NextResponse.json({ error: error instanceof PushError ? error.message : 'Hesap bildirim tercihi okunamadı.' }, { status: error instanceof PushError ? error.status : 503, headers }); }
}
export async function POST(request: Request) {
  try {
    const actor = await pushActor(request), body = await readPushBody(request);
    if (typeof body.enabled !== 'boolean' || body.expectedOwnerId !== actor.id) throw new PushError('Hesap bildirim tercihi geçersiz.', 403);
    if (body.enabled && !await mayReceiveTasks(actor.id)) throw new PushError('Bildirim yetkisi gerekli.', 403);
    await pushDatabase().collection('users').doc(actor.id).update({ pushDevicePreference: { enabled: body.enabled, updatedAt: new Date().toISOString() } });
    return NextResponse.json({ ownerId: actor.id, enabled: body.enabled }, { headers });
  } catch (error) { return NextResponse.json({ error: error instanceof PushError ? error.message : 'Hesap bildirim tercihi kaydedilemedi.' }, { status: error instanceof PushError ? error.status : 503, headers }); }
}
