"use client"

import * as React from "react"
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
import { MoreHorizontal, PlusCircle } from "lucide-react"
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

const machineList = [ "CUP 9MM", "CUP 5.56", "ÖRS 9MM", "ÖRS 5.56", "FMJ 1", "FMJ 2", "FMJ OPTIK 1", "FMJ OPTIK 2", "KOVAN PRES 1", "KOVAN PRES 2", "TIRNAK AÇMA 1", "TIRNAK AÇMA 2", "TIRNAK AÇMA 3", "TIRNAK AÇMA 4", "TIRNAK AÇMA 5", "TIRNAK AÇMA 6", "KOVAN OPTİK 1", "KOVAN OPTİK 2", "KAPSÜL ÇAKMA 1", "KAPSÜL ÇAKMA 2", "KAPSÜL ÇAKMA 3", "KAPSÜL ÇAKMA 4", "KAPSÜL ÇAKMA 5", "KAPSÜL ÇAKMA 6", "OTOMATİK DOLUM 1", "OTOMATİK DOLUM 2", "MEKANİK DOLUM 3", "MEKANİK DOLUM 4", "MEKANİK DOLUM 5", "MEKANİK DOLUM 6", "MANUEL DOLUM 7", "MANUEL DOLUM 8", "MANUEL DOLUM 9", "LAKLAMA 1 - 9MM", "LAKLAMA 2 - 9MM", "OPTIK 9 MM", "CUP OPTIK 1", "CUP OPTIK 2", "CUP OPTIK 3", "CUP OPTIK 4", "5.56 Kapsül Çakma", "5.56 Otomatik Dolum 1" ];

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
]

export default function MaintenancePage() {
    const [malfunctions, setMalfunctions] = React.useState(initialMalfunctions);
    const [isDialogOpen, setDialogOpen] = React.useState(false);
    const [selectedMachine, setSelectedMachine] = React.useState("all");

    // State for new malfunction form
    const [newMalfunctionMachine, setNewMalfunctionMachine] = React.useState("");
    const [newMalfunctionPriority, setNewMalfunctionPriority] = React.useState<Malfunction['priority'] | "">("");
    const [newMalfunctionDescription, setNewMalfunctionDescription] = React.useState("");

    const handleCloseMalfunction = (id: string) => {
        setMalfunctions(prev => prev.map(m => m.id === id ? {...m, status: 'Kapalı'} : m))
    }

    const handleCreateMalfunction = () => {
        if (!newMalfunctionMachine || !newMalfunctionPriority || !newMalfunctionDescription) {
            alert("Lütfen tüm alanları doldurun.");
            return;
        }

        const newId = `ARZ-${String(malfunctions.length + 1).padStart(3, '0')}`;
        const newDate = new Date().toLocaleDateString('tr-TR');

        const newMalfunction: Malfunction = {
            id: newId,
            machine: newMalfunctionMachine,
            description: newMalfunctionDescription,
            priority: newMalfunctionPriority as Malfunction['priority'],
            status: "Açık",
            reporter: "Admin User",
            date: newDate,
        };

        setMalfunctions(prev => [newMalfunction, ...prev]);
        setDialogOpen(false);
        // Reset form
        setNewMalfunctionMachine("");
        setNewMalfunctionPriority("");
        setNewMalfunctionDescription("");
    };

    const filteredMalfunctions = selectedMachine === 'all'
        ? malfunctions
        : malfunctions.filter((m) => m.machine === selectedMachine);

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
          <Button onClick={() => setDialogOpen(true)}>
            <PlusCircle className="h-4 w-4 mr-2" />
            Yeni Arıza Bildirimi
          </Button>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
                <CardTitle>Arıza Kayıtları</CardTitle>
                <CardDescription>
                Açık ve kapatılmış tüm arıza bildirimleri.
                </CardDescription>
            </div>
            <Select value={selectedMachine} onValueChange={setSelectedMachine}>
                <SelectTrigger className="w-[240px]">
                    <SelectValue placeholder="Makineye Göre Filtrele" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Tüm Makineler</SelectItem>
                    {machineList.map((machine) => (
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
                  <TableHead>Öncelik</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead>Tarih</TableHead>
                  <TableHead>
                    <span className="sr-only">Eylemler</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMalfunctions.map((malfunction) => (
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
                    <TableCell>{malfunction.date}</TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button aria-haspopup="true" size="icon" variant="ghost">
                            <MoreHorizontal className="h-4 w-4" />
                            <span className="sr-only">Menüyü aç</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                          <DropdownMenuItem onSelect={() => handleCloseMalfunction(malfunction.id)} disabled={malfunction.status === 'Kapalı'}>Arızayı Kapat</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => alert('Bu özellik yakında eklenecektir.')}>Düzenle</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

       <Dialog open={isDialogOpen} onOpenChange={setDialogOpen}>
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
                      {machineList.map((machine) => (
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
    </>
  )
}
