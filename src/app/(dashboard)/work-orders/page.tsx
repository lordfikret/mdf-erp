
"use client"

import * as React from "react"
import { useStore, type WorkOrder, type Machine, type Department, type Hat } from "@/lib/store"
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
import { MoreHorizontal, PlusCircle, Trash2, Loader2, ChevronDown, Calendar as CalendarIcon, Brain, Printer } from "lucide-react"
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
import { useReactToPrint } from 'react-to-print';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';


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
        workOrders, addWorkOrder, addProductionEntry, updateWorkOrderStatus, updateWorkOrder, deleteWorkOrder,
        departments, hats, machines, hasPermission, dataLoaded,
        fetchWorkOrders, fetchMachines, fetchDepartments, fetchHats,
        getEstimatedCompletionDate,
    } = useStore();
    const { toast } = useToast();

    const printRef = React.useRef<HTMLDivElement>(null);
    const [orderToPrint, setOrderToPrint] = React.useState<WorkOrder | null>(null);

    const handlePrint = useReactToPrint({
        content: () => printRef.current,
        onAfterPrint: () => setOrderToPrint(null),
    });

    React.useEffect(() => {
        if (orderToPrint) {
            handlePrint();
        }
    }, [orderToPrint, handlePrint]);
    
    React.useEffect(() => {
        fetchWorkOrders();
        fetchMachines();
        fetchDepartments();
        fetchHats();
    }, [fetchWorkOrders, fetchMachines, fetchDepartments, fetchHats]);

    const canManage = hasPermission('manage_work_orders');

    const [isCreateDialogOpen, setCreateDialogOpen] = React.useState(false);
    const [isEnterCountDialogOpen, setEnterCountDialogOpen] = React.useState(false);
    const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
    const [isCloseOrderDialogOpen, setCloseOrderDialogOpen] = React.useState(false);

    const [openWorkOrderId, setOpenWorkOrderId] = React.useState<string | null>(null);
    
    // State for count entry
    const [selectedOrder, setSelectedOrder] = React.useState<WorkOrder | null>(null);
    const [entryMachine, setEntryMachine] = React.useState("");
    const [metricValues, setMetricValues] = React.useState<Record<string, string>>({});
    
    // State for closing order
    const [orderToClose, setOrderToClose] = React.useState<WorkOrder | null>(null);
    const [closeNotes, setCloseNotes] = React.useState("");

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

    // State for editing work order
    const [editingOrder, setEditingOrder] = React.useState<WorkOrder | null>(null);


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

    const handleOpenCloseOrderDialog = (order: WorkOrder) => {
        setOrderToClose(order);
        setCloseNotes(order.closeNotes || "");
        setCloseOrderDialogOpen(true);
    }
    
    const handleConfirmCloseOrder = async () => {
        if (!orderToClose) return;
        await updateWorkOrderStatus(orderToClose.id, 'Tamamlandı', closeNotes);
        setCloseOrderDialogOpen(false);
    };
    
    const handleReopenOrder = async (orderId: string) => {
        await updateWorkOrderStatus(orderId, 'Devam Ediyor', ''); // Clear close notes on reopen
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
    
    const handleOpenEditDialog = (order: WorkOrder) => {
        setEditingOrder(order);
        setEditDialogOpen(true);
    }

    const handleUpdateWorkOrder = async (updatedOrderData: Partial<WorkOrder>) => {
        if (!editingOrder) return;
        await updateWorkOrder(editingOrder.id, updatedOrderData);
        setEditDialogOpen(false);
        toast({ title: "Başarılı", description: "İş emri güncellendi." });
    }

    if (!dataLoaded.machines || !dataLoaded.workOrders || !dataLoaded.departments || !dataLoaded.hats) {
        return (
            <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        );
    }
    
    const WorkOrderPrintContent = React.forwardRef<HTMLDivElement, { order: WorkOrder }>(({ order }, ref) => {
        const deptsInHat = departments
            .filter(d => d.hat === order.hat)
            .sort((a,b) => a.sortOrder - b.sortOrder);

        return (
            <div ref={ref} className="p-4 font-sans text-black bg-white">
                <div className="text-center border-b pb-2 mb-4">
                    <h1 className="text-2xl font-bold">İŞ EMRİ DETAYI</h1>
                </div>
                <div className="grid grid-cols-2 gap-x-8 gap-y-2 mb-4 text-sm">
                    <div><span className="font-semibold">İş Emri No:</span> {order.id_custom}</div>
                    <div><span className="font-semibold">Hat:</span> {order.hat}</div>
                    <div><span className="font-semibold">Sipariş No:</span> {order.siparisNumarasi || '—'}</div>
                    <div><span className="font-semibold">Markalama:</span> {order.markalama || '—'}</div>
                    <div><span className="font-semibold">Toplam Üretim Hedefi:</span> {order.target?.toLocaleString() || '—'}</div>
                    <div><span className="font-semibold">Durum:</span> {order.status}</div>
                    <div><span className="font-semibold">Başlama Tarihi:</span> {order.uretimBaslamaTarihi || '—'}</div>
                    <div><span className="font-semibold">Bitiş Tarihi:</span> {order.uretimBitisTarihi || '—'}</div>
                    <div><span className="font-semibold">Termin Tarihi:</span> {order.terminTarihi || '—'}</div>
                </div>
                {order.description && (
                    <div className="text-sm mb-4">
                        <p className="font-semibold">Ek Açıklamalar:</p>
                        <p className="border p-2 rounded-md bg-gray-50">{order.description}</p>
                    </div>
                )}
                {order.closeNotes && (
                    <div className="text-sm mb-4">
                        <p className="font-semibold">Kapanış Notları:</p>
                        <p className="border p-2 rounded-md bg-yellow-50">{order.closeNotes}</p>
                    </div>
                )}
                 <div>
                    <h4 className="font-semibold text-base mb-2 border-t pt-2">Bölüm İlerlemeleri</h4>
                    {deptsInHat.length > 0 ? (
                        <div className="grid grid-cols-2 gap-4">
                        {deptsInHat.map(dept => {
                            const deptProduced = order.producedByDepartment?.[dept.name] || 0;
                            const deptScrap = order.scrapByDepartment?.[dept.name] || 0;
                            const deptProgress = order.target > 0 ? (deptProduced / order.target) * 100 : 0;
                            
                            return (
                            <div key={dept.id} className="p-3 bg-gray-50 rounded-md border text-xs">
                                <p className="font-bold text-sm">{dept.name}</p>
                                <div className="flex justify-between mt-1">
                                    <span>İlerleme:</span>
                                    <span className="font-mono">{deptProduced.toLocaleString()} / {order.target.toLocaleString()} ({deptProgress.toFixed(1)}%)</span>
                                </div>
                                <div className="w-full bg-gray-200 rounded-full h-2.5 mt-1">
                                    <div className="bg-blue-600 h-2.5 rounded-full" style={{ width: `${deptProgress}%` }}></div>
                                </div>
                                <div className="flex justify-between mt-1">
                                    <span>Hurda:</span>
                                    <span className="font-mono">{deptScrap.toLocaleString()} adet</span>
                                </div>
                            </div>
                            )
                        })}
                        </div>
                    ) : (
                        <p className="text-sm text-gray-500">Bu hat için bölüm tanımlanmamış.</p>
                    )}
                </div>
            </div>
        );
    });
    WorkOrderPrintContent.displayName = "WorkOrderPrintContent";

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
                  <TableHead>Durum</TableHead>
                  <TableHead>Markalama</TableHead>
                  <TableHead>Hedef</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Eylemler</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
                {workOrders.map((order) => {
                    const deptsInHat = departments
                        .filter(d => d.hat === order.hat)
                        .sort((a,b) => a.sortOrder - b.sortOrder);
                    const isOpen = openWorkOrderId === order.id;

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
                            <TableCell>{order.markalama || '—'}</TableCell>
                            <TableCell className="font-medium">{order.target.toLocaleString()}</TableCell>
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
                                        <DropdownMenuItem onSelect={() => handleOpenEditDialog(order)}>Düzenle</DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setOrderToPrint(order)}>
                                            <Printer className="mr-2 h-4 w-4" /> Yazdır
                                        </DropdownMenuItem>
                                        <DropdownMenuSeparator />
                                        {order.status !== 'Tamamlandı' ? (
                                        <DropdownMenuItem onSelect={() => handleOpenCloseOrderDialog(order)}>
                                            İş Emrini Kapat
                                        </DropdownMenuItem>
                                        ) : (
                                        <DropdownMenuItem onSelect={() => handleReopenOrder(order.id)}>
                                            İş Emrini Geri Aç
                                        </DropdownMenuItem>
                                        )}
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
                                <TableCell colSpan={6} className="p-0">
                                    <div className="p-4 space-y-4">
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-2 text-sm">
                                            <div><span className="font-semibold text-muted-foreground">Sipariş No:</span> {order.siparisNumarasi || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Toplam Üretim Hedefi:</span> {order.target?.toLocaleString() || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Başlama Tarihi:</span> {order.uretimBaslamaTarihi || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Bitiş Tarihi:</span> {order.uretimBitisTarihi || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Termin Tarihi:</span> {order.terminTarihi || '—'}</div>
                                        </div>
                                        {order.description && (
                                            <div className="text-sm pt-2">
                                                <p className="font-semibold text-muted-foreground">Ek Açıklamalar:</p>
                                                <p className="border p-2 rounded-md bg-background">{order.description}</p>
                                            </div>
                                        )}
                                        {order.closeNotes && (
                                            <div className="text-sm pt-2">
                                                <p className="font-semibold text-muted-foreground">Kapanış Notları:</p>
                                                <p className="border p-2 rounded-md bg-yellow-100 dark:bg-yellow-900/30">{order.closeNotes}</p>
                                            </div>
                                        )}
                                        <div>
                                            <h4 className="font-semibold text-sm mb-2">Bölüm İlerlemeleri</h4>
                                            {deptsInHat.length > 0 ? (
                                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                                {deptsInHat.map(dept => {
                                                    const deptProduced = order.producedByDepartment?.[dept.name] || 0;
                                                    const deptScrap = order.scrapByDepartment?.[dept.name] || 0;
                                                    const deptProgress = order.target > 0 ? (deptProduced / order.target) * 100 : 0;
                                                    const deptInitialScrap = order.initialScrapByDepartment?.[dept.name] || 0;
                                                    const deptRecovered = deptInitialScrap - deptScrap;
                                                    
                                                    const isReworkDept = machines.some(m => m.department === dept.name && m.metricDefinitions.some(def => def.role === 'secondary_scrap'));
                                                    const chartData = [
                                                        { name: 'Geri Kazanılan', value: deptRecovered > 0 ? deptRecovered : 0 },
                                                        { name: 'Nihai Hurda', value: deptScrap },
                                                    ];
                                                    
                                                    return (
                                                    <div key={dept.id} className="p-3 bg-background rounded-md border">
                                                        <p className="font-medium">{dept.name}</p>
                                                        <div className="text-right text-sm text-muted-foreground mt-1 tabular-nums">
                                                            {deptProduced.toLocaleString()} / {order.target.toLocaleString()} ({deptProgress.toFixed(1).replace('.', ',')}%)
                                                        </div>
                                                        <Progress value={deptProgress} className="w-full border mt-2" />
                                                        
                                                        <div className="text-right text-xs text-muted-foreground mt-2 tabular-nums">
                                                            <span>Hurda: {deptScrap.toLocaleString()} ad.</span>
                                                        </div>
                                                        <Progress value={100} className="w-full border mt-1 h-2" indicatorClassName="bg-red-500"/>
                                                        
                                                        {isReworkDept && deptInitialScrap > 0 && (
                                                            <div className="mt-3 pt-3 border-t">
                                                                <h5 className="text-xs font-semibold text-muted-foreground mb-1">İkinci Seçim Analizi</h5>
                                                                <ResponsiveContainer width="100%" height={60}>
                                                                    <LineChart data={chartData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                                                                        <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} />
                                                                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} />
                                                                        <Tooltip contentStyle={{ fontSize: '10px', padding: '2px 8px', borderRadius: 'var(--radius)', backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))' }} />
                                                                        <Line type="monotone" dataKey="value" stroke="hsl(var(--primary))" strokeWidth={2} name="Adet"/>
                                                                    </LineChart>
                                                                </ResponsiveContainer>
                                                            </div>
                                                        )}
                                                         
                                                         <div className="flex items-center gap-1 justify-end text-xs text-muted-foreground mt-2">
                                                            <Brain className="h-3 w-3 text-primary" />
                                                            <span>Tahmini Bitiş:</span>
                                                            <span className="font-semibold">{getEstimatedCompletionDate(order.id, dept.name)}</span>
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

       {/* Create/Edit Work Order Dialog */}
      <Dialog open={isCreateDialogOpen || isEditDialogOpen} onOpenChange={isEditDialogOpen ? setEditDialogOpen : setCreateDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingOrder ? `İş Emrini Düzenle: ${editingOrder.id_custom}` : 'Yeni İş Emri Oluştur'}</DialogTitle>
            <DialogDescription>
              {editingOrder ? 'İş emri detaylarını güncelleyin.' : 'Yeni iş emri için üretim hattı seçip hedef adedi girin.'}
            </DialogDescription>
          </DialogHeader>
          <WorkOrderForm
            key={editingOrder?.id || 'new'}
            initialData={editingOrder}
            hats={hats}
            onSave={(data) => {
                if (editingOrder) {
                    handleUpdateWorkOrder(data);
                } else {
                    handleCreateWorkOrder();
                }
            }}
            setNewState={
                editingOrder ? null : {
                    setNewOrderId, setNewOrderHat, setNewOrderTarget, setNewOrderDescription,
                    setNewSiparisNumarasi, setNewUretimBaslamaTarihi, setNewUretimBitisTarihi,
                    setNewMarkalama, setNewToplamSiparisAdedi, setNewTerminTarihi,
                    newOrderId, newOrderHat, newOrderTarget, newOrderDescription,
                    newSiparisNumarasi, newUretimBaslamaTarihi, newUretimBitisTarihi,
                    newMarkalama, newToplamSiparisAdedi, newTerminTarihi
                }
            }
          />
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
      
      {/* Close Order Dialog */}
      <Dialog open={isCloseOrderDialogOpen} onOpenChange={setCloseOrderDialogOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>İş Emrini Kapat: {orderToClose?.id_custom}</DialogTitle>
                <DialogDescription>İş emrini kapatmak için isteğe bağlı bir not ekleyebilirsiniz.</DialogDescription>
            </DialogHeader>
            <div className="py-4">
                <Label htmlFor="close-notes">Kapanış Notları</Label>
                <Textarea
                    id="close-notes"
                    value={closeNotes}
                    onChange={(e) => setCloseNotes(e.target.value)}
                    placeholder="Örn: Müşteri isteği üzerine erken kapatıldı."
                />
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setCloseOrderDialogOpen(false)}>İptal</Button>
                <Button onClick={handleConfirmCloseOrder}>İş Emrini Kapat</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="hidden">
        {orderToPrint && <WorkOrderPrintContent ref={printRef} order={orderToPrint} />}
      </div>
    </>
  )
}


type WorkOrderFormProps = {
    initialData: WorkOrder | null;
    hats: Hat[];
    onSave: (data: Partial<WorkOrder>) => void;
    setNewState: any; // Simplified for this example
}

function WorkOrderForm({ initialData, hats, onSave, setNewState }: WorkOrderFormProps) {
    const [id_custom, setIdCustom] = React.useState(initialData?.id_custom || setNewState?.newOrderId || "");
    const [hat, setHat] = React.useState(initialData?.hat || setNewState?.newOrderHat || "");
    const [target, setTarget] = React.useState(String(initialData?.target || setNewState?.newOrderTarget || ""));
    const [description, setDescription] = React.useState(initialData?.description || setNewState?.newOrderDescription || "");
    const [siparisNumarasi, setSiparisNumarasi] = React.useState(initialData?.siparisNumarasi || setNewState?.newSiparisNumarasi || "");
    
    // Helper function to safely parse dates
    const parseDateSafe = (dateString: string | undefined): Date | undefined => {
        if (!dateString) return undefined;
        // Attempt to create a date. If it's invalid, return undefined.
        const d = new Date(dateString);
        return isNaN(d.getTime()) ? undefined : d;
    };

    const [uretimBaslamaTarihi, setUretimBaslamaTarihi] = React.useState<Date | undefined>(
        initialData?.uretimBaslamaTarihi ? parseDateSafe(initialData.uretimBaslamaTarihi) : setNewState?.newUretimBaslamaTarihi
    );
    const [uretimBitisTarihi, setUretimBitisTarihi] = React.useState<Date | undefined>(
        initialData?.uretimBitisTarihi ? parseDateSafe(initialData.uretimBitisTarihi) : setNewState?.newUretimBitisTarihi
    );
    const [markalama, setMarkalama] = React.useState(initialData?.markalama || setNewState?.newMarkalama || "");
    const [toplamSiparisAdedi, setToplamSiparisAdedi] = React.useState(String(initialData?.toplamSiparisAdedi || setNewState?.newToplamSiparisAdedi || ""));
    const [terminTarihi, setTerminTarihi] = React.useState<Date | undefined>(
        initialData?.terminTarihi ? parseDateSafe(initialData.terminTarihi) : setNewState?.newTerminTarihi
    );
    
    const { toast } = useToast();

    const handleSubmit = () => {
        if (!id_custom || !hat || !target) {
            toast({ title: "Hata", description: "Lütfen İş Emri No, Hat ve Üretim Hedefi alanlarını doldurun.", variant: "destructive" });
            return;
        }

        const data: Partial<WorkOrder> = {
            id_custom,
            hat,
            target: parseInt(target, 10),
            description,
            siparisNumarasi: siparisNumarasi || undefined,
            toplamSiparisAdedi: toplamSiparisAdedi ? parseInt(toplamSiparisAdedi, 10) : undefined,
            markalama: markalama || undefined,
            uretimBaslamaTarihi: uretimBaslamaTarihi ? format(uretimBaslamaTarihi, 'd MMM yyyy', { locale: tr }) : undefined,
            uretimBitisTarihi: uretimBitisTarihi ? format(uretimBitisTarihi, 'd MMM yyyy', { locale: tr }) : undefined,
            terminTarihi: terminTarihi ? format(terminTarihi, 'd MMM yyyy', { locale: tr }) : undefined,
        };
        onSave(data);
    };

    // Use effect to update local state if setNewState is used (for creation)
    React.useEffect(() => {
        if (setNewState) {
            setIdCustom(setNewState.newOrderId);
            setHat(setNewState.newOrderHat);
            setTarget(setNewState.newOrderTarget);
            setDescription(setNewState.newOrderDescription);
            setSiparisNumarasi(setNewState.newSiparisNumarasi);
            setUretimBaslamaTarihi(setNewState.newUretimBaslamaTarihi);
            setUretimBitisTarihi(setNewState.newUretimBitisTarihi);
            setMarkalama(setNewState.newMarkalama);
            setToplamSiparisAdedi(setNewState.newToplamSiparisAdedi);
            setTerminTarihi(setNewState.newTerminTarihi);
        }
    }, [setNewState]);

    const isEditing = !!initialData;

    return (
        <>
            <div className="grid gap-6 py-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="work-order-id">İş Emri No <span className="text-red-500">*</span></Label>
                        <Input id="work-order-id" value={id_custom} onChange={e => isEditing ? setIdCustom(e.target.value) : setNewState.setNewOrderId(e.target.value)} placeholder="örn: 250001" disabled={isEditing} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="siparis-no">Sipariş Numarası</Label>
                        <Input id="siparis-no" value={siparisNumarasi} onChange={e => isEditing ? setSiparisNumarasi(e.target.value) : setNewState.setNewSiparisNumarasi(e.target.value)} placeholder="Müşteri sipariş no" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="hat-create">Hat <span className="text-red-500">*</span></Label>
                        <Select value={hat} onValueChange={isEditing ? setHat : setNewState.setNewOrderHat} disabled={isEditing}>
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
                        <Input id="markalama" value={markalama} onChange={e => isEditing ? setMarkalama(e.target.value) : setNewState.setNewMarkalama(e.target.value)} placeholder="Ürün üzerine yazılacak bilgi" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="siparis-adet">Toplam Sipariş Adedi</Label>
                        <Input id="siparis-adet" type="number" value={toplamSiparisAdedi} onChange={e => isEditing ? setToplamSiparisAdedi(e.target.value) : setNewState.setNewToplamSiparisAdedi(e.target.value)} placeholder="örn: 100000" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="target">Toplam Üretim Hedefi <span className="text-red-500">*</span></Label>
                        <Input id="target" type="number" value={target} onChange={e => isEditing ? setTarget(e.target.value) : setNewState.setNewOrderTarget(e.target.value)} placeholder="örn: 102000" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="start-date">Üretim Başlama Tarihi</Label>
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button id="start-date" variant={"outline"} className={cn("w-full justify-start text-left font-normal", !uretimBaslamaTarihi && "text-muted-foreground")}>
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {uretimBaslamaTarihi ? format(uretimBaslamaTarihi, "d MMMM yyyy", { locale: tr }) : <span>Tarih seçin</span>}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={uretimBaslamaTarihi} onSelect={isEditing ? setUretimBaslamaTarihi : setNewState.setNewUretimBaslamaTarihi} initialFocus /></PopoverContent>
                        </Popover>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="end-date">Üretim Bitiş Tarihi</Label>
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button id="end-date" variant={"outline"} className={cn("w-full justify-start text-left font-normal", !uretimBitisTarihi && "text-muted-foreground")}>
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {uretimBitisTarihi ? format(uretimBitisTarihi, "d MMMM yyyy", { locale: tr }) : <span>Tarih seçin</span>}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={uretimBitisTarihi} onSelect={isEditing ? setUretimBitisTarihi : setNewState.setNewUretimBitisTarihi} initialFocus /></PopoverContent>
                        </Popover>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="termin-date">Termin Tarihi</Label>
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button id="termin-date" variant={"outline"} className={cn("w-full justify-start text-left font-normal", !terminTarihi && "text-muted-foreground")}>
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {terminTarihi ? format(terminTarihi, "d MMMM yyyy", { locale: tr }) : <span>Tarih seçin</span>}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={terminTarihi} onSelect={isEditing ? setTerminTarihi : setNewState.setNewTerminTarihi} initialFocus /></PopoverContent>
                        </Popover>
                    </div>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="description">Ek Açıklamalar</Label>
                    <Textarea id="description" value={description} onChange={e => isEditing ? setDescription(e.target.value) : setNewState.setNewOrderDescription(e.target.value)} placeholder="İş emri ile ilgili ek notlar veya talimatlar..." />
                </div>
            </div>
            <DialogFooter>
                <Button type="submit" onClick={handleSubmit}>{isEditing ? "Değişiklikleri Kaydet" : "Oluştur"}</Button>
            </DialogFooter>
        </>
    );
}
