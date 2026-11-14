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
import {
  overtimeMonthRange,
  ownOvertimeMonthlyView,
} from "@/lib/overtime-monthly-view";
import type { OwnOvertimeRecord } from "@/lib/overtime-own";

export function MyOvertime({ ownerId }: { ownerId: string }) {
  const [month, setMonth] = React.useState(() => overtimeToday().slice(0, 7));
  const [rows, setRows] = React.useState<OwnOvertimeRecord[]>([]);
  const [cursor, setCursor] = React.useState<string | null>(null),
    [more, setMore] = React.useState(false);
  const [error, setError] = React.useState(""),
    [busy, setBusy] = React.useState(false);
  const generation = React.useRef(0),
    locked = React.useRef(false);
  const load = async (append = false) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    const version = ++generation.current;
    try {
      const range = overtimeMonthRange(month),
        user = auth.currentUser;
      if (!user || user.isAnonymous)
        throw new Error(
          "Kişisel mesai için doğrulanmış e-posta oturumu gerekli. Giriş yönteminiz değiştirilmedi.",
        );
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
    setRows([]);
    setMore(false);
    setCursor(null);
    void load();
    return () => {
      generation.current++;
      locked.current = false;
    };
  }, [ownerId, month]);
  const view = ownOvertimeMonthlyView(rows, month);
  const date = (value: string) => value.split("-").reverse().join(".");
  const duration = (row: OwnOvertimeRecord["rows"][number]) => {
    try {
      return overtimeDuration(overtimeMinutes(row));
    } catch {
      return "Kontrol edin";
    }
  };
  return (
    <section className="grid min-w-0 gap-3">
      <header className="flex flex-wrap items-end justify-between gap-3 rounded-xl border bg-card p-3">
        <div>
          <h2 className="text-lg font-semibold">Mesailerim</h2>
          <p className="text-xs text-muted-foreground">
            {view.entries.length} mesai kaydı
          </p>
        </div>
        <div className="flex items-end gap-2">
          <label className="grid gap-1 text-xs font-medium">
            Ay
            <Input
              aria-label="Mesai ayı"
              type="month"
              required
              disabled={busy}
              value={month}
              onChange={(event) => setMonth(event.target.value)}
            />
          </label>
          <Button variant="outline" disabled={busy} onClick={() => void load()}>
            {busy ? "Yükleniyor…" : "Yenile"}
          </Button>
        </div>
      </header>
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            [
              "approved",
              "Onaylı Süre",
              "border-emerald-200 bg-emerald-50 text-emerald-950",
            ],
            [
              "pending",
              "Bekleyen Süre",
              "border-amber-200 bg-amber-50 text-amber-950",
            ],
            [
              "rejected",
              "Reddedilen Süre",
              "border-red-200 bg-red-50 text-red-950",
            ],
          ] as const
        ).map(([status, label, color]) => (
          <div
            key={status}
            className={`min-w-0 rounded-lg border p-2 sm:p-3 ${color}`}
          >
            <p className="text-[11px] sm:text-xs">
              {label}
              {more ? " (Yüklenen)" : ""}
            </p>
            <strong className="mt-1 block text-sm sm:text-lg">
              {busy && !rows.length
                ? "—"
                : overtimeDuration(view.minutes[status])}
            </strong>
          </div>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!!view.invalidCount && (
        <p role="alert" className="text-sm text-destructive">
          {view.invalidCount} kaydın saatleri kontrol edilmeli; süre toplamına
          dahil edilmedi.
        </p>
      )}
      <div className="overflow-hidden rounded-xl border bg-card">
        <div
          className="hidden grid-cols-[100px_145px_85px_110px_minmax(0,1fr)] gap-3 border-b bg-muted/50 px-3 py-2 text-xs font-semibold md:grid"
          aria-hidden="true"
        >
          <span>Tarih</span>
          <span>Saat / Mola</span>
          <span>Net Süre</span>
          <span>Durum</span>
          <span>Açıklama</span>
        </div>
        <ul aria-label="Aylık mesai listesi" className="divide-y">
          {view.entries.map(({ key, number, reason, department, row }) => (
            <li
              key={key}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 p-3 text-sm md:grid-cols-[100px_145px_85px_110px_minmax(0,1fr)]"
            >
              <div>
                <strong>{date(row.date)}</strong>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {number}
                </p>
              </div>
              <div className="text-right md:text-left">
                <span className="font-medium">
                  {row.start}–{row.end}
                </span>
                <p className="text-[11px] text-muted-foreground">
                  {row.breakMinutes} dk mola
                  {row.endDate !== row.date
                    ? ` · Bitiş ${date(row.endDate)}`
                    : ""}
                </p>
              </div>
              <div>
                <span className="mr-1 text-xs text-muted-foreground md:hidden">
                  Net süre:
                </span>
                <strong>{duration(row)}</strong>
              </div>
              <div className="text-right md:text-left">
                <span
                  className={`inline-block rounded-full px-2 py-1 text-[11px] font-medium ${row.decision === "approved" ? "bg-emerald-100 text-emerald-900" : row.decision === "rejected" ? "bg-red-100 text-red-900" : "bg-amber-100 text-amber-900"}`}
                >
                  {row.decision === "approved"
                    ? "Onaylandı"
                    : row.decision === "rejected"
                      ? "Reddedildi"
                      : "Onay Bekliyor"}
                </span>
              </div>
              <div className="col-span-2 min-w-0 whitespace-pre-wrap break-words text-xs md:col-span-1">
                <p>{[reason, row.note].filter(Boolean).join(" · ") || "—"}</p>
                {!!row.decisionNote && (
                  <p className="mt-1">Onaycı notu: {row.decisionNote}</p>
                )}
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {department}
                </p>
              </div>
            </li>
          ))}
        </ul>
        {!view.entries.length && (
          <p className="p-4 text-sm text-muted-foreground">
            {busy
              ? "Yükleniyor…"
              : more
                ? "Yüklenen sayfada bu aya ait mesainiz yok. Sonraki kayıtları getirebilirsiniz."
                : error
                  ? "Mesai listesi yüklenemedi."
                  : "Bu ay için hesabınıza bağlı mesai bulunamadı."}
          </p>
        )}
      </div>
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
