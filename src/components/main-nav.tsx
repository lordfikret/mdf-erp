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
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton } from "@/components/ui/sidebar";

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
    name: "Arıza Yönetimi",
    href: "/maintenance",
    icon: Wrench,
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

  return (
    <SidebarMenu className={cn("w-full", className)}>
      {allLinks.map((link) => {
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
