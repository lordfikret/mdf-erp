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
  UserCog,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton } from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { type Permission } from "@/lib/permissions";

type NavLink = {
  name: string;
  href: string;
  icon: React.ElementType;
  permission: Permission;
  badge?: 'messages' | 'announcements';
};

const allLinks: NavLink[] = [
  {
    name: "Gösterge Paneli",
    href: "/dashboard",
    icon: LayoutDashboard,
    permission: 'view_dashboard',
  },
  {
    name: "Makineler",
    href: "/machines",
    icon: Cog,
    permission: 'view_machines',
  },
  {
    name: "İş Emirleri",
    href: "/work-orders",
    icon: ClipboardList,
    permission: 'view_work_orders',
  },
  {
    name: "Üretim Girişi",
    href: "/uretim-girisi",
    icon: ClipboardPlus,
    permission: 'view_production_entries',
  },
   {
    name: "Cup-Örs Sevkiyat",
    href: "/cup-ors-sevkiyat",
    icon: Truck,
    permission: 'view_shipments',
  },
  {
    name: "Arıza Yönetimi",
    href: "/maintenance",
    icon: Wrench,
    permission: 'view_maintenance',
  },
  {
    name: "Duruş Bakım",
    href: "/durus-bakim",
    icon: Tool,
    permission: 'view_downtime',
  },
  {
    name: "Raporlar",
    href: "/reports",
    icon: BarChart3,
    permission: 'view_reports',
  },
  {
    name: "Mesajlar",
    href: "/messages",
    icon: MessageSquare,
    permission: 'view_messages',
    badge: 'messages',
  },
  {
    name: "Duyurular",
    href: "/announcements",
    icon: Megaphone,
    permission: 'view_announcements',
    badge: 'announcements',
  },
  {
    name: "Yetkiler",
    href: "/permissions",
    icon: UserCog,
    permission: 'view_permissions',
  },
  {
    name: "Ayarlar",
    href: "/settings",
    icon: Settings,
    permission: 'view_settings',
  },
];

export function MainNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const { unreadMessagesCount, unreadAnnouncementsCount, hasPermission } = useStore();

  return (
    <SidebarMenu className={cn("w-full", className)}>
      {allLinks.map((link) => {
        if (!hasPermission(link.permission)) {
          return null;
        }

        const isActive = pathname.startsWith(link.href) && (link.href !== "/dashboard" || pathname === "/dashboard");
        
        let badgeCount: number = 0;
        if (link.badge === 'messages') {
          badgeCount = unreadMessagesCount;
        } else if (link.badge === 'announcements') {
          badgeCount = unreadAnnouncementsCount;
        }

        const Icon = link.icon;
        
        // This is a defensive check to prevent the app from crashing if an icon
        // is somehow undefined. This can happen due to build/bundling issues.
        if (!Icon) {
          // Log an error for debugging, but don't crash the app.
          console.error(`Icon for navigation link "${link.name}" is missing or undefined.`);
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
                {badgeCount > 0 && (
                  <Badge className="h-5 w-5 p-0 flex items-center justify-center rounded-full">
                    {badgeCount}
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
