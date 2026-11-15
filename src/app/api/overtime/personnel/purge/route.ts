import { NextResponse } from "next/server";
import { pushActor, pushDatabase, PushError } from "@/lib/push-server";
import {
  purgeUnusedOvertimePerson,
  OvertimePurgeError,
} from "@/lib/overtime-personnel-purge";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    const actor = await pushActor(request);
    if (Number(request.headers.get("content-length") || 0) > 4096)
      throw new OvertimePurgeError("İstek çok büyük.", 413);
    const reader = request.body?.getReader();
    if (!reader) throw new OvertimePurgeError("İstek boş.", 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.length;
        if (size > 4096) {
          await reader.cancel();
          throw new OvertimePurgeError("İstek çok büyük.", 413);
        }
        chunks.push(part.value);
      }
    } finally {
      reader.releaseLock();
    }
    const raw = Buffer.concat(chunks).toString("utf8");
    let input;
    try {
      input = JSON.parse(raw);
    } catch {
      throw new OvertimePurgeError("İstek geçersiz.", 400);
    }
    const result = await purgeUnusedOvertimePerson(
      pushDatabase(),
      actor.id,
      input,
    );
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    const known =
      error instanceof PushError || error instanceof OvertimePurgeError;
    return NextResponse.json(
      {
        error: known
          ? error.message
          : "Kalıcı silme sonucu doğrulanamadı. Listeyi yenileyip kaydı kontrol edin.",
      },
      {
        status: known ? error.status : 503,
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  }
}
