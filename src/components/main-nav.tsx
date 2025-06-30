"use client";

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
import { Button } from "@/components/ui/button";

const links = [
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
    <nav className={cn("flex flex-col gap-2", className)}>
      {links.map((link) => {
        const isActive = pathname.startsWith(link.href) && (link.href !== "/dashboard" || pathname === "/dashboard");
        return (
          <Button
            key={link.name}
            variant={isActive ? "secondary" : "ghost"}
            className="justify-start"
            asChild
          >
            <Link href={link.href}>
              <link.icon className="mr-2 h-4 w-4" />
              {link.name}
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}
