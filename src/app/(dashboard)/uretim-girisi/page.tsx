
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

    // Simulate getting the logged-in user. In a real app, this would come from an auth context.
    // To test an Admin, you could use userList[0].
    // To test an Operator, you could use userList[2].
    const currentUser = userList[1]; // Simulating 'Ali Veli' (Yönetici) is logged in.

    const getAvailableMachines = () => {
        if (!currentUser) return [];
        if (currentUser.role === 'Admin') {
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

  return (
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
                    Bu operatör tarafından yapılan son üretim girişleri.
                </CardDescription>
            </CardHeader>
            <CardContent className="flex-grow">
                 <Table>
                    <TableHeader>
                        <TableRow>
                        <TableHead>Makine</TableHead>
                        <TableHead className="text-right">Üretim</TableHead>
                        <TableHead className="text-right">Hurda</TableHead>
                        <TableHead>Zaman</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {entries.slice(0, 10).map((entry) => (
                            <TableRow key={entry.id}>
                                <TableCell className="font-medium">{entry.machine}</TableCell>
                                <TableCell className="text-right">{entry.produced.toLocaleString()}</TableCell>
                                <TableCell className="text-right">{entry.scrap.toLocaleString()}</TableCell>
                                <TableCell className="text-muted-foreground text-xs">{entry.timestamp}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
      </div>
    </div>
  )
}
