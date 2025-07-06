
"use client"

import * as React from "react"
import { useStore, type WorkOrder, type Machine } from "@/lib/store"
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
import { MoreHorizontal, PlusCircle, Trash2, Loader2 } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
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
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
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
import { cn } from "@/lib/utils"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"

const MetricInput = ({ metric, value, onChange }: { metric: Machine['metricDefinitions'][0], value: string, onChange: (value: string) => void }) => {
    switch (metric.type) {
        case 'textarea':
            return <Textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={metric.name} />
        case 'text':
            return <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={metric.name} />
        case 'number':
        default:
            return <Input type="number" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" />
    }
}

export default function WorkOrdersPage() {
    const { 
        workOrders, addWorkOrder, addProductionEntry, updateWorkOrderStatus, deleteWorkOrder, currentUser, 
        machines, departments, hats, categories, dataLoaded, fetchWorkOrders, fetchMachines 
    } = useStore();
    const { toast } = useToast();
    
    React.useEffect(() => {
        fetchMachines();
        fetchWorkOrders();
    }, [fetchMachines, fetchWorkOrders]);

    const [isCreateDialogOpen, setCreateDialogOpen] = React.useState(false);
    const [isEnterCountDialogOpen, setEnterCountDialogOpen] = React.useState(false);
    
    // State for count entry
    const [selectedOrder, setSelectedOrder] = React.useState<WorkOrder | null>(null);
    const [entryMachine, setEntryMachine] = React.useState("");
    const [metricValues, setMetricValues] = React.useState<Record<string, string>>({});

    // State for new work order form
    const [newOrderId, setNewOrderId] = React.useState("");
    const [newOrderCategory, setNewOrderCategory] = React.useState("");
    const [newOrderHat, setNewOrderHat] = React.useState("");
    const [newOrderDepartment, setNewOrderDepartment] = React.useState("");
    const [newOrderTarget, setNewOrderTarget] = React.useState("");
    const [newOrderDescription, setNewOrderDescription] = React.useState("");

    const canManage = currentUser?.role === 'Admin' || currentUser?.role === 'Yönetici' || currentUser?.role === 'Usta';

    const machinesInSelectedOrderDept = React.useMemo(() => {
        if (!selectedOrder) return [];
        return machines
            .filter(m => m.department === selectedOrder.department)
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [selectedOrder, machines]);
    
    const selectedMachineObject = React.useMemo(() => {
        if (!entryMachine) return null;
        return machines.find(m => m.name === entryMachine);
    }, [entryMachine, machines]);


    React.useEffect(() => {
        setNewOrderHat("");
        setNewOrderDepartment("");
    }, [newOrderCategory]);

     React.useEffect(() => {
        setNewOrderDepartment("");
    }, [newOrderHat]);

    React.useEffect(() => {
        setMetricValues({});
    }, [entryMachine]);

    const hatsForSelectedCategory = React.useMemo(() => {
        if (!newOrderCategory) return [];
        return hats.filter(h => h.category === newOrderCategory).sort((a,b) => a.name.localeCompare(b.name));
    }, [hats, newOrderCategory]);

    const departmentsForSelectedHat = React.useMemo(() => {
        if (!newOrderHat) return [];
        return departments.filter(d => d.hat === newOrderHat).sort((a,b) => a.name.localeCompare(b.name));
    }, [departments, newOrderHat]);

    const handleEnterCountClick = (order: WorkOrder) => {
        setSelectedOrder(order);
        setMetricValues({});
        setEntryMachine("");
        setEnterCountDialogOpen(true);
    };

    const handleSaveCount = async () => {
        if (!selectedOrder || !entryMachine) {
            toast({ title: "Hata", description: "Lütfen makine seçimi yapınız.", variant: "destructive" });
            return;
        };

        const metrics: Record<string, string | number> = {};
        let hasValue = false;
        for (const def of selectedMachineObject?.metricDefinitions || []) {
            const value = metricValues[def.name] || '';
            if (def.type === 'number') {
                const numValue = parseInt(value, 10) || 0;
                metrics[def.name] = numValue;
                if (numValue > 0) hasValue = true;
            } else {
                metrics[def.name] = value;
                if (value.trim() !== '') hasValue = true;
            }
        }

        if (!hasValue) {
            toast({ title: "Hata", description: "Lütfen en az bir değer girin.", variant: "destructive" });
            return;
        }

        await addProductionEntry({
            machine: entryMachine,
            metrics: metrics,
            workOrderId: selectedOrder.id
        });
        
        toast({ title: "Başarılı", description: "Üretim verisi başarıyla kaydedildi." });
        setEnterCountDialogOpen(false);
    };

    const handleCreateWorkOrder = async () => {
        if (!newOrderId || !newOrderDepartment || !newOrderTarget || !newOrderDescription) {
            toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
            return;
        }

        await addWorkOrder({
            id_custom: newOrderId,
            department: newOrderDepartment,
            description: newOrderDescription,
            target: parseInt(newOrderTarget, 10),
        });
        
        toast({ title: "Başarılı", description: "Yeni iş emri başarıyla oluşturuldu." });
        setCreateDialogOpen(false);
        setNewOrderId("");
        setNewOrderCategory("");
        setNewOrderHat("");
        setNewOrderDepartment("");
        setNewOrderTarget("");
        setNewOrderDescription("");
    };

    const handleCloseOrder = async (orderId: string) => {
        await updateWorkOrderStatus(orderId, 'Tamamlandı');
    };
    
    const handleReopenOrder = async (orderId: string) => {
        await updateWorkOrderStatus(orderId, 'Devam Ediyor');
    };
    
    const handleDeleteOrder = async (orderId: string) => {
        const result = await deleteWorkOrder(orderId);
        if (result.success) {
            toast({
                title: "Başarılı",
                description: "İş emri başarıyla silindi.",
            });
        } else {
            toast({
                title: "Hata",
                description: result.error,
                variant: "destructive",
            });
        }
    };

    if (!currentUser) return null;

    if (!dataLoaded.machines || !dataLoaded.workOrders) {
        return (
            <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        );
    }

  return (
    <>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">İş Emirleri</h1>
            <p className="text-muted-foreground">
              Üretim iş emirlerini bölümlere göre oluşturun ve takip edin.
            </p>
          </div>
          {canManage && (
            <Button onClick={() => setCreateDialogOpen(true)}>
              <PlusCircle className="h-4 w-4 mr-2" />
              Yeni İş Emri Oluştur
            </Button>
          )}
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
                  <TableHead>Bölüm</TableHead>
                  <TableHead>Açıklama</TableHead>
                  <TableHead className="w-[300px]">İlerleme</TableHead>
                  <TableHead>Hurda</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead>
                    <span className="sr-only">Eylemler</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workOrders.map((order) => {
                  const progress = order.target > 0 ? (order.produced / order.target) * 100 : 0;
                  return (
                  <TableRow key={order.id}>
                    <TableCell className="font-medium">{order.id_custom}</TableCell>
                    <TableCell>{order.department}</TableCell>
                    <TableCell className="max-w-[250px] truncate">{order.description}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-4">
                        <Progress value={progress} className="w-3/5" />
                        <div className="w-2/5 text-right text-sm text-muted-foreground">{order.produced.toLocaleString()} / {order.target.toLocaleString()}</div>
                      </div>
                    </TableCell>
                    <TableCell>{order.scrap.toLocaleString()}</TableCell>
                    <TableCell>
                      <Badge
                         variant={order.status === "Bekliyor" ? "outline" : "default"}
                         className={cn({
                            "bg-green-600 text-white hover:bg-green-600/80 border-transparent": order.status === "Tamamlandı",
                            "bg-orange-500 text-white hover:bg-orange-500/80 border-transparent": order.status === "Devam Ediyor",
                         })}
                      >
                        {order.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <AlertDialog>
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
                            {canManage && (
                              <>
                                {order.status !== 'Tamamlandı' ? (
                                  <DropdownMenuItem onSelect={() => handleCloseOrder(order.id)}>
                                    İş Emrini Kapat
                                  </DropdownMenuItem>
                                ) : (
                                  <DropdownMenuItem onSelect={() => handleReopenOrder(order.id)}>
                                    İş Emrini Geri Aç
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuSeparator />
                                <AlertDialogTrigger asChild>
                                    <DropdownMenuItem className="text-destructive focus:text-destructive-foreground">
                                      <Trash2 className="mr-2 h-4 w-4" />
                                      Sil
                                    </DropdownMenuItem>
                                </AlertDialogTrigger>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                         <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Bu eylem geri alınamaz. Bu iş emrini kalıcı olarak silecektir. <br/><br/>
                                    <strong className="text-destructive">Not:</strong> Yalnızca hiç üretim verisi girilmemiş iş emirleri silinebilir.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>İptal</AlertDialogCancel>
                                <AlertDialogAction
                                    onClick={() => handleDeleteOrder(order.id)}
                                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                    Sil
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </TableCell>
                  </TableRow>
                )})}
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
              Yeni iş emri için kategori, hat ve bölüm seçip hedef adedi girin.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
             <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="work-order-id" className="text-right">
                İş Emri No
              </Label>
              <Input id="work-order-id" value={newOrderId} onChange={e => setNewOrderId(e.target.value)} placeholder="örn: 250001" className="col-span-3" />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="category-create" className="text-right">
                Kategori
              </Label>
              <Select value={newOrderCategory} onValueChange={(value) => setNewOrderCategory(value)}>
                  <SelectTrigger id="category-create" className="col-span-3">
                      <SelectValue placeholder="Kategori Seçin" />
                  </SelectTrigger>
                  <SelectContent>
                      {categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                  </SelectContent>
              </Select>
            </div>
             <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="hat-create" className="text-right">
                Hat
              </Label>
              <Select value={newOrderHat} onValueChange={setNewOrderHat} disabled={!newOrderCategory}>
                  <SelectTrigger id="hat-create" className="col-span-3">
                      <SelectValue placeholder={newOrderCategory ? "Hat Seçin" : "Önce Kategori Seçin"} />
                  </SelectTrigger>
                  <SelectContent>
                      {hatsForSelectedCategory.map(h => <SelectItem key={h.id} value={h.name}>{h.name}</SelectItem>)}
                  </SelectContent>
              </Select>
            </div>
             <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="department-create" className="text-right">
                Bölüm
              </Label>
              <Select value={newOrderDepartment} onValueChange={setNewOrderDepartment} disabled={!newOrderHat}>
                  <SelectTrigger id="department-create" className="col-span-3">
                      <SelectValue placeholder={newOrderHat ? "Bölüm Seçin" : "Önce Hat Seçin"} />
                  </SelectTrigger>
                  <SelectContent>
                      {departmentsForSelectedHat.map(dep => <SelectItem key={dep.id} value={dep.name}>{dep.name}</SelectItem>)}
                  </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-4 items-start gap-4">
              <Label htmlFor="description" className="text-right pt-2">
                Açıklama
              </Label>
              <Textarea
                id="description"
                value={newOrderDescription}
                onChange={(e) => setNewOrderDescription(e.target.value)}
                placeholder="İş emri ile ilgili detaylar..."
                className="col-span-3"
                rows={4}
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="target" className="text-right">
                Hedef Adet
              </Label>
              <Input id="target" type="number" value={newOrderTarget} onChange={e => setNewOrderTarget(e.target.value)} placeholder=" örn: 5000" className="col-span-3" />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" onClick={handleCreateWorkOrder}>Oluştur</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Enter Count Dialog */}
      <Dialog open={isEnterCountDialogOpen} onOpenChange={setEnterCountDialogOpen}>
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>Üretim Verisi Gir</DialogTitle>
                <DialogDescription>
                    {selectedOrder?.department} bölümü için üretilen verileri girin. 
                    Mevcut: {selectedOrder?.produced.toLocaleString()} / {selectedOrder?.target.toLocaleString()}
                </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="machine-entry" className="text-right">
                      Makine
                  </Label>
                  <Select value={entryMachine} onValueChange={setEntryMachine}>
                      <SelectTrigger id="machine-entry" className="col-span-3">
                        <SelectValue placeholder="Makine Seçin" />
                      </SelectTrigger>
                      <SelectContent>
                          {machinesInSelectedOrderDept.map(m => (
                              <SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>
                          ))}
                      </SelectContent>
                  </Select>
                </div>
                {selectedMachineObject?.metricDefinitions.map(metric => (
                    <div key={metric.name} className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor={`wo-metric-${metric.name}`} className="text-right">
                            {metric.name}
                        </Label>
                         <div className="col-span-3">
                            <MetricInput
                                metric={metric}
                                value={metricValues[metric.name] || ""}
                                onChange={value => setMetricValues(prev => ({ ...prev, [metric.name]: value }))}
                            />
                        </div>
                    </div>
                ))}
            </div>
            <DialogFooter>
                <Button type="submit" onClick={handleSaveCount} disabled={!entryMachine}>Kaydet</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

    