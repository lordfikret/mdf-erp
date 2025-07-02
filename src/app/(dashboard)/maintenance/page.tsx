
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
import { BrainCircuit, Loader2, MoreHorizontal, PlusCircle } from "lucide-react"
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
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"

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
import { analyzeMalfunction, type MalfunctionAnalysisOutput } from "@/ai/flows/analyze-malfunction-flow"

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


export default function MaintenancePage() {
    const { malfunctions, addMalfunction, updateMalfunction, updateMalfunctionStatus, deleteMalfunction, machines, currentUser } = useStore();
    const { toast } = useToast();
    const [isCreateDialogOpen, setCreateDialogOpen] = React.useState(false);
    const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
    const [selectedMachine, setSelectedMachine] = React.useState("all");

    // State for new malfunction form
    const [newMalfunctionMachine, setNewMalfunctionMachine] = React.useState("");
    const [newMalfunctionPriority, setNewMalfunctionPriority] = React.useState<Malfunction['priority'] | "">("");
    const [newMalfunctionDescription, setNewMalfunctionDescription] = React.useState("");

    // State for edit malfunction form
    const [editingMalfunction, setEditingMalfunction] = React.useState<Malfunction | null>(null);
    const [editMalfunctionPriority, setEditMalfunctionPriority] = React.useState<Malfunction['priority'] | "">("");
    const [editMalfunctionDescription, setEditMalfunctionDescription] = React.useState("");
    
    // State for AI Analysis
    const [isAnalysisDialogOpen, setAnalysisDialogOpen] = React.useState(false);
    const [analysisResult, setAnalysisResult] = React.useState<MalfunctionAnalysisOutput | null>(null);
    const [isAnalyzing, setIsAnalyzing] = React.useState(false);

    const isAdmin = currentUser?.role === 'Admin' || currentUser?.role === 'Yönetici';

    const handleCloseMalfunction = (id: string) => {
        updateMalfunctionStatus(id, 'Kapalı');
    }

    const handleDeleteMalfunction = (id: string) => {
        deleteMalfunction(id);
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

    const handleAnalyzeMalfunction = async (malfunction: Malfunction) => {
        setIsAnalyzing(true);
        setAnalysisResult(null);
        setAnalysisDialogOpen(true);

        const historicalMalfunctions = malfunctions.filter(
            (m) => m.machine === malfunction.machine && m.id !== malfunction.id
        );

        try {
            const result = await analyzeMalfunction({
                machineName: malfunction.machine,
                currentDescription: malfunction.description,
                historicalMalfunctions: historicalMalfunctions.map(m => ({
                    description: m.description,
                    priority: m.priority,
                    status: m.status,
                    openDate: m.openDate,
                    closeDate: m.closeDate,
                })),
            });
            setAnalysisResult(result);
        } catch (error) {
            console.error("AI analysis failed:", error);
            toast({
                title: "Analiz Başarısız",
                description: "Yapay zeka analizi sırasında bir hata oluştu.",
                variant: "destructive",
            });
            setAnalysisDialogOpen(false);
        } finally {
            setIsAnalyzing(false);
        }
    };


    const filteredMalfunctions = selectedMachine === 'all'
        ? malfunctions
        : malfunctions.filter((m) => m.machine === selectedMachine);
    
    const machineNameList = React.useMemo(() => [...new Set(machines.map(m => m.name))].sort(), [machines]);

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
          <Button onClick={() => setCreateDialogOpen(true)}>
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
                {filteredMalfunctions.map((malfunction) => (
                  <TableRow key={malfunction.id}>
                    <TableCell className="font-medium">{malfunction.machine}</TableCell>
                    <TableCell className="max-w-[300px] truncate">{malfunction.description}</TableCell>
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
                              <DropdownMenuItem onSelect={() => handleAnalyzeMalfunction(malfunction)} disabled={malfunction.status === 'Kapalı'}>
                                <BrainCircuit className="mr-2 h-4 w-4" />
                                Yapay Zeka ile Analiz Et
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => handleCloseMalfunction(malfunction.id)} disabled={malfunction.status === 'Kapalı'}>Arızayı Kapat</DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => handleOpenEditDialog(malfunction)} disabled={malfunction.status === 'Kapalı'}>Düzenle</DropdownMenuItem>
                              {isAdmin && (
                                <AlertDialogTrigger asChild>
                                  <DropdownMenuItem className="text-destructive">Sil</DropdownMenuItem>
                                </AlertDialogTrigger>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                          <AlertDialogContent>
                              <AlertDialogHeader>
                                  <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                  Bu eylem geri alınamaz. Arıza kaydı kalıcı olarak silinecektir.
                                  </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                  <AlertDialogCancel>İptal</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleDeleteMalfunction(malfunction.id)}>Sil</AlertDialogAction>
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

      <Dialog open={isAnalysisDialogOpen} onOpenChange={setAnalysisDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
                <BrainCircuit /> Yapay Zeka Arıza Analizi
            </DialogTitle>
            <DialogDescription>
              Yapay zeka, bu arızayı geçmiş verilerle karşılaştırarak analiz etti.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-6 max-h-[60vh] overflow-y-auto pr-4">
            {isAnalyzing && (
              <div className="flex flex-col items-center justify-center gap-4 p-8">
                <Loader2 className="h-10 w-10 animate-spin text-primary" />
                <p className="text-muted-foreground">Analiz ediliyor, lütfen bekleyin...</p>
              </div>
            )}
            {analysisResult && (
              <div className="space-y-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">{analysisResult.summary}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">
                        {analysisResult.isRecurring 
                            ? `Bu sorun daha önce ${analysisResult.recurringCount} kez tekrar etmiş.`
                            : "Bu sorunla ilk kez karşılaşılıyor."
                        }
                    </p>
                  </CardContent>
                </Card>

                <div>
                    <h3 className="font-semibold mb-2">Detaylı Analiz</h3>
                    <p className="text-sm text-muted-foreground bg-muted/50 p-4 rounded-md whitespace-pre-wrap">{analysisResult.analysis}</p>
                </div>
                 <div>
                    <h3 className="font-semibold mb-2">Önerilen Eylemler</h3>
                    <ul className="space-y-2 list-decimal list-inside">
                        {analysisResult.suggestedActions.map((action, index) => (
                            <li key={index} className="text-sm text-muted-foreground">{action}</li>
                        ))}
                    </ul>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAnalysisDialogOpen(false)}>Kapat</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
