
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
import { Loader2, PersonStanding, DoorOpen } from "lucide-react"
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
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Tooltip as ChartTooltip } from "recharts"
import {
  ChartContainer,
  ChartTooltipContent,
} from "@/components/ui/chart"
import { format, subDays, startOfDay } from 'date-fns';
import { tr } from 'date-fns/locale';
import { ScrollArea } from "@/components/ui/scroll-area"

const HAT_COLORS = [
    'bg-sky-50 dark:bg-sky-900/20 border-sky-100 dark:border-sky-900/30',
    'bg-amber-50 dark:bg-amber-900/20 border-amber-100 dark:border-amber-900/30',
    'bg-violet-50 dark:bg-violet-900/20 border-violet-100 dark:border-violet-900/30',
    'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-100 dark:border-emerald-900/30',
    'bg-rose-50 dark:bg-rose-900/20 border-rose-100 dark:border-rose-900/30',
];

const ProductionHistoryChart = ({ data }: { data: { date: string, netProduction: number }[] }) => {
    if (!data || data.length === 0) {
        return <p className="text-sm text-muted-foreground text-center py-4">Son 7 güne ait üretim verisi bulunamadı.</p>;
    }

    return (
        <ChartContainer config={{}} className="h-[200px] w-full">
            <BarChart data={data} margin={{ top: 20, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid vertical={false} />
                <XAxis 
                    dataKey="date" 
                    tickLine={false} 
                    axisLine={false} 
                    tickMargin={8}
                    fontSize={12}
                />
                <YAxis tickLine={false} axisLine={false} fontSize={12} />
                <ChartTooltip 
                    cursor={false} 
                    content={<ChartTooltipContent 
                        formatter={(value) => value.toLocaleString('tr-TR')} 
                        labelClassName="font-bold" 
                    />} 
                />
                <Bar dataKey="netProduction" fill="hsl(var(--primary))" radius={4} name="Net Üretim" />
            </BarChart>
        </ChartContainer>
    );
};


const MachineDetailDialog = ({ machine, users, open, onOpenChange }: { machine: Machine | null, users: User[], open: boolean, onOpenChange: (open: boolean) => void }) => {
  const { fetchProductionEntriesForMachine } = useStore();
  const [entries, setEntries] = React.useState<ProductionEntry[]>([]);
  const [isLoadingChart, setIsLoadingChart] = React.useState(false);
  
  React.useEffect(() => {
      if (machine && open) {
          setIsLoadingChart(true);
          fetchProductionEntriesForMachine(machine.name, 7)
              .then(data => {
                  setEntries(data);
                  setIsLoadingChart(false);
              });
      }
  }, [machine, open, fetchProductionEntriesForMachine]);

  const responsibleUsers = React.useMemo(() => {
    if (!machine) return [];
    return (machine.responsibleUserIds || [])
      .map(id => users.find(u => u.id === id))
      .filter(Boolean) as User[];
  }, [machine, users]);

  const lastEntry = React.useMemo(() => {
    if (entries.length === 0) return null;
    return entries
      .sort((a, b) => new Date(b.queryTimestamp).getTime() - new Date(a.queryTimestamp).getTime())[0];
  }, [entries]);

  const chartData = React.useMemo(() => {
    if (!machine || entries.length === 0) return [];
    
    const last7Days = new Map<string, number>();
    for (let i = 6; i >= 0; i--) {
        const date = subDays(new Date(), i);
        const formattedDate = format(date, 'd MMM (eee)', { locale: tr });
        last7Days.set(formattedDate, 0);
    }
    
    const sevenDaysAgo = startOfDay(subDays(new Date(), 6));

    const machineEntries = entries.filter(p => 
        p.machine === machine.name && new Date(p.queryTimestamp) >= sevenDaysAgo
    );

    machineEntries.forEach(entry => {
        const date = format(new Date(entry.queryTimestamp), 'd MMM (eee)', { locale: tr });
        if (last7Days.has(date)) {
             const netProduction = machine.metricDefinitions
                .filter(def => ['primary', 'secondary'].includes(def.role))
                .reduce((sum, def) => sum + (Number(entry.metrics[def.name]) || 0), 0);
            
            last7Days.set(date, (last7Days.get(date) || 0) + netProduction);
        }
    });

    return Array.from(last7Days.entries()).map(([date, netProduction]) => ({ date, netProduction }));

  }, [machine, entries]);

  if (!machine) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{machine.name}</DialogTitle>
          <DialogDescription>
            Makine detayları ve son üretim verileri.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-2">
          <div className="flex items-center gap-4">
            <Image
              src={machine.imageUrl || "https://placehold.co/150x150.png"}
              data-ai-hint="industrial machine"
              alt={machine.name}
              width={100}
              height={100}
              className="aspect-square rounded-md border object-cover"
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
          <Separator />
           <div>
            <h3 className="mb-2 font-semibold">Son 7 Günlük Üretim Geçmişi</h3>
            {isLoadingChart ? (
                 <div className="flex h-[200px] w-full items-center justify-center">
                    <Loader2 className="h-8 w-8 animate-spin" />
                </div>
            ) : (
                 <ProductionHistoryChart data={chartData} />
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

const ForkliftSeparator = () => {
    return (
        <div className="h-12 relative bg-gray-700/80 backdrop-blur-sm border-y border-white/10 my-4 rounded-lg">
            {/* Horizontal Lines */}
            <div className="absolute inset-x-2 top-2 h-1 bg-[repeating-linear-gradient(to_right,theme(colors.yellow.400)_0,theme(colors.yellow.400)_15px,transparent_15px,transparent_30px)]"></div>
            <div className="absolute inset-x-2 bottom-2 h-1 bg-[repeating-linear-gradient(to_right,theme(colors.yellow.400)_0,theme(colors.yellow.400)_15px,transparent_15px,transparent_30px)]"></div>
        </div>
    );
};


export default function FactoryViewPage() {
  const { machines, departments, hats, categories, users, dataLoaded, fetchMachines, fetchDepartments, fetchHats, fetchCategories, fetchUsers, fetchRecentProductionEntries } = useStore()
  
  const [selectedMachine, setSelectedMachine] = React.useState<Machine | null>(null);

  const userMap = React.useMemo(() => new Map(users.map(u => [u.id, u])), [users]);

  React.useEffect(() => {
    void fetchMachines();
    void fetchDepartments();
    void fetchHats();
    void fetchCategories();
    void fetchUsers();
  }, [fetchMachines, fetchDepartments, fetchHats, fetchCategories, fetchUsers]);

  React.useEffect(() => {
    fetchRecentProductionEntries({ limit: 500 });
  }, [fetchRecentProductionEntries]);

  const groupedLayout = React.useMemo(() => {
    const sortedCategories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
    const sortedHats = [...hats].sort((a, b) => a.sortOrder - b.sortOrder);
    const sortedDepartments = [...departments].sort((a, b) => a.sortOrder - b.sortOrder);
    const sortedMachines = [...machines].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

    return sortedCategories.map(category => {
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
            <div className="flex items-center -space-x-1 pt-1">
                {responsibleUsers.slice(0, 3).map(user => (
                     <Tooltip key={user.id}>
                        <TooltipTrigger asChild>
                            <Avatar className="h-5 w-5 border border-background">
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
                            <Avatar className="h-5 w-5 border border-background">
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
    <div className="flex flex-col min-h-full overflow-x-auto p-4 gap-6" style={{ backgroundImage: "url('/grid.png')" }}>
      <div className="relative z-10">
        <h1 className="text-3xl font-bold">Fabrika Görünümü</h1>
        <p className="text-muted-foreground">
          Fabrika katındaki makine yerleşimini, durumlarını ve sorumlularını bir bakışta görün.
        </p>
      </div>

      <div className="space-y-6 relative z-10">
        {groupedLayout.length > 0 ? groupedLayout.map((category, catIndex) => (
          <React.Fragment key={category.id}>
            {catIndex > 0 && <ForkliftSeparator />}
            <Card className="bg-card/80 backdrop-blur-sm border-white/20 p-4">
              <div className="flex justify-between items-center mb-4 border-b pb-2">
                  <h2 className="text-2xl font-bold tracking-tight">{category.name}</h2>
                  <ResponsiblePerson userId={category.responsibleUserId} label="Üretim Direktörü" />
              </div>
                <div className="flex gap-4 overflow-x-auto pb-4">
                    {category.hats.map((hat, hatIndex) => (
                      <React.Fragment key={hat.id}>
                        <Card className={cn("flex-shrink-0 overflow-hidden border w-[450px] bg-card/70 backdrop-blur-sm", HAT_COLORS[hatIndex % HAT_COLORS.length])}>
                            <CardHeader className="p-3">
                                <div className="flex justify-between items-center">
                                    <CardTitle className="text-lg font-semibold">{hat.name} Hattı</CardTitle>
                                    <ResponsiblePerson userId={hat.responsibleUserId} label="Hat Sorumlusu" />
                                </div>
                            </CardHeader>
                            <CardContent className="flex flex-col space-y-2 p-2">
                              {hat.departments.map((department) => (
                                  <React.Fragment key={department.id}>
                                      <div className={cn("p-2 border rounded-lg bg-card/80")}>
                                          <div className="flex justify-between items-center mb-2 border-b pb-1">
                                              <h3 className="text-base font-semibold">{department.name}</h3>
                                              <div className="flex items-center gap-1.5">
                                                  <span className="text-xs font-semibold text-muted-foreground">Sorumlu:</span>
                                                  <ResponsiblePerson userId={department.responsibleUserId} label="" />
                                              </div>
                                          </div>
                                          {department.machines.length > 0 ? (
                                              <div className="flex flex-wrap gap-2">
                                              {department.machines.map(machine => (
                                                <Card
                                                    key={machine.id}
                                                    className="w-28 overflow-hidden shadow-sm cursor-pointer hover:shadow-md hover:border-primary/50 bg-card transition-all"
                                                    onClick={() => setSelectedMachine(machine)}
                                                    >
                                                    <CardContent className="p-0">
                                                        <div className="relative">
                                                            <Image
                                                                src={machine.imageUrl || "https://placehold.co/80x80.png"}
                                                                data-ai-hint="industrial machine"
                                                                alt={machine.name}
                                                                width={80}
                                                                height={80}
                                                                className="aspect-square w-full object-cover"
                                                            />
                                                            <Badge variant={machine.status === 'Aktif' ? 'default' : 'destructive'} className={cn('absolute top-1 right-1 text-[9px] px-1 py-0 h-auto', {'bg-green-600': machine.status === 'Aktif'})}>
                                                                {machine.status}
                                                            </Badge>
                                                        </div>
                                                        <div className="p-1.5 h-[52px] flex flex-col justify-between">
                                                            <p className="font-semibold text-xs leading-tight truncate" title={machine.name}>{machine.name}</p>
                                                            <MachineResponsiblePerson userIds={machine.responsibleUserIds} />
                                                        </div>
                                                    </CardContent>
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
                      </React.Fragment>
                    ))}
                    {category.hats.length === 0 && (
                        <p className="text-sm text-muted-foreground text-center py-4">Bu kategoride hat bulunmuyor.</p>
                    )}
                  </div>
            </Card>
          </React.Fragment>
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
