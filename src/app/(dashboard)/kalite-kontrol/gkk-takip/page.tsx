
"use client";

import * as React from "react";
import { useStore, type GkkItem } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Loader2, PlusCircle, CalendarIcon, MoreHorizontal, Edit, Trash2, Printer } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { tr } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { renderToStaticMarkup } from "react-dom/server";
import { ScrollArea } from "@/components/ui/scroll-area";


const GkkDialog = ({
  isOpen,
  setOpen,
  onSave,
  item,
}: {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  onSave: (data: any) => void;
  item: GkkItem | null;
}) => {
  const { gkkSuppliers, gkkProducts, gkkTypes, getNextGkkLotSequence } = useStore();
  const isEditing = !!item;

  const [shipmentDate, setShipmentDate] = React.useState<Date | undefined>(
    item ? new Date(item.shipmentDate) : new Date()
  );
  const [acceptanceDate, setAcceptanceDate] = React.useState<Date | undefined>(
    item ? new Date(item.acceptanceDate) : new Date()
  );
  const [supplier, setSupplier] = React.useState(item?.supplier || "");
  const [product, setProduct] = React.useState(item?.product || "");
  const [productType, setProductType] = React.useState(item?.productType || "");
  const [quantityKg, setQuantityKg] = React.useState(item ? String(item.quantityKg || "") : "");
  const [quantityUnits, setQuantityUnits] = React.useState(item ? String(item.quantityUnits || "") : "");
  const [packagingCount, setPackagingCount] = React.useState(item?.packagingCount || "");
  const [invoiceNumber, setInvoiceNumber] = React.useState(item?.invoiceNumber || "");
  const [rawMaterialLot, setRawMaterialLot] = React.useState(item?.rawMaterialLot || "");
  const [description, setDescription] = React.useState(item?.description || "");

  const generateLotNumber = React.useCallback(async () => {
      if (isEditing || !product || !supplier) {
          return;
      }
      
      const selectedProduct = gkkProducts.find(p => p.name === product);
      const selectedSupplier = gkkSuppliers.find(s => s.name === supplier);

      if (!selectedProduct || !selectedSupplier) {
          setRawMaterialLot("");
          return;
      }

      const year = format(acceptanceDate || new Date(), 'yy');
      const sequence = await getNextGkkLotSequence(product, format(acceptanceDate || new Date(), 'yyyy'));
      const sequenceStr = String(sequence).padStart(3, '0');
      const supplierCode = selectedSupplier.code.padStart(2, '0');
      const productCode = selectedProduct.code.padStart(2, '0');

      setRawMaterialLot(`${year}${sequenceStr}${supplierCode}${productCode}`);

  }, [product, supplier, acceptanceDate, isEditing, gkkProducts, gkkSuppliers, getNextGkkLotSequence]);

  React.useEffect(() => {
    generateLotNumber();
  }, [generateLotNumber]);


  const handleSubmit = () => {
    const data = {
      shipmentDate: shipmentDate!.toISOString(),
      acceptanceDate: acceptanceDate!.toISOString(),
      supplier,
      product,
      productType,
      quantityKg: quantityKg ? parseFloat(quantityKg.replace(',', '.')) : null,
      quantityUnits: quantityUnits ? parseInt(quantityUnits, 10) : null,
      packagingCount,
      invoiceNumber,
      rawMaterialLot,
      description,
    };
    onSave(data);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? "GKK Kaydını Düzenle" : "Yeni GKK Kaydı Oluştur"}</DialogTitle>
          <DialogDescription>
            Girdi kalite kontrolü için bilgileri girin.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 py-4">
            <div className="space-y-2">
                <Label>Sevk Tarihi</Label>
                <Popover>
                    <PopoverTrigger asChild>
                        <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !shipmentDate && "text-muted-foreground")}>
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {shipmentDate ? format(shipmentDate, "d MMMM yyyy", { locale: tr }) : <span>Tarih seçin</span>}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={shipmentDate} onSelect={setShipmentDate} initialFocus /></PopoverContent>
                </Popover>
            </div>
            <div className="space-y-2">
                <Label>Kabul Tarihi</Label>
                <Popover>
                    <PopoverTrigger asChild>
                        <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !acceptanceDate && "text-muted-foreground")}>
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {acceptanceDate ? format(acceptanceDate, "d MMMM yyyy", { locale: tr }) : <span>Tarih seçin</span>}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={acceptanceDate} onSelect={setAcceptanceDate} initialFocus /></PopoverContent>
                </Popover>
            </div>
            <div className="space-y-2">
                <Label>Sevkiyatı Yapan Firma</Label>
                <Select value={supplier} onValueChange={setSupplier}>
                    <SelectTrigger><SelectValue placeholder="Firma Seçin" /></SelectTrigger>
                    <SelectContent>
                        {gkkSuppliers.map(s => <SelectItem key={s.id} value={s.name}>{s.code} - {s.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
            <div className="space-y-2">
                <Label>Gelen Ürün</Label>
                <Select value={product} onValueChange={setProduct}>
                    <SelectTrigger><SelectValue placeholder="Ürün Seçin" /></SelectTrigger>
                    <SelectContent>
                        {gkkProducts.map(p => <SelectItem key={p.id} value={p.name}>{p.code} - {p.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
            <div className="space-y-2">
                <Label>Türü</Label>
                <Select value={productType} onValueChange={setProductType}>
                    <SelectTrigger><SelectValue placeholder="Tür Seçin" /></SelectTrigger>
                    <SelectContent>
                        {gkkTypes.map(t => <SelectItem key={t.id} value={t.name}>{t.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
            <div className="space-y-2">
                <Label>Miktar (kg)</Label>
                <Input type="text" value={quantityKg} onChange={e => setQuantityKg(e.target.value)} placeholder="Opsiyonel" />
            </div>
            <div className="space-y-2">
                <Label>Miktar (Adet)</Label>
                <Input type="number" value={quantityUnits} onChange={e => setQuantityUnits(e.target.value)} placeholder="Opsiyonel" />
            </div>
            <div className="space-y-2">
                <Label>Sandık/Palet Sayısı</Label>
                <Input value={packagingCount} onChange={e => setPackagingCount(e.target.value)} />
            </div>
            <div className="space-y-2">
                <Label>Fatura No</Label>
                <Input value={invoiceNumber} onChange={e => setInvoiceNumber(e.target.value)} />
            </div>
            <div className="space-y-2">
                <Label>Hammadde Lot Numarası</Label>
                <Input value={rawMaterialLot} onChange={e => setRawMaterialLot(e.target.value)} />
            </div>
             <div className="space-y-2 col-span-1 md:col-span-2 lg:col-span-3">
                <Label>Açıklamalar</Label>
                <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Ek notlar..."/>
            </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>İptal</Button>
          <Button onClick={handleSubmit}>{isEditing ? 'Kaydet' : 'Oluştur'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const LabelToPrint = ({ item, sequence, total }: { item: GkkItem, sequence: number, total: number }) => {
    const formatMiktar = () => {
        const kg = item.quantityKg ? `${item.quantityKg.toLocaleString('tr-TR')} kg` : '';
        const adet = item.quantityUnits ? `${item.quantityUnits.toLocaleString('tr-TR')} adet` : '';
        if (kg && adet) return `${kg} / ${adet}`;
        return kg || adet || 'Belirtilmemiş';
    }

    return (
        <div className="printable-label bg-white text-black font-sans flex flex-col justify-start" style={{ width: '100mm', height: '70mm', padding: '10px', boxSizing: 'border-box' }}>
            <div style={{ paddingTop: '20mm' }}>
                <h1 className="text-center font-bold text-base mb-2">GKK MALZEME TANITIM ETİKETİ</h1>
                <div className="space-y-1 text-xs">
                    <div className="flex items-center">
                        <strong className="w-28 text-left font-semibold">MALZEME ADI</strong>
                        <span className="flex-1 p-1 bg-white border border-gray-400 rounded-sm text-center">{item.product} ({item.productType})</span>
                    </div>
                    <div className="flex items-center">
                        <strong className="w-28 text-left font-semibold">SEVK TARİHİ</strong>
                        <span className="flex-1 p-1 bg-white border border-gray-400 rounded-sm text-center">{format(new Date(item.shipmentDate), 'dd.MM.yyyy')}</span>
                    </div>
                    <div className="flex items-center">
                        <strong className="w-28 text-left font-semibold">FATURA NO</strong>
                        <span className="flex-1 p-1 bg-white border border-gray-400 rounded-sm text-center">{item.invoiceNumber}</span>
                    </div>
                    <div className="flex items-center">
                        <strong className="w-28 text-left font-semibold">MİKTAR</strong>
                        <span className="flex-1 p-1 bg-white border border-gray-400 rounded-sm text-center">{formatMiktar()}</span>
                    </div>
                    <div className="flex items-center">
                        <strong className="w-28 text-left font-semibold">KONTROL TARİHİ</strong>
                        <span className="flex-1 p-1 bg-white border border-gray-400 rounded-sm text-center">{format(new Date(item.acceptanceDate), 'dd.MM.yyyy')}</span>
                    </div>
                </div>
                 <div className="mt-2 text-center">
                    <strong className="block text-xs font-semibold mb-1">LOT NUMARASI</strong>
                    <p className="font-bold text-xl border-2 border-black py-1 rounded-md tracking-wider">
                      {item.rawMaterialLot}
                      {total > 1 && ` - ${sequence}/${total}`}
                    </p>
                </div>
            </div>
            <div className="text-center text-[8px] mt-auto border-t border-black pt-1">
                Bu Etiket MEDEFERP sistemi tarafından hazırlanmıştır.
            </div>
        </div>
    );
};


const PrintPreviewDialog = ({
  isOpen,
  setOpen,
  item,
}: {
  isOpen: boolean,
  setOpen: (open: boolean) => void,
  item: GkkItem | null,
}) => {
    if (!item) return null;

    const totalLabels = !item.packagingCount || isNaN(parseInt(item.packagingCount, 10)) || parseInt(item.packagingCount, 10) < 1 ? 1 : parseInt(item.packagingCount, 10);
    
    const handlePrint = () => {
        const printContent = document.getElementById('print-area')?.innerHTML;
        if (!printContent) return;
        const printWindow = window.open('', '', 'height=800,width=1200');
        if (printWindow) {
            printWindow.document.write(`
                <html>
                <head>
                    <title>Etiket Yazdır</title>
                    <style>
                        @page { size: 100mm 70mm; margin: 0; }
                        body { margin: 0; font-family: sans-serif; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                        .print-area > div { page-break-after: always; }
                        /* Add other necessary styles from your app here */
                        ${Array.from(document.styleSheets).map(s => { try { return Array.from(s.cssRules).map(r => r.cssText).join('') } catch { return '' }}).join('\n')}
                    </style>
                </head>
                <body>
                    <div class="print-area">${printContent}</div>
                </body>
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
            <DialogContent className="max-w-4xl">
                <DialogHeader>
                    <DialogTitle>Etiket Önizleme ve Yazdırma</DialogTitle>
                    <DialogDescription>
                        {totalLabels} adet etiket yazdırılacak. Her etiket ayrı bir sayfada basılacaktır.
                    </DialogDescription>
                </DialogHeader>
                <ScrollArea className="h-[60vh] border rounded-md p-4 bg-muted">
                    <div id="print-area" className="flex flex-col gap-4 items-center">
                        {Array.from({ length: totalLabels }).map((_, index) => (
                            <LabelToPrint key={index} item={item} sequence={index + 1} total={totalLabels} />
                        ))}
                    </div>
                </ScrollArea>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setOpen(false)}>Kapat</Button>
                    <Button onClick={handlePrint}><Printer className="mr-2 h-4 w-4" /> Yazdır</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};


export default function GkkTakipPage() {
  const {
    gkkItems,
    fetchGkkItems,
    addGkkItem,
    updateGkkItem,
    deleteGkkItem,
    fetchGkkSuppliers,
    fetchGkkProducts,
    fetchGkkTypes,
    dataLoaded,
    hasPermission,
  } = useStore();
  const { toast } = useToast();
  const [isDialogOpen, setDialogOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<GkkItem | null>(null);
  const [isAlertOpen, setAlertOpen] = React.useState(false);
  const [itemToDelete, setItemToDelete] = React.useState<string | null>(null);
  const [isPrintDialogOpen, setPrintDialogOpen] = React.useState(false);
  const [itemToPrint, setItemToPrint] = React.useState<GkkItem | null>(null);

  const canManage = hasPermission('manage_gkk_definitions');

  React.useEffect(() => {
    fetchGkkItems();
    fetchGkkSuppliers();
    fetchGkkProducts();
    fetchGkkTypes();
  }, [fetchGkkItems, fetchGkkSuppliers, fetchGkkProducts, fetchGkkTypes]);

  const handleOpenDialog = (item: GkkItem | null = null) => {
    setEditingItem(item);
    setDialogOpen(true);
  }

  const handleOpenPrintDialog = (item: GkkItem) => {
    setItemToPrint(item);
    setPrintDialogOpen(true);
  };

  const handleSave = async (data: any) => {
    try {
      if (editingItem) {
        await updateGkkItem(editingItem.id, data);
        toast({ title: "Başarılı", description: "GKK kaydı güncellendi." });
      } else {
        await addGkkItem(data);
        toast({ title: "Başarılı", description: "GKK kaydı oluşturuldu." });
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
          await deleteGkkItem(itemToDelete);
          toast({ title: "Başarılı", description: "Kayıt silindi."});
          setAlertOpen(false);
          setItemToDelete(null);
      }
  };

  if (!dataLoaded.gkkItems || !dataLoaded.gkkSuppliers || !dataLoaded.gkkProducts || !dataLoaded.gkkTypes) {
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
              <CardTitle>Girdi Kalite Kontrol Takip</CardTitle>
              <CardDescription>
                Gelen ürünlerin kalite kontrol kayıtları.
              </CardDescription>
            </div>
             {canManage && (
              <Button onClick={() => handleOpenDialog()}>
                <PlusCircle className="mr-2 h-4 w-4" /> GKK Oluştur
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kabul Tarihi</TableHead>
                <TableHead>Ürün</TableHead>
                <TableHead>Lot No</TableHead>
                <TableHead>Miktar</TableHead>
                <TableHead>Fatura No</TableHead>
                <TableHead>Oluşturan</TableHead>
                {canManage && <TableHead className="text-right">Eylemler</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {gkkItems.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>{format(new Date(item.acceptanceDate), "d MMMM yyyy", { locale: tr })}</TableCell>
                  <TableCell>{item.product}</TableCell>
                  <TableCell>{item.rawMaterialLot}</TableCell>
                  <TableCell>
                    {item.quantityKg && `${item.quantityKg} kg`}
                    {item.quantityKg && item.quantityUnits && " / "}
                    {item.quantityUnits && `${item.quantityUnits} adet`}
                  </TableCell>
                  <TableCell>{item.invoiceNumber}</TableCell>
                  <TableCell>{item.createdBy}</TableCell>
                   {canManage && (
                    <TableCell className="text-right">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4"/></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onSelect={() => handleOpenDialog(item)}>
                                    <Edit className="mr-2 h-4 w-4"/> Düzenle
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => handleOpenPrintDialog(item)}>
                                    <Printer className="mr-2 h-4 w-4"/> Etiket Yazdır
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => handleDeleteClick(item.id)} className="text-destructive">
                                    <Trash2 className="mr-2 h-4 w-4"/> Sil
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </TableCell>
                   )}
                </TableRow>
              ))}
              {gkkItems.length === 0 && (
                <TableRow>
                    <TableCell colSpan={canManage ? 7 : 6} className="h-24 text-center">Henüz GKK kaydı bulunmuyor.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <GkkDialog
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
              Bu GKK kaydı kalıcı olarak silinecektir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Sil</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <PrintPreviewDialog
        isOpen={isPrintDialogOpen}
        setOpen={setPrintDialogOpen}
        item={itemToPrint}
      />
    </>
  );
}

