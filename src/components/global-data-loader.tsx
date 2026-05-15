"use client"

import * as React from "react"
import { useStore } from "@/lib/store"
import { db } from "@/lib/firebase/config"
import { collection, getDocs, query, limit, writeBatch } from "firebase/firestore"
import { parseTurkishDate } from "@/lib/utils"

// This component is responsible for triggering all the initial data fetches.
// It should be placed in a layout component that wraps all pages
// requiring this global data. It renders nothing to the DOM.

export function GlobalDataLoader() {
  const {
    fetchMachines,
    fetchUsers,
    fetchRoles,
    fetchDepartments,
    fetchHats,
    fetchCategories,
    fetchAnnouncements,
    fetchMalfunctions,
    fetchDowntimes,
    fetchCupShipments
  } = useStore()

  React.useEffect(() => {
    // Only load essential data needed for the layout or sidebar status.
    // The store prevents re-fetching if data is already loaded.
    fetchMachines()
    fetchUsers()
    fetchRoles()
    fetchDepartments()
    fetchHats()
    fetchCategories()
    fetchAnnouncements()
    fetchMalfunctions() // Needed for machine status on layout
    fetchDowntimes()    // Needed for machine status on layout
    fetchCupShipments() // Needed for layout badges (sidebar)

    // TEMPORARY MIGRATION: Add queryTimestamp to old entries
    const runMigration = async () => {
        const flag = localStorage.getItem('migration_done_v4');
        if (flag === 'complete') return;
        
        console.log("Checking for data migration needs (v4)...");
        try {
            const batch = writeBatch(db);
            let count = 0;

            // 1. Production Entries Migration
            const prodRef = collection(db, 'productionEntries');
            const prodSnapshot = await getDocs(query(prodRef, limit(500)));
            
            prodSnapshot.docs.forEach(fireDoc => {
                const data = fireDoc.data();
                if (!data.queryTimestamp && data.timestamp) {
                    const date = parseTurkishDate(data.timestamp);
                    if (date && !isNaN(date.getTime())) {
                        batch.update(fireDoc.ref, { queryTimestamp: date.toISOString() });
                        count++;
                    }
                }
            });

            // 2. Cup Shipments Migration
            const shipRef = collection(db, 'cupShipments');
            const shipSnapshot = await getDocs(query(shipRef, limit(500)));
            
            shipSnapshot.docs.forEach(fireDoc => {
                const data = fireDoc.data();
                if (!data.queryTimestamp && data.submissionTimestamp) {
                    batch.update(fireDoc.ref, { queryTimestamp: data.submissionTimestamp });
                    count++;
                }
            });
            
            if (count > 0) {
                await batch.commit();
                console.log(`Migration: Updated ${count} total entries.`);
                setTimeout(runMigration, 5000); 
            } else {
                console.log("Migration: No more entries to update.");
                localStorage.setItem('migration_done_v4', 'complete');
            }
        } catch (e) {
            console.error("Migration error:", e);
        }
    };
    
    runMigration();
  }, [
    fetchMachines,
    fetchUsers,
    fetchRoles,
    fetchDepartments,
    fetchHats,
    fetchCategories,
    fetchAnnouncements,
    fetchMalfunctions,
    fetchDowntimes,
    fetchCupShipments
  ])

  return null
}
