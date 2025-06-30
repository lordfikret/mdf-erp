"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
  Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore, type PermissionKey } from "@/lib/store";
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton } from "@/components/ui/sidebar";

const allLinks = [
  {
    name: "Gösterge Paneli",
    href: "/dashboard",
    icon: LayoutDashboard,
    permission: "view_dashboard" as PermissionKey,
  },
  {
    name: "Makineler",
    href: "/machines",
    icon: Cog,
    permission: "view_machines" as PermissionKey,
  },
  {
    name: "İş Emirleri",
    href: "/work-orders",
    icon: ClipboardList,
    permission: "view_work_orders" as PermissionKey,
  },
  {
    name: "Üretim Girişi",
    href: "/uretim-girisi",
    icon: ClipboardPlus,
    permission: "view_uretim_girisi" as PermissionKey,
  },
  {
    name: "Arıza Yönetimi",
    href: "/maintenance",
    icon: Wrench,
    permission: "view_maintenance" as PermissionKey,
  },
  {
    name: "Raporlar",
    href: "/reports",
    icon: BarChart3,
    permission: "view_reports" as PermissionKey,
  },
  {
    name: "Mesajlar",
    href: "/messages",
    icon: MessageSquare,
    permission: "view_messages" as PermissionKey,
  },
  {
    name: "Duyurular",
    href: "/announcements",
    icon: Megaphone,
    permission: "view_announcements" as PermissionKey,
  },
  {
    name: "Yetkiler",
    href: "/permissions",
    icon: Shield,
    permission: "view_permissions" as PermissionKey,
  },
  {
    name: "Ayarlar",
    href: "/settings",
    icon: Settings,
    permission: "view_settings" as PermissionKey,
  },
];

export function MainNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const currentUserPermissions = useStore(state => state.currentUserPermissions);

  const visibleLinks = React.useMemo(() => {
    if (!currentUserPermissions) return [];
    return allLinks.filter(link => currentUserPermissions[link.permission]);
  }, [currentUserPermissions]);

  return (
    <SidebarMenu className={cn("w-full", className)}>
      {visibleLinks.map((link) => {
        const isActive = pathname.startsWith(link.href) && (link.href !== "/dashboard" || pathname === "/dashboard");
        return (
          <SidebarMenuItem key={link.name}>
            <SidebarMenuButton asChild isActive={isActive}>
              <Link href={link.href}>
                <link.icon />
                <span>{link.name}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}
