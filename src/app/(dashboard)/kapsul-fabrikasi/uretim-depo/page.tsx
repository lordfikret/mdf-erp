"use client"

import * as React from "react"
import { useStore, type CapsuleInventory, type CapsuleInventoryLog } from "@/lib/store"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { Loader2, Package, ArrowDownToLine, History, Edit, ArrowUpCircle, ArrowDownCircle } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts"
import { ChartContainer, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"

const PRODUCTS = ['SP', 'SR', 'LR'] as const;
const TYPES = ['Bulk', 'Separatör'] as const;

const chartConfig = {
  quantity: {
    label: "Stok Miktarı",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;

export default function UretimDepoPage() {
  const {
    capsuleInventory,
    capsuleInventoryLogs,
    updateCapsuleInventory,
    withdrawFromCapsuleInventory,
    fetchCapsuleInventory,
    fetchCapsuleInventoryLogs,
    dataLoaded,
    hasPermission
  } = useStore();
  const { toast } = useToast();

  const [isWithdrawDialogOpen, setWithdrawDialogOpen] = React.useState(false);
  const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
  const [selectedItem, setSelectedItem] = React.useState<CapsuleInventory | null>(null);
  const [actionQuantity, setActionQuantity] = React.useState("");
  const [actionDescription, setActionDescription] = React.useState("");

  const canManage = hasPermission('manage_capsule_inventory');

  React.useEffect(() => {
    fetchCapsuleInventory();
    fetchCapsuleInventoryLogs();
  }, [fetchCapsuleInventory, fetchCapsuleInventoryLogs]);

  const handleWithdraw = async () => {
    if (!selectedItem || !actionQuantity || !actionDescription) {
      toast({ title: "Hata", description: "Lütfen miktar ve açıklama girin.", variant: "destructive" });
      return;
    }
    const qty = parseInt(actionQuantity, 10);
    if (isNaN(qty) || qty <= 0) {
      toast({ title: "Hata", description: "Geçerli bir miktar girin.", variant: "destructive" });
      return;
    }
    if (qty > selectedItem.quantity) {
      toast({ title: "Hata", description: "Depoda bu kadar ürün bulunmuyor.", variant: "destructive" });
      return;
    }

    try {
      await withdrawFromCapsuleInventory(selectedItem.id, qty, actionDescription);
      toast({ title: "Başarılı", description: "Ürün çıkışı kaydedildi." });
      setWithdrawDialogOpen(false);
      resetForm();
    } catch (e) {
      toast({ title: "Hata", description: "İşlem sırasında bir hata oluştu.", variant: "destructive" });
    }
  };

  const handleEdit = async () => {
    if (!selectedItem || !actionQuantity) {
      toast({ title: "Hata", description: "Lütfen yeni miktarı girin.", variant: "destructive" });
      return;
    }
    const qty = parseInt(actionQuantity, 10);
    if (isNaN(qty) || qty < 0) {
      toast({ title: "Hata", description: "Geçerli bir miktar girin.", variant: "destructive" });
      return;
    }

    try {
      await updateCapsuleInventory(selectedItem.id, qty);
      toast({ title: "Başarılı", description: "Stok miktarı güncellendi." });
      setEditDialogOpen(false);
      resetForm();
    } catch (e) {
      toast({ title: "Hata", description: "İşlem sırasında bir hata oluştu.", variant: "destructive" });
    }
  };

  const resetForm = () => {
    setSelectedItem(null);
    setActionQuantity("");
    setActionDescription("");
  };

  const getInventoryItem = (product: string, type: string) => {
    return capsuleInventory.find(item => item.product === product && item.type === type);
  };

  const chartData = React.useMemo(() => {
    return capsuleInventory.map(item => ({
      name: `${item.product} ${item.type}`,
      quantity: item.quantity,
      fill: item.product === 'SP' ? '#22c55e' : item.product === 'SR' ? '#ef4444' : '#3b82f6'
    }));
  }, [capsuleInventory]);

  if (!dataLoaded.capsuleInventory) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Üretim Depo (Kapsül)</h2>
          <p className="text-muted-foreground">Kapsül Montaj Fabrikası bitmiş ürün stok takibi.</p>
        </div>
        <div className="flex gap-2">
            <Button variant="outline" onClick={() => setWithdrawDialogOpen(true)} disabled={!canManage}>
                <ArrowDownToLine className="mr-2 h-4 w-4" /> Ürün Çıkışı Yap
            </Button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {PRODUCTS.map(product => (
          <Card key={product} className="overflow-hidden shadow-sm">
            <CardHeader className={cn("p-4 border-b", {
                "bg-green-50 dark:bg-green-900/20": product === 'SP',
                "bg-red-50 dark:bg-red-900/20": product === 'SR',
                "bg-blue-50 dark:bg-blue-900/20": product === 'LR',
            })}>
              <CardTitle className="text-lg flex items-center gap-2">
                <Package className="h-5 w-5" /> {product} Kapsül
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y">
                {TYPES.map(type => {
                  const item = getInventoryItem(product, type);
                  return (
                    <div key={type} className="flex justify-between items-center p-4 hover:bg-muted/50 transition-colors">
                      <div>
                        <p className="text-sm font-medium">{type}</p>
                        <p className="text-2xl font-bold">{item?.quantity.toLocaleString('tr-TR') || 0} <span className="text-xs text-muted-foreground font-normal">adet</span></p>
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item || null); setActionQuantity(String(item?.quantity || 0)); setEditDialogOpen(true); }} disabled={!canManage}>
                        <Edit className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Chart Section */}
      <Card>
        <CardHeader>
          <CardTitle>Stok Dağılım Grafiği</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-[300px] w-full">
            <ChartContainer config={chartConfig} className="h-full w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => v.toLocaleString()} />
                  <Tooltip 
                      cursor={{fill: 'rgba(0,0,0,0.05)'}}
                      content={<ChartTooltipContent />}
                  />
                  <Bar dataKey="quantity" radius={[4, 4, 0, 0]}>
                      {chartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </div>
        </CardContent>
      </Card>

      {/* History Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5" /> İşlem Geçmişi
          </CardTitle>
          <CardDescription>Son 100 depo hareketi.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tarih</TableHead>
                <TableHead>Ürün</TableHead>
                <TableHead>Tip</TableHead>
                <TableHead>Miktar</TableHead>
                <TableHead>İşlem Nedeni</TableHead>
                <TableHead>Operatör</TableHead>
                <TableHead>Lot No</TableHead>
                <TableHead>Açıklama</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {capsuleInventoryLogs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="text-xs text-muted-foreground">{new Date(log.timestamp).toLocaleString('tr-TR')}</TableCell>
                  <TableCell className="font-medium">{log.product}</TableCell>
                  <TableCell>{log.type}</TableCell>
                  <TableCell>
                    <Badge variant={log.change > 0 ? "default" : "destructive"} className={cn(log.change > 0 && "bg-green-600")}>
                      {log.change > 0 ? <ArrowUpCircle className="mr-1 h-3 w-3" /> : <ArrowDownCircle className="mr-1 h-3 w-3" />}
                      {Math.abs(log.change).toLocaleString('tr-TR')}
                    </Badge>
                  </TableCell>
                  <TableCell>{log.reason}</TableCell>
                  <TableCell>{log.operator}</TableCell>
                  <TableCell className="font-mono text-xs">{log.lotNumber || '-'}</TableCell>
                  <TableCell className="max-w-[200px] truncate text-xs" title={log.description}>{log.description || '-'}</TableCell>
                </TableRow>
              ))}
              {capsuleInventoryLogs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">Henüz bir hareket kaydı bulunmuyor.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Withdraw Dialog */}
      <Dialog open={isWithdrawDialogOpen} onOpenChange={setWithdrawDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Depodan Ürün Çıkışı</DialogTitle>
            <DialogDescription>Sevkiyat veya diğer nedenlerle depodan düşüm yapın.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label>Ürün Seçin</Label>
              <Select onValueChange={(val) => setSelectedItem(capsuleInventory.find(i => i.id === val) || null)}>
                <SelectTrigger>
                  <SelectValue placeholder="Ürün ve Paket Tipi Seçin" />
                </SelectTrigger>
                <SelectContent>
                  {capsuleInventory.map(item => (
                    <SelectItem key={item.id} value={item.id}>{item.product} - {item.type} (Mevcut: {item.quantity})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="withdraw-qty">Çıkış Miktarı (Adet)</Label>
              <Input id="withdraw-qty" type="number" value={actionQuantity} onChange={(e) => setActionQuantity(e.target.value)} placeholder="0" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="withdraw-desc">Açıklama / Not</Label>
              <Textarea id="withdraw-desc" value={actionDescription} onChange={(e) => setActionDescription(e.target.value)} placeholder="Çıkış nedeni, irsaliye no vb." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setWithdrawDialogOpen(false); resetForm(); }}>İptal</Button>
            <Button onClick={handleWithdraw}>Çıkışı Onayla</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Stok Düzenle: {selectedItem?.product} {selectedItem?.type}</DialogTitle>
            <DialogDescription>Depodaki miktarı manuel olarak güncelleyin. Bu işlem kayıt altına alınacaktır.</DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Label htmlFor="edit-qty">Yeni Stok Miktarı</Label>
            <Input id="edit-qty" type="number" value={actionQuantity} onChange={(e) => setActionQuantity(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditDialogOpen(false); resetForm(); }}>İptal</Button>
            <Button onClick={handleEdit}>Güncelle</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
