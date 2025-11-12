
"use client"

import * as React from "react"
import { useStore, type GeneratedLot } from "@/lib/store"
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
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Loader2, Trash2, Wand2 } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format } from "date-fns"

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ".split(""); // I, O excluded
const MONTHS = [
    { code: "A", name: "Ocak" }, { code: "B", name: "Şubat" }, { code: "C", name: "Mart" },
    { code: "D", name: "Nisan" }, { code: "E", name: "Mayıs" }, { code: "F", name: "Haziran" },
    { code: "G", name: "Temmuz" }, { code: "H", name: "Ağustos" }, { code: "I", name: "Eylül" },
    { code: "J", name: "Ekim" }, { code: "K", name: "Kasım" }, { code: "L", name: "Aralık" }
];

export default function LotGeneratorPage() {
    const { generatedLots, fetchGeneratedLots, addGeneratedLot, deleteGeneratedLot, dataLoaded, hasPermission } = useStore();
    const { toast } = useToast();

    // Form state
    const [kalibre, setKalibre] = React.useState("SP");
    const [uretimHatti, setUretimHatti] = React.useState("1");
    const [vardiya, setVardiya] = React.useState("X");
    const [eczaYili, setEczaYili] = React.useState("A");
    const [eczaAyi, setEczaAyi] = React.useState("A");
    const [eczaGunu, setEczaGunu] = React.useState("01");
    const [eczaPkNo, setEczaPkNo] = React.useState("");
    const [montajAyi, setMontajAyi] = React.useState(() => format(new Date(), 'MM'));
    const [montajGunu, setMontajGunu] = React.useState(() => format(new Date(), 'dd'));

    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [isAlertOpen, setIsAlertOpen] = React.useState(false);
    const [lotToDelete, setLotToDelete] = React.useState<string | null>(null);
    
    // Pagination state
    const [currentPage, setCurrentPage] = React.useState(1);
    const itemsPerPage = 10;
    
    const canManageLots = hasPermission('manage_chemical_lots');

    React.useEffect(() => {
        fetchGeneratedLots();
    }, [fetchGeneratedLots]);
    
    const sortedLots = React.useMemo(() => {
        return (generatedLots || []).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }, [generatedLots]);

    const totalPages = Math.ceil(sortedLots.length / itemsPerPage);
    const paginatedLots = React.useMemo(() => {
      const startIndex = (currentPage - 1) * itemsPerPage;
      return sortedLots.slice(startIndex, startIndex + itemsPerPage);
    }, [sortedLots, currentPage, itemsPerPage]);


    const generatedLotNumber = React.useMemo(() => {
        return `${kalibre}${uretimHatti}${vardiya}${eczaYili}${eczaAyi}${eczaGunu}${eczaPkNo}${montajAyi}${montajGunu}`;
    }, [kalibre, uretimHatti, vardiya, eczaYili, eczaAyi, eczaGunu, eczaPkNo, montajAyi, montajGunu]);

    const handleCreateLot = async () => {
        if (!eczaPkNo) {
            toast({ title: "Hata", description: "Lütfen Ecza PK No alanını doldurun.", variant: "destructive" });
            return;
        }
        setIsSubmitting(true);
        try {
            await addGeneratedLot(generatedLotNumber);
            toast({ title: "Başarılı", description: `Lot numarası "${generatedLotNumber}" oluşturuldu.` });
        } catch (error) {
            toast({ title: "Hata", description: "Lot oluşturulurken bir hata oluştu.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handleDeleteClick = (lotId: string) => {
        setLotToDelete(lotId);
        setIsAlertOpen(true);
    };

    const handleConfirmDelete = async () => {
        if (lotToDelete) {
            await deleteGeneratedLot(lotToDelete);
            toast({ title: "Başarılı", description: "Lot numarası başarıyla silindi." });
            setLotToDelete(null);
            setIsAlertOpen(false);
        }
    };

    if (!dataLoaded.generatedLots) {
        return <div className="flex h-full w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>;
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <Card className="lg:col-span-2">
                <CardHeader>
                    <CardTitle>Lot Numarası Oluşturucu</CardTitle>
                    <CardDescription>Kapsül montaj fabrikası için standart lot numaraları oluşturun.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                        {/* Selections */}
                        <div className="space-y-2"><Label>Kalibre</Label><Select value={kalibre} onValueChange={setKalibre}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="SP">SP</SelectItem><SelectItem value="SR">SR</SelectItem><SelectItem value="LR">LR</SelectItem></SelectContent></Select></div>
                        <div className="space-y-2"><Label>Üretim Hattı</Label><Select value={uretimHatti} onValueChange={setUretimHatti}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="1">1</SelectItem><SelectItem value="2">2</SelectItem><SelectItem value="3">3</SelectItem></SelectContent></Select></div>
                        <div className="space-y-2"><Label>Vardiya</Label><Select value={vardiya} onValueChange={setVardiya}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="X">X</SelectItem><SelectItem value="Y">Y</SelectItem><SelectItem value="Z">Z</SelectItem></SelectContent></Select></div>
                        <div className="space-y-2"><Label>Ecza Yılı</Label><Select value={eczaYili} onValueChange={setEczaYili}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{ALPHABET.map(char => <SelectItem key={char} value={char}>{char}</SelectItem>)}</SelectContent></Select></div>
                        <div className="space-y-2"><Label>Ecza Ayı</Label><Select value={eczaAyi} onValueChange={setEczaAyi}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{MONTHS.map(m => <SelectItem key={m.code} value={m.code}>{`${m.code} (${m.name})`}</SelectItem>)}</SelectContent></Select></div>
                        <div className="space-y-2"><Label>Ecza Günü</Label><Select value={eczaGunu} onValueChange={setEczaGunu}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map(day => <SelectItem key={day} value={day}>{day}</SelectItem>)}</SelectContent></Select></div>
                        <div className="space-y-2"><Label>Ecza PK No</Label><Input type="number" value={eczaPkNo} onChange={e => setEczaPkNo(e.target.value)} placeholder="Sayı girin"/></div>
                        <div className="space-y-2"><Label>Montaj Ayı</Label><Select value={montajAyi} onValueChange={setMontajAyi}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map(month => <SelectItem key={month} value={month}>{month}</SelectItem>)}</SelectContent></Select></div>
                        <div className="space-y-2"><Label>Montaj Günü</Label><Select value={montajGunu} onValueChange={setMontajGunu}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map(day => <SelectItem key={day} value={day}>{day}</SelectItem>)}</SelectContent></Select></div>
                    </div>
                     <div className="space-y-3">
                        <Label>Oluşturulan Lot Numarası</Label>
                        <div className="p-4 border rounded-md bg-muted font-mono text-lg text-center tracking-widest">
                           {generatedLotNumber}
                        </div>
                    </div>
                    {canManageLots && (
                        <Button onClick={handleCreateLot} disabled={isSubmitting}>
                            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
                            Lot Oluştur ve Kaydet
                        </Button>
                    )}
                </CardContent>
            </Card>
            <Card>
                 <CardHeader>
                    <CardTitle>Oluşturulan Tüm Lotlar</CardTitle>
                    <CardDescription>Sistemde oluşturulan tüm lot numaraları.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Lot Numarası</TableHead>
                                <TableHead>Oluşturan</TableHead>
                                <TableHead>Tarih</TableHead>
                                {canManageLots && <TableHead className="text-right">Eylem</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {paginatedLots.map(lot => (
                                <TableRow key={lot.id}>
                                    <TableCell className="font-mono">{lot.lotNumber}</TableCell>
                                    <TableCell>{lot.creatorName}</TableCell>
                                    <TableCell>{new Date(lot.createdAt).toLocaleString('tr-TR')}</TableCell>
                                    {canManageLots && (
                                        <TableCell className="text-right">
                                            <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => handleDeleteClick(lot.id)}>
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </TableCell>
                                    )}
                                </TableRow>
                            ))}
                            {paginatedLots.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={canManageLots ? 4 : 3} className="h-24 text-center">
                                        Henüz oluşturulmuş lot bulunamadı.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                    <div className="flex items-center justify-end space-x-2 py-4">
                        <div className="flex-1 text-sm text-muted-foreground">
                            Toplam {sortedLots.length} lottan {Math.min((currentPage - 1) * itemsPerPage + 1, sortedLots.length)}-{Math.min(currentPage * itemsPerPage, sortedLots.length)} arası gösteriliyor.
                        </div>
                        <div className="space-x-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
                                disabled={currentPage === 1}
                            >
                                Önceki
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
                                disabled={currentPage === totalPages || totalPages === 0}
                            >
                                Sonraki
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>
            
            <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Bu lot numarası kalıcı olarak silinecektir. Bu işlem geri alınamaz.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>İptal</AlertDialogCancel>
                    <AlertDialogAction onClick={handleConfirmDelete}>Sil</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
        </div>
    )
}
