
"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { MainNav } from "@/components/main-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarProvider,
  SidebarTrigger,
  SidebarInset,
} from "@/components/ui/sidebar";
import { UserNav } from "@/components/user-nav";
import { useStore } from "@/lib/store";
import { Loader2 } from "lucide-react";
import { GlobalDataLoader } from "@/components/global-data-loader";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";


const sidebarContent = (
  <>
    <SidebarHeader className="flex items-center justify-center p-4 border-b h-[95px]">
      <Image
        src="https://images.crunchbase.com/image/upload/c_pad,h_256,w_256,f_auto,q_auto:eco,dpr_1/54a422821e1b446994fa413bb11a79ac"
        data-ai-hint="logo"
        alt="Medefence Logo"
        width={78}
        height={78}
        priority
      />
    </SidebarHeader>
    <SidebarContent>
      <MainNav className="p-4" />
    </SidebarContent>
  </>
);

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { loggedInUserEmail, currentUser, isLoading } = useStore();
  const router = useRouter();

  React.useEffect(() => {
    if (!isLoading && !loggedInUserEmail) {
      router.replace("/");
    }
  }, [loggedInUserEmail, isLoading, router]);

  if (isLoading || !currentUser) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }


  return (
    <SidebarProvider>
      <GlobalDataLoader />
      <Sidebar>{sidebarContent}</Sidebar>
      <SidebarInset>
        <header className="sticky top-0 z-10 w-full bg-background/95 backdrop-blur-sm">
          <div className="flex items-center p-4 border-b">
            <SidebarTrigger />
            <div className="flex-1" />
            <div className="flex items-center gap-4">
              <div className="text-right hidden sm:block">
                  <p className="font-semibold text-sm">Hoşgeldiniz, {currentUser.name}</p>
                   <Badge className={cn('mt-1', {
                        "bg-yellow-500 text-black hover:bg-yellow-400 border-yellow-600": currentUser.role === 'CEO',
                        "bg-purple-600 text-white hover:bg-purple-500 border-purple-700": currentUser.role === 'ÜRETİM DİREKTÖRÜ',
                        "bg-green-800 text-white hover:bg-green-700 border-green-900": currentUser.role === 'Admin',
                        "bg-blue-800 text-white hover:bg-blue-700 border-blue-900": currentUser.role === 'Yönetici',
                        "bg-teal-600 text-white hover:bg-teal-500 border-teal-700": currentUser.role === 'Mühendis',
                        "bg-gray-900 text-white hover:bg-gray-800 border-gray-950": currentUser.role === 'Usta',
                        "bg-rose-800 text-white hover:bg-rose-700 border-rose-900": currentUser.role === 'Kalite Kontrol Teknisyeni',
                        "bg-indigo-600 text-white hover:bg-indigo-500 border-indigo-700": currentUser.role === 'Kimyasal Üretim Kalite',
                        "bg-gray-200 text-gray-800 border-gray-400 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-500": currentUser.role === 'Operatör',
                    })}>
                        {currentUser.role}
                    </Badge>
              </div>
              <ThemeToggle />
              <UserNav />
            </div>
          </div>
        </header>
        <main className="p-4 md:p-8 flex-1">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
