
"use client"

import * as React from "react"
import { useStore, type ProductionEntry, type Machine, type Department } from "@/lib/store"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Loader2, Search, Calendar as CalendarIcon } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format, startOfWeek, subDays, startOfMonth, endOfMonth } from "date-fns"
import { tr } from "date-fns/locale"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { type DateRange } from "react-day-picker"
import { cn } from "@/lib/utils"
import _ from 'lodash';

// Data structures for the report
type ReportRow = {
  date: string;
  vardiya: string;
  kalibre: string;
  hat1: Record<string, { uretim: number; hurda: number }>;
  hat2: Record<string, { uretim: number; hurda: number }>;
};

type DepartmentMetrics = {
    uretim: number;
    hurda: number;
};

// Main component
export default function KapsulRaporuPage() {
  const {
    machines,
    departments,
    hats,
    fetchMachines,
    fetchDepartments,
    fetchHats,
    fetchAndSetProductionEntries,
    productionEntries,
    dataLoaded
  } = useStore();
  const { toast } = useToast();

  const [date, setDate] = React.useState<DateRange | undefined>({
    from: subDays(new Date(), 7),
    to: new Date(),
  });

  const [reportData, setReportData] = React.useState<ReportRow[]>([]);
  const [reportTotals, setReportTotals] = React.useState<any>({});
  const [isLoading, setIsLoading] = React.useState(false);
  const [wasReportGenerated, setWasReportGenerated] = React.useState(false);

  React.useEffect(() => {
    fetchMachines();
    fetchDepartments();
    fetchHats();
  }, [fetchMachines, fetchDepartments, fetchHats]);

  const kapsulDepartments = React.useMemo(() => {
    const hatNames = new Set(hats.filter(h => h.category === 'Kapsül Montaj').map(h => h.name));
    return departments.filter(d => hatNames.has(d.hat)).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [departments, hats]);

  const processEntries = React.useCallback((entries: ProductionEntry[], machines: Machine[], departments: Department[]): { reportData: ReportRow[], totals: any } => {
    const groupedByDateVardiyaKalibre = _.groupBy(entries, (entry) => {
        const vardiya = entry.metrics['Vardiya'] || 'Bilinmiyor';
        const kalibre = entry.metrics['Kalibre'] || 'Bilinmiyor';
        return `${entry.timestamp.split(' ')[0]}#${vardiya}#${kalibre}`;
    });

    const getMetricValue = (entry: ProductionEntry, role: 'primary' | 'secondary' | 'scrap' | 'secondary_scrap' | 'Toplam'): number => {
        const machine = machines.find(m => m.name === entry.machine);
        if (!machine) return 0;
        
        if (role === 'Toplam') {
             const toplamMetric = machine.metricDefinitions.find(def => def.role === 'Toplam');
             if(toplamMetric) return Number(entry.metrics[toplamMetric.name]) || 0;
        }
        
        const rolesToSum = role === 'primary' ? ['primary', 'secondary'] : [role];
        if(role === 'scrap') rolesToSum.push('secondary_scrap');

        return machine.metricDefinitions
            .filter(def => rolesToSum.includes(def.role as any))
            .reduce((sum, def) => sum + (Number(entry.metrics[def.name]) || 0), 0);
    };

    const reportData = Object.entries(groupedByDateVardiyaKalibre).map(([key, groupEntries]) => {
        const [date, vardiya, kalibre] = key.split('#');
        const hat1Data: Record<string, DepartmentMetrics> = {};
        const hat2Data: Record<string, DepartmentMetrics> = {};

        kapsulDepartments.forEach(dept => {
            hat1Data[dept.name] = { uretim: 0, hurda: 0 };
            hat2Data[dept.name] = { uretim: 0, hurda: 0 };
        });

        groupEntries.forEach(entry => {
            const machine = machines.find(m => m.name === entry.machine);
            if (!machine) return;

            const uretim = getMetricValue(entry, 'Toplam') || getMetricValue(entry, 'primary');
            const hurda = getMetricValue(entry, 'scrap');

            if (machine.name.includes('1.Hat')) {
                hat1Data[machine.department].uretim += uretim;
                hat1Data[machine.department].hurda += hurda;
            } else if (machine.name.includes('2.Hat')) {
                hat2Data[machine.department].uretim += uretim;
                hat2Data[machine.department].hurda += hurda;
            }
        });

        return { date, vardiya, kalibre, hat1: hat1Data, hat2: hat2Data };
    });

    const totals = { hat1: {} as Record<string, DepartmentMetrics>, hat2: {} as Record<string, DepartmentMetrics> };
    kapsulDepartments.forEach(dept => {
      totals.hat1[dept.name] = { uretim: 0, hurda: 0 };
      totals.hat2[dept.name] = { uretim: 0, hurda: 0 };
    });

    reportData.forEach(row => {
      kapsulDepartments.forEach(dept => {
        totals.hat1[dept.name].uretim += row.hat1[dept.name].uretim;
        totals.hat1[dept.name].hurda += row.hat1[dept.name].hurda;
        totals.hat2[dept.name].uretim += row.hat2[dept.name].uretim;
        totals.hat2[dept.name].hurda += row.hat2[dept.name].hurda;
      });
    });

    return { reportData, totals };
  }, [kapsulDepartments]);


  const handleGenerateReport = async () => {
    if (!date || !date.from) {
      toast({ title: "Tarih Gerekli", description: "Lütfen bir tarih aralığı seçin.", variant: "destructive" });
      return;
    }
    setIsLoading(true);
    setWasReportGenerated(true);

    // Fetch entries for the selected date range and category
    await fetchAndSetProductionEntries({
      date: { from: date.from, to: date.to || date.from },
      selectedCategory: "Kapsül Montaj",
      selectedHat: "all",
      selectedDepartment: "all",
      selectedMachine: "all",
      selectedWorkOrder: "all",
    });

    // The useEffect will handle processing when productionEntries updates
  };

  React.useEffect(() => {
    if (wasReportGenerated) {
        const { reportData, totals } = processEntries(productionEntries, machines, departments);
        setReportData(reportData);
        setReportTotals(totals);
        setIsLoading(false);
    }
  }, [productionEntries, wasReportGenerated, processEntries, machines, departments]);

  const setQuickDateRange = (range: 'today' | 'this_week' | 'this_month') => {
    const today = new Date();
    if (range === 'today') {
      setDate({ from: today, to: today });
    } else if (range === 'this_week') {
      setDate({ from: startOfWeek(today, { weekStartsOn: 1 }), to: today });
    } else if (range === 'this_month') {
        setDate({ from: startOfMonth(today), to: endOfMonth(today) });
    }
  };

  const renderTableCell = (value: number) => (
    <TableCell className="text-center p-2 border-l">{value > 0 ? value.toLocaleString('tr-TR') : '-'}</TableCell>
  );

  const renderOkCell = (uretim: number, hurda: number) => {
    const ok = uretim - hurda;
    return <TableCell className="text-center p-2 border-l font-semibold">{ok > 0 ? ok.toLocaleString('tr-TR') : '-'}</TableCell>
  }
  
  const renderVerimCell = (uretim: number, hurda: number) => {
    const verim = uretim > 0 ? ((uretim - hurda) / uretim) * 100 : 0;
    return <TableCell className={cn("text-center p-2 border-l font-bold", verim < 90 ? 'text-red-600' : 'text-green-600' )}>{verim > 0 ? `%${verim.toFixed(2).replace('.', ',')}` : '-'}</TableCell>
  }

  const allDataLoaded = dataLoaded.machines && dataLoaded.departments && dataLoaded.hats;
  
  if (!allDataLoaded) {
    return (
        <div className="flex h-full w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <Card>
        <CardHeader>
          <CardTitle>Kapsül Raporu</CardTitle>
          <CardDescription>Kapsül Montaj Fabrikası için üretim verilerini filtreleyin ve görüntüleyin.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-2 p-4 border rounded-lg bg-muted/50">
            <div className="space-y-1">
              <Label>Tarih Aralığı</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button id="date" variant={"outline"} className={cn("w-[260px] justify-start text-left font-normal bg-background", !date && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date?.from ? (date.to ? (<>{format(date.from, "d MMM, yyyy", { locale: tr })} - {format(date.to, "d MMM, yyyy", { locale: tr })}</>) : (format(date.from, "d MMM, yyyy", { locale: tr }))) : (<span>Tarih aralığı seçin</span>)}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar initialFocus mode="range" defaultMonth={date?.from} selected={date} onSelect={setDate} numberOfMonths={2} locale={tr} />
                </PopoverContent>
              </Popover>
            </div>
            <div className="flex items-center gap-2 border-l pl-4 ml-4">
                 <Button onClick={handleGenerateReport} disabled={isLoading}>
                    {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                    Raporu Oluştur
                </Button>
                 <Button variant="outline" onClick={() => setQuickDateRange('today')}>Günlük</Button>
                 <Button variant="outline" onClick={() => setQuickDateRange('this_week')}>Haftalık</Button>
                 <Button variant="outline" onClick={() => setQuickDateRange('this_month')}>Aylık</Button>
            </div>
          </div>
        </CardContent>
      </Card>
      
        {isLoading && (
            <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        )}
        {wasReportGenerated && !isLoading && (
            reportData.length > 0 ? (
            <Card>
                <CardHeader>
                    <CardTitle>Üretim Verileri</CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                    <Table className="min-w-full border-collapse border">
                        <TableHeader>
                            <TableRow className="bg-muted/50">
                                <TableHead className="text-center p-2 sticky left-0 bg-muted z-20" rowSpan={2}>Tarih</TableHead>
                                <TableHead className="text-center p-2 sticky left-[120px] bg-muted z-20" rowSpan={2}>Vardiya</TableHead>
                                <TableHead className="text-center p-2 sticky left-[200px] bg-muted z-20" rowSpan={2}>Kalibre</TableHead>
                                {kapsulDepartments.map(dept => (
                                    <TableHead key={dept.id} colSpan={6} className="text-center p-2 border-l">{dept.name}</TableHead>
                                ))}
                                <TableHead className="text-center p-2 border-l" colSpan={2}>Genel Toplam (1.Hat)</TableHead>
                                <TableHead className="text-center p-2 border-l" colSpan={2}>Genel Toplam (2.Hat)</TableHead>
                            </TableRow>
                            <TableRow className="bg-muted/50">
                                {kapsulDepartments.map(dept => (
                                    <React.Fragment key={`${dept.id}-metrics`}>
                                        <TableHead className="text-center p-2 border-l">1.Hat Üretim</TableHead>
                                        <TableHead className="text-center p-2 border-l">2.Hat Üretim</TableHead>
                                        <TableHead className="text-center p-2 border-l">1.Hat Hurda</TableHead>
                                        <TableHead className="text-center p-2 border-l">2.Hat Hurda</TableHead>
                                        <TableHead className="text-center p-2 border-l">1.Hat OK</TableHead>
                                        <TableHead className="text-center p-2 border-l">2.Hat OK</TableHead>
                                    </React.Fragment>
                                ))}
                                <TableHead className="text-center p-2 border-l">OK</TableHead>
                                <TableHead className="text-center p-2 border-l">Verim</TableHead>
                                <TableHead className="text-center p-2 border-l">OK</TableHead>
                                <TableHead className="text-center p-2 border-l">Verim</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {reportData.map((row, index) => {
                                const totalHat1Uretim = kapsulDepartments.reduce((sum, dept) => sum + row.hat1[dept.name].uretim, 0);
                                const totalHat1Hurda = kapsulDepartments.reduce((sum, dept) => sum + row.hat1[dept.name].hurda, 0);
                                const totalHat2Uretim = kapsulDepartments.reduce((sum, dept) => sum + row.hat2[dept.name].uretim, 0);
                                const totalHat2Hurda = kapsulDepartments.reduce((sum, dept) => sum + row.hat2[dept.name].hurda, 0);
                                
                                return (
                                <TableRow key={index}>
                                    <TableCell className="font-medium sticky left-0 bg-background z-10">{row.date}</TableCell>
                                    <TableCell className="text-center sticky left-[120px] bg-background z-10">{row.vardiya}</TableCell>
                                    <TableCell className="text-center sticky left-[200px] bg-background z-10">{row.kalibre}</TableCell>
                                    {kapsulDepartments.map(dept => (
                                        <React.Fragment key={`${dept.id}-data`}>
                                            {renderTableCell(row.hat1[dept.name].uretim)}
                                            {renderTableCell(row.hat2[dept.name].uretim)}
                                            {renderTableCell(row.hat1[dept.name].hurda)}
                                            {renderTableCell(row.hat2[dept.name].hurda)}
                                            {renderOkCell(row.hat1[dept.name].uretim, row.hat1[dept.name].hurda)}
                                            {renderOkCell(row.hat2[dept.name].uretim, row.hat2[dept.name].hurda)}
                                        </React.Fragment>
                                    ))}
                                    {renderOkCell(totalHat1Uretim, totalHat1Hurda)}
                                    {renderVerimCell(totalHat1Uretim, totalHat1Hurda)}
                                    {renderOkCell(totalHat2Uretim, totalHat2Hurda)}
                                    {renderVerimCell(totalHat2Uretim, totalHat2Hurda)}
                                </TableRow>
                                )
                            })}
                            {/* TOTAL ROW */}
                            <TableRow className="bg-muted/80 font-bold">
                                <TableCell colSpan={3} className="text-center sticky left-0 bg-muted z-10">AY TOPLAMI</TableCell>
                                 {kapsulDepartments.map(dept => (
                                    <React.Fragment key={`${dept.id}-total`}>
                                        {renderTableCell(reportTotals.hat1[dept.name].uretim)}
                                        {renderTableCell(reportTotals.hat2[dept.name].uretim)}
                                        {renderTableCell(reportTotals.hat1[dept.name].hurda)}
                                        {renderTableCell(reportTotals.hat2[dept.name].hurda)}
                                        {renderOkCell(reportTotals.hat1[dept.name].uretim, reportTotals.hat1[dept.name].hurda)}
                                        {renderOkCell(reportTotals.hat2[dept.name].uretim, reportTotals.hat2[dept.name].hurda)}
                                    </React.Fragment>
                                ))}
                                {renderOkCell(
                                    _.sumBy(Object.values(reportTotals.hat1), 'uretim'),
                                    _.sumBy(Object.values(reportTotals.hat1), 'hurda')
                                )}
                                {renderVerimCell(
                                    _.sumBy(Object.values(reportTotals.hat1), 'uretim'),
                                    _.sumBy(Object.values(reportTotals.hat1), 'hurda')
                                )}
                                {renderOkCell(
                                    _.sumBy(Object.values(reportTotals.hat2), 'uretim'),
                                    _.sumBy(Object.values(reportTotals.hat2), 'hurda')
                                )}
                                {renderVerimCell(
                                    _.sumBy(Object.values(reportTotals.hat2), 'uretim'),
                                    _.sumBy(Object.values(reportTotals.hat2), 'hurda')
                                )}
                            </TableRow>
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
            ) : (
                <div className="text-center py-16 text-muted-foreground">Seçilen kriterlere uygun kayıt bulunamadı.</div>
            )
        )}
    </div>
  );
}
