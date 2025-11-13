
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
import { Loader2, PlusCircle, CalendarIcon } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { tr } from "date-fns/locale";
import { cn } from "@/lib/utils";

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
  const { gkkSuppliers, gkkProducts, gkkTypes } = useStore();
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
  const [quantityKg, setQuantityKg] = React.useState(String(item?.quantityKg || ""));
  const [quantityUnits, setQuantityUnits] = React.useState(String(item?.quantityUnits || ""));
  const [packagingCount, setPackagingCount] = React.useState(item?.packagingCount || "");
  const [invoiceNumber, setInvoiceNumber] = React.useState(item?.invoiceNumber || "");
  const [rawMaterialLot, setRawMaterialLot] = React.useState(item?.rawMaterialLot || "");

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
    };
    onSave(data);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? "GKK Kaydını Düzenle" : "Yeni GKK Kaydı Oluştur"}</DialogTitle>
          <DialogDescription>
            Girdi kalite kontrolü için yeni bir kayıt oluşturun.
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
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>İptal</Button>
          <Button onClick={handleSubmit}>{isEditing ? 'Kaydet' : 'Oluştur'}</Button>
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
    dataLoaded,
  } = useStore();
  const { toast } = useToast();
  const [isDialogOpen, setDialogOpen] = React.useState(false);

  React.useEffect(() => {
    fetchGkkItems();
  }, [fetchGkkItems]);

  const handleSave = async (data: any) => {
    try {
      await addGkkItem(data);
      toast({ title: "Başarılı", description: "GKK kaydı oluşturuldu." });
      setDialogOpen(false);
    } catch (error) {
      toast({ title: "Hata", description: "Kayıt oluşturulurken bir hata oluştu.", variant: "destructive" });
    }
  };

  if (!dataLoaded.gkkItems) {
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
            <Button onClick={() => setDialogOpen(true)}>
              <PlusCircle className="mr-2 h-4 w-4" /> GKK Oluştur
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kabul Tarihi</TableHead>
                <TableHead>Firma</TableHead>
                <TableHead>Ürün</TableHead>
                <TableHead>Lot No</TableHead>
                <TableHead>Miktar</TableHead>
                <TableHead>Fatura No</TableHead>
                <TableHead>Oluşturan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {gkkItems.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>{format(new Date(item.acceptanceDate), "d MMMM yyyy", { locale: tr })}</TableCell>
                  <TableCell>{item.supplier}</TableCell>
                  <TableCell>{item.product}</TableCell>
                  <TableCell>{item.rawMaterialLot}</TableCell>
                  <TableCell>
                    {item.quantityKg && `${item.quantityKg} kg`}
                    {item.quantityKg && item.quantityUnits && " / "}
                    {item.quantityUnits && `${item.quantityUnits} adet`}
                  </TableCell>
                  <TableCell>{item.invoiceNumber}</TableCell>
                  <TableCell>{item.createdBy}</TableCell>
                </TableRow>
              ))}
              {gkkItems.length === 0 && (
                <TableRow>
                    <TableCell colSpan={7} className="h-24 text-center">Henüz GKK kaydı bulunmuyor.</TableCell>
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
        item={null}
      />
    </>
  );
}
