
"use client";

import * as React from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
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
import { DashboardShortcuts } from "@/components/dashboard-shortcuts";
import { TaskNotificationBell } from '@/components/task-notification-bell';
import { useStore } from "@/lib/store";
import { Loader2 } from "lucide-react";
import { GlobalDataLoader } from "@/components/global-data-loader";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { FirebaseErrorListener } from "@/components/FirebaseErrorListener";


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
  const pathname = usePathname();

  React.useEffect(() => {
    if (!isLoading && !loggedInUserEmail) {
      const query = window.location.search.replace(/^\?/, '');
      const returnTo = `${pathname}${query ? `?${query}` : ''}`;
      router.replace(`/?returnTo=${encodeURIComponent(returnTo)}`);
    }
  }, [loggedInUserEmail, isLoading, pathname, router]);

  if (isLoading || !currentUser) {
    return (
      <div className="flex flex-col h-screen w-full items-center justify-center gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground animate-pulse">Veriler yükleniyor, lütfen bekleyin...</p>
        {!isLoading && !currentUser && loggedInUserEmail && (
          <div className="text-center space-y-2 mt-4 max-w-md px-4">
            <p className="text-sm text-red-500 font-medium">Kullanıcı profiliniz yüklenemedi. Lütfen yetkilerinizi kontrol edin veya tekrar giriş yapın.</p>
            <button 
              onClick={() => window.location.href = '/'}
              className="text-xs text-blue-600 hover:underline"
            >
              Giriş sayfasına dön
            </button>
          </div>
        )}
      </div>
    );
  }


  return (
    <SidebarProvider>
      <GlobalDataLoader />
      <Sidebar>{sidebarContent}</Sidebar>
      <SidebarInset>
        <FirebaseErrorListener />
        <header className="sticky top-0 z-10 w-full bg-background/95 backdrop-blur-sm">
          <div className="flex flex-wrap items-center gap-y-2 border-b p-4 sm:flex-nowrap">
            <SidebarTrigger />
            <div className="flex-1" />
            {pathname === '/dashboard' && <div className="order-last w-full min-w-0 sm:order-none sm:mr-3 sm:w-auto">
              <DashboardShortcuts key={currentUser.id} />
            </div>}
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
                        "bg-gray-200 text-gray-800 border-gray-400 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-500": currentUser.role === 'Operatör',
                    })}>
                        {currentUser.role}
                    </Badge>
              </div>
              <ThemeToggle />
              <UserNav />
              <TaskNotificationBell />
            </div>
          </div>
        </header>
        <main className={cn("flex-1", pathname === '/yoklama' ? 'p-0' : ['/mesailer', '/mesailerim'].includes(pathname) ? 'p-2 md:p-3' : 'p-4 md:p-8')}>{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
