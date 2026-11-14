"use client";
import * as React from "react";
import { auth } from "@/lib/firebase/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  overtimeToday,
  overtimeDuration,
  overtimeMinutes,
} from "@/lib/overtime";
import type { OwnOvertimeRecord } from "@/lib/overtime-own";

export function MyOvertime({ ownerId }: { ownerId: string }) {
  const [from, setFrom] = React.useState(
    () => `${overtimeToday().slice(0, 7)}-01`,
  );
  const [to, setTo] = React.useState(overtimeToday);
  const [rows, setRows] = React.useState<OwnOvertimeRecord[]>([]);
  const [cursor, setCursor] = React.useState<string | null>(null),
    [more, setMore] = React.useState(false);
  const [error, setError] = React.useState(""),
    [busy, setBusy] = React.useState(false);
  const [bounds, setBounds] = React.useState({ from, to });
  const generation = React.useRef(0),
    locked = React.useRef(false);
  const load = async (append = false) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    const version = ++generation.current;
    try {
      const user = auth.currentUser;
      if (!user || user.isAnonymous)
        throw new Error(
          "Kişisel mesai için doğrulanmış e-posta oturumu gerekli. Giriş yönteminiz değiştirilmedi.",
        );
      const range = append ? bounds : { from, to };
      const params = new URLSearchParams(range);
      if (append && cursor) params.set("cursor", cursor);
      const response = await fetch(`/api/overtime/mine?${params}`, {
        headers: { Authorization: `Bearer ${await user.getIdToken()}` },
        cache: "no-store",
        signal: AbortSignal.timeout(30000),
      });
      if (
        !(response.headers.get("content-type") || "").includes(
          "application/json",
        )
      )
        throw new Error("Mesai servisine ulaşılamadı.");
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Mesailer yüklenemedi.");
      if (generation.current !== version) return;
      setRows((old) =>
        append
          ? [
              ...old,
              ...result.rows.filter(
                (r: OwnOvertimeRecord) => !old.some((p) => p.id === r.id),
              ),
            ]
          : result.rows,
      );
      setMore(result.more);
      setCursor(result.cursor);
      setBounds(range);
    } catch (error) {
      if (generation.current === version)
        setError(
          error instanceof Error ? error.message : "İşlem tamamlanamadı.",
        );
    } finally {
      if (generation.current === version) {
        locked.current = false;
        setBusy(false);
      }
    }
  };
  React.useEffect(() => {
    void load();
    return () => {
      generation.current++;
      locked.current = false;
    };
  }, [ownerId]);
  const date = (value: string) => value.split("-").reverse().join(".");
  const duration = (row: OwnOvertimeRecord["rows"][number]) => {
    try {
      return overtimeDuration(overtimeMinutes(row));
    } catch {
      return "Saatleri kontrol edin";
    }
  };
  return (
    <section className="grid min-w-0 gap-3">
      <h2 className="text-lg font-semibold">Mesailerim</h2>
      <form
        className="flex flex-wrap items-end gap-2 rounded-xl border p-3"
        onSubmit={(event) => {
          event.preventDefault();
          void load();
        }}
      >
        <label className="grid gap-1 text-xs">
          Başlangıç
          <Input
            type="date"
            required
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="grid gap-1 text-xs">
          Bitiş
          <Input
            type="date"
            required
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <Button disabled={busy} type="submit">
          {busy ? "Yükleniyor…" : "Getir"}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="grid gap-2">
        {rows.flatMap((record) =>
          record.rows.map((row) => (
            <article
              key={`${record.id}-${row.id}`}
              className="grid gap-2 rounded-xl border bg-card p-3 text-sm sm:grid-cols-2"
            >
              <div>
                <strong>
                  {date(row.date)} · {row.start}–{row.end}
                </strong>
                <p className="text-xs text-muted-foreground">
                  {record.number} · {row.department || record.department}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2">
                <strong>{duration(row)}</strong>
                <span
                  className={`rounded-full px-2 py-1 text-xs ${row.decision === "approved" ? "bg-green-100 text-green-900" : row.decision === "rejected" ? "bg-red-100 text-red-900" : "bg-amber-100 text-amber-900"}`}
                >
                  {row.decision === "approved"
                    ? "Onaylandı"
                    : row.decision === "rejected"
                      ? "Reddedildi"
                      : "Onay Bekliyor"}
                </span>
              </div>
              {!!record.reason && (
                <p className="whitespace-pre-wrap break-words sm:col-span-2">
                  {record.reason}
                </p>
              )}
              {!!row.note && (
                <p className="whitespace-pre-wrap break-words sm:col-span-2">
                  {row.note}
                </p>
              )}
              {!!row.decisionNote && (
                <p className="whitespace-pre-wrap break-words sm:col-span-2">
                  Onaycı notu: {row.decisionNote}
                </p>
              )}
            </article>
          )),
        )}
      </div>
      {!busy && !error && !rows.length && (
        <p className="p-3 text-sm text-muted-foreground">
          Bu aralıkta size bağlı mesai bulunamadı. Eski personel kaydınız varsa
          yöneticiniz hesap eşleştirmesini onaylamalıdır.
        </p>
      )}
      {more && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void load(true)}
        >
          Sonraki Kayıtlar
        </Button>
      )}
    </section>
  );
}
