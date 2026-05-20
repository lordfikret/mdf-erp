
"use client"

import * as React from "react"
import { useStore, type Malfunction } from "@/lib/store"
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
import { Badge } from "@/components/ui/badge"
import { MoreHorizontal, PlusCircle, Loader2, Trash2, Printer, Calendar as CalendarIcon } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { renderToStaticMarkup } from 'react-dom/server';
import { type DateRange } from "react-day-picker"
import { format } from "date-fns"
import { tr } from 'date-fns/locale'
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"


const parseDateForSorting = (dateString: string): Date => {
  const parts = dateString.match(/(\d{2})\.(\d{2})\.(\d{4})\s(\d{2}):(\d{2}):(\d{2})/)
  if (!parts) return new Date(0)
  // parts[2] is month, parts[1] is day. Month is 0-indexed in JS.
  return new Date(+parts[3], +parts[2] - 1, +parts[1], +parts[4], +parts[5], +parts[6])
}


const calculateDuration = (openDateStr: string, closeDateStr: string | null): string => {
    if (!closeDateStr) return '—';

    try {
        const openDate = parseDateForSorting(openDateStr);
        const closeDate = parseDateForSorting(closeDateStr);

        let diff = closeDate.getTime() - openDate.getTime();

        if (isNaN(diff) || diff < 0) return '—';
        if (diff < 60000) return "< 1 dk";

        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
        const minutes = Math.floor((diff / 1000 / 60) % 60);

        const parts = [];
        if (days > 0) parts.push(`${days} gün`);
        if (hours > 0) parts.push(`${hours} saat`);
        if (minutes > 0) parts.push(`${minutes} dk`);
        
        return parts.length > 0 ? parts.join(' ') : "< 1 dk";
    } catch (e) {
        console.error("Error calculating duration:", e);
        return 'Hata';
    }
};

const PrintableTable = ({ malfunctions }: { malfunctions: Malfunction[] }) => (
    <div className="printable-table bg-white text-black p-4">
        <h1 className="text-2xl font-bold mb-4 text-center">Arıza Raporu</h1>
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>Makine</TableHead>
                    <TableHead>Açıklama</TableHead>
                    <TableHead>Bildiren</TableHead>
                    <TableHead>Öncelik</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead>Açılış Zamanı</TableHead>
                    <TableHead>Kapanış Zamanı</TableHead>
                    <TableHead>Arızada Kalma Süresi</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {malfunctions.map((malfunction) => (
                    <TableRow key={malfunction.id}>
                        <TableCell className="font-medium">{malfunction.machine}</TableCell>
                        <TableCell>{malfunction.description}</TableCell>
                        <TableCell>{malfunction.reporter}</TableCell>
                        <TableCell>{malfunction.priority}</TableCell>
                        <TableCell>{malfunction.status}</TableCell>
                        <TableCell>{malfunction.openDate}</TableCell>
                        <TableCell>{malfunction.closeDate || '—'}</TableCell>
                        <TableCell>{calculateDuration(malfunction.openDate, malfunction.closeDate)}</TableCell>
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
            printWindow.document.write('<html><head><title>Rapor Yazdır</title>');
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
                    <DialogTitle>Rapor Yazdırma Önizlemesi</DialogTitle>
                    <DialogDescription>
                        Aşağıdaki tablo yazdırılacak. Onaylıyorsanız yazdırın.
                    </DialogDescription>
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


export default function MaintenancePage() {
    const { malfunctions, addMalfunction, updateMalfunction, updateMalfunctionStatus, deleteMalfunction, machines, dataLoaded, hasPermission, fetchAndSetMalfunctions, fetchMachines } = useStore();
    const { toast } = useToast();

    const [isCreateDialogOpen, setCreateDialogOpen] = React.useState(false);
    const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
    
    const [selectedMachine, setSelectedMachine] = React.useState("all");
    const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);
    const [date, setDate] = React.useState<DateRange | undefined>({
        from: new Date(new Date().setDate(new Date().getDate() - 30)),
        to: new Date(),
    });

    React.useEffect(() => {
        fetchMachines();
        // Global fetch only gets 'Açık' ones. We need history for this page.
        // We fetch history based on the selected date range.
        let unsub: any = null;
        fetchAndSetMalfunctions(date, selectedMachine).then(u => { unsub = u; });
        return () => {
            if (unsub && typeof unsub === 'function') unsub();
        };
    }, [fetchAndSetMalfunctions, fetchMachines, date, selectedMachine]);

    // State for new malfunction form
    const [newMalfunctionMachine, setNewMalfunctionMachine] = React.useState("");
    const [newMalfunctionPriority, setNewMalfunctionPriority] = React.useState<Malfunction['priority'] | "">("");
    const [newMalfunctionDescription, setNewMalfunctionDescription] = React.useState("");

    // State for edit malfunction form
    const [editingMalfunction, setEditingMalfunction] = React.useState<Malfunction | null>(null);
    const [editMalfunctionPriority, setEditMalfunctionPriority] = React.useState<Malfunction['priority'] | "">("");
    const [editMalfunctionDescription, setEditMalfunctionDescription] = React.useState("");
    
    const canManage = hasPermission('manage_malfunctions');
    
    const handleCloseMalfunction = (id: string) => {
        updateMalfunctionStatus(id, 'Kapalı');
    }

    const handleDelete = async (malfunctionId: string) => {
        await deleteMalfunction(malfunctionId);
        toast({
            title: "Arıza Kaydı Silindi",
            description: "Arıza kaydı başarıyla kalıcı olarak silindi.",
        });
    }
    
    const handleCreateMalfunction = async () => {
        if (!newMalfunctionMachine || !newMalfunctionPriority || !newMalfunctionDescription) {
            toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
            return;
        }

        await addMalfunction({
            machine: newMalfunctionMachine,
            description: newMalfunctionDescription,
            priority: newMalfunctionPriority as Malfunction['priority'],
        });

        setCreateDialogOpen(false);
        // Reset form
        setNewMalfunctionMachine("");
        setNewMalfunctionPriority("");
        setNewMalfunctionDescription("");
        toast({ title: "Başarılı", description: "Arıza kaydı oluşturuldu." });
    };

    const handleOpenEditDialog = (malfunction: Malfunction) => {
        setEditingMalfunction(malfunction);
        setEditMalfunctionPriority(malfunction.priority);
        setEditMalfunctionDescription(malfunction.description);
        setEditDialogOpen(true);
    };

    const handleUpdateMalfunction = async () => {
        if (!editingMalfunction || !editMalfunctionPriority || !editMalfunctionDescription) {
            toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
            return;
        }
        await updateMalfunction(editingMalfunction.id, {
            priority: editMalfunctionPriority as Malfunction['priority'],
            description: editMalfunctionDescription,
        });
        setEditDialogOpen(false);
        setEditingMalfunction(null);
        toast({ title: "Başarılı", description: "Arıza kaydı güncellendi." });
    };

    const filteredMalfunctions = React.useMemo(() => {
        let filtered = [...malfunctions];

        if (selectedMachine !== 'all') {
            filtered = filtered.filter((m) => m.machine === selectedMachine);
        }
        
        if (date?.from) {
            const fromDate = new Date(date.from);
            fromDate.setHours(0, 0, 0, 0);

            const toDate = date.to ? new Date(date.to) : new Date(date.from);
            toDate.setHours(23, 59, 59, 999);

            filtered = filtered.filter(malfunction => {
                try {
                    const malfunctionDate = parseDateForSorting(malfunction.openDate);
                    return malfunctionDate >= fromDate && malfunctionDate <= toDate;
                } catch (e) {
                    return false;
                }
            });
        }
        // This is the correct way to sort dates
        return filtered.sort((a,b) => parseDateForSorting(b.openDate).getTime() - parseDateForSorting(a.openDate).getTime());
    }, [malfunctions, selectedMachine, date]);
    
    const machineNameList = React.useMemo(() => Array.from(new Set(machines.map(m => m.name))).sort(), [machines]);

    if (!dataLoaded.machines || !dataLoaded.malfunctions) {
        return (
            <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        );
    }

  return (
    <>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Arıza Yönetimi</h1>
            <p className="text-muted-foreground">
              Makinelerdeki arızaları bildirin ve takip edin.
            </p>
          </div>
          {canManage && (
            <Button onClick={() => setCreateDialogOpen(true)}>
                <PlusCircle className="h-4 w-4 mr-2" />
                Yeni Arıza Bildirimi
            </Button>
          )}
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
                <CardTitle>Arıza Kayıtları</CardTitle>
                <CardDescription>
                Açık ve kapatılmış tüm arıza bildirimleri.
                </CardDescription>
            </div>
            <div className="flex items-center gap-2">
                 <Popover>
                    <PopoverTrigger asChild>
                    <Button
                        id="date"
                        variant={"outline"}
                        className={cn(
                        "w-[260px] justify-start text-left font-normal",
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
                        onSelect={setDate}
                        numberOfMonths={2}
                        locale={tr}
                    />
                    </PopoverContent>
                </Popover>
                <Select value={selectedMachine} onValueChange={setSelectedMachine}>
                    <SelectTrigger className="w-[240px]">
                        <SelectValue placeholder="Makineye Göre Filtrele" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Tüm Makineler</SelectItem>
                        {machineNameList.map((machine) => (
                            <SelectItem key={machine} value={machine}>
                                {machine}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Button variant="outline" onClick={() => setIsPrintDialogOpen(true)} disabled={filteredMalfunctions.length === 0}>
                    <Printer className="mr-2 h-4 w-4" /> Yazdır
                </Button>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Makine</TableHead>
                  <TableHead>Açıklama</TableHead>
                  <TableHead>Bildiren</TableHead>
                  <TableHead>Öncelik</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead>Açılış Zamanı</TableHead>
                  <TableHead>Kapanış Zamanı</TableHead>
                  <TableHead>Arızada Kalma Süresi</TableHead>
                  <TableHead>
                    <span className="sr-only">Eylemler</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMalfunctions.length > 0 ? (
                    filteredMalfunctions.map((malfunction) => (
                    <TableRow key={malfunction.id}>
                        <TableCell className="font-medium">{malfunction.machine}</TableCell>
                        <TableCell>{malfunction.description}</TableCell>
                        <TableCell>{malfunction.reporter}</TableCell>
                        <TableCell>
                            <Badge variant={malfunction.priority === "Yüksek" ? "destructive" : malfunction.priority === "Orta" ? "secondary" : "outline"}>
                                {malfunction.priority}
                            </Badge>
                        </TableCell>
                        <TableCell>
                        <Badge variant={malfunction.status === "Açık" ? "default" : "secondary"} className={malfunction.status === 'Açık' ? 'bg-orange-500' : ''}>
                            {malfunction.status}
                        </Badge>
                        </TableCell>
                        <TableCell className="text-xs">{malfunction.openDate}</TableCell>
                        <TableCell className="text-xs">{malfunction.closeDate || '—'}</TableCell>
                        <TableCell className="text-xs font-medium">{calculateDuration(malfunction.openDate, malfunction.closeDate)}</TableCell>
                        <TableCell>
                            {canManage && (
                                <DropdownMenu modal={false}>
                                <DropdownMenuTrigger asChild>
                                    <Button aria-haspopup="true" size="icon" variant="ghost">
                                    <MoreHorizontal className="h-4 w-4" />
                                    <span className="sr-only">Menüyü aç</span>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                    <DropdownMenuItem onSelect={() => handleCloseMalfunction(malfunction.id)} disabled={malfunction.status === 'Kapalı'}>Arızayı Kapat</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => handleOpenEditDialog(malfunction)} disabled={malfunction.status === 'Kapalı'}>Düzenle</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => handleDelete(malfunction.id)} className="text-destructive focus:bg-destructive/90 focus:text-destructive-foreground">
                                        <Trash2 className="mr-2 h-4 w-4" /> Sil
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                                </DropdownMenu>
                            )}
                        </TableCell>
                    </TableRow>
                    ))
                ) : (
                    <TableRow>
                        <TableCell colSpan={9} className="h-24 text-center">
                            Henüz arıza kaydı bulunamadı.
                        </TableCell>
                    </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
      
      <Dialog open={isCreateDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-[525px]">
            <DialogHeader>
                <DialogTitle>Yeni Arıza Bildirimi</DialogTitle>
                <DialogDescription>
                Arızalı makineyi seçin ve sorunla ilgili detayları girin.
                </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="machine" className="text-right">
                    Makine
                </Label>
                <Select value={newMalfunctionMachine} onValueChange={setNewMalfunctionMachine}>
                    <SelectTrigger className="col-span-3">
                        <SelectValue placeholder="Makine Seçin" />
                    </SelectTrigger>
                    <SelectContent>
                        {machineNameList.map((machine) => (
                            <SelectItem key={machine} value={machine}>
                                {machine}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="priority" className="text-right">
                    Öncelik
                </Label>
                <Select value={newMalfunctionPriority} onValueChange={(value) => setNewMalfunctionPriority(value as Malfunction['priority'])}>
                    <SelectTrigger className="col-span-3">
                        <SelectValue placeholder="Öncelik Seviyesi Seçin" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="Düşük">Düşük</SelectItem>
                        <SelectItem value="Orta">Orta</SelectItem>
                        <SelectItem value="Yüksek">Yüksek</SelectItem>
                    </SelectContent>
                </Select>
                </div>
                <div className="grid grid-cols-4 items-start gap-4">
                <Label htmlFor="description" className="text-right pt-2">
                    Açıklama
                </Label>
                <Textarea id="description" value={newMalfunctionDescription} onChange={(e) => setNewMalfunctionDescription(e.target.value)} placeholder="Arıza ile ilgili detayları buraya yazın..." className="col-span-3" rows={4} />
                </div>
            </div>
            <DialogFooter>
                <Button type="submit" onClick={handleCreateMalfunction}>Bildirimi Oluştur</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={isEditDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="sm:max-w-[525px]">
          <DialogHeader>
            <DialogTitle>Arıza Kaydını Düzenle</DialogTitle>
            <DialogDescription>
              {editingMalfunction?.machine} makinesindeki arızanın detaylarını güncelleyin.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="edit-priority" className="text-right">
                Öncelik
              </Label>
              <Select value={editMalfunctionPriority} onValueChange={(value) => setEditMalfunctionPriority(value as Malfunction['priority'])}>
                  <SelectTrigger className="col-span-3">
                      <SelectValue placeholder="Öncelik Seviyesi Seçin" />
                  </SelectTrigger>
                  <SelectContent>
                      <SelectItem value="Düşük">Düşük</SelectItem>
                      <SelectItem value="Orta">Orta</SelectItem>
                      <SelectItem value="Yüksek">Yüksek</SelectItem>
                  </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-4 items-start gap-4">
              <Label htmlFor="edit-description" className="text-right pt-2">
                Açıklama
              </Label>
              <Textarea id="edit-description" value={editMalfunctionDescription} onChange={(e) => setEditMalfunctionDescription(e.target.value)} placeholder="Arıza ile ilgili detayları buraya yazın..." className="col-span-3" rows={4} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>İptal</Button>
            <Button type="submit" onClick={handleUpdateMalfunction}>Değişiklikleri Kaydet</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <PrintDialog 
        open={isPrintDialogOpen} 
        onOpenChange={setIsPrintDialogOpen}
      >
        <PrintableTable malfunctions={filteredMalfunctions} />
      </PrintDialog>
    </>
  )
}
