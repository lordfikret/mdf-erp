
"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "@/lib/store";
import {
  LayoutDashboard,
  Cog,
  BarChart3,
  MessageSquare,
  Settings,
  ClipboardList,
  Wrench,
  ClipboardPlus,
  Megaphone,
  Truck,
  Tool,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton } from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";

const allLinks = [
  {
    name: "Gösterge Paneli",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    name: "Makineler",
    href: "/machines",
    icon: Cog,
  },
  {
    name: "İş Emirleri",
    href: "/work-orders",
    icon: ClipboardList,
  },
  {
    name: "Üretim Girişi",
    href: "/uretim-girisi",
    icon: ClipboardPlus,
  },
   {
    name: "Cup-Örs Sevkiyat",
    href: "/cup-ors-sevkiyat",
    icon: Truck,
  },
  {
    name: "Arıza Yönetimi",
    href: "/maintenance",
    icon: Wrench,
  },
  {
    name: "Duruş Bakım",
    href: "/durus-bakim",
    icon: Tool,
  },
  {
    name: "Raporlar",
    href: "/reports",
    icon: BarChart3,
  },
  {
    name: "Mesajlar",
    href: "/messages",
    icon: MessageSquare,
  },
  {
    name: "Duyurular",
    href: "/announcements",
    icon: Megaphone,
  },
  {
    name: "Ayarlar",
    href: "/settings",
    icon: Settings,
  },
];

export function MainNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const { unreadMessagesCount, unreadAnnouncementsCount } = useStore();

  return (
    <SidebarMenu className={cn("w-full", className)}>
      {allLinks.map((link) => {
        const isActive = pathname.startsWith(link.href) && (link.href !== "/dashboard" || pathname === "/dashboard");
        const isMessages = link.name === "Mesajlar";
        const isAnnouncements = link.name === "Duyurular";
        const messageBadge = isMessages && unreadMessagesCount > 0;
        const announcementBadge = isAnnouncements && unreadAnnouncementsCount > 0;
        
        // This is the fix: assign the component to a capitalized variable.
        const Icon = link.icon;
        
        // Defensive check: If for any reason the icon component is not available,
        // skip rendering this menu item to prevent the app from crashing.
        if (!Icon) {
          return null;
        }

        return (
          <SidebarMenuItem key={link.name}>
            <SidebarMenuButton asChild isActive={isActive}>
              <Link href={link.href} className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2">
                  <Icon />
                  <span>{link.name}</span>
                </div>
                {messageBadge && (
                  <Badge className="h-5 w-5 p-0 flex items-center justify-center rounded-full">
                    {unreadMessagesCount}
                  </Badge>
                )}
                {announcementBadge && (
                   <Badge className="h-5 w-5 p-0 flex items-center justify-center rounded-full">
                    {unreadAnnouncementsCount}
                  </Badge>
                )}
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

    