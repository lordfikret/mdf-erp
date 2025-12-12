
"use client"

import * as React from "react"
import { useStore, type ReferenceSample } from "@/lib/store"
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
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Loader2, PlusCircle, Trash2, Printer, Edit, Download } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { Badge } from "@/components/ui/badge"
import { renderToStaticMarkup } from 'react-dom/server';
import * as XLSX from "xlsx"
import { format } from "date-fns"

const LabelToPrint = ({ item }: { item: ReferenceSample }) => {
    return (
        <div className="printable-label bg-white text-black font-sans flex flex-col justify-start" style={{ width: '100mm', height: '70mm', padding: '10px', boxSizing: 'border-box' }}>
            <div className="text-center">
                 <h1 className="text-center font-bold text-base mb-2">ŞAHİT NUMUNE ETİKETİ</h1>
            </div>
             <div className="space-y-1 text-xs mt-4">
                <div className="flex items-center">
                    <strong className="w-28 text-left font-semibold">TARİH:</strong>
                    <span className="flex-1 p-1 text-left">{new Date(item.date).toLocaleDateString('tr-TR')}</span>
                </div>
                <div className="flex items-center">
                    <strong className="w-28 text-left font-semibold">MARKALAMA:</strong>
                    <span className="flex-1 p-1 text-left">{item.marking}</span>
                </div>
                <div className="flex items-center">
                    <strong className="w-28 text-left font-semibold">KALİBRE:</strong>
                    <span className="flex-1 p-1 text-left">{item.caliber}</span>
                </div>
                <div className="flex items-center">
                    <strong className="w-28 text-left font-semibold">LAK:</strong>
                    <span className="flex-1 p-1 text-left">{item.lacquer ? 'Var' : 'Yok'}</span>
                </div>
                 <div className="flex items-start">
                    <strong className="w-28 text-left font-semibold shrink-0">LOT NUMARALARI:</strong>
                    <div className="flex-1 p-1 text-left flex flex-wrap gap-1">
                        {item.lotNumbers.map((lot, idx) => (
                           <span key={idx} className="font-mono">{lot}{idx < item.lotNumbers.length - 1 ? ',' : ''}</span>
                        ))}
                    </div>
                </div>
            </div>
            <div className="text-center text-[8px] mt-auto border-t border-black pt-1">
                Bu Etiket MEDEFERP sistemi tarafından hazırlanmıştır.
            </div>
        </div>
    );
};

const PrintDialog = ({
  isOpen,
  setOpen,
  item,
}: {
  isOpen: boolean,
  setOpen: (open: boolean) => void,
  item: ReferenceSample | null,
}) => {
    if (!item) return null;

    const handlePrint = () => {
        const content = renderToStaticMarkup(<LabelToPrint item={item} />);
        const printWindow = window.open('', '', 'height=400,width=600');
        if (printWindow) {
            printWindow.document.write(`
                <html>
                <head>
                    <title>Etiket Yazdır</title>
                    <style>
                        @page { size: 100mm 70mm; margin: 0; }
                        body { margin: 0; font-family: sans-serif; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                        ${Array.from(document.styleSheets).map(s => { try { return Array.from(s.cssRules).map(r => r.cssText).join('') } catch { return '' }}).join('\n')}
                    </style>
                </head>
                <body>${content}</body>
                </html>
            `);
            printWindow.document.close();
            printWindow.focus();
            printWindow.print();
            printWindow.close();
        }
    }

    return (
        <Dialog open={isOpen} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Etiket Önizlemesi</DialogTitle>
                </DialogHeader>
                 <div className="flex justify-center p-4 bg-muted rounded-md">
                    <LabelToPrint item={item} />
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setOpen(false)}>Kapat</Button>
                    <Button onClick={handlePrint}><Printer className="mr-2 h-4 w-4" /> Yazdır</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};


export default function SahitNumunePage() {
  const {
    referenceSamples,
    fetchReferenceSamples,
    addReferenceSample,
    updateReferenceSample,
    deleteReferenceSample,
    dataLoaded,
    hasPermission,
  } = useStore();
  const { toast } = useToast();
  
  const [isDialogOpen, setDialogOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<ReferenceSample | null>(null);
  const [isAlertOpen, setAlertOpen] = React.useState(false);
  const [itemToDelete, setItemToDelete] = React.useState<string | null>(null);
  const [isPrintDialogOpen, setPrintDialogOpen] = React.useState(false);
  const [itemToPrint, setItemToPrint] = React.useState<ReferenceSample | null>(null);

  const canManage = hasPermission('manage_shipments'); // Reusing permission

  React.useEffect(() => {
    fetchReferenceSamples();
  }, [fetchReferenceSamples]);

  const handleOpenDialog = (item: ReferenceSample | null = null) => {
    setEditingItem(item);
    setDialogOpen(true);
  };

  const handleSave = async (data: any) => {
    try {
      if (editingItem) {
        await updateReferenceSample(editingItem.id, data);
        toast({ title: "Başarılı", "description": "Şahit numune kaydı güncellendi." });
      } else {
        await addReferenceSample(data);
        toast({ title: "Başarılı", description: "Şahit numune kaydı oluşturuldu." });
      }
      setDialogOpen(false);
      setEditingItem(null);
    } catch (error) {
      toast({ title: "Hata", description: "Kayıt sırasında bir hata oluştu.", variant: "destructive" });
    }
  };

  const handleDeleteClick = (id: string) => {
    setItemToDelete(id);
    setAlertOpen(true);
  };
  
  const confirmDelete = async () => {
      if (itemToDelete) {
          await deleteReferenceSample(itemToDelete);
          toast({ title: "Başarılı", description: "Kayıt silindi."});
          setAlertOpen(false);
          setItemToDelete(null);
      }
  };
  
  const handlePrintClick = (item: ReferenceSample) => {
    setItemToPrint(item);
    setPrintDialogOpen(true);
  };
  
  const handleExport = () => {
    if (referenceSamples.length === 0) {
      toast({ title: "Veri Yok", description: "Dışa aktarılacak veri bulunamadı." });
      return;
    }
    const dataToExport = referenceSamples.map(item => ({
        'Tarih': new Date(item.date).toLocaleDateString('tr-TR'),
        'Lot Numaraları': item.lotNumbers.join(', '),
        'Markalama': item.marking,
        'Kalibre': item.caliber,
        'Grain': item.grain,
        'Lak': item.lacquer ? 'Var' : 'Yok',
        'Ülke': item.country,
        'Ekleyen': item.createdBy,
        'Kayıt Zamanı': new Date(item.createdAt).toLocaleString('tr-TR'),
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Şahit Numuneler");
    XLSX.writeFile(workbook, `SahitNumuneler_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
  };

  if (!dataLoaded.referenceSamples) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle>Şahit Numune Kayıtları</CardTitle>
              <CardDescription>
                Üretilen lotlardan alınan şahit numunelerin takibi.
              </CardDescription>
            </div>
             <div className="flex items-center gap-2">
                <Button onClick={handleExport} variant="outline" disabled={referenceSamples.length === 0}>
                    <Download className="mr-2 h-4 w-4" /> Excel'e Aktar
                </Button>
                 {canManage && (
                  <Button onClick={() => handleOpenDialog()}>
                    <PlusCircle className="mr-2 h-4 w-4" /> Yeni Numune Kaydı
                  </Button>
                )}
             </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tarih</TableHead>
                <TableHead>Lot Numaraları</TableHead>
                <TableHead>Markalama</TableHead>
                <TableHead>Kalibre</TableHead>
                <TableHead>Grain</TableHead>
                <TableHead>Lak</TableHead>
                <TableHead>Ülke</TableHead>
                <TableHead>Ekleyen</TableHead>
                <TableHead className="text-right">Eylemler</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {referenceSamples.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>{new Date(item.date).toLocaleDateString('tr-TR')}</TableCell>
                  <TableCell>
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {item.lotNumbers.map(lot => <Badge key={lot} variant="secondary">{lot}</Badge>)}
                      </div>
                  </TableCell>
                  <TableCell>{item.marking}</TableCell>
                  <TableCell>{item.caliber}</TableCell>
                  <TableCell>{item.grain}</TableCell>
                  <TableCell>{item.lacquer ? 'Var' : 'Yok'}</TableCell>
                  <TableCell>{item.country || '—'}</TableCell>
                  <TableCell>{item.createdBy}</TableCell>
                  <TableCell className="text-right">
                       <Button variant="outline" size="sm" className="mr-2" onClick={() => handlePrintClick(item)}>
                            <Printer className="h-4 w-4 mr-1"/> Etiket
                        </Button>
                        {canManage && (
                            <>
                            <Button variant="outline" size="sm" className="mr-2" onClick={() => handleOpenDialog(item)}>
                                <Edit className="h-4 w-4 mr-1"/> Düzenle
                            </Button>
                            <Button variant="destructive" size="sm" onClick={() => handleDeleteClick(item.id)}>
                                <Trash2 className="h-4 w-4 mr-1"/> Sil
                            </Button>
                            </>
                        )}
                  </TableCell>
                </TableRow>
              ))}
              {referenceSamples.length === 0 && (
                <TableRow>
                    <TableCell colSpan={9} className="h-24 text-center">Henüz şahit numune kaydı bulunmuyor.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <SampleDialog
        isOpen={isDialogOpen}
        setOpen={setDialogOpen}
        onSave={handleSave}
        item={editingItem}
      />
       <AlertDialog open={isAlertOpen} onOpenChange={setAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
            <AlertDialogDescription>
              Bu kayıt kalıcı olarak silinecektir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Sil</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <PrintDialog
        isOpen={isPrintDialogOpen}
        setOpen={setPrintDialogOpen}
        item={itemToPrint}
      />
    </>
  );
}

function SampleDialog({ isOpen, setOpen, onSave, item }: { isOpen: boolean, setOpen: (open: boolean) => void, onSave: (data: any) => void, item: ReferenceSample | null }) {
  const isEditing = !!item;
  const { toast } = useToast();

  // Form state
  const [lotNumbers, setLotNumbers] = React.useState("");
  const [marking, setMarking] = React.useState("");
  const [caliber, setCaliber] = React.useState("");
  const [grain, setGrain] = React.useState("");
  const [lacquer, setLacquer] = React.useState(false);
  const [country, setCountry] = React.useState("");

  React.useEffect(() => {
    if (isOpen && item) {
      setLotNumbers(item.lotNumbers.join(', '));
      setMarking(item.marking);
      setCaliber(item.caliber);
      setGrain(item.grain);
      setLacquer(item.lacquer);
      setCountry(item.country);
    } else if (isOpen && !item) {
      // Reset for new entry
      setLotNumbers("");
      setMarking("");
      setCaliber("");
      setGrain("");
      setLacquer(false);
      setCountry("");
    }
  }, [item, isOpen]);

  const handleSubmit = () => {
    if (!lotNumbers.trim() || !caliber.trim()) {
      toast({ title: "Hata", description: "Lot Numarası ve Kalibre alanları zorunludur.", variant: "destructive" });
      return;
    }

    const data = {
      lotNumbers: lotNumbers.split(',').map(lot => lot.trim()).filter(Boolean),
      marking,
      caliber,
      grain,
      lacquer,
      country,
    };
    onSave(data);
  };

  const QuickButton = ({ value, field, setter }: { value: string; field: string; setter: (val: string) => void }) => (
    <Button
        type="button"
        size="sm"
        variant={field === value ? "default" : "outline"}
        onClick={() => setter(value)}
        className="text-xs h-7"
    >
        {value}
    </Button>
  );

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Şahit Numune Kaydını Düzenle' : 'Yeni Şahit Numune Kaydı'}</DialogTitle>
          <DialogDescription>
            {isEditing ? `"${item.lotNumbers.join(', ')}" lot numaralı kaydı düzenleyin.` : 'Alınan numunenin bilgilerini girin. Tarih otomatik olarak kaydedilecektir.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-6 py-4">
            <Card className="p-4">
                <CardHeader className="p-2 pt-0">
                    <CardTitle className="text-lg">Lot Bilgileri</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 p-2">
                    <div className="space-y-2">
                        <Label htmlFor="lotNumbers">Lot Numaraları (Virgülle ayırın)</Label>
                        <Textarea id="lotNumbers" value={lotNumbers} onChange={e => setLotNumbers(e.target.value)} placeholder="Lot-1, Lot-2, Lot-3..." />
                    </div>
                </CardContent>
            </Card>

            <Card className="p-4">
                 <CardHeader className="p-2 pt-0">
                    <CardTitle className="text-lg">Ürün Detayları</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-2">
                     <div className="space-y-2">
                        <Label htmlFor="marking">Markalama</Label>
                        <Input id="marking" value={marking} onChange={e => setMarking(e.target.value)} />
                          <div className="flex gap-2 pt-1">
                            <QuickButton value="MEDEF" field={marking} setter={setMarking} />
                            <QuickButton value="VENOM" field={marking} setter={setMarking} />
                          </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="caliber">Kalibre</Label>
                        <Input id="caliber" value={caliber} onChange={e => setCaliber(e.target.value)} placeholder="Diğer..." />
                         <div className="flex gap-2 pt-1">
                            <QuickButton value="9x19" field={caliber} setter={setCaliber} />
                            <QuickButton value="5.56x45" field={caliber} setter={setCaliber} />
                            <QuickButton value="12 GA" field={caliber} setter={setCaliber} />
                         </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="grain">Grain</Label>
                        <Input id="grain" value={grain} onChange={e => setGrain(e.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="country">Ülke</Label>
                        <Input id="country" value={country} onChange={e => setCountry(e.target.value)} />
                      </div>
                       <div className="flex items-center space-x-2 pt-6">
                        <Checkbox id="lacquer" checked={lacquer} onCheckedChange={(checked) => setLacquer(!!checked)} />
                        <Label htmlFor="lacquer" className="text-sm font-medium leading-none">Lak Var</Label>
                      </div>
                </CardContent>
            </Card>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>İptal</Button>
          <Button onClick={handleSubmit}>{isEditing ? 'Değişiklikleri Kaydet' : 'Kaydet'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
