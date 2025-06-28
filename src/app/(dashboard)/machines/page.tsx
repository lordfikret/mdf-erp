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
import { machineList } from "@/lib/data"

// Data from maintenance page to make dashboard dynamic
type Malfunction = {
    id: string;
    machine: string;
    description: string;
    reporter: string;
    priority: "Yüksek" | "Orta" | "Düşük";
    status: "Açık" | "Kapalı";
    date: string;
};

const initialMalfunctions: Malfunction[] = [
    { id: "ARZ-001", machine: "FMJ 1", description: "Makine anormal ses çıkarıyor.", reporter: "Ali Veli", priority: "Yüksek", status: "Açık", date: "25.05.2024" },
    { id: "ARZ-002", machine: "KAPSÜL ÇAKMA 1", description: "Sensör hatası veriyor, üretim durdu.", reporter: "Ayşe Fatma", priority: "Yüksek", status: "Açık", date: "25.05.2024" },
    { id: "ARZ-003", machine: "KOVAN PRES 1", description: "Yağ sızıntısı var, acil kontrol edilmeli.", reporter: "Admin User", priority: "Orta", status: "Kapalı", date: "24.05.2024" },
    { id: "ARZ-004", machine: "TIRNAK AÇMA 3", description: "Periyodik bakım zamanı geldi.", reporter: "Ali Veli", priority: "Düşük", status: "Açık", date: "23.05.2024" },
    { id: "ARZ-005", machine: "ÖRS 5.56", description: "Bakım gerekiyor", reporter: "Admin User", priority: "Orta", status: "Açık", date: "26.05.2024" },
    { id: "ARZ-006", machine: "KAPSÜL ÇAKMA 2", description: "Acil durdurma butonu çalışmıyor", reporter: "Ayşe Fatma", priority: "Yüksek", status: "Açık", date: "26.05.2024" },
];

type Machine = { name: string; model: string; status: "Aktif" | "Bakımda"; activity: string; };

export default function MachinesPage() {
  const router = useRouter();

  const malfunctioningMachineNames = new Set(
    initialMalfunctions.filter(m => m.status === 'Açık').map(m => m.machine)
  );

  const initialMachineData: Machine[] = machineList.map((machineName, index) => ({
      name: machineName,
      model: `Model ${String.fromCharCode(65 + (index % 15))}`, // Mock model
      status: malfunctioningMachineNames.has(machineName) ? "Bakımda" : "Aktif",
      activity: `${index + 1} saat önce`, // Mock activity
  }));
  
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
            Toplam {machines.length} makine bulundu.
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
                    <Badge variant={machine.status === "Bakımda" ? "destructive" : "default"}>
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
