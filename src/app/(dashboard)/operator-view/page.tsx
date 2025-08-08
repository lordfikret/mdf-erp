"use client"

import * as React from "react"
import Link from "next/link"
import { useStore, type WorkOrder } from "@/lib/store"
import { Button, buttonVariants } from "@/components/ui/button"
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
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { AlertTriangle, Wrench, ClipboardPlus, ArrowRight, HardHat, Info } from "lucide-react"
import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

export default function OperatorViewPage() {
  const { 
    workOrders,
    currentUser,
    dataLoaded, 
    fetchWorkOrders,
  } = useStore();

  React.useEffect(() => {
    fetchWorkOrders();
  }, [fetchWorkOrders]);

  const activeWorkOrders = React.useMemo(() => {
    return workOrders.filter(wo => wo.status === 'Devam Ediyor');
  }, [workOrders]);


  if (!dataLoaded.workOrders || !currentUser) {
    return (
        <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 h-full">
       <div className="flex items-center justify-between">
        <div>
            <h1 className="text-3xl font-bold flex items-center gap-2"><HardHat className="h-8 w-8" /> Operatör Ekranı</h1>
            <p className="text-muted-foreground">Günlük işlemlere hızlı erişim paneli.</p>
        </div>
        <div>
            <Card className="p-3 bg-muted/50">
                <div className="flex items-center gap-3">
                    <div className="text-right">
                        <p className="font-semibold">{currentUser.name}</p>
                        <p className="text-sm text-muted-foreground">{currentUser.role}</p>
                    </div>
                    <Wrench className="h-8 w-8 text-muted-foreground" />
                </div>
            </Card>
        </div>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 flex-1">
        <Card className="lg:col-span-2 flex flex-col">
            <CardHeader>
                <CardTitle>Aktif İş Emirleri</CardTitle>
                <CardDescription>
                    Şu anda üretimde olan ve devam eden tüm iş emirleri.
                </CardDescription>
            </CardHeader>
            <CardContent className="flex-1">
                <ScrollArea className="h-[calc(100vh-350px)]">
                     <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>İş Emri No</TableHead>
                                <TableHead>Hat</TableHead>
                                <TableHead>Açıklama</TableHead>
                                <TableHead>İlerleme</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {activeWorkOrders.length > 0 ? activeWorkOrders.map((order) => (
                                <TableRow key={order.id}>
                                    <TableCell className="font-medium">{order.id_custom}</TableCell>
                                    <TableCell>{order.hat}</TableCell>
                                    <TableCell className="max-w-xs truncate">{order.description || order.markalama || "Açıklama yok"}</TableCell>
                                    <TableCell>
                                        <div className="flex flex-col gap-1 w-32">
                                            <div className="flex justify-between text-xs">
                                                <span className="text-muted-foreground">Üretilen</span>
                                                <span>{`${((order.produced / order.target) * 100).toFixed(0)}%`}</span>
                                            </div>
                                            <Progress value={(order.produced / order.target) * 100} />
                                        </div>
                                    </TableCell>
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={4} className="h-24 text-center">
                                        Aktif iş emri bulunmuyor.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </ScrollArea>
            </CardContent>
        </Card>
        <div className="space-y-8">
            <Card className="bg-destructive/10 border-destructive/30 hover:bg-destructive/20 transition-colors">
                <Link href="/maintenance">
                    <CardContent className="p-6 flex items-center justify-between">
                        <div>
                            <h2 className="text-2xl font-bold text-destructive">Arıza Bildir</h2>
                            <p className="text-destructive/80 mt-1">Bir makinede arıza mı var? Hemen bildir.</p>
                        </div>
                        <AlertTriangle className="h-12 w-12 text-destructive" />
                    </CardContent>
                </Link>
            </Card>
            <Card className="bg-amber-500/10 border-amber-500/30 hover:bg-amber-500/20 transition-colors">
                 <Link href="/durus-bakim">
                    <CardContent className="p-6 flex items-center justify-between">
                        <div>
                            <h2 className="text-2xl font-bold text-amber-600 dark:text-amber-500">Duruş Bildir</h2>
                            <p className="text-amber-600/80 dark:text-amber-500/80 mt-1">Planlı bir duruş veya bakım mı var?</p>
                        </div>
                        <Wrench className="h-12 w-12 text-amber-600 dark:text-amber-500" />
                    </CardContent>
                </Link>
            </Card>
            <Card className="bg-primary/10 border-primary/30 hover:bg-primary/20 transition-colors">
                 <Link href="/uretim-girisi">
                    <CardContent className="p-6 flex items-center justify-between">
                        <div>
                            <h2 className="text-2xl font-bold text-primary">Üretim Girişi</h2>
                            <p className="text-primary/80 mt-1">Üretim adetlerini sisteme gir.</p>
                        </div>
                        <ClipboardPlus className="h-12 w-12 text-primary" />
                    </CardContent>
                </Link>
            </Card>
        </div>
      </div>
    </div>
  )
}
