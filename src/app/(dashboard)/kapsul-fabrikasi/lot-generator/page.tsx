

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
import { Loader2, Trash2, Wand2, Printer } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format } from "date-fns"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { renderToStaticMarkup } from 'react-dom/server';
import { LotTakipSayfasi } from "./LotTakipSayfasi"
import { cn } from "@/lib/utils"


const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ".split(""); // I, O excluded
const MONTHS = [
    { code: "A", name: "Ocak" }, { code: "B", name: "Şubat" }, { code: "C", name: "Mart" },
    { code: "D", name: "Nisan" }, { code: "E", name: "Mayıs" }, { code: "F", name: "Haziran" },
    { code: "G", name: "Temmuz" }, { code: "H", name: "Ağustos" },
    { code: "I", name: "Eylül" }, { code: "J", name: "Ekim" }, { code: "K", name: "Kasım" }, { code: "L", name: "Aralık" }
];

const LotEtiketi = ({ lot }: { lot: GeneratedLot & { details: ReturnType<typeof parseLotNumber> } }) => {
    if (!lot) return null;

    const { details, lotNumber, creatorName, createdAt } = lot;

    return (
        <div className="printable-label bg-white text-black p-4 border-2 border-black font-sans w-[378px] h-[264px] flex flex-col justify-between">
            <header className="flex justify-between items-start pb-2 border-b border-gray-300">
                <div className="text-xs">
                    <p><strong className="w-20 inline-block">FORM NO:</strong> FR-K-03</p>
                    <p><strong className="w-20 inline-block">YAYIN TARİHİ:</strong> 01.01.2024</p>
                    <p><strong className="w-20 inline-block">REV NO/TARİH:</strong> 00/--</p>
                </div>
                <div className="text-center">
                    <h1 className="text-lg font-bold">KAPSÜL MONTAJ</h1>
                    <h2 className="text-sm font-semibold">LOT ETİKETİ</h2>
                </div>
                 <img src="https://images.crunchbase.com/image/upload/c_pad,h_256,w_256,f_auto,q_auto:eco,dpr_1/54a422821e1b446994fa413bb11a79ac" alt="Logo" className="h-12 w-12"/>
            </header>
            
            <section className="text-xs space-y-1 my-2">
                <div className="grid grid-cols-2 gap-x-4">
                    <p><strong className="w-24 inline-block">KALİBRE:</strong> {details.kalibre}</p>
                    <p><strong className="w-24 inline-block">ÜRETİM HATTI:</strong> {details.uretimHatti}</p>
                    <p><strong className="w-24 inline-block">ECZA YILI/AYI/GÜNÜ:</strong> {`${details.eczaYili} / ${details.eczaAyi} / ${details.eczaGunu}`}</p>
                    <p><strong className="w-24 inline-block">ECZA P.K. NO:</strong> {details.eczaPkNo}</p>
                    <p><strong className="w-24 inline-block">MONTAJ TARİHİ:</strong> {details.montajGunu}.{details.montajAyi}</p>
                    <p><strong className="w-24 inline-block">VARDİYA:</strong> {details.vardiya}</p>
                </div>
                <div className="pt-2">
                    <strong className="block text-center mb-1">LOT NUMARASI</strong>
                    <p className="font-bold text-xl text-center tracking-widest border-2 border-black py-1 rounded-md">{lotNumber}</p>
                </div>
            </section>

            <footer className="flex justify-between items-center text-[10px] border-t border-gray-300 pt-1">
                <p><strong className="w-20 inline-block">OLUŞTURAN:</strong> {creatorName}</p>
                <p><strong className="w-20 inline-block">OLUŞTURMA TARİHİ:</strong> {new Date(createdAt).toLocaleString('tr-TR')}</p>
            </footer>
        </div>
    );
};

const PrintDialog = ({
    open,
    onOpenChange,
    children,
    isLandscape = false,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    children: React.ReactNode;
    isLandscape?: boolean;
}) => {
    const handlePrint = () => {
        const content = renderToStaticMarkup(children);
        const printWindow = window.open('', '', `height=${isLandscape ? '800' : '400'},width=${isLandscape ? '1200' : '600'}`);
        if (printWindow) {
            printWindow.document.write('<html><head><title>Yazdır</title>');
            const styles = Array.from(document.styleSheets)
              .map(styleSheet => {
                  try {
                      return Array.from(styleSheet.cssRules)
                          .map(rule => rule.cssText)
                          .join('');
                  } catch (e) {
                      console.error("Access to stylesheet %s is denied. Skipping.", styleSheet.href);
                      return '';
                  }
              })
              .join('\n');

            let pageStyle = '';
            if (isLandscape) {
                pageStyle = '@page { size: 297mm 210mm; margin: 0.5cm; }';
            } else {
                pageStyle = '@page { size: 100mm 70mm; margin: 0; }';
            }

            printWindow.document.write(`<style>
                ${pageStyle}
                body { margin: 0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                .printable-label { width: 378px; height: 264px; }
                .printable-page { width: 100%; background: white; color: black; font-family: sans-serif; }
                ${styles}
            </style>`);
            printWindow.document.write('</head><body>');
            printWindow.document.write(content);
            printWindow.document.write('</body></html>');
            printWindow.document.close();
            printWindow.focus();
            printWindow.print();
            printWindow.close();
        }
    };
    
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={cn("sm:max-w-4xl", !isLandscape && "sm:max-w-md")}>
                <DialogHeader>
                    <DialogTitle>Yazdırma Önizleme</DialogTitle>
                    <DialogDescription>Aşağıdaki etiket yazdırılacak. Onaylıyorsanız yazdırın.</DialogDescription>
                </DialogHeader>
                <div className={cn("flex justify-center p-4 bg-muted rounded-md", isLandscape && "max-h-[70vh] overflow-auto")}>{children}</div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button>
                    <Button onClick={handlePrint}><Printer className="mr-2 h-4 w-4"/> Yazdır</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};


const parseLotNumber = (lotNumber: string) => {
    return {
        kalibre: lotNumber.substring(0, 2),
        uretimHatti: lotNumber.substring(2, 3),
        vardiya: lotNumber.substring(3, 4),
        eczaYili: lotNumber.substring(4, 5),
        eczaAyi: lotNumber.substring(5, 6),
        eczaGunu: lotNumber.substring(6, 8),
        eczaPkNo: lotNumber.substring(8, lotNumber.length - 4),
        montajAyi: lotNumber.substring(lotNumber.length - 4, lotNumber.length - 2),
        montajGunu: lotNumber.substring(lotNumber.length - 2),
    };
};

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
    
    // Print state
    const [isEtiketPrintDialogOpen, setIsEtiketPrintDialogOpen] = React.useState(false);
    const [isSayfaPrintDialogOpen, setIsSayfaPrintDialogOpen] = React.useState(false);
    const [lotToPrint, setLotToPrint] = React.useState<GeneratedLot | null>(null);
    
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
    
    const handlePrintClick = (lot: GeneratedLot, type: 'etiket' | 'sayfa') => {
        setLotToPrint(lot);
        if (type === 'etiket') {
            setIsEtiketPrintDialogOpen(true);
        } else {
            setIsSayfaPrintDialogOpen(true);
        }
    };

    if (!dataLoaded.generatedLots) {
        return <div className="flex h-full w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>;
    }

    return (
        <>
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
                                    <TableHead className="text-right">Eylemler</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {paginatedLots.map(lot => (
                                    <TableRow key={lot.id}>
                                        <TableCell className="font-mono">{lot.lotNumber}</TableCell>
                                        <TableCell>{lot.creatorName}</TableCell>
                                        <TableCell>{new Date(lot.createdAt).toLocaleString('tr-TR')}</TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="outline" size="sm" className="mr-2" onClick={() => handlePrintClick(lot, 'etiket')}>
                                                Etiket Yazdır
                                            </Button>
                                             <Button variant="outline" size="sm" className="mr-2" onClick={() => handlePrintClick(lot, 'sayfa')}>
                                                Sayfa Yazdır
                                            </Button>
                                            {canManageLots && (
                                                <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => handleDeleteClick(lot.id)}>
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            )}
                                        </TableCell>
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
             <PrintDialog open={isEtiketPrintDialogOpen} onOpenChange={setIsEtiketPrintDialogOpen}>
                {lotToPrint && <LotEtiketi lot={{ ...lotToPrint, details: parseLotNumber(lotToPrint.lotNumber) }} />}
            </PrintDialog>
             <PrintDialog open={isSayfaPrintDialogOpen} onOpenChange={setIsSayfaPrintDialogOpen} isLandscape={true}>
                {lotToPrint && <LotTakipSayfasi lot={{ ...lotToPrint, details: parseLotNumber(lotToPrint.lotNumber) }} />}
            </PrintDialog>
        </>
    )
}
