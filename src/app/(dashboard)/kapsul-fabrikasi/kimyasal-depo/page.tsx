
"use client"

import * as React from "react"
import { useStore, type ChemicalLog, type User } from "@/lib/store"
import { db } from "@/lib/firebase/config"
import { collection, doc, getDoc, setDoc } from "firebase/firestore"
import { useChemicalWarehouse } from "@/hooks/use-chemical-warehouse"
import { chemicalWeeklyChart, emptyChemicalStock } from "@/lib/chemical-stock"
import { chemicalHistoryForReport } from "@/lib/chemical-warehouse-client"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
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
import { AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts"
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart"
import { format } from "date-fns"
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

const SummaryCard = ({ title, products }: { title: string, products: Record<string, number>}) => {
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

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white/95 backdrop-blur-sm p-2.5 border border-slate-200 rounded-lg shadow-md space-y-1 text-[11px] min-w-[170px] z-50">
        <div className="font-bold text-slate-800 border-b pb-1 mb-1">{label} Kapanış</div>
        <div className="space-y-1">
          {payload.map((item: any) => (
            <div key={item.name} className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-1.5 text-slate-600">
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: item.color || item.stroke }} />
                <span>{item.name}:</span>
              </div>
              <div className="font-bold text-slate-900 tabular-nums">
                {Number(item.value).toLocaleString('tr-TR')}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
};

const WeeklyStockChart = ({ data }: { data: any[] }) => {
  const [selectedWarehouse, setSelectedWarehouse] = React.useState<'all' | '53' | '54'>('all');

  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Grafik için yeterli veri bulunamadı.</p>
      </div>
    );
  }

  const chartConfig = {
      'Kurşun Stifnat (Kova)': { label: "Kurşun Stifnat (Kova)", color: "#f59e0b", gradientColor: "url(#colorKursunStifnat)" },
      'Tetrazen (Kova)': { label: "Tetrazen (Kova)", color: "#9ca3af", gradientColor: "url(#colorTetrazen)" },
      '9mm Ecza (Şarj)': { label: "9mm Ecza (Şarj)", color: "#10b981", gradientColor: "url(#color9mm)" },
      '5.56mm Ecza (Şarj)': { label: "5.56mm Ecza (Şarj)", color: "#ef4444", gradientColor: "url(#color556mm)" },
      '7.62mm Ecza (Şarj)': { label: "7.62mm Ecza (Şarj)", color: "#3b82f6", gradientColor: "url(#color762mm)" },
  }

  const activeProducts = React.useMemo(() => {
    if (selectedWarehouse === '53') return WAREHOUSE_53_PRODUCTS;
    if (selectedWarehouse === '54') return WAREHOUSE_54_PRODUCTS;
    return ALL_PRODUCTS;
  }, [selectedWarehouse]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b pb-2">
        <div className="text-xs text-muted-foreground font-semibold">Görünüm Filtresi:</div>
        <div className="flex gap-1 bg-slate-100 p-0.5 rounded-lg border text-[11px] font-medium">
          <button 
            onClick={() => setSelectedWarehouse('all')} 
            className={cn("px-2.5 py-1 rounded-md transition-all duration-200", selectedWarehouse === 'all' ? "bg-white text-indigo-700 font-bold shadow-sm" : "text-slate-500 hover:text-slate-900")}
          >
            Tüm Depolar
          </button>
          <button 
            onClick={() => setSelectedWarehouse('53')} 
            className={cn("px-2.5 py-1 rounded-md transition-all duration-200", selectedWarehouse === '53' ? "bg-white text-indigo-700 font-bold shadow-sm" : "text-slate-500 hover:text-slate-900")}
          >
            53. Depo
          </button>
          <button 
            onClick={() => setSelectedWarehouse('54')} 
            className={cn("px-2.5 py-1 rounded-md transition-all duration-200", selectedWarehouse === '54' ? "bg-white text-indigo-700 font-bold shadow-sm" : "text-slate-500 hover:text-slate-900")}
          >
            54. Depo
          </button>
        </div>
      </div>
      
      <ChartContainer config={chartConfig as any} className="min-h-[200px] max-h-[220px] w-full">
          <ResponsiveContainer>
              <BarChart data={data} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis
                    dataKey="name"
                    stroke="#94a3b8"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value) => value.toLocaleString('tr-TR')}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend iconSize={6} iconType="circle" wrapperStyle={{ fontSize: '10px', paddingTop: '8px' }} />
                  {activeProducts.map((productName) => (
                      <Bar 
                        key={productName} 
                        dataKey={productName} 
                        fill={chartConfig[productName as keyof typeof chartConfig].color} 
                        radius={[4, 4, 0, 0]}
                      />
                  ))}
              </BarChart>
          </ResponsiveContainer>
      </ChartContainer>
    </div>
  );
};

const StockDistributionChart = ({ inventorySummary }: { inventorySummary: any }) => {
  const data = React.useMemo(() => {
    const combined = { ...inventorySummary['53'], ...inventorySummary['54'] };
    return Object.entries(combined)
      .map(([name, value]) => ({ name, value: Number(value) }))
      .filter(item => item.value > 0);
  }, [inventorySummary]);

  const COLORS = ['#f59e0b', '#9ca3af', '#10b981', '#ef4444', '#3b82f6'];

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-[200px] text-xs text-muted-foreground">
        Stokta aktif ürün bulunmamaktadır.
      </div>
    );
  }

  return (
    <div className="h-[200px] w-full flex flex-col justify-between">
      <ResponsiveContainer width="100%" height={140}>
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={35}
            outerRadius={55}
            paddingAngle={3}
            dataKey="value"
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(value) => `${Number(value).toLocaleString('tr-TR')} adet`} />
        </PieChart>
      </ResponsiveContainer>
      
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[9px] text-slate-500 font-medium px-2 pb-1 border-t pt-2">
        {data.map((item, index) => (
          <div key={item.name} className="flex items-center gap-1 truncate">
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
            <span className="truncate">{item.name}:</span>
            <span className="font-bold text-slate-700 ml-auto">{item.value.toLocaleString('tr-TR')}</span>
          </div>
        ))}
      </div>
    </div>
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
            printWindow.focus();
            printWindow.print();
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


const ChemicalPersonnelHeader = () => {
  const { users, currentUser, fetchUsers, hasPermission } = useStore();
  const canManagePersonnel = hasPermission('manage_chemical_personnel') || hasPermission('manage_users');

  const [responsibleUsers, setResponsibleUsers] = React.useState<User[]>([]);
  const loadPersonnelOptions = (open: boolean) => { if (open && canManagePersonnel) fetchUsers(); };

  const [person1Id, setPerson1Id] = React.useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("kapsul_sorumlu_personel_1");
      if (saved) return saved;
    }
    return currentUser?.id || "";
  });

  const [person2Id, setPerson2Id] = React.useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("kapsul_sorumlu_personel_2");
      if (saved) return saved;
    }
    return "";
  });

  React.useEffect(() => {
    let active = true;
    const ids = [...new Set([person1Id, person2Id].filter(Boolean))];
    Promise.all(ids.map(async id => {
      const cached = users.find(user => user.id === id);
      if (cached) return cached;
      const snap = await getDoc(doc(db, 'users', id));
      return snap.exists() ? { ...snap.data(), id: snap.id } as User : null;
    })).then(values => { if (active) setResponsibleUsers(values.filter((u): u is User => !!u)); }).catch(() => { /* Keep already displayed responsible people on transient errors. */ });
    return () => { active = false; };
  }, [person1Id, person2Id, users]);

  React.useEffect(() => {
    async function loadGlobalPersonnel() {
      try {
        const docRef = doc(db, "settings", "kapsul_personnel");
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data();
          if (data.person1Id) setPerson1Id(data.person1Id);
          if (data.person2Id) setPerson2Id(data.person2Id);
        }
      } catch (err) {
        console.error("Ortak sorumlu personel bilgisi yüklenemedi:", err);
      }
    }
    loadGlobalPersonnel();
  }, []);

  const handleSelectPerson1 = async (userId: string) => {
    if (!canManagePersonnel) return;
    setPerson1Id(userId);
    if (typeof window !== "undefined") localStorage.setItem("kapsul_sorumlu_personel_1", userId);
    try {
      const docRef = doc(db, "settings", "kapsul_personnel");
      await setDoc(docRef, { person1Id: userId }, { merge: true });
    } catch (e) {}
  };

  const handleSelectPerson2 = async (userId: string) => {
    if (!canManagePersonnel) return;
    setPerson2Id(userId);
    if (typeof window !== "undefined") localStorage.setItem("kapsul_sorumlu_personel_2", userId);
    try {
      const docRef = doc(db, "settings", "kapsul_personnel");
      await setDoc(docRef, { person2Id: userId }, { merge: true });
    } catch (e) {}
  };

  const person1 = React.useMemo(() => {
    if (!person1Id && currentUser) return currentUser;
    return users.find((u) => u.id === person1Id) || responsibleUsers.find(u => u.id === person1Id) || currentUser || null;
  }, [person1Id, users, responsibleUsers, currentUser]);

  const person2 = React.useMemo(() => {
    if (!person2Id) return null;
    return users.find((u) => u.id === person2Id) || responsibleUsers.find(u => u.id === person2Id) || null;
  }, [person2Id, users, responsibleUsers]);

  const getInitials = (name?: string) => {
    if (!name) return "P";
    return name.split(" ").map((n) => n[0]).join("").substring(0, 2).toUpperCase();
  };

  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 mb-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Kimyasal Depo Yönetimi</h1>
        <p className="text-xs text-slate-500 font-normal">
          53 ve 54 numaralı kimyasal depolarının stok takibi ve hareket kayıtları.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-3 bg-slate-50 p-2.5 rounded-lg border border-slate-200/80 shadow-sm min-w-[180px]">
          <Avatar className="h-9 w-9 rounded-md border border-slate-200 bg-slate-800 text-white shrink-0">
            <AvatarImage src={(person1 as any)?.photoURL || (person1 as any)?.avatar} alt={person1?.name} />
            <AvatarFallback className="bg-slate-900 text-white font-semibold text-xs rounded-md">
              {getInitials(person1?.name)}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col justify-center">
            <Select value={person1?.id || person1Id} onValueChange={handleSelectPerson1} onOpenChange={loadPersonnelOptions} disabled={!canManagePersonnel}>
              <SelectTrigger className="h-5 p-0 border-0 bg-transparent text-xs font-bold text-slate-900 focus:ring-0 shadow-none gap-1 disabled:opacity-100">
                <SelectValue placeholder="Personel Seçin">
                  <span className="truncate max-w-[130px] font-bold text-slate-900">{person1?.name || "Personel Seçin"}</span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="end" className="text-xs">
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id} className="text-xs">
                    {u.name} <span className="text-slate-400 text-[10px]">({u.role})</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-[10px] text-slate-500 font-medium truncate max-w-[130px]">{person1?.role || "Depo Sorumlusu"}</span>
          </div>
        </div>

        <div className="flex items-center gap-3 bg-slate-50 p-2.5 rounded-lg border border-slate-200/80 shadow-sm min-w-[180px]">
          <Avatar className="h-9 w-9 rounded-md border border-slate-200 bg-slate-700 text-white shrink-0">
            <AvatarImage src={(person2 as any)?.photoURL || (person2 as any)?.avatar} alt={person2?.name} />
            <AvatarFallback className="bg-slate-700 text-white font-semibold text-xs rounded-md">
              {getInitials(person2?.name)}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col justify-center">
            <Select value={person2?.id || person2Id} onValueChange={handleSelectPerson2} onOpenChange={loadPersonnelOptions} disabled={!canManagePersonnel}>
              <SelectTrigger className="h-5 p-0 border-0 bg-transparent text-xs font-bold text-slate-900 focus:ring-0 shadow-none gap-1 disabled:opacity-100">
                <SelectValue placeholder="Personel Seçin">
                  <span className="truncate max-w-[130px] font-bold text-slate-900">{person2?.name || "Personel Seçin"}</span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="end" className="text-xs">
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id} className="text-xs">
                    {u.name} <span className="text-slate-400 text-[10px]">({u.role})</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-[10px] text-slate-500 font-medium truncate max-w-[130px]">{person2?.role || "Depo Sorumlusu"}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default function KimyasalDepoPage() {
  const { addChemicalLog, updateChemicalLog, deleteChemicalLog, hasPermission } = useStore();
  const { toast } = useToast();

  const [isDialogOpen, setDialogOpen] = React.useState(false);
  const [dialogData, setDialogData] = React.useState<{
    id?: string;
    warehouseId: '53' | '54';
    productName: string;
    type: 'giriş' | 'çıkış';
    quantity: string;
    expected?: ChemicalLog;
    operationId: string;
  } | null>(null);
  
  const [isAlertOpen, setIsAlertOpen] = React.useState(false);
  const [logToDelete, setLogToDelete] = React.useState<ChemicalLog | null>(null);
  const deleteOperation = React.useRef('');
  const mutationLock = React.useRef(false);
  const [saving, setSaving] = React.useState(false);
  const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);
  const [printLogs, setPrintLogs] = React.useState<ChemicalLog[]>([]);
  const [reportBusy, setReportBusy] = React.useState(false);
  const reportLock = React.useRef(false);
  
  // Pagination and date filter state
  const [date, setDate] = React.useState<DateRange | undefined>();
  const warehouse = useChemicalWarehouse(date);
  const chemicalLogs = warehouse.logs;

  const canAdd = hasPermission('add_chemical_warehouse');
  const canRemove = hasPermission('remove_chemical_warehouse');
  const canManageFully = hasPermission('manage_users');

  const inventorySummary = warehouse.stock?.balances || emptyChemicalStock().balances;
  const filteredLogs = chemicalLogs;
  const paginatedLogs = chemicalLogs;
  const weeklyChartData = React.useMemo(() => warehouse.stock ? chemicalWeeklyChart(warehouse.stock) : [], [warehouse.stock]);

  const handleOpenDialog = (type: 'create' | 'edit', data: Partial<ChemicalLog> & { type: 'giriş' | 'çıkış' }) => {
    setDialogData({
        id: data.id,
        warehouseId: data.warehouseId!,
        productName: data.productName!,
        type: data.type!,
        quantity: String(data.quantity || ""),
        expected: type === 'edit' ? data as ChemicalLog : undefined,
        operationId: doc(collection(db, 'chemicalOperations')).id,
    });
    setDialogOpen(true);
  };
  
  const handleDeleteClick = (logId: string) => {
    setLogToDelete(chemicalLogs.find(log => log.id === logId) || null);
    deleteOperation.current = doc(collection(db, 'chemicalOperations')).id;
    setIsAlertOpen(true);
  };
  
  const handleConfirmDelete = async () => {
    if (!logToDelete || mutationLock.current) return;
    mutationLock.current = true; setSaving(true);
    try {
        await deleteChemicalLog(logToDelete.id, logToDelete, deleteOperation.current);
        toast({ title: "Başarılı", description: "Kayıt başarıyla silindi." });
    } catch (e) {
        toast({ title: "Hata", description: e instanceof Error ? e.message : "Kayıt silinirken bir hata oluştu.", variant: "destructive" });
    } finally {
        setIsAlertOpen(false);
        setLogToDelete(null);
        mutationLock.current = false; setSaving(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!dialogData || mutationLock.current) return;
    const quantity = Number(dialogData.quantity.replace(',', '.'));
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

    mutationLock.current = true; setSaving(true);
    try {
      if(dialogData.id) { // Editing
         await updateChemicalLog(dialogData.id, {
            warehouseId: dialogData.warehouseId,
            productName: dialogData.productName,
            quantity: quantity,
            type: dialogData.type,
         }, dialogData.expected, dialogData.operationId);
         toast({ title: "Başarılı", description: "Depo hareketi güncellendi." });
      } else { // Creating
         await addChemicalLog({
            warehouseId: dialogData.warehouseId,
            productName: dialogData.productName,
            quantity: quantity,
            type: dialogData.type,
         }, dialogData.operationId);
         toast({ title: "İşlem Başarılı", description: "Depo hareketi kaydedildi." });
      }
      setDialogOpen(false);
      setDialogData(null);
    } catch (error) {
      toast({ title: "Hata", description: error instanceof Error ? error.message : "İşlem sırasında bir hata oluştu.", variant: "destructive" });
    } finally {
      mutationLock.current = false; setSaving(false);
    }
  };
  
   const handleReport = async (kind: 'excel' | 'print') => {
        if (reportLock.current) return;
        reportLock.current = true; setReportBusy(true);
        try {
        const reportLogs = date?.from && date?.to ? await chemicalHistoryForReport(date.from, date.to) : filteredLogs;
        if (reportLogs.length === 0) {
            toast({ title: "Veri Yok", description: "Dışa aktarılacak veri bulunamadı." });
            return;
        }
        if (kind === 'print') { setPrintLogs(reportLogs); setIsPrintDialogOpen(true); return; }
        const dataToExport = reportLogs.map(s => ({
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
        } catch (error) { toast({ title: 'Rapor oluşturulamadı', description: error instanceof Error ? error.message : 'Hareketler alınamadı.', variant: 'destructive' }); }
        finally { reportLock.current = false; setReportBusy(false); }
    };

  if (warehouse.loading) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!warehouse.stock) return <div className="space-y-3 p-6"><p role="alert">{warehouse.error || 'Depo stok bilgisi alınamadı.'}</p><Button onClick={warehouse.refresh}>Yenile</Button></div>;

  return (
    <>
      <div className="space-y-8">
        <ChemicalPersonnelHeader />
        {warehouse.error && <p role="alert" className="text-sm text-destructive">{warehouse.error} <Button variant="outline" size="sm" onClick={warehouse.refresh}>Yenile</Button></p>}
        {/* Charts section at the very top */}
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2 shadow-sm border-slate-200/80">
            <CardContent className="pt-6">
              <WeeklyStockChart data={weeklyChartData} />
            </CardContent>
          </Card>

          <Card className="lg:col-span-1 shadow-sm border-slate-200/80">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold text-slate-800">Mevcut Stok Dağılımı</CardTitle>
              <CardDescription className="text-xs">Depolardaki aktif ürünlerin genel dağılımı.</CardDescription>
            </CardHeader>
            <CardContent>
              <StockDistributionChart inventorySummary={inventorySummary} />
            </CardContent>
          </Card>
        </div>

        {/* Depo Durum Özeti moved below charts */}
        <Card className="shadow-sm border-slate-200/80">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold text-slate-800">Depo Durum Özeti</CardTitle>
            <CardDescription className="text-xs">Depolardaki anlık kimyasal miktarları.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <SummaryCard title="53. Depo" products={inventorySummary['53']} />
            <SummaryCard title="54. Depo" products={inventorySummary['54']} />
          </CardContent>
        </Card>

        {/* Depo İşlemleri */}
        <div className="grid gap-6 md:grid-cols-2">
            <Card className="shadow-sm border-slate-200/80">
                <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-bold text-slate-800">53. Depo İşlemleri</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                    {WAREHOUSE_53_PRODUCTS.map(product => (
                        <div key={product} className="flex justify-between items-center p-2.5 border rounded-md shadow-sm bg-slate-50/50">
                            <span className="font-semibold text-xs text-slate-700">{product}</span>
                            <div className="flex gap-2">
                                <Button size="sm" className="h-8 text-xs" onClick={() => handleOpenDialog('create', { warehouseId: '53', productName: product, type: 'giriş' })} disabled={!canAdd}>
                                    <ArrowUpCircle className="mr-1 h-3.5 w-3.5" /> Ekle
                                </Button>
                                <Button size="sm" variant="destructive" className="h-8 text-xs" onClick={() => handleOpenDialog('create', { warehouseId: '53', productName: product, type: 'çıkış' })} disabled={!canRemove}>
                                    <ArrowDownCircle className="mr-1 h-3.5 w-3.5" /> Çıkar
                                </Button>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>
            <Card className="shadow-sm border-slate-200/80">
                <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-bold text-slate-800">54. Depo İşlemleri</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                    {WAREHOUSE_54_PRODUCTS.map(product => (
                        <div key={product} className="flex justify-between items-center p-2.5 border rounded-md shadow-sm bg-slate-50/50">
                            <span className="font-semibold text-xs text-slate-700">{product}</span>
                            <div className="flex gap-2">
                                 <Button size="sm" className="h-8 text-xs" onClick={() => handleOpenDialog('create', { warehouseId: '54', productName: product, type: 'giriş' })} disabled={!canAdd}>
                                    <ArrowUpCircle className="mr-1 h-3.5 w-3.5" /> Ekle
                                </Button>
                                <Button size="sm" variant="destructive" className="h-8 text-xs" onClick={() => handleOpenDialog('create', { warehouseId: '54', productName: product, type: 'çıkış' })} disabled={!canRemove}>
                                    <ArrowDownCircle className="mr-1 h-3.5 w-3.5" /> Çıkar
                                </Button>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>
        </div>
        
        <Card>
            <CardHeader>
                <CardTitle>Depo Hareket Geçmişi</CardTitle>
                <div className="flex items-center justify-between">
                    <CardDescription>{date?.to ? 'Seçilen tarih aralığı · sayfa başına 20 kayıt' : 'Son 20 hareket'}</CardDescription>
                    <div className="flex items-center justify-end gap-2">
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button id="date" disabled={reportBusy} variant={"outline"} className={cn("w-[260px] justify-start text-left font-normal",!date && "text-muted-foreground")}>
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {date?.from ? ( date.to ? (<> {format(date.from, "d MMM, yyyy", { locale: tr })} - {format(date.to, "d MMM, yyyy", { locale: tr })} </>) : (format(date.from, "d MMM, yyyy", { locale: tr })) ) : ( <span>Tarih aralığı seçin</span> )}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="end">
                                <Calendar initialFocus mode="range" defaultMonth={date?.from} selected={date} onSelect={setDate} numberOfMonths={2} locale={tr}/>
                            </PopoverContent>
                        </Popover>
                        {date && <Button variant="outline" disabled={reportBusy} onClick={() => setDate(undefined)}>Son 20</Button>}
                        <Button onClick={() => handleReport('print')} variant="outline" disabled={reportBusy || warehouse.historyLoading || filteredLogs.length === 0}>
                            <Printer className="mr-2 h-4 w-4" /> Yazdır
                        </Button>
                        <Button onClick={() => handleReport('excel')} variant="outline" disabled={reportBusy || warehouse.historyLoading || filteredLogs.length === 0}>
                            <Download className="mr-2 h-4 w-4" />
                            {reportBusy ? 'Hazırlanıyor…' : "Excel'e Aktar"}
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
                        {warehouse.historyLoading && <TableRow><TableCell colSpan={7} className="text-center"><Loader2 className="inline h-4 w-4 animate-spin" /> Yükleniyor</TableCell></TableRow>}
                        {!warehouse.historyLoading && chemicalLogs.length === 0 && <TableRow><TableCell colSpan={7} className="text-center">{date?.from && !date.to ? 'Bitiş tarihini seçin.' : 'Kayıt bulunamadı.'}</TableCell></TableRow>}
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
                        Sayfa {warehouse.page + 1} · {filteredLogs.length} kayıt{date?.to ? ' · Yazdırma ve Excel seçilen tarih aralığını içerir.' : ' · Son 20 hareket.'}
                    </div>
                    <div className="space-x-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={warehouse.previous}
                            disabled={warehouse.page === 0 || warehouse.historyLoading}
                        >
                            Önceki
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={warehouse.next}
                            disabled={!warehouse.hasMore || warehouse.historyLoading || !date?.to}
                        >
                            Sonraki
                        </Button>
                    </div>
                </div>
            </CardContent>
        </Card>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={open => { if (!saving) setDialogOpen(open); }}>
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
                <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>İptal</Button>
                    <Button onClick={handleConfirmAction} disabled={saving}>{saving ? 'Kaydediliyor…' : dialogData?.id ? 'Kaydet' : 'Onayla'}</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <AlertDialog open={isAlertOpen} onOpenChange={open => { if (!saving) setIsAlertOpen(open); }}>
        <AlertDialogContent>
            <AlertDialogHeader>
            <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
            <AlertDialogDescription>
                Bu depo hareket kaydı kalıcı olarak silinecektir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} disabled={saving}>Sil</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <PrintDialog 
        open={isPrintDialogOpen} 
        onOpenChange={setIsPrintDialogOpen}
      >
        <PrintableTable logs={printLogs} />
      </PrintDialog>
    </>
  );
}
