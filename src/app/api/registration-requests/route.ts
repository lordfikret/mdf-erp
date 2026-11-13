import { NextResponse } from "next/server";
import { pushDatabase, pushHash, readPushBody } from "@/lib/push-server";
import { validateRegistrationInput } from "@/lib/registration-requests";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const trustedOrigins = new Set([new URL(request.url).origin, 'https://medeferp.com', 'https://www.medeferp.com', 'https://studio--retim-takip.us-central1.hosted.app']);
    if (!trustedOrigins.has(request.headers.get("origin") || ''))
      return NextResponse.json(
        { error: "Geçersiz istek kaynağı." },
        { status: 403, headers },
      );
    const body = await readPushBody(request);
    if (body.website) return NextResponse.json({ ok: true }, { headers });
    const clean = validateRegistrationInput(body),
      now = new Date(),
      at = now.toISOString();
    const db = pushDatabase();
    const ip = (
      request.headers.get("x-forwarded-for") ||
      request.headers.get("x-real-ip") ||
      "unknown"
    )
      .split(",")[0]
      .trim()
      .slice(0, 100);
    const rate = db
      .collection("registrationRequestLimits")
      .doc(`${at.slice(0, 13)}-${pushHash(ip).slice(0, 32)}`);
    const daily = db
      .collection("registrationRequestLimits")
      .doc(`day-${at.slice(0, 10)}`);
    const ref = db
      .collection("registrationRequests")
      .doc(pushHash(clean.email));
    await db.runTransaction(async (tx) => {
      const [bucket, total, previous] = await Promise.all([
        tx.get(rate),
        tx.get(daily),
        tx.get(ref),
      ]);
      if ((bucket.data()?.count || 0) >= 5 || (total.data()?.count || 0) >= 200)
        throw new Error("RATE_LIMIT");
      if (previous.exists) return; // Generic success prevents account/request enumeration.
      tx.set(rate, { count: (bucket.data()?.count || 0) + 1, updatedAt: at });
      tx.set(daily, { count: (total.data()?.count || 0) + 1, updatedAt: at });
      tx.create(ref, { ...clean, status: "pending", createdAt: at });
    });
    return NextResponse.json({ ok: true }, { headers });
  } catch (error) {
    if (error instanceof Error && error.message === "RATE_LIMIT")
      return NextResponse.json(
        { error: "Çok fazla talep gönderildi. Daha sonra tekrar deneyin." },
        { status: 429, headers },
      );
    const status = (error as { status?: number })?.status;
    if (status === 413)
      return NextResponse.json(
        { error: "İstek çok büyük." },
        { status: 413, headers },
      );
    if (
      error instanceof Error &&
      /Talep|Ad soyad|Geçersiz istek/.test(error.message)
    )
      return NextResponse.json(
        { error: error.message },
        { status: 400, headers },
      );
    return NextResponse.json(
      {
        error:
          "Kayıt talebi servisine ulaşılamadı. Lütfen daha sonra tekrar deneyin.",
      },
      { status: 503, headers },
    );
  }
}
