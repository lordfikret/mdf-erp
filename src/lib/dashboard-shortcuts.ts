export const DASHBOARD_SHORTCUT_SLOTS = 8

export function dashboardShortcutSlots(value: unknown, allowed: ReadonlySet<string>) {
  const seen = new Set<string>()
  return Array.from({ length: DASHBOARD_SHORTCUT_SLOTS }, (_, index) => {
    const href = Array.isArray(value) ? value[index] : undefined
    if (typeof href !== 'string' || !allowed.has(href) || seen.has(href)) return ''
    seen.add(href)
    return href
  })
}
