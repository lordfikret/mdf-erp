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
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Loader2, ArrowUpCircle, ArrowDownCircle, Warehouse, Beaker, Package } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts"
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart"
import { subDays, format, startOfDay, endOfDay, isAfter, parseISO } from "date-fns"
import { tr } from 'date-fns/locale'


const WAREHOUSE_53_PRODUCTS = ['Kurşun Stifnat (Kova)', 'Tetrazen (Kova)'];
const WAREHOUSE_54_PRODUCTS = ['9mm Ecza (Şarj)', '5.56mm Ecza (Şarj)'];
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
      'Kurşun Stifnat (Kova)': { color: "hsl(var(--chart-1))" },
      'Tetrazen (Kova)': { color: "hsl(var(--chart-2))" },
      '9mm Ecza (Şarj)': { color: "hsl(var(--chart-3))" },
      '5.56mm Ecza (Şarj)': { color: "hsl(var(--chart-4))" },
  }

  return (
    <ChartContainer config={chartConfig} className="min-h-[300px] w-full">
        <ResponsiveContainer>
            <BarChart data={data}>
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


export default function KimyasalDepoPage() {
  const { chemicalLogs, fetchChemicalLogs, addChemicalLog, dataLoaded, hasPermission } = useStore();
  const { toast } = useToast();

  const [isDialogOpen, setDialogOpen] = React.useState(false);
  const [dialogData, setDialogData] = React.useState<{
    warehouseId: '53' | '54';
    productName: string;
    type: 'giriş' | 'çıkış';
    quantity: string;
  } | null>(null);
  
  const canManage = hasPermission('manage_shipments'); // TODO: Add a specific permission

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

  const weeklyChartData = React.useMemo(() => {
    const today = new Date();
    const weeklyData: any[] = [];
    const currentInventory = { ...inventorySummary['53'], ...inventorySummary['54'] };

    for (let i = 6; i >= 0; i--) {
      const day = subDays(today, i);
      const dayStart = startOfDay(day);

      // Start with a deep copy of the current inventory
      const dailyStock = { ...currentInventory };

      // Revert transactions that happened after this day
      chemicalLogs.forEach(log => {
        const logDate = parseISO(log.timestamp);
        if (isAfter(logDate, dayStart)) {
          if (log.type === 'giriş') {
            dailyStock[log.productName] -= log.quantity;
          } else {
            dailyStock[log.productName] += log.quantity;
          }
        }
      });
      
      weeklyData.push({
        name: format(day, 'EEE', { locale: tr }),
        ...dailyStock
      });
    }
    return weeklyData;
  }, [chemicalLogs, inventorySummary]);

  const handleOpenDialog = (warehouseId: '53' | '54', productName: string, type: 'giriş' | 'çıkış') => {
    setDialogData({ warehouseId, productName, type, quantity: "" });
    setDialogOpen(true);
  };

  const handleConfirmAction = async () => {
    if (!dialogData) return;
    const quantity = parseFloat(dialogData.quantity);
    if (isNaN(quantity) || quantity <= 0) {
      toast({ title: "Geçersiz Miktar", description: "Lütfen geçerli bir miktar girin.", variant: "destructive" });
      return;
    }
    
    // Check if there is enough stock for 'çıkış'
    if (dialogData.type === 'çıkış') {
      const currentStock = inventorySummary[dialogData.warehouseId][dialogData.productName] || 0;
      if (quantity > currentStock) {
        toast({ title: "Yetersiz Stok", description: `Depoda sadece ${currentStock} birim ${dialogData.productName} var.`, variant: "destructive" });
        return;
      }
    }

    try {
      await addChemicalLog({
        warehouseId: dialogData.warehouseId,
        productName: dialogData.productName,
        quantity: quantity,
        type: dialogData.type,
      });
      toast({ title: "İşlem Başarılı", description: "Depo hareketi kaydedildi." });
      setDialogOpen(false);
      setDialogData(null);
    } catch (error) {
      toast({ title: "Hata", description: "İşlem sırasında bir hata oluştu.", variant: "destructive" });
    }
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
                                <Button size="sm" onClick={() => handleOpenDialog('53', product, 'giriş')} disabled={!canManage}>
                                    <ArrowUpCircle className="mr-2 h-4 w-4" /> Ekle
                                </Button>
                                <Button size="sm" variant="destructive" onClick={() => handleOpenDialog('53', product, 'çıkış')} disabled={!canManage}>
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
                                 <Button size="sm" onClick={() => handleOpenDialog('54', product, 'giriş')} disabled={!canManage}>
                                    <ArrowUpCircle className="mr-2 h-4 w-4" /> Ekle
                                </Button>
                                <Button size="sm" variant="destructive" onClick={() => handleOpenDialog('54', product, 'çıkış')} disabled={!canManage}>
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
                <CardDescription>Son 7 gündeki günlük kapanış stok seviyeleri.</CardDescription>
            </CardHeader>
            <CardContent>
                <WeeklyStockChart data={weeklyChartData} />
            </CardContent>
        </Card>
        
        <Card>
            <CardHeader>
                <CardTitle>Depo Hareket Geçmişi</CardTitle>
                <CardDescription>Yapılan tüm giriş ve çıkış işlemleri.</CardDescription>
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
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {sortedLogs.map(log => (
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
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>{dialogData?.productName} - {dialogData?.type === 'giriş' ? 'Depoya Ekle' : 'Depodan Çıkar'}</DialogTitle>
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
                <Button onClick={handleConfirmAction}>Onayla</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
