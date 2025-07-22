
"use client"

import * as React from "react"
import { useStore, type Downtime } from "@/lib/store"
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
import { MoreHorizontal, PlusCircle, Loader2, Trash2 } from "lucide-react"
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
import { parseTurkishDate } from "@/lib/utils"

const calculateDuration = (openDateStr: string, closeDateStr: string | null): string => {
    if (!closeDateStr) return '—';

    try {
        const openDate = parseTurkishDate(openDateStr);
        const closeDate = parseTurkishDate(closeDateStr);

        if (openDate.getTime() === 0 || closeDate.getTime() === 0) return 'Hata';

        let diff = closeDate.getTime() - openDate.getTime();

        if (isNaN(diff) || diff < 0) return '—';
        if (diff < 60000) return "< 1 dk";

        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        diff -= days * (1000 * 60 * 60 * 24);

        const hours = Math.floor(diff / (1000 * 60 * 60));
        diff -= hours * (1000 * 60 * 60);

        const minutes = Math.floor(diff / (1000 * 60));

        const parts = [];
        if (days > 0) parts.push(`${days} gün`);
        if (hours > 0) parts.push(`${hours} saat`);
        if (minutes > 0) parts.push(`${minutes} dk`);
        
        return parts.join(' ');
    } catch (e) {
        console.error("Error calculating duration:", e);
        return 'Hata';
    }
};


export default function DurusBakimPage() {
    const { downtimes, addDowntime, updateDowntimeStatus, deleteDowntime, machines, dataLoaded, hasPermission, fetchDowntimes, fetchMachines } = useStore();
    const { toast } = useToast();

    React.useEffect(() => {
        fetchDowntimes();
        fetchMachines();
    }, [fetchDowntimes, fetchMachines]);

    const [isCreateDialogOpen, setCreateDialogOpen] = React.useState(false);
    const [selectedMachine, setSelectedMachine] = React.useState("all");

    // State for new downtime form
    const [newDowntimeMachine, setNewDowntimeMachine] = React.useState("");
    const [newDowntimeDescription, setNewDowntimeDescription] = React.useState("");
    
    // State for deletion
    const [downtimeToDelete, setDowntimeToDelete] = React.useState<string | null>(null);
    const [isAlertOpen, setIsAlertOpen] = React.useState(false);
    
    const canManage = hasPermission('manage_downtime');

    const handleCloseDowntime = (id: string) => {
        updateDowntimeStatus(id, 'Kapalı');
    };

    const handleDeleteClick = (id: string) => {
        setDowntimeToDelete(id);
        setIsAlertOpen(true);
    };

    const handleConfirmDelete = async () => {
        if (!downtimeToDelete) return;
        await deleteDowntime(downtimeToDelete);
        toast({
            title: "Duruş Kaydı Silindi",
            description: "Duruş kaydı başarıyla kalıcı olarak silindi.",
        });
        setIsAlertOpen(false);
        setDowntimeToDelete(null);
    };

    const handleCreateDowntime = async () => {
        if (!newDowntimeMachine || !newDowntimeDescription.trim()) {
            toast({ title: "Hata", description: "Lütfen makine seçin ve açıklama girin.", variant: "destructive" });
            return;
        }

        await addDowntime({
            machine: newDowntimeMachine,
            description: newDowntimeDescription,
        });

        setCreateDialogOpen(false);
        // Reset form
        setNewDowntimeMachine("");
        setNewDowntimeDescription("");
        toast({ title: "Başarılı", description: "Duruş kaydı oluşturuldu." });
    };

    const filteredDowntimes = selectedMachine === 'all'
        ? downtimes
        : downtimes.filter((d) => d.machine === selectedMachine);
    
    const machineNameList = React.useMemo(() => Array.from(new Set(machines.map(m => m.name))).sort(), [machines]);

    if (!dataLoaded.machines || !dataLoaded.downtimes) {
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
            <h1 className="text-3xl font-bold">Duruş Bakım Yönetimi</h1>
            <p className="text-muted-foreground">
              Planlı duruşları ve bakımları bildirin ve takip edin.
            </p>
          </div>
          {canManage && (
            <Button onClick={() => setCreateDialogOpen(true)}>
                <PlusCircle className="h-4 w-4 mr-2" />
                Yeni Duruş Bildirimi
            </Button>
          )}
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
                <CardTitle>Duruş Kayıtları</CardTitle>
                <CardDescription>
                Açık ve kapatılmış tüm duruş/bakım bildirimleri.
                </CardDescription>
            </div>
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
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Makine</TableHead>
                  <TableHead>Açıklama</TableHead>
                  <TableHead>Bildiren</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead>Açılış Zamanı</TableHead>
                  <TableHead>Kapanış Zamanı</TableHead>
                  <TableHead>Duruş Süresi</TableHead>
                  <TableHead>
                    <span className="sr-only">Eylemler</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDowntimes.length > 0 ? (
                    filteredDowntimes.map((downtime) => (
                    <TableRow key={downtime.id}>
                        <TableCell className="font-medium">{downtime.machine}</TableCell>
                        <TableCell className="max-w-[300px] truncate">{downtime.description}</TableCell>
                        <TableCell>{downtime.reporter}</TableCell>
                        <TableCell>
                        <Badge variant={downtime.status === "Açık" ? "default" : "secondary"} className={downtime.status === 'Açık' ? 'bg-orange-500' : ''}>
                            {downtime.status}
                        </Badge>
                        </TableCell>
                        <TableCell className="text-xs">{downtime.openDate}</TableCell>
                        <TableCell className="text-xs">{downtime.closeDate || '—'}</TableCell>
                        <TableCell className="text-xs font-medium">{calculateDuration(downtime.openDate, downtime.closeDate)}</TableCell>
                        <TableCell>
                        {canManage && (
                            <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button aria-haspopup="true" size="icon" variant="ghost">
                                <MoreHorizontal className="h-4 w-4" />
                                <span className="sr-only">Menüyü aç</span>
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                <DropdownMenuItem onSelect={() => handleCloseDowntime(downtime.id)} disabled={downtime.status === 'Kapalı'}>Duruşu Kapat</DropdownMenuItem>
                                <DropdownMenuItem onSelect={(e) => {
                                    e.preventDefault();
                                    handleDeleteClick(downtime.id)
                                }} className="text-destructive focus:bg-destructive/90 focus:text-destructive-foreground">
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
                        <TableCell colSpan={8} className="h-24 text-center">
                            Henüz duruş kaydı bulunamadı.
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
              <DialogTitle>Yeni Duruş Bildirimi</DialogTitle>
              <DialogDescription>
              Duruş yapılacak makineyi seçin ve açıklama girin.
              </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="machine" className="text-right">
                  Makine
              </Label>
              <Select value={newDowntimeMachine} onValueChange={setNewDowntimeMachine}>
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
              <div className="grid grid-cols-4 items-start gap-4">
              <Label htmlFor="description" className="text-right pt-2">
                  Açıklama <span className="text-red-500">*</span>
              </Label>
              <Textarea id="description" value={newDowntimeDescription} onChange={(e) => setNewDowntimeDescription(e.target.value)} placeholder="Duruş veya bakımla ilgili detayları buraya yazın..." className="col-span-3" rows={4} />
              </div>
          </div>
          <DialogFooter>
              <Button type="submit" onClick={handleCreateDowntime}>Bildirimi Oluştur</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
            <AlertDialogDescription>
              Bu duruş kaydı kalıcı olarak silinecektir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>Sil</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
