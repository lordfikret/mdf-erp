
"use client"

import * as React from "react"
import { format } from "date-fns"
import { tr } from "date-fns/locale"
import { Calendar as CalendarIcon, Download } from "lucide-react"
import { DateRange } from "react-day-picker"
import * as XLSX from "xlsx"
import { useStore, type Machine } from "@/lib/store"
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip, Legend } from "recharts"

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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Label } from "@/components/ui/label"

const parseDate = (timestamp: string): Date | null => {
  try {
    const datePart = timestamp.split(" ")[0];
    const [day, month, year] = datePart.split(".").map(s => parseInt(s, 10));
    if (isNaN(day) || isNaN(month) || isNaN(year)) return null;
    return new Date(year, month - 1, day);
  } catch (e) {
    return null;
  }
};

type ReportDataItem = {
  name: string;
  metrics: Record<string, number>;
  netProduction: number;
  efficiency: string;
  machineRef: Machine;
};

export default function ReportsPage() {
  const { productionEntries, machines, departments, hats, categories } = useStore();
  const machinesByName = React.useMemo(() => new Map(machines.map(m => [m.name, m])), [machines]);
  
  const [date, setDate] = React.useState<DateRange | undefined>(undefined);
  const [isPopoverOpen, setPopoverOpen] = React.useState(false);
  const [selectedCategory, setSelectedCategory] = React.useState<string>("all");
  const [selectedHat, setSelectedHat] = React.useState<string>("all");
  const [selectedDepartment, setSelectedDepartment] = React.useState<string>("all");

  React.useEffect(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 6);
    setDate({ from, to });
  }, []);
  
  React.useEffect(() => {
    setSelectedHat("all");
    setSelectedDepartment("all");
  }, [selectedCategory]);

  React.useEffect(() => {
    setSelectedDepartment("all");
  }, [selectedHat]);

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
    const dateFilteredEntries = productionEntries.filter(entry => {
        if (!date?.from) return false;
        const entryDate = parseDate(entry.timestamp);
        if (!entryDate) return false;
        
        const from = new Date(date.from as Date);
        from.setHours(0, 0, 0, 0);

        const to = date.to ? new Date(date.to) : new Date(date.from);
        to.setHours(23, 59, 59, 999);
        return entryDate >= from && entryDate <= to;
    });

    let relevantMachineNames: Set<string> | null = null;
    
    let filteredDepts = departments;
    if (selectedCategory !== 'all') {
        const hatNames = new Set(hats.filter(h => h.category === selectedCategory).map(h => h.name));
        filteredDepts = departments.filter(d => hatNames.has(d.hat));
    }
    if (selectedHat !== 'all') {
        filteredDepts = filteredDepts.filter(d => d.hat === selectedHat);
    }
    if (selectedDepartment !== 'all') {
        filteredDepts = filteredDepts.filter(d => d.name === selectedDepartment);
    }

    if (selectedCategory !== 'all' || selectedHat !== 'all' || selectedDepartment !== 'all') {
        const deptNames = new Set(filteredDepts.map(d => d.name));
        relevantMachineNames = new Set(machines.filter(m => deptNames.has(m.department)).map(m => m.name));
    }

    const finalFilteredEntries = relevantMachineNames
        ? dateFilteredEntries.filter(entry => relevantMachineNames!.has(entry.machine))
        : dateFilteredEntries;

    const aggregation: { [key: string]: { name: string; metrics: Record<string, number>, machineRef: Machine } } = {};
    
    finalFilteredEntries.forEach(entry => {
        const machine = machinesByName.get(entry.machine);
        if (!machine) return;

        if (!aggregation[entry.machine]) {
            aggregation[entry.machine] = { name: entry.machine, metrics: {}, machineRef: machine };
        }
        
        machine.outputTypes?.forEach(type => {
            aggregation[entry.machine].metrics[type] = (aggregation[entry.machine].metrics[type] || 0) + (entry.metrics[type] || 0);
        });
    });

    return Object.values(aggregation).map(item => {
        const primaryMetricName = item.machineRef.outputTypes?.[0];
        if (!primaryMetricName) {
            return { ...item, netProduction: 0, efficiency: '0.0%' };
        }

        const primaryValue = item.metrics[primaryMetricName] || 0;
        const otherValues = item.machineRef.outputTypes
            .slice(1)
            .reduce((sum, type) => sum + (item.metrics[type] || 0), 0);
        
        let netProduction: number;
        let efficiency: number;

        if (primaryMetricName.toLowerCase().includes('üretim') || primaryMetricName.toLowerCase().includes('üretilen')) {
            netProduction = primaryValue - otherValues;
            const total = primaryValue;
            efficiency = total > 0 ? (netProduction / total) * 100 : 0;
        } else {
            netProduction = primaryValue;
            const total = primaryValue + otherValues;
            efficiency = total > 0 ? (netProduction / total) * 100 : 0;
        }

        return {
            ...item,
            netProduction,
            efficiency: efficiency.toFixed(1) + '%',
        };
    }).sort((a, b) => b.netProduction - a.netProduction);
  }, [productionEntries, date, selectedCategory, selectedHat, selectedDepartment, machines, departments, hats, machinesByName]);

  const totals = React.useMemo(() => {
    return reportData.reduce((acc, item) => {
        acc.netProduction += item.netProduction;
        
        const primaryMetricName = item.machineRef.outputTypes?.[0];
        if (primaryMetricName) {
            acc.primary += item.metrics[primaryMetricName] || 0;
        }
        item.machineRef.outputTypes?.slice(1).forEach(type => {
            acc.others += item.metrics[type] || 0;
        });

        return acc;
    }, { primary: 0, others: 0, netProduction: 0 });
  }, [reportData]);

  const overallEfficiency = React.useMemo(() => {
    const totalGross = totals.primary; // Assuming primary is always the gross for overall calculation
    const totalNet = totals.netProduction;
    if (totalGross === 0 && (totals.primary + totals.others) === 0) return "0.0%";

    const totalPopulation = totals.primary + totals.others;
    if (totalPopulation === 0) return "0.0%";

    return ((totalNet / totalPopulation) * 100).toFixed(1) + '%';
  }, [totals]);

  
  const handleExport = () => {
    const dataToExport = reportData.map(item => {
      const row: { [key: string]: string | number } = { "Makine": item.name };
      item.machineRef.outputTypes?.forEach(type => {
        row[type] = item.metrics[type] || 0;
      });
      row["Net Sağlam"] = item.netProduction;
      row["Verimlilik"] = item.efficiency;
      return row;
    });
    
    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Üretim Raporu");
    
    worksheet["!cols"] = [
      { wch: 25 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }
    ];
    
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
          <Button onClick={handleExport}>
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
          </CardContent>
      </Card>

      <div className="grid gap-8 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Makine Bazlı Üretim Grafiği</CardTitle>
            <CardDescription>Seçilen filtrelere göre makinelerin üretim verileri.</CardDescription>
          </CardHeader>
          <CardContent className="pl-2">
            <ResponsiveContainer width="100%" height={400}>
              <BarChart data={reportData} layout="vertical" margin={{ top: 5, right: 30, left: 50, bottom: 5 }}>
                <XAxis
                  type="number"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) => typeof value === 'number' ? value.toLocaleString('tr-TR') : value}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  width={100}
                />
                <Tooltip
                    cursor={{fill: 'hsl(var(--muted))'}}
                    content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                            const data = payload[0].payload as ReportDataItem;
                            return (
                                <div className="rounded-lg border bg-background p-2 shadow-sm text-xs">
                                    <div className="flex flex-col gap-1">
                                        <span className="font-bold text-base text-foreground">
                                            {data.name}
                                        </span>
                                        <span className="font-bold text-primary">
                                            Verimlilik: {data.efficiency}
                                        </span>
                                        <span className="font-semibold text-green-600">
                                            Net Sağlam: {data.netProduction?.toLocaleString('tr-TR')}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-2 border-t pt-2">
                                    {data.machineRef.outputTypes?.map(type => (
                                        <React.Fragment key={type}>
                                            <span className="text-muted-foreground">{type}</span>
                                            <span className="font-medium text-right">{data.metrics[type]?.toLocaleString('tr-TR') || 0}</span>
                                        </React.Fragment>
                                    ))}
                                    </div>
                                </div>
                            );
                        }
                        return null;
                    }}
                 />
                <Legend />
                <Bar dataKey="netProduction" name="Net Sağlam Üretim" stackId="a" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader>
            <CardTitle>Detaylı Üretim Raporu</CardTitle>
            <CardDescription>
              Seçilen filtrelere göre makine bazlı üretim verileri.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Makine</TableHead>
                  <TableHead className="text-right">Net Sağlam</TableHead>
                  <TableHead className="text-right">Verimlilik</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reportData.map((item) => (
                  <TableRow key={item.name}>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell className="text-right font-semibold">{item.netProduction.toLocaleString('tr-TR')}</TableCell>
                    <TableCell className="text-right text-primary font-semibold">{item.efficiency}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
