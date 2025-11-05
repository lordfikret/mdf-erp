
"use client"

import * as React from "react"
import { useStore, type ProductionEntry, type Machine, type Department, type Hat } from "@/lib/store"
import { Button } from "@/components/ui/button"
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
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
import { Loader2, Settings2, Calendar as CalendarIcon, ArrowUpDown, ChevronDown, Search } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format, startOfWeek, startOfMonth } from "date-fns"
import { tr } from "date-fns/locale"
import { type DateRange } from "react-day-picker"
import { cn, parseTurkishDate } from "@/lib/utils"
import _ from "lodash"

type Column = {
  id: string
  label: string
  isMetric: boolean
}

export default function KapsulRaporu2Page() {
  const { machines, departments, hats, fetchMachines, fetchDepartments, fetchHats, dataLoaded, productionEntries, fetchAndSetProductionEntries } = useStore()
  const { toast } = useToast();

  // State for report configuration
  const [dateRange, setDateRange] = React.useState<DateRange | undefined>({
    from: new Date(),
    to: new Date(),
  })
  const [selectedMachines, setSelectedMachines] = React.useState<string[]>([])
  const [selectedMetrics, setSelectedMetrics] = React.useState<Record<string, string[]>>({})
  const [groupBy, setGroupBy] = React.useState<string>("gun")
  const [sortBy, setSortBy] = React.useState<{ id: string; desc: boolean }>({ id: "tarih", desc: true })

  // UI State
  const [isConfigOpen, setConfigOpen] = React.useState(false)
  const [isLoading, setIsLoading] = React.useState(false)

  // Data State
  const [reportData, setReportData] = React.useState<any[]>([])
  const [reportColumns, setReportColumns] = React.useState<Column[]>([])

  React.useEffect(() => {
    fetchMachines()
    fetchDepartments()
    fetchHats()
  }, [fetchMachines, fetchDepartments, fetchHats])

  const kapsulHats = React.useMemo(() => hats.filter(h => h.category === "Kapsül Montaj"), [hats])
  const kapsulDepartments = React.useMemo(() => departments.filter(d => kapsulHats.some(h => h.name === d.hat)), [departments, kapsulHats])
  const kapsulMachines = React.useMemo(() => machines.filter(m => kapsulDepartments.some(d => d.name === m.department)), [machines, kapsulDepartments])

  const handleGenerateReport = async () => {
    if (!dateRange || !dateRange.from) {
        toast({ title: "Hata", description: "Lütfen bir tarih aralığı seçin.", variant: "destructive" });
        return;
    }
    if (selectedMachines.length === 0) {
        toast({ title: "Hata", description: "Lütfen en az bir makine seçin.", variant: "destructive" });
        return;
    }

    setIsLoading(true);
    await fetchAndSetProductionEntries({
        date: dateRange,
        selectedCategory: 'Kapsül Montaj',
        selectedHat: 'all',
        selectedDepartment: 'all',
        selectedMachine: 'all',
        selectedWorkOrder: 'all'
    });
  }

  React.useEffect(() => {
    if (productionEntries.length > 0 && isLoading) {
        // This effect runs after fetchAndSetProductionEntries updates the store
        processReportData();
        setIsLoading(false);
    } else if (isLoading) {
        // This handles the case where fetch returns 0 entries
        setReportData([]);
        setIsLoading(false);
    }
  }, [productionEntries, isLoading]);


  const processReportData = () => {
    const newColumns: Column[] = [];
    if (groupBy === 'gun') newColumns.push({ id: 'tarih', label: 'Tarih', isMetric: false });
    if (groupBy === 'vardiya') newColumns.push({ id: 'vardiya', label: 'Vardiya', isMetric: false });
    if (groupBy === 'kalibre') newColumns.push({ id: 'kalibre', label: 'Kalibre', isMetric: false });

    selectedMachines.forEach(machineName => {
        const machineMetrics = selectedMetrics[machineName] || [];
        machineMetrics.forEach(metricName => {
            newColumns.push({ id: `${'${machineName}'}__${'${metricName}'}`, label: `${'${machineName}'} - ${'${metricName}'}`, isMetric: true });
        });
    });
    setReportColumns(newColumns);
    
    let groupingKeyFn: (entry: ProductionEntry) => string;
    let baseColumns: Record<string, any>;

    switch(groupBy) {
        case 'vardiya':
            groupingKeyFn = (entry) => entry.metrics['Vardiya'] as string || 'Bilinmiyor';
            baseColumns = { 'vardiya': (key: string) => key };
            break;
        case 'kalibre':
            groupingKeyFn = (entry) => entry.metrics['Kalibre'] as string || 'Bilinmiyor';
            baseColumns = { 'kalibre': (key: string) => key };
            break;
        case 'gun':
        default:
            groupingKeyFn = (entry) => parseTurkishDate(entry.timestamp).toLocaleDateString('tr-TR');
            baseColumns = { 'tarih': (key: string) => key };
            break;
    }

    const groupedData = _.groupBy(productionEntries, groupingKeyFn);
    
    const processedData = Object.entries(groupedData).map(([key, entries]) => {
        const row: any = baseColumns;
        
        Object.keys(baseColumns).forEach(col => {
            row[col] = baseColumns[col](key);
        });

        selectedMachines.forEach(machineName => {
            const machineEntries = entries.filter(e => e.machine === machineName);
            const machineMetrics = selectedMetrics[machineName] || [];
            
            machineMetrics.forEach(metricName => {
                const total = _.sumBy(machineEntries, entry => Number(entry.metrics[metricName]) || 0);
                row[`${'${machineName}'}__${'${metricName}'}`] = total;
            });
        });
        return row;
    });

    setReportData(processedData);
  }
  
  const setQuickDateRange = (range: 'today' | 'this_week' | 'this_month') => {
    const today = new Date();
    if (range === 'today') {
      setDateRange({ from: today, to: today });
    } else if (range === 'this_week') {
      setDateRange({ from: startOfWeek(today, { weekStartsOn: 1 }), to: new Date() });
    } else if (range === 'this_month') {
        setDateRange({ from: startOfMonth(today), to: new Date() });
    }
  };

  const allDataLoaded = dataLoaded.machines && dataLoaded.departments && dataLoaded.hats

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-bold">Dinamik Kapsül Raporu</h1>
        <p className="text-muted-foreground">
          Kendi özel raporlarınızı oluşturun, filtreleyin ve sıralayın.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle>Rapor Kontrol Paneli</CardTitle>
            <Button variant="outline" size="icon" onClick={() => setConfigOpen(!isConfigOpen)}>
              <Settings2 className="h-4 w-4" />
              <span className="sr-only">Raporu Yapılandır</span>
            </Button>
          </div>
          <CardDescription>
            Raporunuzda görünecek verileri ve sıralama düzenini seçin.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-4 p-4 border rounded-lg bg-muted/50">
            {/* Date Range Picker */}
            <div className="space-y-1">
              <Label>Tarih Aralığı</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button id="date" variant={"outline"} className={cn("w-[260px] justify-start text-left font-normal bg-background", !dateRange && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dateRange?.from ? (dateRange.to ? (<>{format(dateRange.from, "d MMM, yyyy", { locale: tr })} - {format(dateRange.to, "d MMM, yyyy", { locale: tr })}</>) : (format(dateRange.from, "d MMM, yyyy", { locale: tr }))) : (<span>Tarih aralığı seçin</span>)}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar initialFocus mode="range" defaultMonth={dateRange?.from} selected={dateRange} onSelect={setDateRange} numberOfMonths={2} locale={tr} />
                </PopoverContent>
              </Popover>
            </div>
             <div className="flex items-center gap-2 border-l pl-4">
                <Button variant="outline" size="sm" onClick={() => setQuickDateRange('today')}>Bugün</Button>
                <Button variant="outline" size="sm" onClick={() => setQuickDateRange('this_week')}>Bu Hafta</Button>
                <Button variant="outline" size="sm" onClick={() => setQuickDateRange('this_month')}>Bu Ay</Button>
            </div>
            {/* Group By */}
            <div className="space-y-1">
              <Label>Gruplama Kriteri</Label>
              <Select value={groupBy} onValueChange={setGroupBy}>
                <SelectTrigger className="w-[180px] bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="gun">Gün Bazında</SelectItem>
                  <SelectItem value="vardiya">Vardiya Bazında</SelectItem>
                  <SelectItem value="kalibre">Kalibre Bazında</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="border-l pl-4 ml-4">
               <Button onClick={handleGenerateReport} disabled={isLoading}>
                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                Raporu Oluştur
              </Button>
            </div>
          </div>
          
          {/* Collapsible Configuration */}
          {isConfigOpen && (
            <div className="p-4 border rounded-lg bg-muted/50 space-y-4">
                 <h3 className="text-lg font-medium">Sütunları Yapılandır</h3>
                 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    {kapsulMachines.map(machine => (
                        <div key={machine.id} className="p-3 border rounded-md bg-background">
                            <div className="flex items-center space-x-2 mb-2">
                                <input type="checkbox" id={`machine-${'${machine.id}'}`}
                                    checked={selectedMachines.includes(machine.name)}
                                    onChange={(e) => {
                                        const checked = e.target.checked;
                                        setSelectedMachines(prev => checked ? [...prev, machine.name] : prev.filter(m => m !== machine.name));
                                        if (!checked) {
                                            setSelectedMetrics(prev => {
                                                const newState = { ...prev };
                                                delete newState[machine.name];
                                                return newState;
                                            });
                                        }
                                    }}
                                />
                                <label htmlFor={`machine-${'${machine.id}'}`} className="font-semibold text-sm">{machine.name}</label>
                            </div>
                            {selectedMachines.includes(machine.name) && (
                                <div className="pl-4 mt-2 space-y-1 border-l ml-2">
                                    {machine.metricDefinitions.map(metric => (
                                        <div key={metric.name} className="flex items-center space-x-2 text-xs">
                                             <input type="checkbox" id={`metric-${'${machine.id}'}-${'${metric.name}'}`}
                                                checked={selectedMetrics[machine.name]?.includes(metric.name) || false}
                                                onChange={(e) => {
                                                    const checked = e.target.checked;
                                                    setSelectedMetrics(prev => ({
                                                        ...prev,
                                                        [machine.name]: checked
                                                            ? [...(prev[machine.name] || []), metric.name]
                                                            : (prev[machine.name] || []).filter(m => m !== metric.name)
                                                    }));
                                                }}
                                             />
                                             <label htmlFor={`metric-${'${machine.id}'}-${'${metric.name}'}`}>{metric.name}</label>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                 </div>
            </div>
          )}

        </CardContent>
      </Card>
      
      {/* Report Table */}
      <Card>
        <CardHeader>
          <CardTitle>Rapor Sonuçları</CardTitle>
          <CardDescription>
            Oluşturulan dinamik raporun sonuçları aşağıdadır. Sütun başlıklarına tıklayarak sıralayabilirsiniz.
          </CardDescription>
        </CardHeader>
        <CardContent>
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow>
                            {reportColumns.map(col => (
                                <TableHead key={col.id}>{col.label}</TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {isLoading ? (
                            <TableRow>
                                <TableCell colSpan={reportColumns.length || 1} className="h-24 text-center">
                                    <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                                </TableCell>
                            </TableRow>
                        ) : reportData.length > 0 ? (
                            reportData.map((row, index) => (
                                <TableRow key={index}>
                                    {reportColumns.map(col => (
                                        <TableCell key={col.id}>
                                            {typeof row[col.id] === 'number' ? row[col.id].toLocaleString('tr-TR') : row[col.id]}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={reportColumns.length || 1} className="h-24 text-center">
                                Rapor oluşturmak için yukarıdaki kontrolleri kullanın.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        </CardContent>
      </Card>

    </div>
  )
}
