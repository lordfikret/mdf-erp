"use client"

import * as React from "react"
import { format } from "date-fns"
import { tr } from "date-fns/locale"
import { Calendar as CalendarIcon, Download } from "lucide-react"
import { DateRange } from "react-day-picker"
import * as XLSX from "xlsx"
import { useStore } from "@/lib/store"
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from "recharts"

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
  const { productionEntries } = useStore();
  const [date, setDate] = React.useState<DateRange | undefined>(undefined);
  const [isPopoverOpen, setPopoverOpen] = React.useState(false);

  React.useEffect(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 1);
    setDate({ from, to });
  }, []);

  const handleDateSelect = (selectedDate: DateRange | undefined) => {
    setDate(selectedDate);
    if (selectedDate?.from && selectedDate?.to) {
      setPopoverOpen(false);
    }
  }

  const reportData = React.useMemo(() => {
    if (!date?.from) return [];

    const filteredEntries = productionEntries.filter(entry => {
        const entryDate = parseDate(entry.timestamp);
        if (!entryDate) return false;
        
        const from = new Date(date.from as Date);
        from.setHours(0, 0, 0, 0);

        if (!date.to) {
            return entryDate.getTime() === from.getTime();
        }

        const to = new Date(date.to);
        to.setHours(23, 59, 59, 999);
        return entryDate >= from && entryDate <= to;
    });

    const aggregation: { [key: string]: { name: string; quantity: number; scrap: number } } = {};

    filteredEntries.forEach(entry => {
        if (!aggregation[entry.machine]) {
            aggregation[entry.machine] = { name: entry.machine, quantity: 0, scrap: 0 };
        }
        aggregation[entry.machine].quantity += entry.produced;
        aggregation[entry.machine].scrap += entry.scrap;
    });

    return Object.values(aggregation).map(item => {
        const total = item.quantity + item.scrap;
        const efficiency = total > 0 ? ((item.quantity / total) * 100) : 0;
        return {
            name: item.name,
            quantity: item.quantity,
            scrap: item.scrap,
            efficiency: efficiency.toFixed(1) + '%',
        };
    });
  }, [productionEntries, date]);
  
  const handleExport = () => {
    const dataToExport = reportData.map(item => ({
      "Makine": item.name,
      "Üretilen Adet": item.quantity,
      "Fire Adedi": item.scrap,
      "Verimlilik": item.efficiency,
    }));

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

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Raporlar</h1>
          <p className="text-muted-foreground">
            Üretim verilerini analiz edin ve dışa aktarın.
          </p>
        </div>
        <div className="flex gap-2">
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
                      {format(date.from, "LLL dd, y", { locale: tr })} -{" "}
                      {format(date.to, "LLL dd, y", { locale: tr })}
                    </>
                  ) : (
                    format(date.from, "LLL dd, y", { locale: tr })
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
          <Button onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" />
            Excel'e Aktar
          </Button>
        </div>
      </div>

      <div className="grid gap-8 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Makine Bazlı Üretim Grafiği</CardTitle>
            <CardDescription>Seçilen tarih aralığındaki toplam üretim adetleri.</CardDescription>
          </CardHeader>
          <CardContent className="pl-2">
            <ResponsiveContainer width="100%" height={400}>
              <BarChart data={reportData}>
                <XAxis
                  dataKey="name"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  angle={-60}
                  textAnchor="end"
                  height={100}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) => typeof value === 'number' ? value.toLocaleString('tr-TR') : value}
                />
                <Bar dataKey="quantity" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader>
            <CardTitle>Üretim Raporu</CardTitle>
            <CardDescription>
              Seçilen tarih aralığındaki makine bazlı üretim verileri.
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
                    <TableCell className="text-right">{item.quantity.toLocaleString('tr-TR')}</TableCell>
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
