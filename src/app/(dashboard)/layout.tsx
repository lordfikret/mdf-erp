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
  SidebarInset,
  SidebarProvider,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { UserNav } from "@/components/user-nav";
import { useStore } from "@/lib/store";
import { Loader2 } from "lucide-react";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { loggedInUserEmail, currentUser, isLoading, currentUserPermissions } = useStore();
  const router = useRouter();

  React.useEffect(() => {
    // When loading is finished, if there's no email, redirect.
    if (!isLoading && !loggedInUserEmail) {
      router.replace("/");
    }
  }, [loggedInUserEmail, isLoading, router]);

  // The main loading condition. Keep showing the skeleton if:
  // 1. The initial data load is in progress (isLoading).
  // 2. Or, we have a logged-in user but their specific permissions haven't been calculated yet.
  const isStillLoading = isLoading || (loggedInUserEmail && !currentUserPermissions);


  if (isStillLoading) {
    // Show a loading skeleton for the whole page while we fetch data from Firestore.
    return (
      <div className="flex min-h-screen">
        <div className="hidden md:flex flex-col w-64 border-r bg-muted/30">
          <div className="flex items-center justify-center p-4 border-b h-[65px]">
            <Skeleton className="h-8 w-3/4" />
          </div>
          <div className="p-4 space-y-1">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        </div>
        <div className="flex-1">
           <header className="sticky top-0 z-10 w-full">
                <div className="flex items-center p-4 border-b h-16">
                    <div className="flex-1"></div>
                    <div className="flex items-center gap-4">
                        <Skeleton className="h-8 w-8 rounded-full" />
                        <Skeleton className="h-8 w-8 rounded-full" />
                    </div>
                </div>
            </header>
            <main className="p-4 md:p-8">
                <Skeleton className="h-10 w-1/3 mb-8" />
                <Skeleton className="h-96 w-full" />
            </main>
        </div>
      </div>
    );
  }
  
  // If loading is done, but we still don't have a user, it's a transitional state.
  // The useEffect above will handle redirection. We show a minimal loader
  // to prevent a flash of content or an error.
  if (!currentUser) {
    return (
        <div className="flex h-screen w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="flex items-center justify-center p-4 border-b h-[65px]">
          <Image
            src="https://placehold.co/150x35.png"
            data-ai-hint="logo"
            alt="Medefence Logo"
            width={150}
            height={35}
            priority
          />
        </SidebarHeader>
        <SidebarContent>
          <MainNav className="p-4" />
        </SidebarContent>
      </Sidebar>
      <SidebarInset>
        <header className="sticky top-0 z-10 w-full bg-background/95 backdrop-blur-sm">
          <div className="flex items-center p-4 border-b">
            <div className="flex-1">
              {/* Mobile nav trigger can be added here if needed */}
            </div>
            <div className="flex items-center gap-4">
              <ThemeToggle />
              <UserNav />
            </div>
          </div>
        </header>
        <main className="p-4 md:p-8">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
