
"use client"

import * as React from "react"
import { useStore, type Machine, type Malfunction, type WorkOrder, type Downtime, type Shipment } from "@/lib/store"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import { Bar, BarChart, CartesianGrid, XAxis, Pie, PieChart, Cell } from "recharts"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { AlertTriangle, CheckCircle2, Wrench, Factory, Workflow, Hammer, Truck } from "lucide-react"
import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

const CHART_COLORS = {
    aktif: "#3b82f6", // blue
    arizali: "#ef4444", // red
    durusta: "#f97316" // orange
};

export default function DashboardPage() {
  const { 
    machines, 
    malfunctions,
    downtimes,
    workOrders,
    shipments,
    departments,
    dataLoaded, 
    fetchMachines,
    fetchMalfunctions,
    fetchDowntimes,
    fetchWorkOrders,
    fetchDepartments,
    fetchShipments
  } = useStore();

  React.useEffect(() => {
    fetchMachines();
    fetchMalfunctions();
    fetchDowntimes();
    fetchWorkOrders();
    fetchDepartments();
    fetchShipments();
  }, [fetchMachines, fetchMalfunctions, fetchDowntimes, fetchWorkOrders, fetchDepartments, fetchShipments]);

  const dashboardStats = React.useMemo(() => {
    const totalMachines = machines.length;
    
    const openMalfunctionMachines = new Set(malfunctions.filter(m => m.status === 'Açık').map(m => m.machine));
    const openDowntimeMachines = new Set(downtimes.filter(d => d.status === 'Açık').map(d => d.machine));

    const malfunctioningCount = openMalfunctionMachines.size;
    const downtimeCount = openDowntimeMachines.size;
    const activeMachines = machines.filter(m => !openMalfunctionMachines.has(m.name) && !openDowntimeMachines.has(m.name)).length;

    const machineStatusData = [
        { name: 'Aktif', value: activeMachines, fill: CHART_COLORS.aktif },
        { name: 'Arızalı', value: malfunctioningCount, fill: CHART_COLORS.arizali },
        { name: 'Duruşta', value: downtimeCount, fill: CHART_COLORS.durusta },
    ].filter(item => item.value > 0);
    
    const recentOpenMalfunctions = malfunctions
        .filter(m => m.status === 'Açık')
        .sort((a, b) => new Date(b.openDate).getTime() - new Date(a.openDate).getTime())
        .slice(0, 5);
        
    const recentOpenDowntimes = downtimes
        .filter(d => d.status === 'Açık')
        .sort((a, b) => new Date(b.openDate).getTime() - new Date(a.openDate).getTime())
        .slice(0, 5);

    const activeWorkOrders = workOrders
        .filter(wo => wo.status === 'Devam Ediyor')
        .slice(0, 5)
        .map(wo => {
            const deptsInHat = departments
                .filter(d => d.hat === wo.hat)
                .sort((a, b) => a.sortOrder - b.sortOrder);
            
            const progressByDept = deptsInHat.map((dept, index) => {
                const producedInDept = wo.producedByDepartment?.[dept.name] || 0;
                const percentage = wo.target > 0 ? (producedInDept / wo.target) * 100 : 0;
                return {
                    name: dept.name,
                    percentage: percentage,
                    color: "bg-primary" // Simplified color
                };
            });

            return {
                ...wo,
                progressByDept
            };
        });
        
    const preparingShipments = shipments
      .filter(s => s.status === 'Hazırlanıyor')
      .sort((a,b) => new Date(b.submissionTimestamp).getTime() - new Date(a.submissionTimestamp).getTime())
      .slice(0, 5);

    return {
        totalMachines,
        activeMachines,
        malfunctioningCount,
        downtimeCount,
        machineStatusData,
        recentOpenMalfunctions,
        recentOpenDowntimes,
        activeWorkOrders,
        preparingShipments,
    };
  }, [machines, malfunctions, downtimes, workOrders, departments, shipments]);

  const [showAnyway, setShowAnyway] = React.useState(false);
  const [loadingTimeout, setLoadingTimeout] = React.useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => {
        setLoadingTimeout(true);
    }, 10000);
    return () => clearTimeout(timer);
  }, []);

  const allDataLoaded = dataLoaded.machines && dataLoaded.malfunctions && dataLoaded.downtimes && dataLoaded.workOrders && dataLoaded.departments && dataLoaded.shipments;
  
  if (!allDataLoaded && !showAnyway) {
    return (
        <div className="flex flex-col h-[calc(100vh-200px)] w-full items-center justify-center gap-4">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <div className="text-center">
                <p className="text-muted-foreground animate-pulse">Gösterge paneli verileri hazırlanıyor...</p>
                {loadingTimeout && (
                    <div className="mt-4 space-y-4">
                        <p className="text-xs text-orange-500">Bazı verilerin yüklenmesi beklenenden uzun sürüyor.</p>
                        <button 
                            onClick={() => setShowAnyway(true)}
                            className="text-xs bg-secondary hover:bg-secondary/80 text-secondary-foreground px-3 py-1 rounded-md transition-colors"
                        >
                            Yine de Göster
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
       <div>
        <h1 className="text-3xl font-bold">Genel Durum Paneli</h1>
        <p className="text-muted-foreground">Medef Defence Rapor Sayfası</p>
      </div>
      
      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Toplam Makine</CardTitle>
            <Factory className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{dashboardStats.totalMachines}</div>
            <p className="text-xs text-muted-foreground">Sistemdeki toplam makine sayısı</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Çalışan Makineler</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{dashboardStats.activeMachines}</div>
            <p className="text-xs text-muted-foreground">Anlık aktif makine sayısı</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Arızalı Makineler</CardTitle>
            <Wrench className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{dashboardStats.malfunctioningCount}</div>
            <p className="text-xs text-muted-foreground">Anlık arızalı makine sayısı</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Duruştaki Makineler</CardTitle>
            <Hammer className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{dashboardStats.downtimeCount}</div>
            <p className="text-xs text-muted-foreground">Planlı duruş/bakımdaki makineler</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Makine Durum Dağılımı</CardTitle>
          </CardHeader>
          <CardContent className="pl-2">
            <ChartContainer config={{}} className="mx-auto aspect-square h-[250px]">
              <PieChart>
                <ChartTooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                <Pie data={dashboardStats.machineStatusData} dataKey="value" nameKey="name" innerRadius={60} strokeWidth={5} label>
                   {dashboardStats.machineStatusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Pie>
              </PieChart>
            </ChartContainer>
          </CardContent>
        </Card>
        <Card className="lg:col-span-4">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Truck className="h-5 w-5 text-blue-500" />
                    Hazırlanan Sevkiyatlar
                </CardTitle>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>İş Emri No</TableHead>
                            <TableHead>Ürün</TableHead>
                            <TableHead>Müşteri</TableHead>
                            <TableHead>Palet Sayısı</TableHead>
                            <TableHead>Tarih</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {dashboardStats.preparingShipments.length > 0 ? (
                            dashboardStats.preparingShipments.map(s => (
                            <TableRow key={s.id}>
                                <TableCell className="font-medium">{s.workOrderNumber}</TableCell>
                                <TableCell>{s.product || '—'}</TableCell>
                                <TableCell>{s.customerName}</TableCell>
                                <TableCell>{s.palletCount}</TableCell>
                                <TableCell className="text-sm text-muted-foreground">{new Date(s.submissionTimestamp).toLocaleDateString('tr-TR')}</TableCell>
                            </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={5} className="h-24 text-center">"Hazırlanıyor" durumunda sevkiyat bulunmuyor.</TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
      </div>

      {/* Detail Tables */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-red-500" />
                    Son Açık Arızalar
                </CardTitle>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Makine</TableHead>
                            <TableHead>Öncelik</TableHead>
                            <TableHead>Tarih</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {dashboardStats.recentOpenMalfunctions.length > 0 ? (
                            dashboardStats.recentOpenMalfunctions.map(m => (
                            <TableRow key={m.id}>
                                <TableCell className="font-medium">{m.machine}</TableCell>
                                <TableCell><Badge variant="destructive">{m.priority}</Badge></TableCell>
                                <TableCell className="text-sm text-muted-foreground">{m.openDate}</TableCell>
                            </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={3} className="h-24 text-center">Aktif arıza bulunmuyor.</TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Hammer className="h-5 w-5 text-orange-500" />
                    Son Açık Duruşlar
                </CardTitle>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Makine</TableHead>
                            <TableHead>Açıklama</TableHead>
                            <TableHead>Tarih</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {dashboardStats.recentOpenDowntimes.length > 0 ? (
                            dashboardStats.recentOpenDowntimes.map(d => (
                            <TableRow key={d.id}>
                                <TableCell className="font-medium">{d.machine}</TableCell>
                                <TableCell className="text-sm truncate max-w-xs">{d.description}</TableCell>
                                <TableCell className="text-sm text-muted-foreground">{d.openDate}</TableCell>
                            </TableRow>
                            ))
                        ) : (
                             <TableRow>
                                <TableCell colSpan={3} className="h-24 text-center">Aktif duruş bulunmuyor.</TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
        <Card className="lg:col-span-1">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Workflow className="h-5 w-5 text-blue-500" />
                    Aktif İş Emirleri
                </CardTitle>
            </CardHeader>
            <CardContent>
                 <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>İş Emri No</TableHead>
                            <TableHead>Hat</TableHead>
                            <TableHead>İlerleme</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {dashboardStats.activeWorkOrders.length > 0 ? (
                            dashboardStats.activeWorkOrders.map(wo => (
                            <TableRow key={wo.id}>
                                <TableCell className="font-medium">{wo.id_custom}</TableCell>
                                <TableCell>{wo.hat}</TableCell>
                                <TableCell>
                                    <div className="flex flex-col gap-2">
                                        <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                                            {wo.progressByDept.map((dept, index) => (
                                                <div
                                                    key={index}
                                                    className={cn("h-full bg-primary")}
                                                    style={{ width: `${dept.percentage}%` }}
                                                    title={`${dept.name}: ${dept.percentage.toFixed(1)}%`}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                </TableCell>
                            </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={3} className="h-24 text-center">Aktif iş emri bulunmuyor.</TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
      </div>
    </div>
  )
}
