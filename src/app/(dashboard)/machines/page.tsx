"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { MoreHorizontal, PlusCircle } from "lucide-react"
import { useStore, type Machine } from "@/lib/store"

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

export default function MachinesPage() {
  const router = useRouter();
  const { machines, addMachine, deleteMachine } = useStore();
  const [isDialogOpen, setDialogOpen] = React.useState(false);
  
  const [newMachineName, setNewMachineName] = React.useState("");
  const [newMachineModel, setNewMachineModel] = React.useState("");
  const [newMachineStatus, setNewMachineStatus] = React.useState<Machine["status"] | "">("");

  const handleSaveNewMachine = () => {
    if (!newMachineName || !newMachineModel || !newMachineStatus) {
        alert("Lütfen tüm alanları doldurun.");
        return;
    }
    const newMachine: Omit<Machine, 'activity'> = {
        name: newMachineName,
        model: newMachineModel,
        status: newMachineStatus as Machine["status"],
    };
    addMachine(newMachine);
    setDialogOpen(false);
    setNewMachineName("");
    setNewMachineModel("");
    setNewMachineStatus("");
  };

  const handleDelete = (machineName: string) => {
    deleteMachine(machineName);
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
                                <AlertDialogAction onClick={() => handleDelete(machine.name)}>Sil</AlertDialogAction>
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
