"use client"

import * as React from "react"
import { format } from "date-fns"
import { tr } from "date-fns/locale"
import { Calendar as CalendarIcon, Download, Loader2, Search } from "lucide-react"
import { DateRange } from "react-day-picker"
import * as XLSX from "xlsx"
import { useStore, type Machine } from "@/lib/store"
import { Pie, PieChart, ResponsiveContainer, Tooltip, Legend, Cell } from "recharts"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { useToast } from "@/hooks/use-toast"

type ReportDataItem = {
  name: string; // Machine name
  metrics: Record<string, number>;
  netProduction: number;
  efficiency: string;
  machineRef: Machine;
};

const CHART_COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#AF19FF', '#FF1955'];

export default function ReportsPage() {
  const { 
    productionEntries, 
    machines, 
    departments, 
    hats, 
    categories, 
    fetchAndSetProductionEntries,
    isFetchingProductionEntries
  } = useStore();
  const { toast } = useToast();

  const machinesByName = React.useMemo(() => new Map(machines.map(m => [m.name, m])), [machines]);
  
  const [date, setDate] = React.useState<DateRange | undefined>(undefined);
  const [isPopoverOpen, setPopoverOpen] = React.useState(false);
  const [selectedCategory, setSelectedCategory] = React.useState<string>("all");
  const [selectedHat, setSelectedHat] = React.useState<string>("all");
  const [selectedDepartment, setSelectedDepartment] = React.useState<string>("all");

  React.useEffect(() => {
    setSelectedHat("all");
    setSelectedDepartment("all");
  }, [selectedCategory]);

  React.useEffect(() => {
    setSelectedDepartment("all");
  }, [selectedHat]);

  const handleFetchData = () => {
    if (date?.from && date?.to) {
      fetchAndSetProductionEntries({ date, selectedCategory, selectedHat, selectedDepartment });
    } else {
        toast({
            title: "Tarih Gerekli",
            description: "Lütfen rapor oluşturmak için bir tarih aralığı seçin.",
            variant: "destructive",
        });
    }
  };

  const handleDateSelect = (selectedDate: DateRange | undefined) => {
    setDate(selectedDate);
    if (selectedDate?.from && selectedDate?.to) {
      setPopoverOpen(false);
    }
  }
  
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

  const reportData: ReportDataItem[] = React.useMemo(() => {
    const aggregation: { [key: string]: { name: string; metrics: Record<string, number>, machineRef: Machine } } = {};
    
    productionEntries.forEach(entry => {
        const machine = machinesByName.get(entry.machine);
        if (!machine) return;

        if (!aggregation[entry.machine]) {
            aggregation[entry.machine] = { name: entry.machine, metrics: {}, machineRef: machine };
        }
        
        machine.metricDefinitions?.forEach(def => {
          if (def.type === 'number') {
             aggregation[entry.machine].metrics[def.name] = (aggregation[entry.machine].metrics[def.name] || 0) + (Number(entry.metrics[def.name]) || 0);
          }
        });
    });

    return Object.values(aggregation).map(item => {
        const primaryMetric = item.machineRef.metricDefinitions.find(def => def.role === 'primary');
        if (!primaryMetric) {
            return { ...item, netProduction: 0, efficiency: '0.0%' };
        }
        
        const primaryValue = item.metrics[primaryMetric.name] || 0;
        const scrapValue = item.machineRef.metricDefinitions
            .filter(def => def.role === 'scrap')
            .reduce((sum, def) => sum + (item.metrics[def.name] || 0), 0);
        
        const netProduction = primaryValue - scrapValue;
        const efficiency = primaryValue > 0 ? (netProduction / primaryValue) * 100 : 0;
        
        return {
            ...item,
            netProduction,
            efficiency: efficiency.toFixed(1) + '%',
        };
    }).sort((a, b) => b.netProduction - a.netProduction);
  }, [productionEntries, machinesByName]);

  const totals = React.useMemo(() => {
    return reportData.reduce((acc, item) => {
        acc.netProduction += item.netProduction;
        const primaryMetric = item.machineRef.metricDefinitions.find(def => def.role === 'primary');
        if (primaryMetric) {
            acc.primary += item.metrics[primaryMetric.name] || 0;
        }
        item.machineRef.metricDefinitions.filter(def => def.role === 'scrap').forEach(def => {
             acc.others += item.metrics[def.name] || 0;
        });
        return acc;
    }, { primary: 0, others: 0, netProduction: 0 });
  }, [reportData]);

  const overallEfficiency = React.useMemo(() => {
    const totalGross = totals.primary;
    if (totalGross === 0) return "0.0%";
    return ((totals.netProduction / totalGross) * 100).toFixed(1) + '%';
  }, [totals]);

  const netVsScrapData = React.useMemo(() => {
      return [
        { name: 'Net Sağlam', value: totals.netProduction },
        { name: 'Hurda', value: totals.others }
      ].filter(item => item.value > 0);
  }, [totals]);

  
  const handleExport = () => {
    const dataToExport = reportData.map(item => {
      const row: { [key: string]: string | number } = { "Makine": item.name };
      item.machineRef.metricDefinitions?.forEach(def => {
        row[def.name] = item.metrics[def.name] || 0;
      });
      row["Net Sağlam"] = item.netProduction;
      row["Verimlilik"] = item.efficiency;
      return row;
    });
    
    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Üretim Raporu");
    
    // Auto-size columns
    if (dataToExport.length > 0) {
      const colWidths = Object.keys(dataToExport[0]).map(key => ({
          wch: Math.max(key.length, ...dataToExport.map(row => String(row[key]).length)) + 2
      }));
      worksheet["!cols"] = colWidths;
    }
    
    XLSX.writeFile(workbook, "UretimRaporu.xlsx");
  };

  const getCardTitle = () => {
    if(selectedDepartment !== 'all') return selectedDepartment;
    if(selectedHat !== 'all') return selectedHat;
    if(selectedCategory !== 'all') return selectedCategory;
    return "Genel Üretim Raporu";
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Raporlar</h1>
          <p className="text-muted-foreground">
            Üretim verilerini analiz edin ve dışa aktarın.
          </p>
        </div>
        <div className="flex items-end gap-2">
            <div>
                <Label>Kategori</Label>
                <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                    <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Kategori Seç" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Tüm Kategoriler</SelectItem>
                        {categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
            <div>
                <Label>Hat</Label>
                <Select value={selectedHat} onValueChange={setSelectedHat}>
                    <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Hat Seç" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Tüm Hatlar</SelectItem>
                        {hatsForSelectedCategory.map(hat => <SelectItem key={hat.id} value={hat.name}>{hat.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
            <div>
                <Label>Bölüm</Label>
                <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                    <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Bölüm Seç" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Tüm Bölümler</SelectItem>
                        {departmentsForSelectedHat.map(dep => <SelectItem key={dep.id} value={dep.name}>{dep.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
            <div>
                <Label>Tarih Aralığı</Label>
                <Popover open={isPopoverOpen} onOpenChange={setPopoverOpen}>
                <PopoverTrigger asChild>
                <Button
                    id="date"
                    variant={"outline"}
                    className={cn(
                    "w-[300px] justify-start text-left font-normal",
                    !date && "text-muted-foreground"
                    )}
                >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date?.from ? (
                    date.to ? (
                        <>
                          {format(date.from, "d MMM, yyyy", { locale: tr })} -{" "}
                          {format(date.to, "d MMM, yyyy", { locale: tr })}
                        </>
                    ) : (
                        format(date.from, "d MMM, yyyy", { locale: tr })
                    )
                    ) : (
                    <span>Tarih aralığı seçin</span>
                    )}
                </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                    initialFocus
                    mode="range"
                    defaultMonth={date?.from}
                    selected={date}
                    onSelect={handleDateSelect}
                    numberOfMonths={2}
                    locale={tr}
                />
                </PopoverContent>
            </Popover>
            </div>
          <Button onClick={handleFetchData} disabled={isFetchingProductionEntries}>
            {isFetchingProductionEntries ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
                <Search className="mr-2 h-4 w-4" />
            )}
            Verileri Getir
          </Button>
          <Button onClick={handleExport} variant="outline" disabled={isFetchingProductionEntries || reportData.length === 0}>
            <Download className="mr-2 h-4 w-4" />
            Dışa Aktar
          </Button>
        </div>
      </div>

      <Card className="col-span-full">
          <CardHeader>
              <CardTitle>{getCardTitle()}</CardTitle>
              <CardDescription>Seçilen filtrelere göre toplam üretim, fire ve verimlilik.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
              {isFetchingProductionEntries ? (
                <>
                  <Skeleton className="h-20 w-full" />
                  <Skeleton className="h-20 w-full" />
                  <Skeleton className="h-20 w-full" />
                </>
              ) : (
                <>
                  <div className="rounded-lg border p-4">
                      <p className="text-sm font-medium text-muted-foreground">Toplam Birincil Çıktı</p>
                      <p className="text-3xl font-bold">{totals.primary.toLocaleString('tr-TR')}</p>
                  </div>
                  <div className="rounded-lg border p-4">
                      <p className="text-sm font-medium text-muted-foreground">Toplam Net Sağlam Üretim</p>
                      <p className="text-3xl font-bold text-green-600">{totals.netProduction.toLocaleString('tr-TR')}</p>
                  </div>
                  <div className="rounded-lg border p-4">
                      <p className="text-sm font-medium text-muted-foreground">Genel Verimlilik</p>
                      <p className="text-3xl font-bold text-primary">{overallEfficiency}</p>
                  </div>
                </>
              )}
          </CardContent>
      </Card>

      <div className="grid gap-8 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Makine Bazlı Üretim Dağılımı</CardTitle>
            <CardDescription>Seçilen filtrelere göre makinelerin net üretim payları.</CardDescription>
          </CardHeader>
          <CardContent className="pl-2">
            {isFetchingProductionEntries ? <Skeleton className="h-[300px] w-full" /> : (
             <ResponsiveContainer width="100%" height={300}>
                {reportData.length > 0 ? (
                  <PieChart>
                    <Pie data={reportData} dataKey="netProduction" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                      {reportData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => value.toLocaleString('tr-TR')} />
                    <Legend />
                  </PieChart>
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground">Veri Yok</div>
                )}
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader>
            <CardTitle>Net Sağlam vs Hurda Oranı</CardTitle>
            <CardDescription>
              Seçilen filtrelere göre toplam net ve hurda adetleri.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isFetchingProductionEntries ? <Skeleton className="h-[300px] w-full" /> : (
             <ResponsiveContainer width="100%" height={300}>
                {netVsScrapData.length > 0 ? (
                  <PieChart>
                    <Pie data={netVsScrapData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                      <Cell key="cell-net" fill="#00C49F" />
                      <Cell key="cell-scrap" fill="#FF8042" />
                    </Pie>
                    <Tooltip formatter={(value: number) => value.toLocaleString('tr-TR')} />
                    <Legend />
                  </PieChart>
                ) : (
                   <div className="flex h-full items-center justify-center text-muted-foreground">Veri Yok</div>
                )}
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
