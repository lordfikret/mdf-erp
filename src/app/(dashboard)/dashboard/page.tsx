
"use client"

import * as React from "react"
import { useStore, type Machine, type Malfunction, type Downtime } from "@/lib/store"
import {
  Card,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { Loader2 } from "lucide-react"

type MachineStatus = 'Aktif' | 'Arızalı' | 'Planlı Duruş';

const getMachineStatus = (
    machineName: string, 
    openMalfunctions: Map<string, Malfunction[]>, 
    openDowntimes: Map<string, Downtime[]>
): MachineStatus => {
    if (openMalfunctions.has(machineName)) {
        return 'Arızalı';
    }
    if (openDowntimes.has(machineName)) {
        return 'Planlı Duruş';
    }
    return 'Aktif';
};

const statusConfig: Record<MachineStatus, { color: string; textColor: string; label: string }> = {
    'Aktif': { color: 'bg-green-500', textColor: 'text-white', label: 'Aktif' },
    'Arızalı': { color: 'bg-red-600', textColor: 'text-white', label: 'Arızalı' },
    'Planlı Duruş': { color: 'bg-orange-500', textColor: 'text-white', label: 'Planlı Duruş' },
};


export default function DashboardPage() {
  const { 
    machines, 
    malfunctions, 
    downtimes, 
    departments, 
    hats, 
    categories, 
    dataLoaded, 
    fetchMachines,
    fetchMalfunctions,
    fetchDowntimes,
    fetchDepartments,
    fetchHats,
    fetchCategories
  } = useStore();

  React.useEffect(() => {
    fetchMachines();
    fetchMalfunctions();
    fetchDowntimes();
    fetchDepartments();
    fetchHats();
    fetchCategories();
  }, [fetchMachines, fetchMalfunctions, fetchDowntimes, fetchDepartments, fetchHats, fetchCategories]);

  const openMalfunctionsByMachine = React.useMemo(() => {
    const map = new Map<string, Malfunction[]>();
    malfunctions.filter(m => m.status === 'Açık').forEach(m => {
        if (!map.has(m.machine)) {
            map.set(m.machine, []);
        }
        map.get(m.machine)!.push(m);
    });
    return map;
  }, [malfunctions]);

  const openDowntimesByMachine = React.useMemo(() => {
    const map = new Map<string, Downtime[]>();
    downtimes.filter(d => d.status === 'Açık').forEach(d => {
        if (!map.has(d.machine)) {
            map.set(d.machine, []);
        }
        map.get(d.machine)!.push(d);
    });
    return map;
  }, [downtimes]);

  const groupedMachines = React.useMemo(() => {
    const groups: { [key: string]: { [key: string]: { [key: string]: Machine[] } } } = {};
    
    categories.forEach(cat => {
        groups[cat.name] = {};
    });

    hats.forEach(hat => {
        if (groups[hat.category]) {
            if (!groups[hat.category][hat.name]) {
                groups[hat.category][hat.name] = {};
            }
        }
    });

    departments.forEach(dep => {
        const hat = hats.find(h => h.name === dep.hat);
        if (hat && groups[hat.category]?.[hat.name]) {
             if (!groups[hat.category][hat.name][dep.name]) {
                groups[hat.category][hat.name][dep.name] = [];
            }
        }
    });

    machines.forEach(machine => {
        const machineDepartment = departments.find(d => d.name === machine.department);
        if (machineDepartment) {
            const machineHat = hats.find(h => h.name === machineDepartment.hat);
            if (machineHat && groups[machineHat.category]?.[machineHat.name]?.[machine.department]) {
                groups[machineHat.category][machineHat.name][machine.department].push(machine);
            }
        }
    });
    
    return groups;
  }, [machines, departments, hats, categories]);

  const allDataLoaded = dataLoaded.machines && dataLoaded.malfunctions && dataLoaded.downtimes && dataLoaded.departments && dataLoaded.hats && dataLoaded.categories;
  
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
        <h1 className="text-3xl font-bold">Makine Durum Paneli</h1>
        <p className="text-muted-foreground">Tüm makinelerin anlık durumunu izleyin.</p>
      </div>
      
       <Accordion type="multiple" defaultValue={categories.map(c => c.name)} className="w-full space-y-6">
            {Object.entries(groupedMachines).map(([categoryName, hatList]) => (
                <AccordionItem value={categoryName} key={categoryName} className="border-none bg-card rounded-lg shadow-sm">
                    <AccordionTrigger className="text-2xl font-bold p-4 hover:no-underline flex-grow text-left">
                        {categoryName.toUpperCase()}
                    </AccordionTrigger>
                     <AccordionContent className="pt-0 pb-4 px-4 space-y-4">
                      {Object.keys(hatList).length > 0 ? (
                        <Accordion type="multiple" defaultValue={Object.keys(hatList)} className="w-full space-y-4">
                            {Object.entries(hatList).map(([hatName, departmentList]) => (
                                <AccordionItem value={hatName} key={hatName} className="border rounded-md bg-muted/20">
                                    <AccordionTrigger className="px-6 py-4 text-xl font-semibold hover:no-underline flex-grow">
                                        {hatName}
                                    </AccordionTrigger>
                                    <AccordionContent className="px-4 pb-4 space-y-4 border-t bg-card">
                                        {Object.keys(departmentList).length > 0 ? (
                                            Object.entries(departmentList).map(([departmentName, machineList]) => (
                                               <div key={departmentName}>
                                                   <h4 className="text-lg font-semibold my-4">{departmentName}</h4>
                                                   <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                                                       {machineList.map(machine => {
                                                           const status = getMachineStatus(machine.name, openMalfunctionsByMachine, openDowntimesByMachine);
                                                           const config = statusConfig[status];
                                                           return (
                                                                <Card key={machine.id} className="flex flex-col">
                                                                    <CardHeader className="flex-row items-center justify-between p-3">
                                                                        <CardTitle className="text-base font-medium">{machine.name}</CardTitle>
                                                                        <Badge className={cn("text-xs", config.color, config.textColor)}>{config.label}</Badge>
                                                                    </CardHeader>
                                                                </Card>
                                                           )
                                                       })}
                                                   </div>
                                               </div>
                                            ))
                                        ) : (
                                            <div className="px-2 py-4 text-sm text-center text-muted-foreground">
                                                Bu hatta henüz bölüm eklenmedi.
                                            </div>
                                        )}
                                    </AccordionContent>
                                </AccordionItem>
                            ))}
                        </Accordion>
                         ) : (
                            <div className="px-2 py-4 text-sm text-center text-muted-foreground">
                                Bu kategoriye henüz hat eklenmedi.
                            </div>
                         )}
                  </AccordionContent>
                </AccordionItem>
            ))}
        </Accordion>
    </div>
  )
}
