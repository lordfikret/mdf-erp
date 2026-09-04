"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { useStore } from "@/lib/store"

// This component is responsible for triggering all the initial data fetches.
// It should be placed in a layout component that wraps all pages
// requiring this global data. It renders nothing to the DOM.

export function GlobalDataLoader() {
  const pathname = usePathname()
  const {
    fetchAnnouncements,
    fetchCupShipments
  } = useStore()

  const isQrFlow = pathname === '/cup-ors-sevkiyat/qr-tara'
    || pathname.startsWith('/cup-ors-sevkiyat/qr/')
    || pathname.startsWith('/shipments/pallet/')

  React.useEffect(() => {
    // QR and camera screens only need their token/document. They must not
    // wait for dashboard data or start badge listeners.
    if (isQrFlow) return

    // Sidebar badges are non-critical. Defer them until the first paint so
    // the dashboard and data-entry screens become interactive first.
    let cancelled = false
    const loadBadges = () => {
      if (cancelled) return
      void fetchAnnouncements()
      void fetchCupShipments()
    }

    let idleCallback: number | undefined
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      idleCallback = window.requestIdleCallback(loadBadges, { timeout: 1500 })
    } else {
      timeoutId = setTimeout(loadBadges, 900)
    }

    return () => {
      cancelled = true
      if (idleCallback !== undefined && typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleCallback)
      }
      if (timeoutId !== undefined) clearTimeout(timeoutId)
    }
  }, [
    fetchAnnouncements,
    fetchCupShipments,
    isQrFlow,
  ])

  return null
}
