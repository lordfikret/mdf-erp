import { NextRequest, NextResponse } from 'next/server';
import { app } from '@/lib/firebase/config';
import { qcReportStorageUrl, readQCReportImage } from '@/lib/quality-control-report-images';
import sharp from 'sharp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Only a named attachment in a record readable with the caller's Firebase token
// can be downloaded. No arbitrary URL proxy, admin credentials or rules bypass.
export async function POST(request: NextRequest) {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return NextResponse.json({ error: 'Oturum gerekli.' }, { status: 401 });
  try {
    const { recordId, attachmentId } = await request.json();
    const validId = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,240}$/.test(value);
    if (!validId(recordId) || !validId(attachmentId)) return NextResponse.json({ error: 'Geçersiz ek.' }, { status: 400 });
    const documentUrl = `https://firestore.googleapis.com/v1/projects/${app.options.projectId}/databases/(default)/documents/qualityControlRecords/${encodeURIComponent(recordId)}`;
    const recordResponse = await fetch(documentUrl, { headers: { Authorization: authorization }, cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!recordResponse.ok) return NextResponse.json({ error: 'Form kaydına erişilemiyor.' }, { status: recordResponse.status === 404 ? 404 : 403 });
    const data = await recordResponse.json();
    const entries = data.fields?.attachments?.arrayValue?.values || [];
    const fields = entries.find((entry: any) => entry.mapValue?.fields?.id?.stringValue === attachmentId)?.mapValue?.fields;
    if (!fields) return NextResponse.json({ error: 'Ek bulunamadı.' }, { status: 404 });
    const storagePath = fields.storagePath?.stringValue;
    if (storagePath !== `quality-control/${recordId}/${attachmentId}`) return NextResponse.json({ error: 'Geçersiz ek kaynağı.' }, { status: 400 });
    const url = qcReportStorageUrl(fields.url?.stringValue, app.options.storageBucket || '', storagePath);
    if (!url) return NextResponse.json({ error: 'Geçersiz ek kaynağı.' }, { status: 400 });
    const upstream = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) });
    const blob = await readQCReportImage(upstream);
    const optimized = await sharp(Buffer.from(await blob.arrayBuffer()), { limitInputPixels: 40000000 })
      .rotate().flatten({ background: '#ffffff' }).resize(1200, 900, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
    return new NextResponse(new Uint8Array(optimized), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch {
    return NextResponse.json({ error: 'Ek şu anda indirilemiyor.' }, { status: 502 });
  }
}
