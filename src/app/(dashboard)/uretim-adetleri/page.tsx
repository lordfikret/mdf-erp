"use client"

import * as React from "react"
import { useStore, type ProductionEntry, type Machine, type User } from "@/lib/store"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  Loader2, 
  Settings2, 
  Calendar as CalendarIcon, 
  Save, 
  Search, 
  GripVertical, 
  X, 
  Download, 
  FileType,
  Printer,
  Check,
  AlertTriangle,
  FileSpreadsheet,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Filter,
  ChevronDown
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format, startOfWeek, startOfMonth, endOfMonth, endOfDay, startOfDay, subDays } from "date-fns"
import { tr } from "date-fns/locale"
import { type DateRange } from "react-day-picker"
import { cn, parseTurkishDate } from "@/lib/utils"
import _ from "lodash"
import { DndContext, closestCenter, useSensor, useSensors, PointerSensor, DragEndEvent, KeyboardSensor } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Checkbox } from "@/components/ui/checkbox"
import * as XLSX from "xlsx"
import { renderToStaticMarkup } from "react-dom/server"
import { calculateProductionEntryTotals } from "@/lib/production-calculations"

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
    <div ref={setNodeRef} style={style} className="flex items-center gap-2 p-2.5 bg-background rounded-md border shadow-sm">
        <Button variant="ghost" size="icon" className="cursor-grab h-8 w-8 text-slate-400" {...listeners} {...attributes}>
             <GripVertical className="h-4 w-4" />
        </Button>
        <span className="flex-grow text-xs font-medium text-slate-700">{column.label}</span>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10" onClick={() => onRemove(column)}>
            <X className="h-4 w-4" />
        </Button>
    </div>
  );
};

// Printable Layout for PDF
const PrintableReportTable = ({ 
    data, 
    reportTitle, 
    totals,
    machineGroups,
    baseCols 
}: { 
    data: any[], 
    reportTitle: string, 
    totals: any,
    machineGroups: any[],
    baseCols: Column[]
}) => (
    <div className="printable-form-container bg-white text-black p-4 font-sans text-xs">
         <header className="flex justify-between items-center mb-4 border-b-2 border-black pb-2">
            <div className="text-center w-full">
                <h1 className="text-xl font-bold">ÜRETİM ADETLERİ RAPORU</h1>
                <p className="text-xs text-gray-600">{reportTitle}</p>
            </div>
        </header>
        <table className="w-full border-collapse border border-black text-[10px]">
            <thead>
                <tr className="bg-gray-100">
                    {baseCols.length > 0 && (
                        <th colSpan={baseCols.length} className="border border-black p-1 text-center font-bold">Genel</th>
                    )}
                    {machineGroups.map(g => (
                        <th key={g.machineName} colSpan={g.cols.length} className="border border-black p-1 text-center font-bold">
                            {g.shortName}
                        </th>
                    ))}
                </tr>
                <tr className="bg-gray-50">
                    {baseCols.map(col => (
                        <th key={col.id} className="border border-black p-1 text-center font-bold">{col.label}</th>
                    ))}
                    {machineGroups.map(g => g.cols.map((col: Column) => {
                        const parts = col.label.split(' - ');
                        const shortLabel = parts.length > 1 ? parts[parts.length - 1] : col.label;
                        return (
                            <th key={col.id} className="border border-black p-1 text-center font-bold">{shortLabel}</th>
                        );
                    }))}
                </tr>
            </thead>
            <tbody>
                {data.length > 0 && totals && (
                    <tr className="bg-gray-200 font-bold border-b border-black">
                        {baseCols.map((col, index) => (
                            <td key={`total-${col.id}`} className="border border-black p-1 text-center font-bold">
                                {index === 0 ? 'GENEL TOPLAM' : ''}
                            </td>
                        ))}
                        {machineGroups.map(g => g.cols.map((col: Column) => {
                            if (col.id.includes('HataOrani')) return <td key={`total-${col.id}`} className="border border-black p-1 text-center text-gray-500">-</td>;
                            const totalValue = totals?.[col.id] || 0;
                            return <td key={`total-${col.id}`} className="border border-black p-1 text-right font-bold">{totalValue > 0 ? totalValue.toLocaleString('tr-TR') : '-'}</td>
                        }))}
                    </tr>
                )}
                {data.map((row, index) => (
                    <tr key={index} className="border-b border-black">
                        {baseCols.map(col => (
                            <td key={`${col.id}-${index}`} className="border border-black p-1 text-center">{row[col.id] || '-'}</td>
                        ))}
                        {machineGroups.map(g => g.cols.map((col: Column) => {
                            const cellValue = row[col.id];
                            let displayValue = '-';
                            if (typeof cellValue === 'number') {
                                if (col.id.includes('HataOrani')) {
                                    displayValue = `%${cellValue.toFixed(1).replace('.', ',')}`;
                                } else {
                                    displayValue = cellValue !== 0 ? cellValue.toLocaleString('tr-TR') : '-';
                                }
                            }
                            return (
                                <td key={`${col.id}-${index}`} className="border border-black p-1 text-right tabular-nums">
                                    {displayValue}
                                </td>
                            );
                        }))}
                    </tr>
                ))}
            </tbody>
        </table>
         <footer className="mt-8 text-center text-[10px] text-gray-500">
            <p>Bu rapor Medef Defence ERP sistemi tarafından {new Date().toLocaleString('tr-TR')} tarihinde oluşturulmuştur.</p>
        </footer>
    </div>
);

const PrintDialog = ({ open, onOpenChange, children }: { open: boolean, onOpenChange: (open: boolean) => void, children: React.ReactNode }) => {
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
            <DialogContent className="sm:max-w-5xl max-h-[90vh] flex flex-col">
                <DialogHeader>
                    <DialogTitle>Rapor Yazdırma Önizlemesi</DialogTitle>
                    <DialogDescription>
                        Aşağıdaki rapor yazdırılacak. Tarayıcınızın yazdırma menüsünden PDF olarak da kaydedebilirsiniz.
                    </DialogDescription>
                </DialogHeader>
                <div className="flex-1 overflow-auto border rounded-md p-4 bg-slate-50">
                    {children}
                </div>
                <DialogFooter className="pt-3 border-t">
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

export default function UretimAdetleriPage() {
    const { machines, fetchMachines, fetchAndSetProductionEntries, productionEntries, currentUser, updateUserReportConfig } = useStore();
    const { toast } = useToast();

    const [isLoading, setIsLoading] = React.useState(false);
    const [wasReportGenerated, setWasReportGenerated] = React.useState(false);
    const [dateRange, setDateRange] = React.useState<DateRange | undefined>({
        from: subDays(new Date(), 30),
        to: new Date()
    });
    const [fullReportData, setFullReportData] = React.useState<any[]>([]);
    
    // Column configuration state
    const [allPossibleColumns, setAllPossibleColumns] = React.useState<Column[]>([]);
    const [visibleColumns, setVisibleColumns] = React.useState<Column[]>([]);
    const [initialVisibleColumns, setInitialVisibleColumns] = React.useState<Column[]>([]);
    const [isConfigOpen, setConfigOpen] = React.useState(false);
    const [isSavingConfig, setIsSavingConfig] = React.useState(false);
    const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);

    // Excel-like sorting & filtering state
    const [sortColumn, setSortColumn] = React.useState<string | null>(null);
    const [sortDirection, setSortDirection] = React.useState<'asc' | 'desc' | null>(null);
    const [tarihFilter, setTarihFilter] = React.useState<Set<string>>(new Set());
    const [vardiyaFilter, setVardiyaFilter] = React.useState<Set<string>>(new Set());
    const [activeFilterCol, setActiveFilterCol] = React.useState<string | null>(null);
    const filterDropdownRef = React.useRef<HTMLDivElement>(null);
    const initializedColumnsKeyRef = React.useRef<string | null>(null);

    const configId = "uretimAdetleriRaporuConfig";

    const hasConfigChanged = React.useMemo(() => !_.isEqual(initialVisibleColumns, visibleColumns), [initialVisibleColumns, visibleColumns]);

    React.useEffect(() => {
        fetchMachines();
    }, [fetchMachines]);

    // Build the master list of possible columns based on machines in the system
    React.useEffect(() => {
        if (machines.length > 0) {
            const baseCols = [
                { id: 'tarih', label: 'Tarih', type: 'column' as const },
                { id: 'vardiya', label: 'Vardiya', type: 'column' as const },
            ];

            const metricCols: Column[] = [];
            
            // Sort machines to group them nicely by department / category
            const sortedMachines = _.sortBy(machines, ['department', 'name']);
            
            sortedMachines.forEach(m => {
                metricCols.push({ id: `${m.name}__Uretim`, label: `${m.name} - Üretim Adedi`, type: 'column' });
                metricCols.push({ id: `${m.name}__Hurda`, label: `${m.name} - Hurda`, type: 'column' });
                metricCols.push({ id: `${m.name}__OK`, label: `${m.name} - OK Ürün`, type: 'column' });
                metricCols.push({ id: `${m.name}__HataOrani`, label: `${m.name} - Hata Oranı (%)`, type: 'column' });
            });
            
            const allCols = [...baseCols, ...metricCols];
            setAllPossibleColumns(allCols);

            const userId = currentUser?.id || 'anonymous';
            const profileColumns = currentUser?.reportConfigs?.[configId]?.visibleColumns;
            const configSource = profileColumns ? 'profile' : 'fallback';
            const initializationKey = `${userId}:${configSource}`;
            if (initializedColumnsKeyRef.current === initializationKey) return;
            initializedColumnsKeyRef.current = initializationKey;
            
            // Restore the current user's configuration first. A user-scoped
            // local key prevents one operator's layout from leaking to another.
            let savedConfig: any = null;
            if (profileColumns) {
                savedConfig = profileColumns;
            } else {
                try {
                    const localKey = `${configId}:${userId}`;
                    const local = localStorage.getItem(localKey) || localStorage.getItem(configId);
                    if (local) savedConfig = JSON.parse(local);
                } catch (e) {}
            }

            if (savedConfig) {
                const restoredColumns = savedConfig
                    .map((item: any) => {
                        const itemId = typeof item === 'string' ? item : item.id;
                        return allCols.find(c => c.id === itemId);
                    })
                    .filter(Boolean) as Column[];
                setVisibleColumns(restoredColumns);
                setInitialVisibleColumns(_.cloneDeep(restoredColumns));
            } else {
                // Default view: Show Kovan Pres, Tırnak Açma, Kovan Optik, FMJ Pres, FMJ Optik OK columns
                const defaultKeywords = ['kovan pres', 'tırnak açma', 'kovan optik', 'fmj pres', 'fmj optik', 'lead core pres', 'örs pres', 'cup pres'];
                const defaultMetricCols = metricCols.filter(c => {
                    const colLower = c.label.toLowerCase();
                    return defaultKeywords.some(kw => colLower.includes(kw)) && (c.id.endsWith('__OK') || c.id.endsWith('__Uretim'));
                });
                const defaultCols = [...baseCols, ...defaultMetricCols];
                setVisibleColumns(defaultCols);
                setInitialVisibleColumns(_.cloneDeep(defaultCols));
            }
        }
    }, [machines, currentUser?.id, currentUser?.reportConfigs?.[configId]?.visibleColumns?.length]);

    // Query data
    const handleGenerateReport = async () => {
        if (!dateRange || !dateRange.from) {
            toast({ title: "Hata", description: "Lütfen bir tarih aralığı seçin.", variant: "destructive" });
            return;
        }
        setIsLoading(true);
        setWasReportGenerated(true);

        try {
            await fetchAndSetProductionEntries({
                date: dateRange,
                selectedCategory: 'all',
                selectedHat: 'all',
                selectedDepartment: 'all',
                selectedMachine: 'all',
                selectedWorkOrder: 'all'
            });
        } catch (error) {
            toast({ title: "Hata", description: "Veriler yüklenirken hata oluştu.", variant: "destructive" });
        } finally {
            setIsLoading(false);
        }
    };

    // Aggregate production entries by Tarih + Vardiya
    React.useEffect(() => {
        if (productionEntries.length === 0) {
            setFullReportData([]);
            return;
        }

        // Group by Date + Shift (Vardiya)
        const grouped = _.groupBy(productionEntries, (entry) => {
            const datePart = parseTurkishDate(entry.timestamp)?.toLocaleDateString('tr-TR') || entry.timestamp.split(' ')[0];
            const vardiya = entry.metrics['Vardiya'] as string || 'Bilinmiyor';
            return `${datePart}#${vardiya}`;
        });

        const processedData = Object.entries(grouped).map(([key, entries]) => {
            const [tarih, vardiya] = key.split('#');
            const row: any = { id: key, tarih, vardiya };

            machines.forEach(m => {
                const machineEntries = entries.filter(e => e.machine === m.name);
                if (machineEntries.length === 0) {
                    row[`${m.name}__Uretim`] = 0;
                    row[`${m.name}__Hurda`] = 0;
                    row[`${m.name}__OK`] = 0;
                    row[`${m.name}__HataOrani`] = 0;
                    return;
                }

                const entryTotals = machineEntries.map(entry => calculateProductionEntryTotals(m, entry));
                const uretim = _.sumBy(entryTotals, totals => totals.production);
                const hurda = _.sumBy(entryTotals, totals => totals.scrap);

                row[`${m.name}__Uretim`] = uretim;
                row[`${m.name}__Hurda`] = hurda;
                const kurtarilan = _.sumBy(entryTotals, totals => totals.salvaged + totals.tertiarySalvaged);
                row[`${m.name}__OK`] = Math.max(0, uretim - hurda + kurtarilan);
                row[`${m.name}__HataOrani`] = uretim > 0 ? (hurda / uretim) * 100 : 0;
            });

            return row;
        });

        // Sort chronologically
        const sortedData = processedData.sort((a, b) => {
            const dateA = parseTurkishDate(a.tarih) || new Date(0);
            const dateB = parseTurkishDate(b.tarih) || new Date(0);
            if (dateA.getTime() !== dateB.getTime()) {
                return dateA.getTime() - dateB.getTime();
            }
            return a.vardiya.localeCompare(b.vardiya);
        });

        setFullReportData(sortedData);

    }, [productionEntries, machines]);

    // Extract unique values for filters
    const uniqueTarihler = React.useMemo(() => 
        [...new Set(fullReportData.map(r => r.tarih))].sort(), [fullReportData]);
    const uniqueVardiyalar = React.useMemo(() => 
        [...new Set(fullReportData.map(r => r.vardiya))].sort(), [fullReportData]);

    // Close filter dropdown on outside click
    React.useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (filterDropdownRef.current && !filterDropdownRef.current.contains(e.target as Node)) {
                setActiveFilterCol(null);
            }
        };
        if (activeFilterCol) document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [activeFilterCol]);

    // Filtered + sorted data
    const displayData = React.useMemo(() => {
        let data = [...fullReportData];
        // Apply filters
        if (tarihFilter.size > 0) data = data.filter(r => tarihFilter.has(r.tarih));
        if (vardiyaFilter.size > 0) data = data.filter(r => vardiyaFilter.has(r.vardiya));
        // Apply sorting
        if (sortColumn && sortDirection) {
            data.sort((a, b) => {
                const va = a[sortColumn];
                const vb = b[sortColumn];
                if (typeof va === 'number' && typeof vb === 'number') {
                    return sortDirection === 'asc' ? va - vb : vb - va;
                }
                const sa = String(va || '');
                const sb = String(vb || '');
                return sortDirection === 'asc' ? sa.localeCompare(sb, 'tr') : sb.localeCompare(sa, 'tr');
            });
        }
        return data;
    }, [fullReportData, tarihFilter, vardiyaFilter, sortColumn, sortDirection]);

    // Sort handler
    const handleSort = (colId: string) => {
        if (sortColumn === colId) {
            if (sortDirection === 'asc') setSortDirection('desc');
            else if (sortDirection === 'desc') { setSortColumn(null); setSortDirection(null); }
        } else {
            setSortColumn(colId);
            setSortDirection('asc');
        }
    };

    // Calculate sum totals for the active columns (uses displayData so totals reflect filters)
    const reportTotals = React.useMemo(() => {
        if (!displayData || displayData.length === 0) return null;
        const totals: Record<string, number> = {};
        
        visibleColumns.forEach(col => {
            if (['tarih', 'vardiya'].includes(col.id) || col.id.includes('HataOrani')) return;
            totals[col.id] = _.sumBy(displayData, col.id) || 0;
        });
        return totals;
    }, [displayData, visibleColumns]);

    const reportSummary = React.useMemo(() => {
        let production = 0;
        let scrap = 0;
        let ok = 0;
        machines.forEach(machine => {
            production += _.sumBy(displayData, `${machine.name}__Uretim`) || 0;
            scrap += _.sumBy(displayData, `${machine.name}__Hurda`) || 0;
            ok += _.sumBy(displayData, `${machine.name}__OK`) || 0;
        });
        return { production, scrap, ok };
    }, [displayData, machines]);

    // Column Config Handlers
    const handleColumnSelectionChange = (col: Column, checked: boolean) => {
        setVisibleColumns(prev => {
            const filtered = prev.filter(c => c.id !== col.id);
            if (checked) {
                return [...filtered, col];
            }
            return filtered;
        });
    };

    const handleRemoveSortableItem = (columnToRemove: Column) => {
        setVisibleColumns(prev => prev.filter(p => p.id !== columnToRemove.id));
    };

    const handleSaveConfiguration = async () => {
        setIsSavingConfig(true);
        try {
            const savedFormat = visibleColumns.map(vc => ({ id: vc.id, label: vc.label, type: vc.type }));
            
            // Save to profile if user is logged in
            if (currentUser) {
                const newConfig = {
                    ...currentUser.reportConfigs,
                    [configId]: {
                        visibleColumns: savedFormat
                    }
                };
                await updateUserReportConfig(newConfig);
            }
            
            // Keep a user-scoped browser fallback as well as the Firestore profile.
            const localKey = `${configId}:${currentUser?.id || 'anonymous'}`;
            localStorage.setItem(localKey, JSON.stringify(savedFormat));
            // Migrate the legacy global key without using it for future users.
            localStorage.removeItem(configId);
            
            setInitialVisibleColumns(_.cloneDeep(visibleColumns));
            toast({ title: "Başarılı", description: "Rapor görünüm yapılandırması kaydedildi." });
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

    // Prepare table grouping & columns structure
    const relevantColumns = React.useMemo(() => {
        return visibleColumns.filter(col => 
            ['tarih', 'vardiya'].includes(col.id) || 
            machines.some(m => col.id.startsWith(`${m.name}__`))
        );
    }, [visibleColumns, machines]);

    const machineGroups = React.useMemo(() => {
        const groups: { machineName: string; shortName: string; cols: Column[] }[] = [];
        const seen = new Set<string>();
        relevantColumns.forEach(col => {
            if (['tarih', 'vardiya'].includes(col.id)) return;
            const dblIdx = col.id.indexOf('__');
            if (dblIdx === -1) return;
            const machineName = col.id.substring(0, dblIdx);
            if (!seen.has(machineName)) {
                seen.add(machineName);
                groups.push({
                    machineName,
                    shortName: machineName,
                    cols: relevantColumns.filter(c => c.id.startsWith(`${machineName}__`))
                });
            }
        });
        return groups;
    }, [relevantColumns]);

    const baseCols = relevantColumns.filter(c => ['tarih', 'vardiya'].includes(c.id));

    // Export to Excel
    const handleExportExcel = () => {
        if (fullReportData.length === 0) {
            toast({ title: "Hata", description: "Dışa aktarılacak veri bulunamadı." });
            return;
        }

        const row1 = [...baseCols.map(() => ""), ...machineGroups.flatMap(g => g.cols.map((_, i) => i === 0 ? g.shortName : ""))];
        const row2 = [
            ...baseCols.map(c => c.label), 
            ...machineGroups.flatMap(g => g.cols.map(c => {
                const parts = c.label.split(' - ');
                return parts.length > 1 ? parts[parts.length - 1] : c.label;
            }))
        ];

        const excelData: any[][] = [
            row1,
            row2
        ];

        if (reportTotals) {
            const totalsRow = [
                "GENEL TOPLAM",
                ...baseCols.slice(1).map(() => ""),
                ...machineGroups.flatMap(g => g.cols.map(col => {
                    if (col.id.includes('HataOrani')) return "";
                    return reportTotals[col.id] || 0;
                }))
            ];
            excelData.push(totalsRow);
        }

        fullReportData.forEach(row => {
            const excelRow = [
                ...baseCols.map(c => row[c.id] || ""),
                ...machineGroups.flatMap(g => g.cols.map(col => {
                    const val = row[col.id];
                    if (col.id.includes('HataOrani') && typeof val === 'number') {
                        return `${val.toFixed(1).replace('.', ',')}%`;
                    }
                    return val !== undefined ? val : "";
                }))
            ];
            excelData.push(excelRow);
        });

        const worksheet = XLSX.utils.aoa_to_sheet(excelData);
        
        const merges: XLSX.Range[] = [];
        let colIndex = baseCols.length;
        machineGroups.forEach(g => {
            if (g.cols.length > 1) {
                merges.push({
                    s: { r: 0, c: colIndex },
                    e: { r: 0, c: colIndex + g.cols.length - 1 }
                });
            }
            colIndex += g.cols.length;
        });

        baseCols.forEach((_, i) => {
            merges.push({
                s: { r: 0, c: i },
                e: { r: 1, c: i }
            });
        });

        worksheet["!merges"] = merges;

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Üretim Adetleri");
        
        XLSX.writeFile(workbook, `UretimAdetleri_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    const reportTitle = dateRange?.from ? (dateRange.to ? `${format(dateRange.from, "dd/MM/yyyy")} - ${format(dateRange.to, "dd/MM/yyyy")}` : format(dateRange.from, "dd/MM/yyyy")) : "";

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

    return (
        <>
        <div className="flex flex-col gap-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-extrabold tracking-tight">Üretim Adetleri</h1>
                    <p className="text-muted-foreground text-sm">
                        Makinelerin presleme ve optik kontrol verilerini vardiya ve tarih bazında dinamik olarak yapılandırıp inceleyin.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                     <Button onClick={handleExportExcel} variant="outline" size="sm" className="h-9" disabled={fullReportData.length === 0}>
                         <FileSpreadsheet className="mr-2 h-4 w-4 text-green-600" /> Excel
                     </Button>
                     <Button variant="outline" size="sm" className="h-9" onClick={() => setIsPrintDialogOpen(true)} disabled={fullReportData.length === 0}>
                         <FileType className="mr-2 h-4 w-4 text-rose-600" /> PDF / Yazdır
                     </Button>
                     <Button variant="outline" size="sm" className="h-9 hover:bg-slate-50 border-indigo-200" onClick={() => setConfigOpen(true)}>
                         <Settings2 className="mr-2 h-4 w-4 text-indigo-600" /> Sütunları Seç
                     </Button>
                </div>
            </div>

            {/* Date Filters Card */}
            <Card className="shadow-sm border-slate-200/80">
                <CardHeader className="py-4">
                    <CardTitle className="text-base font-bold text-slate-800">Tarih Aralığı Seçimi</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex flex-wrap items-end gap-3 p-3 border rounded-lg bg-muted/30">
                        <div className="space-y-1">
                            <Label className="text-xs font-semibold text-slate-600">Zaman Dilimi</Label>
                            <div className="flex items-center">
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button id="date" variant={"outline"} className={cn("w-[260px] justify-start text-left font-normal bg-background h-10 border-slate-300", !dateRange && "text-muted-foreground")}>
                                            <CalendarIcon className="mr-2 h-4 w-4 text-slate-500" />
                                            {dateRange?.from ? ( dateRange.to ? (<>{format(dateRange.from, "d MMM, yyyy", { locale: tr })} - {format(dateRange.to, "d MMM, yyyy", { locale: tr })}</>) : (format(dateRange.from, "d MMM, yyyy", { locale: tr }))) : (<span>Tarih aralığı seçin</span>)}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                        <Calendar initialFocus mode="range" defaultMonth={dateRange?.from} selected={dateRange} onSelect={setDateRange} numberOfMonths={2} locale={tr}/>
                                    </PopoverContent>
                                </Popover>
                            </div>
                        </div>
                        <div className="flex gap-2 h-10 items-center">
                            <Button variant="outline" size="sm" className="h-9" onClick={() => setQuickDateRange('today')}>Bugün</Button>
                            <Button variant="outline" size="sm" className="h-9" onClick={() => setQuickDateRange('yesterday')}>Dün</Button>
                            <Button variant="outline" size="sm" className="h-9" onClick={() => setQuickDateRange('this_week')}>Bu Hafta</Button>
                            <Button variant="outline" size="sm" className="h-9" onClick={() => setQuickDateRange('this_month')}>Bu Ay</Button>
                        </div>
                        {hasConfigChanged && <Badge variant="destructive" className="h-8 flex items-center px-3 gap-1">Kaydedilmemiş Sütunlar</Badge>}
                        <Button onClick={handleGenerateReport} disabled={isLoading} className="h-10 ml-auto px-6 bg-slate-800 hover:bg-slate-700 text-white font-semibold">
                            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Search className="mr-2 h-4 w-4" />}
                            Raporu Oluştur
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {wasReportGenerated && (displayData.length > 0 || fullReportData.length > 0) && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <Card className="border-indigo-100 bg-indigo-50/60 shadow-sm">
                        <CardContent className="p-4">
                            <p className="text-xs font-semibold text-indigo-700">Toplam Üretim</p>
                            <p className="mt-1 text-xl font-extrabold tabular-nums text-slate-900">{reportSummary.production.toLocaleString('tr-TR')}</p>
                        </CardContent>
                    </Card>
                    <Card className="border-red-100 bg-red-50/60 shadow-sm">
                        <CardContent className="p-4">
                            <p className="text-xs font-semibold text-red-700">Toplam Hurda</p>
                            <p className="mt-1 text-xl font-extrabold tabular-nums text-slate-900">{reportSummary.scrap.toLocaleString('tr-TR')}</p>
                        </CardContent>
                    </Card>
                    <Card className="border-emerald-100 bg-emerald-50/60 shadow-sm">
                        <CardContent className="p-4">
                            <p className="text-xs font-semibold text-emerald-700">Net OK</p>
                            <p className="mt-1 text-xl font-extrabold tabular-nums text-slate-900">{reportSummary.ok.toLocaleString('tr-TR')}</p>
                        </CardContent>
                    </Card>
                    <Card className="border-slate-200 bg-slate-50 shadow-sm">
                        <CardContent className="p-4">
                            <p className="text-xs font-semibold text-slate-600">Tarih / Vardiya</p>
                            <p className="mt-1 text-xl font-extrabold tabular-nums text-slate-900">{displayData.length.toLocaleString('tr-TR')}</p>
                            <p className="text-[10px] text-slate-500">gösterilen satır</p>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Dynamic Grid Table */}
            {isLoading ? (
                 <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin text-slate-800" /></div>
            ) : wasReportGenerated ? (
                displayData.length > 0 || fullReportData.length > 0 ? (
                    <Card className="shadow-sm border-slate-200/80 overflow-hidden">
                        <CardHeader className="bg-slate-50 border-b py-2 px-3">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-xs font-bold text-slate-800">Rapor Sonuçları</CardTitle>
                                <div className="flex items-center gap-2">
                                    {(tarihFilter.size > 0 || vardiyaFilter.size > 0) && (
                                        <Button variant="ghost" size="sm" className="h-6 text-[10px] text-orange-600 hover:text-orange-700 px-2" onClick={() => { setTarihFilter(new Set()); setVardiyaFilter(new Set()); }}>
                                            <X className="h-3 w-3 mr-1" /> Filtreleri Temizle
                                        </Button>
                                    )}
                                    <span className="text-[10px] font-semibold text-slate-500">
                                        {displayData.length}/{fullReportData.length} satır
                                        {(tarihFilter.size > 0 || vardiyaFilter.size > 0) && ' (filtrelenmiş)'}
                                    </span>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="p-0 overflow-x-auto relative">
                            <table className="w-full border-collapse text-[11px]">
                                <thead className="sticky top-0 z-40">
                                    {/* Layer 1: Machine / Group Spanning Headers */}
                                    <tr className="bg-slate-700 text-white text-[10px] font-bold">
                                        {baseCols.length > 0 && (
                                            <th 
                                                colSpan={baseCols.length} 
                                                className="border-r-2 border-slate-500 px-2 py-1 text-center sticky left-0 bg-slate-700 z-50"
                                            >
                                                Genel
                                            </th>
                                        )}
                                        {machineGroups.map((g, gIdx) => (
                                            <th 
                                                key={g.machineName} 
                                                colSpan={g.cols.length} 
                                                className={cn(
                                                    "px-2 py-1 text-center whitespace-nowrap",
                                                    gIdx < machineGroups.length - 1 ? "border-r-2 border-slate-500" : ""
                                                )}
                                            >
                                                {g.shortName}
                                            </th>
                                        ))}
                                    </tr>
                                    {/* Layer 2: Metric Names with sort + filter */}
                                    <tr className="bg-slate-100 text-slate-700 text-[10px] font-bold">
                                        {baseCols.map((col, idx) => {
                                            // Calculate proper left offset for sticky columns
                                            const leftOffset = idx === 0 ? 0 : 72; // Tarih ~72px
                                            const isFilterable = col.id === 'tarih' || col.id === 'vardiya';
                                            const filterSet = col.id === 'tarih' ? tarihFilter : vardiyaFilter;
                                            const hasActiveFilter = filterSet.size > 0;
                                            return (
                                                <th 
                                                    key={col.id} 
                                                    className={cn(
                                                        "px-2 py-1 text-center whitespace-nowrap select-none relative",
                                                        "sticky z-30 bg-slate-100",
                                                        idx === baseCols.length - 1 ? "border-r-2 border-slate-300" : "border-r border-slate-200"
                                                    )}
                                                    style={{ left: `${leftOffset}px`, minWidth: col.id === 'tarih' ? '72px' : '60px' }}
                                                >
                                                    <div className="flex items-center justify-center gap-0.5">
                                                        <span 
                                                            className="cursor-pointer hover:text-indigo-600 transition-colors"
                                                            onClick={() => handleSort(col.id)}
                                                        >
                                                            {col.label}
                                                        </span>
                                                        {/* Sort icon */}
                                                        <span className="cursor-pointer" onClick={() => handleSort(col.id)}>
                                                            {sortColumn === col.id ? (
                                                                sortDirection === 'asc' ? <ArrowUp className="h-3 w-3 text-indigo-600" /> : <ArrowDown className="h-3 w-3 text-indigo-600" />
                                                            ) : (
                                                                <ArrowUpDown className="h-2.5 w-2.5 text-slate-400" />
                                                            )}
                                                        </span>
                                                        {/* Filter button */}
                                                        {isFilterable && (
                                                            <span 
                                                                className={cn("cursor-pointer rounded p-0.5 hover:bg-slate-200 transition-colors", hasActiveFilter && "text-orange-500")}
                                                                onClick={(e) => { e.stopPropagation(); setActiveFilterCol(activeFilterCol === col.id ? null : col.id); }}
                                                            >
                                                                <Filter className="h-2.5 w-2.5" />
                                                            </span>
                                                        )}
                                                    </div>
                                                    {/* Filter dropdown */}
                                                    {activeFilterCol === col.id && (
                                                        <div 
                                                            ref={filterDropdownRef}
                                                            className="absolute top-full left-0 mt-1 bg-white border border-slate-200 rounded-md shadow-lg z-[100] w-40 max-h-48 overflow-y-auto text-left"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            <div className="p-1.5 border-b border-slate-100">
                                                                <button 
                                                                    className="text-[10px] text-indigo-600 hover:underline font-medium"
                                                                    onClick={() => { col.id === 'tarih' ? setTarihFilter(new Set()) : setVardiyaFilter(new Set()); }}
                                                                >
                                                                    Tümünü Göster
                                                                </button>
                                                            </div>
                                                            {(col.id === 'tarih' ? uniqueTarihler : uniqueVardiyalar).map(val => {
                                                                const isChecked = filterSet.has(val);
                                                                return (
                                                                    <label key={val} className="flex items-center gap-1.5 px-2 py-1 hover:bg-slate-50 cursor-pointer text-[10px]">
                                                                        <input 
                                                                            type="checkbox" 
                                                                            checked={isChecked}
                                                                            className="h-3 w-3 rounded border-slate-300"
                                                                            onChange={() => {
                                                                                const setter = col.id === 'tarih' ? setTarihFilter : setVardiyaFilter;
                                                                                setter(prev => {
                                                                                    const next = new Set(prev);
                                                                                    if (next.has(val)) next.delete(val); else next.add(val);
                                                                                    return next;
                                                                                });
                                                                            }}
                                                                        />
                                                                        {val}
                                                                    </label>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                </th>
                                            );
                                        })}
                                        {machineGroups.map((g, gIdx) => g.cols.map((col, colIdx) => {
                                            const parts = col.label.split(' - ');
                                            const shortLabel = parts.length > 1 ? parts[parts.length - 1] : col.label;
                                            return (
                                                <th 
                                                    key={col.id} 
                                                    className={cn(
                                                        "px-2 py-1 text-center whitespace-nowrap select-none cursor-pointer hover:bg-slate-200/80 transition-colors",
                                                        colIdx === g.cols.length - 1 && gIdx < machineGroups.length - 1 
                                                            ? "border-r-2 border-slate-300" 
                                                            : "border-r border-slate-200"
                                                    )}
                                                    onClick={() => handleSort(col.id)}
                                                >
                                                    <div className="flex items-center justify-center gap-0.5">
                                                        {shortLabel}
                                                        {sortColumn === col.id ? (
                                                            sortDirection === 'asc' ? <ArrowUp className="h-2.5 w-2.5 text-indigo-600 ml-0.5" /> : <ArrowDown className="h-2.5 w-2.5 text-indigo-600 ml-0.5" />
                                                        ) : (
                                                            <ArrowUpDown className="h-2 w-2 text-slate-300 ml-0.5" />
                                                        )}
                                                    </div>
                                                </th>
                                            );
                                        }))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {/* Aggregate Totals Row */}
                                    {reportTotals && (
                                        <tr className="bg-amber-50/80 font-bold border-b border-amber-200 text-slate-800 text-[11px]">
                                            {baseCols.map((col, idx) => {
                                                const leftOffset = idx === 0 ? 0 : 72;
                                                return (
                                                    <td 
                                                        key={`total-${col.id}`} 
                                                        className={cn(
                                                            "px-2 py-1 text-center font-extrabold sticky bg-amber-50 z-20",
                                                            idx === baseCols.length - 1 ? "border-r-2 border-amber-200" : "border-r border-amber-100"
                                                        )}
                                                        style={{ left: `${leftOffset}px`, minWidth: col.id === 'tarih' ? '72px' : '60px' }}
                                                    >
                                                        {idx === 0 ? '📊 TOPLAM' : ''}
                                                    </td>
                                                );
                                            })}
                                            {machineGroups.map((g, gIdx) => g.cols.map((col, colIdx) => {
                                                const isHata = col.id.includes('HataOrani');
                                                const totalValue = reportTotals?.[col.id] || 0;
                                                return (
                                                    <td 
                                                        key={`total-${col.id}`} 
                                                        className={cn(
                                                            "px-2 py-1 text-right font-extrabold text-slate-900 tabular-nums",
                                                            colIdx === g.cols.length - 1 && gIdx < machineGroups.length - 1 
                                                                ? "border-r-2 border-amber-200" 
                                                                : "border-r border-amber-100"
                                                        )}
                                                    >
                                                        {isHata ? '-' : (totalValue > 0 ? totalValue.toLocaleString('tr-TR') : '-')}
                                                    </td>
                                                );
                                            }))}
                                        </tr>
                                    )}
                                    {/* Data Rows */}
                                    {displayData.map((row, idx) => (
                                        <tr key={idx} className="hover:bg-indigo-50/30 border-b border-slate-100 transition-colors">
                                            {baseCols.map((col, colIdx) => {
                                                const leftOffset = colIdx === 0 ? 0 : 72;
                                                return (
                                                    <td 
                                                        key={`${col.id}-${idx}`} 
                                                        className={cn(
                                                            "px-2 py-1 text-center font-medium text-slate-600 sticky z-10",
                                                            idx % 2 === 0 ? "bg-white" : "bg-slate-50/60",
                                                            colIdx === baseCols.length - 1 ? "border-r-2 border-slate-200" : "border-r border-slate-100"
                                                        )}
                                                        style={{ left: `${leftOffset}px`, minWidth: col.id === 'tarih' ? '72px' : '60px' }}
                                                    >
                                                        {row[col.id] || '-'}
                                                    </td>
                                                );
                                            })}
                                            {machineGroups.map((g, gIdx) => g.cols.map((col, colIdx) => {
                                                const cellValue = row[col.id];
                                                let displayValue = '-';
                                                let cellColor = '';
                                                if (typeof cellValue === 'number') {
                                                    if (col.id.includes('HataOrani')) {
                                                        displayValue = `%${cellValue.toFixed(1).replace('.', ',')}`;
                                                        if (cellValue > 5) cellColor = 'text-red-600 font-semibold';
                                                        else if (cellValue > 2) cellColor = 'text-orange-500';
                                                        else if (cellValue > 0) cellColor = 'text-emerald-600';
                                                    } else {
                                                        displayValue = cellValue !== 0 ? cellValue.toLocaleString('tr-TR') : '-';
                                                    }
                                                }
                                                return (
                                                    <td 
                                                        key={`${col.id}-${idx}`} 
                                                        className={cn(
                                                            "px-2 py-1 text-right tabular-nums",
                                                            cellColor,
                                                            colIdx === g.cols.length - 1 && gIdx < machineGroups.length - 1 
                                                                ? "border-r-2 border-slate-200" 
                                                                : "border-r border-slate-100"
                                                        )}
                                                    >
                                                        {displayValue}
                                                    </td>
                                                );
                                            }))}
                                        </tr>
                                    ))}
                                    {displayData.length === 0 && fullReportData.length > 0 && (
                                        <tr>
                                            <td colSpan={baseCols.length + machineGroups.reduce((sum, g) => sum + g.cols.length, 0)} className="py-8 text-center text-sm text-slate-400">
                                                Aktif filtrelerle eşleşen kayıt bulunamadı. Filtreleri temizleyip tekrar deneyin.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </CardContent>
                    </Card>
                ) : (
                    <div className="text-center py-16 text-muted-foreground bg-white border border-dashed rounded-lg shadow-sm">Seçilen kriterlere uygun üretim kaydı bulunamadı.</div>
                )
            ) : (
               <div className="text-center py-16 text-muted-foreground bg-white border border-dashed rounded-lg shadow-sm">Rapor oluşturmak için lütfen yukarıdan tarih aralığını seçip "Raporu Oluştur" butonuna basın.</div>
            )}
        </div>

        {/* Dynamic Column Customization Dialog with scrollable native containers */}
        <Dialog open={isConfigOpen} onOpenChange={setConfigOpen}>
            <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-6 overflow-hidden">
                <DialogHeader className="pb-3 border-b">
                    <DialogTitle className="text-lg font-bold text-slate-800">Sütun Yapılandırması</DialogTitle>
                    <DialogDescription className="text-xs">
                        Raporda ayrı ayrı görmek istediğiniz makineleri, üretim/hurda/OK/hata yüzdesi sütunlarını seçin ve sıralayın.
                    </DialogDescription>
                </DialogHeader>
                
                {/* Scrollable native containers to completely fix the scroll bug */}
                <div className="flex-1 py-4 grid grid-cols-1 md:grid-cols-2 gap-6 overflow-hidden min-h-0">
                    
                    {/* Left Column: Selection */}
                    <div className="flex flex-col h-full overflow-hidden">
                        <h4 className="font-semibold text-slate-700 text-xs mb-2">Kullanılabilir Bölümler ve Sütunlar</h4>
                        <div className="flex-1 overflow-y-auto pr-2 border rounded-md p-3.5 bg-slate-50 space-y-5 custom-scrollbar">
                            {Object.entries(_.groupBy(machines, 'department')).map(([deptName, deptMachines]) => (
                                <div key={deptName} className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm space-y-3">
                                    <h5 className="font-bold text-xs text-indigo-700 border-b pb-1.5">{deptName}</h5>
                                    <div className="space-y-4">
                                        {deptMachines.map(m => (
                                            <div key={m.id} className="space-y-1.5 bg-slate-50/50 p-2.5 rounded border border-slate-100">
                                                <div className="text-xs font-bold text-slate-800">{m.name}</div>
                                                <div className="grid grid-cols-2 gap-2 pt-1 pl-1">
                                                    {allPossibleColumns.filter(c => c.id.startsWith(`${m.name}__`)).map(col => {
                                                        const isSelected = visibleColumns.some(vc => vc.id === col.id);
                                                        const labelParts = col.label.split(' - ');
                                                        const metricLabel = labelParts.length > 1 ? labelParts[labelParts.length - 1] : col.label;
                                                        return (
                                                            <div key={col.id} className="flex items-center space-x-1.5">
                                                                <Checkbox 
                                                                    id={`check-${col.id}`} 
                                                                    checked={isSelected} 
                                                                    onCheckedChange={(checked) => handleColumnSelectionChange(col, !!checked)} 
                                                                />
                                                                <label htmlFor={`check-${col.id}`} className="text-[11px] font-medium text-slate-600 cursor-pointer select-none">{metricLabel}</label>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    
                    {/* Right Column: Sorting */}
                    <div className="flex flex-col h-full overflow-hidden">
                        <h4 className="font-semibold text-slate-700 text-xs mb-2">Seçili Rapor Sütun Sıralaması</h4>
                        <div className="flex-1 overflow-y-auto pr-2 border rounded-md p-2 bg-slate-50/30 custom-scrollbar">
                            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                                <SortableContext items={visibleColumns.map(c => c.id as string)} strategy={verticalListSortingStrategy}>
                                    <div className="space-y-2">
                                        {visibleColumns.map((col, index) => {
                                            if (['tarih', 'vardiya'].includes(col.id)) {
                                                return (
                                                    <div key={col.id} className="flex items-center gap-2 p-2.5 bg-slate-100 rounded-md border text-slate-500 text-xs">
                                                        <span className="font-bold w-6 text-center text-slate-400">⚓</span>
                                                        <span className="flex-grow text-xs font-semibold">{col.label} (Sabit Başlık)</span>
                                                    </div>
                                                );
                                            }
                                            return (
                                                <SortableColumnItem key={`${col.id}-${index}`} column={col} onRemove={handleRemoveSortableItem} />
                                            );
                                        })}
                                    </div>
                                </SortableContext>
                            </DndContext>
                        </div>
                    </div>
                    
                </div>
                
                <DialogFooter className="pt-3 border-t flex justify-end gap-2 shrink-0">
                    <Button variant="outline" size="sm" onClick={() => setConfigOpen(false)}>İptal</Button>
                    <Button onClick={handleSaveConfiguration} disabled={isSavingConfig || !hasConfigChanged} size="sm" className="bg-slate-800 text-white hover:bg-slate-700 px-4">
                        {isSavingConfig ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                        Sütunları Kaydet
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        {/* PDF Printing Modal */}
        <PrintDialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
            <PrintableReportTable 
                data={fullReportData} 
                reportTitle={reportTitle} 
                totals={reportTotals}
                machineGroups={machineGroups}
                baseCols={baseCols}
            />
        </PrintDialog>
        </>
    );
}
