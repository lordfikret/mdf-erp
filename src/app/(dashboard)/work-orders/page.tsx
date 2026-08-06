

"use client"

import * as React from "react"
import { useStore, type WorkOrder, type Machine, type Department, type Hat, type Malfunction, type Downtime } from "@/lib/store"
import { collection, query, where, getDocs } from "firebase/firestore"
import { db } from "@/lib/firebase/config"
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
import { MoreHorizontal, PlusCircle, Trash2, Loader2, ChevronDown, Calendar as CalendarIcon, Printer, BrainCircuit, HelpCircle, Search, RefreshCw } from "lucide-react"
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
import { cn, parseTurkishDate } from "@/lib/utils"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { format } from "date-fns"
import { tr } from "date-fns/locale"
import { runWorkOrderAnalysis } from "./actions"
import { type WorkOrderAnalysisInput, type WorkOrderAnalysisOutput } from "@/ai/flows/analyze-work-order-flow"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { renderToStaticMarkup } from 'react-dom/server';
import { type DateRange } from "react-day-picker"
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"


const MetricInput = ({ metric, value, onChange }: { metric: Machine['metricDefinitions'][0], value: string, onChange: (value: string) => void }) => {
    const roleClasses = {
        primary: 'bg-green-50 dark:bg-green-900/30 border-green-500/30 focus-visible:ring-green-400',
        secondary: 'bg-green-50 dark:bg-green-900/30 border-green-500/30 focus-visible:ring-green-400',
        Toplam: 'bg-green-50 dark:bg-green-900/30 border-green-500/30 focus-visible:ring-green-400',
        scrap: 'bg-red-50 dark:bg-red-900/30 border-red-500/30 focus-visible:ring-red-400',
        secondary_scrap: 'bg-red-50 dark:bg-red-900/30 border-red-500/30 focus-visible:ring-red-400',
        salvage: 'bg-blue-50 dark:bg-blue-900/30 border-blue-500/30 focus-visible:ring-blue-400',
        tertiary_salvage: 'bg-purple-50 dark:bg-purple-900/30 border-purple-500/30 focus-visible:ring-purple-400',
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
            return <Input 
                type="number" 
                value={value} 
                onChange={(e) => onChange(e.target.value)} 
                placeholder="0" 
                className={cn(className)} 
                onWheel={(e) => (e.target as HTMLElement).blur()}
                onKeyDown={(e) => {
                    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                      e.preventDefault();
                    }
                }}
            />
    }
}

const generateEstimationTooltip = (order: WorkOrder, machines: Machine[], departments: Department[], malfunctions: Malfunction[], downtimes: Downtime[]): React.ReactNode => {
    if (!order.departmentHourlyCapacities) {
        return "Hesaplama için veri bulunamadı.";
    }

    const deptsInHat = (order.activeDepartments || departments.filter(d => d.hat === order.hat).map(d => d.name))
        .map(deptName => departments.find(d => d.name === deptName))
        .filter(Boolean) as Department[];

    const workingDays = "Pazartesi - Cumartesi";
    const openMalfunctionMachines = new Set(malfunctions.filter(m => m.status === 'Açık').map(m => m.machine));
    const openDowntimeMachines = new Set(downtimes.filter(d => d.status === 'Açık').map(d => d.machine));

    return (
        <div className="text-xs space-y-2 p-2 max-w-sm">
            <p className="font-bold text-center">Tahmini Süre Hesaplama Detayları</p>
            <div className="grid grid-cols-2 gap-1 bg-muted/50 p-2 rounded-md mb-2">
                <p className="font-semibold">Çalışma Günleri:</p>
                <p>{workingDays}</p>
            </div>
            
            {deptsInHat.map(dept => {
                const capacity = order.departmentHourlyCapacities?.[dept.name];
                const produced = (order.producedByDepartment?.[dept.name] || 0) + (order.salvagedByDepartment?.[dept.name] || 0) + (order.tertiarySalvagedByDepartment?.[dept.name] || 0);
                const remaining = order.target - produced;
                const machinesInDept = machines.filter(m => m.department === dept.name);
                
                const nonActiveMachines = machinesInDept
                    .filter(m => openMalfunctionMachines.has(m.name) || openDowntimeMachines.has(m.name))
                    .map(m => `${m.name} (${openMalfunctionMachines.has(m.name) ? 'Arıza' : 'Duruş'})`);

                const deptHours = machinesInDept.find(m => m.workingHoursPerDay)?.workingHoursPerDay || 16;

                let timeString: React.ReactNode = "";
                if (capacity === -1 || (machinesInDept.length > 0 && nonActiveMachines.length === machinesInDept.length)) {
                    timeString = <span className="text-red-500 font-bold">Makineler Arızalı/Duruşta</span>;
                } else if (capacity && capacity > 0 && remaining > 0) {
                    const hours = remaining / capacity;
                    const days = Math.floor(hours / deptHours);
                    const remainingHours = Math.round(hours % deptHours);
                    timeString = `${days} gün ${remainingHours} saat`;
                } else {
                    timeString = <span className="text-green-500 font-bold">Tamamlandı</span>;
                }

                return (
                    <div key={dept.id} className="space-y-1 p-2 border-b last:border-b-0">
                        <div className="flex justify-between items-center">
                            <span className="font-bold text-sm">{dept.name}</span>
                            <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded font-medium">{deptHours} Saat/Gün</span>
                        </div>
                        <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
                            <span className="text-muted-foreground">Kapasite:</span>
                            <span className="font-mono text-right">{capacity && capacity > 0 ? capacity.toLocaleString() : 0} adet/saat</span>
                            <span className="text-muted-foreground">Kalan Üretim:</span>
                            <span className="font-mono text-right">{remaining > 0 ? remaining.toLocaleString() : 0} adet</span>
                            {nonActiveMachines.length > 0 && (
                                <>
                                 <span className="text-muted-foreground">Aktif Olmayan Makineler:</span>
                                 <span className="text-right text-red-500">{nonActiveMachines.join(', ')}</span>
                                </>
                            )}
                            <span className="font-semibold">Tahmini Süre:</span>
                            <span className="font-semibold text-right">{timeString}</span>
                        </div>
                    </div>
                )
            })}
            <div className="text-center pt-2 bg-muted/50 p-2 rounded-md">
                <p className="font-bold">Genel Tahmin: {order.estimatedRemainingTime}</p>
                <p className="text-muted-foreground text-[10px]">(En yavaş bölüme göre hesaplanır)</p>
            </div>
        </div>
    );
};

const PrintableWorkOrder = ({ order, departments, machines }: { order: WorkOrder, departments: Department[], machines: Machine[] }) => {
    if (!order) return null;

    const deptsInHat = (order.activeDepartments || departments.filter(d => d.hat === order.hat).map(d => d.name))
        .map(deptName => departments.find(d => d.name === deptName))
        .filter(Boolean) as Department[];
    
    const formatDate = (dateString: string | undefined | null) => {
        if (!dateString) return '—';
        try {
            const parsedDate = parseTurkishDate(dateString);
            if (!parsedDate || isNaN(parsedDate.getTime())) return dateString;
            return format(parsedDate, "d MMMM yyyy", { locale: tr });
        } catch (e) {
            return dateString;
        }
    }

    const firstDept = deptsInHat.length > 0 ? deptsInHat[0] : null;
    const lastDept = deptsInHat.length > 0 ? deptsInHat[deptsInHat.length - 1] : null;

    const firstMachineProduction = firstDept ? (order.producedByDepartment?.[firstDept.name] || 0) : 0;
    
    const lastMachineGrossProduction = lastDept ? (order.producedByDepartment?.[lastDept.name] || 0) : 0;
    const lastMachineScrap = lastDept ? (order.scrapByDepartment?.[lastDept.name] || 0) : 0;
    const lastMachineSalvaged = lastDept ? (order.salvagedByDepartment?.[lastDept.name] || 0) : 0;
    const lastMachineTertiarySalvaged = lastDept ? (order.tertiarySalvagedByDepartment?.[lastDept.name] || 0) : 0;
    const isLastDeptOptical = lastDept?.name.toLowerCase().includes('optik');
    const lastMachineNetProduction = isLastDeptOptical 
        ? lastMachineGrossProduction - (lastMachineScrap - lastMachineSalvaged - lastMachineTertiarySalvaged) 
        : lastMachineGrossProduction - lastMachineScrap;

    const totalGrossScrap = Object.values(order.scrapByDepartment || {}).reduce((sum, current) => sum + current, 0);
    const totalSalvaged = Object.values(order.salvagedByDepartment || {}).reduce((sum, current) => sum + current, 0);
    const totalTertiarySalvaged = Object.values(order.tertiarySalvagedByDepartment || {}).reduce((sum, current) => sum + current, 0);
    const finalNetScrap = totalGrossScrap - totalSalvaged - totalTertiarySalvaged;
    
    const scrapPercentage = firstMachineProduction > 0 ? (finalNetScrap / firstMachineProduction) * 100 : 0;
    const totalLoss = (firstMachineProduction - lastMachineNetProduction) - finalNetScrap;
    const totalLossPercentage = firstMachineProduction > 0 ? (totalLoss / firstMachineProduction) * 100 : 0;
    const productionEfficiency = firstMachineProduction > 0 ? (lastMachineNetProduction / firstMachineProduction) * 100 : 0;

    return (
        <div className="printable-form-container bg-white text-black p-4">
            <header className="text-center mb-8 border-b-2 border-black pb-4">
                <h1 className="text-3xl font-bold">İŞ EMRİ DETAYI</h1>
            </header>

            <section className="grid grid-cols-2 gap-x-8 gap-y-4 mb-6 border-b border-gray-300 pb-4 text-sm">
                <div><strong className="w-32 inline-block">İş Emri No:</strong> {order.id_custom}</div>
                <div><strong className="w-32 inline-block">Hat:</strong> {order.hat}</div>
                <div><strong className="w-32 inline-block">Sipariş No:</strong> {order.siparisNumarasi || '—'}</div>
                <div><strong className="w-32 inline-block">Markalama:</strong> {order.markalama || '—'}</div>
                <div><strong className="w-32 inline-block">Hedef Üretim:</strong> {order.target?.toLocaleString() || '—'}</div>
                <div><strong className="w-32 inline-block">Durum:</strong> {order.status}</div>
                <div><strong className="w-32 inline-block">Başlama Tarihi:</strong> {formatDate(order.uretimBaslamaTarihi)}</div>
                <div><strong className="w-32 inline-block">Bitiş Tarihi:</strong> {formatDate(order.uretimBitisTarihi)}</div>
                <div><strong className="w-32 inline-block">Termin Tarihi:</strong> {formatDate(order.terminTarihi) || '—'}</div>
                <div><strong className="w-32 inline-block">Tahmini Süre:</strong> {order.estimatedRemainingTime || '—'}</div>
                <div><strong className="w-32 inline-block">Ürün:</strong> {order.urun || '—'}</div>
                <div><strong className="w-32 inline-block">Grain:</strong> {order.grain || '—'}</div>
                <div><strong className="w-32 inline-block">Ceket Malzeme:</strong> {order.ceketMalzeme || '—'}</div>
                <div><strong className="w-32 inline-block">Ülke:</strong> {order.ulke || '—'}</div>
                <div><strong className="w-32 inline-block">Firma Adı:</strong> {order.firmaAdi || '—'}</div>
                <div><strong className="w-32 inline-block">Lak:</strong> {order.lak || '—'}</div>
                <div><strong className="w-32 inline-block">Basınç:</strong> {order.basinc || '—'}</div>
                <div><strong className="w-32 inline-block">Hız:</strong> {order.hiz || '—'}</div>
                <div><strong className="w-32 inline-block">Kapsül Çakma:</strong> {order.kapsulCakmaDerinligi || '—'}</div>
            </section>
            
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
                        const deptSalvaged = order.salvagedByDepartment?.[dept.name] || 0;
                        const deptTertiarySalvaged = order.tertiarySalvagedByDepartment?.[dept.name] || 0;
                        const netProduction = deptProduced;
                        const deptProgress = order.target > 0 ? (netProduction / order.target) * 100 : 0;
                        const isOptical = dept.name.toLowerCase().includes('optik');
                        const scrapLabel = isOptical ? '2. Seçime Girecek' : 'Hurda';
                        const remainingScrapAfterSalvage = isOptical ? deptScrap - deptSalvaged : 0;
                        
                        return (
                        <div key={dept.id} className="p-3 bg-gray-50 rounded-md border text-xs">
                            <p className="font-bold text-sm">{dept.name}</p>
                            <div className="flex justify-between mt-1">
                                <span>İlerleme:</span>
                                <span className="font-mono">{netProduction.toLocaleString()} / {(order.target || 0).toLocaleString()} ({deptProgress.toFixed(1)}%)</span>
                            </div>
                            <div className="flex justify-between mt-1 text-red-600">
                                <span>{scrapLabel}:</span>
                                <span className="font-mono">{deptScrap.toLocaleString()} adet</span>
                            </div>
                            {deptSalvaged > 0 && (
                                <div className="flex justify-between mt-1 text-green-600">
                                    <span>2. Seçim Doğru:</span>
                                    <span className="font-mono">+{deptSalvaged.toLocaleString()} adet</span>
                                </div>
                            )}
                             {isOptical && (
                                <div className="flex justify-between mt-1 text-red-600">
                                    <span>2. Seçimden Kalan Hurda:</span>
                                    <span className="font-mono">{remainingScrapAfterSalvage.toLocaleString()} adet</span>
                                </div>
                            )}
                            {deptTertiarySalvaged > 0 && (
                                <div className="flex justify-between mt-1 text-green-600">
                                    <span>3. Seçim Doğru:</span>
                                    <span className="font-mono">+{deptTertiarySalvaged.toLocaleString()} adet</span>
                                </div>
                            )}
                        </div>
                        )
                    })}
                    </div>
                ) : (
                    <p className="text-sm text-gray-500">Bu hat için bölüm tanımlanmamış.</p>
                )}
            </div>
            
            <div className="mt-4 border-t pt-4">
                <h4 className="font-semibold text-base mb-2 text-center">Üretim Sonucu Özeti</h4>
                <div className="grid grid-cols-7 gap-2 text-center text-xs">
                    <div className="p-2 bg-gray-100 rounded-md"><p className="font-semibold text-gray-600">İlk Makine</p><p className="font-bold text-lg">{firstMachineProduction.toLocaleString()}</p></div>
                    <div className="p-2 bg-gray-100 rounded-md"><p className="font-semibold text-gray-600">Son Makina Üretimi</p><p className="font-bold text-lg text-green-700">{lastMachineNetProduction.toLocaleString()}</p></div>
                    <div className="p-2 bg-gray-100 rounded-md"><p className="font-semibold text-gray-600">Toplam Bildirilen Hurda</p><p className="font-bold text-lg text-red-700">{finalNetScrap.toLocaleString()}</p></div>
                    <div className="p-2 bg-gray-100 rounded-md"><p className="font-semibold text-gray-600">Hurda %</p><p className="font-bold text-lg text-red-700">%{scrapPercentage.toFixed(2).replace('.', ',')}</p></div>
                    <div className={cn("p-2 rounded-md", totalLoss < 0 ? "bg-red-100" : "bg-amber-100")}><p className={cn("font-semibold", totalLoss < 0 ? "text-red-600" : "text-amber-600")}>Kayıp Adet</p><p className={cn("font-bold text-lg", totalLoss < 0 ? "text-red-700" : "text-amber-700")}>{totalLoss.toLocaleString()}</p></div>
                    <div className="p-2 bg-gray-100 rounded-md"><p className="font-semibold text-gray-600">Toplam Kayıp %</p><p className={cn("font-bold text-lg", totalLossPercentage > 0 ? "text-amber-600" : "text-green-600")}>%{totalLossPercentage.toFixed(2).replace('.', ',')}</p></div>
                    <div className="p-2 bg-gray-100 rounded-md"><p className="font-semibold text-gray-600">Üretim Verimi %</p><p className={cn("font-bold text-lg", productionEfficiency < 90 ? "text-amber-600" : "text-green-600")}>%{productionEfficiency.toFixed(2).replace('.', ',')}</p></div>
                </div>
            </div>
        </div>
    );
};

const PrintDialog = ({
    open,
    onOpenChange,
    children,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    children: React.ReactNode;
}) => {
    const handlePrint = () => {
        const content = renderToStaticMarkup(children);
        const printWindow = window.open('', '', 'height=800,width=1200');
        if (printWindow) {
            printWindow.document.write('<html><head><title>İş Emri Yazdır</title>');
            const styles = Array.from(document.styleSheets)
              .map(styleSheet => {
                  try {
                      return Array.from(styleSheet.cssRules)
                          .map(rule => rule.cssText)
                          .join('');
                  } catch (e) {
                      return '';
                  }
              })
              .join('\n');
            printWindow.document.write(`<style>${styles}</style>`);
            printWindow.document.write('</head><body>');
            printWindow.document.write(content);
            printWindow.document.write('</body></html>');
            printWindow.document.close();
            printWindow.focus();
            printWindow.print();
            printWindow.close();
        }
    };
    
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-3xl">
                 <DialogHeader>
                    <DialogTitle>Form Önizleme</DialogTitle>
                    <DialogDescription>Aşağıdaki form yazdırılacak. Onaylıyorsanız yazdırın.</DialogDescription>
                </DialogHeader>
                <div className="max-h-[70vh] overflow-auto border rounded-lg p-2 bg-muted/20">
                    {children}
                </div>
                 <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button>
                    <Button onClick={handlePrint}><Printer className="mr-2 h-4 w-4" /> Yazdır</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};


export default function WorkOrdersPage() {
    const { 
        workOrders, addWorkOrder, addProductionEntry, updateWorkOrderStatus, updateWorkOrder, deleteWorkOrder,
        departments, hats, machines, malfunctions, downtimes, hasPermission, dataLoaded, productionEntries, recalculateAllWorkOrderTotals,
        fetchWorkOrders, fetchDepartments, fetchHats, fetchMachines, fetchMalfunctions, fetchDowntimes, fetchRecentProductionEntries
    } = useStore();
    const { toast } = useToast();
    const machinesByName = React.useMemo(() => new Map(machines.map(m => [m.name, m])), [machines]);

    const getActualProductionForDept = React.useCallback((workOrder: WorkOrder, deptName: string, fallbackProduced: number) => {
      const orderStartDate = workOrder.uretimBaslamaTarihi ? parseTurkishDate(workOrder.uretimBaslamaTarihi) : null;
      const orderEndDate = ((workOrder.status as string) === 'Tamamlandı' || (workOrder.status as string) === 'İptal') && workOrder.uretimBitisTarihi ? parseTurkishDate(workOrder.uretimBitisTarihi) : null;

      const entries = productionEntries.filter(e => {
        const matchesOrder = (e.workOrderId === workOrder.id || (workOrder.id_custom && (e as any).workOrderCustomId === workOrder.id_custom) || e.workOrderId === workOrder.id_custom);
        const matchesDept = (e.department === deptName || e.department?.toLowerCase() === deptName.toLowerCase());
        if (!matchesOrder || !matchesDept) return false;

        const entryDate = e.timestamp ? parseTurkishDate(e.timestamp) : (e.queryTimestamp ? new Date(e.queryTimestamp) : null);
        if (entryDate) {
          if (orderStartDate && entryDate < orderStartDate) return false;
          if (orderEndDate && entryDate > orderEndDate) return false;
        }
        return true;
      });

      if (entries.length === 0) return fallbackProduced;

      let totalNet = 0;
      entries.forEach(entry => {
        const machine = machinesByName.get(entry.machine);
        let gross = 0;
        if (machine?.metricDefinitions) {
          const toplamMetric = machine.metricDefinitions.find(def => def.role === 'Toplam');
          if (toplamMetric) {
            gross = Number(entry.metrics[toplamMetric.name]) || 0;
          } else {
            gross = machine.metricDefinitions
              .filter(def => def.role === 'primary')
              .reduce((sum, def) => sum + (Number(entry.metrics[def.name]) || 0), 0);
          }
        } else {
          const firstNum = Object.values(entry.metrics || {}).find(v => typeof v === 'number');
          gross = (firstNum as number) || 0;
        }
        totalNet += gross;
      });

      return totalNet;
    }, [productionEntries, machinesByName]);
    
    const [date, setDate] = React.useState<DateRange | undefined>(undefined);
    const [selectedHat, setSelectedHat] = React.useState<string>("all");
    const [isFetching, setIsFetching] = React.useState(false);
    const [detailDialogState, setDetailDialogState] = React.useState<{
        isOpen: boolean;
        workOrderId: string;
        workOrderCustomId?: string;
        departmentName: string;
    }>({
        isOpen: false,
        workOrderId: "",
        departmentName: "",
    });

    React.useEffect(() => {
        setIsFetching(true);
        Promise.all([
          fetchWorkOrders(undefined, 50),
          fetchDepartments(),
          fetchHats(),
          fetchMachines(),
          fetchMalfunctions(),
          fetchDowntimes(),
          fetchRecentProductionEntries({ limit: 5000 })
        ]).finally(() => setIsFetching(false));
    }, [fetchWorkOrders, fetchDepartments, fetchHats, fetchMachines, fetchMalfunctions, fetchDowntimes, fetchRecentProductionEntries]);
    
    const handleFetchByDate = () => {
        setIsFetching(true);
        fetchWorkOrders(date).finally(() => setIsFetching(false));
    };

    const handleRecalculate = async () => {
        setIsFetching(true);
        try {
            await recalculateAllWorkOrderTotals();
            toast({
                title: "Başarılı",
                description: "Tüm iş emri verileri yeniden hesaplandı.",
            });
        } catch (error) {
             toast({
                title: "Hata",
                description: "Yeniden hesaplama sırasında bir hata oluştu.",
                variant: "destructive"
            });
        } finally {
            setIsFetching(false);
        }
    };

    const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);
    const [orderToPrint, setOrderToPrint] = React.useState<WorkOrder | null>(null);
    
    const canManage = hasPermission('manage_work_orders');

    const [isCreateDialogOpen, setCreateDialogOpen] = React.useState(false);
    const [isEnterCountDialogOpen, setEnterCountDialogOpen] = React.useState(false);
    const [isCloseOrderDialogOpen, setCloseOrderDialogOpen] = React.useState(false);
    const [isAnalysisDialogOpen, setAnalysisDialogOpen] = React.useState(false);
    const [isAnalyzing, setIsAnalyzing] = React.useState(false);
    const [analysisResult, setAnalysisResult] = React.useState<WorkOrderAnalysisOutput | null>(null);
    
    const [openWorkOrderId, setOpenWorkOrderId] = React.useState<string | null>(null);
    
    // State for count entry
    const [selectedOrder, setSelectedOrder] = React.useState<WorkOrder | null>(null);
    const [entryMachine, setEntryMachine] = React.useState("");
    const [metricValues, setMetricValues] = React.useState<Record<string, string>>({});
    
    // State for closing order
    const [orderToClose, setOrderToClose] = React.useState<WorkOrder | null>(null);
    const [closeNotes, setCloseNotes] = React.useState("");
    
    // State for editing work order
    const [editingOrder, setEditingOrder] = React.useState<WorkOrder | null>(null);

    const filteredWorkOrders = React.useMemo(() => {
        if (selectedHat === "all") {
            return workOrders;
        }
        return workOrders.filter(wo => wo.hat === selectedHat);
    }, [workOrders, selectedHat]);
    

    const machinesForSelectedOrderHat = React.useMemo(() => {
        if (!selectedOrder) return [];
        const activeDepts = selectedOrder.activeDepartments || departments.filter(d => d.hat === selectedOrder.hat).map(d => d.name);
        return machines
            .filter(m => activeDepts.includes(m.department))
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

    const handleDelete = async (order: WorkOrder) => {
      const result = await deleteWorkOrder(order.id);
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
        setCreateDialogOpen(true);
    }

    const handleUpdateWorkOrder = async (updatedOrderData: Partial<WorkOrder>) => {
        if (!editingOrder) return;
        await updateWorkOrder(editingOrder.id, updatedOrderData);
        setEditingOrder(null);
        setCreateDialogOpen(false);
        toast({ title: "Başarılı", description: "İş emri güncellendi." });
    }

    const handleAddWorkOrder = async (newOrderData: Partial<WorkOrder>) => {
        await addWorkOrder(newOrderData as any);
        setCreateDialogOpen(false);
        toast({ title: "Başarılı", description: "Yeni iş emri oluşturuldu." });
    }

    const handleAnalyzeWorkOrder = async (order: WorkOrder) => {
        if (!order) return;
        setSelectedOrder(order);
        setIsAnalyzing(true);
        setAnalysisResult(null);
        setAnalysisDialogOpen(true);

        try {
            const result = await runWorkOrderAnalysis({ workOrder: order });
            setAnalysisResult(result);
        } catch (error) {
            console.error("AI analysis failed:", error);
            toast({
                title: "Analiz Başarısız",
                description: "Yapay zeka analizi sırasında bir hata oluştu.",
                variant: "destructive",
            });
            setAnalysisDialogOpen(false);
        } finally {
            setIsAnalyzing(false);
        }
    };

    const handlePrepareForPrint = (order: WorkOrder) => {
        // Find the most up-to-date version of the order from the state
        const currentOrder = workOrders.find(wo => wo.id === order.id);
        setOrderToPrint(currentOrder || order);
        setIsPrintDialogOpen(true);
    };

    const calculateBottleneckHours = (workOrder: WorkOrder): number => {
        if (!workOrder.departmentHourlyCapacities) {
            return 0;
        }

        let maxHours = 0;
        const depts = (workOrder.activeDepartments || Object.keys(workOrder.departmentHourlyCapacities));

        if (depts.length === 0) {
            return 0;
        }

        for (const deptName of depts) {
            const produced = (workOrder.producedByDepartment?.[deptName] || 0) + (workOrder.salvagedByDepartment?.[deptName] || 0) + (workOrder.tertiarySalvagedByDepartment?.[deptName] || 0);
            
            if (produced < workOrder.target) {
                const capacity = workOrder.departmentHourlyCapacities[deptName];
                if (capacity === -1) {
                    return Infinity; // Represents a complete stop, max pressure
                }
                if (capacity > 0) {
                    const remaining = workOrder.target - produced;
                    const hours = remaining / capacity;
                    if (hours > maxHours) {
                        maxHours = hours;
                    }
                }
            }
        }
        return maxHours;
    };

    if (!dataLoaded.machines || !dataLoaded.workOrders || !dataLoaded.departments || !dataLoaded.hats) {
        return (
            <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        );
    }
    
  return (
    <TooltipProvider>
      <div className="flex flex-col gap-8">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold">İş Emirleri</h1>
            <p className="text-muted-foreground">
              Üretim iş emirlerini üretim hatlarına göre oluşturun ve takip edin.
            </p>
          </div>
          <div className="flex items-center flex-wrap gap-2">
            <Popover>
                <PopoverTrigger asChild>
                <Button
                    id="date"
                    variant={"outline"}
                    className={cn(
                    "w-[260px] justify-start text-left font-normal",
                    !date && "text-muted-foreground"
                    )}
                >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date?.from ? (
                    date.to ? (
                        <>
                            {format(date.from, "d MMM, yyyy", { locale: tr })} -{" "}
                            {format(date.to, "d MMM, yyyy", { locale: tr })}
                        </>
                    ) : (
                        format(date.from, "d MMM, yyyy", { locale: tr })
                    )
                    ) : (
                    <span>Tarih aralığı seçin</span>
                    )}
                </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                    initialFocus
                    mode="range"
                    defaultMonth={date?.from}
                    selected={date}
                    onSelect={setDate}
                    numberOfMonths={2}
                    locale={tr}
                />
                </PopoverContent>
            </Popover>
             <Button onClick={handleFetchByDate} disabled={isFetching || !date}>
              {isFetching ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Search className="mr-2 h-4 w-4" />
              )}
              Raporu Getir
            </Button>
            {hasPermission('recalculate_work_order_totals') && (
                 <Button onClick={handleRecalculate} disabled={isFetching} variant="destructive">
                  {isFetching ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="mr-2 h-4 w-4" />
                  )}
                  Tüm İş Emri Verilerini Yeniden Hesapla
                </Button>
            )}
            {canManage && (
              <Button onClick={() => {
                  setEditingOrder(null);
                  setCreateDialogOpen(true)
              }}>
                <PlusCircle className="h-4 w-4 mr-2" />
                Yeni İş Emri Oluştur
              </Button>
            )}
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>İş Emirleri Listesi</CardTitle>
            <CardDescription className="flex justify-between items-center">
              <span>Devam eden, bekleyen ve tamamlanmış iş emirleri.</span>
              <div className="flex items-center gap-2">
                <Button 
                    variant={selectedHat === "all" ? "default" : "outline"}
                    onClick={() => setSelectedHat("all")}
                    size="sm"
                >
                    Tüm Hatlar
                </Button>
                {hats.map(hat => (
                    <Button 
                        key={hat.id} 
                        variant={selectedHat === hat.name ? "default" : "outline"}
                        onClick={() => setSelectedHat(hat.name)}
                        size="sm"
                    >
                        {hat.name}
                    </Button>
                ))}
              </div>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[150px]">İş Emri No</TableHead>
                  <TableHead>Hat</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead>Başlama Tarihi</TableHead>
                  <TableHead>Kapanış Zamanı</TableHead>
                  <TableHead>Markalama</TableHead>
                  <TableHead>Hedef</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Eylemler</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
                {filteredWorkOrders.map((order) => {
                    const deptsInHat = (order.activeDepartments || departments.filter(d => d.hat === order.hat).map(d => d.name))
                        .map(deptName => departments.find(d => d.name === deptName))
                        .filter((d): d is Department => !!d)
                        .sort((a, b) => a.sortOrder - b.sortOrder);

                    const isOpen = openWorkOrderId === order.id;

                    const firstDept = deptsInHat.length > 0 ? deptsInHat[0] : null;
                    const lastDept = deptsInHat.length > 0 ? deptsInHat[deptsInHat.length - 1] : null;
                    
                    const firstMachineProduction = firstDept ? (order.producedByDepartment?.[firstDept.name] || 0) : 0;
                    
                    const lastMachineGrossProduction = lastDept ? (order.producedByDepartment?.[lastDept.name] || 0) : 0;
                    const lastMachineScrap = lastDept ? (order.scrapByDepartment?.[lastDept.name] || 0) : 0;
                    const lastMachineSalvaged = lastDept ? (order.salvagedByDepartment?.[lastDept.name] || 0) : 0;
                    const lastMachineTertiarySalvaged = lastDept ? (order.tertiarySalvagedByDepartment?.[lastDept.name] || 0) : 0;
                    const isLastDeptOptical = lastDept?.name.toLowerCase().includes('optik');
                    const lastMachineNetProduction = lastDept ? (isLastDeptOptical ? lastMachineGrossProduction - (lastMachineScrap - lastMachineSalvaged - lastMachineTertiarySalvaged) : lastMachineGrossProduction - lastMachineScrap) : 0;

                    const totalGrossScrap = Object.values(order.scrapByDepartment || {}).reduce((sum, current) => sum + current, 0);
                    const totalSalvaged = Object.values(order.salvagedByDepartment || {}).reduce((sum, current) => sum + current, 0);
                    const totalTertiarySalvaged = Object.values(order.tertiarySalvagedByDepartment || {}).reduce((sum, current) => sum + current, 0);
                    const finalNetScrap = totalGrossScrap - totalSalvaged - totalTertiarySalvaged;
                    
                    const scrapPercentage = firstMachineProduction > 0 ? (finalNetScrap / firstMachineProduction) * 100 : 0;
                    const totalLoss = (firstMachineProduction - lastMachineNetProduction) - finalNetScrap;
                    const totalLossPercentage = firstMachineProduction > 0 ? (totalLoss / firstMachineProduction) * 100 : 0;
                    const productionEfficiency = firstMachineProduction > 0 ? (lastMachineNetProduction / firstMachineProduction) * 100 : 0;

                    const summaryTooltipContent = (
                        <div className="text-xs space-y-1">
                            <p><b>İlk Makine Üretimi:</b> {firstDept?.name ? `(${firstDept.name})` : ''}</p>
                            <p><b>Son Makina Net Üretimi:</b> {lastDept?.name ? `(${lastDept.name})` : ''}</p>
                            <p><b>Toplam Bildirilen Hurda:</b> Tüm Hurda Rolleri Toplamı</p>
                            <p><b>Kayıp Adet:</b> (İlk Makine Üretimi - Son Makina Net Üretimi) - Toplam Bildirilen Hurda</p>
                        </div>
                    );

                    const bottleneckHours = calculateBottleneckHours(order);
                    
                    const orderProductionEntries = productionEntries.filter(p => p.workOrderId === order.id);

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
                            <TableCell>{order.uretimBaslamaTarihi || '—'}</TableCell>
                            <TableCell>{order.kapanisZamani ? new Date(order.kapanisZamani).toLocaleString('tr-TR') : '—'}</TableCell>
                            <TableCell>{order.markalama || '—'}</TableCell>
                            <TableCell className="font-medium">{order.target.toLocaleString()}</TableCell>
                            <TableCell className="text-right">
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
                                     <DropdownMenuItem onSelect={() => handleAnalyzeWorkOrder(order)}>
                                        <BrainCircuit className="mr-2 h-4 w-4" /> Yapay Zeka ile Analiz Et
                                    </DropdownMenuItem>
                                    {canManage && (
                                    <>
                                        <DropdownMenuItem onSelect={() => handleOpenEditDialog(order)}>Düzenle</DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => handlePrepareForPrint(order)}>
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
                                        <DropdownMenuItem className="text-destructive focus:text-destructive-foreground" onSelect={() => handleDelete(order)}>
                                            <Trash2 className="mr-2 h-4 w-4" />
                                            Sil
                                        </DropdownMenuItem>
                                    </>
                                    )}
                                </DropdownMenuContent>
                                </DropdownMenu>
                            </TableCell>
                        </TableRow>
                        <CollapsibleContent asChild>
                            <TableRow className="bg-muted/50 hover:bg-muted/50">
                                <TableCell colSpan={8} className="p-0">
                                    <div className="p-4 space-y-4">
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-2 text-sm">
                                            <div><span className="font-semibold text-muted-foreground">Sipariş No:</span> {order.siparisNumarasi || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Toplam Sipariş Adedi:</span> {order.toplamSiparisAdedi?.toLocaleString() || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Başlama Tarihi:</span> {order.uretimBaslamaTarihi || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Bitiş Tarihi:</span> {order.uretimBitisTarihi || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Termin Tarihi:</span> {order.terminTarihi || '—'}</div>
                                            <div className="flex items-center gap-2">
                                                <span className="font-semibold text-muted-foreground">Tahmini Kalan Süre:</span>
                                                <span>{order.estimatedRemainingTime || '—'}</span>
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <Button variant="ghost" size="icon" className="h-5 w-5">
                                                            <HelpCircle className="h-4 w-4 text-muted-foreground" />
                                                        </Button>
                                                    </TooltipTrigger>
                                                    <TooltipContent side="bottom">
                                                        {generateEstimationTooltip(order, machines, departments, malfunctions, downtimes)}
                                                    </TooltipContent>
                                                </Tooltip>
                                            </div>
                                            <div><span className="font-semibold text-muted-foreground">Ürün:</span> {order.urun || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Grain:</span> {order.grain || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Ceket Malzeme:</span> {order.ceketMalzeme || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Ülke:</span> {order.ulke || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Firma Adı:</span> {order.firmaAdi || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Lak:</span> {order.lak || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Basınç:</span> {order.basinc || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Hız:</span> {order.hiz || '—'}</div>
                                            <div><span className="font-semibold text-muted-foreground">Kapsül Çakma Derinliği:</span> {order.kapsulCakmaDerinligi || '—'}</div>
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
                                                    const machine = machines.find(m => m.department === dept.name);
                                                    const deptProduced = getActualProductionForDept(order, dept.name, order.producedByDepartment?.[dept.name] || 0);
                                                    const deptScrap = order.scrapByDepartment?.[dept.name] || 0;
                                                    const deptSalvaged = (order.salvagedByDepartment?.[dept.name] || 0);
                                                    const deptTertiarySalvaged = (order.tertiarySalvagedByDepartment?.[dept.name] || 0);
                                                    
                                                    const netProduction = deptProduced;
                                                    const deptProgress = order.target > 0 ? (netProduction / order.target) * 100 : 0;
                                                    const scrapTotalInput = netProduction + deptScrap;
                                                    const scrapPercentage = scrapTotalInput > 0 ? (deptScrap / scrapTotalInput) * 100 : 0;
                                                    
                                                    const hasExtraSalvage = deptSalvaged > 0 || deptTertiarySalvaged > 0;

                                                    const isOptical = dept.name.toLowerCase().includes('optik');
                                                    const scrapLabel = isOptical ? '2. Seçime Girecek' : 'Hurda';
                                                    
                                                    const remainingScrapAfterSalvage = isOptical ? deptScrap - deptSalvaged : 0;

                                                    const capacity = order.departmentHourlyCapacities?.[dept.name];
                                                    let deptRemainingHours = 0;
                                                    if (capacity === -1) {
                                                        deptRemainingHours = Infinity;
                                                    } else if (capacity && capacity > 0) {
                                                        const remainingToProduce = order.target - netProduction;
                                                        if (remainingToProduce > 0) {
                                                            deptRemainingHours = remainingToProduce / capacity;
                                                        }
                                                    }

                                                    let timePressurePercentage = 0;
                                                    if (bottleneckHours > 0 && bottleneckHours !== Infinity) {
                                                        timePressurePercentage = (deptRemainingHours / bottleneckHours) * 100;
                                                    } else if (bottleneckHours === Infinity && deptRemainingHours === Infinity) {
                                                        timePressurePercentage = 100;
                                                    } else if (netProduction >= order.target) {
                                                        timePressurePercentage = 0; // Completed
                                                    }

                                                    const netProductionDisplay = isOptical
                                                        ? deptProduced - (deptScrap - deptSalvaged - deptTertiarySalvaged)
                                                        : deptProduced - deptScrap;


                                                    return (
                                                    <div key={dept.id} className="p-3 bg-background rounded-md border space-y-3">
                                                        <div>
                                                            <p className="font-medium">{dept.name}</p>
                                                            <div className="text-right text-sm text-muted-foreground mt-1 tabular-nums">
                                                                {netProduction.toLocaleString()} / {order.target.toLocaleString()} ({deptProgress.toFixed(2).replace('.', ',')}%)
                                                            </div>
                                                            <Progress value={deptProgress} className="w-full border mt-2" />
                                                            
                                                            <div className="text-right text-xs mt-2 tabular-nums">
                                                                <span className="text-red-600">{scrapLabel}: {deptScrap.toLocaleString()} ad. ({scrapPercentage.toFixed(2).replace('.', ',')}%)</span>
                                                            </div>
                                                            <Progress value={scrapPercentage} className="w-full border mt-1 h-2" indicatorClassName="bg-destructive"/>

                                                            <div className="text-right text-xs mt-2 tabular-nums">
                                                                <span className="text-cyan-600 dark:text-cyan-400">Süre Yükü</span>
                                                            </div>
                                                            <Progress 
                                                                value={timePressurePercentage} 
                                                                className="w-full border mt-1 h-2" 
                                                                indicatorClassName="bg-cyan-500"
                                                                title={`Bu bölümün tamamlama süresi, hattaki en yavaş bölüme göre %${timePressurePercentage.toFixed(1)} kadar.`}
                                                            />

                                                            <div className="text-right text-xs mt-2 tabular-nums flex justify-between items-center">
                                                                <span className="text-amber-600 dark:text-amber-400">Tahmini Kalan Süre</span>
                                                                <span className="font-mono text-muted-foreground">
                                                                    {(() => {
                                                                        if (deptRemainingHours <= 0) return "Bitti";
                                                                        if (deptRemainingHours === Infinity) return "Arızalı";
                                                                        const dailyWorkHours = machine?.workingHoursPerDay || 16;
                                                                        const days = Math.floor(deptRemainingHours / dailyWorkHours);
                                                                        const remainingHours = Math.round(deptRemainingHours % dailyWorkHours);
                                                                        return `${days}g ${remainingHours}s`;
                                                                    })()}
                                                                </span>
                                                            </div>
                                                            <Progress
                                                                value={timePressurePercentage}
                                                                className="w-full border mt-1 h-2"
                                                                indicatorClassName="bg-amber-500"
                                                                title={`Tahmini kalan süre: ${(() => {
                                                                    if (deptRemainingHours <= 0) return "Tamamlandı";
                                                                    if (deptRemainingHours === Infinity) return "Makineler arızalı olduğu için hesaplanamıyor";
                                                                    const dailyWorkHours = machine?.workingHoursPerDay || 16;
                                                                    const days = Math.floor(deptRemainingHours / dailyWorkHours);
                                                                    const remainingHours = Math.round(deptRemainingHours % dailyWorkHours);
                                                                    return `${days} gün ${remainingHours} saat`;
                                                                })()}`}
                                                            />
                                                            <div className="text-right text-xs mt-2 tabular-nums flex justify-between items-center">
                                                                <span className="font-semibold text-green-600 dark:text-green-500">Son Makina Net Üretimi</span>
                                                                <span className="font-mono font-bold text-lg text-green-600 dark:text-green-500">
                                                                    {netProductionDisplay.toLocaleString()}
                                                                </span>
                                                            </div>
                                                            <div className="mt-2.5 pt-2 border-t border-dashed flex justify-end">
                                                                <Button 
                                                                    variant="ghost" 
                                                                    size="sm" 
                                                                    className="h-6 px-2 text-[10px] text-primary hover:text-primary/80 font-medium"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setDetailDialogState({
                                                                            isOpen: true,
                                                                            workOrderId: order.id,
                                                                            workOrderCustomId: order.id_custom,
                                                                            departmentName: dept.name
                                                                        });
                                                                    }}
                                                                >
                                                                    <Search className="h-3 w-3 mr-1" />
                                                                    Detayları Gör
                                                                </Button>
                                                            </div>
                                                        </div>

                                                        {hasExtraSalvage && (
                                                          <div className="p-2 bg-green-50 dark:bg-green-900/20 rounded-md text-xs space-y-1">
                                                              <p className="font-semibold text-center text-green-700 dark:text-green-400">Optik Ekstra Seçim</p>
                                                              {deptSalvaged > 0 && (
                                                                  <div className="flex justify-between mt-1 text-green-600 dark:text-green-500">
                                                                      <span>2. Seçim Doğru:</span>
                                                                      <span className="font-mono">+{deptSalvaged.toLocaleString()} ad.</span>
                                                                  </div>
                                                              )}
                                                              {isOptical && (
                                                                  <div className="flex justify-between mt-1 text-red-600 dark:text-red-500">
                                                                      <span>2. Seçimden Kalan Hurda:</span>
                                                                      <span className="font-mono">{remainingScrapAfterSalvage.toLocaleString()} ad.</span>
                                                                  </div>
                                                              )}
                                                              {deptTertiarySalvaged > 0 && (
                                                                  <div className="flex justify-between mt-1 text-green-600 dark:text-green-500">
                                                                      <span>3. Seçim Doğru:</span>
                                                                      <span className="font-mono">+{deptTertiarySalvaged.toLocaleString()} ad.</span>
                                                                  </div>
                                                              )}
                                                          </div>
                                                        )}
                                                    </div>
                                                    )
                                                })}
                                                </div>
                                            ) : (
                                                <p className="text-sm text-muted-foreground">Bu hat için bölüm tanımlanmamış.</p>
                                            )}
                                        </div>
                                        <div className="border bg-background p-4 rounded-lg mt-4">
                                             <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <h4 className="font-semibold text-base mb-3 text-center cursor-help">Üretim Sonucu Özeti</h4>
                                                </TooltipTrigger>
                                                <TooltipContent side="bottom">
                                                    {summaryTooltipContent}
                                                </TooltipContent>
                                            </Tooltip>
                                            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 text-sm">
                                                <div className="flex flex-col items-center justify-center p-2 rounded-md bg-muted/50 text-center">
                                                    <span className="text-xs text-muted-foreground">İlk Makine Üretimi</span>
                                                    <span className="font-bold text-lg">{firstMachineProduction.toLocaleString()}</span>
                                                    <span className="text-xs text-muted-foreground">{firstDept?.name || 'N/A'}</span>
                                                </div>
                                                <div className="flex flex-col items-center justify-center p-2 rounded-md bg-muted/50 text-center">
                                                    <span className="text-xs text-muted-foreground">Son Makina Net Üretimi</span>
                                                    <span className="font-bold text-lg text-green-600">{lastMachineNetProduction.toLocaleString()}</span>
                                                    <span className="text-xs text-muted-foreground">{lastDept?.name || 'N/A'}</span>
                                                </div>
                                                <div className="flex flex-col items-center justify-center p-2 rounded-md bg-muted/50 text-center">
                                                    <span className="text-xs text-muted-foreground">Toplam Bildirilen Hurda</span>
                                                    <span className="font-bold text-lg text-red-600">{finalNetScrap.toLocaleString()}</span>
                                                </div>
                                                <div className="flex flex-col items-center justify-center p-2 rounded-md bg-muted/50 text-center">
                                                    <span className="text-xs text-muted-foreground">Hurda Yüzdesi</span>
                                                    <span className="font-bold text-lg text-red-600">%{scrapPercentage.toFixed(2).replace('.', ',')}</span>
                                                </div>
                                                <div className="flex flex-col items-center justify-center p-2 rounded-md bg-muted/50 text-center">
                                                    <span className="text-xs text-muted-foreground">Kayıp Adet</span>
                                                    <span className={cn("font-bold text-lg", totalLoss < 0 ? "text-destructive" : "text-amber-600")}>{totalLoss.toLocaleString()}</span>
                                                </div>
                                                <div className="flex flex-col items-center justify-center p-2 rounded-md bg-muted/50 text-center">
                                                    <span className="text-xs text-muted-foreground">Toplam Kayıp %</span>
                                                    <span className={cn("font-bold text-lg", totalLossPercentage > 0 ? "text-amber-600" : "text-green-600")}>
                                                        %{totalLossPercentage.toFixed(2).replace('.', ',')}
                                                    </span>
                                                </div>
                                                <div className="flex flex-col items-center justify-center p-2 rounded-md bg-muted/50 text-center">
                                                    <span className="text-xs text-muted-foreground">Üretim Verimi %</span>
                                                    <span className={cn("font-bold text-lg", productionEfficiency < 90 ? "text-amber-600" : "text-green-600")}>
                                                        %{productionEfficiency.toFixed(2).replace('.', ',')}
                                                    </span>
                                                </div>
                                            </div>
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

       <Dialog open={isCreateDialogOpen} onOpenChange={(open) => {
        if (!open) {
            setEditingOrder(null);
        }
        setCreateDialogOpen(open);
       }}>
        <WorkOrderDialogContent
            key={editingOrder?.id || 'new'}
            editingOrder={editingOrder}
            hats={hats}
            departments={departments}
            onAddWorkOrder={handleAddWorkOrder}
            onUpdateWorkOrder={handleUpdateWorkOrder}
        />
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

       <Dialog open={isAnalysisDialogOpen} onOpenChange={setAnalysisDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
                <BrainCircuit /> Yapay Zeka İş Emri Analizi ({selectedOrder?.id_custom})
            </DialogTitle>
            <DialogDescription>
              {isAnalyzing
                ? "Yapay zeka, seçilen iş emrinin verilerini analiz ediyor..."
                : "Yapay zeka, iş emri verilerini analiz etti."}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-6 max-h-[60vh] overflow-y-auto pr-4">
            {isAnalyzing && (
              <div className="flex flex-col items-center justify-center gap-4 p-8">
                <Loader2 className="h-10 w-10 animate-spin text-primary" />
                <p className="text-muted-foreground">Analiz ediliyor, lütfen bekleyin...</p>
              </div>
            )}
            {analysisResult && (
              <div className="space-y-4">
                <div>
                    <h3 className="font-semibold mb-2 text-lg">Genel Değerlendirme</h3>
                    <p className="text-sm text-muted-foreground bg-muted/50 p-4 rounded-md whitespace-pre-wrap">{analysisResult.overallAssessment}</p>
                </div>
                 <div>
                    <h3 className="font-semibold mb-2 text-lg text-green-600">Olumlu Yönler</h3>
                    <ul className="space-y-2 list-disc list-inside">
                        {analysisResult.positives.map((item, index) => (
                            <li key={index} className="text-sm text-muted-foreground">{item}</li>
                        ))}
                    </ul>
                </div>
                <div>
                    <h3 className="font-semibold mb-2 text-lg text-destructive">Geliştirilecek Alanlar ve Riskler</h3>
                    <ul className="space-y-2 list-disc list-inside">
                        {analysisResult.risks.map((item, index) => (
                            <li key={index} className="text-sm text-muted-foreground">{item}</li>
                        ))}
                    </ul>
                </div>
                 <div>
                    <h3 className="font-semibold mb-2 text-lg text-blue-600">Önerilen Aksiyonlar</h3>
                    <ul className="space-y-2 list-disc list-inside">
                        {analysisResult.suggestions.map((item, index) => (
                            <li key={index} className="text-sm text-muted-foreground">{item}</li>
                        ))}
                    </ul>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAnalysisDialogOpen(false)}>Kapat</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <PrintDialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
        {orderToPrint && <PrintableWorkOrder order={orderToPrint} departments={departments} machines={machines} />}
      </PrintDialog>

      <ProductionEntriesDetailDialog 
        isOpen={detailDialogState.isOpen}
        onOpenChange={(open) => setDetailDialogState(prev => ({ ...prev, isOpen: open }))}
        workOrderId={detailDialogState.workOrderId}
        workOrderCustomId={detailDialogState.workOrderCustomId}
        departmentName={detailDialogState.departmentName}
      />

    </TooltipProvider>
  )
}

interface ProductionEntriesDetailDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  workOrderId: string;
  workOrderCustomId?: string;
  departmentName: string;
}

function ProductionEntriesDetailDialog({
  isOpen,
  onOpenChange,
  workOrderId,
  workOrderCustomId,
  departmentName
}: ProductionEntriesDetailDialogProps) {
  const { hasPermission, deleteProductionEntry } = useStore();
  const { toast } = useToast();
  const [entries, setEntries] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(false);
  
  const canDelete = hasPermission('manage_work_orders');

  React.useEffect(() => {
    if (!isOpen || !workOrderId || !departmentName) return;
    
    async function fetchEntries() {
      setLoading(true);
      try {
        const q = query(
          collection(db, "productionEntries"),
          where("workOrderId", "==", workOrderId),
          where("department", "==", departmentName)
        );
        const snapshot = await getDocs(q);
        const loaded = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));

        // Client-side sort by timestamp descending
        loaded.sort((a: any, b: any) => {
          const dateA = a.queryTimestamp ? new Date(a.queryTimestamp).getTime() : (parseTurkishDate(a.timestamp)?.getTime() || 0);
          const dateB = b.queryTimestamp ? new Date(b.queryTimestamp).getTime() : (parseTurkishDate(b.timestamp)?.getTime() || 0);
          return dateB - dateA;
        });

        setEntries(loaded);
      } catch (err) {
        console.error("Error fetching details:", err);
      } finally {
        setLoading(false);
      }
    }

    fetchEntries();
  }, [isOpen, workOrderId, departmentName]);

  const handleDelete = async (entryId: string) => {
    if (window.confirm("Bu üretim girişini silmek istediğinize emin misiniz? Bu işlem iş emri toplamlarını da güncelleyecektir.")) {
      try {
        await deleteProductionEntry(entryId);
        setEntries(prev => prev.filter(e => e.id !== entryId));
        toast({
          title: "Başarılı",
          description: "Üretim girişi başarıyla silindi ve iş emri toplamları güncellendi.",
        });
      } catch (err) {
        toast({
          title: "Hata",
          description: "Silme işlemi sırasında bir hata oluştu.",
          variant: "destructive",
        });
      }
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center justify-between">
            <span>Üretim Giriş Detayları</span>
            {workOrderCustomId && (
              <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded font-mono">
                {workOrderCustomId}
              </span>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs">
            <strong>{departmentName}</strong> bölümüne girilen üretim kayıtlarının detaylı listesi (En son eklenenler önce).
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto min-h-[200px] border rounded-md bg-slate-50/50 dark:bg-slate-900/10 p-3 space-y-2.5">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-48 gap-2">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <span className="text-xs text-muted-foreground">Veriler çekiliyor...</span>
            </div>
          ) : entries.length === 0 ? (
            <div className="flex items-center justify-center h-48 text-xs text-muted-foreground">
              Bu bölüme henüz bir üretim girişi yapılmamış.
            </div>
          ) : (
            entries.map((entry) => {
              const operatorName = entry.operator || entry.metrics?.['Operatör'] || entry.metrics?.['Operatör Adı'] || "Bilinmiyor";
              return (
                <div key={entry.id} className="p-2.5 bg-background border rounded-md shadow-sm space-y-1.5 text-[11px]">
                  <div className="flex justify-between items-center border-b pb-1 border-slate-100 dark:border-slate-800">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">{entry.machine}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground font-mono">{entry.timestamp}</span>
                      {canDelete && (
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-5 w-5 text-muted-foreground hover:text-red-600 transition-colors"
                          onClick={() => handleDelete(entry.id)}
                          title="Üretim Girişini Sil"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-[10px]">
                    <span className="text-slate-500">Operatör: <strong className="text-slate-700 dark:text-slate-300">{operatorName}</strong></span>
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {Object.entries(entry.metrics || {}).map(([key, val]) => {
                      if (val === 0 || val === "" || val === undefined || val === null) return null;
                      const isAlertVal = key.toLowerCase().includes('hurda') || key.toLowerCase().includes('scrap');
                      return (
                        <span
                          key={key}
                          className={cn(
                            "inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border",
                            isAlertVal 
                              ? "bg-red-50 text-red-700 border-red-100 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/30" 
                              : "bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700"
                          )}
                        >
                          {key}: <strong className="ml-0.5 font-bold">{typeof val === 'object' ? JSON.stringify(val) : (typeof val === 'number' ? val.toLocaleString() : String(val))}</strong>
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <DialogFooter className="pt-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} className="text-xs">
            Kapat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type WorkOrderDialogContentProps = {
    editingOrder: WorkOrder | null;
    hats: Hat[];
    departments: Department[];
    onAddWorkOrder: (data: Partial<WorkOrder>) => void;
    onUpdateWorkOrder: (data: Partial<WorkOrder>) => void;
};

function WorkOrderDialogContent({ editingOrder, hats, departments, onUpdateWorkOrder, onAddWorkOrder }: WorkOrderDialogContentProps) {
    const onSave = editingOrder ? onUpdateWorkOrder : onAddWorkOrder;

    return (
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
                departments={departments}
                onSave={onSave}
            />
        </DialogContent>
    );
}

type WorkOrderFormProps = {
    initialData: WorkOrder | null;
    hats: Hat[];
    departments: Department[];
    onSave: (data: Partial<WorkOrder>) => void;
}

function WorkOrderForm({ initialData, hats, departments, onSave }: WorkOrderFormProps) {
    const { toast } = useToast();
    const isEditing = !!initialData;
    
    const [id_custom, setIdCustom] = React.useState(initialData?.id_custom || "");
    const [hat, setHat] = React.useState(initialData?.hat || "");
    const [target, setTarget] = React.useState(String(initialData?.target || ""));
    const [description, setDescription] = React.useState(initialData?.description || "");
    const [siparisNumarasi, setSiparisNumarasi] = React.useState(initialData?.siparisNumarasi || "");
    const [uretimBaslamaTarihi, setUretimBaslamaTarihi] = React.useState<Date | undefined>(
        initialData?.uretimBaslamaTarihi ? (parseTurkishDate(initialData.uretimBaslamaTarihi) || undefined) : undefined
    );
    const [uretimBitisTarihi, setUretimBitisTarihi] = React.useState<Date | undefined>(
        initialData?.uretimBitisTarihi ? (parseTurkishDate(initialData.uretimBitisTarihi) || undefined) : undefined
    );
    const [markalama, setMarkalama] = React.useState(initialData?.markalama || "");
    const [toplamSiparisAdedi, setToplamSiparisAdedi] = React.useState(String(initialData?.toplamSiparisAdedi || ""));
    const [terminTarihi, setTerminTarihi] = React.useState<Date | undefined>(
        initialData?.terminTarihi ? (parseTurkishDate(initialData.terminTarihi) || undefined) : undefined
    );
    
    const [urun, setUrun] = React.useState(initialData?.urun || "");
    const [grain, setGrain] = React.useState(initialData?.grain || "");
    const [ceketMalzeme, setCeketMalzeme] = React.useState(initialData?.ceketMalzeme || "");
    const [ulke, setUlke] = React.useState(initialData?.ulke || "");
    const [firmaAdi, setFirmaAdi] = React.useState(initialData?.firmaAdi || "");
    const [lak, setLak] = React.useState(initialData?.lak || "");
    const [basinc, setBasinc] = React.useState(initialData?.basinc || "");
    const [hiz, setHiz] = React.useState(initialData?.hiz || "");
    const [kapsulCakmaDerinligi, setKapsulCakmaDerinligi] = React.useState(initialData?.kapsulCakmaDerinligi || "");

    const [availableDepartments, setAvailableDepartments] = React.useState<Department[]>([]);
    const [activeDepartments, setActiveDepartments] = React.useState<string[]>(initialData?.activeDepartments || []);

     React.useEffect(() => {
        if (hat) {
            const depts = departments.filter(d => d.hat === hat).sort((a,b) => a.sortOrder - b.sortOrder);
            setAvailableDepartments(depts);
            // If creating a new order, default to all departments active. If editing, use existing data.
            if (!isEditing) {
                setActiveDepartments(depts.map(d => d.name));
            } else {
                 setActiveDepartments(initialData?.activeDepartments || depts.map(d => d.name));
            }
        } else {
            setAvailableDepartments([]);
            setActiveDepartments([]);
        }
    }, [hat, departments, isEditing, initialData]);

    const handleDepartmentToggle = (deptName: string, checked: boolean) => {
        setActiveDepartments(prev => 
            checked ? [...prev, deptName] : prev.filter(name => name !== deptName)
        );
    };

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
            activeDepartments,
            siparisNumarasi: siparisNumarasi || undefined,
            toplamSiparisAdedi: toplamSiparisAdedi ? parseInt(toplamSiparisAdedi, 10) : undefined,
            markalama: markalama || undefined,
            uretimBaslamaTarihi: uretimBaslamaTarihi ? format(uretimBaslamaTarihi, 'd MMM yyyy', { locale: tr }) : "",
            uretimBitisTarihi: uretimBitisTarihi ? format(uretimBitisTarihi, 'd MMMM yyyy', { locale: tr }) : "",
            terminTarihi: terminTarihi ? format(terminTarihi, 'd MMMM yyyy', { locale: tr }) : "",
            urun: urun || undefined,
            grain: grain || undefined,
            ceketMalzeme: ceketMalzeme || undefined,
            ulke: ulke || undefined,
            firmaAdi: firmaAdi || undefined,
            lak: lak || undefined,
            basinc: basinc || undefined,
            hiz: hiz || undefined,
            kapsulCakmaDerinligi: kapsulCakmaDerinligi || undefined,
        };
        onSave(data);
    };

    return (
        <>
            <div className="grid gap-6 py-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="work-order-id">İş Emri No <span className="text-red-500">*</span></Label>
                        <Input id="work-order-id" value={id_custom} onChange={e => setIdCustom(e.target.value)} placeholder="örn: 250001" disabled={isEditing} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="siparis-no">Sipariş Numarası</Label>
                        <Input id="siparis-no" value={siparisNumarasi} onChange={e => setSiparisNumarasi(e.target.value)} placeholder="Müşteri sipariş no" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="hat-create">Hat <span className="text-red-500">*</span></Label>
                        <Select value={hat} onValueChange={setHat} disabled={isEditing}>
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
                        <Input id="markalama" value={markalama} onChange={e => setMarkalama(e.target.value)} placeholder="Ürün üzerine yazılacak bilgi" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="siparis-adet">Toplam Sipariş Adedi</Label>
                        <Input id="siparis-adet" type="number" value={toplamSiparisAdedi} onChange={e => setToplamSiparisAdedi(e.target.value)} placeholder="örn: 100000" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="target">Üretim Hedefi <span className="text-red-500">*</span></Label>
                        <Input id="target" type="number" value={target} onChange={e => setTarget(e.target.value)} placeholder="örn: 102000" />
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
                            <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={uretimBaslamaTarihi} onSelect={setUretimBaslamaTarihi} initialFocus /></PopoverContent>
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
                            <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={uretimBitisTarihi} onSelect={setUretimBitisTarihi} initialFocus /></PopoverContent>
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
                            <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={terminTarihi} onSelect={setTerminTarihi} initialFocus /></PopoverContent>
                        </Popover>
                    </div>
                    {/* New Fields */}
                    <div className="space-y-2">
                        <Label htmlFor="urun">Ürün</Label>
                        <Input id="urun" value={urun} onChange={e => setUrun(e.target.value)} placeholder="Ürün adı" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="grain">Grain</Label>
                        <Input id="grain" value={grain} onChange={e => setGrain(e.target.value)} placeholder="Grain" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="ceket-malzeme">Ceket Malzeme</Label>
                        <Input id="ceket-malzeme" value={ceketMalzeme} onChange={e => setCeketMalzeme(e.target.value)} placeholder="Ceket Malzemesi" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="ulke">Ülke</Label>
                        <Input id="ulke" value={ulke} onChange={e => setUlke(e.target.value)} placeholder="Ülke" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="firma-adi">Firma Adı</Label>
                        <Input id="firma-adi" value={firmaAdi} onChange={e => setFirmaAdi(e.target.value)} placeholder="Firma Adı" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="lak">Lak</Label>
                        <Input id="lak" value={lak} onChange={e => setLak(e.target.value)} placeholder="Lak" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="basinc">Basınç</Label>
                        <Input id="basinc" value={basinc} onChange={e => setBasinc(e.target.value)} placeholder="Basınç" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="hiz">Hız</Label>
                        <Input id="hiz" value={hiz} onChange={e => setHiz(e.target.value)} placeholder="Hız" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="kapsul-cakma-derinligi">Kapsül Çakma Derinliği</Label>
                        <Input id="kapsul-cakma-derinligi" value={kapsulCakmaDerinligi} onChange={e => setKapsulCakmaDerinligi(e.target.value)} placeholder="Kapsül Çakma Derinliği" />
                    </div>
                </div>

                {availableDepartments.length > 0 && (
                    <div className="space-y-2">
                        <Label>Aktif Bölümler</Label>
                        <Card className="p-4">
                            <ScrollArea className="h-32">
                                <div className="space-y-2">
                                    {availableDepartments.map(dept => (
                                        <div key={dept.id} className="flex items-center space-x-2">
                                            <Checkbox
                                                id={`dept-${dept.id}`}
                                                checked={activeDepartments.includes(dept.name)}
                                                onCheckedChange={(checked) => handleDepartmentToggle(dept.name, !!checked)}
                                            />
                                            <label
                                                htmlFor={`dept-${dept.id}`}
                                                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                            >
                                                {dept.name}
                                            </label>
                                        </div>
                                    ))}
                                </div>
                            </ScrollArea>
                        </Card>
                    </div>
                )}
                
                <div className="space-y-2">
                    <Label htmlFor="description">Ek Açıklamalar</Label>
                    <Textarea id="description" value={description} onChange={e => setDescription(e.target.value)} placeholder="İş emri ile ilgili ek notlar veya talimatlar..." />
                </div>
            </div>
            <DialogFooter>
                <Button type="submit" onClick={handleSubmit}>{isEditing ? "Değişiklikleri Kaydet" : "Oluştur"}</Button>
            </DialogFooter>
        </>
    );
}
