
"use client";

import * as React from "react"
import { useStore, type WorkOrder, type Machine, type ProductionEntry } from "@/lib/store"
import { format } from "date-fns"
import { tr } from "date-fns/locale"
import { DateRange } from "react-day-picker"
import { Bar, BarChart, PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend, XAxis, YAxis, CartesianGrid } from 'recharts';
import { useToast } from "@/hooks/use-toast"
import { runProductionAnalysis, getProductionAnalysisSettings, saveProductionAnalysisSettings } from "./actions"
import { auth } from '@/lib/firebase/config'
import { DEFAULT_PRODUCTION_ANALYSIS_PROMPT, PRODUCTION_ANALYSIS_PROMPT_LIMIT, type ProductionAnalysisSettings } from '@/lib/production-analysis-config'
import { type ProductionAnalysisOutput } from "@/ai/flows/analyze-production-flow"
import * as XLSX from "xlsx"
import { renderToStaticMarkup } from 'react-dom/server';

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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { ArrowUpDown, ChevronDown, ChevronUp, Calendar as CalendarIcon, BrainCircuit, Loader2, Download, Search, MoreHorizontal, Trash2, Printer } from "lucide-react"
import { parseTurkishDate, cn } from "@/lib/utils"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { calculateGoodProduction, calculateProductionEntryTotals } from "@/lib/production-calculations"


// Define the shape of our report data
type DetailedReportRow = {
  id: string;
  machine: string;
  department: string;
  operator: string;
  timestamp: string;
  workOrderId?: string;
  workOrderCustomId?: string;
  workOrderMarkalama?: string;
  metrics: Record<string, string | number>;
  netProduction: number;
  secondaryProduction: number;
  bQuality: number;
  scrap: number;
  goodProduction: number;
  efficiency: number; // percentage
};

const CHART_COLORS = ['#0088FE', '#FF8042', '#00C49F', '#FFBB28', '#AF19FF', '#FF1955'];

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

type PrintableTableProps = {
    columns: { id: string; header: string }[],
    data: DetailedReportRow[],
    columnVisibility: Record<string, boolean>,
    machinesByName: Map<string, Machine>
}

function PrintableTable({ columns, data, columnVisibility, machinesByName }: PrintableTableProps) {
    return (
        <div className="printable-table printable-landscape bg-white text-black p-4">
            <h1 className="text-2xl font-bold mb-4 text-center">Detaylı Üretim Raporu</h1>
            <Table>
                <TableHeader>
                    <TableRow>
                        {columns.map(column => {
                            if (columnVisibility[column.id] === false || column.id === 'actions') return null;
                            return <TableHead key={column.id}>{column.header}</TableHead>
                        })}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {data.map((row) => (
                        <TableRow key={row.id}>
                            {columns.map(column => {
                                if (columnVisibility[column.id] === false || column.id === 'actions') return null;
                                
                                let cellContent: any;
                                
                                if (column.id === 'kurtarilan') {
                                    const machine = machinesByName.get(row.machine);
                                    const salvagedValue = machine?.metricDefinitions
                                        .filter(def => def.role === 'salvage' || def.role === 'tertiary_salvage')
                                        .reduce((sum, def) => sum + (Number(row.metrics[def.name]) || 0), 0);
                                    cellContent = salvagedValue || 0;
                                } else {
                                const baseFields = ['id', 'machine', 'department', 'operator', 'timestamp', 'netProduction', 'secondaryProduction', 'bQuality', 'efficiency', 'workOrderCustomId'];
                                if (baseFields.includes(column.id)) {
                                    cellContent = (row as any)[column.id];
                                } else {
                                    cellContent = row.metrics[column.id] ?? '';
                                }
                                }

                                if (column.id === 'efficiency') {
                                    cellContent = `${Number(cellContent).toFixed(1)}%`;
                                } else if (typeof cellContent === 'number') {
                                    cellContent = cellContent.toLocaleString('tr-TR');
                                }
                                
                                if (column.id === 'workOrderCustomId') {
                                    cellContent = `${row.workOrderCustomId || '—'} ${row.workOrderMarkalama ? `(${row.workOrderMarkalama})` : ''}`
                                } else {
                                    cellContent = cellContent || '—';
                                }
                                
                                return <TableCell key={column.id}>{cellContent}</TableCell>;
                            })}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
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
            printWindow.document.write('<html><head><title>Rapor Yazdır</title>');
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
            <DialogContent className="sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>Rapor Yazdırma Önizlemesi</DialogTitle>
                    <DialogDescription>
                        Aşağıdaki tablo yazdırılacak. Onaylıyorsanız yazdırın.
                    </DialogDescription>
                </DialogHeader>
                <div className="max-h-[60vh] overflow-auto border rounded-md">
                    <div>{children}</div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        Kapat
                    </Button>
                    <Button onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" /> Yazdır
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};


export default function DetailedReportsPage() {
  const { 
    machines, 
    workOrders, 
    departments, 
    hats, 
    categories,
    fetchAndSetProductionEntries: fetchProductionReport,
    deleteProductionEntry,
    updateProductionEntry,
    hasPermission,
    fetchWorkOrders,
    fetchMachines,
    fetchDepartments,
    fetchHats,
    fetchCategories,
    dataLoaded
  } = useStore();
  const { toast } = useToast();
  const [productionEntries, setReportEntries] = React.useState<ProductionEntry[]>([]);
  const [isFetchingProductionEntries, setReportLoading] = React.useState(false);
  const reportRequest = React.useRef(0);
  const fetchAndSetProductionEntries = React.useCallback(async (filters: Parameters<typeof fetchProductionReport>[0]) => {
    const request = ++reportRequest.current;
    setReportLoading(true);
    try {
      const entries = await fetchProductionReport(filters);
      if (request === reportRequest.current) {
        setReportEntries(entries || []);
        if (!entries) toast({ title: 'Rapor yüklenemedi', variant: 'destructive' });
      }
      return entries;
    } finally { if (request === reportRequest.current) setReportLoading(false); }
  }, [fetchProductionReport, toast]);
  const machinesByName = React.useMemo(() => new Map(machines.map(m => [m.name, m])), [machines]);
  
  const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);

  // State for interactivity
  const [date, setDate] = React.useState<DateRange | undefined>({
    from: new Date(new Date().setDate(new Date().getDate() - 6)),
    to: new Date(),
  });
  const [selectedCategory, setSelectedCategory] = React.useState<string>("all");
  const [selectedHat, setSelectedHat] = React.useState<string>("all");
  const [selectedDepartment, setSelectedDepartment] = React.useState<string>("all");
  const [selectedMachine, setSelectedMachine] = React.useState<string>("all");
  const [selectedWorkOrder, setSelectedWorkOrder] = React.useState<string>("all");

  const [sorting, setSorting] = React.useState<{ id: string, desc: boolean }[]>([]);
  const [columnFilters, setColumnFilters] = React.useState<{ id: string, value: any }[]>([]);
  const [lotNoFilter, setLotNoFilter] = React.useState("");
  const [columnVisibility, setColumnVisibility] = React.useState<Record<string, boolean>>({
      id: false,
      department: true,
  });
  const [pagination, setPagination] = React.useState({ pageIndex: 0, pageSize: 100 });

  // State for AI Analysis
  const [isAnalysisDialogOpen, setAnalysisDialogOpen] = React.useState(false);
  const [analysisResult, setAnalysisResult] = React.useState<ProductionAnalysisOutput | null>(null);
  const [isAnalyzing, setIsAnalyzing] = React.useState(false);
  const analysisLock = React.useRef(false);
  const [promptOpen, setPromptOpen] = React.useState(false);
  const [promptSettings, setPromptSettings] = React.useState<ProductionAnalysisSettings | null>(null);
  const [promptText, setPromptText] = React.useState('');
  const [promptBusy, setPromptBusy] = React.useState(false);
  const promptLock = React.useRef(false);
  const canEditAnalysisPrompt = hasPermission('manage_report_ai_prompt');
  const analysisToken = async () => {
    if (!auth.currentUser?.email) throw new Error('Bu işlem için mevcut e-posta hesabınızla oturum açık olmalı.');
    return auth.currentUser.getIdToken();
  };
  const openAnalysisPrompt = async () => {
    if (promptLock.current) return;
    promptLock.current = true; setPromptOpen(true); setPromptBusy(true); setPromptSettings(null);
    try {
      const result = await getProductionAnalysisSettings(await analysisToken());
      if (result.error || !result.data) throw new Error(result.error || 'Ayarlar alınamadı.');
      setPromptSettings(result.data); setPromptText(result.data.prompt);
    } catch (error) {
      toast({ title: 'Prompt yüklenemedi', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' });
    } finally { setPromptBusy(false); promptLock.current = false; }
  };
  const saveAnalysisPrompt = async () => {
    if (!promptSettings || promptLock.current) return;
    promptLock.current = true; setPromptBusy(true);
    try {
      const result = await saveProductionAnalysisSettings(await analysisToken(), promptText, promptSettings.revision);
      if (result.error || !result.data) throw new Error(result.error || 'Ayarlar kaydedilemedi.');
      setPromptSettings(result.data); setPromptText(result.data.prompt); setPromptOpen(false);
      toast({ title: 'Analiz promptu kaydedildi' });
    } catch (error) { toast({ title: 'Prompt kaydedilemedi', description: error instanceof Error ? error.message : 'Tekrar deneyin.', variant: 'destructive' }); }
    finally { setPromptBusy(false); promptLock.current = false; }
  };
  
  // State for editing
  const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
  const [selectedEntry, setSelectedEntry] = React.useState<ProductionEntry | null>(null);
  const [editMetricValues, setEditMetricValues] = React.useState<Record<string, string>>({});
  const [editTimestamp, setEditTimestamp] = React.useState("");
  const [isSaving, setIsSaving] = React.useState(false);

  // State for deletion
  const [isAlertOpen, setIsAlertOpen] = React.useState(false);
  const [entryToDelete, setEntryToDelete] = React.useState<string | null>(null);
  const [selectedEntryIds, setSelectedEntryIds] = React.useState<Set<string>>(new Set());
  const [isDeleting, setIsDeleting] = React.useState(false);
  const deleteLock = React.useRef(false);
  
  const canManageEntries = hasPermission('manage_production_entries');
  const canExportReports = hasPermission('export_reports');
  
  // Initial data fetch
  React.useEffect(() => {
    fetchMachines();
    fetchWorkOrders();
    fetchDepartments();
    fetchHats();
    fetchCategories();
  }, [fetchMachines, fetchWorkOrders, fetchDepartments, fetchHats, fetchCategories]);


  const handleDeleteClick = (entryId: string) => {
    if (deleteLock.current) return;
    setSelectedEntryIds(new Set());
    setEntryToDelete(entryId);
    setIsAlertOpen(true);
  };
  
  const handleConfirmDelete = async () => {
    if (deleteLock.current) return;
    const idsToDelete = entryToDelete ? [entryToDelete] : Array.from(selectedEntryIds);
    if (idsToDelete.length === 0) return;
    deleteLock.current = true;
    setIsDeleting(true);
    const deletedIds = new Set<string>();
    try {
      // Each deletion also updates/recalculates its work order. Parallel calls
      // on the same order race against each other's version preconditions.
      for (const id of idsToDelete) {
        await deleteProductionEntry(id);
        deletedIds.add(id);
      }
      toast({
        title: "Başarılı",
        description: `${idsToDelete.length} üretim girdisi başarıyla silindi.`,
      });
    } catch (error) {
      console.error("Failed to delete production entry:", error);
      toast({
        title: "Hata",
        description: `${deletedIds.size ? `${deletedIds.size} kayıt silindi; ${idsToDelete.length - deletedIds.size} kayıt silinmedi. ` : ''}${error instanceof Error ? error.message : "Üretim girdisi silinirken bir hata oluştu."}`,
        variant: "destructive",
      });
    } finally {
      // Retain unsuccessful/unattempted selections, never report the entire
      // batch as deleted after a partial failure. Refresh even on partial success.
      setSelectedEntryIds(previous => new Set(Array.from(previous).filter(id => !deletedIds.has(id))));
      if (deletedIds.size) {
        try { await handleFetchData(); }
        catch { toast({ title: 'Liste yenilenemedi', description: 'Silinen kayıtlar için işlemi tekrarlamayın; raporu yenileyin.', variant: 'destructive' }); }
      }
      deleteLock.current = false;
      setIsDeleting(false);
      setIsAlertOpen(false);
      setEntryToDelete(null);
    }
  };

  const toggleEntrySelection = (entryId: string) => {
    setSelectedEntryIds(previous => {
      const next = new Set(previous);
      if (next.has(entryId)) next.delete(entryId);
      else next.add(entryId);
      return next;
    });
  };

  const toggleVisibleEntrySelection = () => {
    const pageIds = paginatedData.map(row => row.id);
    const allSelected = pageIds.length > 0 && pageIds.every(id => selectedEntryIds.has(id));
    setSelectedEntryIds(previous => {
      const next = new Set(previous);
      pageIds.forEach(id => allSelected ? next.delete(id) : next.add(id));
      return next;
    });
  };

  const handleEditClick = (entry: ProductionEntry) => {
    setSelectedEntry(entry);
    const metricsAsString: Record<string, string> = {};
    for (const key in entry.metrics) {
        metricsAsString[key] = String(entry.metrics[key]);
    }
    setEditMetricValues(metricsAsString);
    setEditTimestamp(entry.timestamp);
    setEditDialogOpen(true);
  };
  
  const handleSaveChanges = async () => {
    if (!selectedEntry || !selectedEntry.id) return;

    setIsSaving(true);
    
    const metrics: Record<string, string | number> = { ...selectedEntry.metrics };
    const machine = machines.find(m => m.name === selectedEntry.machine);
    for (const def of selectedEntry.metricDefinitionsSnapshot || machine?.metricDefinitions || []) {
         const value = editMetricValues[def.name] || (def.type === 'number' ? '0' : '');
         if (def.type === 'number') {
            metrics[def.name] = parseInt(value, 10) || 0;
        } else {
            metrics[def.name] = value;
        }
    }

    try {
      await updateProductionEntry(selectedEntry.id, {
          metrics,
          timestamp: editTimestamp,
      });
      
      await handleFetchData();

      toast({
          title: "Güncellendi",
          description: "Giriş başarıyla güncellendi.",
      });

      setEditDialogOpen(false);
      setSelectedEntry(null);
    } catch (error) {
        console.error("Failed to save changes:", error);
        toast({
            title: "Hata",
            description: "Değişiklikler kaydedilemedi.",
            variant: "destructive",
        });
    } finally {
        setIsSaving(false);
    }
  };
  
  React.useEffect(() => {
    setSelectedHat("all");
    setSelectedDepartment("all");
    setSelectedMachine("all");
    setSelectedWorkOrder("all");
  }, [selectedCategory]);

  React.useEffect(() => {
    setSelectedDepartment("all");
    setSelectedMachine("all");
    setSelectedWorkOrder("all");
  }, [selectedHat]);

  React.useEffect(() => {
    setSelectedMachine("all");
  }, [selectedDepartment]);

  const handleFetchData = React.useCallback(async () => {
    if (selectedWorkOrder !== 'all') {
      await fetchAndSetProductionEntries({ date: undefined, selectedCategory, selectedHat, selectedDepartment, selectedMachine, selectedWorkOrder });
    } else if (date?.from && date?.to) {
      await fetchAndSetProductionEntries({ date, selectedCategory, selectedHat, selectedDepartment, selectedMachine, selectedWorkOrder });
    } else {
        toast({
            title: "Tarih Gerekli",
            description: "Rapor oluşturmak için bir tarih aralığı seçin.",
            variant: "destructive",
        });
    }
  }, [date, selectedCategory, selectedHat, selectedDepartment, selectedMachine, selectedWorkOrder, fetchAndSetProductionEntries, toast]);

  React.useEffect(() => {
    if (selectedWorkOrder !== 'all') {
      void fetchAndSetProductionEntries({
        date: undefined,
        selectedCategory,
        selectedHat,
        selectedDepartment,
        selectedMachine,
        selectedWorkOrder,
      });
    }
  }, [selectedWorkOrder, selectedCategory, selectedHat, selectedDepartment, selectedMachine, fetchAndSetProductionEntries]);


  const hatsForSelectedCategory = React.useMemo(() => {
    if (selectedCategory === "all") return hats;
    return hats.filter(h => h.category === selectedCategory);
  }, [hats, selectedCategory]);

  const departmentsForSelectedHat = React.useMemo(() => {
    if (selectedHat === "all") {
      const hatNamesInCategory = new Set(hatsForSelectedCategory.map(h => h.name));
      return departments.filter(d => hatNamesInCategory.has(d.hat));
    }
    return departments.filter(d => d.hat === selectedHat);
  }, [departments, selectedHat, hatsForSelectedCategory]);

  const machinesForSelectedDepartment = React.useMemo(() => {
    if (selectedDepartment === "all") {
        const departmentNames = new Set(departmentsForSelectedHat.map(d => d.name));
        return machines.filter(m => departmentNames.has(m.department));
    }
    return machines.filter(m => m.department === selectedDepartment);
  }, [machines, selectedDepartment, departmentsForSelectedHat]);

  const workOrdersForSelectedHat = React.useMemo(() => {
    if (selectedHat === 'all') return [];
    return workOrders.filter(wo => wo.hat === selectedHat);
  }, [workOrders, selectedHat]);


  const { reportRows: data, metricKeys: allMetricKeys } = React.useMemo(() => {
    const workOrderMap = new Map(
      workOrders.flatMap(wo => [[wo.id, wo], [wo.id_custom, wo]] as [string, WorkOrder][]),
    );
    
    // Process the already filtered entries from the store
    const reportRows: DetailedReportRow[] = productionEntries.map(entry => {
      const machine = machinesByName.get(entry.machine);
      const workOrder = entry.workOrderId ? workOrderMap.get(entry.workOrderId) : undefined;

      if (!machine?.metricDefinitions?.length && !entry.metricDefinitionsSnapshot?.length && !entry.fillingLineTotals) {
        return {
          id: entry.id, machine: entry.machine, department: entry.department, operator: entry.operator,
          timestamp: entry.timestamp, workOrderId: entry.workOrderId, workOrderCustomId: workOrder?.id_custom,
          workOrderMarkalama: workOrder?.markalama,
          metrics: entry.metrics, netProduction: 0, secondaryProduction: 0, bQuality: 0, scrap: 0, goodProduction: 0, efficiency: 0,
        };
      }
      
      const entryTotals = calculateProductionEntryTotals(machine, entry);
      const grossProduction = entryTotals.production;
      const scrapValue = entryTotals.scrap;
      
      const netProduction = grossProduction;
      const efficiencyDenominator = grossProduction + scrapValue + entryTotals.bQuality;
      const efficiency = efficiencyDenominator > 0 ? (grossProduction / efficiencyDenominator) * 100 : 0;
      
      return {
        id: entry.id, machine: entry.machine, department: entry.department, operator: entry.operator,
        timestamp: entry.timestamp, workOrderId: entry.workOrderId, workOrderCustomId: workOrder?.id_custom,
        workOrderMarkalama: workOrder?.markalama,
        metrics: entry.metrics, netProduction: netProduction, secondaryProduction: entryTotals.secondaryProduction, bQuality: entryTotals.bQuality, scrap: entryTotals.scrap, goodProduction: calculateGoodProduction(machine, entry), efficiency: efficiency,
      };
    });
    
    // Dynamically get metric keys from the filtered data
    const metricKeys = new Set<string>();
    productionEntries.forEach(entry => {
        const machine = machinesByName.get(entry.machine);
        machine?.metricDefinitions?.forEach(def => metricKeys.add(def.name));
        Object.keys(entry.metrics).forEach(key => metricKeys.add(key));
    });

    return {
      reportRows,
      metricKeys: Array.from(metricKeys)
    };
  }, [productionEntries, machinesByName, workOrders]);

  const productionByDepartment = React.useMemo(() => {
    const aggregation = new Map<string, number>();
    data.forEach(row => {
        aggregation.set(row.department, (aggregation.get(row.department) || 0) + row.netProduction);
    });
    return Array.from(aggregation, ([name, value]) => ({ name, value }))
      .filter(item => item.value > 0)
      .sort((a,b) => b.value - a.value);
  }, [data]);

  const efficiencyByMachine = React.useMemo(() => {
      const aggregation = new Map<string, { totalEfficiency: number, count: number }>();
      data.forEach(row => {
          if (!aggregation.has(row.machine)) {
              aggregation.set(row.machine, { totalEfficiency: 0, count: 0 });
          }
          const current = aggregation.get(row.machine)!;
          current.totalEfficiency += row.efficiency;
          current.count += 1;
      });

      return Array.from(aggregation, ([name, { totalEfficiency, count }]) => ({
          name,
          value: count > 0 ? totalEfficiency / count : 0,
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [data]);

  const productionVsScrap = React.useMemo(() => [
    { name: 'OK Ürün', value: data.reduce((sum, row) => sum + row.goodProduction, 0), color: '#059669' },
    { name: 'B Kalite', value: data.reduce((sum, row) => sum + row.bQuality, 0), color: '#f59e0b' },
    { name: 'Hurda', value: data.reduce((sum, row) => sum + row.scrap, 0), color: '#ef4444' },
  ].filter(item => item.value > 0), [data]);

  // Memoize filtering
  const filteredData = React.useMemo(() => {
    const globalFilter = (columnFilters.find(f => f.id === 'global')?.value || '').toLowerCase();
    const lotFilter = lotNoFilter.toLowerCase();
    
    return data.filter(row => {
        const matchesGlobal = !globalFilter || (
            row.machine.toLowerCase().includes(globalFilter) ||
            row.department.toLowerCase().includes(globalFilter) ||
            row.operator.toLowerCase().includes(globalFilter) ||
            (row.workOrderCustomId && row.workOrderCustomId.toLowerCase().includes(globalFilter)) ||
            (row.workOrderMarkalama && row.workOrderMarkalama.toLowerCase().includes(globalFilter))
        );

        const matchesLot = !lotFilter || (
            Object.values(row.metrics).some(metricValue => 
                String(metricValue).toLowerCase().includes(lotFilter)
            )
        );

        return matchesGlobal && matchesLot;
    });
  }, [data, columnFilters, lotNoFilter]);

  // Memoize sorting
  const sortedData = React.useMemo(() => {
    const sorted = [...filteredData];
    if (sorting.length > 0) {
      const sortConfig = sorting[0];
      sorted.sort((a, b) => {
        let valA: any;
        let valB: any;

        const baseFields = ['id', 'machine', 'department', 'operator', 'timestamp', 'netProduction', 'secondaryProduction', 'bQuality', 'efficiency', 'workOrderCustomId'];
        if (baseFields.includes(sortConfig.id)) {
            valA = (a as any)[sortConfig.id];
            valB = (b as any)[sortConfig.id];
        } else {
            valA = a.metrics[sortConfig.id] || 0;
            valB = b.metrics[sortConfig.id] || 0;
        }

        // Handle date sorting for timestamp
        if (sortConfig.id === 'timestamp') {
          valA = parseTurkishDate(valA)?.getTime() || 0;
          valB = parseTurkishDate(valB)?.getTime() || 0;
        }

        if (valA < valB) return sortConfig.desc ? 1 : -1;
        if (valA > valB) return sortConfig.desc ? -1 : 1;
        return 0;
      });
    }
    return sorted;
  }, [filteredData, sorting]);

  // Memoize pagination
  const paginatedData = React.useMemo(() => {
    const start = pagination.pageIndex * pagination.pageSize;
    const end = start + pagination.pageSize;
    return sortedData.slice(start, end);
  }, [sortedData, pagination]);

  const pageCount = Math.ceil(sortedData.length / pagination.pageSize);
  const allVisibleEntriesSelected = paginatedData.length > 0 && paginatedData.every(row => selectedEntryIds.has(row.id));

  React.useEffect(() => {
    setPagination(previous => ({
      ...previous,
      pageIndex: Math.min(previous.pageIndex, Math.max(0, pageCount - 1)),
    }));
    setSelectedEntryIds(previous => {
      const availableIds = new Set(sortedData.map(row => row.id));
      const next = new Set([...previous].filter(id => availableIds.has(id)));
      return next.size === previous.size ? previous : next;
    });
  }, [pageCount, sortedData]);

  const handleSort = (columnId: string) => {
    setSorting(prev => {
        const existingSort = prev.find(s => s.id === columnId);
        if (existingSort) {
            if (!existingSort.desc) {
                return [{ id: columnId, desc: true }];
            }
            return []; // cycle off
        }
        return [{ id: columnId, desc: false }];
    });
  };
  
  const getSortIcon = (columnId: string) => {
      const sort = sorting.find(s => s.id === columnId);
      if (!sort) return <ArrowUpDown className="ml-2 h-4 w-4 text-muted-foreground/50" />;
      return sort.desc ? <ChevronDown className="ml-2 h-4 w-4" /> : <ChevronUp className="ml-2 h-4 w-4" />;
  }

  const columns = React.useMemo(() => {
    const baseColumns = [
      { id: 'timestamp', header: 'Tarih' },
      { id: 'machine', header: 'Makine' },
      { id: 'department', header: 'Bölüm' },
      { id: 'operator', header: 'Operatör' },
      { id: 'workOrderCustomId', header: 'İş Emri' },
    ];

    const metricColumns = allMetricKeys.map(key => ({
        id: key,
        header: key,
    }));

    const calculatedColumns = [
      { id: 'netProduction', header: 'Brüt Üretim' },
      { id: 'secondaryProduction', header: 'İkincil Üretim' },
      { id: 'bQuality', header: 'B Kalite' },
      { id: 'kurtarilan', header: 'Kurtarılan' },
      { id: 'efficiency', header: 'Verimlilik (%)' },
    ];

    const actionColumn = { id: 'actions', header: 'Eylemler' };

    return [...baseColumns, ...metricColumns, ...calculatedColumns, actionColumn];
  }, [allMetricKeys]);
  const visibleColumnCount = columns.filter(column => columnVisibility[column.id] !== false).length;

  const handleAnalyzeProduction = async () => {
    if (analysisLock.current) return;
    if (sortedData.length === 0) {
        toast({
            title: "Analiz için veri yok",
            description: "Lütfen geçerli verilerin olduğu bir tarih aralığı seçin.",
            variant: "destructive",
        });
        return;
    }
    analysisLock.current = true;
    setIsAnalyzing(true);
    setAnalysisResult(null);
    setAnalysisDialogOpen(true);

    try {
        const times = sortedData.map(row => new Date(row.timestamp).getTime()).filter(Number.isFinite).sort((a, b) => a - b);
        const result = await runProductionAnalysis({
            reportData: sortedData.map(row => ({
                machine: row.machine,
                department: row.department,
                operator: row.operator,
                timestamp: row.timestamp,
                workOrderCustomId: row.workOrderCustomId,
                netProduction: row.netProduction,
                goodProduction: row.goodProduction,
                secondaryProduction: row.secondaryProduction,
                bQuality: row.bQuality,
                scrap: row.scrap,
                efficiency: `${row.efficiency.toFixed(2)}%`,
                metrics: row.metrics,
            })),
            dateRange: {
                from: times.length ? format(new Date(times[0]), "d MMM, yyyy", { locale: tr }) : "Bilinmiyor",
                to: times.length ? format(new Date(times[times.length - 1]), "d MMM, yyyy", { locale: tr }) : "Bilinmiyor",
            },
        }, await analysisToken());
        if (result.error || !result.data) throw new Error(result.error || 'Analiz alınamadı.');
        setAnalysisResult(result.data);
    } catch (error) {
        toast({
            title: "Analiz Başarısız",
            description: error instanceof Error ? error.message : "Yapay zeka analizi sırasında bir hata oluştu.",
            variant: "destructive",
        });
        setAnalysisDialogOpen(false);
    } finally {
        analysisLock.current = false;
        setIsAnalyzing(false);
    }
  };
  
    const handleExport = () => {
        if (!canExportReports) {
            toast({ title: "Yetkisiz İşlem", description: "Raporları dışa aktarma yetkiniz bulunmamaktadır.", variant: "destructive" });
            return;
        }
        if (sortedData.length === 0) {
            toast({ title: "Veri Yok", description: "Dışa aktarılacak veri bulunamadı." });
            return;
        }
        const dataToExport = sortedData.map(row => {
            const flattenedRow: Record<string, any> = {
                'Tarih': row.timestamp,
                'Makine': row.machine,
                'Bölüm': row.department,
                'Operatör': row.operator,
                'İş Emri': row.workOrderCustomId || '—',
                'Markalama': row.workOrderMarkalama || '—',
                ...row.metrics,
                'Brüt Üretim': row.netProduction,
                'İkincil Üretim': row.secondaryProduction,
                'B Kalite': row.bQuality,
                'Verimlilik (%)': row.efficiency.toFixed(1),
            };
            return flattenedRow;
        });
    
        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Detaylı Üretim Raporu");
        
        // Auto-size columns
        const colWidths = Object.keys(dataToExport[0]).map(key => ({
            wch: Math.max(key.length, ...dataToExport.map(row => String(row[key as keyof typeof row] || '').length)) + 2
        }));
        worksheet["!cols"] = colWidths;
    
        XLSX.writeFile(workbook, `DetayliRapor_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    const allDataLoaded = dataLoaded.machines && dataLoaded.workOrders && dataLoaded.departments && dataLoaded.hats && dataLoaded.categories;

    if (!allDataLoaded) {
      return (
        <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      );
    }

    if (!hasPermission('view_detailed_reports')) {
      return <div className="p-8 text-center">Bu sayfayı görüntülemek için yetkiniz bulunmamaktadır.</div>;
    }

  return (
    <>
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-4">
            <div>
                <h1 className="text-3xl font-bold">Detaylı Raporlar</h1>
                <p className="text-muted-foreground">
                Üretim verilerini interaktif bir tablo üzerinde analiz edin, filtreleyin ve gruplayın.
                </p>
            </div>
            <div className="space-y-4">
                <div className="flex flex-wrap items-end gap-2">
                    <div className="space-y-1">
                        <Label>Kategori</Label>
                        <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                            <SelectTrigger className="w-[180px]">
                                <SelectValue placeholder="Kategori Seç" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Tüm Kategoriler</SelectItem>
                                {categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label>Hat</Label>
                        <Select value={selectedHat} onValueChange={setSelectedHat}>
                            <SelectTrigger className="w-[180px]">
                                <SelectValue placeholder="Hat Seç" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Tüm Hatlar</SelectItem>
                                {hatsForSelectedCategory.map(hat => <SelectItem key={hat.id} value={hat.name}>{hat.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label>Bölüm</Label>
                        <Select value={selectedDepartment} onValueChange={setSelectedDepartment} disabled={selectedHat === 'all'}>
                            <SelectTrigger className="w-[180px]">
                                <SelectValue placeholder="Bölüm Seç" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Tüm Bölümler</SelectItem>
                                {departmentsForSelectedHat.map(dep => <SelectItem key={dep.id} value={dep.name}>{dep.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label>Makine</Label>
                        <Select value={selectedMachine} onValueChange={setSelectedMachine} disabled={selectedDepartment === 'all'}>
                            <SelectTrigger className="w-[180px]">
                                <SelectValue placeholder="Makine Seç" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Tüm Makineler</SelectItem>
                                {machinesForSelectedDepartment.map(m => <SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label>İş Emri</Label>
                        <Select value={selectedWorkOrder} onValueChange={setSelectedWorkOrder} disabled={selectedHat === 'all'}>
                            <SelectTrigger className="w-[180px]">
                                <SelectValue placeholder="İş Emri Seç" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Tüm İş Emirleri</SelectItem>
                                {workOrdersForSelectedHat.map(wo => <SelectItem key={wo.id} value={wo.id}>{wo.id_custom}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                 <div className="flex flex-wrap items-end gap-2">
                    <Popover>
                        <PopoverTrigger asChild>
                        <Button
                            id="date"
                            variant={"outline"}
                            className={cn(
                            "w-[300px] justify-start text-left font-normal",
                            !date && "text-muted-foreground",
                            selectedWorkOrder !== 'all' && "opacity-70"
                            )}
                            disabled={selectedWorkOrder !== 'all'}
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
                        <PopoverContent className="w-auto p-0" align="start">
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
                    {selectedWorkOrder !== 'all' && (
                      <span className="text-xs text-muted-foreground">İş emri seçildiğinde tüm tarih kayıtları otomatik getirilir.</span>
                    )}
                    <Button onClick={handleFetchData} disabled={isFetchingProductionEntries}>
                    {isFetchingProductionEntries ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                        <Search className="mr-2 h-4 w-4" />
                    )}
                    Verileri Getir
                    </Button>
                    <Button onClick={handleAnalyzeProduction} disabled={isAnalyzing || isFetchingProductionEntries || sortedData.length === 0}>
                        {isAnalyzing ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                            <BrainCircuit className="mr-2 h-4 w-4" />
                        )}
                        Yapay Zeka ile Analiz Et
                    </Button>
                    {canEditAnalysisPrompt && <Button variant="outline" onClick={openAnalysisPrompt} disabled={promptBusy}>Analiz Promptu</Button>}
                 </div>
            </div>
        </div>

        {isFetchingProductionEntries ? (
          <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
              <Card>
                  <CardHeader><Skeleton className="h-6 w-3/4" /></CardHeader>
                  <CardContent><Skeleton className="h-[250px] w-full" /></CardContent>
              </Card>
               <Card>
                  <CardHeader><Skeleton className="h-6 w-3/4" /></CardHeader>
                  <CardContent><Skeleton className="h-[250px] w-full" /></CardContent>
              </Card>
               <Card>
                  <CardHeader><Skeleton className="h-6 w-3/4" /></CardHeader>
                  <CardContent><Skeleton className="h-[250px] w-full" /></CardContent>
              </Card>
          </div>
        ) : (
          <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Departmana Göre Brüt Üretim</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie data={productionByDepartment} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                      {productionByDepartment.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => value.toLocaleString('tr-TR')} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Üretim, B Kalite ve Hurda</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie data={productionVsScrap} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                       {productionVsScrap.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => value.toLocaleString('tr-TR')} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
             <Card>
              <CardHeader>
                <CardTitle>Makine Verimliliği (Top 10)</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={efficiencyByMachine} layout="vertical">
                     <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" domain={[0, 100]} fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `${value}%`} />
                    <YAxis type="category" dataKey="name" fontSize={12} tickLine={false} axisLine={false} width={80} />
                    <Tooltip formatter={(value: number) => `${value.toFixed(1)}%`} />
                    <Bar dataKey="value" fill="#82ca9d" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Üretim Analiz Tablosu</CardTitle>
            <CardDescription>
              Aşağıdaki tablo, tüm üretim girişlerini birleştirerek detaylı analiz imkanı sunar. Tek sayfada 100 kayıt gösterilir; satır seçip toplu silebilir, başlıklara tıklayarak sıralayabilir ve arama kutularıyla filtreleyebilirsiniz.
            </CardDescription>
          </CardHeader>
          <CardContent>
              <div className="flex flex-wrap items-center gap-2 border-b pb-4">
                  <Input
                      placeholder="Makine, bölüm, operatör ara..."
                      value={(columnFilters.find(f => f.id === 'global')?.value) || ''}
                      onChange={(event) => setColumnFilters([{ id: 'global', value: event.target.value }])}
                      className="w-full max-w-xs"
                  />
                   <Input
                      placeholder="Lot No Ara..."
                      value={lotNoFilter}
                      onChange={(event) => setLotNoFilter(event.target.value)}
                      className="w-full max-w-xs"
                  />
                  <div className="ml-auto flex flex-wrap items-center gap-2">
                      {canManageEntries && selectedEntryIds.size > 0 && (
                          <Button disabled={isDeleting} onClick={() => { setEntryToDelete(null); setIsAlertOpen(true); }} variant="destructive" size="sm">
                              <Trash2 className="mr-2 h-4 w-4" /> Seçilenleri Sil ({selectedEntryIds.size})
                          </Button>
                      )}
                      <Button onClick={() => setIsPrintDialogOpen(true)} variant="outline" size="sm" disabled={!canExportReports || isFetchingProductionEntries || sortedData.length === 0}>
                          <Printer className="mr-2 h-4 w-4" /> Yazdır
                      </Button>
                      <Button onClick={handleExport} variant="outline" size="sm" disabled={!canExportReports || isFetchingProductionEntries || sortedData.length === 0}>
                          <Download className="mr-2 h-4 w-4" /> Excel'e Aktar
                      </Button>
                      <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                              <Button variant="outline" size="sm">
                              Sütunlar <ChevronDown className="ml-2 h-4 w-4" />
                              </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                              {columns.map((column) => (
                                  <DropdownMenuCheckboxItem
                                      key={column.id}
                                      className="capitalize"
                                      checked={columnVisibility[column.id] ?? true}
                                      onCheckedChange={(value) =>
                                          setColumnVisibility((prev) => ({
                                              ...prev,
                                              [column.id]: !!value,
                                          }))
                                      }
                                  >
                                      {column.header}
                                  </DropdownMenuCheckboxItem>
                              ))}
                          </DropdownMenuContent>
                      </DropdownMenu>
                  </div>
              </div>
            <div className="mt-4 max-h-[68vh] overflow-auto rounded-lg border printable-area">
              <Table className="min-w-max">
                  <TableHeader>
                      <TableRow className="sticky top-0 z-20 border-b bg-slate-50 shadow-sm">
                      <TableHead className="w-10 px-3">
                        {canManageEntries && (
                          <input
                            type="checkbox"
                            aria-label="Bu sayfadaki tüm kayıtları seç"
                            checked={allVisibleEntriesSelected}
                            onChange={toggleVisibleEntrySelection}
                            disabled={paginatedData.length === 0}
                            className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                          />
                        )}
                      </TableHead>
                      {columns.map(column => {
                          if (columnVisibility[column.id] === false) return null;
                          return (
                              <TableHead key={column.id} className="whitespace-nowrap bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                                  <Button
                                      variant="ghost"
                                      onClick={() => handleSort(column.id)}
                                      className="px-2"
                                  >
                                      {column.header}
                                      {getSortIcon(column.id)}
                                  </Button>
                              </TableHead>
                          )
                      })}
                      </TableRow>
                  </TableHeader>
                  <TableBody>
                      {isFetchingProductionEntries ? (
                          <TableRow>
                            <TableCell colSpan={visibleColumnCount + 1} className="h-24 text-center">
                                <div className="flex justify-center items-center gap-2">
                                  <Loader2 className="h-5 w-5 animate-spin" />
                                  Veriler yükleniyor...
                                </div>
                            </TableCell>
                          </TableRow>
                      ) : paginatedData.length ? (
                          paginatedData.map((row) => (
                          <TableRow key={row.id} className="hover:bg-indigo-50/40">
                              <TableCell className="w-10 px-3">
                                {canManageEntries && (
                                  <input
                                    type="checkbox"
                                    aria-label={`${row.machine} kaydını seç`}
                                    checked={selectedEntryIds.has(row.id)}
                                    onChange={() => toggleEntrySelection(row.id)}
                                    className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                                  />
                                )}
                              </TableCell>
                              {columns.map(column => {
                                  if (columnVisibility[column.id] === false) return null;
                                  
                                  let cellContent: any;
                                  
                                  if (column.id === 'kurtarilan') {
                                      const machine = machinesByName.get(row.machine);
                                      const salvagedValue = machine?.metricDefinitions
                                          .filter(def => ['salvage', 'tertiary_salvage'].includes(def.role))
                                          .reduce((sum, def) => sum + (Number(row.metrics[def.name]) || 0), 0);
                                      cellContent = salvagedValue || 0;
                                  } else {
                                    const baseFields = ['id', 'machine', 'department', 'operator', 'timestamp', 'netProduction', 'secondaryProduction', 'bQuality', 'efficiency', 'workOrderCustomId'];
                                    if (baseFields.includes(column.id)) {
                                        cellContent = (row as any)[column.id];
                                    } else {
                                        cellContent = row.metrics[column.id] ?? '';
                                    }
                                  }

                                  if (column.id === 'efficiency') {
                                      cellContent = `${Number(cellContent).toFixed(1)}%`;
                                  } else if (typeof cellContent === 'number') {
                                      cellContent = cellContent.toLocaleString('tr-TR');
                                  }
                                  
                                  if (column.id === 'workOrderCustomId') {
                                      cellContent = `${row.workOrderCustomId || '—'} ${row.workOrderMarkalama ? `(${row.workOrderMarkalama})` : ''}`
                                  } else {
                                      cellContent = cellContent || '—';
                                  }

                                  if (column.id === 'actions') {
                                    return (
                                      <TableCell key={column.id} className="text-right">
                                        {canManageEntries && (
                                            <DropdownMenu>
                                              <DropdownMenuTrigger asChild>
                                                <Button disabled={isDeleting} aria-haspopup="true" size="icon" variant="ghost">
                                                  <MoreHorizontal className="h-4 w-4" />
                                                  <span className="sr-only">Menüyü aç</span>
                                                </Button>
                                              </DropdownMenuTrigger>
                                              <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                                <DropdownMenuItem onSelect={(e) => {
                                                    e.preventDefault();
                                                    const originalEntry = productionEntries.find(p => p.id === row.id);
                                                    if (originalEntry) {
                                                        handleEditClick(originalEntry);
                                                    }
                                                }}>
                                                    Düzenle
                                                </DropdownMenuItem>
                                                <DropdownMenuItem 
                                                  onSelect={(e) => {
                                                      e.preventDefault();
                                                      handleDeleteClick(row.id);
                                                  }}
                                                  className="text-destructive focus:text-destructive-foreground">
                                                  <Trash2 className="mr-2 h-4 w-4" />
                                                    Sil
                                                </DropdownMenuItem>
                                              </DropdownMenuContent>
                                            </DropdownMenu>
                                        )}
                                      </TableCell>
                                    );
                                  }

                                  return <TableCell key={column.id} className="whitespace-nowrap px-3 py-2 text-sm">{cellContent}</TableCell>
                              })}
                          </TableRow>
                          ))
                      ) : (
                          <TableRow>
                          <TableCell colSpan={visibleColumnCount + 1} className="h-24 text-center">
                              Sonuç bulunamadı.
                          </TableCell>
                          </TableRow>
                      )}
                  </TableBody>
              </Table>
            </div>
             <div className="flex items-center justify-end space-x-2 py-4">
                  <div className="flex-1 text-sm text-muted-foreground">
                      Toplam {sortedData.length} kayıttan {Math.min(pagination.pageIndex * pagination.pageSize + 1, sortedData.length)}-{Math.min((pagination.pageIndex + 1) * pagination.pageSize, sortedData.length)} arası gösteriliyor.
                  </div>
                  <div className="space-x-2">
                  <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPagination(p => ({ ...p, pageIndex: p.pageIndex - 1 }))}
                      disabled={pagination.pageIndex === 0}
                  >
                      Önceki
                  </Button>
                  <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPagination(p => ({ ...p, pageIndex: p.pageIndex + 1 }))}
                      disabled={pagination.pageIndex >= pageCount - 1}
                  >
                      Sonraki
                  </Button>
                  </div>
              </div>
          </CardContent>
        </Card>
      </div>

      <PrintDialog 
        open={isPrintDialogOpen} 
        onOpenChange={setIsPrintDialogOpen}
      >
        <PrintableTable columns={columns} data={sortedData} columnVisibility={columnVisibility} machinesByName={machinesByName} />
      </PrintDialog>

      <Dialog open={promptOpen} onOpenChange={value => { if (!promptBusy) setPromptOpen(value); }}>
        <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Analiz Promptu</DialogTitle>
            <DialogDescription>Kaydedilen talimatlar sonraki rapor analizlerinde ortak kullanılır. Rapor verileri otomatik eklenir.</DialogDescription>
          </DialogHeader>
          {promptSettings ? <div className="space-y-2">
            {!promptSettings.configured && <p role="alert" className="text-sm text-destructive">Yapay zekâ API anahtarı sunucuda tanımlı değil.</p>}
            <Label htmlFor="analysis-prompt">Analiz talimatları</Label>
            <Textarea id="analysis-prompt" rows={14} value={promptText} onChange={event => setPromptText(event.target.value)} maxLength={PRODUCTION_ANALYSIS_PROMPT_LIMIT} disabled={promptBusy} className="text-base sm:text-sm" />
            <p className="text-xs text-muted-foreground">{promptText.length.toLocaleString('tr-TR')} / 12.000{promptSettings.updatedBy ? ` · Son düzenleyen: ${promptSettings.updatedBy}` : ''}</p>
          </div> : <p className="text-sm">{promptBusy ? 'Yükleniyor…' : 'Ayarlar yüklenemedi. Pencereyi kapatıp tekrar açın.'}</p>}
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={promptBusy || !promptSettings} onClick={() => setPromptText(DEFAULT_PRODUCTION_ANALYSIS_PROMPT)}>Varsayılanı Getir</Button>
            <Button onClick={saveAnalysisPrompt} disabled={promptBusy || !promptSettings || !promptText.trim()}>{promptBusy ? 'Bekleyin…' : 'Kaydet'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isAnalysisDialogOpen} onOpenChange={setAnalysisDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
                <BrainCircuit /> Yapay Zeka Üretim Analizi
            </DialogTitle>
            <DialogDescription>
              {isAnalyzing
                ? "Yapay zeka, seçilen tarih aralığındaki üretim verilerini analiz ediyor. Bu işlem, veri miktasına bağlı olarak birkaç saniye sürebilir."
                : "Yapay zeka, seçilen tarih aralığındaki üretim verilerini analiz etti."}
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
                    <h3 className="font-semibold mb-2 text-lg">Genel Özet</h3>
                    <p className="text-sm text-muted-foreground bg-muted/50 p-4 rounded-md whitespace-pre-wrap">{analysisResult.summary}</p>
                </div>
                 <div>
                    <h3 className="font-semibold mb-2 text-lg text-green-600">Olumlu Gözlemler</h3>
                    <ul className="space-y-2 list-disc list-inside">
                        {analysisResult.positiveObservations.map((action, index) => (
                            <li key={index} className="text-sm text-muted-foreground">{action}</li>
                        ))}
                    </ul>
                </div>
                <div>
                    <h3 className="font-semibold mb-2 text-lg text-destructive">Geliştirilecek Alanlar</h3>
                    <ul className="space-y-2 list-disc list-inside">
                        {analysisResult.areasForImprovement.map((item, index) => (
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
      
      <Dialog open={isEditDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent className="sm:max-w-md">
              <DialogHeader>
                  <DialogTitle>Girişi Düzenle</DialogTitle>
                  <DialogDescription>
                      {selectedEntry?.machine} için üretim verilerini güncelleyin.
                  </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                  {selectedEntry && (selectedEntry.metricDefinitionsSnapshot || machinesByName.get(selectedEntry.machine)?.metricDefinitions || []).map(metric => (
                      <div key={metric.name} className="grid grid-cols-4 items-center gap-4">
                          <Label htmlFor={`edit-metric-${metric.name}`} className="text-right">
                              {metric.name}
                          </Label>
                          <div className="col-span-3">
                            <MetricInput 
                                metric={metric}
                                value={editMetricValues[metric.name] || ""}
                                onChange={value => setEditMetricValues(prev => ({...prev, [metric.name]: value}))}
                            />
                          </div>
                      </div>
                  ))}
                  {canManageEntries && (
                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="edit-timestamp" className="text-right">
                            Zaman
                        </Label>
                        <Input 
                            id="edit-timestamp" 
                            type="text"
                            value={editTimestamp}
                            onChange={(e) => setEditTimestamp(e.target.value)}
                            className="col-span-3"
                        />
                    </div>
                  )}
              </div>
              <DialogFooter>
                  <Button variant="outline" onClick={() => setEditDialogOpen(false)}>İptal</Button>
                  <Button onClick={handleSaveChanges} disabled={isSaving}>
                    {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Değişiklikleri Kaydet
                  </Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>
      <AlertDialog open={isAlertOpen} onOpenChange={open => { if (!deleteLock.current) setIsAlertOpen(open); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
            <AlertDialogDescription>
              {entryToDelete
                ? "Bu üretim girişi kalıcı olarak silinecektir. Bu işlem geri alınamaz."
                : `${selectedEntryIds.size} seçili üretim girdisi kalıcı olarak silinecektir. Bu işlem geri alınamaz.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>İptal</AlertDialogCancel>
            <AlertDialogAction disabled={isDeleting} onClick={event => { event.preventDefault(); void handleConfirmDelete(); }}>
              {isDeleting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Siliniyor…</> : 'Sil'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
