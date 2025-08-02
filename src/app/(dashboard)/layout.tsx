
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
    <SidebarHeader className="flex items-center justify-center p-4 border-b h-[65px]">
      <Image
        src="https://images.crunchbase.com/image/upload/c_pad,h_256,w_256,f_auto,q_auto:eco,dpr_1/54a422821e1b446994fa413bb11a79ac"
        data-ai-hint="logo"
        alt="Medefence Logo"
        width={52}
        height={52}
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
                  <p className="text-xs text-muted-foreground">{currentUser.role}</p>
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
