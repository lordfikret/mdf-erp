
"use client"

import * as React from "react"
import { useStore, type ChemicalLog } from "@/lib/store"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Loader2, ArrowUpCircle, ArrowDownCircle, Warehouse, Beaker, Package, MoreHorizontal, Printer, Download, Trash2, Edit, Calendar as CalendarIcon } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts"
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart"
import { subDays, format, startOfDay, isAfter, parseISO, endOfDay } from "date-fns"
import { tr } from 'date-fns/locale'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { renderToStaticMarkup } from 'react-dom/server';
import * as XLSX from "xlsx"
import { type DateRange } from "react-day-picker"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"

const WAREHOUSE_53_PRODUCTS = ['Kurşun Stifnat (Kova)', 'Tetrazen (Kova)'];
const WAREHOUSE_54_PRODUCTS = ['9mm Ecza (Şarj)', '5.56mm Ecza (Şarj)', '7.62mm Ecza (Şarj)'];
const ALL_PRODUCTS = [...WAREHOUSE_53_PRODUCTS, ...WAREHOUSE_54_PRODUCTS];

const SummaryCard = ({ title, products, logs }: { title: string, products: Record<string, number>, logs: ChemicalLog[]}) => {
    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{title}</CardTitle>
                <Warehouse className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
                {Object.entries(products).map(([name, total]) => (
                    <div key={name} className="flex justify-between items-center border-b py-2 last:border-none">
                        <div className="flex items-center gap-2">
                             <Package className="h-4 w-4 text-muted-foreground" />
                             <span>{name}</span>
                        </div>
                        <div className="text-xl font-bold">{total.toLocaleString('tr-TR')}</div>
                    </div>
                ))}
            </CardContent>
        </Card>
    );
};

const WeeklyStockChart = ({ data }: { data: any[] }) => {
  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Grafik için yeterli veri bulunamadı.</p>
      </div>
    );
  }

  const chartConfig = {
      'Kurşun Stifnat (Kova)': { label: "Kurşun Stifnat (Kova)", color: "url(#colorKursunStifnat)" },
      'Tetrazen (Kova)': { label: "Tetrazen (Kova)", color: "url(#colorTetrazen)" },
      '9mm Ecza (Şarj)': { label: "9mm Ecza (Şarj)", color: "url(#color9mm)" },
      '5.56mm Ecza (Şarj)': { label: "5.56mm Ecza (Şarj)", color: "url(#color556mm)" },
      '7.62mm Ecza (Şarj)': { label: "7.62mm Ecza (Şarj)", color: "url(#color762mm)" },
  }

  return (
    <ChartContainer config={chartConfig} className="min-h-[300px] w-full">
        <ResponsiveContainer>
            <BarChart data={data}>
                 <defs>
                    <linearGradient id="colorKursunStifnat" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="#f97316" stopOpacity={0.8}/>
                    </linearGradient>
                    <linearGradient id="colorTetrazen" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#d1d5db" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="#9ca3af" stopOpacity={0.8}/>
                    </linearGradient>
                    <linearGradient id="color9mm" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22c55e" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="#16a34a" stopOpacity={0.8}/>
                    </linearGradient>
                     <linearGradient id="color556mm" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="#dc2626" stopOpacity={0.8}/>
                    </linearGradient>
                    <linearGradient id="color762mm" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0.8}/>
                    </linearGradient>
                </defs>
                <CartesianGrid vertical={false} />
                <XAxis
                dataKey="name"
                stroke="#888888"
                fontSize={12}
                tickLine={false}
                axisLine={false}
                />
                <YAxis
                stroke="#888888"
                fontSize={12}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value) => value.toLocaleString('tr-TR')}
                />
                <Tooltip content={<ChartTooltipContent formatter={(value, name) => [`${(value as number).toLocaleString('tr-TR')}`, name]} />} />
                <Legend />
                {Object.keys(chartConfig).map((productName) => (
                    <Bar key={productName} dataKey={productName} fill={chartConfig[productName as keyof typeof chartConfig].color} radius={[4, 4, 0, 0]} />
                ))}
            </BarChart>
        </ResponsiveContainer>
    </ChartContainer>
  );
};

const PrintableTable = ({ logs }: { logs: ChemicalLog[] }) => (
    <div className="printable-table bg-white text-black p-4">
        <h1 className="text-2xl font-bold mb-4 text-center">Kimyasal Depo Hareket Geçmişi</h1>
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Depo</TableHead>
                    <TableHead>Ürün</TableHead>
                    <TableHead>İşlem</TableHead>
                    <TableHead>Miktar</TableHead>
                    <TableHead>Kullanıcı</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {logs.map(log => (
                    <TableRow key={log.id}>
                        <TableCell>{new Date(log.timestamp).toLocaleString('tr-TR')}</TableCell>
                        <TableCell>{log.warehouseId}. Depo</TableCell>
                        <TableCell>{log.productName}</TableCell>
                        <TableCell>{log.type.charAt(0).toUpperCase() + log.type.slice(1)}</TableCell>
                        <TableCell>{log.type === 'giriş' ? '+' : '-'}{log.quantity.toLocaleString('tr-TR')}</TableCell>
                        <TableCell>{log.userName}</TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    </div>
);

const PrintDialog = ({
    open,
    onOpenChange,
    children,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    children: React.ReactNode;
}) => {
    const handlePrint = () => {
        const content = renderToStaticMarkup(children);
        const printWindow = window.open('', '', 'height=800,width=1200');
        if (printWindow) {
            printWindow.document.write('<html><head><title>Geçmiş Yazdır</title>');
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
            printWindow.document.focus();
            printWindow.document.print();
            printWindow.close();
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>Yazdırma Önizlemesi</DialogTitle>
                </DialogHeader>
                <div className="max-h-[60vh] overflow-auto border rounded-md">
                    <div>{children}</div>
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


export default function KimyasalDepoPage() {
  const { chemicalLogs, fetchChemicalLogs, addChemicalLog, updateChemicalLog, deleteChemicalLog, dataLoaded, hasPermission } = useStore();
  const { toast } = useToast();

  const [isDialogOpen, setDialogOpen] = React.useState(false);
  const [dialogData, setDialogData] = React.useState<{
    id?: string;
    warehouseId: '53' | '54';
    productName: string;
    type: 'giriş' | 'çıkış';
    quantity: string;
  } | null>(null);
  
  const [isAlertOpen, setIsAlertOpen] = React.useState(false);
  const [logToDelete, setLogToDelete] = React.useState<string | null>(null);
  const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);
  
  // Pagination and date filter state
  const [currentPage, setCurrentPage] = React.useState(1);
  const itemsPerPage = 10;
  const [date, setDate] = React.useState<DateRange | undefined>({
      from: subDays(new Date(), 30),
      to: new Date(),
  });

  const canAdd = hasPermission('add_chemical_warehouse');
  const canRemove = hasPermission('remove_chemical_warehouse');
  const canManageFully = hasPermission('manage_users');

  React.useEffect(() => {
    fetchChemicalLogs();
  }, [fetchChemicalLogs]);

  const inventorySummary = React.useMemo(() => {
    const inventory = {
      '53': WAREHOUSE_53_PRODUCTS.reduce((acc, p) => ({ ...acc, [p]: 0 }), {} as Record<string, number>),
      '54': WAREHOUSE_54_PRODUCTS.reduce((acc, p) => ({ ...acc, [p]: 0 }), {} as Record<string, number>),
    };
    chemicalLogs.forEach(log => {
      const { warehouseId, productName, quantity, type } = log;
      if (inventory[warehouseId] && inventory[warehouseId][productName] !== undefined) {
        if (type === 'giriş') {
          inventory[warehouseId][productName] += quantity;
        } else {
          inventory[warehouseId][productName] -= quantity;
        }
      }
    });
    return inventory;
  }, [chemicalLogs]);

  const sortedLogs = React.useMemo(() => {
    return [...chemicalLogs].sort((a,b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [chemicalLogs]);
  
  const filteredLogs = React.useMemo(() => {
      if (!date?.from) return sortedLogs;
      
      const fromDate = startOfDay(date.from);
      const toDate = date.to ? endOfDay(date.to) : endOfDay(date.from);
      
      return sortedLogs.filter(log => {
          const logDate = parseISO(log.timestamp);
          return logDate >= fromDate && logDate <= toDate;
      });
  }, [sortedLogs, date]);
  
  const paginatedLogs = React.useMemo(() => {
      const startIndex = (currentPage - 1) * itemsPerPage;
      return filteredLogs.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredLogs, currentPage, itemsPerPage]);

  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage);


  const weeklyChartData = React.useMemo(() => {
    const today = new Date();
    const weeklyData: any[] = [];
    
    // Start with today's live inventory
    const currentInventory = { ...inventorySummary['53'], ...inventorySummary['54'] };
    weeklyData.push({
        name: 'Bugün',
        ...currentInventory
    });

    // Calculate closing stock for the past 6 days
    for (let i = 1; i <= 6; i++) {
        const day = subDays(today, i);
        const dayEnd = endOfDay(day);

        const dailyStock = { ...currentInventory };

        chemicalLogs.forEach(log => {
            const logDate = parseISO(log.timestamp);
            if (isAfter(logDate, dayEnd)) {
                if (log.type === 'giriş') {
                    dailyStock[log.productName] -= log.quantity;
                } else {
                    dailyStock[log.productName] += log.quantity;
                }
            }
        });
        
        weeklyData.unshift({
            name: format(day, 'EEE', { locale: tr }),
            ...dailyStock
        });
    }
    return weeklyData;
  }, [chemicalLogs, inventorySummary]);

  const handleOpenDialog = (type: 'create' | 'edit', data: Partial<ChemicalLog> & { type: 'giriş' | 'çıkış' }) => {
    setDialogData({
        id: data.id,
        warehouseId: data.warehouseId!,
        productName: data.productName!,
        type: data.type!,
        quantity: String(data.quantity || ""),
    });
    setDialogOpen(true);
  };
  
  const handleDeleteClick = (logId: string) => {
    setLogToDelete(logId);
    setIsAlertOpen(true);
  };
  
  const handleConfirmDelete = async () => {
    if (!logToDelete) return;
    try {
        await deleteChemicalLog(logToDelete);
        toast({ title: "Başarılı", description: "Kayıt başarıyla silindi." });
    } catch (e) {
        toast({ title: "Hata", description: "Kayıt silinirken bir hata oluştu.", variant: "destructive" });
    } finally {
        setIsAlertOpen(false);
        setLogToDelete(null);
    }
  };

  const handleConfirmAction = async () => {
    if (!dialogData) return;
    const quantity = parseFloat(dialogData.quantity);
    if (isNaN(quantity) || quantity <= 0) {
      toast({ title: "Geçersiz Miktar", description: "Lütfen geçerli bir miktar girin.", variant: "destructive" });
      return;
    }
    
    // Check if there is enough stock for 'çıkış'
    if (dialogData.type === 'çıkış' && !dialogData.id) { // Only check for new entries, not edits
      const currentStock = inventorySummary[dialogData.warehouseId][dialogData.productName] || 0;
      if (quantity > currentStock) {
        toast({ title: "Yetersiz Stok", description: `Depoda sadece ${currentStock} birim ${dialogData.productName} var.`, variant: "destructive" });
        return;
      }
    }

    try {
      if(dialogData.id) { // Editing
         await updateChemicalLog(dialogData.id, {
            warehouseId: dialogData.warehouseId,
            productName: dialogData.productName,
            quantity: quantity,
            type: dialogData.type,
         });
         toast({ title: "Başarılı", description: "Depo hareketi güncellendi." });
      } else { // Creating
         await addChemicalLog({
            warehouseId: dialogData.warehouseId,
            productName: dialogData.productName,
            quantity: quantity,
            type: dialogData.type,
         });
         toast({ title: "İşlem Başarılı", description: "Depo hareketi kaydedildi." });
      }
      setDialogOpen(false);
      setDialogData(null);
    } catch (error) {
      toast({ title: "Hata", description: "İşlem sırasında bir hata oluştu.", variant: "destructive" });
    }
  };
  
   const handleExport = () => {
        if (filteredLogs.length === 0) {
            toast({ title: "Veri Yok", description: "Dışa aktarılacak veri bulunamadı." });
            return;
        }
        const dataToExport = filteredLogs.map(s => ({
            'Tarih': new Date(s.timestamp).toLocaleString('tr-TR'),
            'Depo': `${s.warehouseId}. Depo`,
            'Ürün Adı': s.productName,
            'İşlem': s.type,
            'Miktar': s.quantity,
            'Kullanıcı': s.userName,
        }));
    
        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Depo Hareketleri");
        
        const colWidths = Object.keys(dataToExport[0]).map(key => ({
            wch: Math.max(key.length, ...dataToExport.map(row => String(row[key as keyof typeof row] || '').length)) + 2
        }));
        worksheet["!cols"] = colWidths;
    
        XLSX.writeFile(workbook, `DepoHareketleri_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

  if (!dataLoaded.chemicalLogs) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <div className="space-y-8">
        <Card>
          <CardHeader>
            <CardTitle>Depo Durum Özeti</CardTitle>
            <CardDescription>Depolardaki anlık kimyasal miktarları.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <SummaryCard title="53. Depo" products={inventorySummary['53']} logs={chemicalLogs} />
            <SummaryCard title="54. Depo" products={inventorySummary['54']} logs={chemicalLogs} />
          </CardContent>
        </Card>

        <div className="grid gap-8 md:grid-cols-2">
            <Card>
                <CardHeader>
                    <CardTitle>53. Depo İşlemleri</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    {WAREHOUSE_53_PRODUCTS.map(product => (
                        <div key={product} className="flex justify-between items-center p-3 border rounded-md">
                            <span className="font-medium">{product}</span>
                            <div className="flex gap-2">
                                <Button size="sm" onClick={() => handleOpenDialog('create', { warehouseId: '53', productName: product, type: 'giriş' })} disabled={!canAdd}>
                                    <ArrowUpCircle className="mr-2 h-4 w-4" /> Ekle
                                </Button>
                                <Button size="sm" variant="destructive" onClick={() => handleOpenDialog('create', { warehouseId: '53', productName: product, type: 'çıkış' })} disabled={!canRemove}>
                                    <ArrowDownCircle className="mr-2 h-4 w-4" /> Çıkar
                                </Button>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>54. Depo İşlemleri</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    {WAREHOUSE_54_PRODUCTS.map(product => (
                        <div key={product} className="flex justify-between items-center p-3 border rounded-md">
                            <span className="font-medium">{product}</span>
                            <div className="flex gap-2">
                                 <Button size="sm" onClick={() => handleOpenDialog('create', { warehouseId: '54', productName: product, type: 'giriş' })} disabled={!canAdd}>
                                    <ArrowUpCircle className="mr-2 h-4 w-4" /> Ekle
                                </Button>
                                <Button size="sm" variant="destructive" onClick={() => handleOpenDialog('create', { warehouseId: '54', productName: product, type: 'çıkış' })} disabled={!canRemove}>
                                    <ArrowDownCircle className="mr-2 h-4 w-4" /> Çıkar
                                </Button>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>
        </div>

        <Card>
            <CardHeader>
                <CardTitle>Haftalık Stok Durumu</CardTitle>
                <CardDescription>Son 6 günün kapanış ve bugünün anlık stok seviyeleri.</CardDescription>
            </CardHeader>
            <CardContent>
                <WeeklyStockChart data={weeklyChartData} />
            </CardContent>
        </Card>
        
        <Card>
            <CardHeader>
                <CardTitle>Depo Hareket Geçmişi</CardTitle>
                <div className="flex items-center justify-between">
                    <CardDescription>Yapılan tüm giriş ve çıkış işlemleri.</CardDescription>
                    <div className="flex items-center justify-end gap-2">
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button id="date" variant={"outline"} className={cn("w-[260px] justify-start text-left font-normal",!date && "text-muted-foreground")}>
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {date?.from ? ( date.to ? (<> {format(date.from, "d MMM, yyyy", { locale: tr })} - {format(date.to, "d MMM, yyyy", { locale: tr })} </>) : (format(date.from, "d MMM, yyyy", { locale: tr })) ) : ( <span>Tarih aralığı seçin</span> )}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="end">
                                <Calendar initialFocus mode="range" defaultMonth={date?.from} selected={date} onSelect={setDate} numberOfMonths={2} locale={tr}/>
                            </PopoverContent>
                        </Popover>
                        <Button onClick={() => setIsPrintDialogOpen(true)} variant="outline" disabled={filteredLogs.length === 0}>
                            <Printer className="mr-2 h-4 w-4" /> Yazdır
                        </Button>
                        <Button onClick={handleExport} variant="outline" disabled={filteredLogs.length === 0}>
                            <Download className="mr-2 h-4 w-4" />
                            Excel'e Aktar
                        </Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Tarih</TableHead>
                            <TableHead>Depo</TableHead>
                            <TableHead>Ürün</TableHead>
                            <TableHead>İşlem</TableHead>
                            <TableHead>Miktar</TableHead>
                            <TableHead>Kullanıcı</TableHead>
                            {canManageFully && <TableHead className="text-right">Eylemler</TableHead>}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {paginatedLogs.map(log => (
                            <TableRow key={log.id}>
                                <TableCell>{new Date(log.timestamp).toLocaleString('tr-TR')}</TableCell>
                                <TableCell>{log.warehouseId}. Depo</TableCell>
                                <TableCell>{log.productName}</TableCell>
                                <TableCell>
                                    <Badge variant={log.type === 'giriş' ? 'default' : 'destructive'} className={cn({'bg-green-600': log.type === 'giriş'})}>
                                        {log.type.charAt(0).toUpperCase() + log.type.slice(1)}
                                    </Badge>
                                </TableCell>
                                <TableCell className={cn("font-medium", log.type === 'giriş' ? "text-green-600" : "text-red-600")}>
                                    {log.type === 'giriş' ? '+' : '-'}{log.quantity.toLocaleString('tr-TR')}
                                </TableCell>
                                <TableCell>{log.userName}</TableCell>
                                {canManageFully && (
                                    <TableCell className="text-right">
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button aria-haspopup="true" size="icon" variant="ghost">
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                                <DropdownMenuItem onSelect={() => handleOpenDialog('edit', log as any)}>
                                                    <Edit className="mr-2 h-4 w-4"/> Düzenle
                                                </DropdownMenuItem>
                                                <DropdownMenuItem className="text-destructive focus:text-destructive-foreground" onSelect={() => handleDeleteClick(log.id)}>
                                                    <Trash2 className="mr-2 h-4 w-4"/> Sil
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </TableCell>
                                )}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                <div className="flex items-center justify-end space-x-2 py-4">
                    <div className="flex-1 text-sm text-muted-foreground">
                        Toplam {filteredLogs.length} kayıttan {((currentPage - 1) * itemsPerPage) + 1} - {Math.min(currentPage * itemsPerPage, filteredLogs.length)} arası gösteriliyor.
                    </div>
                    <div className="space-x-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                            disabled={currentPage === 1}
                        >
                            Önceki
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                            disabled={currentPage === totalPages || totalPages === 0}
                        >
                            Sonraki
                        </Button>
                    </div>
                </div>
            </CardContent>
        </Card>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>{dialogData?.id ? 'Hareketi Düzenle' : `${dialogData?.productName} - ${dialogData?.type === 'giriş' ? 'Depoya Ekle' : 'Depodan Çıkar'}`}</DialogTitle>
                <DialogDescription>
                    Lütfen {dialogData?.type === 'giriş' ? 'eklenecek' : 'çıkarılacak'} miktarı girin.
                </DialogDescription>
            </DialogHeader>
            <div className="py-4">
                <Label htmlFor="quantity">Miktar</Label>
                <Input
                    id="quantity"
                    type="number"
                    value={dialogData?.quantity || ""}
                    onChange={(e) => setDialogData(prev => prev ? { ...prev, quantity: e.target.value } : null)}
                    placeholder="0"
                />
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)}>İptal</Button>
                <Button onClick={handleConfirmAction}>{dialogData?.id ? 'Kaydet' : 'Onayla'}</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
        <AlertDialogContent>
            <AlertDialogHeader>
            <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
            <AlertDialogDescription>
                Bu depo hareket kaydı kalıcı olarak silinecektir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>Sil</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <PrintDialog 
        open={isPrintDialogOpen} 
        onOpenChange={setIsPrintDialogOpen}
      >
        <PrintableTable logs={filteredLogs} />
      </PrintDialog>
    </>
  );
}

    