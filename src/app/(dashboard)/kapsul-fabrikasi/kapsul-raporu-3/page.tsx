
"use client"

import * as React from "react"
import { useStore, type ProductionEntry, type Machine, type User } from "@/lib/store"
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Loader2, Settings2, Calendar as CalendarIcon, Save, Search, GripVertical, X, Download, Printer } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format, startOfWeek, startOfMonth, endOfMonth, endOfDay, startOfDay, subDays } from "date-fns"
import { tr } from "date-fns/locale"
import { type DateRange } from "react-day-picker"
import { cn, parseTurkishDate } from "@/lib/utils"
import _ from "lodash"
import { DndContext, closestCenter, useSensor, useSensors, PointerSensor, DragEndEvent, KeyboardSensor, sortableKeyboardCoordinates } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { DialogFooter } from "@/components/ui/dialog"
import * as XLSX from "xlsx"
import { renderToStaticMarkup } from 'react-dom/server';


type Column = {
  id: string
  label: string
  type: 'column'
}

const SortableColumnItem: React.FC<{ column: Column; onRemove: (column: Column) => void; }> = ({ column, onRemove }) => {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: column.id });
  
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
        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => onRemove(column)}>
            <X className="h-4 w-4" />
        </Button>
    </div>
  );
};

const HatReportTable = ({ 
    title, 
    departmentNames, 
    allProductionEntries, 
    allMachines,
    currentUser,
    updateUserReportConfig,
    fullReportData, // Pass the full, processed data for row alignment
    handleExport,
    handlePrint,
}: { 
    title: string;
    departmentNames: string[];
    allProductionEntries: ProductionEntry[];
    allMachines: Machine[];
    currentUser: User;
    updateUserReportConfig: (config: any) => Promise<void>;
    fullReportData: any[]; // The common data structure for all tables
    handleExport: (hatTitle: string, data: any[], columns: Column[], totals: any) => void;
    handlePrint: (hatTitle: string, data: any[], columns: Column[], totals: any) => void;
}) => {
    const { toast } = useToast();
    const configId = `kapsulRaporu_${departmentNames[0].replace(/\s/g, '')}`;

    const [allPossibleColumns, setAllPossibleColumns] = React.useState<Column[]>([]);
    const [visibleColumns, setVisibleColumns] = React.useState<Column[]>([]);
    const [initialVisibleColumns, setInitialVisibleColumns] = React.useState<Column[]>([]);
    const [isConfigOpen, setConfigOpen] = React.useState(false);
    const [isSavingConfig, setIsSavingConfig] = React.useState(false);
    
    const hasConfigChanged = React.useMemo(() => !_.isEqual(initialVisibleColumns, visibleColumns), [initialVisibleColumns, visibleColumns]);

    const hatMachines = React.useMemo(() => 
        allMachines.filter(m => departmentNames.includes(m.department) && !m.name.toLowerCase().includes('montaj pres'))
    , [allMachines, departmentNames]);

    React.useEffect(() => {
        if (hatMachines.length > 0) {
            const baseCols = [
                { id: 'tarih', label: 'Tarih', type: 'column' as const },
                { id: 'vardiya', label: 'Vardiya', type: 'column' as const },
                { id: 'kalibre', label: 'Kalibre', type: 'column' as const },
            ];
            const metricCols: Column[] = [];
            hatMachines.forEach(m => {
                m.metricDefinitions.forEach(def => {
                    metricCols.push({ id: `${m.name}__${def.name}`, label: `${m.name} - ${def.name}`, type: 'column' });
                });
                metricCols.push({ id: `${m.name}__OK`, label: `${m.name} - OK`, type: 'column' });
                metricCols.push({ id: `${m.name}__HataOrani`, label: `${m.name} - Hata Oranı (%)`, type: 'column' });
            });
            
            const allCols = [...baseCols, ..._.uniqBy(metricCols, 'id')];
            setAllPossibleColumns(allCols);
            
            const savedConfig = currentUser?.reportConfigs?.[configId]?.visibleColumns;
            if (savedConfig) {
                const restoredColumns = savedConfig
                    .map((item: any) => allCols.find(c => c.id === item.id || c.id === item))
                    .filter(Boolean);
                setVisibleColumns(restoredColumns);
                setInitialVisibleColumns(_.cloneDeep(restoredColumns));
            } else {
                // A better default
                const defaultMetricCols = allCols.filter(c => c.id.endsWith('OK') || c.id.endsWith('HataOrani'));
                const defaultCols = [...baseCols, ...defaultMetricCols];
                setVisibleColumns(defaultCols);
                setInitialVisibleColumns(_.cloneDeep(defaultCols));
            }
        }
    }, [hatMachines, currentUser, configId]);

    // Use the processed data passed from the parent for rendering
    const reportDataForThisHat = React.useMemo(() => {
       return fullReportData;
    }, [fullReportData]);

    const reportTotals = React.useMemo(() => {
        if (!reportDataForThisHat || reportDataForThisHat.length === 0) return null;
        const totals: Record<string, number> = {};
        visibleColumns.forEach(col => {
            if (['tarih','vardiya','kalibre'].includes(col.id) || col.id.includes('HataOrani')) return;
            const isRelevantColumn = hatMachines.some(m => col.id.startsWith(`${m.name}__`));
            if(isRelevantColumn) {
                totals[col.id] = _.sumBy(reportDataForThisHat, col.id) || 0;
            }
        });
        return totals;
    }, [reportDataForThisHat, visibleColumns, hatMachines]);

    const handleColumnSelectionChange = (col: Column, checked: boolean) => {
        setVisibleColumns(prev => {
            const newVisibleColumns = prev.filter(c => c.id !== col.id);
            if (checked) {
                return [...newVisibleColumns, col];
            }
            return newVisibleColumns;
        });
    };
    
    const handleRemoveSortableItem = (columnToRemove: Column) => {
       setVisibleColumns(prev => prev.filter(p => p.id !== columnToRemove.id));
    };

    const handleSaveConfiguration = async () => {
        if (!currentUser) return;
        setIsSavingConfig(true);
        try {
            const newConfig = {
              ...currentUser.reportConfigs,
              [configId]: {
                visibleColumns: visibleColumns.map(vc => ({ id: vc.id, label: vc.label, type: vc.type }))
              }
            };
            await updateUserReportConfig(newConfig);
            setInitialVisibleColumns(_.cloneDeep(visibleColumns));
            toast({ title: "Başarılı", description: `${title} yapılandırması kaydedildi.` });
            setConfigOpen(false);
        } catch (error) {
            toast({ title: "Hata", description: "Yapılandırma kaydedilemedi.", variant: "destructive" });
        } finally {
            setIsSavingConfig(false);
        }
    };
    
    const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            setVisibleColumns((items) => {
                const oldIndex = items.findIndex(item => item.id === active.id);
                const newIndex = items.findIndex(item => item.id === over.id);
                return arrayMove(items, oldIndex, newIndex);
            });
        }
    };

    return (
        <Card className="flex-1 w-full min-w-[500px] flex flex-col">
            <CardHeader>
                <div className="flex justify-between items-center">
                    <CardTitle>{title}</CardTitle>
                    <div className="flex items-center gap-2">
                         <Button size="sm" variant="outline" onClick={() => handleExport(title, reportDataForThisHat, visibleColumns, reportTotals)}>
                            <Download className="h-4 w-4 mr-2" /> Excel
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handlePrint(title, reportDataForThisHat, visibleColumns, reportTotals)}>
                            <Printer className="h-4 w-4 mr-2" /> Yazdır
                        </Button>
                        {hasConfigChanged && <Badge variant="destructive" className="mr-2">Kaydedilmemiş</Badge>}
                        <Button variant="outline" onClick={() => setConfigOpen(true)}><Settings2 className="mr-2 h-4 w-4"/>Yönet</Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="overflow-auto flex-1">
                 <Table>
                    <TableHeader>
                        <TableRow>
                            {visibleColumns.map((col, index) => {
                                const isRelevant = ['tarih', 'vardiya', 'kalibre'].includes(col.id) || hatMachines.some(m => col.id.startsWith(`${m.name}__`));
                                if (!isRelevant) return null;
                                return <TableHead key={`${col.id}-${index}`} className="p-1 text-xs w-28 text-center font-bold text-black border">{col.label}</TableHead>
                            })}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {reportTotals && (
                            <TableRow className="bg-muted/80 font-bold hover:bg-muted">
                                {visibleColumns.map((col, index) => {
                                    const isRelevant = ['tarih', 'vardiya', 'kalibre'].includes(col.id) || hatMachines.some(m => col.id.startsWith(`${m.name}__`));
                                    if (!isRelevant) return null;

                                    if (['tarih', 'vardiya', 'kalibre'].includes(col.id)) return <TableCell key={`total-${col.id}-${index}`} className="p-1 text-xs border">{index === 0 ? 'Genel Toplam' : ''}</TableCell>;
                                    if (col.id.includes('HataOrani')) return <TableCell key={`total-${col.id}-${index}`} className="p-1 text-xs text-center border">-</TableCell>;
                                    const totalValue = reportTotals?.[col.id] || 0;
                                    return <TableCell key={`total-${col.id}-${index}`} className="p-1 text-xs text-center border">{totalValue > 0 ? totalValue.toLocaleString('tr-TR') : '-'}</TableCell>
                                })}
                            </TableRow>
                        )}
                        {reportDataForThisHat.map((row, index) => {
                            return (
                                <TableRow key={index} className={cn(
                                    { "bg-green-100/70 dark:bg-green-900/30": row.kalibre === "SP" },
                                    { "bg-red-100/70 dark:bg-red-900/30": row.kalibre === "SR" },
                                    { "bg-blue-100/70 dark:bg-blue-900/30": row.kalibre === "LR" }
                                )}>
                                    {visibleColumns.map((col, colIndex) => {
                                        const isRelevant = ['tarih', 'vardiya', 'kalibre'].includes(col.id) || hatMachines.some(m => col.id.startsWith(`${m.name}__`));
                                        if (!isRelevant) return null;

                                        const cellValue = row[col.id];
                                        let displayValue: any = cellValue;
                                        if (typeof cellValue === 'number') {
                                            if (col.id.includes('HataOrani')) {
                                                displayValue = `%${cellValue.toFixed(2).replace('.', ',')}`;
                                            } else {
                                                displayValue = cellValue !== 0 ? cellValue.toLocaleString('tr-TR') : '-';
                                            }
                                        }
                                        return <TableCell key={`${col.id}-${colIndex}`} className="p-1 text-xs text-center border">{displayValue || '-'}</TableCell>
                                    })}
                                </TableRow>
                            )
                        })}
                    </TableBody>
                </Table>
            </CardContent>
            
            <Dialog open={isConfigOpen} onOpenChange={setConfigOpen}>
                <DialogContent className="max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>{title} Sütunlarını Yapılandır</DialogTitle>
                    </DialogHeader>
                    <div className="py-4 grid grid-cols-2 gap-8">
                        <div className="space-y-4">
                            <h4 className="font-semibold">Kullanılabilir Sütunlar</h4>
                            <ScrollArea className="h-96 border rounded-md p-4">
                                {hatMachines.map(machine => (
                                    <div key={machine.id} className="mb-4">
                                        <h5 className="font-medium mb-2">{machine.name}</h5>
                                        <div className="pl-4 space-y-2">
                                            {allPossibleColumns.filter(c => c.id.startsWith(`${machine.name}__`)).map(col => {
                                                const isSelected = visibleColumns.some(vc => vc.id === col.id);
                                                return (
                                                    <div key={col.id} className="flex items-center space-x-2">
                                                        <Checkbox id={`check-${configId}-${col.id}`} checked={isSelected} onCheckedChange={(checked) => handleColumnSelectionChange(col, !!checked)} />
                                                        <label htmlFor={`check-${configId}-${col.id}`} className="text-sm">{col.label.split(' - ')[1]}</label>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </ScrollArea>
                        </div>
                        <div className="space-y-4">
                            <h4 className="font-semibold">Seçili Sütunlar ve Sıralama</h4>
                            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                                <ScrollArea className="h-96 border rounded-md p-2">
                                    <SortableContext items={visibleColumns.map(c => c.id)} strategy={verticalListSortingStrategy}>
                                        <div className="space-y-2">
                                            {visibleColumns.map((col, index) => (
                                                <SortableColumnItem key={`${col.id}-${index}`} column={col} onRemove={handleRemoveSortableItem} />
                                            ))}
                                        </div>
                                    </SortableContext>
                                </ScrollArea>
                            </DndContext>
                        </div>
                    </div>
                     <DialogFooter>
                        <Button variant="outline" onClick={() => setConfigOpen(false)}>İptal</Button>
                        <Button onClick={handleSaveConfiguration} disabled={isSavingConfig || !hasConfigChanged}>
                            {isSavingConfig ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Yapılandırmayı Kaydet
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Card>
    )
}

export default function KapsulRaporu3Page() {
    const { machines, fetchMachines, fetchAndSetProductionEntries, productionEntries, dataLoaded, currentUser, updateUserReportConfig } = useStore();
    const { toast } = useToast();

    const [isLoading, setIsLoading] = React.useState(false);
    const [wasReportGenerated, setWasReportGenerated] = React.useState(false);
    const [dateRange, setDateRange] = React.useState<DateRange | undefined>({ from: new Date(), to: new Date() });
    const [fullReportData, setFullReportData] = React.useState<any[]>([]);
    
    React.useEffect(() => { fetchMachines(); }, [fetchMachines]);
    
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
        setIsLoading(false);
    };

    // This effect processes the raw entries from the store into a unified report structure
    React.useEffect(() => {
        const groupedByDateVardiyaKalibre = _.groupBy(productionEntries, (entry) => {
            const datePart = parseTurkishDate(entry.timestamp).toLocaleDateString('tr-TR');
            const vardiya = entry.metrics['Vardiya'] as string || 'Bilinmiyor';
            const kalibre = entry.metrics['Kalibre'] as string || 'Bilinmiyor';
            return `${datePart}#${vardiya}#${kalibre}`;
        });
        
        let processedData = Object.entries(groupedByDateVardiyaKalibre).map(([key, entries]) => {
            const [tarih, vardiya, kalibre] = key.split('#');
            const row: any = { id: key, tarih, vardiya, kalibre };
            
            machines.forEach(m => {
                const machineEntries = entries.filter(e => e.machine === m.name);
                if (machineEntries.length === 0) return;

                const primaryProdMetric = m.metricDefinitions.find(d => d.role === 'primary')?.name || 'Üretim Adedi';
                const scrapMetric = m.metricDefinitions.find(d => d.role === 'scrap')?.name || 'Hurda';

                const uretim = _.sumBy(machineEntries, e => Number(e.metrics[primaryProdMetric]) || 0);
                const hurda = _.sumBy(machineEntries, e => Number(e.metrics[scrapMetric]) || 0);
                
                row[`${m.name}__OK`] = uretim - hurda;
                row[`${m.name}__HataOrani`] = uretim > 0 ? (hurda / uretim) * 100 : 0;
                
                m.metricDefinitions.forEach(def => {
                     const total = _.sumBy(machineEntries, entry => Number(entry.metrics[def.name]) || 0);
                     row[`${m.name}__${def.name}`] = total;
                });
            });
            return row;
        });
        
        const sortedData = processedData.sort((a,b) => parseTurkishDate(a.tarih).getTime() - parseTurkishDate(b.tarih).getTime());
        setFullReportData(sortedData);

    }, [productionEntries, machines]);
    
    const packageTotals = React.useMemo(() => {
      if (!fullReportData) return { SP: 0, SR: 0, LR: 0 };
      const totals = { SP: 0, SR: 0, LR: 0 };
      const paketlemeMachines = machines.filter(m => m.name.includes("Paketleme"));

      fullReportData.forEach(row => {
          let rowTotal = 0;
          paketlemeMachines.forEach(m => {
              const uretimMetric = m.metricDefinitions.find(d => d.role === 'primary')?.name || 'Paketlenen Adet';
              rowTotal += row[`${m.name}__${uretimMetric}`] || 0;
          });
          if (row.kalibre === 'SP') totals.SP += rowTotal;
          else if (row.kalibre === 'SR') totals.SR += rowTotal;
          else if (row.kalibre === 'LR') totals.LR += rowTotal;
      });
      return totals;
    }, [fullReportData, machines]);

    const setQuickDateRange = (range: 'today' | 'yesterday' | 'this_week' | 'this_month') => {
        const today = new Date();
        if (range === 'today') setDateRange({ from: today, to: today });
        else if (range === 'yesterday') {
            const yesterday = subDays(today, 1);
            setDateRange({ from: yesterday, to: yesterday });
        }
        else if (range === 'this_week') setDateRange({ from: startOfWeek(today, { weekStartsOn: 1 }), to: today });
        else if (range === 'this_month') setDateRange({ from: startOfMonth(today), to: endOfMonth(today) });
    };

    const handleExport = (hatTitle: string, data: any[], columns: Column[], totals: any) => {
        const header = columns.map(c => c.label);
        const dataRows = data.map(row => columns.map(col => {
            const cellValue = row[col.id];
            if (typeof cellValue === 'number') {
                if (col.id.includes('HataOrani')) return `${cellValue.toFixed(2).replace('.', ',')}%`;
                return cellValue;
            }
            return cellValue || '';
        }));

        const totalRow = columns.map((col, index) => {
            if (index === 0) return 'Genel Toplam';
            if (['tarih', 'vardiya', 'kalibre'].includes(col.id) || col.id.includes('HataOrani')) return '';
            return totals?.[col.id] || 0;
        });

        const worksheet = XLSX.utils.aoa_to_sheet([header, ...dataRows, totalRow]);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, hatTitle);
        XLSX.writeFile(workbook, `${hatTitle.replace(/ /g, '_')}_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    const handlePrint = (hatTitle: string, data: any[], columns: Column[], totals: any) => {
        const printWindow = window.open('', '', 'height=800,width=1200');
        if (!printWindow) return;
        const tableHtml = renderToStaticMarkup(
            <Table>
                <TableHeader><TableRow>{columns.map(c => <TableHead key={c.id}>{c.label}</TableHead>)}</TableRow></TableHeader>
                <TableBody>
                    {data.map((row, index) => <TableRow key={index}>{columns.map(col => <TableCell key={col.id}>{row[col.id] || '-'}</TableCell>)}</TableRow>)}
                    {totals && <TableRow>{columns.map((col, i) => <TableCell key={`total-${col.id}`} className="font-bold">{i === 0 ? 'TOPLAM' : (totals[col.id] || '-')}</TableCell>)}</TableRow>}
                </TableBody>
            </Table>
        );
        printWindow.document.write(`<html><head><title>${hatTitle}</title></head><body><h1>${hatTitle}</h1>${tableHtml}</body></html>`);
        printWindow.document.close();
        printWindow.print();
    };

    const handleExportAll = () => {
        // This function will need to be implemented, combining data from all three hats
        toast({ title: "Beklemede", description: "Tümünü dışa aktarma henüz uygulanmadı." });
    };

    const handlePrintAll = () => {
        toast({ title: "Beklemede", description: "Tümünü yazdırma henüz uygulanmadı." });
    };

    const allDataLoaded = dataLoaded.machines && currentUser;
    if (!allDataLoaded) return <div className="flex h-full w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>;

    const hatDepartments = {
        '1': ["1. Hat Kapsül Montaj"],
        '2': ["2. Hat Kapsül Montaj"],
        '3': ["3. Hat Kapsül Montaj"]
    };

    return (
        <div className="flex flex-col gap-8">
            <div>
                <h1 className="text-3xl font-bold">Dinamik Kapsül Raporu</h1>
                <p className="text-muted-foreground">Üretim hatları için verileri ayrı ayrı yapılandırın ve görüntüleyin.</p>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>Rapor Kontrol Paneli</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                     <div className="flex flex-wrap items-end gap-2 p-4 border rounded-lg bg-muted/50">
                        <div className="space-y-1">
                            <Label>Tarih Aralığı</Label>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button id="date-shared" variant={"outline"} className={cn("w-[260px] justify-start text-left font-normal bg-background", !dateRange && "text-muted-foreground")}>
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {dateRange?.from ? (dateRange.to ? (<>{format(dateRange.from, "d MMM yyyy", { locale: tr })} - {format(dateRange.to, "d MMMM yyyy", { locale: tr })}</>) : (format(dateRange.from, "d MMMM yyyy", { locale: tr }))) : (<span>Tarih aralığı seçin</span>)}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start"><Calendar initialFocus mode="range" defaultMonth={dateRange?.from} selected={dateRange} onSelect={setDateRange} numberOfMonths={2} locale={tr} /></PopoverContent>
                            </Popover>
                        </div>
                        <Button onClick={handleGenerateReport} disabled={isLoading}>
                            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                            Raporu Oluştur
                        </Button>
                        <div className="flex gap-2 border-l pl-2 ml-2">
                            <Button variant="outline" size="sm" onClick={() => setQuickDateRange('yesterday')}>Dün</Button>
                            <Button variant="outline" size="sm" onClick={() => setQuickDateRange('today')}>Bugün</Button>
                            <Button variant="outline" size="sm" onClick={() => setQuickDateRange('this_week')}>Bu Hafta</Button>
                            <Button variant="outline" size="sm" onClick={() => setQuickDateRange('this_month')}>Bu Ay</Button>
                        </div>
                         <div className="flex gap-2 border-l pl-2 ml-2">
                            <Button variant="secondary" onClick={handleExportAll} disabled={!wasReportGenerated || fullReportData.length === 0}><Download className="h-4 w-4 mr-2" />Tümünü İndir</Button>
                            <Button variant="secondary" onClick={handlePrintAll} disabled={!wasReportGenerated || fullReportData.length === 0}><Printer className="h-4 w-4 mr-2" />Tümünü Yazdır</Button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {wasReportGenerated && !isLoading && fullReportData.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle>Dönem Özeti</CardTitle>
                    </CardHeader>
                    <CardContent className="flex items-start justify-between">
                         <div className="space-y-4">
                              <h3 className="text-lg font-semibold">Toplam Paketlenen Adetler</h3>
                              <div className="flex gap-8">
                                  {Object.entries(packageTotals).map(([kalibre, total]) => (
                                      total > 0 && (
                                          <div key={kalibre} className="flex flex-col items-center gap-2">
                                              <div className="flex items-center gap-2">
                                                  <div className={cn("w-4 h-4 rounded-sm", {
                                                      "bg-green-100 border border-green-600": kalibre === "SP",
                                                      "bg-red-100 border border-red-600": kalibre === "SR",
                                                      "bg-blue-100 border border-blue-600": kalibre === "LR",
                                                  })}></div>
                                                  <span className="font-bold text-lg">{kalibre}</span>
                                              </div>
                                              <div className="flex items-center gap-2">
                                                  <span className="text-2xl font-bold">{total.toLocaleString('tr-TR')}</span>
                                              </div>
                                          </div>
                                      )
                                  ))}
                              </div>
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

            {isLoading ? (
                <div className="flex justify-center items-center h-96"><Loader2 className="h-8 w-8 animate-spin" /></div>
            ) : wasReportGenerated ? (
                 <div className="flex gap-8 overflow-x-auto pb-4">
                    <HatReportTable title="Üretim Hattı 1" departmentNames={hatDepartments['1']} allProductionEntries={productionEntries} allMachines={machines} currentUser={currentUser!} updateUserReportConfig={updateUserReportConfig} fullReportData={fullReportData} handleExport={handleExport} handlePrint={handlePrint} />
                    <HatReportTable title="Üretim Hattı 2" departmentNames={hatDepartments['2']} allProductionEntries={productionEntries} allMachines={machines} currentUser={currentUser!} updateUserReportConfig={updateUserReportConfig} fullReportData={fullReportData} handleExport={handleExport} handlePrint={handlePrint} />
                    <HatReportTable title="Üretim Hattı 3" departmentNames={hatDepartments['3']} allProductionEntries={productionEntries} allMachines={machines} currentUser={currentUser!} updateUserReportConfig={updateUserReportConfig} fullReportData={fullReportData} handleExport={handleExport} handlePrint={handlePrint} />
                </div>
            ) : (
                <div className="text-center py-16 text-muted-foreground">Raporu görüntülemek için lütfen tarih aralığı seçip "Raporu Oluştur" butonuna tıklayın.</div>
            )}
        </div>
    );
}
