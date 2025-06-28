"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useToast } from "@/hooks/use-toast"
import { machineList, userList } from "@/lib/data"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type ProductionEntry = {
    id: number;
    machine: string;
    produced: number;
    scrap: number;
    operator: string;
    timestamp: string;
};

const initialEntries: ProductionEntry[] = [
    { id: 1, machine: "FMJ 1", produced: 1500, scrap: 25, operator: "Ayşe Yılmaz", timestamp: "26.05.2024 14:30" },
    { id: 2, machine: "KOVAN PRES 1", produced: 2200, scrap: 40, operator: "Ayşe Yılmaz", timestamp: "26.05.2024 11:15" },
    { id: 3, machine: "FMJ 2", produced: 800, scrap: 10, operator: "Ayşe Yılmaz", timestamp: "25.05.2024 16:00" },
]

export default function UretimGirisiPage() {
    const { toast } = useToast();
    const [entries, setEntries] = React.useState<ProductionEntry[]>(initialEntries);
    const [selectedMachine, setSelectedMachine] = React.useState("");
    const [producedCount, setProducedCount] = React.useState("");
    const [scrapCount, setScrapCount] = React.useState("");
    
    // Edit state
    const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
    const [selectedEntry, setSelectedEntry] = React.useState<ProductionEntry | null>(null);
    const [editProduced, setEditProduced] = React.useState("");
    const [editScrap, setEditScrap] = React.useState("");


    // Simulate getting the logged-in user. In a real app, this would come from an auth context.
    const currentUser = userList[0]; // Simulating 'Admin User' to test edit functionality.
    const canManage = currentUser.role === 'Admin' || currentUser.role === 'Yönetici';


    const getAvailableMachines = () => {
        if (!currentUser) return [];
        if (currentUser.role === 'Admin' || currentUser.role === 'Yönetici') {
            return machineList;
        }
        return currentUser.assignedMachines;
    }
    
    const availableMachines = getAvailableMachines();

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (!selectedMachine || !producedCount) {
            toast({
                title: "Hata",
                description: "Lütfen makine seçin ve üretilen adedi girin.",
                variant: "destructive",
            });
            return;
        }

        const newEntry: ProductionEntry = {
            id: Date.now(),
            machine: selectedMachine,
            produced: parseInt(producedCount, 10) || 0,
            scrap: parseInt(scrapCount, 10) || 0,
            operator: currentUser.name, // Use the simulated user's name
            timestamp: new Date().toLocaleString('tr-TR'),
        };

        setEntries(prev => [newEntry, ...prev]);

        // Reset form
        setSelectedMachine("");
        setProducedCount("");
        setScrapCount("");
        
        toast({
            title: "Başarılı",
            description: "Üretim adedi başarıyla kaydedildi.",
        });
    }
    
    const handleEditClick = (entry: ProductionEntry) => {
        setSelectedEntry(entry);
        setEditProduced(String(entry.produced));
        setEditScrap(String(entry.scrap));
        setEditDialogOpen(true);
    };
    
    const handleSaveChanges = () => {
        if (!selectedEntry) return;

        setEntries(prev => prev.map(entry => 
            entry.id === selectedEntry.id 
            ? { 
                ...entry, 
                produced: parseInt(editProduced, 10) || 0, 
                scrap: parseInt(editScrap, 10) || 0,
              } 
            : entry
        ));
        
        setEditDialogOpen(false);
        setSelectedEntry(null);
        toast({
            title: "Güncellendi",
            description: "Giriş başarıyla güncellendi.",
        });
    };

  return (
    <>
      <div className="flex flex-col gap-8">
        <div>
          <h1 className="text-3xl font-bold">Üretim Adedi Girişi</h1>
          <p className="text-muted-foreground">
            Yetkili olduğunuz makineler için üretim ve hurda adetlerini girin.
          </p>
        </div>
        
        <div className="grid gap-8 lg:grid-cols-2">
          <Card>
              <form onSubmit={handleSubmit}>
                  <CardHeader>
                      <CardTitle>Yeni Üretim Kaydı</CardTitle>
                      <CardDescription>
                          İlgili makineyi seçip bilgileri girin ve kaydedin.
                      </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                      <div className="space-y-2">
                          <Label htmlFor="machine-select">Makine</Label>
                          <Select value={selectedMachine} onValueChange={setSelectedMachine}>
                              <SelectTrigger id="machine-select">
                                  <SelectValue placeholder="Makine Seçin" />
                              </SelectTrigger>
                              <SelectContent>
                                  {availableMachines.map((machine) => (
                                      <SelectItem key={machine} value={machine}>
                                          {machine}
                                      </SelectItem>
                                  ))}
                              </SelectContent>
                          </Select>
                      </div>
                       <div className="space-y-2">
                          <Label htmlFor="produced-count">Üretilen Adet</Label>
                          <Input 
                              id="produced-count" 
                              type="number" 
                              value={producedCount} 
                              onChange={e => setProducedCount(e.target.value)}
                              placeholder="örn: 1500" 
                              required
                          />
                      </div>
                       <div className="space-y-2">
                          <Label htmlFor="scrap-count">Hurda Adedi</Label>
                          <Input 
                              id="scrap-count" 
                              type="number" 
                              value={scrapCount} 
                              onChange={e => setScrapCount(e.target.value)}
                              placeholder="örn: 25"
                          />
                      </div>
                  </CardContent>
                  <CardFooter>
                      <Button type="submit">Kaydet</Button>
                  </CardFooter>
              </form>
          </Card>

          <Card className="flex flex-col">
              <CardHeader>
                  <CardTitle>Son Girişler</CardTitle>
                  <CardDescription>
                      Sisteme yapılan son üretim girişleri.
                  </CardDescription>
              </CardHeader>
              <CardContent className="flex-grow">
                   <Table>
                      <TableHeader>
                          <TableRow>
                          <TableHead>Makine</TableHead>
                          <TableHead>Operatör</TableHead>
                          <TableHead className="text-right">Üretim</TableHead>
                          <TableHead className="text-right">Hurda</TableHead>
                          <TableHead>Zaman</TableHead>
                          {canManage && <TableHead className="text-right">Eylemler</TableHead>}
                          </TableRow>
                      </TableHeader>
                      <TableBody>
                          {entries.slice(0, 10).map((entry) => (
                              <TableRow key={entry.id}>
                                  <TableCell className="font-medium">{entry.machine}</TableCell>
                                  <TableCell>{entry.operator}</TableCell>
                                  <TableCell className="text-right">{entry.produced.toLocaleString('tr-TR')}</TableCell>
                                  <TableCell className="text-right">{entry.scrap.toLocaleString('tr-TR')}</TableCell>
                                  <TableCell className="text-muted-foreground text-xs">{entry.timestamp}</TableCell>
                                  {canManage && (
                                      <TableCell className="text-right">
                                          <Button variant="outline" size="sm" onClick={() => handleEditClick(entry)}>
                                              Düzenle
                                          </Button>
                                      </TableCell>
                                  )}
                              </TableRow>
                          ))}
                      </TableBody>
                  </Table>
              </CardContent>
          </Card>
        </div>
      </div>
      
      <Dialog open={isEditDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent className="sm:max-w-md">
              <DialogHeader>
                  <DialogTitle>Girişi Düzenle</DialogTitle>
                  <DialogDescription>
                      {selectedEntry?.machine} için üretim ve hurda adetlerini güncelleyin.
                  </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                  <div className="grid grid-cols-4 items-center gap-4">
                      <Label htmlFor="edit-produced" className="text-right">
                          Üretilen Adet
                      </Label>
                      <Input 
                          id="edit-produced" 
                          type="number" 
                          value={editProduced}
                          onChange={(e) => setEditProduced(e.target.value)}
                          className="col-span-3"
                      />
                  </div>
                  <div className="grid grid-cols-4 items-center gap-4">
                      <Label htmlFor="edit-scrap" className="text-right">
                          Hurda Adedi
                      </Label>
                      <Input 
                          id="edit-scrap" 
                          type="number"
                          value={editScrap}
                          onChange={(e) => setEditScrap(e.target.value)}
                          className="col-span-3"
                      />
                  </div>
              </div>
              <DialogFooter>
                  <Button variant="outline" onClick={() => setEditDialogOpen(false)}>İptal</Button>
                  <Button onClick={handleSaveChanges}>Değişiklikleri Kaydet</Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>
    </>
  )
}
