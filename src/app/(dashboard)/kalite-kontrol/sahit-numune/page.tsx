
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
import { Loader2, PlusCircle, Trash2, Printer, Edit, Download, X, Calendar as CalendarIcon, Search } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { Badge } from "@/components/ui/badge"
import { renderToStaticMarkup } from 'react-dom/server';
import * as XLSX from "xlsx"
import { format, subDays, startOfDay, endOfDay } from "date-fns"
import { tr } from 'date-fns/locale';
import { type DateRange } from "react-day-picker"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { cn } from "@/lib/utils"


const LabelToPrint = ({ item, width, height }: { item: ReferenceSample, width: number, height: number }) => {
    return (
        <div className="printable-label bg-white text-black font-sans flex flex-col justify-between" style={{ width: `${width}mm`, height: `${height}mm`, padding: '10px', boxSizing: 'border-box' }}>
            <header className="text-center pb-1 mb-2">
                 <h1 className="text-center font-bold text-base">ŞAHİT NUMUNE ETİKETİ</h1>
            </header>
             <div className="grid grid-cols-2 gap-x-4 text-xs mt-2">
                 <div className="space-y-1">
                    <p><strong className="font-semibold w-[90px] inline-block">TARİH:</strong><span>{new Date(item.date).toLocaleDateString('tr-TR')}</span></p>
                    <p><strong className="font-semibold w-[90px] inline-block">İŞ EMRİ NO:</strong><span>{item.workOrderNumber || '—'}</span></p>
                    <p><strong className="font-semibold w-[90px] inline-block">FİRMA ADI:</strong><span>{item.firmaAdi || '—'}</span></p>
                    <p><strong className="font-semibold w-[90px] inline-block">ADET:</strong><span>{item.quantity ? item.quantity.toLocaleString('tr-TR') : '—'}</span></p>
                 </div>
                 <div className="space-y-1">
                    <p><strong className="font-semibold w-[90px] inline-block">MARKALAMA:</strong><span>{item.marking}</span></p>
                    <p><strong className="font-semibold w-[90px] inline-block">KALİBRE:</strong><span>{item.caliber}</span></p>
                    <p><strong className="font-semibold w-[90px] inline-block">GRAIN:</strong><span>{item.grain || '—'}</span></p>
                    <p><strong className="font-semibold w-[90px] inline-block">ÜLKE:</strong><span>{item.country || '—'}</span></p>
                 </div>
             </div>
             <div className="text-xs mt-2">
                <strong className="font-semibold block mb-1">LOT NUMARALARI:</strong>
                <div className="p-2 border rounded-md min-h-[50px] bg-gray-50">
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {item.lotNumbers.map((lot, idx) => (
                           <span key={idx} className="font-mono">{lot}</span>
                        ))}
                    </div>
                </div>
            </div>
             <div className="text-center text-[8px] mt-auto border-t border-black pt-1">
                Bu Etiket MEDEF ERP sistemi tarafından hazırlanmıştır.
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
    const [width, setWidth] = React.useState(100);
    const [height, setHeight] = React.useState(70);

    if (!item) return null;

    const handlePrint = () => {
        const content = renderToStaticMarkup(<LabelToPrint item={item} width={width} height={height} />);
        const printWindow = window.open('', '', 'height=600,width=800');
        if (printWindow) {
            printWindow.document.write(`
                <html>
                <head>
                    <title>Etiket Yazdır</title>
                    <style>
                        @page { size: ${width}mm ${height}mm; margin: 0; }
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
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Etiket Önizlemesi</DialogTitle>
                </DialogHeader>
                 <div className="flex justify-center p-4 bg-muted rounded-md">
                    <LabelToPrint item={item} width={width} height={height} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="width">Genişlik (mm)</Label>
                        <Input id="width" type="number" value={width} onChange={(e) => setWidth(Number(e.target.value))} />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="height">Yükseklik (mm)</Label>
                        <Input id="height" type="number" value={height} onChange={(e) => setHeight(Number(e.target.value))} />
                    </div>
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

  // Filter states
  const [date, setDate] = React.useState<DateRange | undefined>({
    from: subDays(new Date(), 30),
    to: new Date(),
  });
  const [lotNumberFilter, setLotNumberFilter] = React.useState("");
  const [workOrderFilter, setWorkOrderFilter] = React.useState("");


  const canCreate = hasPermission('create_reference_sample');
  const canEdit = hasPermission('edit_reference_sample');
  const canDelete = hasPermission('delete_reference_sample');
  const canManage = canEdit || canDelete;

  React.useEffect(() => {
    fetchReferenceSamples();
  }, [fetchReferenceSamples]);

  const filteredItems = React.useMemo(() => {
    let items = [...referenceSamples].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    // Date filter
    if (date?.from) {
        const fromDate = startOfDay(date.from);
        const toDate = date.to ? endOfDay(date.to) : endOfDay(date.from);
        items = items.filter(item => {
            const itemDate = new Date(item.date);
            return itemDate >= fromDate && itemDate <= toDate;
        });
    }

    // Lot number filter
    if (lotNumberFilter) {
        const lowercasedFilter = lotNumberFilter.toLowerCase();
        items = items.filter(item => 
            item.lotNumbers.some(lot => lot.toLowerCase().includes(lowercasedFilter))
        );
    }

    // Work order filter
    if (workOrderFilter) {
        const lowercasedFilter = workOrderFilter.toLowerCase();
        items = items.filter(item => 
            item.workOrderNumber?.toLowerCase().includes(lowercasedFilter)
        );
    }

    return items;
  }, [referenceSamples, date, lotNumberFilter, workOrderFilter]);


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
    if (filteredItems.length === 0) {
      toast({ title: "Veri Yok", description: "Dışa aktarılacak veri bulunamadı." });
      return;
    }
    const dataToExport = filteredItems.map(item => ({
        'Tarih': new Date(item.date).toLocaleDateString('tr-TR'),
        'İş Emri No': item.workOrderNumber || '—',
        'Firma Adı': item.firmaAdi || '—',
        'Adet': item.quantity || '—',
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
          <div className="flex justify-between items-start">
            <div>
              <CardTitle>Şahit Numune Kayıtları</CardTitle>
              <CardDescription>
                Üretilen lotlardan alınan şahit numunelerin takibi.
              </CardDescription>
            </div>
             <div className="flex items-center gap-2">
                <Popover>
                    <PopoverTrigger asChild>
                        <Button id="date" variant={"outline"} className={cn("w-[280px] justify-start text-left font-normal", !date && "text-muted-foreground")}>
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {date?.from ? (date.to ? (<>{format(date.from, "d MMMM yyyy", { locale: tr })} - {format(date.to, "d MMMM yyyy", { locale: tr })}</>) : (format(date.from, "d MMMM yyyy", { locale: tr }))) : (<span>Tarih aralığı seçin</span>)}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="end">
                        <Calendar initialFocus mode="range" defaultMonth={date?.from} selected={date} onSelect={setDate} numberOfMonths={2} locale={tr} />
                    </PopoverContent>
                </Popover>
                 <Input
                    placeholder="Lot No ara..."
                    value={lotNumberFilter}
                    onChange={(e) => setLotNumberFilter(e.target.value)}
                    className="max-w-xs"
                />
                <Input
                    placeholder="İş Emri No ara..."
                    value={workOrderFilter}
                    onChange={(e) => setWorkOrderFilter(e.target.value)}
                    className="max-w-xs"
                />
             </div>
             <div className="flex items-center gap-2">
                <Button onClick={handleExport} variant="outline" disabled={filteredItems.length === 0}>
                    <Download className="mr-2 h-4 w-4" /> Excel'e Aktar
                </Button>
                 {canCreate && (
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
                <TableHead>İş Emri</TableHead>
                <TableHead>Firma Adı</TableHead>
                <TableHead>Lot Numaraları</TableHead>
                <TableHead>Adet</TableHead>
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
              {filteredItems.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>{new Date(item.date).toLocaleDateString('tr-TR')}</TableCell>
                  <TableCell>{item.workOrderNumber || '—'}</TableCell>
                  <TableCell>{item.firmaAdi || '—'}</TableCell>
                  <TableCell>
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {item.lotNumbers.map(lot => <Badge key={lot} variant="secondary">{lot}</Badge>)}
                      </div>
                  </TableCell>
                  <TableCell>{item.quantity?.toLocaleString('tr-TR') || '—'}</TableCell>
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
                            <Button disabled={!canEdit} variant="outline" size="sm" className="mr-2" onClick={() => handleOpenDialog(item)}>
                                <Edit className="h-4 w-4 mr-1"/> Düzenle
                            </Button>
                            <Button disabled={!canDelete} variant="destructive" size="sm" onClick={() => handleDeleteClick(item.id)}>
                                <Trash2 className="h-4 w-4 mr-1"/> Sil
                            </Button>
                            </>
                        )}
                  </TableCell>
                </TableRow>
              ))}
              {filteredItems.length === 0 && (
                <TableRow>
                    <TableCell colSpan={12} className="h-24 text-center">Filtre ile eşleşen kayıt bulunamadı.</TableCell>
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
  const [lotNumbers, setLotNumbers] = React.useState<string[]>([]);
  const [currentLot, setCurrentLot] = React.useState("");
  const [workOrderNumber, setWorkOrderNumber] = React.useState("");
  const [firmaAdi, setFirmaAdi] = React.useState("");
  const [quantity, setQuantity] = React.useState("");
  const [marking, setMarking] = React.useState("");
  const [caliber, setCaliber] = React.useState("");
  const [grain, setGrain] = React.useState("");
  const [lacquer, setLacquer] = React.useState(false);
  const [country, setCountry] = React.useState("");

  React.useEffect(() => {
    if (isOpen && item) {
      setLotNumbers(item.lotNumbers || []);
      setWorkOrderNumber(item.workOrderNumber || "");
      setFirmaAdi(item.firmaAdi || "");
      setQuantity(String(item.quantity || ""));
      setMarking(item.marking || "");
      setCaliber(item.caliber || "");
      setGrain(item.grain || "");
      setLacquer(item.lacquer || false);
      setCountry(item.country || "");
    } else if (isOpen && !item) {
      // Reset for new entry
      setLotNumbers([]);
      setCurrentLot("");
      setWorkOrderNumber("");
      setFirmaAdi("");
      setQuantity("");
      setMarking("");
      setCaliber("");
      setGrain("");
      setLacquer(false);
      setCountry("");
    }
  }, [item, isOpen]);

  const handleAddLot = () => {
    if (currentLot.trim() && !lotNumbers.includes(currentLot.trim())) {
      setLotNumbers(prev => [...prev, currentLot.trim()]);
      setCurrentLot("");
    }
  };

  const handleRemoveLot = (lotToRemove: string) => {
    setLotNumbers(prev => prev.filter(lot => lot !== lotToRemove));
  };
  
  const handleLotInputKeydown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddLot();
    }
  };

  const handleSubmit = () => {
    if (lotNumbers.length === 0 || !caliber.trim()) {
      toast({ title: "Hata", description: "Lot Numarası ve Kalibre alanları zorunludur.", variant: "destructive" });
      return;
    }

    const data = {
      lotNumbers,
      workOrderNumber,
      firmaAdi,
      quantity: quantity ? parseInt(quantity, 10) : undefined,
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
                        <Label htmlFor="lotNumbers">Lot Numaraları</Label>
                        <div className="flex gap-2">
                            <Input
                                id="lotNumbers"
                                value={currentLot}
                                onChange={e => setCurrentLot(e.target.value)}
                                onKeyDown={handleLotInputKeydown}
                                placeholder="Lot No girip 'Ekle'ye basın"
                            />
                            <Button type="button" onClick={handleAddLot}>Ekle</Button>
                        </div>
                        <div className="flex flex-wrap gap-2 pt-2">
                            {lotNumbers.map((lot, index) => (
                                <Badge key={index} variant="secondary" className="text-base">
                                    {lot}
                                    <Button variant="ghost" size="icon" className="h-4 w-4 ml-1" onClick={() => handleRemoveLot(lot)}>
                                        <X className="h-3 w-3" />
                                    </Button>
                                </Badge>
                            ))}
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card className="p-4">
                 <CardHeader className="p-2 pt-0">
                    <CardTitle className="text-lg">Ürün Detayları</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-2">
                     <div className="space-y-2">
                        <Label htmlFor="workOrderNumber">İş Emri</Label>
                        <Input id="workOrderNumber" value={workOrderNumber} onChange={e => setWorkOrderNumber(e.target.value)} />
                      </div>
                       <div className="space-y-2">
                        <Label htmlFor="firmaAdi">Firma Adı</Label>
                        <Input id="firmaAdi" value={firmaAdi} onChange={e => setFirmaAdi(e.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="quantity">Adet</Label>
                        <Input id="quantity" type="number" value={quantity} onChange={e => setQuantity(e.target.value)} />
                      </div>
                     <div className="space-y-2">
                        <Label htmlFor="marking">Markalama</Label>
                        <Input id="marking" value={marking} onChange={e => setMarking(e.target.value)} />
                          <div className="flex gap-2 pt-1">
                            <QuickButton value="Ammo" field={marking} setter={setMarking} />
                            <QuickButton value="Venom" field={marking} setter={setMarking} />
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





