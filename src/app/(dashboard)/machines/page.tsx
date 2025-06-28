"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { MoreHorizontal, PlusCircle } from "lucide-react"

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
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"

type Machine = { name: string; model: string; status: "Aktif" | "Bakımda" | "Pasif"; activity: string; };

const initialMachineData: Machine[] = [
    { name: "CUP 9MM", model: "Model A", status: "Aktif", activity: "1 saat önce" },
    { name: "CUP 5.56", model: "Model A", status: "Aktif", activity: "2 saat önce" },
    { name: "ÖRS 9MM", model: "Model B", status: "Aktif", activity: "3 saat önce" },
    { name: "ÖRS 5.56", model: "Model B", status: "Bakımda", activity: "4 saat önce" },
    { name: "FMJ 1", model: "Model C", status: "Aktif", activity: "1 gün önce" },
    { name: "FMJ 2", model: "Model C", status: "Pasif", activity: "5 saat önce" },
    { name: "FMJ OPTIK 1", model: "Model D", status: "Aktif", activity: "3 gün önce" },
    { name: "FMJ OPTIK 2", model: "Model D", status: "Aktif", activity: "6 saat önce" },
    { name: "KOVAN PRES 1", model: "Model E", status: "Bakımda", activity: "7 saat önce" },
    { name: "KOVAN PRES 2", model: "Model E", status: "Aktif", activity: "2 gün önce" },
    { name: "TIRNAK AÇMA 1", model: "Model F", status: "Aktif", activity: "8 saat önce" },
    { name: "TIRNAK AÇMA 2", model: "Model F", status: "Pasif", activity: "5 gün önce" },
    { name: "TIRNAK AÇMA 3", model: "Model F", status: "Aktif", activity: "1 saat önce" },
    { name: "TIRNAK AÇMA 4", model: "Model F", status: "Aktif", activity: "2 saat önce" },
    { name: "TIRNAK AÇMA 5", model: "Model F", status: "Bakımda", activity: "3 saat önce" },
    { name: "TIRNAK AÇMA 6", model: "Model F", status: "Aktif", activity: "4 saat önce" },
    { name: "KOVAN OPTİK 1", model: "Model G", status: "Aktif", activity: "1 gün önce" },
    { name: "KOVAN OPTİK 2", model: "Model G", status: "Pasif", activity: "5 saat önce" },
    { name: "KAPSÜL ÇAKMA 1", model: "Model H", status: "Aktif", activity: "3 gün önce" },
    { name: "KAPSÜL ÇAKMA 2", model: "Model H", status: "Bakımda", activity: "6 saat önce" },
    { name: "KAPSÜL ÇAKMA 3", model: "Model H", status: "Aktif", activity: "7 saat önce" },
    { name: "KAPSÜL ÇAKMA 4", model: "Model H", status: "Aktif", activity: "2 gün önce" },
    { name: "KAPSÜL ÇAKMA 5", model: "Model H", status: "Pasif", activity: "8 saat önce" },
    { name: "KAPSÜL ÇAKMA 6", model: "Model H", status: "Aktif", activity: "5 gün önce" },
    { name: "OTOMATİK DOLUM 1", model: "Model I", status: "Aktif", activity: "1 saat önce" },
    { name: "OTOMATİK DOLUM 2", model: "Model I", status: "Bakımda", activity: "2 saat önce" },
    { name: "MEKANİK DOLUM 3", model: "Model J", status: "Aktif", activity: "3 saat önce" },
    { name: "MEKANİK DOLUM 4", model: "Model J", status: "Aktif", activity: "4 saat önce" },
    { name: "MEKANİK DOLUM 5", model: "Model J", status: "Pasif", activity: "1 gün önce" },
    { name: "MEKANİK DOLUM 6", model: "Model J", status: "Aktif", activity: "5 saat önce" },
    { name: "MANUEL DOLUM 7", model: "Model K", status: "Aktif", activity: "3 gün önce" },
    { name: "MANUEL DOLUM 8", model: "Model K", status: "Bakımda", activity: "6 saat önce" },
    { name: "MANUEL DOLUM 9", model: "Model K", status: "Aktif", activity: "7 saat önce" },
    { name: "LAKLAMA 1 - 9MM", model: "Model L", status: "Aktif", activity: "2 gün önce" },
    { name: "LAKLAMA 2 - 9MM", model: "Model L", status: "Pasif", activity: "8 saat önce" },
    { name: "OPTIK 9 MM", model: "Model M", status: "Aktif", activity: "5 gün önce" },
    { name: "CUP OPTIK 1", model: "Model N", status: "Aktif", activity: "1 saat önce" },
    { name: "CUP OPTIK 2", model: "Model N", status: "Bakımda", activity: "2 saat önce" },
    { name: "CUP OPTIK 3", model: "Model N", status: "Aktif", activity: "3 saat önce" },
    { name: "CUP OPTIK 4", model: "Model N", status: "Aktif", activity: "4 saat önce" },
    { name: "5.56 Kapsül Çakma", model: "Model O", status: "Pasif", activity: "1 gün önce" },
    { name: "5.56 Otomatik Dolum 1", model: "Model P", status: "Aktif", activity: "5 saat önce" },
];


export default function MachinesPage() {
  const router = useRouter();
  const [machines, setMachines] = React.useState<Machine[]>(initialMachineData);
  const [isDialogOpen, setDialogOpen] = React.useState(false);
  
  const [newMachineName, setNewMachineName] = React.useState("");
  const [newMachineModel, setNewMachineModel] = React.useState("");
  const [newMachineStatus, setNewMachineStatus] = React.useState<Machine["status"] | "">("");

  const handleSaveNewMachine = () => {
    if (!newMachineName || !newMachineModel || !newMachineStatus) {
        alert("Lütfen tüm alanları doldurun.");
        return;
    }
    const newMachine: Machine = {
        name: newMachineName,
        model: newMachineModel,
        status: newMachineStatus as Machine["status"],
        activity: "Şimdi eklendi",
    };
    setMachines(prev => [newMachine, ...prev]);
    setDialogOpen(false);
    setNewMachineName("");
    setNewMachineModel("");
    setNewMachineStatus("");
  };

  const handleDeleteMachine = (machineName: string) => {
    setMachines(prev => prev.filter(machine => machine.name !== machineName));
  }
  
  const handleReportMalfunction = () => {
    router.push('/maintenance');
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Makineler</h1>
          <p className="text-muted-foreground">
            Üretimdeki makineleri yönetin.
          </p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => setDialogOpen(true)}>
              <PlusCircle className="h-4 w-4 mr-2" />
              Yeni Makine Ekle
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Yeni Makine Ekle</DialogTitle>
              <DialogDescription>
                Yeni makine bilgilerini buraya girin. Kaydet'e tıkladığınızda makine listeye eklenecektir.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="name" className="text-right">
                  Makine Adı
                </Label>
                <Input id="name" value={newMachineName} onChange={(e) => setNewMachineName(e.target.value)} placeholder="örn: CUP 9MM" className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="model" className="text-right">
                  Model
                </Label>
                <Input id="model" value={newMachineModel} onChange={(e) => setNewMachineModel(e.target.value)} placeholder="örn: Model XYZ-2024" className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="status" className="text-right">
                  Durum
                </Label>
                <Select value={newMachineStatus} onValueChange={(value) => setNewMachineStatus(value as Machine["status"])}>
                    <SelectTrigger className="col-span-3">
                        <SelectValue placeholder="Durum Seçin" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="Aktif">Aktif</SelectItem>
                        <SelectItem value="Bakımda">Bakımda</SelectItem>
                        <SelectItem value="Pasif">Pasif</SelectItem>
                    </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="submit" onClick={handleSaveNewMachine}>Kaydet</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Makine Listesi</CardTitle>
          <CardDescription>
            Tüm makinelerin listesi ve durumları.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Makine Adı</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead>Son Aktivite</TableHead>
                <TableHead>
                  <span className="sr-only">Eylemler</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {machines.map((machine) => (
                <TableRow key={machine.name}>
                  <TableCell className="font-medium">{machine.name}</TableCell>
                  <TableCell>
                    <Badge variant={machine.status === "Aktif" ? "default" : machine.status === "Bakımda" ? "destructive" : "secondary"}>
                      {machine.status}
                    </Badge>
                  </TableCell>
                  <TableCell>{machine.activity}</TableCell>
                  <TableCell>
                    <AlertDialog>
                        <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button aria-haspopup="true" size="icon" variant="ghost">
                            <MoreHorizontal className="h-4 w-4" />
                            <span className="sr-only">Menüyü aç</span>
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                            <DropdownMenuItem onSelect={() => alert('Bu özellik yakında eklenecektir.')}>Düzenle</DropdownMenuItem>
                            <DropdownMenuItem onSelect={handleReportMalfunction}>Arıza Bildir</DropdownMenuItem>
                            <AlertDialogTrigger asChild>
                                <DropdownMenuItem className="text-destructive">Sil</DropdownMenuItem>
                            </AlertDialogTrigger>
                        </DropdownMenuContent>
                        </DropdownMenu>
                         <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                                <AlertDialogDescription>
                                Bu eylem geri alınamaz. Bu, makineyi kalıcı olarak silecek.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>İptal</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDeleteMachine(machine.name)}>Sil</AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
