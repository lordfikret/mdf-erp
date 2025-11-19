
"use client"

import * as React from "react"
import Link from "next/link"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Loader2, Settings2, Calendar as CalendarIcon, Save, Printer, Download, Search, GripVertical, FileType, Mail, Eye, X, Package as PackageIcon, Check, Plus, Group } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format, startOfWeek, startOfMonth, endOfMonth, endOfDay, startOfDay, subDays } from "date-fns"
import { tr } from "date-fns/locale"
import { type DateRange } from "react-day-picker"
import { cn, parseTurkishDate, removeUndefinedFields } from "@/lib/utils"
import _ from "lodash"
import { DndContext, closestCenter, useSensor, useSensors, PointerSensor, DragEndEvent, KeyboardSensor, sortableKeyboardCoordinates } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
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
import { getReportHtml, sendTestEmail } from "../../subscriptions/actions";
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"


type Column = {
  id: string
  label: string
  type: 'column'
}

type GroupColumn = {
  id: string
  label: string
  type: 'group'
  columns: Column[]
}

type ReportColumn = Column | GroupColumn;


const SortableHeader = ({ column, colSpan }: { column: ReportColumn, colSpan: number }) => {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: column.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  if (column.id.startsWith('separator-')) {
    return <TableHead ref={setNodeRef} style={style} className="p-0 w-4 relative group/header bg-muted/20 border" />;
  }

  if (column.type === 'group') {
     return <TableHead ref={setNodeRef} style={style} colSpan={colSpan} className="p-1 text-xs text-center relative group/header font-bold text-black border">
        <div className="flex items-center justify-center">
            {column.label}
             <Button variant="ghost" size="icon" className="h-6 w-6 opacity-50 cursor-grab" {...listeners} {...attributes}>
                <GripVertical className="h-4 w-4" />
            </Button>
        </div>
     </TableHead>
  }
  
  return null; // Regular columns are rendered in the second row
};

const SortableSubHeader = ({ column }: { column: Column }) => {
    const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: column.id });

    const style = {
      transform: CSS.Transform.toString(transform),
      transition,
    };

    return (
        <TableHead ref={setNodeRef} style={style} className="p-1 text-xs w-28 text-center relative group/header font-bold text-black border">
             <div className="flex items-center justify-center">
                <Button variant="ghost" size="icon" className="h-6 w-6 opacity-50 cursor-grab" {...listeners} {...attributes}>
                    <GripVertical className="h-4 w-4" />
                </Button>
                {column.label}
             </div>
        </TableHead>
    )
}

const SortableColumnItem: React.FC<{ column: ReportColumn; onRemove: (column: ReportColumn) => void; onUpdateLabel: (newLabel: string) => void }> = ({ column, onRemove, onUpdateLabel }) => {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: column.id });
  const [isEditing, setIsEditing] = React.useState(false);
  const [tempLabel, setTempLabel] = React.useState(column.label);
  const inputRef = React.useRef<HTMLInputElement>(null);
  
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  
  const handleSaveLabel = () => {
    onUpdateLabel(tempLabel);
    setIsEditing(false);
  }

  React.useEffect(() => {
    if (isEditing) {
        inputRef.current?.focus();
        inputRef.current?.select();
    }
  }, [isEditing])

  if (column.type === 'group') {
      return (
        <div ref={setNodeRef} style={style} className="p-2 bg-muted rounded-md border space-y-2">
            <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" className="cursor-grab h-8 w-8" {...listeners} {...attributes}>
                    <GripVertical className="h-4 w-4" />
                </Button>
                 {isEditing ? (
                    <Input 
                        ref={inputRef}
                        value={tempLabel} 
                        onChange={e => setTempLabel(e.target.value)} 
                        onBlur={handleSaveLabel}
                        onKeyDown={e => e.key === 'Enter' && handleSaveLabel()}
                        className="flex-grow text-sm h-8"
                    />
                 ) : (
                    <span className="flex-grow text-sm font-semibold cursor-pointer" onDoubleClick={() => setIsEditing(true)}>{column.label}</span>
                 )}
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => onRemove(column)}><X className="h-4 w-4" /></Button>
            </div>
            <SortableContext items={column.columns.map(c => c.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2 pl-10">
                {column.columns.map(subCol => (
                  <div key={subCol.id} className="flex items-center gap-2 p-1 bg-background rounded-md border text-xs">
                     <Button variant="ghost" size="icon" className="cursor-grab h-6 w-6" {...listeners} {...attributes} disabled>
                        <GripVertical className="h-3 w-3" />
                    </Button>
                    <span className="flex-grow">{subCol.label}</span>
                  </div>
                ))}
              </div>
            </SortableContext>
        </div>
      )
  }

  if (column.id.startsWith('separator-')) {
    return (
       <div ref={setNodeRef} style={style} className="flex items-center gap-2 p-1 bg-muted/50 rounded-md border">
          <Button variant="ghost" size="icon" className="cursor-grab h-8 w-8" {...listeners} {...attributes}>
             <GripVertical className="h-4 w-4" />
          </Button>
          <span className="flex-grow text-sm text-muted-foreground italic">-- Ayırıcı --</span>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => onRemove(column)}><X className="h-4 w-4" /></Button>
       </div>
    )
  }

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


export default function KapsulRaporu3Page() {
    const { machines, fetchMachines, fetchAndSetProductionEntries, productionEntries: allProductionEntries, dataLoaded, currentUser, updateUserReportConfig, mailingLists, fetchMailingLists } = useStore();
    const { toast } = useToast();

    // State
    const [isLoading, setIsLoading] = React.useState(false);
    const [wasReportGenerated, setWasReportGenerated] = React.useState(false);
    const [isDownloadingPdf, setIsDownloadingPdf] = React.useState(false);
    const [dateRange, setDateRange] = React.useState<DateRange | undefined>({ from: new Date(), to: new Date() });
    
    // Columns State
    const [allPossibleColumns, setAllPossibleColumns] = React.useState<Column[]>([]);
    const [visibleColumns, setVisibleColumns] = React.useState<ReportColumn[]>([]);
    const [initialVisibleColumns, setInitialVisibleColumns] = React.useState<ReportColumn[]>([]);
    const [isConfigOpen, setConfigOpen] = React.useState(false);
    const [isSavingConfig, setIsSavingConfig] = React.useState(false);
    const [newGroupName, setNewGroupName] = React.useState("");

    // Email states
    const [isMailDialogOpen, setMailDialogOpen] = React.useState(false);
    const [isMailPreviewOpen, setMailPreviewOpen] = React.useState(false);
    const [mailRecipients, setMailRecipients] = React.useState("");
    const [mailSubject, setMailSubject] = React.useState("");
    const [mailPreviewHtml, setMailPreviewHtml] = React.useState("");
    const [previewTitle, setPreviewTitle] = React.useState("");
    const [isSendingMail, setIsSendingMail] = React.useState(false);
    const [openCombobox, setOpenCombobox] = React.useState(false);


    const hasConfigChanged = React.useMemo(() => !_.isEqual(initialVisibleColumns, visibleColumns), [initialVisibleColumns, visibleColumns]);


    React.useEffect(() => {
        fetchMachines();
        fetchMailingLists();
    }, [fetchMachines, fetchMailingLists]);
    
    const kapsulMachines = React.useMemo(() => {
      const targetDepartments = ["1. Hat Kapsül Montaj", "2. Hat Kapsül Montaj"];
      return machines.filter(m => targetDepartments.includes(m.department) && !m.name.toLowerCase().includes('montaj pres'));
    }, [machines]);

    // Effect to build all possible columns when machines are loaded
    React.useEffect(() => {
        if (kapsulMachines.length > 0) {
            const baseCols = [
                { id: 'tarih', label: 'Tarih', type: 'column' as const },
                { id: 'vardiya', label: 'Vardiya', type: 'column' as const },
                { id: 'kalibre', label: 'Kalibre', type: 'column' as const },
            ];
            const metricCols: Column[] = [];
            kapsulMachines.forEach(m => {
                m.metricDefinitions.forEach(def => {
                    metricCols.push({ id: `${m.name}__${def.name}`, label: `${m.name} - ${def.name}`, type: 'column' });
                });
                // Add calculated metrics
                metricCols.push({ id: `${m.name}__OK`, label: `${m.name} - OK`, type: 'column' });
                metricCols.push({ id: `${m.name}__HataOrani`, label: `${m.name} - Hata Oranı (%)`, type: 'column' });
            });
            
            const allCols = [...baseCols, ..._.uniqBy(metricCols, 'id')];
            setAllPossibleColumns(allCols);
            
            const savedConfig = currentUser?.reportConfigs?.kapsulRaporu3?.visibleColumns;
            if (savedConfig) {
                const restoredColumns: ReportColumn[] = [];
                savedConfig.forEach((item: any) => {
                    if (typeof item === 'string') { // Old format
                         const col = allCols.find(c => c.id === item);
                         if (col) restoredColumns.push(col);
                    } else if (item.type === 'group') {
                        restoredColumns.push({
                            ...item,
                            columns: item.columns.map((c: any) => allCols.find(ac => ac.id === c.id)).filter(Boolean) as Column[]
                        });
                    } else { // Column object
                        const col = allCols.find(c => c.id === item.id);
                        if (col) restoredColumns.push(col);
                    }
                });
                setVisibleColumns(restoredColumns);
                setInitialVisibleColumns(restoredColumns);
            } else {
                setVisibleColumns(baseCols);
                setInitialVisibleColumns(baseCols);
            }
        }
    }, [kapsulMachines, currentUser]);

    const reportData = React.useMemo(() => {
        const groupedByDateVardiyaKalibre = _.groupBy(allProductionEntries, (entry) => {
            const datePart = parseTurkishDate(entry.timestamp).toLocaleDateString('tr-TR');
            const vardiya = entry.metrics['Vardiya'] as string || 'Bilinmiyor';
            const kalibre = entry.metrics['Kalibre'] as string || 'Bilinmiyor';
            return `${datePart}#${vardiya}#${kalibre}`;
        });
        
        const allMetricColumns = visibleColumns.flatMap(c => c.type === 'group' ? c.columns : c);

        let processedData = Object.entries(groupedByDateVardiyaKalibre).map(([key, entries]) => {
            const [tarih, vardiya, kalibre] = key.split('#');
            const row: any = { tarih, vardiya, kalibre };
            
            kapsulMachines.forEach(m => {
                const machineEntries = entries.filter(e => e.machine === m.name);
                if (machineEntries.length === 0) return;

                const primaryProdMetric = m.metricDefinitions.find(d => d.role === 'primary')?.name || 'Üretim Adedi';
                const scrapMetric = m.metricDefinitions.find(d => d.role === 'scrap')?.name || 'Hurda';

                const uretim = _.sumBy(machineEntries, e => Number(e.metrics[primaryProdMetric]) || 0);
                const hurda = _.sumBy(machineEntries, e => Number(e.metrics[scrapMetric]) || 0);
                
                row[`${m.name}__OK`] = uretim - hurda;
                row[`${m.name}__HataOrani`] = uretim > 0 ? (hurda / uretim) * 100 : 0;
            });

            allMetricColumns.forEach(col => {
                if (col.id.includes('__') && !col.id.includes('OK') && !col.id.includes('HataOrani')) {
                    const [machineName, metricName] = col.id.split('__');
                    const machineEntries = entries.filter(e => e.machine === machineName);
                    const total = _.sumBy(machineEntries, entry => Number(entry.metrics[metricName]) || 0);
                    row[col.id] = total;
                }
            });
            return row;
        });
        
        return processedData.sort((a,b) => parseTurkishDate(a.tarih).getTime() - parseTurkishDate(b.tarih).getTime());

    }, [allProductionEntries, visibleColumns, kapsulMachines]);
    
    const reportTotals = React.useMemo(() => {
        if (!reportData || reportData.length === 0) return null;
        const totals: Record<string, number> = {};
        visibleColumns.flatMap(c => c.type === 'group' ? c.columns : c).forEach(col => {
            if (col.id.startsWith('separator-')) return;
            totals[col.id] = _.sumBy(reportData, col.id);
        });
        return totals;
    }, [reportData, visibleColumns]);

    const packageTotals = React.useMemo(() => {
        const totals = { SP: 0, SR: 0, LR: 0 };
        if (!reportData || reportData.length === 0) return totals;

        const allCols = visibleColumns.flatMap(c => c.type === 'group' ? c.columns : c);
        const paketleme1Metric = allCols.find(c => c.id.includes('Paketleme (1.Hat)') && c.label.includes('Paketlenen Adet'))?.id;
        const paketleme2Metric = allCols.find(c => c.id.includes('Paketleme (2.Hat)') && c.label.includes('Paketlenen Adet'))?.id;

        reportData.forEach(row => {
            const kalibre = row.kalibre as 'SP' | 'SR' | 'LR';
            if (totals.hasOwnProperty(kalibre)) {
                if (paketleme1Metric) totals[kalibre] += row[paketleme1Metric] || 0;
                if (paketleme2Metric) totals[kalibre] += row[paketleme2Metric] || 0;
            }
        });

        return totals;
    }, [reportData, visibleColumns]);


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
    
    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, {
          coordinateGetter: sortableKeyboardCoordinates,
        })
    );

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

    const addSeparatorColumn = () => {
        const newSeparator: ReportColumn = { id: `separator-${Date.now()}`, label: 'Ayırıcı', type: 'column' };
        setVisibleColumns(prev => [...prev, newSeparator]);
    };

    const addGroupColumn = () => {
        if (!newGroupName.trim()) return;
        const newGroup: GroupColumn = {
            id: `group-${Date.now()}`,
            label: newGroupName.trim(),
            type: 'group',
            columns: [],
        };
        setVisibleColumns(prev => [...prev, newGroup]);
        setNewGroupName("");
    };

    const handleColumnSelectionChange = (col: Column, checked: boolean) => {
        setVisibleColumns(prev => {
            const newVisibleColumns = _.cloneDeep(prev);
            
            // First, remove the column from wherever it might be.
            const cleanedColumns = newVisibleColumns.map(p => {
                if (p.type === 'group') {
                    return { ...p, columns: p.columns.filter(subC => subC.id !== col.id) };
                }
                return p;
            }).filter(p => p.id !== col.id);

            // If checked, add it back to the end.
            if (checked) {
                return [...cleanedColumns, col];
            }
            
            return cleanedColumns;
        });
    };

    const handleRemoveSortableItem = (columnToRemove: ReportColumn) => {
        setVisibleColumns(prev => {
            // Create a deep copy to avoid direct state mutation
            const newVisibleColumns = _.cloneDeep(prev);

            // Get a list of all column IDs that need to be "deselected"
            const idsToRemove = columnToRemove.type === 'group'
                ? columnToRemove.columns.map(c => c.id)
                : [columnToRemove.id];
            
            // This is a placeholder for the main removal logic
            const finalColumns: ReportColumn[] = [];

            newVisibleColumns.forEach(column => {
                if (idsToRemove.includes(column.id)) {
                    // Skip this column, don't add it to the final list
                    return;
                }
                if (column.type === 'group') {
                    // Filter out any sub-columns that are being removed
                    const filteredSubColumns = column.columns.filter(subCol => !idsToRemove.includes(subCol.id));
                    // If the group is not empty after filtering, add it
                    if (filteredSubColumns.length > 0) {
                        finalColumns.push({ ...column, columns: filteredSubColumns });
                    }
                    // If group becomes empty, it's implicitly removed.
                } else {
                    // This is not the column to be removed, so keep it.
                    finalColumns.push(column);
                }
            });
            // A more direct filter for the top-level item itself
            return finalColumns.filter(c => c.id !== columnToRemove.id);
        });
    };
    
    const handleSaveConfiguration = async () => {
        if (!currentUser) return;
        setIsSavingConfig(true);
        try {
            const configToSave = {
                kapsulRaporu3: {
                    visibleColumns: visibleColumns.map(vc => {
                        const base = {
                            id: vc.id,
                            label: vc.label,
                            type: vc.type,
                        };
                        if (vc.type === 'group') {
                            return {
                                ...base,
                                columns: vc.columns.map(c => ({ id: c.id, label: c.label, type: c.type }))
                            };
                        }
                        // For columns, ensure they also have these base properties for consistency
                        if (vc.id.startsWith('separator-')) {
                           return { ...base, label: "Ayırıcı" }; // Save separators with a label
                        }
                        return base;
                    })
                }
            };
    
            await updateUserReportConfig(removeUndefinedFields(configToSave) as any);
    
            setInitialVisibleColumns(JSON.parse(JSON.stringify(visibleColumns)));
            toast({ title: "Başarılı", description: "Rapor yapılandırması kaydedildi." });
            setConfigOpen(false);
        } catch (error) {
            console.error("Save config error", error);
            toast({ title: "Hata", description: "Yapılandırma kaydedilemedi.", variant: "destructive" });
        } finally {
            setIsSavingConfig(false);
        }
    };

    const handleExportExcel = () => {
        if (reportData.length === 0) {
            toast({ title: "Veri Yok", description: "Dışa aktarılacak veri bulunamadı." });
            return;
        }

        const headers: any[] = [];
        const subHeaders: any[] = [];
        const subSubHeaders: any[] = [];

        visibleColumns.forEach(col => {
            if (col.type === 'column') {
                if (col.id.startsWith('separator-')) {
                    headers.push('');
                    subHeaders.push('');
                    subSubHeaders.push('');
                } else {
                    headers.push(col.label);
                    subHeaders.push('');
                    subSubHeaders.push('');
                }
            } else { // group
                headers.push(col.label);
                for (let i = 1; i < col.columns.length; i++) headers.push('');
                col.columns.forEach(subCol => {
                    subHeaders.push(subCol.label);
                    subSubHeaders.push(''); // placeholder
                });
            }
        });

        // The third row of headers should be the labels of individual columns inside and outside groups.
        const finalHeaders: string[] = [];
        visibleColumns.forEach(col => {
            if (col.type === 'group') {
                col.columns.forEach(subCol => finalHeaders.push(subCol.label));
            } else {
                 finalHeaders.push(col.label);
            }
        });
        
        const dataToExport = reportData.map(row => {
            const rowData: (string | number)[] = [];
            visibleColumns.forEach(col => {
                const columnsToProcess = col.type === 'group' ? col.columns : [col];
                columnsToProcess.forEach(c => {
                    if (c.id.startsWith('separator-')) {
                        rowData.push('');
                        return;
                    }
                    const cellValue = row[c.id];
                    if (c.id.includes('HataOrani') && typeof cellValue === 'number') {
                        rowData.push(`${cellValue.toFixed(2).replace('.', ',')}%`);
                    } else {
                        rowData.push(cellValue ?? '');
                    }
                });
            });
            return rowData;
        });
        
        // Add totals row
        const totalsRow: (string | number)[] = [];
        visibleColumns.forEach((col, index) => {
             const columnsToProcess = col.type === 'group' ? col.columns : [col];
             if(index === 0) totalsRow.push('Genel Toplam');
             else if (index < 3) totalsRow.push(''); // For vardiya, kalibre

             columnsToProcess.forEach(c => {
                 if (c.id.startsWith('separator-') || ['tarih','vardiya','kalibre'].includes(c.id)) {
                    // Do nothing, already handled
                 } else if (c.id.includes('HataOrani')) {
                    totalsRow.push('');
                 } else {
                     totalsRow.push(reportTotals?.[c.id] || '');
                 }
             })
        });

        // Create worksheet
        const worksheet = XLSX.utils.aoa_to_sheet([headers, subHeaders, ...dataToExport, totalsRow]);

        // Handle merges
        const merges = [];
        let colIndex = 0;
        visibleColumns.forEach(col => {
            if (col.type === 'group' && col.columns.length > 1) {
                merges.push({ s: { r: 0, c: colIndex }, e: { r: 0, c: colIndex + col.columns.length - 1 } });
            }
            const colSpan = col.type === 'group' ? col.columns.length : 1;
            colIndex += colSpan;
        });
        worksheet['!merges'] = merges;
        
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Dinamik Kapsül Raporu");
        XLSX.writeFile(workbook, `KapsulRaporuDinamik_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    const handleDownloadPdf = async () => {
        if (reportData.length === 0) {
            toast({ title: "Veri Yok", description: "PDF oluşturmak için veri bulunamadı." });
            return;
        }
        setIsDownloadingPdf(true);
        const reportElement = document.getElementById('report-pdf-area');
        if (reportElement) {
            try {
                const canvas = await html2canvas(reportElement, { scale: 2 });
                const imgData = canvas.toDataURL('image/png');
                
                const pdf = new jsPDF({
                    orientation: 'landscape',
                    unit: 'pt',
                    format: 'a4',
                });
    
                const pdfWidth = pdf.internal.pageSize.getWidth();
                const pdfHeight = pdf.internal.pageSize.getHeight();
                const canvasWidth = canvas.width;
                const canvasHeight = canvas.height;
                const ratio = canvasWidth / canvasHeight;
                
                let finalWidth = pdfWidth;
                let finalHeight = pdfWidth / ratio;
    
                if (finalHeight > pdfHeight) {
                    finalHeight = pdfHeight;
                    finalWidth = pdfHeight * ratio;
                }
    
                const x = (pdfWidth - finalWidth) / 2;
                const y = (pdfHeight - finalHeight) / 2;
                
                pdf.addImage(imgData, 'PNG', x, y, finalWidth, finalHeight);
                pdf.save(`KapsulRaporuDinamik_${format(new Date(), 'yyyy-MM-dd')}.pdf`);

            } catch (error) {
                console.error("PDF generation error:", error);
                toast({ title: "Hata", description: "PDF oluşturulurken bir sorun oluştu.", variant: "destructive"});
            }
        }
        setIsDownloadingPdf(false);
    };
    
    const handlePreviewMail = async () => {
      if (reportData.length === 0) {
        toast({ title: "Veri Yok", description: "Önizleme için rapor verisi bulunamadı.", variant: "destructive"});
        return;
      }
      try {
        const title = `Kapsül Raporu - ${format(dateRange?.from || new Date(), "d MMM yyyy", { locale: tr })}${dateRange?.to && dateRange.from !== dateRange.to ? ' - ' + format(dateRange.to, "d MMM yyyy", { locale: tr }) : ''}`;
        setPreviewTitle(title);
        const { html } = await getReportHtml({ 
            reportType: "Dinamik Üretim Raporu",
            timeRange: "Günlük", // Not strictly used by this template
            data: { 
                reportData, 
                packageTotals, 
                visibleColumns: visibleColumns.flatMap(c => c.type === 'group' ? [{...c, id: c.id, label: c.label}, ...c.columns] : [c]),
                title,
            } 
        });
        setMailPreviewHtml(html);
        setMailPreviewOpen(true);
      } catch (error) {
        console.error("Failed to generate mail preview:", error);
        toast({ title: "Önizleme Hatası", description: "E-posta önizlemesi oluşturulurken bir hata oluştu.", variant: "destructive" });
      }
    };

    const handleSendMail = async () => {
      if (!mailRecipients) {
        toast({ title: "Alıcı Gerekli", description: "Lütfen en az bir alıcı e-posta adresi girin.", variant: "destructive" });
        return;
      }
      setIsSendingMail(true);
      try {
        const title = mailSubject || `Kapsül Raporu - ${format(dateRange?.from || new Date(), "d MMM yyyy", { locale: tr })}${dateRange?.to && dateRange.from !== dateRange.to ? ' - ' + format(dateRange.to, "d MMM yyyy", { locale: tr }) : ''}`;

        const { html, text } = await getReportHtml({
          reportType: 'Dinamik Üretim Raporu',
          timeRange: "Günlük", // Not strictly used by this template
          data: { 
            reportData, 
            packageTotals, 
            visibleColumns: visibleColumns.flatMap(c => c.type === 'group' ? [{...c, id: c.id, label: c.label}, ...c.columns] : [c]),
            title,
           }
        });
        
        await sendTestEmail({
          to: mailRecipients.split(',').map(e => e.trim()),
          subject: title,
          html,
          text,
        });

        toast({ title: "E-posta Gönderildi", description: "Rapor başarıyla alıcılara gönderildi." });
        setMailDialogOpen(false);
        setMailRecipients("");
        setMailSubject("");

      } catch (error) {
        console.error("Failed to send mail:", error);
        toast({ title: "Gönderim Hatası", description: "E-posta gönderilirken bir hata oluştu.", variant: "destructive" });
      } finally {
        setIsSendingMail(false);
      }
    };

    const handleMailingListSelect = (emails: string[]) => {
      setMailRecipients(prev => {
        const existing = prev.split(',').map(e => e.trim()).filter(Boolean);
        const newEmails = emails.filter(e => !existing.includes(e));
        return [...existing, ...newEmails].join(', ');
      });
      setOpenCombobox(false);
    };

    const allDataLoaded = dataLoaded.machines;
    if (!allDataLoaded) return <div className="flex h-full w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>;
    
    const flatVisibleColumns = visibleColumns.flatMap(c => c.type === 'group' ? c.columns : c);

    return (
        <div className="flex flex-col gap-8">
             <div>
                <h1 className="text-3xl font-bold">Dinamik Kapsül Raporu</h1>
                <p className="text-muted-foreground">"1. Hat Kapsül Montaj" ve "2. Hat Kapsül Montaj" bölümlerine ait verileri dinamik olarak analiz edin.</p>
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
                         <Button variant="outline" onClick={handlePreviewMail} disabled={!wasReportGenerated || reportData.length === 0}><Eye className="mr-2 h-4 w-4" /> Önizleme</Button>
                         <Button variant="outline" onClick={() => setMailDialogOpen(true)} disabled={!wasReportGenerated || reportData.length === 0}><Mail className="mr-2 h-4 w-4" /> Mail Gönder</Button>
                         <Button onClick={handleExportExcel} variant="outline" disabled={isLoading || reportData.length === 0}><Download className="mr-2 h-4 w-4" /> Excel</Button>
                         <Button onClick={handleDownloadPdf} variant="outline" disabled={isDownloadingPdf || reportData.length === 0}><FileType className="mr-2 h-4 w-4" /> PDF İndir</Button>
                    </div>
                </CardContent>
            </Card>
            
              <div id="report-pdf-area">
                {wasReportGenerated && !isLoading && allProductionEntries.length > 0 && (
                    <Card>
                        <CardHeader><CardTitle>Dönem Özeti</CardTitle></CardHeader>
                        <CardContent className="flex items-start justify-between">
                            <div className="flex gap-8">
                                {(['SP', 'SR', 'LR'] as const).map(kalibre => {
                                    const total = packageTotals[kalibre] || 0;
                                    if (total === 0) return null;
                                    return (
                                    <div key={kalibre} className="flex flex-col items-center gap-2">
                                        <div className="flex items-center gap-2">
                                            <div className={cn("w-4 h-4 rounded-sm", {"bg-green-200/70 border border-green-600": kalibre === "SP", "bg-red-200/70 border border-red-600": kalibre === "SR", "bg-blue-200/70 border border-blue-600": kalibre === "LR"})}></div>
                                            <span className="font-bold text-lg">{kalibre}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <PackageIcon className="h-6 w-6 text-muted-foreground"/>
                                            <span className="text-2xl font-bold">{total.toLocaleString('tr-TR')}</span>
                                        </div>
                                    </div>
                                )})}
                            </div>
                            <div>
                                <h3 className="text-lg font-semibold mb-2">Renk Açıklamaları</h3>
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2"><div className="w-4 h-4 rounded-sm bg-green-200/70 border border-green-600"></div><span className="text-sm">SP 9mm</span></div>
                                    <div className="flex items-center gap-2"><div className="w-4 h-4 rounded-sm bg-red-200/70 border border-red-600"></div><span className="text-sm">SR 5.56mm</span></div>
                                    <div className="flex items-center gap-2"><div className="w-4 h-4 rounded-sm bg-blue-200/70 border border-blue-600"></div><span className="text-sm">LR 7.62mm</span></div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                )}
                {wasReportGenerated && (
                    <Card className="mt-8">
                        <CardHeader>
                            <CardTitle>Rapor Sonuçları</CardTitle>
                            <CardDescription>Oluşturulan dinamik rapor. Sütunları yönetmek için "Sütunları Yönet" butonunu kullanın.</CardDescription>
                        </CardHeader>
                        <CardContent className="overflow-auto">
                          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                              <Table style={{ minWidth: '100%' }}>
                                  <TableHeader>
                                    <TableRow>
                                      {visibleColumns.map((col, index) => {
                                          if(col.type === 'column') return <TableHead key={`${col.id}-${index}`} className="p-1 w-28 border"></TableHead>;
                                          return <SortableHeader key={`${col.id}-${index}`} column={col} colSpan={col.columns.length} />;
                                      })}
                                    </TableRow>
                                      <TableRow>
                                          {flatVisibleColumns.map((col, index) => <SortableSubHeader key={`${col.id}-${index}`} column={col} />)}
                                      </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    <TableRow className="bg-muted/80 font-bold hover:bg-muted">
                                        {flatVisibleColumns.map((col, index) => {
                                            if (['tarih', 'vardiya', 'kalibre'].includes(col.id)) {
                                                return <TableCell key={`total-${col.id}-${index}`} className="p-1 text-xs text-black border">{index === 0 ? 'Genel Toplam' : ''}</TableCell>;
                                            }
                                            if (col.id.startsWith('separator-')) {
                                                return <TableCell key={`${col.id}-${index}`} className="p-0 w-4 bg-muted/20 border" />;
                                            }
                                            if (col.id.includes('HataOrani')) {
                                                return <TableCell key={`total-${col.id}-${index}`} className="p-1 text-xs text-center text-black border">-</TableCell>;
                                            }
                                            const totalValue = reportTotals?.[col.id] || 0;
                                            return <TableCell key={`total-${col.id}-${index}`} className="p-1 text-xs text-center text-black border">{totalValue > 0 ? totalValue.toLocaleString('tr-TR') : '-'}</TableCell>
                                        })}
                                    </TableRow>
                                      {isLoading ? (<TableRow><TableCell colSpan={flatVisibleColumns.length} className="h-24 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></TableCell></TableRow>)
                                      : reportData.length > 0 ? (
                                        <>
                                            {reportData.map((row, index) => {
                                                const hasNumericData = flatVisibleColumns.some(col => {
                                                    if (['tarih', 'vardiya', 'kalibre'].includes(col.id)) return false;
                                                    const cellValue = row[col.id];
                                                    return typeof cellValue === 'number' && cellValue !== 0;
                                                });
                                                if (!hasNumericData) return null;

                                                return (
                                                    <TableRow key={index} className={cn(
                                                        { "bg-green-100 dark:bg-green-900/40": row.kalibre === "SP" && row.vardiya !== 'X' },
                                                        { "bg-red-100 dark:bg-red-900/40": row.kalibre === "SR" && row.vardiya !== 'X' },
                                                        { "bg-blue-100 dark:bg-blue-900/40": row.kalibre === "LR" && row.vardiya !== 'X' },
                                                        { "bg-green-300 dark:bg-green-800/60": row.kalibre === "SP" && row.vardiya === 'X' },
                                                        { "bg-red-300 dark:bg-red-800/60": row.kalibre === "SR" && row.vardiya === 'X' },
                                                        { "bg-blue-300 dark:bg-blue-800/60": row.kalibre === "LR" && row.vardiya === 'X' }
                                                    )}>
                                                        {flatVisibleColumns.map((col, colIndex) => {
                                                            const cellValue = row[col.id];
                                                            let displayValue = cellValue;
                                                            if (typeof cellValue === 'number') {
                                                                if (col.id.includes('HataOrani')) {
                                                                    displayValue = `%${cellValue.toFixed(2).replace('.', ',')}`;
                                                                } else {
                                                                    displayValue = cellValue.toLocaleString('tr-TR');
                                                                }
                                                            }
                                                            return <TableCell key={`${col.id}-${colIndex}`} className="p-1 text-xs text-center border">{displayValue || '-'}</TableCell>
                                                        })}
                                                    </TableRow>
                                                )
                                            })}
                                        </>
                                      ) : (<TableRow><TableCell colSpan={flatVisibleColumns.length} className="h-24 text-center">Filtrelere uygun veri bulunamadı.</TableCell></TableRow>)}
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
                             <div className="flex items-center justify-between">
                                <h4 className="font-semibold">Sütun Görünürlüğü</h4>
                                 <div className="flex gap-2">
                                     <div className="flex">
                                        <Input value={newGroupName} onChange={e => setNewGroupName(e.target.value)} placeholder="Yeni Grup Adı" className="h-9 rounded-r-none"/>
                                        <Button onClick={addGroupColumn} className="h-9 rounded-l-none"><Group className="h-4 w-4 mr-2"/>Grup Ekle</Button>
                                     </div>
                                    <Button size="sm" variant="outline" onClick={addSeparatorColumn} className="h-9"><Plus className="h-4 w-4 mr-2" /> Ayırıcı Ekle</Button>
                                 </div>
                            </div>
                            <ScrollArea className="h-96 border rounded-md p-4">
                                {kapsulMachines.map(machine => (
                                    <div key={machine.id} className="mb-4">
                                        <h5 className="font-medium mb-2">{machine.name}</h5>
                                        <div className="pl-4 space-y-2">
                                            {allPossibleColumns.filter(c => c.id.startsWith(`${machine.name}__`)).map(col => {
                                                const isSelected = visibleColumns.some(vc => vc.type === 'column' ? vc.id === col.id : vc.columns.some(subC => subC.id === col.id));
                                                return (
                                                    <div key={col.id} className="flex items-center space-x-2">
                                                        <Checkbox
                                                            id={`check-${col.id}`}
                                                            checked={isSelected}
                                                            onCheckedChange={(checked) => handleColumnSelectionChange(col, !!checked)}
                                                        />
                                                        <label htmlFor={`check-${col.id}`} className="text-sm">{col.label.split(' - ')[1]}</label>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </ScrollArea>
                        </div>
                        <div className="space-y-4">
                            <h4 className="font-semibold">Sütun Sıralaması ve Gruplama</h4>
                            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                                <ScrollArea className="h-96 border rounded-md p-2">
                                    <SortableContext items={visibleColumns.map(c => c.id)} strategy={verticalListSortingStrategy}>
                                        <div className="space-y-2">
                                            {visibleColumns.map((col, index) => (
                                                <SortableColumnItem
                                                    key={`${col.id}-${index}`}
                                                    column={col}
                                                    onRemove={handleRemoveSortableItem}
                                                    onUpdateLabel={(newLabel) => setVisibleColumns(prev => prev.map(c => c.id === col.id ? {...c, label: newLabel} : c))}
                                                />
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

             <Dialog open={isMailPreviewOpen} onOpenChange={setMailPreviewOpen}>
                <DialogContent className="max-w-4xl h-[80vh]">
                    <DialogHeader><DialogTitle>{previewTitle}</DialogTitle></DialogHeader>
                    <div className="h-full w-full border rounded-md overflow-hidden">
                        <iframe srcDoc={mailPreviewHtml} className="w-full h-full" title="E-posta Önizlemesi" />
                    </div>
                    <DialogFooter><Button variant="outline" onClick={() => setMailPreviewOpen(false)}>Kapat</Button></DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isMailDialogOpen} onOpenChange={setMailDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Raporu E-posta ile Gönder</DialogTitle>
                        <DialogDescription>
                            Oluşturulan raporu belirtilen alıcılara gönderin. Birden fazla alıcıyı virgülle ayırın.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="space-y-2">
                            <Label>Alıcı Listeleri</Label>
                             <Popover open={openCombobox} onOpenChange={setOpenCombobox}>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className="w-full justify-start">
                                       Alıcı Listesi Seç
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[300px] p-0" align="start">
                                    <Command>
                                        <CommandInput placeholder="Liste ara..." />
                                        <CommandList>
                                            <CommandEmpty>Liste bulunamadı.</CommandEmpty>
                                            <CommandGroup>
                                                {mailingLists.map((list) => (
                                                    <div
                                                        key={list.id}
                                                        className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none hover:bg-accent"
                                                        role="button"
                                                        onClick={() => handleMailingListSelect(list.emails)}
                                                        onKeyDown={(e) => { if (e.key === 'Enter') handleMailingListSelect(list.emails) }}
                                                        tabIndex={0}
                                                    >
                                                        <span>{list.name}</span>
                                                    </div>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="mail-recipients">Alıcılar</Label>
                            <Textarea id="mail-recipients" value={mailRecipients} onChange={(e) => setMailRecipients(e.target.value)} placeholder="ornek@mail.com, diger@mail.com" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="mail-subject">Konu (İsteğe Bağlı)</Label>
                            <Input id="mail-subject" value={mailSubject} onChange={(e) => setMailSubject(e.target.value)} placeholder={`Kapsül Raporu - ${format(new Date(), 'dd.MM.yyyy')}`} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setMailDialogOpen(false)}>İptal</Button>
                        <Button onClick={handleSendMail} disabled={isSendingMail}>
                            {isSendingMail && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Gönder
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
