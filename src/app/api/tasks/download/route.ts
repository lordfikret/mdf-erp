import { NextResponse } from 'next/server';
import { app } from '@/lib/firebase/config';
import { taskDownloadUrl, readTaskDownload } from '@/lib/task-download';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    // No admin credentials/rules bypass: upstream must accept the supplied download token.
    const reader = request.body?.getReader(); if (!reader) return NextResponse.json({ error: 'Geçersiz istek.' }, { status: 400 });
    const chunks: Uint8Array[] = []; let size = 0;
    try { while (true) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > 12000) { await reader.cancel(); return NextResponse.json({ error: 'İstek çok büyük.' }, { status: 413 }); } chunks.push(part.value); } }
    finally { reader.releaseLock(); }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const url = taskDownloadUrl(body.url, app.options.storageBucket || '');
    if (!url || typeof body.name !== 'string' || !body.name || body.name.length > 500) return NextResponse.json({ error: 'Geçersiz dosya.' }, { status: 400 });
    const upstream = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30000) });
    const bytes = await readTaskDownload(upstream);
    const name = body.name.replace(/[\u0000-\u001f\u007f/\\]/g, '_');
    return new NextResponse(bytes, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="dosya"; filename*=UTF-8''${encodeURIComponent(name)}`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch { return NextResponse.json({ error: 'Dosya indirilemedi.' }, { status: 502 }); }
}
