'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Pencil, Plus } from 'lucide-react'
import { availableDashboardShortcuts } from '@/components/main-nav'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { dashboardShortcutSlots } from '@/lib/dashboard-shortcuts'
import { isPagePathDisabled, useDisabledPages } from '@/lib/page-access'
import { useStore } from '@/lib/store'
import { useToast } from '@/hooks/use-toast'

export function DashboardShortcuts() {
  const { currentUser, hasPermission, saveDashboardShortcuts } = useStore()
  const { toast } = useToast()
  const pathname = usePathname()
  const { disabledPages } = useDisabledPages()
  const options = useMemo(
    () => availableDashboardShortcuts(hasPermission).filter(option => !isPagePathDisabled(option.href, disabledPages)),
    [hasPermission, disabledPages],
  )
  const byHref = useMemo(() => new Map(options.map(option => [option.href, option])), [options])
  const allowed = useMemo(() => new Set(byHref.keys()), [byHref])
  const slots = dashboardShortcutSlots(currentUser?.dashboardShortcuts, allowed)
  const [draft, setDraft] = useState<string[] | null>(null)
  const [saving, setSaving] = useState(false)

  async function save() {
    if (!draft || saving) return
    setSaving(true)
    try {
      await saveDashboardShortcuts(dashboardShortcutSlots(draft, allowed))
      setDraft(null)
      toast({ title: 'Kısayollar kaydedildi' })
    } catch {
      toast({ title: 'Kısayollar kaydedilemedi', description: 'Bağlantınızı kontrol edip tekrar deneyin.', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  if (!options.length) return null

  const visibleSlots = slots
    .map((href, index) => ({ href, index, option: byHref.get(href) }))
    .filter(slot => slot.index < 4 || Boolean(slot.option))

  return (
    <>
      <nav aria-label="Kişisel kısayollar" className="flex w-full min-w-0 flex-wrap items-center gap-1 sm:w-auto">
        {visibleSlots.map(({ href, index, option }) => {
          if (!option) {
            return <Button key={index} type="button" size="sm" variant="outline" className="min-h-10 min-w-10 flex-1 border-dashed sm:h-9 sm:min-h-0 sm:w-9 sm:flex-none sm:px-0"
              title={`${index + 1}. kısayolu ekle`} aria-label={`${index + 1}. kısayolu ekle`} onClick={() => setDraft(slots)}>
              <Plus className="h-4 w-4" />
            </Button>
          }
          const Icon = option.icon
          const active = pathname === href
          return <Button key={index} asChild variant={active ? 'secondary' : 'outline'} size="sm" className="min-h-10 min-w-0 flex-1 flex-col gap-0.5 px-2 py-1 sm:h-9 sm:min-h-0 sm:flex-none sm:flex-row sm:gap-1.5">
            <Link
              href={href}
              prefetch={false}
              title={active ? `${option.name} (yenile)` : option.name}
              aria-label={option.name}
              aria-current={active ? 'page' : undefined}
              onClick={event => {
                if (!active) return
                event.preventDefault()
                window.location.reload()
              }}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="max-w-full truncate text-[10px] sm:hidden xl:inline xl:max-w-24 xl:text-xs">{option.name}</span>
            </Link>
          </Button>
        })}
        <Button type="button" size="sm" variant="ghost" className="px-2" title="Kısayolları düzenle" aria-label="Kısayolları düzenle" onClick={() => setDraft(slots)}>
          <Pencil className="h-4 w-4" />
        </Button>
      </nav>
      <Dialog open={draft !== null} onOpenChange={open => { if (!open && !saving) setDraft(null) }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Kişisel kısayollar</DialogTitle>
            <DialogDescription>En fazla sekiz sayfa seçebilirsin. Boş bıraktığın ek kısayollar üst çubukta görünmez.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            {draft?.map((href, index) => (
              <div key={index} className="grid gap-1.5">
                <Label htmlFor={`dashboard-shortcut-${index}`}>{index + 1}. Kısayol</Label>
                <select id={`dashboard-shortcut-${index}`} value={allowed.has(href) ? href : ''} disabled={saving}
                  className="min-h-11 w-full min-w-0 rounded-md border bg-background px-3 text-base sm:text-sm"
                  onChange={event => {
                    const next = event.target.value
                    setDraft(previous => previous?.map((value, slot) => slot === index ? next : value) ?? null)
                  }}>
                  <option value="">Boş bırak</option>
                  {options.map(option => <option key={option.href} value={option.href} disabled={draft.some((value, slot) => slot !== index && value === option.href)}>{option.name}</option>)}
                </select>
              </div>
            ))}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => setDraft(null)}>Vazgeç</Button>
            <Button type="button" disabled={saving} onClick={() => void save()}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
