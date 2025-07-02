
"use client"

import * as React from "react"
import { useStore, type ProductionEntry, type Machine } from "@/lib/store"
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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ArrowUpDown, ChevronDown, ChevronUp } from "lucide-react"
import { parseTurkishDate } from "@/lib/utils"

// Define the shape of our report data
type DetailedReportRow = {
  id: string;
  machine: string;
  department: string;
  operator: string;
  timestamp: string;
  metrics: Record<string, number>;
  netProduction: number;
  efficiency: number; // percentage
};

export default function DetailedReportsPage() {
  const { productionEntries, machines } = useStore();

  // State for interactivity
  const [sorting, setSorting] = React.useState<{ id: string, desc: boolean }[]>([]);
  const [columnFilters, setColumnFilters] = React.useState<{ id: string, value: any }[]>([]);
  const [columnVisibility, setColumnVisibility] = React.useState<Record<string, boolean>>({
      id: false,
      department: true,
  });
  const [pagination, setPagination] = React.useState({ pageIndex: 0, pageSize: 15 });

  const allMetricKeys = React.useMemo(() => {
    const keys = new Set<string>();
    machines.forEach(machine => {
        machine.outputTypes?.forEach(key => keys.add(key));
    });
    return Array.from(keys);
  }, [machines]);

  // Memoize data processing
  const data = React.useMemo((): DetailedReportRow[] => {
    const machinesByName = new Map(machines.map(m => [m.name, m]));
    
    return productionEntries.map(entry => {
      const machine = machinesByName.get(entry.machine);
      if (!machine || !machine.outputTypes || machine.outputTypes.length === 0) {
        return {
          id: entry.id,
          machine: entry.machine,
          department: "Bilinmiyor",
          operator: entry.operator,
          timestamp: entry.timestamp,
          metrics: entry.metrics,
          netProduction: 0,
          efficiency: 0,
        };
      }

      const primaryMetricName = machine.outputTypes[0];
      const primaryValue = entry.metrics[primaryMetricName] || 0;
      const scrapValue = machine.outputTypes
          .slice(1)
          .reduce((sum, type) => sum + (entry.metrics[type] || 0), 0);
      
      const netProduction = primaryValue - scrapValue;
      const efficiency = primaryValue > 0 ? (netProduction / primaryValue) * 100 : 0;
      
      return {
        id: entry.id,
        machine: entry.machine,
        department: machine.department,
        operator: entry.operator,
        timestamp: entry.timestamp,
        metrics: entry.metrics,
        netProduction: netProduction,
        efficiency: efficiency,
      };
    });
  }, [productionEntries, machines]);

  // Memoize filtering
  const filteredData = React.useMemo(() => {
    const globalFilter = (columnFilters.find(f => f.id === 'global')?.value || '').toLowerCase();
    
    if (!globalFilter) return data;

    return data.filter(row => {
        return row.machine.toLowerCase().includes(globalFilter) ||
               row.department.toLowerCase().includes(globalFilter) ||
               row.operator.toLowerCase().includes(globalFilter);
    });
  }, [data, columnFilters]);

  // Memoize sorting
  const sortedData = React.useMemo(() => {
    const sorted = [...filteredData];
    if (sorting.length > 0) {
      const sortConfig = sorting[0];
      sorted.sort((a, b) => {
        let valA: any;
        let valB: any;

        const baseFields = ['id', 'machine', 'department', 'operator', 'timestamp', 'netProduction', 'efficiency'];
        if (baseFields.includes(sortConfig.id)) {
            valA = (a as any)[sortConfig.id];
            valB = (b as any)[sortConfig.id];
        } else {
            valA = a.metrics[sortConfig.id] || 0;
            valB = b.metrics[sortConfig.id] || 0;
        }

        // Handle date sorting for timestamp
        if (sortConfig.id === 'timestamp') {
          valA = parseTurkishDate(valA).getTime();
          valB = parseTurkishDate(valB).getTime();
        }

        if (valA < valB) return sortConfig.desc ? 1 : -1;
        if (valA > valB) return sortConfig.desc ? -1 : 1;
        return 0;
      });
    }
    return sorted;
  }, [filteredData, sorting]);

  // Memoize pagination
  const paginatedData = React.useMemo(() => {
    const start = pagination.pageIndex * pagination.pageSize;
    const end = start + pagination.pageSize;
    return sortedData.slice(start, end);
  }, [sortedData, pagination]);

  const pageCount = Math.ceil(sortedData.length / pagination.pageSize);

  const handleSort = (columnId: string) => {
    setSorting(prev => {
        const existingSort = prev.find(s => s.id === columnId);
        if (existingSort) {
            if (!existingSort.desc) {
                return [{ id: columnId, desc: true }];
            }
            return []; // cycle off
        }
        return [{ id: columnId, desc: false }];
    });
  };
  
  const getSortIcon = (columnId: string) => {
      const sort = sorting.find(s => s.id === columnId);
      if (!sort) return <ArrowUpDown className="ml-2 h-4 w-4 text-muted-foreground/50" />;
      return sort.desc ? <ChevronDown className="ml-2 h-4 w-4" /> : <ChevronUp className="ml-2 h-4 w-4" />;
  }

  const columns = React.useMemo(() => {
    const baseColumns = [
      { id: 'timestamp', header: 'Tarih' },
      { id: 'machine', header: 'Makine' },
      { id: 'department', header: 'Bölüm' },
      { id: 'operator', header: 'Operatör' },
    ];

    const metricColumns = allMetricKeys.map(key => ({
        id: key,
        header: key,
    }));

    const calculatedColumns = [
      { id: 'netProduction', header: 'Net Sağlam' },
      { id: 'efficiency', header: 'Verimlilik (%)' },
    ];

    return [...baseColumns, ...metricColumns, ...calculatedColumns];
  }, [allMetricKeys]);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-bold">Detaylı Raporlar</h1>
        <p className="text-muted-foreground">
          Üretim verilerini interaktif bir tablo üzerinde analiz edin, filtreleyin ve gruplayın.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Üretim Analiz Tablosu</CardTitle>
          <CardDescription>
            Aşağıdaki tablo, tüm üretim girişlerini birleştirerek detaylı analiz imkanı sunar. Sütun başlıklarına tıklayarak sıralama yapabilir, arama kutusunu kullanarak filtreleyebilirsiniz.
          </CardDescription>
        </CardHeader>
        <CardContent>
            <div className="flex items-center py-4">
                <Input
                    placeholder="Makine, bölüm veya operatör ara..."
                    value={(columnFilters.find(f => f.id === 'global')?.value) || ''}
                    onChange={(event) => setColumnFilters([{ id: 'global', value: event.target.value }])}
                    className="max-w-sm"
                />
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="ml-auto">
                        Sütunlar <ChevronDown className="ml-2 h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        {columns.map((column) => (
                            <DropdownMenuCheckboxItem
                                key={column.id}
                                className="capitalize"
                                checked={columnVisibility[column.id] ?? true}
                                onCheckedChange={(value) =>
                                    setColumnVisibility((prev) => ({
                                        ...prev,
                                        [column.id]: !!value,
                                    }))
                                }
                            >
                                {column.header}
                            </DropdownMenuCheckboxItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
           <div className="rounded-md border">
            <Table>
                <TableHeader>
                    <TableRow>
                    {columns.map(column => {
                        if (columnVisibility[column.id] === false) return null;
                        return (
                            <TableHead key={column.id}>
                                <Button
                                    variant="ghost"
                                    onClick={() => handleSort(column.id)}
                                    className="px-2"
                                >
                                    {column.header}
                                    {getSortIcon(column.id)}
                                </Button>
                            </TableHead>
                        )
                    })}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {paginatedData.length ? (
                        paginatedData.map((row) => (
                        <TableRow key={row.id}>
                            {columns.map(column => {
                                if (columnVisibility[column.id] === false) return null;
                                
                                let cellContent: any;
                                const baseFields = ['id', 'machine', 'department', 'operator', 'timestamp', 'netProduction', 'efficiency'];
                                if (baseFields.includes(column.id)) {
                                    cellContent = (row as any)[column.id];
                                } else {
                                    // Assumes it's a metric column
                                    cellContent = row.metrics[column.id] || 0;
                                }

                                if (column.id === 'efficiency') {
                                    cellContent = `${cellContent.toFixed(1)}%`;
                                } else if (typeof cellContent === 'number') {
                                    cellContent = cellContent.toLocaleString('tr-TR');
                                }

                                return <TableCell key={column.id} className="py-3 px-4">{cellContent}</TableCell>
                            })}
                        </TableRow>
                        ))
                    ) : (
                        <TableRow>
                        <TableCell colSpan={columns.length} className="h-24 text-center">
                            Sonuç bulunamadı.
                        </TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
           </div>
           <div className="flex items-center justify-end space-x-2 py-4">
                <div className="flex-1 text-sm text-muted-foreground">
                    Toplam {sortedData.length} kayıttan {Math.min(pagination.pageIndex * pagination.pageSize + 1, sortedData.length)}-{Math.min((pagination.pageIndex + 1) * pagination.pageSize, sortedData.length)} arası gösteriliyor.
                </div>
                <div className="space-x-2">
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPagination(p => ({ ...p, pageIndex: p.pageIndex - 1 }))}
                    disabled={pagination.pageIndex === 0}
                >
                    Önceki
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPagination(p => ({ ...p, pageIndex: p.pageIndex + 1 }))}
                    disabled={pagination.pageIndex >= pageCount - 1}
                >
                    Sonraki
                </Button>
                </div>
            </div>
        </CardContent>
      </Card>
    </div>
  )
}
