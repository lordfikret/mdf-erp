"use client"

import * as React from "react"
import { useStore, type ProductionEntry } from "@/lib/store"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { productionPercent, productionScopeEntries, productionMachineSummary, productionDepartmentSummary, sortProductionEntryRows } from "@/lib/production-report-view"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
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
  Calendar as CalendarIcon, 
  Search, 
  X, 
  Download, 
  FileType,
  Printer,
  FileSpreadsheet,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  PieChart as PieChartIcon,
  TableProperties,
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format, startOfWeek, startOfMonth, endOfMonth, subDays } from "date-fns"
import { tr } from "date-fns/locale"
import { type DateRange } from "react-day-picker"
import { cn, parseTurkishDate } from "@/lib/utils"
import _ from "lodash"
import * as XLSX from "xlsx"
import { renderToStaticMarkup } from "react-dom/server"
import { calculateGoodProduction, calculateProductionEntryTotals } from "@/lib/production-calculations"
import {
  Bar, BarChart, CartesianGrid, XAxis, YAxis,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts"

type Column = {
  id: string
  label: string
  type: 'column'
}

const entryColumns: Column[] = ["Tarih / Saat", "Vardiya", "İş Emri", "Bölüm", "Makine", "Operatör", "Üretim", "Hurda", "OK", "Hata %"].map(label => ({ id: label, label, type: "column" }));

const ProductionEntryList = ({ rows, sortColumn, sortDirection, onSort }: {
    rows: Record<string, any>[]; sortColumn: string; sortDirection: "asc" | "desc"; onSort: (column: string) => void;
}) => {
    const [page, setPage] = React.useState(0);
    React.useEffect(() => setPage(0), [rows]);
    const lastPage = Math.max(0, Math.ceil(rows.length / 100) - 1);
    const currentPage = Math.min(page, lastPage);
    return <><div className="max-h-[65vh] overflow-auto">
        <table className="w-full border-separate border-spacing-0 text-sm [&_th]:text-center">
            <thead className="sticky top-0 z-20 bg-slate-900 text-white"><tr>{entryColumns.map((col, index) =>
                <th key={col.id} aria-sort={sortColumn === col.id ? sortDirection === "asc" ? "ascending" : "descending" : "none"}
                    className={cn("whitespace-nowrap border-r border-slate-700 px-2 py-2", index === 0 && "sticky left-0 z-30 bg-slate-900")}>
                    <button type="button" onClick={() => onSort(col.id)} className="flex w-full items-center justify-center gap-1.5 rounded py-1 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                        {col.label}{sortColumn === col.id ? sortDirection === "asc" ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUpDown className="h-3 w-3 opacity-50" />}
                    </button>
                </th>)}</tr></thead>
            <tbody>{rows.slice(currentPage * 100, (currentPage + 1) * 100).map(row =>
                <tr key={row.id} className="group odd:bg-white even:bg-slate-50 hover:bg-indigo-50 transition-colors">{entryColumns.map((col, index) =>
                    <td key={col.id} className={cn("whitespace-nowrap border-b border-slate-200 px-3 py-2 tabular-nums",
                        index === 0 && "sticky left-0 z-10 bg-inherit font-medium group-hover:bg-indigo-50",
                        ["Üretim", "Hurda", "OK", "Hata %"].includes(col.id) ? "text-right font-semibold" : "text-center",
                        col.id === "OK" && "text-emerald-700", col.id === "Hurda" && "text-rose-700")}>
                        {col.id === "Vardiya" ? <Badge variant="outline" className="bg-white">{row[col.id]}</Badge> :
                            col.id === "Hata %" ? <span className={cn("rounded-md px-2 py-1", row._errorRate > 0 ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700")}>{row[col.id]}</span> :
                            typeof row[col.id] === "number" ? row[col.id].toLocaleString("tr-TR") : row[col.id] || "—"}
                    </td>)}</tr>)}
                {!rows.length && <tr><td colSpan={entryColumns.length} className="py-12 text-center text-muted-foreground">Eşleşen giriş bulunamadı.</td></tr>}
            </tbody>
        </table>
    </div><div className="flex flex-wrap items-center justify-between gap-2 border-t bg-slate-50 px-3 py-2 text-xs">
        <span>{rows.length ? currentPage * 100 + 1 : 0}–{Math.min((currentPage + 1) * 100, rows.length)} / {rows.length.toLocaleString("tr-TR")} kayıt</span>
        <div className="flex items-center gap-2"><Button size="sm" variant="outline" disabled={!currentPage} onClick={() => setPage(value => value - 1)}>Önceki</Button>
        <span>{currentPage + 1} / {lastPage + 1}</span><Button size="sm" variant="outline" disabled={currentPage >= lastPage} onClick={() => setPage(value => value + 1)}>Sonraki</Button></div>
    </div></>;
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
                                return <td key={`total-${col.id}`} className="border border-black p-1 text-right font-bold">{totalValue.toFixed(2).replace('.', ',')}%</td>;
                            }
                            const totalValue = totals?.[col.id] || 0;
                            return <td key={`total-${col.id}`} className="border border-black p-1 text-right font-bold">{totalValue > 0 ? totalValue.toLocaleString('tr-TR') : '-'}</td>
                        }))}
                    </tr>
                )}
                {data.map((row, index) => (
                    <tr key={index} className="border-b border-black">
                        {baseCols.map(col => (
                            <td key={`${col.id}-${index}`} className="border border-black p-1 text-center">{row[col.id] ?? '-'}</td>
                        ))}
                        {machineGroups.map(g => g.cols.map((col: Column) => {
                            const cellValue = row[col.id];
                            let displayValue = '-';
                            if (typeof cellValue === 'number') {
                                if (col.id.includes('HataOrani')) {
                                    displayValue = `${cellValue.toFixed(2).replace('.', ',')}%`;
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
    const { machines, fetchMachines, fetchAndSetProductionEntries, workOrders, fetchWorkOrders, hasPermission } = useStore();
    const { toast } = useToast();

    const [isLoading, setIsLoading] = React.useState(false);
    const [wasReportGenerated, setWasReportGenerated] = React.useState(false);
    const [dateRange, setDateRange] = React.useState<DateRange | undefined>({
        from: subDays(new Date(), 30),
        to: new Date()
    });
    const [reportEntries, setReportEntries] = React.useState<ProductionEntry[]>([]);
    const [selectedWorkOrder, setSelectedWorkOrder] = React.useState("all");
    const [workOrderSearch, setWorkOrderSearch] = React.useState("");
    const [qualityMachine, setQualityMachine] = React.useState("");
    const requestLock = React.useRef(false);
    const [selectedDepartment, setSelectedDepartment] = React.useState("all");
    const [fullReportData, setFullReportData] = React.useState<any[]>([]);
    
    const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);

    const [sortColumn, setSortColumn] = React.useState("Tarih / Saat");
    const [sortDirection, setSortDirection] = React.useState<"asc" | "desc">("desc");
    const [entrySearch, setEntrySearch] = React.useState("");
    const [entryDate, setEntryDate] = React.useState("all");
    const [entryShift, setEntryShift] = React.useState("all");
    const [entryMachine, setEntryMachine] = React.useState("all");
    const clearEntryFilters = () => { setEntrySearch(""); setEntryDate("all"); setEntryShift("all"); setEntryMachine("all"); };

    const orderedDepartmentNames = React.useMemo(() => {
        return [...new Set(machines.map(machine => machine.department).filter(Boolean))]
            .sort((a, b) => a.localeCompare(b, "tr", { sensitivity: "base" }));
    }, [machines]);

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

    const resetReport = () => { setWasReportGenerated(false); setReportEntries([]); setFullReportData([]); clearEntryFilters(); };
    const matchingWorkOrders = workOrders.filter(order => (order.id_custom + " " + order.description).toLocaleLowerCase("tr").includes(workOrderSearch.toLocaleLowerCase("tr")));
    const scopedEntries = React.useMemo(() => productionScopeEntries(reportEntries, selectedDepartment), [reportEntries, selectedDepartment]);
    const entryDateOf = (entry: ProductionEntry) => parseTurkishDate(entry.timestamp)?.toLocaleDateString("tr-TR") || entry.timestamp.split(" ")[0];
    const uniqueTarihler = [...new Set(scopedEntries.map(entryDateOf))].sort((a, b) => (parseTurkishDate(b)?.getTime() || 0) - (parseTurkishDate(a)?.getTime() || 0));
    const uniqueVardiyalar = [...new Set(scopedEntries.map(entry => String(entry.metrics.Vardiya || "Bilinmiyor")))].sort((a, b) => a.localeCompare(b, "tr"));
    const uniqueMachines = [...new Set(scopedEntries.map(entry => entry.machine))].sort((a, b) => a.localeCompare(b, "tr"));
    const productionEntries = React.useMemo(() => scopedEntries.filter(entry => {
        const order = workOrders.find(order => order.id === entry.workOrderId);
        const searchText = [entry.timestamp, entry.machine, entry.department, entry.operator, order?.id_custom, entry.workOrderId].join(" ").toLocaleLowerCase("tr");
        return (entryDate === "all" || entryDateOf(entry) === entryDate)
            && (entryShift === "all" || String(entry.metrics.Vardiya || "Bilinmiyor") === entryShift)
            && (entryMachine === "all" || entry.machine === entryMachine)
            && searchText.includes(entrySearch.trim().toLocaleLowerCase("tr"));
    }), [scopedEntries, entryDate, entryShift, entryMachine, entrySearch, workOrders]);

    const canExportReports = hasPermission('export_reports');

    React.useEffect(() => {
        fetchMachines();
        fetchWorkOrders();
    }, [fetchMachines, fetchWorkOrders]);

    // Query data
    const handleGenerateReport = async () => {
        if (requestLock.current) return;
        if (selectedWorkOrder === "all" && (!dateRange || !dateRange.from)) {
            toast({ title: "Hata", description: "Lütfen bir tarih aralığı seçin.", variant: "destructive" });
            return;
        }
        requestLock.current = true;
        setIsLoading(true);
        resetReport();

        try {
            const entries = await fetchAndSetProductionEntries({
                date: selectedWorkOrder === "all" ? dateRange : undefined,
                selectedCategory: 'all',
                selectedHat: 'all',
                selectedDepartment: "all",
                selectedMachine: 'all',
                selectedWorkOrder
            });
            if (!entries) throw new Error('Üretim verileri yüklenemedi');
            setReportEntries(entries);
            setWasReportGenerated(true);
        } catch (error) {
            toast({ title: "Hata", description: "Veriler yüklenirken hata oluştu.", variant: "destructive" });
        } finally {
            requestLock.current = false;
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
                row[`${m.name}__BKalite`] = _.sumBy(entryTotals, totals => totals.bQuality);
                row[`${m.name}__IkincilUretim`] = _.sumBy(entryTotals, totals => totals.secondaryProduction);
                const kurtarilan = _.sumBy(entryTotals, totals => totals.salvaged + totals.tertiarySalvaged);
                row[`${m.name}__OK`] = _.sumBy(machineEntries, entry => calculateGoodProduction(m, entry));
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

    const displayData = fullReportData;
    const handleSort = (column: string) => {
        setSortDirection(sortColumn === column && sortDirection === "asc" ? "desc" : "asc");
        setSortColumn(column);
    };

    const machineSummary = React.useMemo(() => productionMachineSummary(reportMachines, displayData), [reportMachines, displayData]);
    const departmentSummary = React.useMemo(() => productionDepartmentSummary(machineSummary), [machineSummary]);
    const reportSummary = machineSummary.find(machine => machine.name === qualityMachine) || machineSummary[0] || { name: "", production: 0, scrap: 0, bQuality: 0, ok: 0 };
    const qualityMix = React.useMemo(() => [
        { name: 'OK Ürün', value: reportSummary.ok, color: '#10b981' },
        { name: 'Hurda', value: reportSummary.scrap, color: '#ef4444' },
        { name: 'B Kalite', value: reportSummary.bQuality, color: '#f59e0b' },
    ].filter(item => item.value > 0), [reportSummary]);

    const qualityTotal = reportSummary.ok + reportSummary.scrap + reportSummary.bQuality;
    const qualityOkRate = qualityTotal > 0 ? (reportSummary.ok / qualityTotal) * 100 : 0;
    // Prepare table grouping & columns structure
    const departmentChart = machineSummary.map(machine => ({ name: machine.name, Üretim: machine.production, 'B Kalite': machine.bQuality, Hurda: machine.scrap }));
    const rawRows = React.useMemo(() => sortProductionEntryRows(productionEntries.map(entry => {
        const machine = machines.find(item => item.name === entry.machine);
        const totals = calculateProductionEntryTotals(machine, entry);
        const errorRate = totals ? (totals.production > 0 ? totals.scrap / totals.production * 100 : 0) : null;
        return {
            id: entry.id, _timestamp: parseTurkishDate(entry.timestamp)?.getTime() || 0, _errorRate: errorRate,
            "Tarih / Saat": entry.timestamp, Vardiya: entry.metrics.Vardiya || "Bilinmiyor",
            "İş Emri": workOrders.find(order => order.id === entry.workOrderId)?.id_custom || entry.workOrderId || "—",
            Bölüm: entry.department, Makine: entry.machine, Operatör: entry.operator,
            Üretim: totals?.production ?? "—", Hurda: totals?.scrap ?? "—",
            "B Kalite": totals.bQuality, "İkincil Üretim": totals.secondaryProduction,
            OK: calculateGoodProduction(machine, entry),
            "Hata %": errorRate !== null ? productionPercent(errorRate) : "—",
        };
    }), sortColumn, sortDirection), [productionEntries, machines, workOrders, sortColumn, sortDirection]);

    // Export to Excel
    const handleExportExcel = () => {
        if (!canExportReports) {
            toast({ title: "Yetkisiz İşlem", description: "Raporları dışa aktarma yetkiniz bulunmamaktadır.", variant: "destructive" });
            return;
        }
        if (rawRows.length === 0) {
            toast({ title: "Hata", description: "Dışa aktarılacak veri bulunamadı." });
            return;
        }

        const workbook = XLSX.utils.book_new();
        const sheet = XLSX.utils.aoa_to_sheet([entryColumns.map(col => col.label), ...rawRows.map(row => entryColumns.map(col => row[col.id as keyof typeof row]))]);
        sheet["!cols"] = entryColumns.map(col => ({ wch: ["Tarih / Saat", "Makine", "Operatör"].includes(col.id) ? 26 : 18 }));
        sheet["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rawRows.length, c: entryColumns.length - 1 } }) };
        XLSX.utils.book_append_sheet(workbook, sheet, "Üretim Girişleri");
        XLSX.writeFile(workbook, "Uretim_Girisleri.xlsx");
    };

    const reportTitle = selectedWorkOrder !== "all" ? `İş Emri ${workOrders.find(order => order.id === selectedWorkOrder)?.id_custom || selectedWorkOrder} · Tüm tarihler${selectedDepartment !== "all" ? " · " + selectedDepartment : ""}` : dateRange?.from ? `${dateRange.to ? `${format(dateRange.from, "dd/MM/yyyy")} - ${format(dateRange.to, "dd/MM/yyyy")}` : format(dateRange.from, "dd/MM/yyyy")}${selectedDepartment !== 'all' ? ` · ${selectedDepartment}` : ''}` : "";

    const setQuickDateRange = (range: 'today' | 'yesterday' | 'this_week' | 'this_month') => {
        resetReport();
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
        clearEntryFilters();
    };

    if (!hasPermission('view_detailed_reports')) {
        return <div className="p-8 text-center">Bu sayfayı görüntülemek için yetkiniz bulunmamaktadır.</div>;
    }

    return (
        <>
        <div className="flex min-w-0 max-w-full flex-col gap-4 overflow-hidden">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-extrabold tracking-tight">Üretim Adetleri</h1>

                </div>
                <Badge variant="outline" className="w-fit px-3 py-1.5 text-xs font-semibold text-slate-600">
                    {selectedDepartment === 'all' ? 'Tüm Bölümler' : selectedDepartment}
                </Badge>
            </div>

            {/* Date Filters Card */}
            <Card className="min-w-0 border-slate-200/80 shadow-sm">
                <CardHeader className="py-4 border-b bg-slate-50/70">
                    <CardTitle className="text-base font-bold text-slate-800">Rapor Kontrolleri</CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.75fr)]">
                        <div className="space-y-4">
                            <div className="space-y-2"><Label>İş Emri</Label><Select value={selectedWorkOrder} disabled={isLoading} onValueChange={value => { setSelectedWorkOrder(value); resetReport(); }}><SelectTrigger className="h-10"><SelectValue placeholder="İş emri seçin" /></SelectTrigger><SelectContent><div className="p-2"><Input aria-label="İş emri ara" placeholder="İş emri ara…" value={workOrderSearch} onChange={event => setWorkOrderSearch(event.target.value)} onKeyDown={event => event.stopPropagation()} /></div><SelectItem value="all">Tüm iş emirleri · Tarih aralığı</SelectItem>{matchingWorkOrders.map(order => <SelectItem key={order.id} value={order.id}>{order.id_custom} · {order.description}</SelectItem>)}</SelectContent></Select></div>
                            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                                <div className="space-y-2">
                                    <Label className="text-xs font-semibold text-slate-600">Tarih Aralığı</Label>
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <Button id="date" disabled={selectedWorkOrder !== "all" || isLoading} variant="outline" className={cn("h-10 w-full justify-start text-left font-normal bg-background border-slate-300", !dateRange && "text-muted-foreground")}>
                                                <CalendarIcon className="mr-2 h-4 w-4 text-slate-500" />
                                                {selectedWorkOrder !== "all" ? "Tüm tarihler" : dateRange?.from ? (dateRange.to ? <>{format(dateRange.from, "d MMM, yyyy", { locale: tr })} - {format(dateRange.to, "d MMM, yyyy", { locale: tr })}</> : format(dateRange.from, "d MMM, yyyy", { locale: tr })) : <span>Tarih aralığı seçin</span>}
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start">
                                            <Calendar initialFocus mode="range" defaultMonth={dateRange?.from} selected={dateRange} onSelect={value => { setDateRange(value); resetReport(); }} numberOfMonths={2} locale={tr}/>
                                        </PopoverContent>
                                    </Popover>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-semibold text-slate-600">Bölüm</Label>
                                    <Select value={selectedDepartment} disabled={isLoading} onValueChange={handleDepartmentChange}>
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

                            <div className={cn("flex flex-wrap items-center gap-1.5", selectedWorkOrder !== "all" && "hidden")}>
                                <span className="mr-1 text-[11px] font-semibold text-slate-500">Hızlı tarih:</span>
                                <Button disabled={isLoading} variant="ghost" size="sm" className="h-7 px-2.5 text-xs" onClick={() => setQuickDateRange('today')}>Bugün</Button>
                                <Button disabled={isLoading} variant="ghost" size="sm" className="h-7 px-2.5 text-xs" onClick={() => setQuickDateRange('yesterday')}>Dün</Button>
                                <Button disabled={isLoading} variant="ghost" size="sm" className="h-7 px-2.5 text-xs" onClick={() => setQuickDateRange('this_week')}>Bu Hafta</Button>
                                <Button disabled={isLoading} variant="ghost" size="sm" className="h-7 px-2.5 text-xs" onClick={() => setQuickDateRange('this_month')}>Bu Ay</Button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                                <p className="mr-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">Rapor İşlemleri</p>
                                <Button onClick={handleExportExcel} variant="outline" size="sm" className="h-8" disabled={!canExportReports || rawRows.length === 0}>
                                    <FileSpreadsheet className="mr-1.5 h-4 w-4 text-green-600" /> Excel'e Aktar
                                </Button>
                                <Button variant="outline" size="sm" className="h-8" onClick={() => setIsPrintDialogOpen(true)} disabled={!canExportReports || rawRows.length === 0}>
                                    <FileType className="mr-1.5 h-4 w-4 text-rose-600" /> PDF / Yazdır
                                </Button>
                            </div>
                        </div>

                        <div className="flex min-h-[120px] flex-col justify-center rounded-lg border border-indigo-100 bg-indigo-50/40 p-5">
                            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Seçili rapor kapsamı</p>
                            <h3 className="mt-2 text-xl font-bold text-slate-800">{selectedDepartment === 'all' ? 'Tüm Bölümler' : selectedDepartment}</h3>
                            <p className="mt-2 max-w-2xl text-sm text-slate-500">{reportMachines.length} makine · {dateRange?.from ? reportTitle : 'Tarih aralığı seçilmedi'}</p>

                        </div>
                    </div>
                </CardContent>
            </Card>

            {wasReportGenerated && machineSummary.length > 0 && <Card className="overflow-hidden">
                <CardHeader className="flex-row items-center justify-between gap-3 py-3"><CardTitle className="text-base">Makine Üretim Adetleri</CardTitle><span className="text-sm font-semibold text-amber-700">B Kalite: {machineSummary.reduce((sum, machine) => sum + machine.bQuality, 0).toLocaleString('tr-TR')} adet</span></CardHeader>
                <CardContent className="p-0"><div className="overflow-x-auto">
                    <table className="w-full text-sm"><thead className="bg-slate-900 text-white"><tr><th className="px-3 py-2 text-center">Makine</th>{["Üretim", "OK", "Hurda", "B Kalite", "İkincil Üretim", "Hata %"].map(label => <th key={label} className="px-3 py-2 text-center">{label}</th>)}</tr></thead>
                        <tbody>{departmentSummary.map(group => <React.Fragment key={group.name}>
                            <tr className="bg-slate-50"><th colSpan={7} className="px-3 py-2 text-left text-sm">{group.name}</th></tr>
                            {machineSummary.filter(machine => machine.department === group.name).map(machine => <tr key={machine.name} className="border-b hover:bg-indigo-50/50">
                                <td className="px-3 py-1.5 font-medium">{machine.name}</td>
                                {[machine.production, machine.ok, machine.scrap, machine.bQuality, machine.secondaryProduction].map((value, index) => <td key={index} className="px-3 py-1.5 text-right tabular-nums">{value.toLocaleString("tr-TR")}</td>)}
                                <td className="px-3 py-1.5 text-right tabular-nums">{productionPercent(machine.errorRate)}</td>
                            </tr>)}
                            <tr className="border-b-2 bg-indigo-50 font-bold"><td className="px-3 py-2">{group.name} Toplamı</td>{[group.production, group.ok, group.scrap, group.bQuality, group.secondaryProduction].map((value, index) => <td key={index} className="px-3 py-2 text-right tabular-nums">{value.toLocaleString("tr-TR")}</td>)}<td className="px-3 py-2 text-right">{productionPercent(group.errorRate)}</td></tr>
                        </React.Fragment>)}</tbody>
                    </table>
                </div></CardContent>
            </Card>}

            <div className="grid gap-4 xl:grid-cols-2">
            {wasReportGenerated && displayData.length > 0 && (
                <Card className="min-w-0 overflow-hidden border-slate-200 shadow-sm">
                            <CardHeader className="border-b bg-white px-5 py-4">
                                <CardTitle className="flex items-center gap-2 text-sm font-bold text-slate-900">
                                    <PieChartIcon className="h-4 w-4 text-indigo-600" /> Makine Kalite Dağılımı
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-4">
                                <Select value={reportSummary.name} onValueChange={setQualityMachine}><SelectTrigger className="mb-3"><SelectValue /></SelectTrigger><SelectContent>{machineSummary.map(machine => <SelectItem key={machine.name} value={machine.name}>{machine.name}</SelectItem>)}</SelectContent></Select>
                                {qualityMix.length > 0 ? (
                                    <div className="mx-auto grid max-w-2xl items-center gap-4 sm:grid-cols-[minmax(240px,1fr)_minmax(200px,0.7fr)]">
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
                                                <span className="text-2xl font-black tabular-nums text-slate-900">%{qualityOkRate.toFixed(2).replace('.', ',')}</span>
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
            )}

            {wasReportGenerated && departmentChart.length > 0 && <Card className="overflow-hidden">
                <CardHeader className="py-3"><CardTitle className="text-sm">Makine Üretim Adetleri</CardTitle></CardHeader>
                <CardContent className="pb-3">
                    <div className="max-h-80 overflow-y-auto"><div style={{ height: Math.max(160, departmentChart.length * 34) }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={departmentChart} layout="vertical" margin={{ left: 0, right: 16 }}>
                                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                                <XAxis type="number" tickFormatter={value => Number(value).toLocaleString("tr-TR")} tick={{ fontSize: 11 }} />
                                <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 11 }} />
                                <Tooltip formatter={(value: number) => value.toLocaleString("tr-TR")} />
                                <Bar dataKey="Üretim" fill="#10b981" maxBarSize={18} />
                                <Bar dataKey="Hurda" fill="#f43f5e" maxBarSize={18} radius={[0, 3, 3, 0]} />
                                <Bar dataKey="B Kalite" fill="#f59e0b" maxBarSize={18} radius={[0, 3, 3, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                    </div><div className="flex justify-end gap-4 text-xs"><span className="text-emerald-700">● Üretim</span><span className="text-amber-700">● B Kalite</span><span className="text-rose-700">● Hurda</span></div>
                </CardContent>
            </Card>}

            </div>
            {isLoading ? (
                <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin" /></div>
            ) : wasReportGenerated ? (
                <Card className="w-full min-w-0 overflow-hidden border-slate-200 shadow-sm">
                    <CardHeader className="flex flex-row items-center justify-between border-b bg-slate-50 px-4 py-3">
                        <CardTitle className="flex items-center gap-2 text-base"><TableProperties className="h-5 w-5" /> Üretim Girişleri</CardTitle>
                        <Badge variant="outline" className="bg-white">{rawRows.length.toLocaleString("tr-TR")} kayıt</Badge>
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="grid gap-2 border-b p-3 sm:grid-cols-2 xl:grid-cols-[minmax(200px,1fr)_160px_160px_200px_auto]">
                            <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                                <Input aria-label="Girişlerde ara" placeholder="Makine, operatör, iş emri ara" value={entrySearch} onChange={event => setEntrySearch(event.target.value)} className="pl-9" /></div>
                            <Select value={entryDate} onValueChange={setEntryDate}><SelectTrigger aria-label="Giriş tarihi"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Tüm tarihler</SelectItem>{uniqueTarihler.map(date => <SelectItem key={date} value={date}>{date}</SelectItem>)}</SelectContent></Select>
                            <Select value={entryShift} onValueChange={setEntryShift}><SelectTrigger aria-label="Giriş vardiyası"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Tüm vardiyalar</SelectItem>{uniqueVardiyalar.map(shift => <SelectItem key={shift} value={shift}>{shift}</SelectItem>)}</SelectContent></Select>
                            <Select value={entryMachine} onValueChange={setEntryMachine}><SelectTrigger aria-label="Giriş makinesi"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Tüm makineler</SelectItem>{uniqueMachines.map(machine => <SelectItem key={machine} value={machine}>{machine}</SelectItem>)}</SelectContent></Select>
                            <Button variant="outline" onClick={clearEntryFilters} disabled={!entrySearch && entryDate === "all" && entryShift === "all" && entryMachine === "all"}><X className="mr-1 h-4 w-4" /> Temizle</Button>
                        </div>
                        <ProductionEntryList rows={rawRows} sortColumn={sortColumn} sortDirection={sortDirection} onSort={handleSort} />
                    </CardContent>
                </Card>
            ) : (
                <div className="text-center py-10 text-muted-foreground bg-white border border-dashed rounded-lg">Tarih veya iş emri seçip raporu oluşturun.</div>
            )}
        </div>

        {/* PDF Printing Modal */}
        <PrintDialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
            <PrintableReportTable 
                data={rawRows}
                reportTitle={reportTitle}
                totals={null}
                machineGroups={[]}
                baseCols={entryColumns}
            />
        </PrintDialog>
        </>
    );
}
