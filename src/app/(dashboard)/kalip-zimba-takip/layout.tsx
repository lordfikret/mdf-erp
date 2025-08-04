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
    { name: "Kovan Pres Zımba Takip", href: "/kalip-zimba-takip/kovan-pres" },
    { name: "Cup Örs Zımba Takip", href: "/kalip-zimba-takip/cup-ors" },
  ]

  const activeTab = tabs.find(tab => pathname.startsWith(tab.href))?.href || tabs[0].href;

  return (
    <div className="flex flex-col gap-8">
        <div>
            <h1 className="text-3xl font-bold">Kalıp / Zımba Takip</h1>
            <p className="text-muted-foreground">
                Üretim hatlarına göre kalıp ve zımbaların yaşam döngüsünü takip edin ve raporlayın.
            </p>
        </div>
        <Tabs value={activeTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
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
