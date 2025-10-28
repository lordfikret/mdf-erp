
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
import { Loader2, Search, Download, FileType } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { startOfDay, endOfDay, startOfYesterday, endOfYesterday, startOfWeek, format } from "date-fns"
import * as XLSX from "xlsx"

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

export default function GunlukRaporPage() {
  const {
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
    dataLoaded
  } = useStore();
  const { toast } = useToast();

  const [selectedCategory, setSelectedCategory] = React.useState<string>("all");
  const [selectedHat, setSelectedHat] = React.useState<string>("all");
  const [selectedDepartment, setSelectedDepartment] = React.useState<string>("all");
  const [selectedMachine, setSelectedMachine] = React.useState<string>("all");
  const [reportData, setReportData] = React.useState<DetailedReportRow[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [lastGeneratedReportTitle, setLastGeneratedReportTitle] = React.useState<string>("");

  React.useEffect(() => {
    fetchMachines();
    fetchWorkOrders();
    fetchDepartments();
    fetchHats();
    fetchCategories();
  }, [fetchMachines, fetchWorkOrders, fetchDepartments, fetchHats, fetchCategories]);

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

  const { fetchAndSetProductionEntries } = useStore();

  const handleGenerateReport = async (period: 'today' | 'yesterday' | 'week') => {
    setIsLoading(true);
    setReportData([]);
    let title = "";
    let startDate: Date;
    let endDate: Date;

    const now = new Date();
    if (period === 'today') {
      startDate = startOfDay(now);
      endDate = endOfDay(now);
      title = "Bugünkü Rapor";
    } else if (period === 'yesterday') {
      startDate = startOfYesterday();
      endDate = endOfYesterday();
      title = "Dünkü Rapor";
    } else { // week
      startDate = startOfWeek(now, { weekStartsOn: 1 }); // Monday
      endDate = endOfDay(now);
      title = "Bu Haftanın Raporu";
    }
    
    setLastGeneratedReportTitle(`${title} (${format(startDate, 'dd/MM/yy')} - ${format(endDate, 'dd/MM/yy')})`);

    const filters = {
      date: { from: startDate, to: endDate },
      selectedCategory,
      selectedHat,
      selectedDepartment,
      selectedMachine,
      selectedWorkOrder: "all",
    };
    
    // This is a temporary solution. Ideally, store would expose a function
    // to fetch and return data instead of just setting it.
    // We'll fetch, then read from the store after a short delay.
    await fetchAndSetProductionEntries(filters);
    
    // Hacky way to wait for store to update
    setTimeout(() => {
        const { productionEntries } = useStore.getState();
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
        setIsLoading(false);
    }, 1500); // 1.5 seconds delay
  }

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
    XLSX.utils.book_append_sheet(workbook, worksheet, "Gunluk Rapor");
    
    const colWidths = Object.keys(dataToExport[0]).map(key => ({
        wch: Math.max(key.length, ...dataToExport.map(row => String(row[key] || '').length)) + 2
    }));
    worksheet["!cols"] = colWidths;

    XLSX.writeFile(workbook, `GunlukRapor_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
  };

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
        return machines.filter(m => departmentNames.has(m.name));
    }
    return machines.filter(m => m.department === selectedDepartment);
  }, [machines, selectedDepartment, departmentsForSelectedHat]);

  const allDataLoaded = dataLoaded.machines && dataLoaded.workOrders && dataLoaded.departments && dataLoaded.hats && dataLoaded.categories;

  return (
    <div className="flex flex-col gap-8">
        <div>
            <h1 className="text-3xl font-bold">Günlük Rapor</h1>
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
                </div>
                 <div className="flex flex-wrap items-end gap-2">
                    <Button onClick={() => handleGenerateReport('today')} disabled={isLoading}>Bugün</Button>
                    <Button onClick={() => handleGenerateReport('yesterday')} disabled={isLoading}>Dün</Button>
                    <Button onClick={() => handleGenerateReport('week')} disabled={isLoading}>Bu Hafta</Button>
                     <Button onClick={handleExportExcel} variant="outline" disabled={isLoading || reportData.length === 0}><Download className="mr-2 h-4 w-4" /> Excel</Button>
                      <Button variant="outline" disabled={true}><FileType className="mr-2 h-4 w-4" /> PDF</Button>
                 </div>
            </CardContent>
        </Card>

        {isLoading ? (
             <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        ) : reportData.length > 0 ? (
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
                </CardContent>
            </Card>
        ) : lastGeneratedReportTitle ? (
            <div className="text-center py-16 text-muted-foreground">Seçilen kriterlere uygun kayıt bulunamadı.</div>
        ) : null }
    </div>
  );
}
