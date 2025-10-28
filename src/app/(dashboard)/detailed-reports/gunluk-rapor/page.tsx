
"use client"

import * as React from "react"
import { useStore, type ProductionEntry } from "@/lib/store"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Loader2, Search, Download, FileType, Printer, Calendar as CalendarIcon } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format, startOfWeek, subDays } from "date-fns"
import { tr } from "date-fns/locale"
import * as XLSX from "xlsx"
import { renderToStaticMarkup } from "react-dom/server"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { type DateRange } from "react-day-picker"
import { cn } from "@/lib/utils"


type DetailedReportRow = {
  id: string;
  machine: string;
  department: string;
  operator: string;
  timestamp: string;
  workOrderId?: string;
  workOrderCustomId?: string;
  metrics: Record<string, string | number>;
  netProduction: number;
};

const PrintableTable = ({ data, columns, reportTitle, summaryByMachine }: { data: DetailedReportRow[], columns: { key: string, label: string }[], reportTitle: string, summaryByMachine: Record<string, Record<string, number>> | null }) => (
    <div className="printable-form-container bg-white text-black p-4 font-sans">
         <header className="flex justify-between items-center mb-4 border-b-2 border-black pb-2">
            <img src="https://images.crunchbase.com/image/upload/c_pad,h_256,w_256,f_auto,q_auto:eco,dpr_1/54a422821e1b446994fa413bb11a79ac" alt="Medefence Logo" className="h-20"/>
            <div className="text-center">
                <h1 className="text-2xl font-bold">ÜRETİM RAPORU</h1>
                <p className="text-sm text-gray-600">{reportTitle}</p>
            </div>
            <div className="w-20"></div>
        </header>
        <Table>
            <TableHeader>
                <TableRow>
                    {columns.map(col => <TableHead key={col.key}>{col.label}</TableHead>)}
                </TableRow>
            </TableHeader>
            <TableBody>
                {data.map(row => (
                    <TableRow key={row.id}>
                        <TableCell>{row.timestamp}</TableCell>
                        <TableCell>{row.operator}</TableCell>
                        <TableCell>{row.machine}</TableCell>
                        <TableCell>{row.workOrderCustomId || '—'}</TableCell>
                        <TableCell className="text-xs">
                        {Object.entries(row.metrics).map(([key, value]) => (
                              <div key={key}>
                                <span className="text-gray-500">{key}:</span> {typeof value === 'number' ? value.toLocaleString('tr-TR') : value}
                              </div>
                          ))}
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
         {summaryByMachine && (
            <div className="mt-6">
                <h2 className="text-xl font-bold mb-2 text-center">Makine Bazında Toplamlar</h2>
                <div className="space-y-4">
                {Object.entries(summaryByMachine).map(([machineName, totals]) => (
                    <div key={machineName}>
                        <h3 className="font-semibold">{machineName}</h3>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Metrik</TableHead>
                                    <TableHead className="text-right">Toplam Değer</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {Object.entries(totals).map(([key, value]) => (
                                    <TableRow key={key}>
                                        <TableCell className="font-medium">{key}</TableCell>
                                        <TableCell className="text-right font-bold">{value.toLocaleString('tr-TR')}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                ))}
                </div>
            </div>
        )}
         <footer className="mt-8 text-center text-xs text-gray-500">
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
            <DialogContent className="sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>Rapor Yazdırma Önizlemesi</DialogTitle>
                    <DialogDescription>
                        Aşağıdaki rapor yazdırılacak. Tarayıcınızın yazdırma menüsünden "PDF olarak kaydet" seçeneğini kullanabilirsiniz.
                    </DialogDescription>
                </DialogHeader>
                <div className="max-h-[60vh] overflow-auto border rounded-md">
                    {children}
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


export default function UretimRaporuPage() {
  const {
    productionEntries,
    machines,
    workOrders,
    departments,
    hats,
    categories,
    fetchMachines,
    fetchWorkOrders,
    fetchDepartments,
    fetchHats,
    fetchCategories,
    fetchAndSetProductionEntries,
    dataLoaded
  } = useStore();
  const { toast } = useToast();

  const [selectedCategory, setSelectedCategory] = React.useState<string>("all");
  const [selectedHat, setSelectedHat] = React.useState<string>("all");
  const [selectedDepartment, setSelectedDepartment] = React.useState<string>("all");
  const [selectedMachine, setSelectedMachine] = React.useState<string>("all");
  const [date, setDate] = React.useState<DateRange | undefined>(undefined);

  const [reportData, setReportData] = React.useState<DetailedReportRow[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [wasReportGenerated, setWasReportGenerated] = React.useState(false);
  const [lastGeneratedReportTitle, setLastGeneratedReportTitle] = React.useState<string>("");
  const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);

  React.useEffect(() => {
    fetchMachines();
    fetchWorkOrders();
    fetchDepartments();
    fetchHats();
    fetchCategories();
  }, [fetchMachines, fetchWorkOrders, fetchDepartments, fetchHats, fetchCategories]);

  React.useEffect(() => {
    const workOrderMap = new Map(workOrders.map(wo => [wo.id, wo]));
    const machinesByName = new Map(machines.map(m => [m.name, m]));
    
    const processedData: DetailedReportRow[] = productionEntries.map(entry => {
        const machine = machinesByName.get(entry.machine);
        const workOrder = entry.workOrderId ? workOrderMap.get(entry.workOrderId) : undefined;
        const grossProduction = machine?.metricDefinitions
            .filter(def => ['primary', 'secondary', 'Toplam'].includes(def.role))
            .reduce((sum, def) => sum + (Number(entry.metrics[def.name]) || 0), 0);

        return {
            id: entry.id, machine: entry.machine, department: entry.department, operator: entry.operator,
            timestamp: entry.timestamp, workOrderId: entry.workOrderId, workOrderCustomId: workOrder?.id_custom,
            metrics: entry.metrics, netProduction: grossProduction || 0,
        };
    });

    setReportData(processedData);

  }, [productionEntries, workOrders, machines]);

    const reportSummaryByMachine = React.useMemo(() => {
        if (!reportData || reportData.length === 0) {
            return null;
        }

        const totalsByMachine: Record<string, Record<string, number>> = {};

        reportData.forEach(row => {
            if (!totalsByMachine[row.machine]) {
                totalsByMachine[row.machine] = {};
            }

            Object.entries(row.metrics).forEach(([key, value]) => {
                if (typeof value === 'number') {
                    const currentTotal = totalsByMachine[row.machine][key] || 0;
                    totalsByMachine[row.machine][key] = currentTotal + value;
                }
            });
        });
        
        // Filter out metrics with a total of 0 for each machine
        Object.keys(totalsByMachine).forEach(machineName => {
            Object.keys(totalsByMachine[machineName]).forEach(metricKey => {
                if (totalsByMachine[machineName][metricKey] === 0) {
                    delete totalsByMachine[machineName][metricKey];
                }
            });
            // if machine has no metrics left, remove it
            if(Object.keys(totalsByMachine[machineName]).length === 0) {
                delete totalsByMachine[machineName];
            }
        });
        

        return Object.keys(totalsByMachine).length > 0 ? totalsByMachine : null;

    }, [reportData]);

  const handleGenerateReport = async () => {
    if (!date || !date.from) {
        toast({ title: "Tarih Gerekli", description: "Lütfen bir tarih aralığı seçin.", variant: "destructive" });
        return;
    }
    setIsLoading(true);
    setWasReportGenerated(true);
    setReportData([]);
    
    const toDate = date.to || date.from;
    const title = `Rapor (${format(date.from, 'dd/MM/yy')} - ${format(toDate, 'dd/MM/yy')})`;
    
    setLastGeneratedReportTitle(title);

    const filters = {
      date: { from: date.from, to: toDate },
      selectedCategory,
      selectedHat,
      selectedDepartment,
      selectedMachine,
      selectedWorkOrder: "all",
    };
    
    await fetchAndSetProductionEntries(filters);
    setIsLoading(false);
  }

  const setQuickDateRange = (range: 'today' | 'yesterday' | 'this_week') => {
    const today = new Date();
    if (range === 'today') {
        setDate({ from: today, to: today });
    } else if (range === 'yesterday') {
        const yesterday = subDays(today, 1);
        setDate({ from: yesterday, to: yesterday });
    } else if (range === 'this_week') {
        setDate({ from: startOfWeek(today, { weekStartsOn: 1 }), to: today });
    }
  };

  const handleExportExcel = () => {
    if (reportData.length === 0) {
      toast({ title: "Veri Yok", description: "Dışa aktarılacak veri bulunamadı." });
      return;
    }
    const dataToExport = reportData.map(row => {
      const flattenedRow: Record<string, any> = {
        'Tarih': row.timestamp,
        'Makine': row.machine,
        'Bölüm': row.department,
        'Operatör': row.operator,
        'İş Emri': row.workOrderCustomId || '—',
        ...row.metrics,
        'Brüt Üretim': row.netProduction,
      };
      return flattenedRow;
    });

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Uretim Raporu");
    
    const colWidths = Object.keys(dataToExport[0]).map(key => ({
        wch: Math.max(key.length, ...dataToExport.map(row => String(row[key] || '').length)) + 2
    }));
    worksheet["!cols"] = colWidths;

    XLSX.writeFile(workbook, `UretimRaporu_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
  };

  React.useEffect(() => {
    setSelectedHat("all");
    setSelectedDepartment("all");
    setSelectedMachine("all");
  }, [selectedCategory]);

  React.useEffect(() => {
    setSelectedDepartment("all");
    setSelectedMachine("all");
  }, [selectedHat]);
  
  React.useEffect(() => {
    setSelectedMachine("all");
  }, [selectedDepartment]);
  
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
  
  const reportColumns = [
    { key: 'timestamp', label: 'Tarih' },
    { key: 'operator', label: 'Operatör' },
    { key: 'machine', label: 'Makine' },
    { key: 'workOrderCustomId', label: 'İş Emri' },
    { key: 'metrics', label: 'Veriler' },
  ];

  const allDataLoaded = dataLoaded.machines && dataLoaded.workOrders && dataLoaded.departments && dataLoaded.hats && dataLoaded.categories;

  return (
    <>
    <div className="flex flex-col gap-8">
        <div>
            <h1 className="text-3xl font-bold">Üretim Raporu</h1>
            <p className="text-muted-foreground">
            Filtreleme seçeneklerini kullanarak hızlı üretim raporları oluşturun.
            </p>
        </div>
        <Card>
            <CardHeader>
                <CardTitle>Rapor Filtreleri</CardTitle>
                <CardDescription>Raporu oluşturmak için aşağıdaki filtreleri ve zaman aralığını seçin.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex flex-wrap items-end gap-2 p-4 border rounded-lg bg-muted/50">
                    <div className="space-y-1">
                        <Label>Kategori</Label>
                        <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                            <SelectTrigger className="w-[180px] bg-background"><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value="all">Tüm Kategoriler</SelectItem>{categories.map(c => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                     <div className="space-y-1">
                        <Label>Hat</Label>
                        <Select value={selectedHat} onValueChange={setSelectedHat}>
                            <SelectTrigger className="w-[180px] bg-background"><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value="all">Tüm Hatlar</SelectItem>{hatsForSelectedCategory.map(h => <SelectItem key={h.id} value={h.name}>{h.name}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                     <div className="space-y-1">
                        <Label>Bölüm</Label>
                        <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                            <SelectTrigger className="w-[180px] bg-background"><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value="all">Tüm Bölümler</SelectItem>{departmentsForSelectedHat.map(d => <SelectItem key={d.id} value={d.name}>{d.name}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                     <div className="space-y-1">
                        <Label>Makine</Label>
                        <Select value={selectedMachine} onValueChange={setSelectedMachine}>
                            <SelectTrigger className="w-[180px] bg-background"><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value="all">Tüm Makineler</SelectItem>{machinesForSelectedDepartment.map(m => <SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label>Tarih Aralığı</Label>
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button id="date" variant={"outline"} className={cn("w-[260px] justify-start text-left font-normal bg-background",!date && "text-muted-foreground")}>
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {date?.from ? ( date.to ? (<>{format(date.from, "d MMM, yyyy", { locale: tr })} - {format(date.to, "d MMM, yyyy", { locale: tr })}</>) : (format(date.from, "d MMM, yyyy", { locale: tr }))) : (<span>Tarih aralığı seçin</span>)}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                                <Calendar initialFocus mode="range" defaultMonth={date?.from} selected={date} onSelect={setDate} numberOfMonths={2} locale={tr}/>
                            </PopoverContent>
                        </Popover>
                    </div>
                </div>
                 <div className="flex flex-wrap items-end gap-2">
                    <Button onClick={handleGenerateReport} disabled={isLoading}>
                        {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Search className="mr-2 h-4 w-4" />}
                        Raporu Oluştur
                    </Button>
                    <div className="flex gap-2 border-l ml-2 pl-4">
                        <Button variant="outline" onClick={() => setQuickDateRange('today')}>Bugün</Button>
                        <Button variant="outline" onClick={() => setQuickDateRange('yesterday')}>Dün</Button>
                        <Button variant="outline" onClick={() => setQuickDateRange('this_week')}>Bu Hafta</Button>
                    </div>
                    <Button onClick={handleExportExcel} variant="outline" disabled={isLoading || reportData.length === 0}><Download className="mr-2 h-4 w-4" /> Excel</Button>
                    <Button variant="outline" onClick={() => setIsPrintDialogOpen(true)} disabled={isLoading || reportData.length === 0}><FileType className="mr-2 h-4 w-4" /> PDF</Button>
                 </div>
            </CardContent>
        </Card>

        {isLoading ? (
             <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        ) : wasReportGenerated ? (
            reportData.length > 0 ? (
                <Card>
                    <CardHeader>
                        <CardTitle>{lastGeneratedReportTitle}</CardTitle>
                        <CardDescription>{reportData.length} kayıt bulundu.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Tarih</TableHead>
                                    <TableHead>Operatör</TableHead>
                                    <TableHead>Makine</TableHead>
                                    <TableHead>İş Emri</TableHead>
                                    <TableHead>Veriler</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {reportData.map(row => (
                                    <TableRow key={row.id}>
                                        <TableCell>{row.timestamp}</TableCell>
                                        <TableCell>{row.operator}</TableCell>
                                        <TableCell>{row.machine}</TableCell>
                                        <TableCell>{row.workOrderCustomId || '—'}</TableCell>
                                        <TableCell className="text-xs">
                                        {Object.entries(row.metrics).map(([key, value]) => (
                                            <div key={key}>
                                                <span className="text-muted-foreground">{key}:</span> {typeof value === 'number' ? value.toLocaleString('tr-TR') : value}
                                            </div>
                                        ))}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        {reportSummaryByMachine && (
                            <div className="mt-8">
                                <h3 className="text-lg font-semibold mb-4 text-center">Makine Bazında Toplamlar</h3>
                                <div className="space-y-6">
                                {Object.entries(reportSummaryByMachine).map(([machineName, totals]) => (
                                    <div key={machineName}>
                                        <h4 className="font-semibold">{machineName}</h4>
                                        <Table>
                                            <TableHeader>
                                                <TableRow>
                                                    <TableHead>Metrik</TableHead>
                                                    <TableHead className="text-right">Toplam Değer</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {Object.entries(totals).map(([key, value]) => (
                                                    <TableRow key={key}>
                                                        <TableCell className="font-medium">{key}</TableCell>
                                                        <TableCell className="text-right font-bold">{value.toLocaleString('tr-TR')}</TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </div>
                                ))}
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>
            ) : (
                <div className="text-center py-16 text-muted-foreground">Seçilen kriterlere uygun kayıt bulunamadı.</div>
            )
        ) : (
           <div className="text-center py-16 text-muted-foreground">Rapor oluşturmak için lütfen yukarıdan filtreleri ve tarih aralığını seçin.</div>
        )}
    </div>
    <PrintDialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
        <PrintableTable data={reportData} columns={reportColumns} reportTitle={lastGeneratedReportTitle} summaryByMachine={reportSummaryByMachine} />
    </PrintDialog>
    </>
  );
}


    
