import { MainNav } from "@/components/main-nav";
import { UserNav } from "@/components/user-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarProvider, Sidebar, SidebarInset } from "@/components/ui/sidebar";
import { Cog } from "lucide-react";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <Sidebar>
        <div className="flex flex-col h-full">
          <div className="p-4 flex items-center gap-2">
             <Cog className="w-8 h-8 text-primary" />
             <h1 className="text-xl font-bold">Üretim Takip</h1>
          </div>
          <MainNav className="p-4" />
        </div>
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
        <main className="p-4 md:p-8">
            {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
