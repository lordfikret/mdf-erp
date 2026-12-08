"use client";

import * as React from "react";
import { Lock, Search, ShieldAlert, Unlock } from "lucide-react";
import { getAllManageablePages } from "@/components/main-nav";
import { saveDisabledPages, useDisabledPages } from "@/lib/page-access";
import { useStore } from "@/lib/store";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export function AdminPageAccessPanel() {
  const { currentUser } = useStore();
  const { toast } = useToast();
  const { disabledPages } = useDisabledPages();
  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState<"all" | "active" | "disabled">("all");
  const [savingHref, setSavingHref] = React.useState<string | null>(null);

  const allPages = React.useMemo(() => getAllManageablePages(), []);
  const disabledSet = React.useMemo(() => new Set(disabledPages), [disabledPages]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr");
    return allPages.filter((page) => {
      const isDisabled = disabledSet.has(page.href);
      if (filter === "active" && isDisabled) return false;
      if (filter === "disabled" && !isDisabled) return false;
      if (!q) return true;
      return `${page.name} ${page.group} ${page.href}`.toLocaleLowerCase("tr").includes(q);
    });
  }, [allPages, disabledSet, filter, search]);

  const grouped = React.useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const page of filtered) {
      const list = map.get(page.group) || [];
      list.push(page);
      map.set(page.group, list);
    }
    return [...map.entries()];
  }, [filtered]);

  const togglePage = async (href: string, enable: boolean) => {
    if (!currentUser || currentUser.role !== "Admin" || savingHref) return;
    setSavingHref(href);
    try {
      const next = enable
        ? disabledPages.filter((item) => item !== href)
        : [...disabledPages, href];
      await saveDisabledPages(next, currentUser.name || currentUser.email || currentUser.id);
      const target = allPages.find((p) => p.href === href);
      toast({
        title: enable ? "Sayfa aktif edildi" : "Sayfa kapatıldı",
        description: enable
          ? `${target?.name || href} tekrar erişime açıldı.`
          : `${target?.name || href} kapatıldı; artık hiç kimse bu sayfaya ulaşamayacak.`,
      });
    } catch {
      toast({
        title: "Kaydedilemedi",
        description: "Sayfa durumu güncellenirken hata oluştu.",
        variant: "destructive",
      });
    } finally {
      setSavingHref(null);
    }
  };

  if (currentUser?.role !== "Admin") return null;

  const activeCount = allPages.length - disabledPages.filter((h) => allPages.some((p) => p.href === h)).length;
  const disabledCount = allPages.length - activeCount;

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-primary" />
              Sayfa Aktif / Pasif Merkezi
            </CardTitle>
            <CardDescription className="mt-1">
              Yalnızca Admin görebilir. Kapattığınız bir sayfa menüden ve kısayollardan gizlenir, doğrudan linkle de kimse ulaşamaz. Yetki Yönetimi sayfası güvenlik gereği kapatılamaz.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
              {activeCount} Aktif
            </Badge>
            <Badge variant="outline" className="border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-400">
              {disabledCount} Kapalı
            </Badge>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Sayfa adı veya yol ara..."
              className="pl-9"
            />
          </div>
          <div className="inline-flex w-fit rounded-lg border bg-muted/40 p-1">
            {([
              ["all", "Tümü"],
              ["active", "Aktif"],
              ["disabled", "Kapalı"],
            ] as const).map(([key, label]) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setFilter(key)}
                className={cn("h-7 px-3 text-xs", filter === key && "bg-background shadow-sm")}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {!grouped.length ? (
          <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            Arama veya filtreye uyan sayfa bulunamadı.
          </p>
        ) : (
          grouped.map(([group, pages]) => (
            <div key={group} className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {group}
              </h3>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {pages.map((page) => {
                  const isDisabled = disabledSet.has(page.href);
                  const busy = savingHref === page.href;
                  return (
                    <div
                      key={page.href}
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors",
                        isDisabled
                          ? "border-rose-200 bg-rose-50/50 dark:border-rose-900/50 dark:bg-rose-950/20"
                          : "bg-card hover:bg-muted/30",
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {isDisabled ? (
                            <Lock className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                          ) : (
                            <Unlock className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          )}
                          <p className="truncate text-sm font-medium">{page.name}</p>
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                          {page.href}
                        </p>
                      </div>
                      <Switch
                        checked={!isDisabled}
                        disabled={busy}
                        aria-label={`${page.name} sayfasını ${isDisabled ? "aktif et" : "kapat"}`}
                        onCheckedChange={(checked) => void togglePage(page.href, checked)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
