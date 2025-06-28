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

const initialChartData = [
  { name: "Ocak", total: 0 },
  { name: "Şubat", total: 0 },
  { name: "Mart", total: 0 },
  { name: "Nisan", total: 0 },
  { name: "Mayıs", total: 0 },
  { name: "Haziran", total: 0 },
  { name: "Temmuz", total: 0 },
  { name: "Ağustos", total: 0 },
  { name: "Eylül", total: 0 },
  { name: "Ekim", total: 0 },
  { name: "Kasım", total: 0 },
  { name: "Aralık", total: 0 },
]

export default function DashboardPage() {
  const { machines, malfunctions, productionEntries } = useStore();
  const [data, setData] = React.useState(initialChartData);

  React.useEffect(() => {
    // This should run only on the client to avoid hydration errors
    const generatedData = initialChartData.map(month => ({
      ...month,
      total: Math.floor(Math.random() * 5000) + 1000
    }));
    setData(generatedData);
  }, []);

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
              Toplam Üretim
            </CardTitle>
            <PiggyBank className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">45,231 Adet</div>
            <p className="text-xs text-muted-foreground">
              +20.1% geçen aydan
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
            <CardTitle className="text-sm font-medium">Verimlilik Oranı</CardTitle>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">92.7%</div>
            <p className="text-xs text-muted-foreground">
              +19% geçen aydan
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
              <BarChart data={data}>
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
                  tickFormatter={(value) => `${value}`}
                />
                <Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Son Veri Girişleri</CardTitle>
            <CardDescription>
              Bu ay {productionEntries.length} makineden veri girişi yapıldı.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Makine</TableHead>
                  <TableHead className="text-right">Adet</TableHead>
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
                    <TableCell className="text-right">{entry.produced.toLocaleString('tr-TR')}</TableCell>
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
