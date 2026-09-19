import { createHash } from 'node:crypto';

import { NextRequest, NextResponse } from 'next/server';

import { adminAuth, adminDb } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type AttemptBucket = {
  count: number;
  resetAt: number;
};

const attemptBuckets = new Map<string, AttemptBucket>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_IP_ATTEMPTS = 100;
const MAX_ID_FAILURES = 8;

const noStoreHeaders = {
  'Cache-Control': 'no-store, max-age=0',
  Pragma: 'no-cache',
};

const json = (body: Record<string, unknown>, status: number) => NextResponse.json(body, {
  status,
  headers: noStoreHeaders,
});

const getRequestIp = (request: NextRequest) => {
  const forwardedFor = request.headers.get('x-forwarded-for');
  return forwardedFor?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')?.trim()
    || 'unknown';
};

const getRequestHost = (request: NextRequest) => {
  const forwardedHost = request.headers.get('x-forwarded-host');
  return forwardedHost?.split(',')[0]?.trim() || request.headers.get('host')?.trim() || '';
};

const isSameOrigin = (request: NextRequest) => {
  const origin = request.headers.get('origin');
  if (!origin) return true;

  try {
    return new URL(origin).host === getRequestHost(request);
  } catch {
    return false;
  }
};

const consumeAttempt = (key: string, maximum: number) => {
  const now = Date.now();

  if (attemptBuckets.size > 500) {
    for (const [bucketKey, bucket] of attemptBuckets) {
      if (bucket.resetAt <= now) attemptBuckets.delete(bucketKey);
    }
  }

  const existing = attemptBuckets.get(key);

  if (!existing || existing.resetAt <= now) {
    attemptBuckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= maximum) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
};

const clearAttempt = (key: string) => {
  attemptBuckets.delete(key);
};

const failedLogin = async (failureKey: string) => {
  const failureLimit = consumeAttempt(failureKey, MAX_ID_FAILURES);
  await new Promise(resolve => setTimeout(resolve, 250));

  if (!failureLimit.allowed) {
    return NextResponse.json(
      { error: 'Çok fazla başarısız giriş denemesi yapıldı. Lütfen daha sonra tekrar deneyin.' },
      {
        status: 429,
        headers: {
          ...noStoreHeaders,
          'Retry-After': String(failureLimit.retryAfterSeconds),
        },
      },
    );
  }

  return json({ error: 'Giriş bilgisi doğrulanamadı.' }, 401);
};

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return json({ error: 'Geçersiz giriş isteği.' }, 403);
  }

  if (!request.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return json({ error: 'Geçersiz istek biçimi.' }, 415);
  }

  const ipAddress = getRequestIp(request);
  const ipLimit = consumeAttempt(`ip:${ipAddress}`, MAX_IP_ATTEMPTS);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: 'Çok fazla giriş denemesi yapıldı. Lütfen daha sonra tekrar deneyin.' },
      {
        status: 429,
        headers: {
          ...noStoreHeaders,
          'Retry-After': String(ipLimit.retryAfterSeconds),
        },
      },
    );
  }

  let loginId = '';
  try {
    const body = await request.json() as { loginId?: unknown };
    loginId = typeof body.loginId === 'string' ? body.loginId.trim() : '';
  } catch {
    return json({ error: 'Geçersiz istek biçimi.' }, 400);
  }

  if (!loginId || loginId.length > 128) {
    return json({ error: 'Geçerli bir giriş ID’si girin.' }, 400);
  }

  const loginIdFingerprint = createHash('sha256').update(loginId).digest('hex');
  const failureKey = `failure:${ipAddress}:${loginIdFingerprint}`;

  try {
    const userSnapshot = await adminDb
      .collection('users')
      .where('loginId', '==', loginId)
      .limit(2)
      .get();

    if (userSnapshot.size !== 1) {
      if (userSnapshot.size > 1) {
        console.warn('ID ile giriş engellendi: aynı giriş ID’sine sahip birden fazla kullanıcı var.');
      }
      return failedLogin(failureKey);
    }

    const userDocument = userSnapshot.docs[0];
    const userData = userDocument.data();
    if (userData.disabled === true || userData.active === false || typeof userData.role !== 'string' || !userData.role.trim()) {
      return failedLogin(failureKey);
    }

    const customToken = await adminAuth.createCustomToken(userDocument.id, {
      loginMethod: 'loginId',
    });

    clearAttempt(failureKey);
    return json({ customToken }, 200);
  } catch (error) {
    console.error('ID giriş servisi çalıştırılamadı:', error instanceof Error ? error.message : 'Bilinmeyen hata');
    return json({ error: 'Giriş servisine şu anda ulaşılamıyor. Lütfen daha sonra tekrar deneyin.' }, 503);
  }
}
