
"use client"

import * as React from "react"
import { useStore, type ProductionEntry, type Machine } from "@/lib/store"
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Loader2, Settings2, Calendar as CalendarIcon, Save, Printer, Download, Search, Box, ChevronDown, GripVertical, FileType } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format, startOfWeek, startOfMonth, endOfMonth, subDays, startOfDay, endOfDay } from "date-fns"
import { tr } from "date-fns/locale"
import { type DateRange } from "react-day-picker"
import { cn, parseTurkishDate } from "@/lib/utils"
import _ from "lodash"
import { DndContext, closestCenter, useSensor, useSensors, PointerSensor, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy, horizontalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import * as XLSX from "xlsx"
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { Badge } from "@/components/ui/badge"


type Column = {
  id: string
  label: string
}

const SortableHeader = ({ column }: { column: Column }) => {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: column.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <TableHead ref={setNodeRef} style={style} className="p-1 text-xs w-28 text-center relative group/header">
       <div className="flex items-center justify-center">
            <Button variant="ghost" size="icon" className="h-6 w-6 opacity-50 cursor-grab" {...listeners} {...attributes}>
                <GripVertical className="h-4 w-4" />
            </Button>
           {column.label}
       </div>
    </TableHead>
  );
};


export default function KapsulRaporu3Page() {
    const { machines, fetchMachines, fetchAndSetProductionEntries, productionEntries, dataLoaded, currentUser, updateUserReportConfig } = useStore();
    const { toast } = useToast();

    // State
    const [isLoading, setIsLoading] = React.useState(false);
    const [wasReportGenerated, setWasReportGenerated] = React.useState(false);
    const [isDownloadingPdf, setIsDownloadingPdf] = React.useState(false);
    const [dateRange, setDateRange] = React.useState<DateRange | undefined>({ from: new Date(), to: new Date() });
    
    // Columns State
    const [allPossibleColumns, setAllPossibleColumns] = React.useState<Column[]>([]);
    const [visibleColumns, setVisibleColumns] = React.useState<Column[]>([]);
    const [initialVisibleColumns, setInitialVisibleColumns] = React.useState<Column[]>([]);
    const [isConfigOpen, setConfigOpen] = React.useState(false);
    const [isSavingConfig, setIsSavingConfig] = React.useState(false);

    const hasConfigChanged = React.useMemo(() => !_.isEqual(initialVisibleColumns, visibleColumns), [initialVisibleColumns, visibleColumns]);


    React.useEffect(() => {
        fetchMachines();
    }, [fetchMachines]);
    
    const kapsulMachines = React.useMemo(() => {
      const targetDepartments = ["1. Hat Kapsül Montaj", "2. Hat Kapsül Montaj"];
      return machines.filter(m => targetDepartments.includes(m.department));
    }, [machines]);

    // Effect to build all possible columns when machines are loaded
    React.useEffect(() => {
        if (kapsulMachines.length > 0) {
            const baseCols = [
                { id: 'tarih', label: 'Tarih' },
                { id: 'vardiya', label: 'Vardiya' },
                { id: 'kalibre', label: 'Kalibre' },
            ];
            const metricCols = _.chain(kapsulMachines)
                .flatMap(m => m.metricDefinitions.map(def => ({ machine: m.name, metric: def.name })))
                .uniqWith(_.isEqual)
                .map(item => ({ id: `${item.machine}__${item.metric}`, label: `${item.machine} - ${item.metric}` }))
                .value();
            
            const allCols = [...baseCols, ...metricCols];
            setAllPossibleColumns(allCols);
            
            const savedColumnIds = currentUser?.reportConfigs?.kapsulRaporu3?.visibleColumns;
            if (savedColumnIds) {
                const savedColumns = savedColumnIds.map(id => allCols.find(c => c.id === id)).filter(Boolean) as Column[];
                setVisibleColumns(savedColumns);
                setInitialVisibleColumns(savedColumns);
            } else {
                setVisibleColumns(allCols);
                setInitialVisibleColumns(allCols);
            }
        }
    }, [kapsulMachines, currentUser]);

    const reportData = React.useMemo(() => {
        const groupedByDateVardiyaKalibre = _.groupBy(productionEntries, (entry) => {
            const datePart = parseTurkishDate(entry.timestamp).toLocaleDateString('tr-TR');
            const vardiya = entry.metrics['Vardiya'] as string || 'Bilinmiyor';
            const kalibre = entry.metrics['Kalibre'] as string || 'Bilinmiyor';
            return `${datePart}#${vardiya}#${kalibre}`;
        });
        
        let processedData = Object.entries(groupedByDateVardiyaKalibre).map(([key, entries]) => {
            const [tarih, vardiya, kalibre] = key.split('#');
            const row: any = { tarih, vardiya, kalibre };
            
            visibleColumns.forEach(col => {
                if (col.id.includes('__')) {
                    const [machineName, metricName] = col.id.split('__');
                    const machineEntries = entries.filter(e => e.machine === machineName);
                    const total = _.sumBy(machineEntries, entry => Number(entry.metrics[metricName]) || 0);
                    row[col.id] = total;
                }
            });
            return row;
        });
        
        return processedData.sort((a,b) => parseTurkishDate(a.tarih).getTime() - parseTurkishDate(b.tarih).getTime());

    }, [productionEntries, visibleColumns]);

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
    
    const sensors = useSensors(useSensor(PointerSensor));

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
    
    const handleSaveConfiguration = async () => {
        if (!currentUser) return;
        setIsSavingConfig(true);
        try {
            const newConfig = {
                kapsulRaporu3: {
                    visibleColumns: visibleColumns.map(c => c.id)
                }
            };
            await updateUserReportConfig(newConfig);
            setInitialVisibleColumns(visibleColumns);
            toast({ title: "Başarılı", description: "Rapor yapılandırması kaydedildi."});
            setConfigOpen(false);
        } catch (error) {
            toast({ title: "Hata", description: "Yapılandırma kaydedilemedi.", variant: "destructive"});
        } finally {
            setIsSavingConfig(false);
        }
    };

    const handleExportExcel = () => {
        if (!reportData || reportData.length === 0) return toast({title: "Hata", description: "Dışa aktarılacak veri yok."});
        const dataToExport = reportData.map(row => {
            const newRow: Record<string, any> = {};
            visibleColumns.forEach(col => {
                newRow[col.label] = row[col.id] || 0;
            });
            return newRow;
        });
        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "KapsulRaporu3");
        XLSX.writeFile(workbook, `KapsulRaporu3_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    const handleDownloadPdf = async () => {
        const tableElement = document.getElementById('report-table-area-3');
        if (!tableElement) return toast({title: "Hata", description: "Rapor tablosu bulunamadı."});
        
        setIsDownloadingPdf(true);
        try {
            const canvas = await html2canvas(tableElement, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a2' });
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const margin = 40;
            const availableWidth = pdfWidth - (margin * 2);
            const imgWidth = canvas.width;
            const imgHeight = canvas.height;
            const ratio = imgWidth / imgHeight;
            let finalImgWidth = availableWidth;
            let finalImgHeight = availableWidth / ratio;
            pdf.addImage(imgData, 'PNG', margin, margin, finalImgWidth, finalImgHeight);
            pdf.save('KapsulRaporu3.pdf');
        } catch (error) {
            console.error("PDF oluşturma hatası:", error);
            toast({ title: "PDF Oluşturma Hatası", variant: "destructive" });
        } finally {
            setIsDownloadingPdf(false);
        }
    };

    if (!dataLoaded.machines) return <div className="flex h-full w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>;

    return (
        <div className="flex flex-col gap-8">
             <div>
                <h1 className="text-3xl font-bold">Kapsül Raporu 3 (Dinamik)</h1>
                <p className="text-muted-foreground">"1. Hat" ve "2. Hat Kapsül Montaj" bölümlerine ait verileri dinamik olarak analiz edin.</p>
            </div>
            <Card>
                <CardHeader>
                    <div className="flex justify-between items-center">
                        <CardTitle>Rapor Kontrol Paneli</CardTitle>
                         <div>
                            {hasConfigChanged && <Badge variant="destructive" className="mr-2">Kaydedilmemiş değişiklik var</Badge>}
                            <Button variant="outline" onClick={() => setConfigOpen(true)}><Settings2 className="mr-2 h-4 w-4"/>Sütunları Yönet</Button>
                         </div>
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                     <div className="flex flex-wrap items-end gap-2 p-4 border rounded-lg bg-muted/50">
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
                         <Button onClick={handleExportExcel} variant="outline" disabled={isLoading}><Download className="mr-2 h-4 w-4" /> Excel</Button>
                         <Button onClick={handleDownloadPdf} variant="outline" disabled={isDownloadingPdf}><FileType className="mr-2 h-4 w-4" /> PDF</Button>
                    </div>
                </CardContent>
            </Card>

            <div id="report-table-area-3">
            {wasReportGenerated && (
                <Card>
                    <CardHeader>
                        <CardTitle>Rapor Sonuçları</CardTitle>
                        <CardDescription>Oluşturulan dinamik rapor. Sütun başlıklarındaki ikondan tutarak sürükleyip bırakabilirsiniz.</CardDescription>
                    </CardHeader>
                    <CardContent className="overflow-auto">
                        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                            <Table style={{ minWidth: '100%' }}>
                                <TableHeader>
                                    <TableRow>
                                        <SortableContext items={visibleColumns.map(c => c.id)} strategy={horizontalListSortingStrategy}>
                                            {visibleColumns.map(col => <SortableHeader key={col.id} column={col} />)}
                                        </SortableContext>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {isLoading ? (<TableRow><TableCell colSpan={visibleColumns.length} className="h-24 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></TableCell></TableRow>)
                                    : reportData.length > 0 ? (
                                        reportData.map((row, index) => {
                                            const hasNumericData = visibleColumns.some(col => {
                                                if (col.id === 'tarih' || col.id === 'vardiya' || col.id === 'kalibre') return false;
                                                const cellValue = row[col.id];
                                                return typeof cellValue === 'number' && cellValue !== 0;
                                            });
                                            if (!hasNumericData) return null;

                                            return (
                                                <TableRow key={index}>
                                                    {visibleColumns.map(col => {
                                                        const cellValue = row[col.id];
                                                        const displayValue = typeof cellValue === 'number' ? cellValue.toLocaleString('tr-TR') : cellValue;
                                                        return <TableCell key={col.id} className="p-1 text-xs text-center">{displayValue || '-'}</TableCell>
                                                    })}
                                                </TableRow>
                                            )
                                        })
                                    ) : (<TableRow><TableCell colSpan={visibleColumns.length} className="h-24 text-center">Filtrelere uygun veri bulunamadı.</TableCell></TableRow>)}
                                </TableBody>
                            </Table>
                        </DndContext>
                    </CardContent>
                </Card>
            )}
            </div>

            <Dialog open={isConfigOpen} onOpenChange={setConfigOpen}>
                <DialogContent className="max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>Sütunları Yapılandır</DialogTitle>
                        <DialogDescription>
                            Raporda görünecek sütunları seçin ve sıralarını sürükleyerek değiştirin.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 grid grid-cols-2 gap-8">
                        <div className="space-y-4">
                            <h4 className="font-semibold">Sütun Görünürlüğü</h4>
                            <ScrollArea className="h-96 border rounded-md p-4">
                                {kapsulMachines.map(machine => (
                                    <div key={machine.id} className="mb-4">
                                        <h5 className="font-medium mb-2">{machine.name}</h5>
                                        <div className="pl-4 space-y-2">
                                            {machine.metricDefinitions.map(metric => {
                                                const columnId = `${machine.name}__${metric.name}`;
                                                return (
                                                    <div key={columnId} className="flex items-center space-x-2">
                                                        <Checkbox
                                                            id={`check-${columnId}`}
                                                            checked={visibleColumns.some(c => c.id === columnId)}
                                                            onCheckedChange={(checked) => {
                                                                if (checked) {
                                                                    const columnToAdd = allPossibleColumns.find(c => c.id === columnId);
                                                                    if (columnToAdd) setVisibleColumns(prev => [...prev, columnToAdd]);
                                                                } else {
                                                                    setVisibleColumns(prev => prev.filter(c => c.id !== columnId));
                                                                }
                                                            }}
                                                        />
                                                        <label htmlFor={`check-${columnId}`} className="text-sm">{metric.name}</label>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </ScrollArea>
                        </div>
                        <div className="space-y-4">
                            <h4 className="font-semibold">Sütun Sıralaması</h4>
                            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                                <ScrollArea className="h-96 border rounded-md p-2">
                                    <SortableContext items={visibleColumns.map(c => c.id)} strategy={verticalListSortingStrategy}>
                                        <div className="space-y-2">
                                            {visibleColumns.map(col => (
                                                <div key={col.id} className="flex items-center gap-2 p-2 bg-background rounded-md border">
                                                    <Button variant="ghost" size="icon" className="cursor-grab h-8 w-8">
                                                        <GripVertical className="h-4 w-4" />
                                                    </Button>
                                                    <span className="flex-grow text-sm">{col.label}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </SortableContext>
                                </ScrollArea>
                            </DndContext>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfigOpen(false)}>İptal</Button>
                        <Button onClick={handleSaveConfiguration} disabled={isSavingConfig}>
                            {isSavingConfig ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Yapılandırmayı Kaydet
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

```
  </change>
  <change>
    <file>/home/user/studio/src/lib/data.ts</file>
    <content><![CDATA[

import { type Permission } from "./permissions";

export type Role = {
  id: string; // The role name, e.g., "Admin", "Operatör"
  permissions: Partial<Record<Permission, boolean>>;
  sortOrder: number;
};

export type User = {
  id: string;
  name: string;
  email: string;
  avatar: string;
  fallback: string;
  role: string; // Role ID
  lastLogin: string;
  assignedMachines: string[];
  lastReadAnnouncementsTimestamp?: string;
  reportConfigs?: {
    [reportId: string]: {
      visibleColumns: string[];
    };
  };
};

export type MetricDefinition = {
  name: string;
  type: 'number' | 'text' | 'textarea' | 'select' | 'capsule_lot';
  role: 'primary' | 'secondary' | 'scrap' | 'secondary_scrap' | 'info' | 'Toplam' | 'salvage' | 'tertiary_salvage';
  options?: string[]; // Used for 'select' type
  optionListId?: string; // New field to link to a selectableOptionList
};

export type SelectableOptionList = {
    id: string; // e.g., 'calibers', 'markings'
    name: string; // e.g., 'Kalibreler', 'Markalamalar'
    options: string[]; // e.g., ['9mm', '5.56mm']
};

export type Machine = {
  id: string;
  name: string;
  department: string;
  status: 'Aktif' | 'Bakımda';
  metricDefinitions: MetricDefinition[];
  hourlyCapacity?: number;
  sortOrder: number;
  imageUrl?: string;
  responsibleUserIds?: string[];
};

export type Department = {
    id: string;
    name: string;
    hat: string;
    sortOrder: number;
    responsibleUserId?: string;
};

export type Hat = {
    id: string;
    name: string;
    category: string;
    sortOrder: number;
    responsibleUserId?: string;
};

export type Category = {
    id: string;
    name: string;
    sortOrder: number;
    responsibleUserId?: string;
};

export type Malfunction = {
    id: string;
    machine: string;
    description: string;
    reporter: string;
    priority: "Yüksek" | "Orta" | "Düşük";
    status: "Açık" | "Kapalı";
    openDate: string;
    closeDate: string | null;
};

export type Downtime = {
    id: string;
    machine: string;
    description: string;
    reporter: string;
    status: "Açık" | "Kapalı";
    openDate: string;
    closeDate: string | null;
};

export type WorkOrder = { 
    id: string; 
    id_custom: string;
    hat: string; 
    description: string; 
    target: number; 
    produced: number; 
    scrap: number; 
    status: "Devam Ediyor" | "Tamamlandı" | "Bekliyor";
    producedByDepartment?: Record<string, number>;
    scrapByDepartment?: Record<string, number>;
    salvagedByDepartment?: Record<string, number>;
    tertiarySalvagedByDepartment?: Record<string, number>;
    activeDepartments?: string[];
    // New fields
    siparisNumarasi?: string;
    uretimBaslamaTarihi?: string;
    uretimBitisTarihi?: string;
    kapanisZamani?: string;
    markalama?: string;
    toplamSiparisAdedi?: number;
    terminTarihi?: string;
    closeNotes?: string;
    // For calculation
    hatHourlyCapacity?: number;
    departmentHourlyCapacities?: Record<string, number>;
    estimatedRemainingTime?: string;
    // custom fields
    urun?: string;
    grain?: string;
    ceketMalzeme?: string;
    ulke?: string;
    firmaAdi?: string;
    lak?: string;
    basinc?: string;
    hiz?: string;
    kapsulCakmaDerinligi?: string;
};

export type ProductionEntry = {
    id: string;
    machine: string;
    metrics: Record<string, string | number>;
    operator: string;
    timestamp: string; // The display timestamp
    queryTimestamp: string; // ISO string for querying
    department: string;
    hat: string;
    category: string;
    workOrderId?: string;
};

export type Announcement = {
  id: string;
  text: string;
  authorName: string;
  authorEmail: string;
  authorRole: User['role'];
  timestamp: string;
};

export type Shipment = {
  id: string;
  workOrderNumber: string;
  customerName: string;
  palletCount: number;
  notes?: string;
  operatorName: string;
  operatorEmail: string;
  submissionTimestamp: string;
  status: 'Onay Bekliyor' | 'Kapsül Fabrikası Onayı Bekliyor' | 'Onaylandı' | 'Reddedildi' | 'Şartlı Kabul Bekliyor' | 'Hazırlanıyor' | 'Tamamlandı' | 'Sevk Edildi';
  description?: string;
  referenceSample: 'Alındı' | 'Alınmadı';
  qualityCertificates: 'Oluşturuldu' | 'Hazırlanıyor';
  qcTechnicianName: string | null;
  qcTechnicianEmail: string | null;
  qcTimestamp: string | null;
  qcNotes: string | null;
  capsuleFactoryApproverName: string | null;
  capsuleFactoryApproverEmail: string | null;
  capsuleFactoryApprovalTimestamp: string | null;
};

export type CupShipment = {
  id: string;
  productName: string;
  lotNumber: string;
  stripLotNumber?: string;
  stripThickness?: number;
  quantity: number;
  operatorName: string;
  operatorEmail: string;
  operatorNotes?: string;
  submissionTimestamp: string;
  status: 
    | 'Onay Bekliyor' // KK onayı bekliyor
    | 'Kapsül Fabrikası Onayı Bekliyor' // KF onayı bekliyor
    | 'Şartlı Kabul Bekliyor (KK)' // KK reddetti, yönetici onayı bekliyor
    | 'Şartlı Kabul Bekliyor (KF)' // KF reddetti, yönetici onayı bekliyor
    | 'Beklemede' // KK tarafından beklemeye alındı
    | 'Onaylandı' // Son durum: Başarılı
    | 'Reddedildi'; // Son durum: Başarısız (Yönetici reddi)

  // Quality Control Stage
  isQcApproved: boolean | null;
  qcTechnicianName: string | null;
  qcTechnicianEmail: string | null;
  qcTimestamp: string | null;
  qcNotes: string | null;

  // Conditional Approval after QC rejection
  isKkConditionalApproved: boolean | null;
  kkConditionalApproverName: string | null;
  kkConditionalApproverEmail: string | null;
  kkConditionalApprovalTimestamp: string | null;
  kkConditionalApprovalNotes: string | null;
  
  // Capsule Factory Stage
  isKfApproved: boolean | null;
  capsuleFactoryApproverName: string | null;
  capsuleFactoryApproverEmail: string | null;
  capsuleFactoryApprovalTimestamp: string | null;
  kfNotes: string | null;

  // Conditional Approval after KF rejection
  isKfConditionalApproved: boolean | null;
  kfConditionalApproverName: string | null;
  kfConditionalApproverEmail: string | null;
  kfConditionalApprovalTimestamp: string | null;
  kfConditionalApprovalNotes: string | null;
};

export type PartMapping = {
  id: string;
  section: string; // e.g. 'Kovan Pres', 'Cup', 'Örs'
  partName: string;
  partPrefix: string;
};


export type BaseMoldLog = {
    id: string;
    machineName: string;
    station: string;
    partName: string;
    partNumber?: string;
    status?: 'Hurda' | 'İnceleme' | 'Değişim';
    installCycle: number;
    installDate?: string;
    installSignature?: {
        userId: string;
        userName: string;
        timestamp: string;
    };
    scrapCycle?: number;
    scrapDate?: string;
    scrapSignature?: {
        userId: string;
        userName: string;
        timestamp: string;
    };
    removalCycle?: number;
    removalDate?: string;
    removalSignature?: {
        userId: string;
        userName: string;
        timestamp: string;
    };
    removalReason?: string;
    totalProductionCount: number;
    workOrderId?: string;
    creatorId: string;
    creatorName: string;
    createdAt: string; // ISO String
};

export type KovanPresLog = BaseMoldLog;
export type OrsLog = BaseMoldLog;
export type CupLog = BaseMoldLog;
export type LeadcoreLog = BaseMoldLog;
export type FmjPresLog = BaseMoldLog;
export type TirnakAcmaLog = BaseMoldLog;

export type QuarantineItem = {
    id: string;
    entryDate: string; // ISO string
    quarantineCode: string;
    workOrderNumber: string;
    caliber: string;
    lotNumber: string;
    productType: string;
    marking: string;
    grain: string;
    approxQuantity: number;
    weightKg: number;
    reason: string;
    enteredBy: string; // User's name
    status: 'active' | 'released';
    releaseDate?: string; // ISO string
    releasedBy?: string; // User's name
};

export type ChemicalLog = {
  id: string;
  warehouseId: '53' | '54';
  productName: string;
  quantity: number;
  type: 'giriş' | 'çıkış';
  userName: string;
  timestamp: string; // ISO string
};

export type TaskComment = {
  id: string;
  text: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  timestamp: string; // ISO string
};

export type Task = {
  id: string;
  title: string;
  description?: string;
  status: 'To-do' | 'In Progress' | 'Done';
  priority: 'Düşük' | 'Orta' | 'Yüksek';
  dueDate?: string; // ISO string
  assigneeIds: string[];
  assigneeNames: string[];
  assigneeAvatars: (string | undefined)[];
  creatorId: string;
  creatorName: string;
  createdAt: string; // ISO string
  completedAt?: string; // ISO string
  comments: TaskComment[];
};

export type GeneratedLot = {
  id: string;
  lotNumber: string;
  createdAt: string; // ISO String
  creatorName: string;
  status: 'Kullanılabilir' | 'Kullanıldı';
};

export type Subscription = {
  id: string;
  name: string;
  reportType: 'Üretim Raporu'; // Changed to a single type for now
  reportTimeRange: 'Günlük' | 'Haftalık' | 'Aylık';
  departments: string[]; // 'all' or a list of department names
  recipients: string[];
  frequency: string;
  status: 'active' | 'paused';
};
