import { NextResponse } from "next/server";
import { FieldPath } from "firebase-admin/firestore";
import { pushActor, pushDatabase, PushError } from "@/lib/push-server";
import {
  ownOvertimeRecords,
  validateOwnOvertimeRange,
} from "@/lib/overtime-own";
import type { OvertimeRecord } from "@/lib/overtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await pushActor(request),
      db = pushDatabase();
    const role =
      actor.data.role === "Admin"
        ? null
        : await db.collection("roles").doc(actor.data.role).get();
    const permissions = {
      ...role?.data()?.permissions,
      ...actor.data.customPermissions,
    };
    if (
      actor.data.role !== "Admin" &&
      permissions.view_own_overtime !== true &&
      permissions.view_overtime !== true
    )
      throw new PushError("Mesailerinizi görüntüleme yetkiniz yok.", 403);
    const url = new URL(request.url),
      from = url.searchParams.get("from") || "",
      to = url.searchParams.get("to") || "";
    try {
      validateOwnOvertimeRange(from, to);
    } catch (error) {
      throw new PushError((error as Error).message, 400);
    }
    const cursor = url.searchParams.get("cursor");
    const [cursorDate, cursorId, ...rest] = (cursor || "").split("|");
    if (
      cursor &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(cursorDate || "") ||
        !cursorId ||
        cursorId.includes("/") ||
        cursorId.length > 150 ||
        rest.length)
    )
      throw new PushError("Sayfa bilgisi geçersiz.", 400);
    const binding = await db
      .collection("overtimeAccountLinks")
      .doc(actor.id)
      .get();
    const personIds: unknown = binding.data()?.personIds || [];
    if (
      !Array.isArray(personIds) ||
      personIds.length > 100 ||
      personIds.some((id) => typeof id !== "string" || !id || id.includes("/"))
    )
      throw new PushError(
        "Personel hesap bağlantıları yönetici tarafından kontrol edilmeli.",
        409,
      );
    // Legacy name-based userId values alone are not approval. Only an explicit
    // account-link confirmation grants access to the historical personnel IDs.
    const ids = new Set<string>([`user-${actor.id}`, ...personIds]);
    // End-date ordering also finds mixed-date requests that started before the
    // range, including rejected rows (which no longer have reservations).
    // Deliberately no upper bound on the request's end: a matching personnel
    // row may precede other rows in that request. Filter row dates on the server.
    // Read at most 50 requests per explicit page; no full-history download.
    let requestQuery = db
      .collection("overtimeRequests")
      .where("endDate", ">=", from)
      .orderBy("endDate")
      .orderBy(FieldPath.documentId());
    if (cursor) requestQuery = requestQuery.startAfter(cursorDate, cursorId);
    const page = await requestQuery.limit(50).get();
    const inputs = page.docs
      .filter((item) => item.exists)
      .map((item) => ({ ...item.data(), id: item.id }) as OvertimeRecord);
    const last = page.docs.at(-1);
    return NextResponse.json(
      {
        rows: ownOvertimeRecords(inputs, ids, from, to),
        more: page.size === 50,
        cursor: last ? `${last.data().endDate}|${last.id}` : null,
        linked: binding.exists,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof PushError
            ? error.message
            : "Mesaileriniz yüklenemedi. Tekrar deneyin.",
      },
      {
        status: error instanceof PushError ? error.status : 500,
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  }
}
