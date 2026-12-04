import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { pushDatabase } from '@/lib/push-server';
import { overtimeMailPdf } from '@/lib/overtime-mail-pdf';
import type { OvertimeRecord } from '@/lib/overtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const validId = (value: string | null): value is string => Boolean(value && /^[\w-]{1,180}$/.test(value));
const validToken = (value: string | null): value is string => Boolean(value && /^[a-f0-9]{64}$/.test(value));

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    const token = url.searchParams.get('token');
    if (!validId(id) || !validToken(token)) {
      return NextResponse.json({ error: 'Geçersiz PDF bağlantısı.' }, { status: 400 });
    }

    const db = pushDatabase();
    const snap = await db.collection('overtimeMailDeliveries').doc(id).get();
    const data = snap.data();
    const storedToken = typeof data?.pdfToken === 'string' ? data.pdfToken : '';
    if (!snap.exists || !validToken(storedToken)) {
      return NextResponse.json({ error: 'PDF raporu bulunamadı.' }, { status: 404 });
    }

    const match = timingSafeEqual(Buffer.from(storedToken, 'utf8'), Buffer.from(token, 'utf8'));
    if (!match) {
      return NextResponse.json({ error: 'Geçersiz erişim anahtarı.' }, { status: 403 });
    }

    const record = data?.pdfRecord as OvertimeRecord | undefined;
    if (!record || !Array.isArray(record.rows) || !record.rows.length) {
      return NextResponse.json({ error: 'Rapor verisi bulunamadı.' }, { status: 404 });
    }

    const pdf = overtimeMailPdf(record);
    const rawName = typeof data?.pdfFilename === 'string' && data.pdfFilename
      ? data.pdfFilename
      : `${String(record.number || 'mesai-raporu').replace(/[^\w-]/g, '_')}.pdf`;
    const safeAsciiName = rawName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${safeAsciiName}"; filename*=UTF-8''${encodeURIComponent(rawName)}`,
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json({ error: 'PDF raporu oluşturulamadı.' }, { status: 500 });
  }
}
