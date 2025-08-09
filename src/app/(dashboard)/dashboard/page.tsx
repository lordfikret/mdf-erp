
"use client"

import * as React from "react"
import { useStore, type Machine, type Malfunction, type WorkOrder } from "@/lib/store"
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
import { AlertTriangle, CheckCircle2, Wrench, Factory, Workflow } from "lucide-react"
import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

const CHART_COLORS = ["#3b82f6", "#ef4444", "#f97316", "#8b5cf6", "#10b981", "#f59e0b"];

const DEPARTMENT_PROGRESS_COLORS = [
  'bg-sky-500', 'bg-amber-500', 'bg-violet-500', 'bg-emerald-500', 'bg-rose-500', 'bg-indigo-500', 'bg-pink-500', 'bg-teal-500'
];

export default function DashboardPage() {
  const { 
    machines, 
    malfunctions,
    downtimes,
    workOrders,
    departments,
    dataLoaded, 
    fetchMachines,
    fetchMalfunctions,
    fetchDowntimes,
    fetchWorkOrders,
    fetchDepartments,
  } = useStore();

  React.useEffect(() => {
    fetchMachines();
    fetchMalfunctions();
    fetchDowntimes();
    fetchWorkOrders();
    fetchDepartments();
  }, [fetchMachines, fetchMalfunctions, fetchDowntimes, fetchWorkOrders, fetchDepartments]);

  const dashboardStats = React.useMemo(() => {
    const totalMachines = machines.length;
    const activeMachines = machines.filter(m => m.status === 'Aktif').length;
    const downMachines = totalMachines - activeMachines;
    const failureRate = totalMachines > 0 ? (downMachines / totalMachines) * 100 : 0;

    const machineStatusData = [
        { name: 'Aktif', value: activeMachines, fill: CHART_COLORS[0] },
        { name: 'Duran', value: downMachines, fill: CHART_COLORS[1] },
    ];

    const workOrderStatusCounts = workOrders.reduce((acc, order) => {
        acc[order.status] = (acc[order.status] || 0) + 1;
        return acc;
    }, {} as Record<WorkOrder['status'], number>);
    
    const activeWorkOrderCount = workOrderStatusCounts['Devam Ediyor'] || 0;

    const workOrderStatusData = [
        { name: 'Devam Ediyor', count: workOrderStatusCounts['Devam Ediyor'] || 0, fill: CHART_COLORS[2] },
        { name: 'Tamamlandı', count: workOrderStatusCounts['Tamamlandı'] || 0, fill: CHART_COLORS[4] },
    ];

    const recentOpenMalfunctions = malfunctions
        .filter(m => m.status === 'Açık')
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
                    color: DEPARTMENT_PROGRESS_COLORS[index % DEPARTMENT_PROGRESS_COLORS.length]
                };
            });

            return {
                ...wo,
                progressByDept
            };
        });

    return {
        totalMachines,
        activeMachines,
        downMachines,
        failureRate,
        activeWorkOrderCount,
        machineStatusData,
        workOrderStatusData,
        recentOpenMalfunctions,
        activeWorkOrders
    };
  }, [machines, malfunctions, downtimes, workOrders, departments]);

  const allDataLoaded = dataLoaded.machines && dataLoaded.malfunctions && dataLoaded.downtimes && dataLoaded.workOrders && dataLoaded.departments;
  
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
            <CardTitle className="text-sm font-medium">Duran Makineler</CardTitle>
            <Wrench className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{dashboardStats.downMachines}</div>
            <p className="text-xs text-muted-foreground">Bakımda veya arızalı makineler</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Devam Eden İş Emirleri</CardTitle>
            <Workflow className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{dashboardStats.activeWorkOrderCount}</div>
            <p className="text-xs text-muted-foreground">Aktif olarak devam eden iş emri sayısı</p>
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
            <CardTitle>İş Emri Durumları</CardTitle>
          </CardHeader>
          <CardContent>
             <ChartContainer config={{}} className="h-[250px] w-full">
                <BarChart data={dashboardStats.workOrderStatusData} margin={{ top: 20, right: 20, bottom: 10, left: 10 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis
                        dataKey="name"
                        tickLine={false}
                        tickMargin={10}
                        axisLine={false}
                    />
                    <ChartTooltip
                        cursor={false}
                        content={<ChartTooltipContent indicator="dot" />}
                    />
                    <Bar dataKey="count" radius={8}>
                        {dashboardStats.workOrderStatusData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.fill} />
                        ))}
                    </Bar>
                </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      {/* Detail Tables */}
      <div className="grid gap-4 md:grid-cols-2">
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
                        {dashboardStats.recentOpenMalfunctions.map(m => (
                            <TableRow key={m.id}>
                                <TableCell className="font-medium">{m.machine}</TableCell>
                                <TableCell><Badge variant="destructive">{m.priority}</Badge></TableCell>
                                <TableCell className="text-sm text-muted-foreground">{m.openDate}</TableCell>
                            </TableRow>
                        ))}
                         {dashboardStats.recentOpenMalfunctions.length === 0 && (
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
                        {dashboardStats.activeWorkOrders.map(wo => (
                            <TableRow key={wo.id}>
                                <TableCell className="font-medium">{wo.id_custom}</TableCell>
                                <TableCell>{wo.hat}</TableCell>
                                <TableCell>
                                    <div className="flex flex-col gap-2">
                                        <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                                            {wo.progressByDept.map((dept, index) => (
                                                <div
                                                    key={index}
                                                    className={cn("h-full", dept.color)}
                                                    style={{ width: `${dept.percentage}%` }}
                                                    title={`${dept.name}: ${dept.percentage.toFixed(1)}%`}
                                                />
                                            ))}
                                        </div>
                                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                                            {wo.progressByDept.map((dept, index) => (
                                                <div key={index} className="flex items-center gap-1.5">
                                                    <span className={cn("h-2 w-2 rounded-full", dept.color)} />
                                                    <span>{dept.name}: {dept.percentage.toFixed(1)}%</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))}
                        {dashboardStats.activeWorkOrders.length === 0 && (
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
