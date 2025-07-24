
"use client"

import * as React from "react"
import Image from "next/image"
import { useStore } from "@/lib/store"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

export default function FactoryViewPage() {
  const { machines, departments, hats, categories, dataLoaded } = useStore()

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
  
  const allDataLoaded = dataLoaded.machines && dataLoaded.departments && dataLoaded.hats && dataLoaded.categories;

  if (!allDataLoaded) {
    return (
        <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-bold">Fabrika Görünümü</h1>
        <p className="text-muted-foreground">
          Fabrika katındaki makine yerleşimini ve durumlarını bir bakışta görün.
        </p>
      </div>

      <div className="space-y-8">
        {groupedLayout.length > 0 ? groupedLayout.map(category => (
          <div key={category.id}>
             <h2 className="text-xl font-semibold mb-4 border-b pb-2">{category.name}</h2>
             <div className="flex gap-6 overflow-x-auto pb-4">
              {category.hats.map(hat => (
                 <Card key={hat.id} className="min-w-[400px] md:min-w-[500px] flex-shrink-0">
                    <CardHeader>
                      <CardTitle className="text-lg">{hat.name} Hattı</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                      {hat.departments.map(department => (
                        <div key={department.id} className="p-4 border rounded-lg bg-muted/20">
                          <h3 className="text-base font-semibold mb-4 border-b pb-2">{department.name}</h3>
                          {department.machines.length > 0 ? (
                            <div className="grid grid-cols-3 gap-4">
                              {department.machines.map(machine => (
                                <div key={machine.id} className="flex flex-col items-center gap-2 p-2 border rounded-md shadow-sm bg-background">
                                  <Image
                                    src={machine.imageUrl || "https://placehold.co/150x150.png"}
                                    data-ai-hint="industrial machine"
                                    alt={machine.name}
                                    width={150}
                                    height={150}
                                    className="rounded-md object-cover"
                                  />
                                  <div className="text-center">
                                    <p className="font-semibold text-sm">{machine.name}</p>
                                    <Badge variant={machine.status === 'Aktif' ? 'default' : 'destructive'} className={cn({'bg-green-600': machine.status === 'Aktif'})}>
                                      {machine.status}
                                    </Badge>
                                  </div>
                                </div>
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
