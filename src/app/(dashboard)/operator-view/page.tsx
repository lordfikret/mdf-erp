
"use client"

import * as React from "react"
import Link from "next/link"
import { useStore, type WorkOrder, type Machine } from "@/lib/store"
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
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { AlertTriangle, Wrench, ClipboardPlus, HardHat, CheckCircle, List, Settings2, FileSpreadsheet } from "lucide-react"
import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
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

export default function OperatorViewPage() {
  const { 
    workOrders,
    machines,
    malfunctions,
    downtimes,
    currentUser,
    dataLoaded, 
    fetchWorkOrders,
    fetchMachines,
    fetchMalfunctions,
    fetchDowntimes,
    addMalfunction,
    addDowntime,
    updateMalfunctionStatus,
    updateDowntimeStatus,
  } = useStore();
  const { toast } = useToast();

  const [isMalfunctionDialogOpen, setMalfunctionDialogOpen] = React.useState(false);
  const [isDowntimeDialogOpen, setDowntimeDialogOpen] = React.useState(false);
  const [isConfirmCloseOpen, setConfirmCloseOpen] = React.useState(false);
  const [itemToClose, setItemToClose] = React.useState<{id: string, type: 'malfunction' | 'downtime', name: string} | null>(null);
  
  React.useEffect(() => {
    fetchWorkOrders();
    fetchMachines();
    fetchMalfunctions();
    fetchDowntimes();
  }, [fetchWorkOrders, fetchMachines, fetchMalfunctions, fetchDowntimes]);

  const activeWorkOrders = React.useMemo(() => {
    return workOrders.filter(wo => wo.status === 'Devam Ediyor');
  }, [workOrders]);
  
  const assignedMachines = React.useMemo(() => {
    if (!currentUser) return [];

    const isAdminOrManager = currentUser.role === 'Admin' || currentUser.role === 'CEO' || currentUser.role === 'ÜRETİM DİREKTÖRÜ';
    
    if (isAdminOrManager) {
      return machines.sort((a, b) => a.name.localeCompare(b.name));
    }
    
    if (!currentUser.assignedMachines) return [];
    
    return machines.filter(m => currentUser.assignedMachines.includes(m.name));
  }, [currentUser, machines]);

  const assignedMachineNames = React.useMemo(() => new Set(assignedMachines.map(m => m.name)), [assignedMachines]);

  const openMalfunctionsForOperator = React.useMemo(() => {
    return malfunctions.filter(m => m.status === 'Açık' && assignedMachineNames.has(m.machine));
  }, [malfunctions, assignedMachineNames]);
  
  const openDowntimesForOperator = React.useMemo(() => {
    return downtimes.filter(d => d.status === 'Açık' && assignedMachineNames.has(d.machine));
  }, [downtimes, assignedMachineNames]);


  const handleCreateMalfunction = async (data: any) => {
    await addMalfunction(data);
    toast({ title: "Başarılı", description: "Arıza kaydı oluşturuldu." });
    setMalfunctionDialogOpen(false);
  }

  const handleCreateDowntime = async (data: any) => {
    await addDowntime(data);
    toast({ title: "Başarılı", description: "Duruş kaydı oluşturuldu." });
    setDowntimeDialogOpen(false);
  }

  const handleOpenConfirmClose = (item: {id: string, type: 'malfunction' | 'downtime', name: string}) => {
    setItemToClose(item);
    setConfirmCloseOpen(true);
  };
  
  const handleConfirmClose = async () => {
    if (!itemToClose) return;

    if (itemToClose.type === 'malfunction') {
      await updateMalfunctionStatus(itemToClose.id, 'Kapalı');
      toast({ title: "Başarılı", description: "Arıza kaydı kapatıldı." });
    } else if (itemToClose.type === 'downtime') {
      await updateDowntimeStatus(itemToClose.id, 'Kapalı');
      toast({ title: "Başarılı", description: "Duruş kaydı kapatıldı." });
    }
    
    setConfirmCloseOpen(false);
    setItemToClose(null);
  };


  if (!dataLoaded.workOrders || !dataLoaded.machines || !currentUser || !dataLoaded.malfunctions || !dataLoaded.downtimes) {
    return (
        <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-8 h-full">
         <div className="flex items-center justify-between">
          <div>
              <h1 className="text-3xl font-bold flex items-center gap-2"><HardHat className="h-8 w-8" /> Operatör Ekranı</h1>
              <p className="text-muted-foreground">Günlük işlemlere hızlı erişim paneli.</p>
          </div>
          <div>
              <Card className="p-3 bg-muted/50">
                  <div className="flex items-center gap-3">
                      <div className="text-right">
                          <p className="font-semibold">{currentUser.name}</p>
                          <p className="text-sm text-muted-foreground">{currentUser.role}</p>
                      </div>
                      <Wrench className="h-8 w-8 text-muted-foreground" />
                  </div>
              </Card>
          </div>
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 flex-1">
          <div className="lg:col-span-2 grid grid-rows-2 gap-8">
              <Card className="flex flex-col">
                  <CardHeader>
                      <CardTitle>Aktif İş Emirleri</CardTitle>
                      <CardDescription>
                          Şu anda üretimde olan ve devam eden tüm iş emirleri.
                      </CardDescription>
                  </CardHeader>
                  <CardContent className="flex-1">
                      <ScrollArea className="h-[calc(50vh-200px)]">
                           <Table>
                              <TableHeader>
                                  <TableRow>
                                      <TableHead>İş Emri No</TableHead>
                                      <TableHead>Hat</TableHead>
                                      <TableHead>Açıklama</TableHead>
                                  </TableRow>
                              </TableHeader>
                              <TableBody>
                                  {activeWorkOrders.length > 0 ? activeWorkOrders.map((order) => (
                                      <TableRow key={order.id}>
                                          <TableCell className="font-medium">{order.id_custom}</TableCell>
                                          <TableCell>{order.hat}</TableCell>
                                          <TableCell>{order.description || "Açıklama yok"}</TableCell>
                                      </TableRow>
                                  )) : (
                                      <TableRow>
                                          <TableCell colSpan={3} className="h-24 text-center">
                                              Aktif iş emri bulunmuyor.
                                          </TableCell>
                                      </TableRow>
                                  )}
                              </TableBody>
                          </Table>
                      </ScrollArea>
                  </CardContent>
              </Card>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  <Card>
                      <CardHeader>
                          <CardTitle className="flex items-center gap-2 text-destructive"><AlertTriangle className="h-5 w-5" /> Açık Arızalarım</CardTitle>
                      </CardHeader>
                      <CardContent>
                           <ScrollArea className="h-[calc(50vh-260px)]">
                               <Table>
                                  <TableHeader>
                                      <TableRow><TableHead>Makine</TableHead><TableHead className="text-right">Eylem</TableHead></TableRow>
                                  </TableHeader>
                                  <TableBody>
                                      {openMalfunctionsForOperator.length > 0 ? openMalfunctionsForOperator.map(m => (
                                          <TableRow key={m.id}>
                                              <TableCell className="font-medium">{m.machine}</TableCell>
                                              <TableCell className="text-right">
                                                  <Button size="sm" variant="outline" onClick={() => handleOpenConfirmClose({ id: m.id, type: 'malfunction', name: m.machine })}>
                                                      <CheckCircle className="h-4 w-4 mr-2" /> Kapat
                                                  </Button>
                                              </TableCell>
                                          </TableRow>
                                      )) : (
                                           <TableRow><TableCell colSpan={2} className="h-24 text-center">Açık arızanız yok.</TableCell></TableRow>
                                      )}
                                  </TableBody>
                               </Table>
                           </ScrollArea>
                      </CardContent>
                  </Card>
                   <Card>
                      <CardHeader>
                          <CardTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-500"><Wrench className="h-5 w-5" /> Açık Duruşlarım</CardTitle>
                      </CardHeader>
                      <CardContent>
                          <ScrollArea className="h-[calc(50vh-260px)]">
                               <Table>
                                   <TableHeader>
                                      <TableRow><TableHead>Makine</TableHead><TableHead className="text-right">Eylem</TableHead></TableRow>
                                  </TableHeader>
                                   <TableBody>
                                      {openDowntimesForOperator.length > 0 ? openDowntimesForOperator.map(d => (
                                          <TableRow key={d.id}>
                                              <TableCell className="font-medium">{d.machine}</TableCell>
                                              <TableCell className="text-right">
                                                   <Button size="sm" variant="outline" onClick={() => handleOpenConfirmClose({ id: d.id, type: 'downtime', name: d.machine })}>
                                                      <CheckCircle className="h-4 w-4 mr-2" /> Kapat
                                                  </Button>
                                              </TableCell>
                                          </TableRow>
                                      )) : (
                                           <TableRow><TableCell colSpan={2} className="h-24 text-center">Açık duruşunuz yok.</TableCell></TableRow>
                                      )}
                                  </TableBody>
                               </Table>
                           </ScrollArea>
                      </CardContent>
                  </Card>
                   <Card>
                      <CardHeader>
                          <CardTitle className="flex items-center gap-2 text-blue-600 dark:text-blue-500"><List className="h-5 w-5" /> Yetkili Makinelerim</CardTitle>
                      </CardHeader>
                      <CardContent>
                          <ScrollArea className="h-[calc(50vh-260px)]">
                               <Table>
                                   <TableHeader>
                                      <TableRow><TableHead>Makine Adı</TableHead></TableRow>
                                  </TableHeader>
                                   <TableBody>
                                      {assignedMachines.length > 0 ? assignedMachines.map(m => (
                                          <TableRow key={m.id}>
                                              <TableCell className="font-medium">{m.name}</TableCell>
                                          </TableRow>
                                      )) : (
                                           <TableRow><TableCell className="h-24 text-center">Size atanmış makine yok.</TableCell></TableRow>
                                      )}
                                  </TableBody>
                               </Table>
                           </ScrollArea>
                      </CardContent>
                  </Card>
              </div>
          </div>
          <div className="space-y-8">
              <Card className="bg-destructive/10 border-destructive/30 hover:bg-destructive/20 transition-colors cursor-pointer" onClick={() => setMalfunctionDialogOpen(true)}>
                  <CardContent className="p-6 flex items-center justify-between">
                      <div>
                          <h2 className="text-2xl font-bold text-destructive">Arıza Bildir</h2>
                          <p className="text-destructive/80 mt-1">Bir makinede arıza mı var? Hemen bildir.</p>
                      </div>
                      <AlertTriangle className="h-12 w-12 text-destructive" />
                  </CardContent>
              </Card>
              <Card className="bg-amber-500/10 border-amber-500/30 hover:bg-amber-500/20 transition-colors cursor-pointer" onClick={() => setDowntimeDialogOpen(true)}>
                  <CardContent className="p-6 flex items-center justify-between">
                      <div>
                          <h2 className="text-2xl font-bold text-amber-600 dark:text-amber-500">Duruş Bildir</h2>
                          <p className="text-amber-600/80 dark:text-amber-500/80 mt-1">Planlı bir duruş veya bakım mı var?</p>
                      </div>
                      <Wrench className="h-12 w-12 text-amber-600 dark:text-amber-500" />
                  </CardContent>
              </Card>

              <Card className="bg-primary/10 border-primary/30 hover:bg-primary/20 transition-colors">
                   <Link href="/uretim-girisi">
                      <CardContent className="p-6 flex items-center justify-between">
                          <div>
                              <h2 className="text-2xl font-bold text-primary">Üretim Girişi</h2>
                              <p className="text-primary/80 mt-1">Üretim adetlerini sisteme gir.</p>
                          </div>
                          <ClipboardPlus className="h-12 w-12 text-primary" />
                      </CardContent>
                  </Link>
              </Card>

              <Card className="bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/20 transition-colors">
                   <Link href="/uretim-kontrol-formlari/e-tablo">
                      <CardContent className="p-6 flex items-center justify-between">
                          <div>
                              <h2 className="text-2xl font-bold text-emerald-600 dark:text-emerald-500">Üretim Kontrol Formları</h2>
                              <p className="text-emerald-600/80 dark:text-emerald-500/80 mt-1">E-Tablo ve üretim kontrol formlarına eriş.</p>
                          </div>
                          <FileSpreadsheet className="h-12 w-12 text-emerald-600 dark:text-emerald-500" />
                      </CardContent>
                  </Link>
              </Card>
          </div>
        </div>
      </div>
      
      <ActionDialog 
        open={isMalfunctionDialogOpen}
        onOpenChange={setMalfunctionDialogOpen}
        title="Arıza Bildirimi"
        description="Arızalı makineyi seçin ve sorunla ilgili detayları girin."
        machines={assignedMachines}
        onSubmit={handleCreateMalfunction}
        showPriority
      />
      
      <ActionDialog 
        open={isDowntimeDialogOpen}
        onOpenChange={setDowntimeDialogOpen}
        title="Duruş Bildirimi"
        description="Duruş yapılacak makineyi seçin ve açıklama girin."
        machines={assignedMachines}
        onSubmit={handleCreateDowntime}
      />

       <AlertDialog open={isConfirmCloseOpen} onOpenChange={setConfirmCloseOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
            <AlertDialogDescription>
              {itemToClose?.name} makinesindeki {itemToClose?.type === 'malfunction' ? 'arıza' : 'duruş'} kaydını kapatmak istediğinizden emin misiniz?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmClose}>Evet, Kapat</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

// Reusable Dialog for Malfunction and Downtime
function ActionDialog({
  open,
  onOpenChange,
  title,
  description,
  machines,
  onSubmit,
  showPriority = false
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  machines: Machine[];
  onSubmit: (data: any) => void;
  showPriority?: boolean;
}) {
  const [selectedMachine, setSelectedMachine] = React.useState("");
  const [priority, setPriority] = React.useState<"Yüksek" | "Orta" | "Düşük" | "">("");
  const [details, setDetails] = React.useState("");
  const { toast } = useToast();

  const handleSubmit = () => {
    if (!selectedMachine || (showPriority && !priority) || !details) {
      toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
      return;
    }
    const data = {
      machine: selectedMachine,
      description: details,
      ...(showPriority && { priority })
    };
    onSubmit(data);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[525px]">
          <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="machine-dialog" className="text-right">
                  Makine
              </Label>
              <Select value={selectedMachine} onValueChange={setSelectedMachine}>
                  <SelectTrigger className="col-span-3">
                      <SelectValue placeholder="Makine Seçin" />
                  </SelectTrigger>
                  <SelectContent>
                      {machines.map((machine) => (
                          <SelectItem key={machine.id} value={machine.name}>
                              {machine.name}
                          </SelectItem>
                      ))}
                  </SelectContent>
              </Select>
              </div>
              {showPriority && (
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="priority-dialog" className="text-right">
                      Öncelik
                  </Label>
                  <Select value={priority} onValueChange={(value) => setPriority(value as any)}>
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
              )}
              <div className="grid grid-cols-4 items-start gap-4">
                <Label htmlFor="description-dialog" className="text-right pt-2">
                    Açıklama
                </Label>
                <Textarea id="description-dialog" value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Detayları buraya yazın..." className="col-span-3" rows={4} />
              </div>
          </div>
          <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>İptal</Button>
              <Button type="submit" onClick={handleSubmit}>Bildirimi Oluştur</Button>
          </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
