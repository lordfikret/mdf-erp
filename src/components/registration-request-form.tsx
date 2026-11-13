"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { validateRegistrationInput } from "@/lib/registration-requests";
export function RegistrationRequestForm() {
  const [open, setOpen] = React.useState(false),
    [busy, setBusy] = React.useState(false),
    [error, setError] = React.useState(""),
    [sent, setSent] = React.useState(false);
  const [value, setValue] = React.useState({
    name: "",
    email: "",
    department: "",
    job: "",
    note: "",
    website: "",
  });
  const lock = React.useRef(false);
  return (
    <>
      <Button
        type="button"
        variant="link"
        className="mt-3 w-full text-white/90"
        onClick={() => setOpen(true)}
      >
        Hesabım yok · Kayıt Talebi Gönder
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!busy) setOpen(next);
        }}
      >
        <DialogContent className="max-h-[90dvh] w-[calc(100%_-_1rem)] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Kayıt Talebi</DialogTitle>
            <DialogDescription>
              Talebiniz yetkiliye iletilir. Bu işlem otomatik hesap veya yetki
              oluşturmaz.
            </DialogDescription>
          </DialogHeader>
          {sent ? (
            <p
              role="status"
              className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-900"
            >
              Talebiniz alındı. Yetkili incelemesinden sonra e-posta adresiniz
              üzerinden sizinle iletişim kurulabilir.
            </p>
          ) : (
            <form
              className="grid gap-3"
              onSubmit={async (e) => {
                e.preventDefault();
                if (lock.current) return;
                lock.current = true;
                setBusy(true);
                setError("");
                try {
                  const clean = validateRegistrationInput(value);
                  const response = await fetch("/api/registration-requests", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ ...clean, website: value.website }),
                  });
                  const result = await response.json().catch(() => null);
                  if (!response.ok || !result?.ok)
                    throw new Error(
                      result?.error || "Kayıt talebi gönderilemedi.",
                    );
                  setSent(true);
                } catch (error) {
                  setError(
                    error instanceof Error
                      ? error.message
                      : "Talep gönderilemedi.",
                  );
                } finally {
                  lock.current = false;
                  setBusy(false);
                }
              }}
            >
              {[
                ["name", "Ad Soyad", 150],
                ["email", "E-posta Adresi", 254],
                ["department", "Birim / Departman", 120],
                ["job", "Görev", 120],
              ].map(([key, label, max]) => (
                <label className="grid gap-1 text-sm" key={String(key)}>
                  {label}
                  <Input
                    type={key === "email" ? "email" : "text"}
                    required={key === "name" || key === "email"}
                    maxLength={Number(max)}
                    value={value[key as keyof typeof value]}
                    onChange={(e) =>
                      setValue({ ...value, [key]: e.target.value })
                    }
                  />
                </label>
              ))}
              <label className="grid gap-1 text-sm">
                Açıklama
                <Textarea
                  rows={2}
                  maxLength={1000}
                  value={value.note}
                  onChange={(e) => setValue({ ...value, note: e.target.value })}
                />
              </label>
              <input
                name="website"
                aria-hidden="true"
                tabIndex={-1}
                autoComplete="off"
                className="hidden"
                value={value.website}
                onChange={(e) =>
                  setValue({ ...value, website: e.target.value })
                }
              />
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <Button disabled={busy} type="submit">
                {busy ? "Gönderiliyor…" : "Talebi Gönder"}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
