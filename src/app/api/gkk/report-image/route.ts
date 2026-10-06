import { NextRequest, NextResponse } from 'next/server';
import { app } from '@/lib/firebase/config';
import { qcReportStorageUrl, readQCReportImage } from '@/lib/quality-control-report-images';
import sharp from 'sharp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return NextResponse.json({ error: 'Oturum gerekli.' }, { status: 401 });
  try {
    const { itemId, photoId, url: source } = await request.json();
    const validId = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,240}$/.test(value);
    if (!validId(itemId) || !validId(photoId)) return NextResponse.json({ error: 'Geçersiz görsel.' }, { status: 400 });
    // Restrict even unsaved report photos to this item's bucket/path and signed
    // download link. The caller must also be allowed to read the GKK item.
    const storagePath = `gkk-reports/${itemId}/${photoId}`;
    const url = qcReportStorageUrl(source, app.options.storageBucket || '', storagePath);
    if (!url) return NextResponse.json({ error: 'Geçersiz görsel kaynağı.' }, { status: 400 });
    const documentUrl = `https://firestore.googleapis.com/v1/projects/${app.options.projectId}/databases/(default)/documents/gkkItems/${encodeURIComponent(itemId)}`;
    const record = await fetch(documentUrl, { headers: { Authorization: authorization }, cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!record.ok) return NextResponse.json({ error: 'GKK kaydına erişilemiyor.' }, { status: record.status === 404 ? 404 : 403 });
    const upstream = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) });
    const blob = await readQCReportImage(upstream);
    const optimized = await sharp(Buffer.from(await blob.arrayBuffer()), { limitInputPixels: 40000000 })
      .rotate().flatten({ background: '#ffffff' }).resize(1200, 900, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
    return new NextResponse(new Uint8Array(optimized), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch {
    return NextResponse.json({ error: 'GKK görseli şu anda indirilemiyor. Lütfen tekrar deneyin.' }, { status: 502 });
  }
}
