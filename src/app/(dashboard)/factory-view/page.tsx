
"use client"

import * as React from "react"
import Image from "next/image"
import { useStore, type User } from "@/lib/store"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Loader2, User as UserIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export default function FactoryViewPage() {
  const { machines, departments, hats, categories, users, dataLoaded } = useStore()
  
  const userMap = React.useMemo(() => new Map(users.map(u => [u.id, u])), [users]);

  const groupedLayout = React.useMemo(() => {
    // 1. Sort all items based on their sortOrder
    const sortedCategories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
    const sortedHats = [...hats].sort((a, b) => a.sortOrder - b.sortOrder);
    const sortedDepartments = [...departments].sort((a, b) => a.sortOrder - b.sortOrder);
    const sortedMachines = [...machines].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

    // 2. Build the layout in a structured way, respecting the new sort order.
    const layout = sortedCategories.map(category => {
      const hatsInCategory = sortedHats
        .filter(hat => hat.category === category.name)
        .map(hat => {
          const departmentsInHat = sortedDepartments
            .filter(department => department.hat === hat.name)
            .map(department => {
              const machinesInDepartment = sortedMachines.filter(
                machine => machine.department === department.name
              );
              return { ...department, machines: machinesInDepartment };
            });
          return { ...hat, departments: departmentsInHat };
        });
      return { ...category, hats: hatsInCategory };
    });

    return layout;
  }, [machines, departments, hats, categories]);
  
  const allDataLoaded = dataLoaded.machines && dataLoaded.departments && dataLoaded.hats && dataLoaded.categories && dataLoaded.users;

  if (!allDataLoaded) {
    return (
        <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  const ResponsiblePerson = ({ userId }: { userId?: string }) => {
      if (!userId) return <span className="text-xs text-muted-foreground">Atanmamış</span>;
      const user = userMap.get(userId);
      if (!user) return <span className="text-xs text-muted-foreground">Bilinmiyor</span>;
      return (
          <div className="flex items-center gap-2">
              <Avatar className="h-6 w-6">
                  <AvatarImage src={user.avatar} data-ai-hint="person" />
                  <AvatarFallback>{user.fallback}</AvatarFallback>
              </Avatar>
              <span className="text-sm font-medium">{user.name}</span>
          </div>
      );
  };
  
  const MachineResponsiblePerson = ({ userId }: { userId?: string }) => {
      if (!userId) return null;
      const user = userMap.get(userId);
      if (!user) return null;
      return (
          <div className="flex items-center gap-1.5 pt-1">
              <Avatar className="h-5 w-5">
                  <AvatarImage src={user.avatar} data-ai-hint="person" />
                  <AvatarFallback className="text-xs">{user.fallback}</AvatarFallback>
              </Avatar>
              <span className="text-xs text-muted-foreground">{user.name}</span>
          </div>
      );
  };


  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-bold">Fabrika Görünümü</h1>
        <p className="text-muted-foreground">
          Fabrika katındaki makine yerleşimini, durumlarını ve sorumlularını bir bakışta görün.
        </p>
      </div>

      <div className="space-y-8">
        {groupedLayout.length > 0 ? groupedLayout.map(category => (
          <div key={category.id} className="p-4 border rounded-lg bg-card shadow-sm">
             <div className="flex justify-between items-center mb-4 border-b pb-2">
                <h2 className="text-xl font-semibold">{category.name}</h2>
                <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-muted-foreground">Üretim Sorumlusu:</span>
                    <ResponsiblePerson userId={category.responsibleUserId} />
                </div>
             </div>
             <div className="flex gap-6 overflow-x-auto pb-4">
              {category.hats.map(hat => (
                 <Card key={hat.id} className="min-w-[400px] md:min-w-[500px] flex-shrink-0 bg-muted/30">
                    <CardHeader>
                        <div className="flex justify-between items-center">
                            <CardTitle className="text-lg">{hat.name} Hattı</CardTitle>
                             <div className="flex items-center gap-2">
                                <span className="text-sm text-muted-foreground">Hat Sorumlusu:</span>
                                <ResponsiblePerson userId={hat.responsibleUserId} />
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                      {hat.departments.map(department => (
                        <div key={department.id} className="p-4 border rounded-lg bg-card">
                          <div className="flex justify-between items-center mb-4 border-b pb-2">
                            <h3 className="text-base font-semibold">{department.name}</h3>
                            <div className="flex items-center gap-2">
                                <span className="text-xs text-muted-foreground">Bölüm Sorumlusu:</span>
                                <span className="text-xs font-medium">{userMap.get(department.responsibleUserId || '')?.name || 'Atanmamış'}</span>
                            </div>
                          </div>
                          {department.machines.length > 0 ? (
                            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                              {department.machines.map(machine => (
                                <Card key={machine.id} className="overflow-hidden shadow-sm">
                                  <CardContent className="p-0 bg-muted/20">
                                    <Image
                                      src={machine.imageUrl || "https://placehold.co/150x150.png"}
                                      data-ai-hint="industrial machine"
                                      alt={machine.name}
                                      width={150}
                                      height={150}
                                      className="aspect-square w-full object-contain"
                                    />
                                  </CardContent>
                                  <CardFooter className="flex-col items-start p-3">
                                    <div className="w-full flex justify-between items-start">
                                      <p className="font-semibold text-sm">{machine.name}</p>
                                      <Badge variant={machine.status === 'Aktif' ? 'default' : 'destructive'} className={cn('text-xs', {'bg-green-600': machine.status === 'Aktif'})}>
                                        {machine.status}
                                      </Badge>
                                    </div>
                                    <MachineResponsiblePerson userId={machine.responsibleUserId} />
                                  </CardFooter>
                                </Card>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground text-center py-4">Bu bölümde makine bulunmuyor.</p>
                          )}
                        </div>
                      ))}
                      {hat.departments.length === 0 && (
                          <p className="text-sm text-muted-foreground text-center py-4 px-6">Bu hatta bölüm bulunmuyor.</p>
                      )}
                    </CardContent>
                  </Card>
              ))}
              {category.hats.length === 0 && (
                 <p className="text-sm text-muted-foreground text-center py-4">Bu kategoride hat bulunmuyor.</p>
              )}
             </div>
          </div>
        )) : (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed p-12 text-center">
                <h3 className="mt-4 text-lg font-semibold">Görselleştirilecek Veri Yok</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                    Fabrika görünümünü oluşturmak için lütfen önce makineleri, bölümleri ve hatları tanımlayın.
                </p>
            </div>
        )}
      </div>
    </div>
  )
}
