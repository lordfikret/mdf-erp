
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
import { MoreHorizontal, PlusCircle, Trash2, Loader2, ChevronDown, Calendar as CalendarIcon } from "lucide-react"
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
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { format } from "date-fns"
import { tr } from "date-fns/locale"


const MetricInput = ({ metric, value, onChange }: { metric: Machine['metricDefinitions'][0], value: string, onChange: (value: string) => void }) => {
    const roleClasses = {
        primary: 'bg-green-50 dark:bg-green-900/30 border-green-500/30 focus-visible:ring-green-400',
        secondary: 'bg-green-50 dark:bg-green-900/30 border-green-500/30 focus-visible:ring-green-400',
        Toplam: 'bg-green-50 dark:bg-green-900/30 border-green-500/30 focus-visible:ring-green-400',
        scrap: 'bg-red-50 dark:bg-red-900/30 border-red-500/30 focus-visible:ring-red-400',
        secondary_scrap: 'bg-red-50 dark:bg-red-900/30 border-red-500/30 focus-visible:ring-red-400',
        info: '', // default style
    };
    const className = roleClasses[metric.role];

    switch (metric.type) {
        case 'textarea':
            return <Textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={metric.name} className={cn(className)} />
        case 'text':
            return <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={metric.name} className={cn(className)} />
        case 'number':
        default:
            return <Input type="number" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" className={cn(className)} />
    }
}

export default function WorkOrdersPage() {
    const { 
        workOrders, addWorkOrder, addProductionEntry, updateWorkOrderStatus, deleteWorkOrder,
        departments, hats, machines, hasPermission, dataLoaded,
        fetchWorkOrders, fetchMachines, fetchDepartments, fetchHats,
    } = useStore();
    const { toast } = useToast();
    
    React.useEffect(() => {
        fetchWorkOrders();
        fetchMachines();
        fetchDepartments();
        fetchHats();
    }, [fetchWorkOrders, fetchMachines, fetchDepartments, fetchHats]);

    const canManage = hasPermission('manage_work_orders');

    const [isCreateDialogOpen, setCreateDialogOpen] = React.useState(false);
    const [isEnterCountDialogOpen, setEnterCountDialogOpen] = React.useState(false);
    const [openWorkOrderId, setOpenWorkOrderId] = React.useState<string | null>(null);
    
    // State for count entry
    const [selectedOrder, setSelectedOrder] = React.useState<WorkOrder | null>(null);
    const [entryMachine, setEntryMachine] = React.useState("");
    const [metricValues, setMetricValues] = React.useState<Record<string, string>>({});

    // State for new work order form
    const [newOrderId, setNewOrderId] = React.useState("");
    const [newOrderHat, setNewOrderHat] = React.useState("");
    const [newOrderTarget, setNewOrderTarget] = React.useState("");
    const [newOrderDescription, setNewOrderDescription] = React.useState("");
    const [newSiparisNumarasi, setNewSiparisNumarasi] = React.useState("");
    const [newUretimBaslamaTarihi, setNewUretimBaslamaTarihi] = React.useState<Date | undefined>();
    const [newUretimBitisTarihi, setNewUretimBitisTarihi] = React.useState<Date | undefined>();
    const [newMarkalama, setNewMarkalama] = React.useState("");
    const [newToplamSiparisAdedi, setNewToplamSiparisAdedi] = React.useState("");
    const [newTerminTarihi, setNewTerminTarihi] = React.useState<Date | undefined>();


    const machinesForSelectedOrderHat = React.useMemo(() => {
        if (!selectedOrder) return [];
        const deptsInHat = departments.filter(d => d.hat === selectedOrder.hat).map(d => d.name);
        return machines
            .filter(m => deptsInHat.includes(m.department))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [selectedOrder, machines, departments]);
    
    const selectedMachineObject = React.useMemo(() => {
        if (!entryMachine) return null;
        return machines.find(m => m.name === entryMachine);
    }, [entryMachine, machines]);

    React.useEffect(() => {
        setMetricValues({});
    }, [entryMachine]);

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
        if (!newOrderId || !newOrderHat || !newOrderTarget) {
            toast({ title: "Hata", description: "Lütfen İş Emri No, Hat ve Üretim Hedefi alanlarını doldurun.", variant: "destructive" });
            return;
        }

        await addWorkOrder({
            id_custom: newOrderId,
            hat: newOrderHat,
            target: parseInt(newOrderTarget, 10),
            description: newOrderDescription,
            siparisNumarasi: newSiparisNumarasi || undefined,
            toplamSiparisAdedi: newToplamSiparisAdedi ? parseInt(newToplamSiparisAdedi, 10) : undefined,
            markalama: newMarkalama || undefined,
            uretimBaslamaTarihi: newUretimBaslamaTarihi ? format(newUretimBaslamaTarihi, 'd MMM yyyy', { locale: tr }) : undefined,
            uretimBitisTarihi: newUretimBitisTarihi ? format(newUretimBitisTarihi, 'd MMM yyyy', { locale: tr }) : undefined,
            terminTarihi: newTerminTarihi ? format(newTerminTarihi, 'd MMM yyyy', { locale: tr }) : undefined,
        });
        
        toast({ title: "Başarılı", description: "Yeni iş emri başarıyla oluşturuldu." });
        setCreateDialogOpen(false);
        // Reset form
        setNewOrderId("");
        setNewOrderHat("");
        setNewOrderTarget("");
        setNewOrderDescription("");
        setNewSiparisNumarasi("");
        setNewUretimBaslamaTarihi(undefined);
        setNewUretimBitisTarihi(undefined);
        setNewMarkalama("");
        setNewToplamSiparisAdedi("");
        setNewTerminTarihi(undefined);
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

    if (!dataLoaded.machines || !dataLoaded.workOrders || !dataLoaded.departments || !dataLoaded.hats) {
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
              Üretim iş emirlerini üretim hatlarına göre oluşturun ve takip edin.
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
                  <TableHead className="w-[150px]">İş Emri No</TableHead>
                  <TableHead>Hat</TableHead>
                  <TableHead className="w-[300px]">İlerleme</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Eylemler</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
                {workOrders.map((order) => {
                    const deptsInHat = departments.filter(d => d.hat === order.hat);
                    const isOpen = openWorkOrderId === order.id;

                    // Calculate average percentage from department progresses
                    const departmentProgresses = deptsInHat.map(dept => {
                        const deptProduced = order.producedByDepartment?.[dept.name] || 0;
                        return order.target > 0 ? (deptProduced / order.target) * 100 : 0;
                    });
                    
                    const totalProgressSum = departmentProgresses.reduce((sum, p) => sum + p, 0);
                    const averageProgress = deptsInHat.length > 0 ? totalProgressSum / deptsInHat.length : 0;
                    const finalProgress = order.status === 'Tamamlandı' ? 100 : averageProgress;

                  return (
                  <Collapsible asChild key={order.id} open={isOpen} onOpenChange={() => setOpenWorkOrderId(isOpen ? null : order.id)}>
                    <TableBody>
                        <TableRow className="align-middle data-[state=open]:bg-muted/50">
                            <TableCell className="font-medium">
                                <div className="flex items-center gap-2">
                                <CollapsibleTrigger asChild>
                                    <Button variant="ghost" size="sm" className="-ml-2 h-auto p-1">
                                    <ChevronDown className={cn("h-4 w-4 transition-transform", isOpen && "rotate-180")} />
                                    <span className="sr-only">Toggle details</span>
                                    </Button>
                                </CollapsibleTrigger>
                                {order.id_custom}
                                </div>
                            </TableCell>
                            <TableCell>{order.hat}</TableCell>
                            <TableCell>
                                <div className="flex items-center gap-4">
                                    <Progress value={finalProgress} className="flex-1 border" />
                                     <div className="text-sm font-medium text-right w-28 tabular-nums">
                                        {order.produced.toLocaleString()} / {order.target.toLocaleString()}
                                    </div>
                                </div>
                            </TableCell>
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
                            <TableCell className="text-right">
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
                        <CollapsibleContent asChild>
                            <TableRow className="bg-muted/50 hover:bg-muted/50">
                                <TableCell colSpan={5} className="p-0">
                                    <div className="p-4 space-y-4">
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                                            <div><span className="font-semibold text-muted-foreground">Sipariş No:</span> {order.siparisNumarasi || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Toplam Sipariş:</span> {order.toplamSiparisAdedi?.toLocaleString() || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Markalama:</span> {order.markalama || '—'}</div>
                                            <div>
                                                <span className="font-semibold text-muted-foreground">Hurda:</span> {order.scrap.toLocaleString()}
                                                <p className="text-xs text-muted-foreground/80">(Tüm 'Hurda' ve 'İkinci Seçim Hurda' girişlerinin toplamı)</p>
                                            </div>
                                            <div><span className="font-semibold text-muted-foreground">Başlama Tarihi:</span> {order.uretimBaslamaTarihi || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Bitiş Tarihi:</span> {order.uretimBitisTarihi || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Termin Tarihi:</span> {order.terminTarihi || '—'}</div>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm pt-2 border-t mt-4">
                                             <div><span className="font-semibold text-muted-foreground">Toplam Üretilen:</span> {order.produced.toLocaleString()}</div>
                                             <div><span className="font-semibold text-muted-foreground">Hedef:</span> {order.target.toLocaleString()}</div>
                                        </div>
                                        {order.description && (
                                            <div className="text-sm pt-2">
                                                <span className="font-semibold text-muted-foreground">Ek Açıklamalar:</span> {order.description}
                                            </div>
                                        )}
                                        <div>
                                            <h4 className="font-semibold text-sm mb-2">Bölüm İlerlemeleri</h4>
                                            {deptsInHat.length > 0 ? (
                                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                                {deptsInHat.map(dept => {
                                                    const deptProduced = order.producedByDepartment?.[dept.name] || 0;
                                                    const deptProgress = order.target > 0 ? (deptProduced / order.target) * 100 : 0;
                                                    return (
                                                    <div key={dept.id} className="p-3 bg-background rounded-md border">
                                                        <p className="font-medium">{dept.name}</p>
                                                        <div className="flex items-center gap-4 mt-2">
                                                        <Progress value={deptProgress} className="w-full border" />
                                                        </div>
                                                        <div className="text-right text-sm text-muted-foreground mt-1 tabular-nums">
                                                            {deptProduced.toLocaleString()} / {order.target.toLocaleString()} ({deptProgress.toFixed(1).replace('.', ',')}%)
                                                        </div>
                                                    </div>
                                                    )
                                                })}
                                                </div>
                                            ) : (
                                                <p className="text-sm text-muted-foreground">Bu hat için bölüm tanımlanmamış.</p>
                                            )}
                                        </div>
                                    </div>
                                </TableCell>
                            </TableRow>
                        </CollapsibleContent>
                    </TableBody>
                  </Collapsible>
                )})}
            </Table>
          </CardContent>
        </Card>
      </div>

       {/* Create Work Order Dialog */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Yeni İş Emri Oluştur</DialogTitle>
            <DialogDescription>
              Yeni iş emri için üretim hattı seçip hedef adedi girin.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-6 py-4">
             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="work-order-id">İş Emri No <span className="text-red-500">*</span></Label>
                    <Input id="work-order-id" value={newOrderId} onChange={e => setNewOrderId(e.target.value)} placeholder="örn: 250001" />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="siparis-no">Sipariş Numarası</Label>
                    <Input id="siparis-no" value={newSiparisNumarasi} onChange={e => setNewSiparisNumarasi(e.target.value)} placeholder="Müşteri sipariş no" />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="hat-create">Hat <span className="text-red-500">*</span></Label>
                    <Select value={newOrderHat} onValueChange={setNewOrderHat}>
                        <SelectTrigger id="hat-create">
                            <SelectValue placeholder="Üretim Hattı Seçin" />
                        </SelectTrigger>
                        <SelectContent>
                            {hats.map(h => <SelectItem key={h.id} value={h.name}>{h.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="markalama">Markalama</Label>
                    <Input id="markalama" value={newMarkalama} onChange={e => setNewMarkalama(e.target.value)} placeholder="Ürün üzerine yazılacak bilgi" />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="siparis-adet">Toplam Sipariş Adedi</Label>
                    <Input id="siparis-adet" type="number" value={newToplamSiparisAdedi} onChange={e => setNewToplamSiparisAdedi(e.target.value)} placeholder="örn: 100000" />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="target">Toplam Üretim Hedefi <span className="text-red-500">*</span></Label>
                    <Input id="target" type="number" value={newOrderTarget} onChange={e => setNewOrderTarget(e.target.value)} placeholder="örn: 102000" />
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="start-date">Üretim Başlama Tarihi</Label>
                     <Popover>
                        <PopoverTrigger asChild>
                            <Button id="start-date" variant={"outline"} className={cn("w-full justify-start text-left font-normal", !newUretimBaslamaTarihi && "text-muted-foreground")}>
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {newUretimBaslamaTarihi ? format(newUretimBaslamaTarihi, "d MMMM yyyy", { locale: tr }) : <span>Tarih seçin</span>}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={newUretimBaslamaTarihi} onSelect={setNewUretimBaslamaTarihi} initialFocus /></PopoverContent>
                    </Popover>
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="end-date">Üretim Bitiş Tarihi</Label>
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button id="end-date" variant={"outline"} className={cn("w-full justify-start text-left font-normal", !newUretimBitisTarihi && "text-muted-foreground")}>
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {newUretimBitisTarihi ? format(newUretimBitisTarihi, "d MMMM yyyy", { locale: tr }) : <span>Tarih seçin</span>}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={newUretimBitisTarihi} onSelect={setNewUretimBitisTarihi} initialFocus /></PopoverContent>
                    </Popover>
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="termin-date">Termin Tarihi</Label>
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button id="termin-date" variant={"outline"} className={cn("w-full justify-start text-left font-normal", !newTerminTarihi && "text-muted-foreground")}>
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {newTerminTarihi ? format(newTerminTarihi, "d MMMM yyyy", { locale: tr }) : <span>Tarih seçin</span>}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={newTerminTarihi} onSelect={setNewTerminTarihi} initialFocus /></PopoverContent>
                    </Popover>
                </div>
             </div>
             <div className="space-y-2">
                <Label htmlFor="description">Ek Açıklamalar</Label>
                <Textarea id="description" value={newOrderDescription} onChange={e => setNewOrderDescription(e.target.value)} placeholder="İş emri ile ilgili ek notlar veya talimatlar..." />
             </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>İptal</Button>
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
                    {selectedOrder?.hat} hattı için üretilen verileri girin. 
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
                          {machinesForSelectedOrderHat.map(m => (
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

