"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { useStore } from "@/lib/store"
import { db } from "@/lib/firebase/config"
import { collection, getDocs, limit, query, writeBatch } from "firebase/firestore"
import { parseTurkishDate } from "@/lib/utils"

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
    const runLegacyMigration = async () => {
      if (cancelled) return
      if (localStorage.getItem('migration_done_v4') === 'complete') return

      try {
        const batch = writeBatch(db)
        let count = 0

        const productionSnapshot = await getDocs(query(collection(db, 'productionEntries'), limit(500)))
        productionSnapshot.docs.forEach(fireDoc => {
          const data = fireDoc.data()
          if (!data.queryTimestamp && data.timestamp) {
            const date = parseTurkishDate(data.timestamp)
            if (date && !Number.isNaN(date.getTime())) {
              batch.update(fireDoc.ref, { queryTimestamp: date.toISOString() })
              count++
            }
          }
        })

        const shipmentSnapshot = await getDocs(query(collection(db, 'cupShipments'), limit(500)))
        shipmentSnapshot.docs.forEach(fireDoc => {
          const data = fireDoc.data()
          if (!data.queryTimestamp && data.submissionTimestamp) {
            batch.update(fireDoc.ref, { queryTimestamp: data.submissionTimestamp })
            count++
          }
        })

        if (count > 0) {
          await batch.commit()
          if (!cancelled) setTimeout(() => void runLegacyMigration(), 5000)
        } else {
          localStorage.setItem('migration_done_v4', 'complete')
        }
      } catch (error) {
        console.error('Arka plan veri uyumluluk kontrolü başarısız:', error)
      }
    }

    const loadBadges = () => {
      if (cancelled) return
      void fetchAnnouncements()
      void fetchCupShipments()
      setTimeout(() => void runLegacyMigration(), 4000)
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
