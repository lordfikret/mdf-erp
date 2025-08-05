"use client"

import * as React from "react"
import { useStore } from "@/lib/store"

// This component is responsible for triggering all the initial data fetches.
// It should be placed in a layout component that wraps all pages
// requiring this global data. It renders nothing to the DOM.

export function GlobalDataLoader() {
  const {
    fetchMachines,
    fetchMalfunctions,
    fetchDowntimes,
    fetchWorkOrders,
    fetchShipments,
    fetchUsers,
    fetchRoles,
    fetchDepartments,
    fetchHats,
    fetchCategories,
    fetchAnnouncements,
    fetchRecentProductionEntries,
    fetchCupShipments,
    fetchKovanPresLogs,
    fetchCupLogs,
    fetchOrsLogs,
    fetchLeadcoreLogs,
    fetchFmjPresLogs,
  } = useStore()

  React.useEffect(() => {
    // Fire-and-forget all fetch actions.
    // The store prevents re-fetching if data is already loaded.
    fetchMachines()
    fetchMalfunctions()
    fetchDowntimes()
    fetchWorkOrders()
    fetchShipments()
    fetchUsers()
    fetchRoles()
    fetchDepartments()
    fetchHats()
    fetchCategories()
    fetchAnnouncements()
    fetchCupShipments()
    fetchRecentProductionEntries({})
    fetchKovanPresLogs()
    fetchCupLogs()
    fetchOrsLogs()
    fetchLeadcoreLogs()
    fetchFmjPresLogs()
  }, [
    fetchMachines,
    fetchMalfunctions,
    fetchDowntimes,
    fetchWorkOrders,
    fetchShipments,
    fetchUsers,
    fetchRoles,
    fetchDepartments,
    fetchHats,
    fetchCategories,
    fetchAnnouncements,
    fetchCupShipments,
    fetchRecentProductionEntries,
    fetchKovanPresLogs,
    fetchCupLogs,
    fetchOrsLogs,
    fetchLeadcoreLogs,
    fetchFmjPresLogs,
  ])

  return null // This component does not render anything.
}
