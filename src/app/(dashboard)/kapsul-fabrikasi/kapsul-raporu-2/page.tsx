
"use client"

import * as React from "react"
import Link from "next/link"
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
import { Loader2, Settings2, Calendar as CalendarIcon, ArrowUpDown, ChevronDown, Search, GripVertical, Save, Printer, Download } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format, startOfWeek, startOfMonth } from "date-fns"
import { tr } from "date-fns/locale"
import { type DateRange } from "react-day-picker"
import { cn, parseTurkishDate } from "@/lib/utils"
import _ from "lodash"
import { DndContext, closestCenter, useSensor, useSensors, PointerSensor, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import { X } from "lucide-react"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import * as XLSX from "xlsx"
import { renderToStaticMarkup } from 'react-dom/server';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"


type Column = {
  id: string
  label: string
}

type SortableColumnProps = {
  column: Column;
  onRemove: (id: string) => void;
};

const SortableColumnItem: React.FC<SortableColumnProps> = ({ column, onRemove }) => {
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


export default function KapsulRaporu2Page() {
  const { machines, departments, hats, fetchMachines, fetchDepartments, fetchHats, dataLoaded, productionEntries, fetchAndSetProductionEntries } = useStore()
  const { toast } = useToast();

  // State for report configuration
  const [dateRange, setDateRange] = React.useState<DateRange | undefined>({
    from: new Date(),
    to: new Date(),
  })
  const [selectedMachines, setSelectedMachines] = React.useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    const saved = localStorage.getItem('kapsulRaporu2_selectedMachines');
    return saved ? JSON.parse(saved) : [];
  });
  const [selectedMetrics, setSelectedMetrics] = React.useState<Record<string, string[]>>(() => {
     if (typeof window === 'undefined') return {};
    const saved = localStorage.getItem('kapsulRaporu2_selectedMetrics');
    return saved ? JSON.parse(saved) : {};
  });
  const [groupBy, setGroupBy] = React.useState<string>("gun")

  // UI State
  const [isConfigOpen, setConfigOpen] = React.useState(false)
  const [isLoading, setIsLoading] = React.useState(false)
  const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = React.useState(false);

  // Data State
  const [reportData, setReportData] = React.useState<any[]>([])
  const [reportColumns, setReportColumns] = React.useState<Column[]>(() => {
    if (typeof window === 'undefined') return [];
    const saved = localStorage.getItem('kapsulRaporu2_reportColumns');
    return saved ? JSON.parse(saved) : [];
  });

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

  React.useEffect(() => {
    fetchMachines()
    fetchDepartments()
    fetchHats()
  }, [fetchMachines, fetchDepartments, fetchHats])

  const saveConfiguration = () => {
    localStorage.setItem('kapsulRaporu2_selectedMachines', JSON.stringify(selectedMachines));
    localStorage.setItem('kapsulRaporu2_selectedMetrics', JSON.stringify(selectedMetrics));
    localStorage.setItem('kapsulRaporu2_reportColumns', JSON.stringify(reportColumns));
    setInitialColumnState({
        columns: reportColumns,
        machines: selectedMachines,
        metrics: selectedMetrics,
    });
    toast({ title: "Başarılı", description: "Rapor yapılandırması kaydedildi." });
  }

  const kapsulHats = React.useMemo(() => hats.filter(h => h.category === "Kapsül Montaj"), [hats])
  const kapsulDepartments = React.useMemo(() => departments.filter(d => kapsulHats.some(h => h.name === d.hat)), [departments, kapsulHats])
  const kapsulMachines = React.useMemo(() => machines.filter(m => kapsulDepartments.some(d => d.name === m.department)), [machines, kapsulDepartments])

  const handleGenerateReport = async () => {
    if (!dateRange || !dateRange.from) {
        toast({ title: "Hata", description: "Lütfen bir tarih aralığı seçin.", variant: "destructive" });
        return;
    }
    if (selectedMachines.length === 0) {
        toast({ title: "Hata", description: "Lütfen en az bir makine seçin.", variant: "destructive" });
        return;
    }

    setIsLoading(true);
    await fetchAndSetProductionEntries({
        date: dateRange,
        selectedCategory: 'Kapsül Montaj',
        selectedHat: 'all',
        selectedDepartment: 'all',
        selectedMachine: 'all',
        selectedWorkOrder: 'all'
    });
  }

  React.useEffect(() => {
    if (isLoading && productionEntries) {
        processReportData();
        setIsLoading(false);
    } else if (isLoading) { // Loading but no entries found
        setReportData([]);
        setIsLoading(false);
    }
  }, [productionEntries, isLoading]);

  const baseColumns = React.useMemo((): Column[] => {
    const columns: Column[] = [];
    if (groupBy === 'gun') {
        columns.push({ id: 'tarih', label: 'Tarih' });
    } else if (groupBy === 'vardiya') {
        columns.push({ id: 'vardiya', label: 'Vardiya' });
    } else if (groupBy === 'kalibre') {
        columns.push({ id: 'kalibre', label: 'Kalibre' });
    } else if (groupBy === 'vardiya_kalibre_gun') {
        columns.push({ id: 'tarih', label: 'Tarih' });
        columns.push({ id: 'vardiya', label: 'Vardiya' });
        columns.push({ id: 'kalibre', label: 'Kalibre' });
    }
    return columns;
}, [groupBy]);


  const updateReportColumns = React.useCallback(() => {
    const newMetricColumns: Column[] = [];
    selectedMachines.forEach(machineName => {
        const machineMetrics = selectedMetrics[machineName] || [];
        machineMetrics.forEach(metricName => {
            const columnId = `${machineName}__${metricName}`;
            if (!newMetricColumns.some(c => c.id === columnId)) {
              newMetricColumns.push({ id: columnId, label: `${machineName} - ${metricName}`});
            }
        });
    });

    setReportColumns(currentColumns => {
      // Filter out columns that are no longer selected
      const currentFiltered = currentColumns.filter(c => newMetricColumns.some(nc => nc.id === c.id));

      // Add any brand new columns that weren't there before
      const existingIds = new Set(currentFiltered.map(c => c.id));
      const brandNewColumns = newMetricColumns.filter(nc => !existingIds.has(nc.id));
      
      const combined = [...currentFiltered, ...brandNewColumns];

      // Use _.uniqBy to ensure no duplicates slip through, just in case
      return _.uniqBy(combined, 'id');
    });
  }, [selectedMachines, selectedMetrics]);


  React.useEffect(() => {
    updateReportColumns();
  }, [selectedMachines, selectedMetrics, updateReportColumns]);


 const processReportData = () => {
    let groupingKeyFn: (entry: ProductionEntry) => string;

    switch(groupBy) {
        case 'vardiya':
            groupingKeyFn = (entry) => entry.metrics['Vardiya'] as string || 'Bilinmiyor';
            break;
        case 'kalibre':
            groupingKeyFn = (entry) => entry.metrics['Kalibre'] as string || 'Bilinmiyor';
            break;
        case 'vardiya_kalibre_gun':
            groupingKeyFn = (entry) => {
                const datePart = parseTurkishDate(entry.timestamp).toLocaleDateString('tr-TR');
                const vardiya = entry.metrics['Vardiya'] as string || 'Bilinmiyor';
                const kalibre = entry.metrics['Kalibre'] as string || 'Bilinmiyor';
                return `${datePart}#${vardiya}#${kalibre}`;
            };
            break;
        case 'gun':
        default:
            groupingKeyFn = (entry) => parseTurkishDate(entry.timestamp).toLocaleDateString('tr-TR');
            break;
    }

    const groupedData = _.groupBy(productionEntries, groupingKeyFn);
    
    let processedData = Object.entries(groupedData).map(([key, entries]) => {
        const row: any = {};
        
        if (groupBy === 'gun') {
            row.tarih = key;
        } else if (groupBy === 'vardiya') {
            row.vardiya = key;
        } else if (groupBy === 'kalibre') {
            row.kalibre = key;
        } else if (groupBy === 'vardiya_kalibre_gun') {
            const [date, vardiya, kalibre] = key.split('#');
            row.tarih = date;
            row.vardiya = vardiya;
            row.kalibre = kalibre;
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
        return dateA - dateB; // Sort by date ascending (oldest first)
    });

    setReportData(processedData);
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (active.id !== over?.id) {
        setReportColumns((items) => {
            const oldIndex = items.findIndex(item => item.id === active.id);
            const newIndex = items.findIndex(item => item.id === over?.id);
            return arrayMove(items, oldIndex, newIndex);
        });
    }
  };
  
  const setQuickDateRange = (range: 'today' | 'this_week' | 'this_month') => {
    const today = new Date();
    if (range === 'today') {
      setDateRange({ from: today, to: today });
    } else if (range === 'this_week') {
      setDateRange({ from: startOfWeek(today, { weekStartsOn: 1 }), to: new Date() });
    } else if (range === 'this_month') {
        setDateRange({ from: startOfMonth(today), to: new Date() });
    }
  };

  const handleExportExcel = () => {
    if (reportData.length === 0) {
        toast({ title: "Veri Yok", description: "Dışa aktarılacak veri bulunamadı." });
        return;
    }

    const headers = [...baseColumns, ...reportColumns].map(col => col.label);
    const dataToExport = reportData.map(row => {
        const rowData: (string | number)[] = [];
        baseColumns.forEach(col => rowData.push(row[col.id] || ''));
        reportColumns.forEach(col => rowData.push(row[col.id] || 0));
        return rowData;
    });
    
    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...dataToExport]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Dinamik Kapsül Raporu");
    XLSX.writeFile(workbook, `DinamikRapor_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
  };

  const handleDownloadPdf = async () => {
    if (reportData.length === 0) {
        toast({ title: "Veri Yok", description: "PDF oluşturulacak veri bulunamadı." });
        return;
    }
    setIsDownloadingPdf(true);
    const reportElement = document.getElementById('report-table-area');
    if (!reportElement) {
        toast({ title: "Hata", description: "Rapor içeriği bulunamadı.", variant: "destructive" });
        setIsDownloadingPdf(false);
        return;
    }

    try {
        const canvas = await html2canvas(reportElement, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF({
            orientation: 'landscape',
            unit: 'pt',
            format: 'a2', // Use a larger format to fit more columns
        });
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const imgWidth = canvas.width;
        const imgHeight = canvas.height;
        const ratio = imgWidth / imgHeight;
        const width = pdfWidth;
        const height = width / ratio;

        pdf.addImage(imgData, 'PNG', 0, 0, width, height > pdfHeight ? pdfHeight : width / ratio);
        pdf.save('KapsulRaporu_Dinamik.pdf');
    } catch (error) {
        console.error("PDF oluşturma hatası:", error);
        toast({ title: "PDF Oluşturma Hatası", description: "PDF oluşturulurken bir sorun oluştu.", variant: "destructive" });
    } finally {
        setIsDownloadingPdf(false);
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

  const allDataLoaded = dataLoaded.machines && dataLoaded.departments && dataLoaded.hats

  return (
    <>
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-bold">Dinamik Kapsül Raporu</h1>
        <p className="text-muted-foreground">
          Kendi özel raporlarınızı oluşturun, filtreleyin ve sıralayın.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle>Rapor Kontrol Paneli</CardTitle>
            <Button variant="outline" size="icon" onClick={() => setConfigOpen(!isConfigOpen)}>
              <Settings2 className="h-4 w-4" />
              <span className="sr-only">Raporu Yapılandır</span>
            </Button>
          </div>
          <CardDescription>
            Raporunuzda görünecek verileri ve sıralama düzenini seçin.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-4 p-4 border rounded-lg bg-muted/50">
            {/* Date Range Picker */}
            <div className="space-y-1">
              <Label>Tarih Aralığı</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button id="date" variant={"outline"} className={cn("w-[260px] justify-start text-left font-normal bg-background", !dateRange && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dateRange?.from ? (dateRange.to ? (<>{format(dateRange.from, "d MMM, yyyy", { locale: tr })} - {format(dateRange.to, "d MMMM yyyy", { locale: tr })}</>) : (format(dateRange.from, "d MMMM yyyy", { locale: tr }))) : (<span>Tarih aralığı seçin</span>)}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar initialFocus mode="range" defaultMonth={dateRange?.from} selected={dateRange} onSelect={setDateRange} numberOfMonths={2} locale={tr} />
                </PopoverContent>
              </Popover>
            </div>
             <div className="flex items-center gap-2 border-l pl-4">
                <Button variant="outline" size="sm" onClick={() => setQuickDateRange('today')}>Bugün</Button>
                <Button variant="outline" size="sm" onClick={() => setQuickDateRange('this_week')}>Bu Hafta</Button>
                <Button variant="outline" size="sm" onClick={() => setQuickDateRange('this_month')}>Bu Ay</Button>
            </div>
            {/* Group By */}
            <div className="space-y-1">
              <Label>Gruplama Kriteri</Label>
              <Select value={groupBy} onValueChange={setGroupBy}>
                <SelectTrigger className="w-[200px] bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="gun">Gün Bazında</SelectItem>
                  <SelectItem value="vardiya">Vardiya Bazında</SelectItem>
                  <SelectItem value="kalibre">Kalibre Bazında</SelectItem>
                  <SelectItem value="vardiya_kalibre_gun">Vardiya, Kalibre ve Gün</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="border-l pl-4 ml-4 flex gap-2">
               <Button onClick={handleGenerateReport} disabled={isLoading}>
                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                Raporu Oluştur
              </Button>
              <Button onClick={() => setIsPrintDialogOpen(true)} variant="outline" disabled={isLoading || reportData.length === 0}><Printer className="mr-2 h-4 w-4" /> Yazdır</Button>
              <Button onClick={handleDownloadPdf} variant="outline" disabled={isLoading || reportData.length === 0 || isDownloadingPdf}>
                {isDownloadingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />} PDF İndir
              </Button>
              <Button onClick={handleExportExcel} variant="outline" disabled={isLoading || reportData.length === 0}><Download className="mr-2 h-4 w-4" /> Excel'e Aktar</Button>
            </div>
          </div>
          
          {/* Collapsible Configuration */}
          {isConfigOpen && (
            <div className="p-4 border rounded-lg bg-muted/50 space-y-4">
                <div className="flex justify-between items-center">
                 <h3 className="text-lg font-medium">Sütunları Yapılandır</h3>
                 <Button onClick={saveConfiguration} disabled={!hasConfigChanged || isLoading} size="sm">
                     <Save className="mr-2 h-4 w-4" />
                     Değişiklikleri Kaydet
                 </Button>
                </div>
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                     <div>
                        <Label className="font-semibold mb-2 block">Makineler ve Metrikler</Label>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {kapsulMachines.map(machine => (
                                <div key={machine.id} className="p-3 border rounded-md bg-background">
                                    <div className="flex items-center space-x-2 mb-2">
                                        <Checkbox id={`machine-${machine.id}`}
                                            checked={selectedMachines.includes(machine.name)}
                                            onCheckedChange={(checked) => {
                                                const isChecked = !!checked;
                                                setSelectedMachines(prev => isChecked ? [...prev, machine.name] : prev.filter(m => m !== machine.name));
                                                if (!isChecked) {
                                                    setSelectedMetrics(prev => {
                                                        const newState = { ...prev };
                                                        delete newState[machine.name];
                                                        return newState;
                                                    });
                                                }
                                            }}
                                        />
                                        <label htmlFor={`machine-${machine.id}`} className="font-semibold text-sm">{machine.name}</label>
                                    </div>
                                    {selectedMachines.includes(machine.name) && (
                                        <div className="pl-4 mt-2 space-y-1 border-l ml-2">
                                            {machine.metricDefinitions.map(metric => (
                                                <div key={metric.name} className="flex items-center space-x-2 text-xs">
                                                     <Checkbox id={`metric-${machine.id}-${metric.name}`}
                                                        checked={selectedMetrics[machine.name]?.includes(metric.name) || false}
                                                        onCheckedChange={(checked) => {
                                                            const isChecked = !!checked;
                                                            setSelectedMetrics(prev => ({
                                                                ...prev,
                                                                [machine.name]: isChecked
                                                                    ? [...(prev[machine.name] || []), metric.name]
                                                                    : (prev[machine.name] || []).filter(m => m !== metric.name)
                                                            }));
                                                        }}
                                                     />
                                                     <label htmlFor={`metric-${machine.id}-${metric.name}`}>{metric.name}</label>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                     </div>
                      <div>
                          <Label className="font-semibold mb-2 block">Sütun Sıralaması</Label>
                            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                                <SortableContext items={reportColumns.map(c => c.id)} strategy={verticalListSortingStrategy}>
                                    <div className="space-y-2">
                                    {reportColumns.map(col => (
                                        <SortableColumnItem key={col.id} column={col} onRemove={() => {}} />
                                    ))}
                                    </div>
                                </SortableContext>
                            </DndContext>
                      </div>
                 </div>
            </div>
          )}

        </CardContent>
      </Card>
      
      {/* Report Table */}
      <Card id="report-table-area">
        <CardHeader>
          <CardTitle>Rapor Sonuçları</CardTitle>
          <CardDescription>
            Oluşturulan dinamik raporun sonuçları aşağıdadır. Sütun başlıklarına tıklayarak sıralayabilirsiniz.
          </CardDescription>
        </CardHeader>
        <CardContent>
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow>
                            {baseColumns.map(col => (
                                <TableHead key={col.id}>{col.label}</TableHead>
                            ))}
                            {reportColumns.map(col => (
                                <TableHead key={col.id}>{col.label}</TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {isLoading ? (
                            <TableRow>
                                <TableCell colSpan={baseColumns.length + reportColumns.length || 1} className="h-24 text-center">
                                    <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                                </TableCell>
                            </TableRow>
                        ) : reportData.length > 0 ? (
                            reportData.map((row, index) => (
                                <TableRow key={index} className={cn(
                                    { "bg-green-100 dark:bg-green-900/20 hover:bg-green-200 dark:hover:bg-green-900/30": row.kalibre === "SP" },
                                    { "bg-red-100 dark:bg-red-900/20 hover:bg-red-200 dark:hover:bg-red-900/30": row.kalibre === "SR" },
                                    { "bg-blue-100 dark:bg-blue-900/20 hover:bg-blue-200 dark:hover:bg-blue-900/30": row.kalibre === "LR" }
                                )}>
                                    {baseColumns.map(col => (
                                         <TableCell key={col.id} className="font-semibold">
                                            {row[col.id]}
                                        </TableCell>
                                    ))}
                                    {reportColumns.map(col => (
                                        <TableCell key={col.id}>
                                            {typeof row[col.id] === 'number' ? row[col.id].toLocaleString('tr-TR') : row[col.id]}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={baseColumns.length + reportColumns.length || 1} className="h-24 text-center">
                                Rapor oluşturmak için yukarıdaki kontrolleri kullanın.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                    {reportTotals && (
                         <TableFooter>
                            <TableRow>
                                <TableCell colSpan={baseColumns.length}>Genel Toplam</TableCell>
                                {reportColumns.map(col => (
                                    <TableCell key={`total-${col.id}`} className="font-bold">
                                        {(reportTotals[col.id] || 0).toLocaleString('tr-TR')}
                                    </TableCell>
                                ))}
                            </TableRow>
                        </TableFooter>
                    )}
                </Table>
            </div>
        </CardContent>
      </Card>
    </div>
     <Dialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
        <DialogContent className="sm:max-w-6xl">
            <DialogHeader>
                <DialogTitle>Rapor Yazdırma Önizlemesi</DialogTitle>
                <DialogDescription>
                    Aşağıdaki rapor yazdırılacak.
                </DialogDescription>
            </DialogHeader>
            <div className="max-h-[70vh] overflow-auto border rounded-md">
                {/* Printable content here */}
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsPrintDialogOpen(false)}>
                    Kapat
                </Button>
                <Button onClick={() => window.print()}>
                    <Printer className="mr-2 h-4 w-4" /> Yazdır
                </Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
