"use client";
import * as React from "react";
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  startAfter,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { useStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { RegistrationRequest } from "@/lib/registration-requests";
import { deleteRegistrationRequest } from "@/lib/registration-request-delete";
import { Trash2 } from "lucide-react";

export function RegistrationRequests() {
  const { currentUser, hasPermission } = useStore();
  const [rows, setRows] = React.useState<RegistrationRequest[]>([]),
    [cursor, setCursor] = React.useState<QueryDocumentSnapshot>(),
    [more, setMore] = React.useState(false),
    [busy, setBusy] = React.useState(false),
    [error, setError] = React.useState(""),
    [notes, setNotes] = React.useState<Record<string, string>>({});
  const lock = React.useRef(false),
    loadSequence = React.useRef(0),
    owner = React.useRef(currentUser?.id);
  owner.current = currentUser?.id;
  const allowed = hasPermission("view_registration_requests");
  const load = React.useCallback(
    async (after?: QueryDocumentSnapshot) => {
      if (!allowed || !currentUser) return;
      const id = currentUser.id;
      const sequence = ++loadSequence.current;
      setBusy(true);
      setError("");
      try {
        const snap = await getDocs(
          query(
            collection(db, "registrationRequests"),
            orderBy("createdAt", "desc"),
            ...(after ? [startAfter(after)] : []),
            limit(25),
          ),
        );
        if (owner.current !== id || sequence !== loadSequence.current) return;
        const next = snap.docs.map(
          (item) => ({ ...item.data(), id: item.id }) as RegistrationRequest,
        );
        setRows((old) => (after ? [...old, ...next] : next));
        setCursor(snap.docs.at(-1));
        setMore(snap.size === 25);
      } catch {
        if (owner.current === id && sequence === loadSequence.current)
          setError("Kayıt talepleri yüklenemedi.");
      } finally {
        if (owner.current === id && sequence === loadSequence.current)
          setBusy(false);
      }
    },
    [currentUser?.id, allowed],
  );
  React.useEffect(() => {
    setRows([]);
    setNotes({});
    void load();
  }, [load]);
  const review = async (
    item: RegistrationRequest,
    status: "accepted" | "rejected",
  ) => {
    if (lock.current || !currentUser) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const note = (notes[item.id] || "").trim();
      if (status === "rejected" && !note)
        throw new Error("Red açıklaması yazın.");
      await runTransaction(db, async (tx) => {
        const user = await tx.get(doc(db, "users", currentUser.id));
        if (!user.exists()) throw new Error("Oturum bulunamadı.");
        const actor = user.data(),
          role =
            actor.role === "Admin"
              ? null
              : await tx.get(doc(db, "roles", actor.role));
        const can = (key: string) =>
          actor.role === "Admin" ||
          (actor.customPermissions?.[key] ??
            role?.data()?.permissions?.[key]) === true;
        if (
          !can("view_registration_requests") ||
          !can("manage_registration_requests")
        )
          throw new Error("Talep değerlendirme yetkiniz yok.");
        const ref = doc(db, "registrationRequests", item.id),
          old = await tx.get(ref);
        if (!old.exists() || old.data().status !== "pending")
          throw new Error("Talep zaten değerlendirilmiş. Yenileyin.");
        tx.update(ref, {
          status,
          decisionNote: note,
          reviewedBy: actor.name,
          reviewedAt: new Date().toISOString(),
        });
      });
      await load();
    } catch (error) {
      setError(error instanceof Error ? error.message : "İşlem tamamlanamadı.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const remove = async (item: RegistrationRequest) => {
    if (
      lock.current ||
      !currentUser ||
      !hasPermission("delete_registration_requests")
    )
      return;
    if (
      !window.confirm(
        `${item.name} adlı kişinin kayıt talebi kalıcı olarak silinsin mi? Kullanıcı hesabı etkilenmez.`,
      )
    )
      return;
    const actorId = currentUser.id;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await deleteRegistrationRequest(actorId, item);
      if (owner.current !== actorId) return;
      loadSequence.current++;
      setRows((old) => old.filter((row) => row.id !== item.id));
      setNotes((old) => {
        const next = { ...old };
        delete next[item.id];
        return next;
      });
    } catch (error) {
      if (owner.current === actorId)
        setError(error instanceof Error ? error.message : "Talep silinemedi.");
    } finally {
      lock.current = false;
      if (owner.current === actorId) setBusy(false);
    }
  };
  if (!allowed)
    return <p className="p-4">Kayıt taleplerini görüntüleme yetkiniz yok.</p>;
  return (
    <section className="grid gap-3 rounded-xl border bg-card p-3 sm:p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Kayıt Talepleri</h2>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void load()}
        >
          Yenile
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Talebi kabul etmek hesap veya yetki açmaz. Hesap, mevcut Kullanıcılar
        ekranından yetkili tarafından oluşturulur.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {rows.map((item) => (
        <article key={item.id} className="grid gap-2 rounded-lg border p-3">
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <strong>{item.name}</strong>
            <span>
              {item.status === "pending"
                ? "Bekliyor"
                : item.status === "accepted"
                  ? "Kabul Edildi"
                  : "Reddedildi"}
            </span>
          </div>
          <p className="break-all text-sm">{item.email}</p>
          <p className="text-xs text-muted-foreground">
            {item.department} · {item.job} ·{" "}
            {new Date(item.createdAt).toLocaleString("tr-TR", {
              timeZone: "Asia/Famagusta",
            })}
          </p>
          {item.note && (
            <p className="whitespace-pre-wrap break-words text-sm">
              {item.note}
            </p>
          )}
          {item.status === "pending" &&
          hasPermission("manage_registration_requests") ? (
            <>
              <Textarea
                rows={2}
                maxLength={1000}
                placeholder="Değerlendirme açıklaması (red için gerekli)"
                value={notes[item.id] || ""}
                onChange={(e) =>
                  setNotes({ ...notes, [item.id]: e.target.value })
                }
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void review(item, "accepted")}
                >
                  Kabul Et
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={busy || !notes[item.id]?.trim()}
                  onClick={() => void review(item, "rejected")}
                >
                  Reddet
                </Button>
              </div>
            </>
          ) : (
            <p className="text-xs">
              {item.reviewedBy}
              {item.decisionNote && ` · ${item.decisionNote}`}
            </p>
          )}
          {hasPermission("delete_registration_requests") && (
            <div className="flex justify-end border-t pt-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                disabled={busy}
                onClick={() => void remove(item)}
              >
                <Trash2 className="mr-1 size-4" />
                Sil
              </Button>
            </div>
          )}
        </article>
      ))}
      {!rows.length && (
        <p className="text-sm text-muted-foreground">
          {busy ? "Yükleniyor…" : "Kayıt talebi bulunamadı."}
        </p>
      )}
      {more && (
        <Button
          disabled={busy}
          variant="outline"
          onClick={() => void load(cursor)}
        >
          Sonraki 25 Talep
        </Button>
      )}
    </section>
  );
}
