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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
  ChevronDown,
  PieChart as PieChartIcon,
  BarChart3,
  Activity,
  Boxes,
  ShieldCheck,
  TrendingUp,
  TableProperties,
  SlidersHorizontal,
  Info,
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
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

const compactNumberFormatter = new Intl.NumberFormat('tr-TR', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const formatCompactNumber = (value: number) => compactNumberFormatter.format(value || 0);

const turkishDateSortValue = (value: string) => {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  if (!match) return parseTurkishDate(value)?.getTime() || 0;
  const [, day, month, year] = match.map(Number);
  return Date.UTC(year, month - 1, day);
};

const metricTheme = (columnId: string) => {
  if (columnId.endsWith('__Hurda')) {
    return {
      label: 'Hurda',
      header: 'bg-rose-50 text-rose-700',
      cell: 'text-rose-700',
      total: 'text-rose-800',
    };
  }
  if (columnId.endsWith('__OK')) {
    return {
      label: 'Net OK',
      header: 'bg-emerald-50 text-emerald-700',
      cell: 'text-emerald-700',
      total: 'text-emerald-800',
    };
  }
  if (columnId.endsWith('__HataOrani')) {
    return {
      label: 'Hata %',
      header: 'bg-amber-50 text-amber-700',
      cell: 'text-amber-700',
      total: 'text-amber-800',
    };
  }
  return {
    label: 'Üretim',
    header: 'bg-indigo-50 text-indigo-700',
    cell: 'text-slate-800',
    total: 'text-indigo-900',
  };
};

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
                            if (col.id.includes('HataOrani')) {
                                const totalValue = totals?.[col.id] || 0;
                                return <td key={`total-${col.id}`} className="border border-black p-1 text-right font-bold">{totalValue.toFixed(1).replace('.', ',')}%</td>;
                            }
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
                                    displayValue = `${cellValue.toFixed(1).replace('.', ',')}%`;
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
    const { machines, departments, fetchMachines, fetchDepartments, fetchAndSetProductionEntries, productionEntries, currentUser, updateUserReportConfig, hasPermission } = useStore();
    const { toast } = useToast();

    const [isLoading, setIsLoading] = React.useState(false);
    const [wasReportGenerated, setWasReportGenerated] = React.useState(false);
    const [dateRange, setDateRange] = React.useState<DateRange | undefined>({
        from: subDays(new Date(), 30),
        to: new Date()
    });
    const [selectedDepartment, setSelectedDepartment] = React.useState("all");
    const [fullReportData, setFullReportData] = React.useState<any[]>([]);
    
    // Column configuration state
    const [allPossibleColumns, setAllPossibleColumns] = React.useState<Column[]>([]);
    const [visibleColumns, setVisibleColumns] = React.useState<Column[]>([]);
    const [initialVisibleColumns, setInitialVisibleColumns] = React.useState<Column[]>([]);
    const [isConfigOpen, setConfigOpen] = React.useState(false);
    const [isSavingConfig, setIsSavingConfig] = React.useState(false);
    const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);
    const [showAllColumnOptions, setShowAllColumnOptions] = React.useState(false);

    // Excel-like sorting & filtering state
    const [sortColumn, setSortColumn] = React.useState<string | null>(null);
    const [sortDirection, setSortDirection] = React.useState<'asc' | 'desc' | null>(null);
    const [tarihFilter, setTarihFilter] = React.useState<Set<string>>(new Set());
    const [vardiyaFilter, setVardiyaFilter] = React.useState<Set<string>>(new Set());
    const [activeFilterCol, setActiveFilterCol] = React.useState<string | null>(null);
    const filterDropdownRef = React.useRef<HTMLDivElement>(null);
    const initializedColumnsKeyRef = React.useRef<string | null>(null);

    const configId = "uretimAdetleriRaporuConfig";

    const orderedDepartmentNames = React.useMemo(() => {
        const machineDepartmentNames = new Set(machines.map(machine => machine.department).filter(Boolean));
        const configuredDepartments = departments
            .filter(department => machineDepartmentNames.has(department.name))
            .sort((a, b) => Number(a.sortOrder || 999) - Number(b.sortOrder || 999) || a.name.localeCompare(b.name, 'tr'))
            .map(department => department.name);
        const configuredSet = new Set(configuredDepartments);
        const unconfiguredDepartments = [...machineDepartmentNames]
            .filter(name => !configuredSet.has(name))
            .sort((a, b) => a.localeCompare(b, 'tr'));
        return [...configuredDepartments, ...unconfiguredDepartments];
    }, [departments, machines]);

    const orderedMachines = React.useMemo(() => {
        const departmentOrder = new Map(orderedDepartmentNames.map((name, index) => [name, index]));
        return [...machines].sort((a, b) => {
            const departmentDifference = (departmentOrder.get(a.department) ?? 999) - (departmentOrder.get(b.department) ?? 999);
            return departmentDifference || Number(a.sortOrder || 999) - Number(b.sortOrder || 999) || a.name.localeCompare(b.name, 'tr');
        });
    }, [machines, orderedDepartmentNames]);

    const reportMachines = React.useMemo(
        () => selectedDepartment === 'all' ? orderedMachines : orderedMachines.filter(machine => machine.department === selectedDepartment),
        [orderedMachines, selectedDepartment],
    );

    const columnSelectionGroups = React.useMemo(() => {
        const personalMachineNames = new Set(
            visibleColumns
                .map(column => column.id.split('__')[0])
                .filter(machineName => machineName && machineName !== 'tarih' && machineName !== 'vardiya'),
        );
        const sourceMachines = selectedDepartment === 'all' && !showAllColumnOptions
            ? orderedMachines.filter(machine => personalMachineNames.has(machine.name))
            : selectedDepartment === 'all'
                ? orderedMachines
                : reportMachines;

        return orderedDepartmentNames
            .map(departmentName => ({
                departmentName,
                machines: sourceMachines.filter(machine => machine.department === departmentName),
            }))
            .filter(group => group.machines.length > 0);
    }, [orderedDepartmentNames, orderedMachines, reportMachines, selectedDepartment, showAllColumnOptions, visibleColumns]);

    const hasConfigChanged = React.useMemo(() => !_.isEqual(initialVisibleColumns, visibleColumns), [initialVisibleColumns, visibleColumns]);
    const canExportReports = hasPermission('export_reports');

    React.useEffect(() => {
        fetchMachines();
        fetchDepartments();
    }, [fetchMachines, fetchDepartments]);

    // Build the master list of possible columns based on machines in the system
    React.useEffect(() => {
        if (machines.length > 0) {
            const baseCols = [
                { id: 'tarih', label: 'Tarih', type: 'column' as const },
                { id: 'vardiya', label: 'Vardiya', type: 'column' as const },
            ];

            const metricCols: Column[] = [];
            
            // Use the same department/machine order as the Machines page.
            orderedMachines.forEach(m => {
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
                    const local = localStorage.getItem(localKey);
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
    }, [orderedMachines, currentUser?.id, currentUser?.reportConfigs?.[configId]?.visibleColumns?.length]);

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
                selectedDepartment,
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
        
        visibleColumns
            .filter(col => ['tarih', 'vardiya'].includes(col.id) || reportMachines.some(machine => col.id.startsWith(`${machine.name}__`)))
            .forEach(col => {
            if (['tarih', 'vardiya'].includes(col.id)) return;
            if (col.id.includes('HataOrani')) {
                const machineName = col.id.split('__')[0];
                const production = _.sumBy(displayData, `${machineName}__Uretim`) || 0;
                const scrap = _.sumBy(displayData, `${machineName}__Hurda`) || 0;
                totals[col.id] = production > 0 ? (scrap / production) * 100 : 0;
                return;
            }
            totals[col.id] = _.sumBy(displayData, col.id) || 0;
            });
        return totals;
    }, [displayData, reportMachines, visibleColumns]);

    const reportSummary = React.useMemo(() => {
        let production = 0;
        let scrap = 0;
        let ok = 0;
        reportMachines.forEach(machine => {
            production += _.sumBy(displayData, `${machine.name}__Uretim`) || 0;
            scrap += _.sumBy(displayData, `${machine.name}__Hurda`) || 0;
            ok += _.sumBy(displayData, `${machine.name}__OK`) || 0;
        });
        return {
            production,
            scrap,
            ok,
            okRate: production > 0 ? (ok / production) * 100 : 0,
            errorRate: production > 0 ? (scrap / production) * 100 : 0,
        };
    }, [displayData, reportMachines]);

    const machineBreakdown = React.useMemo(() => reportMachines
        .map(machine => ({
            name: machine.name,
            production: _.sumBy(displayData, `${machine.name}__Uretim`) || 0,
            ok: _.sumBy(displayData, `${machine.name}__OK`) || 0,
            scrap: _.sumBy(displayData, `${machine.name}__Hurda`) || 0,
        }))
        .filter(machine => machine.production > 0 || machine.ok > 0 || machine.scrap > 0)
        .sort((a, b) => b.production - a.production)
        .slice(0, 10), [displayData, reportMachines]);

    const dailyTrend = React.useMemo(() => {
        const groupedRows = _.groupBy(displayData, row => row.tarih);
        return Object.entries(groupedRows)
            .map(([date, rows]) => {
                let production = 0;
                let ok = 0;
                let scrap = 0;
                reportMachines.forEach(machine => {
                    production += _.sumBy(rows, `${machine.name}__Uretim`) || 0;
                    ok += _.sumBy(rows, `${machine.name}__OK`) || 0;
                    scrap += _.sumBy(rows, `${machine.name}__Hurda`) || 0;
                });
                return {
                    date,
                    shortDate: date.slice(0, 5),
                    production,
                    ok,
                    scrap,
                    sortDate: turkishDateSortValue(date),
                };
            })
            .sort((a, b) => a.sortDate - b.sortDate);
    }, [displayData, reportMachines]);

    const qualityMix = React.useMemo(() => [
        { name: 'OK Ürün', value: reportSummary.ok, color: '#10b981' },
        { name: 'Hurda', value: reportSummary.scrap, color: '#ef4444' },
    ].filter(item => item.value > 0), [reportSummary]);

    const qualityTotal = reportSummary.ok + reportSummary.scrap;
    const qualityOkRate = qualityTotal > 0 ? (reportSummary.ok / qualityTotal) * 100 : 0;
    const activeMachineCount = React.useMemo(() => reportMachines.filter(machine => (
        (_.sumBy(displayData, `${machine.name}__Uretim`) || 0) > 0
        || (_.sumBy(displayData, `${machine.name}__OK`) || 0) > 0
        || (_.sumBy(displayData, `${machine.name}__Hurda`) || 0) > 0
    )).length, [displayData, reportMachines]);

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
            reportMachines.some(m => col.id.startsWith(`${m.name}__`))
        );
    }, [visibleColumns, reportMachines]);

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
        if (!canExportReports) {
            toast({ title: "Yetkisiz İşlem", description: "Raporları dışa aktarma yetkiniz bulunmamaktadır.", variant: "destructive" });
            return;
        }
        if (displayData.length === 0) {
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
                    if (col.id.includes('HataOrani')) {
                        const totalValue = reportTotals[col.id] || 0;
                        return `${totalValue.toFixed(1).replace('.', ',')}%`;
                    }
                    return reportTotals[col.id] || 0;
                }))
            ];
            excelData.push(totalsRow);
        }

        displayData.forEach(row => {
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

    const reportTitle = dateRange?.from ? `${dateRange.to ? `${format(dateRange.from, "dd/MM/yyyy")} - ${format(dateRange.to, "dd/MM/yyyy")}` : format(dateRange.from, "dd/MM/yyyy")}${selectedDepartment !== 'all' ? ` · ${selectedDepartment}` : ''}` : "";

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

    const handleDepartmentChange = (department: string) => {
        setSelectedDepartment(department);
        setWasReportGenerated(false);
        setFullReportData([]);
        setTarihFilter(new Set());
        setVardiyaFilter(new Set());
    };

    if (!hasPermission('view_detailed_reports')) {
        return <div className="p-8 text-center">Bu sayfayı görüntülemek için yetkiniz bulunmamaktadır.</div>;
    }

    return (
        <>
        <div className="flex min-w-0 max-w-full flex-col gap-8 overflow-hidden">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-extrabold tracking-tight">Üretim Adetleri</h1>
                    <p className="text-muted-foreground text-sm">
                        Makinelerin presleme ve optik kontrol verilerini vardiya ve tarih bazında dinamik olarak yapılandırıp inceleyin.
                    </p>
                </div>
                <Badge variant="outline" className="w-fit px-3 py-1.5 text-xs font-semibold text-slate-600">
                    {selectedDepartment === 'all' ? 'Tüm Bölümler' : selectedDepartment}
                </Badge>
            </div>

            {/* Date Filters Card */}
            <Card className="min-w-0 border-slate-200/80 shadow-sm">
                <CardHeader className="py-4 border-b bg-slate-50/70">
                    <CardTitle className="text-base font-bold text-slate-800">Rapor Kontrolleri</CardTitle>
                    <CardDescription className="text-xs">Tarih ve bölüm seçerek üretim adetlerini oluşturun.</CardDescription>
                </CardHeader>
                <CardContent className="p-4">
                    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.75fr)]">
                        <div className="space-y-4">
                            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                                <div className="space-y-2">
                                    <Label className="text-xs font-semibold text-slate-600">Tarih Aralığı</Label>
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <Button id="date" variant="outline" className={cn("h-10 w-full justify-start text-left font-normal bg-background border-slate-300", !dateRange && "text-muted-foreground")}>
                                                <CalendarIcon className="mr-2 h-4 w-4 text-slate-500" />
                                                {dateRange?.from ? (dateRange.to ? <>{format(dateRange.from, "d MMM, yyyy", { locale: tr })} - {format(dateRange.to, "d MMM, yyyy", { locale: tr })}</> : format(dateRange.from, "d MMM, yyyy", { locale: tr })) : <span>Tarih aralığı seçin</span>}
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start">
                                            <Calendar initialFocus mode="range" defaultMonth={dateRange?.from} selected={dateRange} onSelect={setDateRange} numberOfMonths={2} locale={tr}/>
                                        </PopoverContent>
                                    </Popover>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-semibold text-slate-600">Bölüm</Label>
                                    <Select value={selectedDepartment} onValueChange={handleDepartmentChange}>
                                        <SelectTrigger className="h-10"><SelectValue placeholder="Bölüm seçin" /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">Tüm Bölümler</SelectItem>
                                            {orderedDepartmentNames.map(departmentName => <SelectItem key={departmentName} value={departmentName}>{departmentName}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <Button onClick={handleGenerateReport} disabled={isLoading} className="h-10 bg-slate-800 px-5 text-white hover:bg-slate-700">
                                    {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Search className="mr-2 h-4 w-4" />}
                                    Raporu Oluştur
                                </Button>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="mr-1 text-[11px] font-semibold text-slate-500">Hızlı tarih:</span>
                                <Button variant="ghost" size="sm" className="h-7 px-2.5 text-xs" onClick={() => setQuickDateRange('today')}>Bugün</Button>
                                <Button variant="ghost" size="sm" className="h-7 px-2.5 text-xs" onClick={() => setQuickDateRange('yesterday')}>Dün</Button>
                                <Button variant="ghost" size="sm" className="h-7 px-2.5 text-xs" onClick={() => setQuickDateRange('this_week')}>Bu Hafta</Button>
                                <Button variant="ghost" size="sm" className="h-7 px-2.5 text-xs" onClick={() => setQuickDateRange('this_month')}>Bu Ay</Button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                                <p className="mr-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">Rapor İşlemleri</p>
                                <Button variant="outline" size="sm" className="h-8" onClick={() => setConfigOpen(true)}>
                                    <Settings2 className="mr-1.5 h-4 w-4 text-indigo-600" /> Sütunları Seç
                                </Button>
                                <Button onClick={handleExportExcel} variant="outline" size="sm" className="h-8" disabled={!canExportReports || displayData.length === 0}>
                                    <FileSpreadsheet className="mr-1.5 h-4 w-4 text-green-600" /> Excel'e Aktar
                                </Button>
                                <Button variant="outline" size="sm" className="h-8" onClick={() => setIsPrintDialogOpen(true)} disabled={!canExportReports || displayData.length === 0}>
                                    <FileType className="mr-1.5 h-4 w-4 text-rose-600" /> PDF / Yazdır
                                </Button>
                                {hasConfigChanged && <Badge variant="destructive" className="h-7">Kaydedilmemiş sütunlar</Badge>}
                            </div>
                        </div>

                        <div className="flex min-h-[180px] flex-col justify-center rounded-lg border border-indigo-100 bg-indigo-50/40 p-5">
                            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Seçili rapor kapsamı</p>
                            <h3 className="mt-2 text-xl font-bold text-slate-800">{selectedDepartment === 'all' ? 'Tüm Bölümler' : selectedDepartment}</h3>
                            <p className="mt-2 max-w-2xl text-sm text-slate-500">{reportMachines.length} makine · {dateRange?.from ? reportTitle : 'Tarih aralığı seçilmedi'}</p>
                            <p className="mt-4 text-xs leading-5 text-slate-500">Rapor yalnızca seçilen tarih ve bölüm kapsamındaki üretim adetlerini içerir. Sütun düzeniniz kişisel hesabınıza kaydedilir.</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {wasReportGenerated && (displayData.length > 0 || fullReportData.length > 0) && (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Card className="overflow-hidden border-0 bg-gradient-to-br from-indigo-600 to-indigo-700 text-white shadow-md shadow-indigo-100">
                        <CardContent className="p-5">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-xs font-semibold text-indigo-100">Toplam Üretim</p>
                                    <p className="mt-2 text-2xl font-black tabular-nums">{reportSummary.production.toLocaleString('tr-TR')}</p>
                                    <p className="mt-1 text-[11px] text-indigo-200">{activeMachineCount} aktif makineden</p>
                                </div>
                                <div className="rounded-xl bg-white/15 p-2.5"><Boxes className="h-5 w-5" /></div>
                            </div>
                        </CardContent>
                    </Card>
                    <Card className="border-emerald-100 bg-white shadow-sm">
                        <CardContent className="p-5">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-xs font-semibold text-slate-500">Net OK Ürün</p>
                                    <p className="mt-2 text-2xl font-black tabular-nums text-slate-900">{reportSummary.ok.toLocaleString('tr-TR')}</p>
                                    <p className="mt-1 text-[11px] font-semibold text-emerald-600">Kalite payı %{qualityOkRate.toFixed(2).replace('.', ',')}</p>
                                </div>
                                <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600"><ShieldCheck className="h-5 w-5" /></div>
                            </div>
                        </CardContent>
                    </Card>
                    <Card className="border-rose-100 bg-white shadow-sm">
                        <CardContent className="p-5">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-xs font-semibold text-slate-500">Toplam Hurda</p>
                                    <p className="mt-2 text-2xl font-black tabular-nums text-slate-900">{reportSummary.scrap.toLocaleString('tr-TR')}</p>
                                    <p className="mt-1 text-[11px] font-semibold text-rose-600">Üretime oranı %{reportSummary.errorRate.toFixed(2).replace('.', ',')}</p>
                                </div>
                                <div className="rounded-xl bg-rose-50 p-2.5 text-rose-600"><AlertTriangle className="h-5 w-5" /></div>
                            </div>
                        </CardContent>
                    </Card>
                    <Card className="border-sky-100 bg-white shadow-sm">
                        <CardContent className="p-5">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-xs font-semibold text-slate-500">Rapor Kapsamı</p>
                                    <p className="mt-2 text-2xl font-black tabular-nums text-slate-900">{displayData.length.toLocaleString('tr-TR')}</p>
                                    <p className="mt-1 text-[11px] font-medium text-slate-500">tarih / vardiya satırı</p>
                                </div>
                                <div className="rounded-xl bg-sky-50 p-2.5 text-sky-600"><Activity className="h-5 w-5" /></div>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}

            {wasReportGenerated && displayData.length > 0 && (
                <div className="space-y-4">
                    <Card className="min-w-0 overflow-hidden border-slate-200 shadow-sm">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b bg-white px-5 py-4">
                            <div>
                                <CardTitle className="flex items-center gap-2 text-sm font-bold text-slate-900">
                                    <TrendingUp className="h-4 w-4 text-indigo-600" /> Günlük Üretim Eğilimi
                                </CardTitle>
                                <CardDescription className="mt-1 text-xs">Seçilen dönemde üretim ve net OK miktarlarının günlük gelişimi</CardDescription>
                            </div>
                            <Badge variant="outline" className="border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-600">
                                {dailyTrend.length} gün
                            </Badge>
                        </CardHeader>
                        <CardContent className="px-3 pb-2 pt-5 sm:px-5">
                            <ResponsiveContainer width="100%" height={280}>
                                <AreaChart data={dailyTrend} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="productionGradient" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25}/>
                                            <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                                        </linearGradient>
                                        <linearGradient id="okGradient" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.2}/>
                                            <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid stroke="#e2e8f0" strokeDasharray="4 4" vertical={false} />
                                    <XAxis dataKey="shortDate" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} minTickGap={26} />
                                    <YAxis axisLine={false} tickLine={false} width={58} tickFormatter={formatCompactNumber} tick={{ fill: '#64748b', fontSize: 11 }} />
                                    <Tooltip
                                        formatter={(value: number) => value.toLocaleString('tr-TR')}
                                        labelFormatter={(_, payload) => payload?.[0]?.payload?.date || ''}
                                        contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0', boxShadow: '0 8px 24px rgba(15,23,42,.08)' }}
                                    />
                                    <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                                    <Area type="monotone" dataKey="production" name="Üretim" stroke="#4f46e5" strokeWidth={2.5} fill="url(#productionGradient)" activeDot={{ r: 5 }} />
                                    <Area type="monotone" dataKey="ok" name="Net OK" stroke="#10b981" strokeWidth={2.5} fill="url(#okGradient)" activeDot={{ r: 5 }} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </CardContent>
                    </Card>

                    <div className="grid gap-4 xl:grid-cols-[minmax(330px,0.8fr)_minmax(0,1.2fr)]">
                        <Card className="min-w-0 overflow-hidden border-slate-200 shadow-sm">
                            <CardHeader className="border-b bg-white px-5 py-4">
                                <CardTitle className="flex items-center gap-2 text-sm font-bold text-slate-900">
                                    <PieChartIcon className="h-4 w-4 text-indigo-600" /> Kalite Dağılımı
                                </CardTitle>
                                <CardDescription className="mt-1 text-xs">Net OK ve hurda miktarlarının kalite toplamındaki payı</CardDescription>
                            </CardHeader>
                            <CardContent className="p-5">
                                {qualityMix.length > 0 ? (
                                    <div className="grid items-center gap-4 sm:grid-cols-[minmax(190px,1fr)_minmax(150px,0.7fr)] xl:grid-cols-1 2xl:grid-cols-[minmax(190px,1fr)_minmax(150px,0.7fr)]">
                                        <div className="relative h-[230px]">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <PieChart>
                                                    <Pie data={qualityMix} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={67} outerRadius={94} paddingAngle={4} cornerRadius={7} stroke="none">
                                                        {qualityMix.map(item => <Cell key={item.name} fill={item.color} />)}
                                                    </Pie>
                                                    <Tooltip formatter={(value: number) => value.toLocaleString('tr-TR')} contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0' }} />
                                                </PieChart>
                                            </ResponsiveContainer>
                                            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                                                <span className="text-2xl font-black tabular-nums text-slate-900">%{qualityOkRate.toFixed(1).replace('.', ',')}</span>
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Kalite</span>
                                            </div>
                                        </div>
                                        <div className="space-y-3">
                                            {qualityMix.map(item => {
                                                const percent = qualityTotal > 0 ? (item.value / qualityTotal) * 100 : 0;
                                                return (
                                                    <div key={item.name} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                                                        <div className="flex items-center justify-between gap-3">
                                                            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                                                                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                                                                {item.name}
                                                            </div>
                                                            <span className="text-xs font-bold tabular-nums text-slate-900">%{percent.toFixed(2).replace('.', ',')}</span>
                                                        </div>
                                                        <p className="mt-2 text-lg font-black tabular-nums text-slate-900">{item.value.toLocaleString('tr-TR')}</p>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex h-[280px] items-center justify-center text-sm text-slate-400">Grafik için veri yok.</div>
                                )}
                            </CardContent>
                        </Card>
                        <Card className="min-w-0 overflow-hidden border-slate-200 shadow-sm">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b bg-white px-5 py-4">
                                <div>
                                    <CardTitle className="flex items-center gap-2 text-sm font-bold text-slate-900">
                                        <BarChart3 className="h-4 w-4 text-indigo-600" /> Makine Performansı
                                    </CardTitle>
                                    <CardDescription className="mt-1 text-xs">Üretim miktarı en yüksek ilk 10 makinenin karşılaştırması</CardDescription>
                                </div>
                                <Badge variant="outline" className="border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-600">İlk 10</Badge>
                            </CardHeader>
                            <CardContent className="px-3 pb-3 pt-5 sm:px-5">
                                {machineBreakdown.length > 0 ? (
                                    <ResponsiveContainer width="100%" height={320}>
                                        <BarChart data={machineBreakdown} layout="vertical" margin={{ left: 8, right: 18, top: 4, bottom: 4 }} barGap={3}>
                                            <CartesianGrid stroke="#e2e8f0" strokeDasharray="4 4" horizontal={false} />
                                            <XAxis type="number" axisLine={false} tickLine={false} tickFormatter={formatCompactNumber} tick={{ fill: '#64748b', fontSize: 10 }} />
                                            <YAxis type="category" dataKey="name" width={145} axisLine={false} tickLine={false} tick={{ fill: '#334155', fontSize: 10, fontWeight: 600 }} />
                                            <Tooltip formatter={(value: number) => value.toLocaleString('tr-TR')} contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0', boxShadow: '0 8px 24px rgba(15,23,42,.08)' }} />
                                            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                                            <Bar dataKey="production" name="Üretim" fill="#4f46e5" radius={[0, 5, 5, 0]} maxBarSize={14} />
                                            <Bar dataKey="ok" name="Net OK" fill="#10b981" radius={[0, 5, 5, 0]} maxBarSize={14} />
                                            <Bar dataKey="scrap" name="Hurda" fill="#f43f5e" radius={[0, 5, 5, 0]} maxBarSize={14} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="flex h-[320px] items-center justify-center text-sm text-slate-400">Grafik için veri yok.</div>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </div>
            )}

            {/* Dynamic Grid Table */}
            {isLoading ? (
                 <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin text-slate-800" /></div>
            ) : wasReportGenerated ? (
                displayData.length > 0 || fullReportData.length > 0 ? (
                    <Card className="w-full min-w-0 max-w-full overflow-hidden border-slate-200 shadow-md shadow-slate-100/70">
                        <CardHeader className="border-b bg-gradient-to-r from-slate-50 to-white px-5 py-4">
                            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                <div className="flex items-start gap-3">
                                    <div className="rounded-xl bg-slate-900 p-2.5 text-white shadow-sm">
                                        <TableProperties className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <CardTitle className="text-base font-bold text-slate-900">Rapor Sonuçları</CardTitle>
                                        <CardDescription className="mt-1 text-xs">Makine grupları, kalite metrikleri ve vardiya sonuçları tek görünümde</CardDescription>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant="outline" className="h-8 border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-600">
                                        {displayData.length}/{fullReportData.length} satır
                                    </Badge>
                                    {(tarihFilter.size > 0 || vardiyaFilter.size > 0) && (
                                        <Button variant="outline" size="sm" className="h-8 border-amber-200 bg-amber-50 px-3 text-[11px] text-amber-700 hover:bg-amber-100" onClick={() => { setTarihFilter(new Set()); setVardiyaFilter(new Set()); }}>
                                            <X className="mr-1.5 h-3.5 w-3.5" /> Filtreleri Temizle
                                        </Button>
                                    )}
                                    <Button variant="outline" size="sm" className="h-8 border-slate-200 bg-white px-3 text-[11px]" onClick={() => setConfigOpen(true)}>
                                        <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5 text-indigo-600" /> Sütunları Düzenle
                                    </Button>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="p-0 overflow-hidden">
                            <div className="flex items-center gap-2 border-b bg-indigo-50/50 px-5 py-2 text-[11px] text-indigo-700">
                                <Info className="h-3.5 w-3.5 shrink-0" />
                                <span>Başlığa tıklayarak sıralayın; tarih ve vardiya filtrelerini başlıktaki filtre simgesinden yönetin. Geniş raporlarda tabloyu yatay kaydırabilirsiniz.</span>
                            </div>
                            <div className="relative max-h-[70vh] overflow-auto bg-white">
                            <table className="min-w-max w-full border-separate border-spacing-0 text-xs">
                                <thead className="sticky top-0 z-40 shadow-[0_2px_8px_rgba(15,23,42,0.08)]">
                                    {/* Layer 1: Machine / Group Spanning Headers */}
                                    <tr className="bg-slate-900 text-[10px] font-bold uppercase tracking-wider text-white">
                                        {baseCols.length > 0 && (
                                            <th 
                                                colSpan={baseCols.length} 
                                                className="sticky left-0 z-50 border-r border-slate-700 bg-slate-900 px-4 py-2.5 text-left"
                                            >
                                                Tarih ve Vardiya
                                            </th>
                                        )}
                                        {machineGroups.map((g, gIdx) => (
                                            <th 
                                                key={g.machineName} 
                                                colSpan={g.cols.length} 
                                                className={cn(
                                                    "whitespace-nowrap border-r border-slate-700 px-4 py-2.5 text-center",
                                                    gIdx % 2 === 0 ? "bg-slate-900" : "bg-slate-800"
                                                )}
                                            >
                                                {g.shortName}
                                            </th>
                                        ))}
                                    </tr>
                                    {/* Layer 2: Metric Names with sort + filter */}
                                    <tr className="bg-white text-[10px] font-bold text-slate-700">
                                        {baseCols.map((col, idx) => {
                                            // Calculate proper left offset for sticky columns
                                            const leftOffset = idx === 0 ? 0 : 112;
                                            const isFilterable = col.id === 'tarih' || col.id === 'vardiya';
                                            const filterSet = col.id === 'tarih' ? tarihFilter : vardiyaFilter;
                                            const hasActiveFilter = filterSet.size > 0;
                                            return (
                                                <th 
                                                    key={col.id} 
                                                    className={cn(
                                                        "relative sticky z-30 whitespace-nowrap border-b px-3 py-3 text-left select-none",
                                                        "bg-slate-50",
                                                        idx === baseCols.length - 1 ? "border-r-2 border-slate-300" : "border-r border-slate-200"
                                                    )}
                                                    style={{ left: `${leftOffset}px`, minWidth: col.id === 'tarih' ? '112px' : '96px' }}
                                                >
                                                    <div className="flex items-center gap-1.5">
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
                                            const theme = metricTheme(col.id);
                                            return (
                                                <th 
                                                    key={col.id} 
                                                    className={cn(
                                                        "min-w-[112px] cursor-pointer select-none whitespace-nowrap border-b px-3 py-3 text-center transition-colors hover:brightness-95",
                                                        theme.header,
                                                        colIdx === g.cols.length - 1 && gIdx < machineGroups.length - 1 
                                                            ? "border-r-2 border-slate-300" 
                                                            : "border-r border-slate-200"
                                                    )}
                                                    onClick={() => handleSort(col.id)}
                                                >
                                                    <div className="flex items-center justify-center gap-1">
                                                        {theme.label}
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
                                        <tr className="bg-slate-100 font-bold text-slate-800">
                                            {baseCols.map((col, idx) => {
                                                const leftOffset = idx === 0 ? 0 : 112;
                                                return (
                                                    <td 
                                                        key={`total-${col.id}`} 
                                                        className={cn(
                                                            "sticky z-20 border-b border-slate-200 bg-slate-100 px-3 py-3 text-left font-extrabold",
                                                            idx === baseCols.length - 1 ? "border-r-2 border-r-slate-300" : "border-r border-r-slate-200"
                                                        )}
                                                        style={{ left: `${leftOffset}px`, minWidth: col.id === 'tarih' ? '112px' : '96px' }}
                                                    >
                                                        {idx === 0 ? (
                                                            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-900">
                                                                <Activity className="h-3.5 w-3.5 text-indigo-600" /> TOPLAM
                                                            </span>
                                                        ) : ''}
                                                    </td>
                                                );
                                            })}
                                            {machineGroups.map((g, gIdx) => g.cols.map((col, colIdx) => {
                                                const isHata = col.id.includes('HataOrani');
                                                const totalValue = reportTotals?.[col.id] || 0;
                                                const theme = metricTheme(col.id);
                                                return (
                                                    <td 
                                                        key={`total-${col.id}`} 
                                                        className={cn(
                                                            "border-b border-slate-200 px-3 py-3 text-right font-extrabold tabular-nums",
                                                            theme.total,
                                                            colIdx === g.cols.length - 1 && gIdx < machineGroups.length - 1
                                                                ? "border-r-2 border-r-slate-300"
                                                                : "border-r border-r-slate-200"
                                                        )}
                                                    >
                                                        {isHata
                                                            ? `%${totalValue.toFixed(2).replace('.', ',')}`
                                                            : (totalValue > 0 ? totalValue.toLocaleString('tr-TR') : '—')}
                                                    </td>
                                                );
                                            }))}
                                        </tr>
                                    )}
                                    {/* Data Rows */}
                                    {displayData.map((row, idx) => (
                                        <tr key={idx} className="group transition-colors hover:bg-indigo-50/40">
                                            {baseCols.map((col, colIdx) => {
                                                const leftOffset = colIdx === 0 ? 0 : 112;
                                                return (
                                                    <td 
                                                        key={`${col.id}-${idx}`} 
                                                        className={cn(
                                                            "sticky z-10 border-b border-slate-100 px-3 py-3 text-left font-semibold text-slate-700 group-hover:bg-indigo-50",
                                                            idx % 2 === 0 ? "bg-white" : "bg-slate-50",
                                                            colIdx === baseCols.length - 1 ? "border-r-2 border-slate-200" : "border-r border-slate-100"
                                                        )}
                                                        style={{ left: `${leftOffset}px`, minWidth: col.id === 'tarih' ? '112px' : '96px' }}
                                                    >
                                                        {col.id === 'vardiya' ? (
                                                            <Badge variant="outline" className="border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                                                {row[col.id] || '—'}
                                                            </Badge>
                                                        ) : (row[col.id] || '—')}
                                                    </td>
                                                );
                                            })}
                                            {machineGroups.map((g, gIdx) => g.cols.map((col, colIdx) => {
                                                const cellValue = row[col.id];
                                                let displayValue = '-';
                                                const theme = metricTheme(col.id);
                                                let cellColor = theme.cell;
                                                if (typeof cellValue === 'number') {
                                                    if (col.id.includes('HataOrani')) {
                                                        displayValue = `${cellValue.toFixed(1).replace('.', ',')}%`;
                                                        if (cellValue > 5) cellColor = 'text-rose-700 font-bold';
                                                        else if (cellValue > 2) cellColor = 'text-amber-700 font-bold';
                                                        else if (cellValue > 0) cellColor = 'text-emerald-700 font-semibold';
                                                    } else {
                                                        displayValue = cellValue !== 0 ? cellValue.toLocaleString('tr-TR') : '-';
                                                    }
                                                }
                                                return (
                                                    <td 
                                                        key={`${col.id}-${idx}`} 
                                                        className={cn(
                                                            "border-b border-slate-100 px-3 py-3 text-right font-medium tabular-nums",
                                                            cellColor,
                                                            colIdx === g.cols.length - 1 && gIdx < machineGroups.length - 1 
                                                                ? "border-r-2 border-slate-200" 
                                                                : "border-r border-slate-100"
                                                        )}
                                                    >
                                                        {col.id.includes('HataOrani') && cellValue > 0 ? (
                                                            <span className={cn(
                                                                "inline-flex min-w-[58px] justify-center rounded-full px-2 py-1 text-[10px]",
                                                                cellValue > 5 ? "bg-rose-100" : cellValue > 2 ? "bg-amber-100" : "bg-emerald-100"
                                                            )}>
                                                                {displayValue}
                                                            </span>
                                                        ) : displayValue}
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
                            </div>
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
                        <div className="mb-2 flex items-center justify-between gap-2">
                            <h4 className="font-semibold text-slate-700 text-xs">
                                {selectedDepartment === 'all' && !showAllColumnOptions ? 'Kişisel Sütunlarınız' : 'Bölümler ve Sütunlar'}
                            </h4>
                            {selectedDepartment === 'all' && (
                                <Button variant="ghost" size="sm" className="h-7 px-2 text-[10px] text-indigo-600" onClick={() => setShowAllColumnOptions(prev => !prev)}>
                                    {showAllColumnOptions ? 'Kişisel görünümü göster' : 'Yeni sütun ekle'}
                                </Button>
                            )}
                        </div>
                        <div className="flex-1 overflow-y-auto pr-2 border rounded-md p-3.5 bg-slate-50 space-y-5 custom-scrollbar">
                            {columnSelectionGroups.map(({ departmentName, machines: departmentMachines }) => (
                                <div key={departmentName} className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm space-y-3">
                                    <h5 className="font-bold text-xs text-indigo-700 border-b pb-1.5">{departmentName}</h5>
                                    <div className="space-y-4">
                                        {departmentMachines.map(m => (
                                            <div key={m.id} className="space-y-1.5 bg-slate-50/50 p-2.5 rounded border border-slate-100">
                                                <div className="text-xs font-bold text-slate-800">{m.name}</div>
                                                <div className="grid grid-cols-2 gap-2 pt-1 pl-1">
                                                    {allPossibleColumns.filter(c => c.id.startsWith(`${m.name}__`) && (selectedDepartment !== 'all' || showAllColumnOptions || visibleColumns.some(visibleColumn => visibleColumn.id === c.id))).map(col => {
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
                            {columnSelectionGroups.length === 0 && (
                                <div className="flex h-full min-h-32 items-center justify-center rounded-md border border-dashed bg-white p-4 text-center text-xs text-slate-500">
                                    Bu kullanıcının henüz makine sütunu seçimi yok. Yeni sütun eklemek için yukarıdaki seçeneği kullanın.
                                </div>
                            )}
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
                data={displayData}
                reportTitle={reportTitle}
                totals={reportTotals}
                machineGroups={machineGroups}
                baseCols={baseCols}
            />
        </PrintDialog>
        </>
    );
}
