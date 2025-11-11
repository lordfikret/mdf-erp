
"use client"

import * as React from "react"
import { useStore, type ProductionEntry, type Machine, type Department, type Hat } from "@/lib/store"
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
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Loader2, Settings2, Calendar as CalendarIcon, Save, Printer, Download, Search, Box } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format, startOfWeek, startOfMonth, endOfMonth, endOfDay, startOfDay } from "date-fns"
import { tr } from "date-fns/locale"
import { type DateRange } from "react-day-picker"
import { cn, parseTurkishDate } from "@/lib/utils"
import _ from "lodash"
import { DndContext, closestCenter, useSensor, useSensors, PointerSensor, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import { GripVertical, X } from "lucide-react"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import * as XLSX from "xlsx"
import { Badge } from "@/components/ui/badge"
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';


type Column = {
  id: string
  label: string
}

type SortableColumnProps = {
  column: Column;
};

const SortableColumnItem: React.FC<SortableColumnProps> = ({ column }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: column.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-2 p-2 bg-background rounded-md border">
        <Button variant="ghost" size="icon" className="cursor-grab h-8 w-8" {...listeners} {...attributes}>
             <GripVertical className="h-4 w-4" />
        </Button>
        <span className="flex-grow text-sm">{column.label}</span>
    </div>
  );
};


type ReportPanelProps = {
    reportId: 'A' | 'B';
    reportTitle: string;
    kapsulMachines: Machine[];
    isLoading: boolean;
    allProductionEntries: ProductionEntry[];
    groupBy: string;
    reportColumns: Column[];
    setReportColumns: (columns: Column[] | ((prev: Column[]) => Column[])) => void;
    baseColumns: Column[];
    reportData: any[];
    setReportData: React.Dispatch<React.SetStateAction<any[]>>;
};

const ReportPanel: React.FC<ReportPanelProps> = ({
    reportId,
    reportTitle,
    kapsulMachines,
    isLoading,
    allProductionEntries,
    groupBy,
    reportColumns,
    setReportColumns,
    baseColumns,
    reportData,
    setReportData,
}) => {
    const { toast } = useToast();

    // State for report configuration
    const [selectedMachines, setSelectedMachines] = React.useState<string[]>(() => {
        if (typeof window === 'undefined') return [];
        const saved = localStorage.getItem(`kapsulRaporu2_selectedMachines${reportId}`);
        return saved ? JSON.parse(saved) : [];
    });
    const [selectedMetrics, setSelectedMetrics] = React.useState<Record<string, string[]>>(() => {
        if (typeof window === 'undefined') return {};
        const saved = localStorage.getItem(`kapsulRaporu2_selectedMetrics${reportId}`);
        return saved ? JSON.parse(saved) : {};
    });

    const [isConfigOpen, setConfigOpen] = React.useState(false);

    const [initialColumnState, setInitialColumnState] = React.useState({
        columns: reportColumns,
        machines: selectedMachines,
        metrics: selectedMetrics,
    });
    
    const hasConfigChanged = React.useMemo(() => {
        return !_.isEqual(initialColumnState.columns, reportColumns) ||
               !_.isEqual(initialColumnState.machines, selectedMachines) ||
               !_.isEqual(initialColumnState.metrics, selectedMetrics);
    }, [initialColumnState, reportColumns, selectedMachines, selectedMetrics]);


    const sensors = useSensors(useSensor(PointerSensor));

    const saveConfiguration = () => {
        localStorage.setItem(`kapsulRaporu2_selectedMachines${reportId}`, JSON.stringify(selectedMachines));
        localStorage.setItem(`kapsulRaporu2_selectedMetrics${reportId}`, JSON.stringify(selectedMetrics));
        localStorage.setItem(`kapsulRaporu2_reportColumns${reportId}`, JSON.stringify(reportColumns));
        setInitialColumnState({
            columns: reportColumns,
            machines: selectedMachines,
            metrics: selectedMetrics,
        });
        toast({ title: `${reportTitle} Kaydedildi`, description: "Rapor yapılandırması kaydedildi." });
    }

    const updateReportColumns = React.useCallback(() => {
        const newMetricColumns: Column[] = [];
        selectedMachines.forEach(machineName => {
            const machineMetrics = selectedMetrics[machineName] || [];
            machineMetrics.forEach(metricName => {
                const columnId = `${machineName}__${metricName}`;
                if (!newMetricColumns.some(c => c.id === columnId)) {
                    newMetricColumns.push({ id: columnId, label: `${machineName} - ${metricName}` });
                }
            });
        });
        setReportColumns(currentColumns => {
            const currentFiltered = currentColumns.filter(c => newMetricColumns.some(nc => nc.id === c.id));
            const existingIds = new Set(currentFiltered.map(c => c.id));
            const brandNewColumns = newMetricColumns.filter(nc => !existingIds.has(nc.id));
            const combined = [...currentFiltered, ...brandNewColumns];
            return _.uniqBy(combined, 'id');
        });
    }, [selectedMachines, selectedMetrics, setReportColumns]);
    
    React.useEffect(() => {
        updateReportColumns();
    }, [selectedMachines, selectedMetrics, updateReportColumns]);
    
    const processReportData = React.useCallback(() => {
        let groupingKeyFn: (entry: ProductionEntry) => string;
        switch (groupBy) {
            case 'vardiya': groupingKeyFn = (entry) => entry.metrics['Vardiya'] as string || 'Bilinmiyor'; break;
            case 'kalibre': groupingKeyFn = (entry) => entry.metrics['Kalibre'] as string || 'Bilinmiyor'; break;
            case 'vardiya_kalibre_gun':
                groupingKeyFn = (entry) => {
                    const datePart = parseTurkishDate(entry.timestamp).toLocaleDateString('tr-TR');
                    const vardiya = entry.metrics['Vardiya'] as string || 'Bilinmiyor';
                    const kalibre = entry.metrics['Kalibre'] as string || 'Bilinmiyor';
                    return `${datePart}#${vardiya}#${kalibre}`;
                };
                break;
            case 'gun': default:
                groupingKeyFn = (entry) => parseTurkishDate(entry.timestamp).toLocaleDateString('tr-TR');
                break;
        }

        const groupedData = _.groupBy(allProductionEntries, groupingKeyFn);
        
        let processedData = Object.entries(groupedData).map(([key, entries]) => {
            const row: any = {};
            if (groupBy === 'gun') row.tarih = key;
            else if (groupBy === 'vardiya') row.vardiya = key;
            else if (groupBy === 'kalibre') row.kalibre = key;
            else if (groupBy === 'vardiya_kalibre_gun') {
                const [date, vardiya, kalibre] = key.split('#');
                row.tarih = date; row.vardiya = vardiya; row.kalibre = kalibre;
            }
            selectedMachines.forEach(machineName => {
                const machineEntries = entries.filter(e => e.machine === machineName);
                const machineMetrics = selectedMetrics[machineName] || [];
                machineMetrics.forEach(metricName => {
                    const total = _.sumBy(machineEntries, entry => Number(entry.metrics[metricName]) || 0);
                    row[`${machineName}__${metricName}`] = total;
                });
            });
            return row;
        });

        processedData.sort((a, b) => {
            const dateA = a.tarih ? parseTurkishDate(a.tarih).getTime() : 0;
            const dateB = b.tarih ? parseTurkishDate(b.tarih).getTime() : 0;
            if (dateA !== dateB) return dateA - dateB;

            const vardiyaOrder = ['X', 'Y', 'Z'];
            const vardiyaA = a.vardiya ? vardiyaOrder.indexOf(a.vardiya) : -1;
            const vardiyaB = b.vardiya ? vardiyaOrder.indexOf(b.vardiya) : -1;
            if (vardiyaA !== vardiyaB) return vardiyaA - vardiyaB;

            return (a.kalibre || '').localeCompare(b.kalibre || '');
        });

        setReportData(processedData);
    }, [allProductionEntries, groupBy, selectedMachines, selectedMetrics, setReportData]);
    
     React.useEffect(() => {
        if(allProductionEntries.length > 0) {
            processReportData();
        } else {
            setReportData([]);
        }
    }, [allProductionEntries, processReportData, setReportData]);

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            setReportColumns((items) => {
                const oldIndex = items.findIndex(item => item.id === active.id);
                const newIndex = items.findIndex(item => item.id === over.id);
                return arrayMove(items, oldIndex, newIndex);
            });
        }
    };
    
    const reportTotals = React.useMemo(() => {
        if (!reportData || reportData.length === 0) return null;
        const totals: Record<string, number> = {};
        reportColumns.forEach(col => {
            totals[col.id] = _.sumBy(reportData, col.id);
        });
        return totals;
    }, [reportData, reportColumns]);
    
    return (
        <Card className="flex-1 flex flex-col" id={`report-card-${reportId}`}>
            <CardHeader>
                <div className="flex justify-between items-center">
                    <CardTitle>{reportTitle}</CardTitle>
                    <div className="flex items-center gap-2">
                        {hasConfigChanged && (
                            <Badge variant="destructive">Kaydedilmedi</Badge>
                        )}
                         <Button onClick={saveConfiguration} disabled={!hasConfigChanged || isLoading} size="sm"><Save className="mr-2 h-4 w-4" />Kaydet</Button>
                        <Button variant="outline" size="icon" onClick={() => setConfigOpen(!isConfigOpen)}>
                            <Settings2 className="h-4 w-4" />
                            <span className="sr-only">Raporu Yapılandır</span>
                        </Button>
                    </div>
                </div>
            </CardHeader>
             <CardContent className="flex-1 flex flex-col">
                {isConfigOpen && (
                    <div className="p-4 border rounded-lg bg-muted/50 space-y-4 mb-4">
                        <h3 className="text-lg font-medium">Sütunları Yapılandır</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div>
                                <Label className="font-semibold mb-2 block">Makineler ve Metrikler</Label>
                                <ScrollArea className="h-64 pr-4"><div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {kapsulMachines.map(machine => (
                                        <div key={machine.id} className="p-3 border rounded-md bg-background">
                                            <div className="flex items-center space-x-2 mb-2">
                                                <Checkbox id={`machine-${reportId}-${machine.id}`} checked={selectedMachines.includes(machine.name)}
                                                    onCheckedChange={(checked) => {
                                                        const isChecked = !!checked;
                                                        setSelectedMachines(prev => isChecked ? [...prev, machine.name] : prev.filter(m => m !== machine.name));
                                                        if (!isChecked) { setSelectedMetrics(prev => { const newState = { ...prev }; delete newState[machine.name]; return newState; }); }
                                                    }}
                                                /><label htmlFor={`machine-${reportId}-${machine.id}`} className="font-semibold text-sm">{machine.name}</label>
                                            </div>
                                            {selectedMachines.includes(machine.name) && (
                                                <div className="pl-4 mt-2 space-y-1 border-l ml-2">
                                                    {machine.metricDefinitions.map(metric => (
                                                        <div key={metric.name} className="flex items-center space-x-2 text-xs">
                                                            <Checkbox id={`metric-${reportId}-${machine.id}-${metric.name}`} checked={selectedMetrics[machine.name]?.includes(metric.name) || false}
                                                                onCheckedChange={(checked) => {
                                                                    const isChecked = !!checked;
                                                                    setSelectedMetrics(prev => ({ ...prev, [machine.name]: isChecked ? [...(prev[machine.name] || []), metric.name] : (prev[machine.name] || []).filter(m => m !== metric.name) }));
                                                                }}
                                                            /><label htmlFor={`metric-${reportId}-${machine.id}-${metric.name}`}>{metric.name}</label>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div></ScrollArea>
                            </div>
                            <div>
                                <Label className="font-semibold mb-2 block">Sütun Sıralaması</Label>
                                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                                    <SortableContext items={reportColumns.map(c => c.id)} strategy={verticalListSortingStrategy}><div className="space-y-2">
                                        {reportColumns.map(col => (<SortableColumnItem key={col.id} column={col} />))}
                                    </div></SortableContext>
                                </DndContext>
                            </div>
                        </div>
                    </div>
                )}
                 <div className="overflow-auto flex-1" id={`report-table-area-${reportId}`}>
                    <Table style={{ tableLayout: 'fixed', minWidth: '100%' }}>
                         <TableHeader><TableRow>
                            {baseColumns.map(col => (<TableHead key={col.id} className="p-1 text-xs w-20">{col.label}</TableHead>))}
                            {reportColumns.map(col => (<TableHead key={col.id} className="p-1 text-xs w-24 text-center">{col.label}</TableHead>))}
                        </TableRow></TableHeader>
                        <TableBody>
                            {isLoading ? (<TableRow><TableCell colSpan={baseColumns.length + reportColumns.length || 1} className="h-24 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></TableCell></TableRow>)
                            : reportData.length > 0 ? (
                                reportData.map((row, index) => {
                                    const hasNumericData = reportColumns.some(col => {
                                        const cellValue = row[col.id];
                                        return typeof cellValue === 'number' && cellValue !== 0;
                                    });

                                    if (!hasNumericData) return null;

                                    return(
                                    <TableRow key={index} className={cn({"bg-green-100/60 dark:bg-green-900/30": row.kalibre === "SP"},{"bg-red-100/60 dark:bg-red-900/30": row.kalibre === "SR"},{"bg-blue-100/60 dark:bg-blue-900/30": row.kalibre === "LR"})}>
                                        {baseColumns.map(col => (<TableCell key={col.id} className={cn("font-semibold p-1 text-xs", !row[col.id] && 'invisible')}>{row[col.id]}</TableCell>))}
                                        {reportColumns.map(col => {
                                            const cellValue = row[col.id];
                                            const displayValue = (typeof cellValue === 'number' && cellValue !== 0) ? cellValue.toLocaleString('tr-TR') : null;
                                            return <TableCell key={col.id} className={cn("p-1 text-xs text-center", !displayValue && 'invisible')}>{displayValue}</TableCell>
                                        })}
                                    </TableRow>
                                )})
                            ) : (<TableRow><TableCell colSpan={baseColumns.length + reportColumns.length || 1} className="h-24 text-center">Rapor oluşturmak için yukarıdaki kontrolleri kullanın.</TableCell></TableRow>)}
                        </TableBody>
                        {reportTotals && (
                            <TableFooter><TableRow className="bg-muted/80 font-bold">
                                <TableCell colSpan={baseColumns.length} className="p-1 text-xs">Genel Toplam</TableCell>
                                {reportColumns.map(col => {
                                    const totalValue = reportTotals[col.id] || 0;
                                    const displayTotal = totalValue > 0 ? totalValue.toLocaleString('tr-TR') : null;
                                    return <TableCell key={`total-${col.id}`} className={cn("p-1 text-xs text-center", !displayTotal && 'invisible')}>{displayTotal}</TableCell>
                                })}
                            </TableRow></TableFooter>
                        )}
                    </Table>
                </div>
             </CardContent>
        </Card>
    );
};

export default function KapsulRaporu2Page() {
    const { machines, hats, dataLoaded, departments, fetchAndSetProductionEntries, productionEntries: allProductionEntries } = useStore();
    const { toast } = useToast();

    // Shared State
    const [isLoading, setIsLoading] = React.useState(false);
    const [dateRange, setDateRange] = React.useState<DateRange | undefined>(() => {
        if (typeof window === 'undefined') return { from: new Date(), to: new Date() };
        const saved = localStorage.getItem('kapsulRaporu2_dateRange');
        return saved ? JSON.parse(saved) : { from: new Date(), to: new Date() };
    });
    const [groupBy, setGroupBy] = React.useState<string>(() => {
        if (typeof window === 'undefined') return "gun";
        return localStorage.getItem('kapsulRaporu2_groupBy') || "gun";
    });

    // Report A State
    const [reportColumnsA, setReportColumnsA] = React.useState<Column[]>(() => {
        if (typeof window === 'undefined') return [];
        const saved = localStorage.getItem('kapsulRaporu2_reportColumnsA');
        return saved ? JSON.parse(saved) : [];
    });
    const [reportDataA, setReportDataA] = React.useState<any[]>([]);
    
    // Report B State
    const [reportColumnsB, setReportColumnsB] = React.useState<Column[]>(() => {
        if (typeof window === 'undefined') return [];
        const saved = localStorage.getItem('kapsulRaporu2_reportColumnsB');
        return saved ? JSON.parse(saved) : [];
    });
    const [reportDataB, setReportDataB] = React.useState<any[]>([]);

    const [isDownloadingPdf, setIsDownloadingPdf] = React.useState(false);
    const [wasReportGenerated, setWasReportGenerated] = React.useState(false);

    
    React.useEffect(() => {
        localStorage.setItem('kapsulRaporu2_dateRange', JSON.stringify(dateRange));
        localStorage.setItem('kapsulRaporu2_groupBy', groupBy);
    }, [dateRange, groupBy]);

    const kapsulHats = React.useMemo(() => hats.filter(h => h.category === "Kapsül Montaj"), [hats]);
    const kapsulDepartments = React.useMemo(() => departments.filter(d => kapsulHats.some(h => h.name === d.hat)), [departments, kapsulHats]);
    
    const kapsulMachines = React.useMemo(() => {
        const excludedMachines = ["Montaj Pres (1.Hat)", "Montaj Pres (2.Hat)"];
        return machines
            .filter(m => kapsulDepartments.some(d => d.name === m.department))
            .filter(m => !excludedMachines.includes(m.name));
    }, [machines, kapsulDepartments]);

    const baseColumns = React.useMemo((): Column[] => {
        const columns: Column[] = [];
        if (groupBy === 'gun') columns.push({ id: 'tarih', label: 'Tarih' });
        else if (groupBy === 'vardiya') columns.push({ id: 'vardiya', label: 'Vardiya' });
        else if (groupBy === 'kalibre') columns.push({ id: 'kalibre', label: 'Kalibre' });
        else if (groupBy === 'vardiya_kalibre_gun') {
            columns.push({ id: 'tarih', label: 'Tarih' });
            columns.push({ id: 'vardiya', label: 'Vardiya' });
            columns.push({ id: 'kalibre', label: 'Kalibre' });
        }
        return columns;
    }, [groupBy]);

    const packageTotals = React.useMemo(() => {
        const initialTotals = {
            hat1: { SP: 0, SR: 0, LR: 0 },
            hat2: { SP: 0, SR: 0, LR: 0 },
        };
    
        if (!allProductionEntries || allProductionEntries.length === 0) {
            return initialTotals;
        }
    
        return allProductionEntries.reduce((acc, entry) => {
            const kalibre = entry.metrics['Kalibre'] as 'SP' | 'SR' | 'LR';
            const adet = Number(entry.metrics['Paketlenen Adet']) || 0;
            
            if (kalibre && acc.hat1.hasOwnProperty(kalibre) && adet > 0) {
                if (entry.machine.includes('(1.Hat)')) {
                    acc.hat1[kalibre] += adet;
                } else if (entry.machine.includes('(2.Hat)')) {
                    acc.hat2[kalibre] += adet;
                }
            }
            return acc;
        }, initialTotals);
    
    }, [allProductionEntries]);


    const handleGenerateReport = async () => {
        if (!dateRange || !dateRange.from) {
            toast({ title: "Hata", description: "Lütfen bir tarih aralığı seçin.", variant: "destructive" });
            return;
        }
        setIsLoading(true);
        setWasReportGenerated(true);
        await fetchAndSetProductionEntries({
            date: dateRange,
            selectedCategory: 'Kapsül Montaj',
            selectedHat: 'all',
            selectedDepartment: 'all',
            selectedMachine: 'all',
            selectedWorkOrder: 'all'
        });
        // isLoading will be set to false in the useEffect of the ReportPanel
    };
    
    // This effect ensures loading is turned off once data is received and processed
    React.useEffect(() => {
        if (isLoading && allProductionEntries) {
            setIsLoading(false);
        }
    }, [allProductionEntries, isLoading]);

    const setQuickDateRange = (range: 'today' | 'this_week' | 'this_month') => {
        const today = new Date();
        if (range === 'today') {
          setDateRange({ from: today, to: today });
        } else if (range === 'this_week') {
          setDateRange({ from: startOfWeek(today, { weekStartsOn: 1 }), to: today });
        } else if (range === 'this_month') {
            setDateRange({ from: startOfMonth(today), to: endOfMonth(today) });
        }
    };
    
    const handleExportExcel = () => {
        const combinedHeaders = [
            ...baseColumns.map(c => c.label),
            ...reportColumnsA.map(c => c.label),
            '---', // Separator
            ...reportColumnsB.map(c => c.label),
        ];

        const combinedReportMap = new Map<string, any>();
        const getRowKey = (row: any) => baseColumns.map(c => row[c.id]).join('-');

        reportDataA.forEach(row => {
            combinedReportMap.set(getRowKey(row), { ...row });
        });

        reportDataB.forEach(row => {
            const key = getRowKey(row);
            const existing = combinedReportMap.get(key) || {};
            combinedReportMap.set(key, { ...existing, ...row });
        });
        
        const combinedData = Array.from(combinedReportMap.values()).sort((a,b) => {
             const dateA = a.tarih ? parseTurkishDate(a.tarih).getTime() : 0;
            const dateB = b.tarih ? parseTurkishDate(b.tarih).getTime() : 0;
            if (dateA !== dateB) return dateA - dateB;

            const vardiyaOrder = ['X', 'Y', 'Z'];
            const vardiyaA = a.vardiya ? vardiyaOrder.indexOf(a.vardiya) : -1;
            const vardiyaB = b.vardiya ? vardiyaOrder.indexOf(b.vardiya) : -1;
            if (vardiyaA !== vardiyaB) return vardiyaA - vardiyaB;

            return (a.kalibre || '').localeCompare(b.kalibre || '');
        });

        const dataToExport = combinedData.map(row => {
            const rowData: (string | number | null)[] = [];
            baseColumns.forEach(c => rowData.push(row[c.id] || null));
            reportColumnsA.forEach(c => rowData.push(row[c.id] || null));
            rowData.push(null); // Separator column
            reportColumnsB.forEach(c => rowData.push(row[c.id] || null));
            return rowData;
        });

        const worksheet = XLSX.utils.aoa_to_sheet([combinedHeaders, ...dataToExport]);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Kapsül Raporu");
        XLSX.writeFile(workbook, `KapsulRaporu_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    const handleDownloadPdf = async () => {
        setIsDownloadingPdf(true);
        const printContainer = document.createElement('div');
        printContainer.id = "print-container-for-pdf";
        printContainer.style.position = 'absolute';
        printContainer.style.left = '-9999px';
        printContainer.style.top = '0';
        printContainer.style.display = 'flex';
        printContainer.style.flexDirection = 'column'; 
        printContainer.style.gap = '16px';
        printContainer.style.background = 'white';
        printContainer.style.padding = '1rem';
        printContainer.style.width = 'fit-content';
        printContainer.style.minWidth = '2400px';

        const style = document.createElement('style');
        style.innerHTML = `
            #print-container-for-pdf { font-family: sans-serif; color: black; }
            #print-container-for-pdf table { border-collapse: collapse !important; width: auto !important; table-layout: auto !important; }
            #print-container-for-pdf th, #print-container-for-pdf td { 
                padding: 1px 2px !important; 
                font-size: 8px !important; 
                white-space: nowrap !important;
                border: 1px solid #ccc !important;
            }
            #print-container-for-pdf th { font-weight: bold; background-color: #f2f2f2 !important; }
            #print-container-for-pdf .card-header, #print-container-for-pdf .overflow-auto { display: block !important; }
            #print-container-for-pdf .summary-section { margin-top: 20px; border-top: 2px solid #333; padding-top: 10px; display: flex; justify-content: space-between; align-items: center; }
            #print-container-for-pdf .summary-totals { font-size: 12px; }
            #print-container-for-pdf .summary-totals div { margin-bottom: 5px; }
            #print-container-for-pdf .summary-legend { font-size: 12px; }
            #print-container-for-pdf .legend-item { display: flex; align-items: center; gap: 8px; margin-bottom: 5px; }
            #print-container-for-pdf .color-box { width: 14px; height: 14px; border: 1px solid #000; }
        `;
        printContainer.appendChild(style);

        const tablesContainer = document.createElement('div');
        tablesContainer.style.display = 'flex';
        tablesContainer.style.gap = '16px';
        
        const cloneA = document.getElementById('report-table-area-A')?.cloneNode(true) as HTMLElement;
        const cloneB = document.getElementById('report-table-area-B')?.cloneNode(true) as HTMLElement;
        
        if (cloneA) tablesContainer.appendChild(cloneA);
        if (cloneB) tablesContainer.appendChild(cloneB);
        printContainer.appendChild(tablesContainer);
        
        const summarySection = document.createElement('div');
        summarySection.className = 'summary-section';

        const totalsDiv = document.createElement('div');
        totalsDiv.className = 'summary-totals';
        totalsDiv.innerHTML = `
            <h3 style="font-weight: bold; font-size: 14px; margin-bottom: 10px;">Toplam Paketlenen Adetler</h3>
            <div><strong>SP:</strong> ${(packageTotals.hat1.SP + packageTotals.hat2.SP).toLocaleString('tr-TR')}</div>
            <div><strong>SR:</strong> ${(packageTotals.hat1.SR + packageTotals.hat2.SR).toLocaleString('tr-TR')}</div>
            <div><strong>LR:</strong> ${(packageTotals.hat1.LR + packageTotals.hat2.LR).toLocaleString('tr-TR')}</div>
        `;
        summarySection.appendChild(totalsDiv);

        const legendDiv = document.createElement('div');
        legendDiv.className = 'summary-legend';
        legendDiv.innerHTML = `
             <div class="legend-item">
                <div class="color-box" style="background-color: #dcfce7; border-color: #16a34a;"></div>
                <span>SP 9mm</span>
            </div>
            <div class="legend-item">
                <div class="color-box" style="background-color: #fee2e2; border-color: #dc2626;"></div>
                <span>SR 5.56mm</span>
            </div>
            <div class="legend-item">
                <div class="color-box" style="background-color: #dbeafe; border-color: #2563eb;"></div>
                <span>LR 7.62mm</span>
            </div>
        `;
        summarySection.appendChild(legendDiv);

        printContainer.appendChild(summarySection);

        document.body.appendChild(printContainer);

        try {
            const canvas = await html2canvas(printContainer, {
                scale: 2,
                useCORS: true,
                backgroundColor: '#ffffff'
            });
            
            document.body.removeChild(printContainer);

            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF({
                orientation: 'landscape',
                unit: 'pt',
                format: 'a2',
            });

            const pdfWidth = pdf.internal.pageSize.getWidth();
            const margin = 40;
            const availableWidth = pdfWidth - (margin * 2);
            const imgWidth = canvas.width;
            const imgHeight = canvas.height;
            const ratio = imgWidth / imgHeight;
            let finalImgWidth = availableWidth;
            let finalImgHeight = availableWidth / ratio;
            const x = margin;
            const y = margin;
            
            pdf.addImage(imgData, 'PNG', x, y, finalImgWidth, finalImgHeight);
            pdf.save('KapsulRaporlari.pdf');
        } catch (error) {
            document.body.removeChild(printContainer);
            console.error("PDF oluşturma hatası:", error);
            toast({ title: "PDF Oluşturma Hatası", description: "PDF oluşturulurken bir sorun oluştu.", variant: "destructive" });
        } finally {
            setIsDownloadingPdf(false);
        }
    };


    const allDataLoaded = dataLoaded.machines && dataLoaded.departments && dataLoaded.hats;
    if (!allDataLoaded) return <div className="flex h-full w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>;

    return (
        <div className="flex flex-col gap-8">
             <div>
                <h1 className="text-3xl font-bold">Dinamik Kapsül Raporu</h1>
                <p className="text-muted-foreground">
                İki farklı raporu yan yana karşılaştırın, kendi özel raporlarınızı oluşturun, filtreleyin ve sıralayın.
                </p>
            </div>
            <Card>
                <CardHeader><CardTitle>Ortak Kontrol Paneli</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                     <div className="flex flex-wrap items-end gap-4 p-4 border rounded-lg bg-muted/50">
                        <div className="space-y-1">
                            <Label>Tarih Aralığı</Label>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button id="date-shared" variant={"outline"} className={cn("w-[260px] justify-start text-left font-normal bg-background", !dateRange && "text-muted-foreground")}>
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {dateRange?.from ? (dateRange.to ? (<>{format(dateRange.from, "d MMM, yyyy", { locale: tr })} - {format(dateRange.to, "d MMM, yyyy", { locale: tr })}</>) : (format(dateRange.from, "d MMM, yyyy", { locale: tr }))) : (<span>Tarih aralığı seçin</span>)}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start"><Calendar initialFocus mode="range" defaultMonth={dateRange?.from} selected={dateRange} onSelect={setDateRange} numberOfMonths={2} locale={tr} /></PopoverContent>
                            </Popover>
                        </div>
                        <div className="space-y-1">
                            <Label>Gruplama Kriteri</Label>
                            <Select value={groupBy} onValueChange={setGroupBy}>
                                <SelectTrigger className="w-[200px] bg-background"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="gun">Gün Bazında</SelectItem>
                                    <SelectItem value="vardiya">Vardiya Bazında</SelectItem>
                                    <SelectItem value="kalibre">Kalibre Bazında</SelectItem>
                                    <SelectItem value="vardiya_kalibre_gun">Vardiya, Kalibre ve Gün</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <Button onClick={handleGenerateReport} disabled={isLoading}>
                            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                            Raporu Oluştur
                        </Button>
                        <div className="flex gap-2 border-l pl-2 ml-2">
                            <Button variant="outline" size="sm" onClick={() => setQuickDateRange('today')}>Günlük</Button>
                            <Button variant="outline" size="sm" onClick={() => setQuickDateRange('this_week')}>Haftalık</Button>
                            <Button variant="outline" size="sm" onClick={() => setQuickDateRange('this_month')}>Aylık</Button>
                        </div>
                         <Button onClick={handleExportExcel} variant="outline" disabled={isLoading}><Download className="mr-2 h-4 w-4" /> Excel'e Aktar</Button>
                         <Button onClick={handleDownloadPdf} variant="outline" disabled={isDownloadingPdf}><Download className="mr-2 h-4 w-4" /> PDF İndir</Button>
                    </div>
                </CardContent>
            </Card>

            {wasReportGenerated && !isLoading && allProductionEntries.length > 0 && (
                 <Card>
                    <CardHeader>
                        <CardTitle>Dönem Özeti</CardTitle>
                    </CardHeader>
                    <CardContent className="flex items-start justify-between">
                        <div className="flex gap-8">
                            {(['SP', 'SR', 'LR'] as const).map(kalibre => {
                                const hat1Total = packageTotals.hat1[kalibre] || 0;
                                const hat2Total = packageTotals.hat2[kalibre] || 0;
                                const total = hat1Total + hat2Total;
                                if (total === 0) return null;
                                return (
                                <div key={kalibre} className="flex flex-col items-center gap-2">
                                    <div className="flex items-center gap-2">
                                        <div className={cn("w-4 h-4 rounded-sm", {
                                            "bg-green-100 border border-green-600": kalibre === "SP",
                                            "bg-red-100 border border-red-600": kalibre === "SR",
                                            "bg-blue-100 border border-blue-600": kalibre === "LR",
                                        })}></div>
                                        <span className="font-bold text-lg">{kalibre}</span>
                                    </div>
                                    <div className="flex items-center gap-4">
                                         <div className="flex flex-col items-center">
                                            <span className="text-xs text-muted-foreground">Hat 1</span>
                                            <span className="font-semibold">{hat1Total.toLocaleString('tr-TR')}</span>
                                         </div>
                                         <div className="flex flex-col items-center">
                                            <span className="text-xs text-muted-foreground">Hat 2</span>
                                            <span className="font-semibold">{hat2Total.toLocaleString('tr-TR')}</span>
                                         </div>
                                          <div className="flex flex-col items-center border-l pl-4 ml-2">
                                            <span className="text-xs text-muted-foreground">TOPLAM</span>
                                            <span className="text-2xl font-bold">{total.toLocaleString('tr-TR')}</span>
                                         </div>
                                    </div>
                                </div>
                            )})}
                        </div>
                        <div>
                             <h3 className="text-lg font-semibold mb-2">Renk Açıklamaları</h3>
                             <div className="space-y-2">
                                <div className="flex items-center gap-2"><div className="w-4 h-4 rounded-sm bg-green-100 border border-green-600"></div><span className="text-sm">SP 9mm</span></div>
                                <div className="flex items-center gap-2"><div className="w-4 h-4 rounded-sm bg-red-100 border border-red-600"></div><span className="text-sm">SR 5.56mm</span></div>
                                <div className="flex items-center gap-2"><div className="w-4 h-4 rounded-sm bg-blue-100 border border-blue-600"></div><span className="text-sm">LR 7.62mm</span></div>
                             </div>
                        </div>
                    </CardContent>
                </Card>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                <ReportPanel reportId="A" reportTitle="Hat 1" kapsulMachines={kapsulMachines} isLoading={isLoading} allProductionEntries={allProductionEntries} groupBy={groupBy} reportColumns={reportColumnsA} setReportColumns={setReportColumnsA} baseColumns={baseColumns} reportData={reportDataA} setReportData={setReportDataA} />
                <ReportPanel reportId="B" reportTitle="Hat 2" kapsulMachines={kapsulMachines} isLoading={isLoading} allProductionEntries={allProductionEntries} groupBy={groupBy} reportColumns={reportColumnsB} setReportColumns={setReportColumnsB} baseColumns={baseColumns} reportData={reportDataB} setReportData={setReportDataB} />
            </div>
        </div>
    );
}
