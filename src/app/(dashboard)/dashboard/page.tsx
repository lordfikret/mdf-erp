"use client"

import { Activity, ArrowUpRight, BarChart3, Cog, FileText, PiggyBank } from "lucide-react"
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from "recharts"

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
import { Badge } from "@/components/ui/badge"

const data = [
  { name: "Ocak", total: Math.floor(Math.random() * 5000) + 1000 },
  { name: "Şubat", total: Math.floor(Math.random() * 5000) + 1000 },
  { name: "Mart", total: Math.floor(Math.random() * 5000) + 1000 },
  { name: "Nisan", total: Math.floor(Math.random() * 5000) + 1000 },
  { name: "Mayıs", total: Math.floor(Math.random() * 5000) + 1000 },
  { name: "Haziran", total: Math.floor(Math.random() * 5000) + 1000 },
  { name: "Temmuz", total: Math.floor(Math.random() * 5000) + 1000 },
  { name: "Ağustos", total: Math.floor(Math.random() * 5000) + 1000 },
  { name: "Eylül", total: Math.floor(Math.random() * 5000) + 1000 },
  { name: "Ekim", total: Math.floor(Math.random() * 5000) + 1000 },
  { name: "Kasım", total: Math.floor(Math.random() * 5000) + 1000 },
  { name: "Aralık", total: Math.floor(Math.random() * 5000) + 1000 },
]

export default function DashboardPage() {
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
            <div className="text-2xl font-bold">12 / 15</div>
            <p className="text-xs text-muted-foreground">
              +180.1% geçen aydan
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
            <CardTitle className="text-sm font-medium">Bekleyen Raporlar</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">3</div>
            <p className="text-xs text-muted-foreground">
              +2 geçen haftadan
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
              Bu ay 5 makineden veri girişi yapıldı.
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
                <TableRow>
                  <TableCell>
                    <div className="font-medium">CNC Torna 1</div>
                    <div className="text-sm text-muted-foreground">
                      Operatör: Ali Veli
                    </div>
                  </TableCell>
                  <TableCell className="text-right">2,500</TableCell>
                  <TableCell className="text-right">24.05.2024</TableCell>
                </TableRow>
                 <TableRow>
                  <TableCell>
                    <div className="font-medium">Pres Makinesi 3</div>
                    <div className="text-sm text-muted-foreground">
                      Operatör: Ayşe Fatma
                    </div>
                  </TableCell>
                  <TableCell className="text-right">1,200</TableCell>
                  <TableCell className="text-right">24.05.2024</TableCell>
                </TableRow>
                 <TableRow>
                  <TableCell>
                    <div className="font-medium">Lazer Kesim</div>
                    <div className="text-sm text-muted-foreground">
                      Operatör: John Doe
                    </div>
                  </TableCell>
                  <TableCell className="text-right">800</TableCell>
                  <TableCell className="text-right">23.05.2024</TableCell>
                </TableRow>
                 <TableRow>
                  <TableCell>
                    <div className="font-medium">Abkant Pres</div>
                    <div className="text-sm text-muted-foreground">
                      Operatör: Jane Doe
                    </div>
                  </TableCell>
                  <TableCell className="text-right">3,500</TableCell>
                  <TableCell className="text-right">22.05.2024</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
