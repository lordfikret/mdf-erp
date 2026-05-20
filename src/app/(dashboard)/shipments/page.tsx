"use client"

import * as React from "react"
import { useStore, type Shipment } from "@/lib/store"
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
import { MoreHorizontal, PlusCircle, Trash2, Loader2, Link as LinkIcon, ExternalLink } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuPortal,
  DropdownMenuSubContent,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"

const SHIPMENT_STATUSES: Shipment['status'][] = ['Hazırlanıyor', 'Tamamlandı', 'Sevk Edildi', 'Onay Bekliyor', 'Reddedildi', 'Kapsül Fabrikası Onayı Bekliyor', 'Şartlı Kabul Bekliyor'];
const PRODUCT_OPTIONS: Exclude<Shipment['product'], undefined>[] = ['FİŞEK', 'KOVAN', 'FMJ', 'KAPSÜL', 'BİYET'];


export default function ShipmentsPage() {
    const { 
        shipments, 
        dataLoaded, 
        fetchAndSetShipments, 
        addShipment, 
        deleteShipment,
        reviewShipment, 
        hasPermission,
        updateShipment
    } = useStore();
    const { toast } = useToast();

    const [isDialogOpen, setDialogOpen] = React.useState(false);
    const [editingShipment, setEditingShipment] = React.useState<Shipment | null>(null);

    React.useEffect(() => {
        // Global fetch only gets 'Hazırlanıyor' ones. We need history for this page.
        let unsub: any = null;
        fetchAndSetShipments().then(u => { unsub = u; });
        return () => {
            if (unsub && typeof unsub === 'function') unsub();
        };
    }, [fetchAndSetShipments]);

    const canManage = hasPermission('manage_shipments');

    const handleOpenDialog = (shipment: Shipment | null = null) => {
        setEditingShipment(shipment);
        setDialogOpen(true);
    };
    
    const handleDeleteClick = async (shipmentId: string) => {
        try {
            await deleteShipment(shipmentId);
            toast({ title: "Başarılı", description: "Sevkiyat başarıyla silindi." });
        } catch (error) {
            toast({ title: "Hata", description: "Sevkiyat silinirken bir hata oluştu.", variant: "destructive" });
        }
    };

    const handleStatusChange = async (shipmentId: string, status: Shipment['status']) => {
        try {
            await reviewShipment(shipmentId, status as any, `Durum manuel olarak "${status}" olarak güncellendi.`);
            toast({ title: "Başarılı", description: "Sevkiyat durumu güncellendi." });
        } catch (error) {
             toast({ title: "Hata", description: "Durum güncellenirken bir hata oluştu.", variant: "destructive" });
        }
    };

    if (!dataLoaded.shipments) {
        return (
            <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        );
    }

  return (
    <>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Sevkiyat Yönetimi</h1>
            <p className="text-muted-foreground">
              Oluşturulan sevkiyatları ve durumlarını takip edin.
            </p>
          </div>
          {canManage && (
            <Button onClick={() => handleOpenDialog()}>
              <PlusCircle className="h-4 w-4 mr-2" />
              Yeni Sevkiyat Oluştur
            </Button>
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sevkiyat Listesi</CardTitle>
            <CardDescription>
              Oluşturulan tüm sevkiyatlar ve durumları.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[100px]">İş Emri</TableHead>
                    <TableHead className="w-[80px]">Ürün</TableHead>
                    <TableHead className="w-[140px]">Müşteri</TableHead>
                    <TableHead className="w-[80px] text-center">Palet</TableHead>
                    <TableHead className="w-[100px]">Şahit Numune</TableHead>
                    <TableHead className="w-[120px]">Sertifikalar</TableHead>
                    <TableHead className="w-[100px]">Dosya</TableHead>
                    <TableHead className="min-w-[300px]">Açıklama</TableHead>
                    <TableHead className="w-[120px]">Durum</TableHead>
                    <TableHead className="w-[120px]">Oluşturan</TableHead>
                    <TableHead className="w-[100px]">Tarih</TableHead>
                    <TableHead className="w-[50px]"><span className="sr-only">Eylemler</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shipments.map((shipment) => (
                    <TableRow key={shipment.id}>
                      <TableCell className="font-medium text-xs">{shipment.workOrderNumber}</TableCell>
                      <TableCell className="text-xs">{shipment.product || '—'}</TableCell>
                      <TableCell className="text-xs truncate max-w-[140px]" title={shipment.customerName}>{shipment.customerName}</TableCell>
                      <TableCell className="text-center font-bold">{shipment.palletCount}</TableCell>
                      <TableCell>
                          <Badge variant={shipment.referenceSample === 'Alındı' ? 'default' : 'outline'} className={cn('text-[10px] h-5', {'bg-green-500 hover:bg-green-600': shipment.referenceSample === 'Alındı'})}>
                              {shipment.referenceSample}
                          </Badge>
                      </TableCell>
                      <TableCell>
                          <Badge variant={shipment.qualityCertificates === 'Oluşturuldu' ? 'default' : 'outline'} className={cn('text-[10px] h-5', {'bg-green-500 hover:bg-green-600': shipment.qualityCertificates === 'Oluşturuldu'})}>
                              {shipment.qualityCertificates}
                          </Badge>
                      </TableCell>
                      <TableCell>
                          {shipment.fileLink ? (
                              <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-primary hover:text-primary text-[10px]">
                                  <a href={shipment.fileLink} target="_blank" rel="noopener noreferrer">
                                      <ExternalLink className="h-3 w-3 mr-1" />
                                      Gör
                                  </a>
                              </Button>
                          ) : (
                              <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                      </TableCell>
                      <TableCell className="whitespace-pre-wrap break-words text-xs py-2 leading-relaxed">
                        {shipment.description || <span className="text-muted-foreground/50">Açıklama yok</span>}
                      </TableCell>
                      <TableCell>
                        <Badge className={cn('text-[10px] h-5', {
                            "bg-blue-500 hover:bg-blue-600": shipment.status === "Hazırlanıyor",
                            "bg-green-500 hover:bg-green-600": shipment.status === "Tamamlandı",
                            "bg-purple-500 hover:bg-purple-600": shipment.status === "Sevk Edildi",
                            "bg-yellow-500 hover:bg-yellow-600": shipment.status === "Onay Bekliyor",
                            "bg-red-500 hover:bg-red-600": shipment.status === "Reddedildi",
                            "bg-orange-500 hover:bg-orange-600": shipment.status === "Kapsül Fabrikası Onayı Bekliyor" || shipment.status === "Şartlı Kabul Bekliyor",
                        })}>
                          {shipment.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-[10px]">{shipment.operatorName}</TableCell>
                      <TableCell className="text-[10px] whitespace-nowrap">{new Date(shipment.submissionTimestamp).toLocaleDateString('tr-TR')}</TableCell>
                      <TableCell className="text-right">
                           <DropdownMenu modal={false}>
                            <DropdownMenuTrigger asChild>
                                <Button aria-haspopup="true" size="icon" variant="ghost" disabled={!canManage} className="h-8 w-8">
                                <MoreHorizontal className="h-4 w-4" />
                                <span className="sr-only">Menüyü aç</span>
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                <DropdownMenuSub>
                                  <DropdownMenuSubTrigger>Durumu Güncelle</DropdownMenuSubTrigger>
                                  <DropdownMenuPortal>
                                      <DropdownMenuSubContent>
                                          {SHIPMENT_STATUSES.map(status => (
                                              <DropdownMenuItem key={status} onSelect={() => handleStatusChange(shipment.id, status)}>
                                                  {status}
                                              </DropdownMenuItem>
                                          ))}
                                      </DropdownMenuSubContent>
                                  </DropdownMenuPortal>
                                </DropdownMenuSub>
                                <DropdownMenuItem onSelect={() => handleOpenDialog(shipment)}>Detayları Düzenle</DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onSelect={() => handleDeleteClick(shipment.id)} className="text-destructive focus:bg-destructive/90 focus:text-destructive-foreground">
                                      <Trash2 className="mr-2 h-4 w-4" />
                                      Sil
                                  </DropdownMenuItem>
                            </DropdownMenuContent>
                           </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      <ShipmentDialog 
        isOpen={isDialogOpen} 
        setOpen={setDialogOpen} 
        shipment={editingShipment}
      />
    </>
  )
}


type ShipmentDialogProps = {
    isOpen: boolean;
    setOpen: (isOpen: boolean) => void;
    shipment: Shipment | null;
};

function ShipmentDialog({ isOpen, setOpen, shipment }: ShipmentDialogProps) {
    const { addShipment, updateShipment } = useStore();
    const { toast } = useToast();
    const isEditing = !!shipment;

    // Form state
    const [workOrderNumber, setWorkOrderNumber] = React.useState("");
    const [product, setProduct] = React.useState<Shipment['product'] | undefined>(undefined);
    const [customerName, setCustomerName] = React.useState("");
    const [palletCount, setPalletCount] = React.useState("");
    const [description, setDescription] = React.useState("");
    const [fileLink, setFileLink] = React.useState("");
    const [referenceSample, setReferenceSample] = React.useState<'Alındı' | 'Alınmadı'>('Alınmadı');
    const [qualityCertificates, setQualityCertificates] = React.useState<'Oluşturuldu' | 'Hazırlanıyor'>('Hazırlanıyor');


    React.useEffect(() => {
        if (shipment) {
            setWorkOrderNumber(shipment.workOrderNumber);
            setProduct(shipment.product);
            setCustomerName(shipment.customerName);
            setPalletCount(String(shipment.palletCount));
            setDescription(shipment.description || "");
            setFileLink(shipment.fileLink || "");
            setReferenceSample(shipment.referenceSample || 'Alınmadı');
            setQualityCertificates(shipment.qualityCertificates || 'Hazırlanıyor');
        } else {
            // Reset form for new entry
            setWorkOrderNumber("");
            setProduct(undefined);
            setCustomerName("");
            setPalletCount("");
            setDescription("");
            setFileLink("");
            setReferenceSample('Alınmadı');
            setQualityCertificates('Hazırlanıyor');
        }
    }, [shipment, isOpen]);

    const handleSubmit = async () => {
        if (!workOrderNumber || !customerName || !palletCount || !product) {
            toast({ title: "Hata", description: "Lütfen tüm zorunlu alanları doldurun.", variant: "destructive" });
            return;
        }

        const shipmentData = {
            workOrderNumber,
            product,
            customerName,
            palletCount: parseInt(palletCount, 10),
            description,
            fileLink,
            referenceSample,
            qualityCertificates,
        };

        try {
            if (isEditing && shipment) {
                await updateShipment(shipment.id, shipmentData);
                toast({ title: "Başarılı", description: "Sevkiyat başarıyla güncellendi." });
            } else {
                await addShipment(shipmentData as any);
                toast({ title: "Başarılı", description: "Yeni sevkiyat oluşturuldu." });
            }
            setOpen(false);
        } catch (error) {
            toast({ title: "Hata", description: "İşlem sırasında bir hata oluştu.", variant: "destructive" });
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-[525px]">
            <DialogHeader>
                <DialogTitle>{isEditing ? 'Sevkiyatı Düzenle' : 'Yeni Sevkiyat Oluştur'}</DialogTitle>
                <DialogDescription>
                {isEditing ? 'Sevkiyat detaylarını güncelleyin.' : 'Sevkiyat detaylarını girerek kaydı oluşturun.'}
                </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="workOrderNumber">İş Emri Numarası</Label>
                        <Input id="workOrderNumber" value={workOrderNumber} onChange={(e) => setWorkOrderNumber(e.target.value)} placeholder="İlgili iş emri"/>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="product">Ürün</Label>
                        <Select value={product} onValueChange={(value) => setProduct(value as any)}>
                            <SelectTrigger id="product">
                                <SelectValue placeholder="Ürün Seçin" />
                            </SelectTrigger>
                            <SelectContent>
                                {PRODUCT_OPTIONS.map(option => (
                                    <SelectItem key={option} value={option}>{option}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="customerName">Müşteri Adı</Label>
                    <Input id="customerName" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Müşteri veya firma adı"/>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="palletCount">Palet Miktarı</Label>
                    <Input id="palletCount" type="number" value={palletCount} onChange={(e) => setPalletCount(e.target.value)} placeholder="Örn: 15"/>
                </div>
                 <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="referenceSample">Şahit Numune</Label>
                        <Select value={referenceSample} onValueChange={(value) => setReferenceSample(value as any)}>
                            <SelectTrigger id="referenceSample">
                                <SelectValue placeholder="Durum Seçin" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Alındı">Alındı</SelectItem>
                                <SelectItem value="Alınmadı">Alınmadı</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="qualityCertificates">Kalite Sertifikaları</Label>
                        <Select value={qualityCertificates} onValueChange={(value) => setQualityCertificates(value as any)}>
                            <SelectTrigger id="qualityCertificates">
                                <SelectValue placeholder="Durum Seçin" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Oluşturuldu">Oluşturuldu</SelectItem>
                                <SelectItem value="Hazırlanıyor">Hazırlanıyor</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="fileLink">Dosya Linki (Drive, Dropbox vb.)</Label>
                    <div className="flex gap-2">
                        <Input id="fileLink" value={fileLink} onChange={(e) => setFileLink(e.target.value)} placeholder="https://..." />
                        {fileLink && (
                            <Button variant="outline" size="icon" asChild>
                                <a href={fileLink} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink className="h-4 w-4" />
                                </a>
                            </Button>
                        )}
                    </div>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="description">Açıklama</Label>
                    <Textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Sevkiyat ile ilgili ek notlar..."/>
                </div>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>İptal</Button>
                <Button onClick={handleSubmit}>{isEditing ? 'Değişiklikleri Kaydet' : 'Oluştur'}</Button>
            </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
