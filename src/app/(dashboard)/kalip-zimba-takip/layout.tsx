"use client"

import { usePathname } from "next/navigation"
import Link from "next/link"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

export default function KalipZimbaLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname()

  const tabs = [
    { name: "Örs Kalıp/Zımba Takip", href: "/kalip-zimba-takip/ors" },
    { name: "Cup Kalıp/Zımba Takip", href: "/kalip-zimba-takip/cup" },
    { name: "Leadcore Kalıp/Zımba Takip", href: "/kalip-zimba-takip/leadcore" },
    { name: "FMJ Pres Kalıp/Zımba Takip", href: "/kalip-zimba-takip/fmj-pres" },
    { name: "Kovan Pres Kalıp/Zımba Takip", href: "/kalip-zimba-takip/kovan-pres" },
    { name: "Parça Tanımlama", href: "/kalip-zimba-takip/parca-tanimlama" },
  ]

  const activeTab = tabs.find(tab => pathname.startsWith(tab.href))?.href || tabs[0].href;

  return (
    <div className="flex flex-col gap-8">
        <div>
            <h1 className="text-3xl font-bold">Kalıp / Zımba Takip</h1>
            <p className="text-muted-foreground">
                Üretim hatlarına göre kalıp ve zımbaların ömür döngüsünü takip edin ve raporlayın.
            </p>
        </div>
        <Tabs value={activeTab} className="w-full">
            <TabsList className="grid w-full grid-cols-6">
                 {tabs.map(tab => (
                    <TabsTrigger key={tab.href} value={tab.href} asChild>
                         <Link href={tab.href}>{tab.name}</Link>
                    </TabsTrigger>
                ))}
            </TabsList>
            <div className="mt-4">{children}</div>
        </Tabs>
    </div>
  )
}
