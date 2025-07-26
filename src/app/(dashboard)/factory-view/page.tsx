
"use client"

import * as React from "react"
import Image from "next/image"
import { useStore, type User, type Machine, type ProductionEntry } from "@/lib/store"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Loader2, User as UserIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

const MachineDetailDialog = ({ machine, users, lastEntry, open, onOpenChange }: { machine: Machine | null, users: User[], lastEntry?: ProductionEntry | null, open: boolean, onOpenChange: (open: boolean) => void }) => {
  if (!machine) return null;

  const responsibleUsers = (machine.responsibleUserIds || [])
    .map(id => users.find(u => u.id === id))
    .filter(Boolean) as User[];


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{machine.name}</DialogTitle>
          <DialogDescription>
            Makine detayları ve son üretim verileri.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="flex items-center gap-4">
            <Image
              src={machine.imageUrl || "https://placehold.co/150x150.png"}
              data-ai-hint="industrial machine"
              alt={machine.name}
              width={100}
              height={100}
              className="aspect-square rounded-md border object-contain"
            />
            <div className="space-y-2">
              <h3 className="font-semibold">Sorumlu Operatörler</h3>
              {responsibleUsers.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {responsibleUsers.map(user => (
                    <div key={user.id} className="flex items-center gap-2">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={user.avatar} data-ai-hint="person" />
                        <AvatarFallback>{user.fallback}</AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium">{user.name}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">Atanmamış</span>
              )}
            </div>
          </div>
          <Separator />
          <div>
            <h3 className="mb-2 font-semibold">Son Üretim Verisi</h3>
            {lastEntry ? (
              <div className="space-y-2 text-sm">
                <p>
                  <span className="text-muted-foreground">Giriş Zamanı:</span> {new Date(lastEntry.queryTimestamp).toLocaleString('tr-TR')}
                </p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-md border bg-muted/50 p-3">
                  {Object.entries(lastEntry.metrics).map(([key, value]) => (
                    <div key={key} className="flex justify-between">
                      <span className="text-muted-foreground">{key}:</span>
                      <span className="font-medium">{typeof value === 'number' ? value.toLocaleString('tr-TR') : value}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Bu makine için henüz üretim verisi girilmemiş.</p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const ForkliftIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M21.5 16a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm-11 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm11-1.5a.5.5 0 0 0-.5-.5h-4.69l-1.47-3.92a1 1 0 0 0-.94-.68H3.5a.5.5 0 0 0 0 1h9.4l1.46 3.91a.5.5 0 0 1 .09.27V16a2.5 2.5 0 0 0-2.5-2.5h-2.14a2.5 2.5 0 0 0-2.49 2.21L6 17H3.5a.5.5 0 0 0 0 1H6l-.73 2.29A.5.5 0 0 0 5.75 21h2.5a.5.5 0 0 0 .48-.36L9.67 18h1.83a2.5 2.5 0 1 0 0-1H9.67l-.23-.7a.5.5 0 0 1 .48-.65h2.18a2.5 2.5 0 0 0 2.4-2.15V11.5a.5.5 0 0 0-.5-.5H13V9.5a.5.5 0 0 0-.5-.5H11v-.5a.5.5 0 0 0-1 0V9H8.5a.5.5 0 0 0 0 1H10v3H8.5a.5.5 0 0 0-.5.5v1a.5.5 0 0 0 .5.5H10v.5a.5.5 0 0 0 1 0V15h2v1.5a.5.5 0 0 0 .5.5h6a.5.5 0 0 0 .5-.5V16Z" />
  </svg>
);

const PedestrianIcon = (props: React.SVGProps<SVGSVGElement>) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M14.5 2.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM15 7.75a.75.75 0 0 0-1.5 0V11h-2V6a.75.75 0 0 0-1.5 0v5.75a.75.75 0 0 0 1.5 0V14h.25a.75.75 0 0 0 .75-.75v-2a.75.75 0 0 0-.75-.75h-.25v-.75h1.25a.75.75 0 0 0 .75-.75v-1a.75.75 0 0 0-.75-.75H13V7.75h2Zm-3.5 6.5a.75.75 0 0 0-1.5 0v7a.75.75 0 0 0 1.5 0v-7ZM9 14.25a.75.75 0 0 0-1.5 0v7a.75.75 0 0 0 1.5 0v-7Z" />
    </svg>
);

const DoorIcon = (props: React.SVGProps<SVGSVGElement>) => (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" {...props}>
        <rect width="100" height="100" fill="#374151" />
        <rect y="10" width="100" height="5" fill="#4b5563" />
        <rect y="25" width="100" height="5" fill="#4b5563" />
        <rect y="40" width="100" height="5" fill="#4b5563" />
        <rect y="55" width="100" height="5" fill="#4b5563" />
        <rect y="70" width="100" height="5" fill="#4b5563" />
        <rect y="85" width="100" height="5" fill="#4b5563" />
        <rect x="0" y="0" width="100" height="100" fill="url(#door-gradient)" />
        <defs>
            <linearGradient id="door-gradient" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="black" stopOpacity="0.2"/>
                <stop offset="100%" stopColor="black" stopOpacity="0"/>
            </linearGradient>
        </defs>
    </svg>
);

const ForkliftPath = ({ children, className }: { children: React.ReactNode, className?: string }) => {
  return (
    <div className={cn("relative p-4", className)}>
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="absolute inset-0 bg-gray-600/50 rounded-lg shadow-inner"></div>
        {/* Pedestrian Lines */}
        <div className="absolute inset-y-0 left-2 w-0.5 bg-[repeating-linear-gradient(to_bottom,theme(colors.yellow.400)_0,theme(colors.yellow.400)_10px,transparent_10px,transparent_20px)]"></div>
        <div className="absolute inset-y-0 right-2 w-0.5 bg-[repeating-linear-gradient(to_bottom,theme(colors.yellow.400)_0,theme(colors.yellow.400)_10px,transparent_10px,transparent_20px)]"></div>
        <div className="absolute inset-x-2 top-2 h-0.5 bg-[repeating-linear-gradient(to_right,theme(colors.yellow.400)_0,theme(colors.yellow.400)_10px,transparent_10px,transparent_20px)]"></div>
        <div className="absolute inset-x-2 bottom-2 h-0.5 bg-[repeating-linear-gradient(to_right,theme(colors.yellow.400)_0,theme(colors.yellow.400)_10px,transparent_10px,transparent_20px)]"></div>
        
        <ForkliftIcon className="absolute bottom-5 left-8 h-8 w-8 text-yellow-400 opacity-60" />
        <PedestrianIcon className="absolute top-5 right-8 h-6 w-6 text-yellow-400 opacity-60" />
      </div>
      <div className="relative z-10">
        {children}
      </div>
    </div>
  );
};


export default function FactoryViewPage() {
  const { machines, departments, hats, categories, users, productionEntries, dataLoaded, fetchRecentProductionEntries } = useStore()
  
  const [selectedMachine, setSelectedMachine] = React.useState<Machine | null>(null);

  React.useEffect(() => {
    fetchRecentProductionEntries({});
  }, [fetchRecentProductionEntries]);
  
  const userMap = React.useMemo(() => new Map(users.map(u => [u.id, u])), [users]);
  const lastEntryMap = React.useMemo(() => {
      const map = new Map<string, ProductionEntry>();
      const sortedEntries = [...productionEntries].sort((a,b) => new Date(b.queryTimestamp).getTime() - new Date(a.queryTimestamp).getTime());
      sortedEntries.forEach(entry => {
          if (!map.has(entry.machine)) {
              map.set(entry.machine, entry);
          }
      });
      return map;
  }, [productionEntries]);


  const groupedLayout = React.useMemo(() => {
    const sortedCategories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
    const sortedHats = [...hats].sort((a, b) => a.sortOrder - b.sortOrder);
    const sortedDepartments = [...departments].sort((a, b) => a.sortOrder - b.sortOrder);
    const sortedMachines = [...machines].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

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

  const ResponsiblePerson = ({ userId, label }: { userId?: string, label: string }) => {
      const user = userId ? userMap.get(userId) : null;
      
      return (
        <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-muted-foreground">{label}:</span>
            {user ? (
                <div className="flex items-center gap-2">
                    <Avatar className="h-8 w-8">
                        <AvatarImage src={user.avatar} data-ai-hint="person" />
                        <AvatarFallback>{user.fallback}</AvatarFallback>
                    </Avatar>
                    <span className="text-sm font-medium">{user.name}</span>
                </div>
            ) : (
                <span className="text-sm text-muted-foreground">Atanmamış</span>
            )}
        </div>
      );
  };
  
  const MachineResponsiblePerson = ({ userIds }: { userIds?: string[] }) => {
      if (!userIds || userIds.length === 0) return null;
      
      const responsibleUsers = userIds.map(id => userMap.get(id)).filter(Boolean) as User[];
      if(responsibleUsers.length === 0) return null;
      
      return (
          <TooltipProvider>
            <div className="flex items-center -space-x-2 pt-1">
                {responsibleUsers.slice(0, 3).map(user => (
                     <Tooltip key={user.id}>
                        <TooltipTrigger asChild>
                            <Avatar className="h-6 w-6 border-2 border-background">
                                <AvatarImage src={user.avatar} data-ai-hint="person" />
                                <AvatarFallback className="text-xs">{user.fallback}</AvatarFallback>
                            </Avatar>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>{user.name}</p>
                        </TooltipContent>
                    </Tooltip>
                ))}
                 {responsibleUsers.length > 3 && (
                     <Tooltip>
                        <TooltipTrigger asChild>
                            <Avatar className="h-6 w-6 border-2 border-background">
                                <AvatarFallback className="text-xs bg-muted text-muted-foreground">+{responsibleUsers.length - 3}</AvatarFallback>
                            </Avatar>
                        </TooltipTrigger>
                        <TooltipContent>
                             <p>{responsibleUsers.slice(3).map(u => u.name).join(', ')}</p>
                        </TooltipContent>
                    </Tooltip>
                 )}
            </div>
          </TooltipProvider>
      );
  };

  return (
    <div className="relative flex flex-col gap-4 min-h-full overflow-x-auto">
      <div 
        className="absolute inset-x-0 bottom-0 h-1/3 z-[-1] bg-[url('/metal.jpg')] bg-repeat"
        style={{ 
          clipPath: 'polygon(0 40%, 100% 0, 100% 100%, 0% 100%)',
          opacity: 0.6,
        }}
      />
      <div 
        className="absolute inset-0 z-[-2] bg-[url('/wall.jpg')] bg-repeat opacity-40"
      />

      {/* Back Wall */}
      <div className="relative h-20 w-full z-0">
          <div className="absolute inset-0 bg-[url('/wall.jpg')] bg-repeat opacity-50"></div>
          <div className="absolute bottom-0 left-1/4 h-full w-24">
            <DoorIcon className="w-full h-full" />
          </div>
          <div className="absolute bottom-0 right-1/4 h-full w-24">
            <DoorIcon className="w-full h-full" />
          </div>
      </div>
      
      <div className="relative z-10 px-4">
        <h1 className="text-3xl font-bold">Fabrika Görünümü</h1>
        <p className="text-muted-foreground">
          Fabrika katındaki makine yerleşimini, durumlarını ve sorumlularını bir bakışta görün.
        </p>
      </div>

      <div className="space-y-6 relative z-10 px-4">
        {groupedLayout.length > 0 ? groupedLayout.map((category) => (
          <div key={category.id} className="flex flex-col items-start gap-4">
            <Card className="p-4 border rounded-lg bg-card/95 shadow-lg backdrop-blur-sm w-full">
             <div className="flex justify-between items-center mb-4 border-b pb-2">
                <h2 className="text-lg font-semibold">{category.name}</h2>
                <ResponsiblePerson userId={category.responsibleUserId} label="Üretim Direktörü" />
             </div>
             <div className="space-y-6">
              {category.hats.map((hat, hatIndex) => (
                 <React.Fragment key={hat.id}>
                    <ForkliftPath>
                        <Card className="flex-shrink-0 bg-muted/30 overflow-hidden">
                            <CardHeader>
                                <div className="flex justify-between items-center">
                                    <CardTitle className="text-base font-semibold">{hat.name} Hattı</CardTitle>
                                    <ResponsiblePerson userId={hat.responsibleUserId} label="Hat Sorumlusu" />
                                </div>
                            </CardHeader>
                            <CardContent className="flex gap-6 p-4">
                              {hat.departments.map((department, deptIndex) => (
                                  <React.Fragment key={department.id}>
                                    {deptIndex > 0 && (
                                      <div className="flex-shrink-0 w-8 bg-gray-600/50 rounded my-2 relative">
                                        <div className="absolute inset-y-0 left-1/2 -ml-px w-0.5 bg-[repeating-linear-gradient(to_bottom,theme(colors.yellow.400)_0,theme(colors.yellow.400)_10px,transparent_10px,transparent_20px)]"></div>
                                      </div>
                                    )}
                                    <div className="p-3 border rounded-lg bg-card flex-1 min-w-[300px]">
                                        <div className="flex justify-between items-center mb-2 border-b pb-2">
                                            <h3 className="text-sm font-semibold">{department.name}</h3>
                                            <div className="flex items-center gap-1.5">
                                                <span className="text-xs font-semibold text-muted-foreground">Sorumlu:</span>
                                                <ResponsiblePerson userId={department.responsibleUserId} label="" />
                                            </div>
                                        </div>
                                        {department.machines.length > 0 ? (
                                            <div className="grid grid-cols-3 gap-2">
                                            {department.machines.map(machine => (
                                                <Card 
                                                key={machine.id} 
                                                className="overflow-hidden shadow-sm cursor-pointer hover:shadow-md hover:border-primary/50 transition-all"
                                                onClick={() => setSelectedMachine(machine)}
                                                >
                                                <CardContent className="p-0 bg-muted/20">
                                                    <Image
                                                    src={machine.imageUrl || "https://placehold.co/130x130.png"}
                                                    data-ai-hint="industrial machine"
                                                    alt={machine.name}
                                                    width={130}
                                                    height={130}
                                                    className="aspect-square w-full object-contain"
                                                    />
                                                </CardContent>
                                                <CardFooter className="flex-col items-start p-2">
                                                    <div className="w-full flex justify-between items-start">
                                                    <p className="font-semibold text-xs">{machine.name}</p>
                                                    <Badge variant={machine.status === 'Aktif' ? 'default' : 'destructive'} className={cn('text-[10px] px-1.5 py-0', {'bg-green-600': machine.status === 'Aktif'})}>
                                                        {machine.status}
                                                    </Badge>
                                                    </div>
                                                    <MachineResponsiblePerson userIds={machine.responsibleUserIds} />
                                                </CardFooter>
                                                </Card>
                                            ))}
                                            </div>
                                        ) : (
                                            <p className="text-xs text-muted-foreground text-center py-4">Bu bölümde makine bulunmuyor.</p>
                                        )}
                                    </div>
                                  </React.Fragment>
                              ))}
                              {hat.departments.length === 0 && (
                                  <p className="text-sm text-muted-foreground text-center py-4 px-6 col-span-full">Bu hatta bölüm bulunmuyor.</p>
                              )}
                            </CardContent>
                        </Card>
                    </ForkliftPath>
                    {(hatIndex < category.hats.length - 1) && (
                      <div className="h-6" /> // Spacer between hats
                    )}
                 </React.Fragment>
              ))}
              {category.hats.length === 0 && (
                 <p className="text-sm text-muted-foreground text-center py-4">Bu kategoride hat bulunmuyor.</p>
              )}
             </div>
            </Card>
          </div>
        )) : (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed p-12 text-center bg-card/80">
                <h3 className="mt-4 text-lg font-semibold">Görselleştirilecek Veri Yok</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                    Fabrika görünümünü oluşturmak için lütfen önce makineleri, bölümleri ve hatları tanımlayın.
                </p>
            </div>
        )}
      </div>

      <MachineDetailDialog 
        machine={selectedMachine}
        users={users}
        lastEntry={lastEntryMap.get(selectedMachine?.name || '')}
        open={!!selectedMachine}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedMachine(null);
          }
        }}
      />
    </div>
  )
}
