
"use client"

import * as React from "react"
import { Cog, BarChart3, FileText, PiggyBank } from "lucide-react"
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from "recharts"
import { useStore } from "@/lib/store"

import {
  Card,
  CardContent,
  CardDescription,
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

const monthNames = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

const initialChartData = monthNames.map(name => ({ name, total: 0 }));

export default function DashboardPage() {
  const { machines, malfunctions, productionEntries } = useStore();
  const machinesByName = React.useMemo(() => new Map(machines.map(m => [m.name, m])), [machines]);

  const { totalPrimary, totalOthers } = React.useMemo(() => {
    return productionEntries.reduce((acc, entry) => {
        const machine = machinesByName.get(entry.machine);
        if (!machine || !machine.outputTypes || machine.outputTypes.length === 0) return acc;
        
        const primaryMetricName = machine.outputTypes[0];
        acc.totalPrimary += entry.metrics[primaryMetricName] || 0;

        machine.outputTypes.slice(1).forEach(metricName => {
            acc.totalOthers += entry.metrics[metricName] || 0;
        });
        
        return acc;
    }, { totalPrimary: 0, totalOthers: 0 });
  }, [productionEntries, machinesByName]);

  const efficiencyRate = React.useMemo(() => {
    const primaryMachineOutputType = machines.length > 0 && machines[0].outputTypes ? machines[0].outputTypes[0] : "";
    
    // Heuristic to decide calculation model. We assume if the first machine's primary output is "üretim", it's a subtractive model for the whole dashboard. This is a simplification.
    // A more robust solution would be to calculate efficiency per machine type and then average, but for a general dashboard card, this is a reasonable approach.
    if (primaryMachineOutputType.toLowerCase().includes('üretim')) {
        // Subtractive model
        const netProduction = totalPrimary - totalOthers;
        if (totalPrimary === 0) return 0;
        return (netProduction / totalPrimary) * 100;
    } else {
        // Component model
        const total = totalPrimary + totalOthers;
        if (total === 0) return 0;
        return (totalPrimary / total) * 100;
    }
  }, [totalPrimary, totalOthers, machines]);


  const chartData = React.useMemo(() => {
    const monthlyData = [...initialChartData].map(item => ({...item}));

    productionEntries.forEach(entry => {
      try {
        const dateParts = entry.timestamp.split(' ')[0].split('.');
        if (dateParts.length === 3) {
            const month = parseInt(dateParts[1], 10) - 1;
            if (month >= 0 && month < 12) {
              const machine = machinesByName.get(entry.machine);
              const primaryMetricName = machine?.outputTypes?.[0] || "Üretilen Adet";
              monthlyData[month].total += entry.metrics[primaryMetricName] || 0;
            }
        }
      } catch (e) {
        console.error("Error parsing date for chart:", entry.timestamp);
      }
    });

    return monthlyData;
  }, [productionEntries, machinesByName]);


  const totalMachines = machines.length;
  const openMalfunctions = malfunctions.filter(m => m.status === 'Açık');
  const malfunctioningMachineNames = new Set(openMalfunctions.map(m => m.machine));
  const activeMachinesCount = totalMachines - malfunctioningMachineNames.size;
  
  const recentEntries = productionEntries.slice(0, 4);

  return (
    <div className="flex flex-col gap-8">
       <div>
        <h1 className="text-3xl font-bold">Gösterge Paneli</h1>
        <p className="text-muted-foreground">Üretim verilerinize genel bir bakış.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Toplam Birincil Üretim
            </CardTitle>
            <PiggyBank className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalPrimary.toLocaleString('tr-TR')} Adet</div>
            <p className="text-xs text-muted-foreground">
              Tüm zamanlar
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Aktif Makineler</CardTitle>
            <Cog className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeMachinesCount} / {totalMachines}</div>
            <p className="text-xs text-muted-foreground">
              {malfunctioningMachineNames.size} makinede açık arıza var
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Genel Verimlilik Oranı</CardTitle>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{efficiencyRate.toFixed(1)}%</div>
            <p className="text-xs text-muted-foreground">
             (Net Sağlam / Toplam)
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Açık Arıza Kayıtları</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{openMalfunctions.length}</div>
            <p className="text-xs text-muted-foreground">
              Müdahale bekleyen kayıtlar
            </p>
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-7">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Aylık Üretim Grafiği</CardTitle>
          </CardHeader>
          <CardContent className="pl-2">
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={chartData}>
                <XAxis
                  dataKey="name"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) => `${value.toLocaleString('tr-TR')}`}
                />
                <Bar dataKey="total" name="Birincil Üretim" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Son Veri Girişleri</CardTitle>
            <CardDescription>
              Sisteme girilmiş en son {recentEntries.length} kayıt.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Makine</TableHead>
                  <TableHead className="text-right">Veri</TableHead>
                  <TableHead className="text-right">Tarih</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentEntries.map((entry) => (
                    <TableRow key={entry.id}>
                    <TableCell>
                        <div className="font-medium">{entry.machine}</div>
                        <div className="text-sm text-muted-foreground">
                        Operatör: {entry.operator}
                        </div>
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      {Object.entries(entry.metrics).map(([key, value]) => (
                          <div key={key}>
                            <span className="text-muted-foreground">{key}:</span> {value.toLocaleString('tr-TR')}
                          </div>
                      ))}
                    </TableCell>
                    <TableCell className="text-right">{entry.timestamp.split(' ')[0]}</TableCell>
                    </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
