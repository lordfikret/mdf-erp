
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
    const layout: Record<string, {
      id: string;
      departments: Record<string, {
        id: string;
        machines: typeof machines;
      }>
    }> = {};

    hats.forEach(hat => {
      layout[hat.name] = {
        id: hat.id,
        departments: {}
      };
    });

    departments.forEach(department => {
      if (layout[department.hat]) {
        layout[department.hat].departments[department.name] = {
          id: department.id,
          machines: []
        };
      }
    });

    machines.forEach(machine => {
      const dept = departments.find(d => d.name === machine.department);
      if (dept && layout[dept.hat]?.departments[dept.name]) {
        layout[dept.hat].departments[dept.name].machines.push(machine);
      }
    });
    
    // Sort departments within each hat by sortOrder
    Object.values(layout).forEach(hatData => {
        const sortedDepartments: typeof hatData.departments = {};
        const deptsToSort = Object.entries(hatData.departments).map(([name, data]) => {
            const originalDept = departments.find(d => d.id === data.id);
            return { name, data, sortOrder: originalDept?.sortOrder || 99 };
        });

        deptsToSort.sort((a, b) => a.sortOrder - b.sortOrder);
        
        deptsToSort.forEach(({ name, data }) => {
            sortedDepartments[name] = data;
        });
        hatData.departments = sortedDepartments;
    });

    return layout;
  }, [machines, departments, hats]);
  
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
        {Object.entries(groupedLayout).length > 0 ? Object.entries(groupedLayout).map(([hatName, hatData]) => (
          <Card key={hatData.id}>
            <CardHeader>
              <CardTitle className="text-2xl">{hatName} Hattı</CardTitle>
            </CardHeader>
            <CardContent className="flex gap-6 overflow-x-auto pb-4">
              {Object.entries(hatData.departments).map(([departmentName, departmentData]) => (
                <div key={departmentData.id} className="p-4 border rounded-lg min-w-[300px] md:min-w-[400px]">
                  <h3 className="text-lg font-semibold mb-4 border-b pb-2">{departmentName}</h3>
                  {departmentData.machines.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {departmentData.machines.map(machine => (
                        <div key={machine.id} className="flex flex-col items-center gap-2 p-2 border rounded-md shadow-sm bg-muted/20">
                          <Image
                            src="https://placehold.co/150x150.png"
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
            </CardContent>
          </Card>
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
