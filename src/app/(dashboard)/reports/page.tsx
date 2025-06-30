
"use client"

import * as React from "react"
import { format } from "date-fns"
import { tr } from "date-fns/locale"
import { Calendar as CalendarIcon, Download } from "lucide-react"
import { DateRange } from "react-day-picker"
import * as XLSX from "xlsx"
import { useStore } from "@/lib/store"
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

export default function ReportsPage() {
  const { productionEntries, machines, departments, categories } = useStore();
  
  const [date, setDate] = React.useState<DateRange | undefined>(undefined);
  const [isPopoverOpen, setPopoverOpen] = React.useState(false);
  const [selectedCategory, setSelectedCategory] = React.useState<string>("all");
  const [selectedDepartment, setSelectedDepartment] = React.useState<string>("all");

  React.useEffect(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 6);
    setDate({ from, to });
  }, []);
  
  React.useEffect(() => {
    setSelectedDepartment("all");
  }, [selectedCategory]);

  const handleDateSelect = (selectedDate: DateRange | undefined) => {
    setDate(selectedDate);
    if (selectedDate?.from && selectedDate?.to) {
      setPopoverOpen(false);
    }
  }

  const departmentsForSelectedCategory = React.useMemo(() => {
    if (selectedCategory === "all") return departments;
    return departments.filter(d => d.category === selectedCategory);
  }, [departments, selectedCategory]);

  const reportData = React.useMemo(() => {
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

    if (selectedCategory !== "all") {
        const deptsInCategory = departments.filter(d => d.category === selectedCategory);
        const deptNamesInCategory = new Set(deptsInCategory.map(d => d.name));
        
        relevantMachineNames = new Set(machines
            .filter(m => deptNamesInCategory.has(m.department))
            .map(m => m.name));
            
        if (selectedDepartment !== "all") {
            relevantMachineNames = new Set(machines
                .filter(m => m.department === selectedDepartment)
                .map(m => m.name));
        }
    } else if (selectedDepartment !== "all") {
        relevantMachineNames = new Set(machines
            .filter(m => m.department === selectedDepartment)
            .map(m => m.name));
    }

    const finalFilteredEntries = relevantMachineNames
        ? dateFilteredEntries.filter(entry => relevantMachineNames!.has(entry.machine))
        : dateFilteredEntries;

    const aggregation: { [key: string]: { name: string; produced: number; scrap: number } } = {};
    finalFilteredEntries.forEach(entry => {
        if (!aggregation[entry.machine]) {
            aggregation[entry.machine] = { name: entry.machine, produced: 0, scrap: 0 };
        }
        aggregation[entry.machine].produced += entry.produced;
        aggregation[entry.machine].scrap += entry.scrap;
    });

    return Object.values(aggregation).map(item => {
        const total = item.produced + item.scrap;
        const efficiency = total > 0 ? ((item.produced / total) * 100) : 0;
        return {
            name: item.name,
            produced: item.produced,
            scrap: item.scrap,
            efficiency: efficiency.toFixed(1) + '%',
        };
    }).sort((a, b) => b.produced - a.produced);
  }, [productionEntries, date, selectedCategory, selectedDepartment, machines, departments]);

  const totals = React.useMemo(() => {
    return reportData.reduce((acc, item) => {
        acc.produced += item.produced;
        acc.scrap += item.scrap;
        return acc;
    }, { produced: 0, scrap: 0 });
  }, [reportData]);

  const overallEfficiency = React.useMemo(() => {
    const total = totals.produced + totals.scrap;
    if (total === 0) return "0.0%";
    return ((totals.produced / total) * 100).toFixed(1) + '%';
  }, [totals]);

  
  const handleExport = () => {
    const dataToExport = reportData.map(item => ({
      "Makine": item.name,
      "Üretilen Adet": item.produced,
      "Fire Adedi": item.scrap,
      "Verimlilik": item.efficiency,
    }));
    
    dataToExport.push({
        "Makine": "TOPLAM",
        "Üretilen Adet": totals.produced,
        "Fire Adedi": totals.scrap,
        "Verimlilik": overallEfficiency,
    });

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Üretim Raporu");
    
    worksheet["!cols"] = [
      { wch: 25 },
      { wch: 15 },
      { wch: 15 },
      { wch: 15 },
    ];
    
    XLSX.writeFile(workbook, "UretimRaporu.xlsx");
  };

  const getCardTitle = () => {
    if(selectedDepartment !== 'all') return selectedDepartment;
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
                <Label>Bölüm</Label>
                <Select value={selectedDepartment} onValueChange={setSelectedDepartment} disabled={selectedCategory === "all"}>
                    <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Bölüm Seç" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Tüm Bölümler</SelectItem>
                        {departmentsForSelectedCategory.map(dep => <SelectItem key={dep.id} value={dep.name}>{dep.name}</SelectItem>)}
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
                <p className="text-sm font-medium text-muted-foreground">Toplam Üretim</p>
                <p className="text-3xl font-bold">{totals.produced.toLocaleString('tr-TR')}</p>
            </div>
            <div className="rounded-lg border p-4">
                <p className="text-sm font-medium text-muted-foreground">Toplam Fire</p>
                <p className="text-3xl font-bold">{totals.scrap.toLocaleString('tr-TR')}</p>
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
            <CardDescription>Seçilen filtrelere göre makinelerin üretim ve fire adetleri.</CardDescription>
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
                            return (
                                <div className="rounded-lg border bg-background p-2 shadow-sm">
                                <div className="grid grid-cols-2 gap-2">
                                    <div className="flex flex-col">
                                    <span className="text-[0.70rem] uppercase text-muted-foreground">
                                        Makine
                                    </span>
                                    <span className="font-bold text-muted-foreground">
                                        {payload[0].payload.name}
                                    </span>
                                    </div>
                                    <div className="flex flex-col">
                                    <span className="text-[0.70rem] uppercase text-muted-foreground">
                                        Verimlilik
                                    </span>
                                    <span className="font-bold text-primary">
                                        {payload[0].payload.efficiency}
                                    </span>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-2 mt-2">
                                     <div className="flex flex-col">
                                    <span className="text-[0.70rem] uppercase text-muted-foreground">
                                        Üretim
                                    </span>
                                    <span className="font-bold" style={{color: 'hsl(var(--primary))'}}>
                                        {payload[0].value?.toLocaleString('tr-TR')}
                                    </span>
                                    </div>
                                    <div className="flex flex-col">
                                    <span className="text-[0.70rem] uppercase text-muted-foreground">
                                        Fire
                                    </span>
                                    <span className="font-bold" style={{color: 'hsl(var(--destructive))'}}>
                                        {payload[1].value?.toLocaleString('tr-TR')}
                                    </span>
                                    </div>
                                </div>
                                </div>
                            );
                        }
                        return null;
                    }}
                 />
                <Legend />
                <Bar dataKey="produced" name="Üretim" stackId="a" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                <Bar dataKey="scrap" name="Fire" stackId="a" fill="hsl(var(--destructive))" radius={[0, 4, 4, 0]}/>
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
                  <TableHead className="text-right">Üretilen Adet</TableHead>
                  <TableHead className="text-right">Fire Adedi</TableHead>
                  <TableHead className="text-right">Verimlilik</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reportData.map((item) => (
                  <TableRow key={item.name}>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell className="text-right">{item.produced.toLocaleString('tr-TR')}</TableCell>
                    <TableCell className="text-right">{item.scrap.toLocaleString('tr-TR')}</TableCell>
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
