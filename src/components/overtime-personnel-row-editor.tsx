"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { OvertimePerson } from "@/lib/overtime";

export function OvertimePersonnelRowEditor({
  person,
  busy,
  save,
  cancel,
}: {
  person: OvertimePerson;
  busy: boolean;
  save: (person: OvertimePerson, expected?: OvertimePerson) => Promise<void>;
  cancel: () => void;
}) {
  const [draft, setDraft] = React.useState({ ...person });
  const [error, setError] = React.useState("");
  const locked = React.useRef(false);
  return (
    <form
      aria-label={`${person.name} satırını düzenle`}
      className="grid gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 sm:grid-cols-2 xl:grid-cols-5"
      onSubmit={async (event) => {
        event.preventDefault();
        if (locked.current || busy) return;
        locked.current = true;
        setError("");
        try {
          await save(
            {
              ...person,
              name: draft.name.trim(),
              department: draft.department.trim(),
              section: (draft.section || '').trim(),
              job: (draft.job || "").trim(),
            },
            person,
          );
          cancel();
        } catch (error) {
          setError(
            error instanceof Error ? error.message : "Personel kaydedilemedi.",
          );
        } finally {
          locked.current = false;
        }
      }}
    >
      <label className="grid gap-1 text-xs font-medium">
        Ad Soyad
        <Input
          required
          maxLength={150}
          disabled={busy}
          value={draft.name}
          onChange={(event) =>
            setDraft((old) => ({ ...old, name: event.target.value }))
          }
        />
      </label>
      <label className="grid gap-1 text-xs font-medium">
        Hat/Departman
        <Input
          maxLength={120}
          disabled={busy}
          value={draft.department}
          onChange={(event) =>
            setDraft((old) => ({ ...old, department: event.target.value }))
          }
        />
      </label>
      <label className="grid gap-1 text-xs font-medium">
        Kısım
        <Input maxLength={120} disabled={busy} value={draft.section || ''} onChange={event => setDraft(old => ({ ...old, section: event.target.value }))} />
      </label>
      <label className="grid gap-1 text-xs font-medium">
        Görev
        <Input
          maxLength={120}
          disabled={busy}
          value={draft.job || ""}
          onChange={(event) =>
            setDraft((old) => ({ ...old, job: event.target.value }))
          }
        />
      </label>
      <div className="flex items-end gap-2">
        <Button type="submit" size="sm" disabled={busy}>
          Kaydet
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={cancel}
        >
          Vazgeç
        </Button>
      </div>
      {error && (
        <p
          role="alert"
          className="text-sm text-destructive sm:col-span-2 xl:col-span-4"
        >
          {error}
        </p>
      )}
    </form>
  );
}
