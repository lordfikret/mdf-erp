"use client";

import * as React from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase/config";

export const PROTECTED_PAGE_HREFS = new Set<string>(["/permissions"]);

export function normalizePageHref(href: string): string {
  const trimmed = href.trim();
  if (!trimmed) return "";
  return trimmed.length > 1 && trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
}

export function isPagePathDisabled(pathname: string | null | undefined, disabledPages: readonly string[]): boolean {
  if (!pathname || !disabledPages.length) return false;
  const current = normalizePageHref(pathname);
  if (PROTECTED_PAGE_HREFS.has(current)) return false;
  return disabledPages.some((raw) => {
    const href = normalizePageHref(raw);
    if (!href || PROTECTED_PAGE_HREFS.has(href)) return false;
    return current === href || current.startsWith(`${href}/`);
  });
}

let cachedDisabledPages: string[] = [];

export function useDisabledPages(): { disabledPages: string[]; loaded: boolean } {
  const [disabledPages, setDisabledPages] = React.useState<string[]>(cachedDisabledPages);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    const ref = doc(db, "systemSettings", "pageAccess");
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        const raw = snap.exists() ? snap.data()?.disabledPages : [];
        const next = Array.isArray(raw)
          ? raw
              .filter((item): item is string => typeof item === "string" && item.startsWith("/"))
              .map(normalizePageHref)
              .filter((href) => Boolean(href) && !PROTECTED_PAGE_HREFS.has(href))
          : [];
        cachedDisabledPages = next;
        setDisabledPages(next);
        setLoaded(true);
      },
      () => {
        setLoaded(true);
      },
    );
    return () => unsubscribe();
  }, []);

  return { disabledPages, loaded };
}

export async function saveDisabledPages(disabledPages: string[], updatedBy: string): Promise<void> {
  const cleaned = Array.from(
    new Set(
      disabledPages
        .map(normalizePageHref)
        .filter((href) => Boolean(href) && href.startsWith("/") && !PROTECTED_PAGE_HREFS.has(href)),
    ),
  ).sort();
  await setDoc(
    doc(db, "systemSettings", "pageAccess"),
    {
      disabledPages: cleaned,
      updatedAt: new Date().toISOString(),
      updatedBy,
    },
    { merge: true },
  );
}
