"use client";
import * as React from "react";
import { ChevronDown, Download } from "lucide-react";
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
  overtimeDayName,
  overtimeClock,
} from "@/lib/overtime-monthly-view";
import type { OwnOvertimeRecord } from "@/lib/overtime-own";

function OvertimeDayGroup({
  entries,
  title,
  minutes,
  partial,
}: {
  entries: ReturnType<typeof ownOvertimeMonthlyView>["entries"];
  title: string;
  minutes: { approved: number; pending: number; rejected: number };
  partial: boolean;
}) {
  const [expanded, setExpanded] = React.useState<string | null>(null);
  const date = (value: string) => value.split("-").reverse().join(".");
  return (
    <section
      className="min-w-0 overflow-hidden rounded-lg border bg-card"
      aria-label={title}
    >
      <header className="flex flex-wrap items-center justify-between gap-1 border-b bg-muted/40 px-3 py-2 text-xs">
        <h3 className="font-semibold">
          {title}{" "}
          <span className="font-normal text-muted-foreground">
            ({entries.length})
          </span>
        </h3>
        <div className="flex flex-wrap gap-x-3 text-[11px]">
          <span>
            Onaylı: <strong>{overtimeClock(minutes.approved)}</strong>
          </span>
          <span>
            Bekleyen: <strong>{overtimeClock(minutes.pending)}</strong>
          </span>
          <span>
            Reddedilen: <strong>{overtimeClock(minutes.rejected)}</strong>
          </span>
          {partial && (
            <span className="text-muted-foreground">Yüklenen kayıtlar</span>
          )}
        </div>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b text-[11px] text-muted-foreground">
            <tr>
              <th className="px-2 py-1.5 font-medium">Tarih</th>
              <th className="hidden px-2 py-1.5 font-medium sm:table-cell">
                Gün
              </th>
              <th className="px-2 py-1.5 font-medium">Saat</th>
              <th className="hidden px-2 py-1.5 font-medium sm:table-cell">
                Mola
              </th>
              <th className="px-2 py-1.5 font-medium">Net</th>
              <th className="px-2 py-1.5 font-medium">Durum</th>
              <th className="w-8">
                <span className="sr-only">Ayrıntılar</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {entries.map(({ key, number, reason, department, row }) => {
              let net = "—";
              try {
                net = overtimeClock(overtimeMinutes(row));
              } catch {
                /* Shown in the validation warning. */
              }
              return (
                <React.Fragment key={key}>
                  <tr className="whitespace-nowrap hover:bg-muted/30">
                    <td
                      className="px-2 py-1.5 font-medium"
                      title={overtimeDayName(row.date)}
                    >
                      {date(row.date)}
                    </td>
                    <td className="hidden px-2 py-1.5 sm:table-cell">
                      {overtimeDayName(row.date)}
                    </td>
                    <td
                      className="px-2 py-1.5 tabular-nums"
                      title={
                        row.endDate !== row.date
                          ? `Bitiş ${date(row.endDate)}`
                          : undefined
                      }
                    >
                      {row.start}–{row.end}
                      {row.endDate !== row.date && (
                        <span className="ml-1 text-[10px] text-muted-foreground">
                          +1
                        </span>
                      )}
                    </td>
                    <td className="hidden px-2 py-1.5 text-muted-foreground sm:table-cell">
                      {row.breakMinutes} dk
                    </td>
                    <td className="px-2 py-1.5 font-semibold tabular-nums">
                      {net}
                    </td>
                    <td className="px-2 py-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${row.decision === "approved" ? "bg-emerald-100 text-emerald-900" : row.decision === "rejected" ? "bg-red-100 text-red-900" : "bg-amber-100 text-amber-900"}`}
                      >
                        {row.decision === "approved"
                          ? "Onaylandı"
                          : row.decision === "rejected"
                            ? "Reddedildi"
                            : "Bekliyor"}
                      </span>
                    </td>
                    <td className="px-1 py-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={`${date(row.date)} ${row.start} mesai ayrıntıları`}
                        aria-expanded={expanded === key}
                        onClick={() =>
                          setExpanded(expanded === key ? null : key)
                        }
                      >
                        <ChevronDown
                          className={`size-3.5 ${expanded === key ? "rotate-180" : ""}`}
                        />
                      </Button>
                    </td>
                  </tr>
                  {expanded === key && (
                    <tr>
                      <td colSpan={7} className="bg-muted/20 px-3 py-2 text-xs">
                        <div className="grid gap-1 whitespace-pre-wrap break-words">
                          <p className="text-muted-foreground">
                            {number} · {department} ·{" "}
                            {overtimeDayName(row.date)} · {row.breakMinutes} dk
                            mola
                          </p>
                          {row.endDate !== row.date && (
                            <p>
                              Bitiş: {date(row.endDate)} {row.end}
                            </p>
                          )}
                          <p>
                            {[reason, row.note].filter(Boolean).join(" · ") ||
                              "Açıklama yok."}
                          </p>
                          {!!row.decisionNote && (
                            <p>Onaycı notu: {row.decisionNote}</p>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {!entries.length && (
        <p className="px-3 py-2 text-xs text-muted-foreground">Kayıt yok.</p>
      )}
    </section>
  );
}

export function MyOvertime({ ownerId }: { ownerId: string }) {
  const [month, setMonth] = React.useState(() => overtimeToday().slice(0, 7));
  const [rows, setRows] = React.useState<OwnOvertimeRecord[]>([]);
  const [cursor, setCursor] = React.useState<string | null>(null),
    [more, setMore] = React.useState(false);
  const [error, setError] = React.useState(""),
    [busy, setBusy] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const exportLock = React.useRef(false);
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
  const downloadExcel = async () => {
    if (
      busy ||
      more ||
      error ||
      view.invalidCount ||
      !view.entries.length ||
      exportLock.current
    )
      return;
    exportLock.current = true;
    setExporting(true);
    const version = generation.current;
    try {
      const { buildPersonalOvertimeWorkbook } =
        await import("@/lib/overtime-personal-excel");
      const workbook = await buildPersonalOvertimeWorkbook(rows, month);
      const buffer = await workbook.xlsx.writeBuffer();
      if (generation.current !== version) return;
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(buffer)], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `Mesailerim-${month}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      if (generation.current === version)
        setError(
          error instanceof Error ? error.message : "Excel indirilemedi.",
        );
    } finally {
      exportLock.current = false;
      if (generation.current === version) setExporting(false);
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
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-xs font-medium">
            Ay
            <Input
              aria-label="Mesai ayı"
              type="month"
              required
              disabled={busy || exporting}
              value={month}
              onChange={(event) => setMonth(event.target.value)}
            />
          </label>
          <Button
            variant="outline"
            size="sm"
            disabled={busy || exporting}
            onClick={() => void load()}
          >
            {busy ? "Yükleniyor…" : "Yenile"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={
              busy ||
              exporting ||
              more ||
              !!error ||
              !!view.invalidCount ||
              !view.entries.length
            }
            title={
              more
                ? "Excel için önce sonraki kayıtların tamamını yükleyin."
                : "Seçili ayı hafta içi ve hafta sonu ayrı sayfalarda indir"
            }
            onClick={() => void downloadExcel()}
          >
            <Download className="mr-1 size-3.5" />
            {exporting ? "Hazırlanıyor…" : "Excel"}
          </Button>
        </div>
      </header>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {(
          [
            [
              view.byDay.weekday.approved,
              "Hafta İçi Onaylı",
              "border-emerald-200 bg-emerald-50 text-emerald-950",
            ],
            [
              view.byDay.weekend.approved,
              "Hafta Sonu Onaylı",
              "border-teal-200 bg-teal-50 text-teal-950",
            ],
            [
              view.minutes.pending,
              "Bekleyen Süre",
              "border-amber-200 bg-amber-50 text-amber-950",
            ],
            [
              view.minutes.rejected,
              "Reddedilen Süre",
              "border-red-200 bg-red-50 text-red-950",
            ],
          ] as const
        ).map(([minutes, label, color]) => (
          <div
            key={label}
            className={`min-w-0 rounded-lg border p-2 sm:p-3 ${color}`}
          >
            <p className="text-[11px] sm:text-xs">
              {label}
              {more ? " (Yüklenen)" : ""}
            </p>
            <strong className="mt-1 block text-sm sm:text-lg">
              {busy && !rows.length ? "—" : overtimeDuration(minutes)}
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
      <div className="grid min-w-0 gap-3" aria-label="Aylık mesai listesi">
        {(["weekday", "weekend"] as const).map((kind) => (
          <OvertimeDayGroup
            key={month + kind}
            title={
              kind === "weekday"
                ? "Hafta İçi"
                : "Hafta Sonu · Cumartesi / Pazar"
            }
            entries={view.entries.filter((entry) => entry.dayType === kind)}
            minutes={view.byDay[kind]}
            partial={more}
          />
        ))}
        {view.entries.some((entry) => entry.dayType === "unknown") && (
          <OvertimeDayGroup
            key={month + "unknown"}
            title="Tarihi Kontrol Edilecekler"
            entries={view.entries.filter(
              (entry) => entry.dayType === "unknown",
            )}
            minutes={{ approved: 0, pending: 0, rejected: 0 }}
            partial={more}
          />
        )}
        {!view.entries.length && (
          <p className="px-3 py-2 text-xs text-muted-foreground">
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
