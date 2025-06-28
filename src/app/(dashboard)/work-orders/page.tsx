
"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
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
import { MoreHorizontal, PlusCircle } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Progress } from "@/components/ui/progress"

const initialWorkOrders = [
  { id: "IE-001", machine: "CNC Torna 1", target: 5000, produced: 2500, status: "Devam Ediyor" },
  { id: "IE-002", machine: "Pres Makinesi 3", target: 10000, produced: 10000, status: "Tamamlandı" },
  { id: "IE-003", machine: "Lazer Kesim", target: 2000, produced: 800, status: "Devam Ediyor" },
  { id: "IE-004", machine: "Abkant Pres", target: 7500, produced: 0, status: "Bekliyor" },
];

type WorkOrder = typeof initialWorkOrders[0];

export default function WorkOrdersPage() {
    const [workOrders, setWorkOrders] = React.useState(initialWorkOrders);
    const [isCreateDialogOpen, setCreateDialogOpen] = React.useState(false);
    const [isEnterCountDialogOpen, setEnterCountDialogOpen] = React.useState(false);
    const [selectedOrder, setSelectedOrder] = React.useState<WorkOrder | null>(null);

    const handleEnterCountClick = (order: WorkOrder) => {
        setSelectedOrder(order);
        setEnterCountDialogOpen(true);
    };

    const handleCloseOrder = (orderId: string) => {
        setWorkOrders(prev => prev.map(order => {
          if (order.id === orderId) {
            return {...order, status: 'Tamamlandı', produced: order.target}
          }
          return order;
        }));
    };

  return (
    <>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">İş Emirleri</h1>
            <p className="text-muted-foreground">
              Üretim iş emirlerini oluşturun ve takip edin.
            </p>
          </div>
          <Button onClick={() => setCreateDialogOpen(true)}>
            <PlusCircle className="h-4 w-4 mr-2" />
            Yeni İş Emri Oluştur
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Aktif İş Emirleri</CardTitle>
            <CardDescription>
              Devam eden, bekleyen ve tamamlanmış iş emirleri.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>İş Emri No</TableHead>
                  <TableHead>Makine</TableHead>
                  <TableHead className="w-[300px]">İlerleme</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead>
                    <span className="sr-only">Eylemler</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workOrders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="font-medium">{order.id}</TableCell>
                    <TableCell>{order.machine}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-4">
                        <Progress value={(order.produced / order.target) * 100} className="w-3/5" />
                        <div className="w-2/5 text-right text-sm text-muted-foreground">{order.produced.toLocaleString()} / {order.target.toLocaleString()}</div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={order.status === "Tamamlandı" ? "default" : order.status === "Devam Ediyor" ? "secondary" : "outline"}>
                        {order.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button aria-haspopup="true" size="icon" variant="ghost">
                            <MoreHorizontal className="h-4 w-4" />
                            <span className="sr-only">Menüyü aç</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                          <DropdownMenuItem onSelect={() => handleEnterCountClick(order)} disabled={order.status === 'Tamamlandı'}>Adet Gir</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => handleCloseOrder(order.id)} disabled={order.status === 'Tamamlandı'}>İş Emrini Kapat</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

       {/* Create Work Order Dialog */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Yeni İş Emri Oluştur</DialogTitle>
            <DialogDescription>
              Yeni iş emri için makine seçin ve hedef adedi girin.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="machine" className="text-right">
                Makine
              </Label>
              <Select>
                  <SelectTrigger className="col-span-3">
                      <SelectValue placeholder="Makine Seçin" />
                  </SelectTrigger>
                  <SelectContent>
                      <SelectItem value="cnc-torna-1">CNC Torna 1</SelectItem>
                      <SelectItem value="pres-makinesi-3">Pres Makinesi 3</SelectItem>
                      <SelectItem value="lazer-kesim">Lazer Kesim</SelectItem>
                      <SelectItem value="abkant-pres">Abkant Pres</SelectItem>
                      <SelectItem value="enjeksiyon-makinesi">Enjeksiyon Makinesi</SelectItem>
                  </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="target" className="text-right">
                Hedef Adet
              </Label>
              <Input id="target" type="number" placeholder=" örn: 5000" className="col-span-3" />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" onClick={() => setCreateDialogOpen(false)}>Oluştur</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Enter Count Dialog */}
      <Dialog open={isEnterCountDialogOpen} onOpenChange={setEnterCountDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
                <DialogTitle>Üretim Adedi Gir</DialogTitle>
                <DialogDescription>
                    {selectedOrder?.machine} için üretilen adedi girin. Mevcut adet: {selectedOrder?.produced.toLocaleString()}
                </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="produced" className="text-right">
                    Eklenecek Adet
                </Label>
                <Input id="produced" type="number" placeholder="örn: 150" className="col-span-3" />
                </div>
            </div>
            <DialogFooter>
                <Button type="submit" onClick={() => setEnterCountDialogOpen(false)}>Kaydet</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
