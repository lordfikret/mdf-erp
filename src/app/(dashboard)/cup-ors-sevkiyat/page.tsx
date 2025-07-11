
"use client"

import * as React from "react"
import ReactDOM from "react-dom"
import { useStore, type Shipment } from "@/lib/store"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import { MoreHorizontal, Printer, Trash2, Loader2 } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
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
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"

const isSameDay = (dateString: string | null, otherDate: Date) => {
    if (!dateString) return false;
    try {
        const d1 = new Date(dateString);
        return d1.getFullYear() === otherDate.getFullYear() &&
               d1.getMonth() === otherDate.getMonth() &&
               d1.getDate() === otherDate.getDate();
    } catch (e) {
        return false;
    }
};

type PrintType = 'operator' | 'qc' | 'factory';

const PrintTicket = ({ shipment, printType }: { shipment: Shipment, printType: PrintType }) => {
    let approvalStatus: { text: string; color: string } | null = null;

    if (printType === 'qc') {
        if (shipment.status === 'Kapsül Fabrikası Onayı Bekliyor' || shipment.status === 'Onaylandı') {
            approvalStatus = { text: 'APPROVED', color: 'border-green-600 text-green-600' };
        } else if (shipment.status === 'Reddedildi' || shipment.status === 'Şartlı Kabul Bekliyor') {
            approvalStatus = { text: 'REJECTED', color: 'border-red-600 text-red-600' };
        }
    } else if (printType === 'factory') {
        if (shipment.status === 'Onaylandı') {
            approvalStatus = { text: 'KAPSÜL FABRİKASI APPROVED', color: 'border-green-600 text-green-600' };
        } else if (shipment.status === 'Reddedildi' || shipment.status === 'Şartlı Kabul Bekliyor') {
            approvalStatus = { text: 'KAPSÜL FABRİKASI REJECTED', color: 'border-red-600 text-red-600' };
        }
    }

    return (
        <div 
          className="font-sans text-black bg-white flex flex-col justify-between" 
          style={{
            width: '100mm',
            height: '70mm',
            padding: '5mm',
            boxSizing: 'border-box'
          }}
        >
            <div className="space-y-2" style={{ fontSize: '11pt' }}>
                <div className="flex justify-between border-b border-black/80 pb-1">
                    <span className="font-bold">Ürün Adı:</span>
                    <span>{shipment.productName}</span>
                </div>
                 <div className="flex justify-between border-b border-black/80 pb-1">
                    <span className="font-bold">Lot No:</span>
                    <span>{shipment.lotNumber}</span>
                </div>
                {shipment.stripLotNumber && (
                    <div className="flex justify-between border-b border-black/80 pb-1">
                        <span className="font-bold">Şerit Lot No:</span>
                        <span>{shipment.stripLotNumber}</span>
                    </div>
                )}
                 <div className="flex justify-between border-b border-black/80 pb-1">
                    <span className="font-bold">Miktar:</span>
                    <span>{shipment.quantity.toLocaleString('tr-TR')} kg</span>
                </div>
                 <div className="flex justify-between border-b border-black/80 pb-1">
                    <span className="font-bold">Operatör:</span>
                    <span>{shipment.operatorName}</span>
                </div>
                 <div className="flex justify-between">
                    <span className="font-bold">Tarih:</span>
                    <span>{new Date(shipment.submissionTimestamp).toLocaleDateString('tr-TR')}</span>
                </div>
            </div>
            {approvalStatus && (
                <div className="flex justify-end">
                    <div 
                        className={`border-2 font-bold p-1 ${approvalStatus.color}`} 
                        style={{ fontSize: '11pt' }}
                    >
                        {approvalStatus.text}
                    </div>
                </div>
            )}
        </div>
    );
};
PrintTicket.displayName = "PrintTicket";

const productOptions = [
  "Cup (9mm)",
  "Cup (5.56mm)",
  "Örs (9mm)",
  "Örs (5.56mm)",
];

export default function SevkiyatPage() {
    const { shipments, addShipment, reviewShipment, deleteShipment, currentUser, hasPermission, dataLoaded, fetchShipments } = useStore()
    const { toast } = useToast()

    React.useEffect(() => {
        fetchShipments();
    }, [fetchShipments]);

    // Operator form state
    const [productName, setProductName] = React.useState("")
    const [lotNumber, setLotNumber] = React.useState("")
    const [stripLotNumber, setStripLotNumber] = React.useState("")
    const [quantity, setQuantity] = React.useState("")

    // QC Dialog state
    const [isReviewDialogOpen, setReviewDialogOpen] = React.useState(false)
    const [selectedShipment, setSelectedShipment] = React.useState<Shipment | null>(null)
    const [qcNotes, setQcNotes] = React.useState("")
    const [reviewDecision, setReviewDecision] = React.useState<'Onaylandı' | 'Reddedildi' | null>(null)
    
    // State for printing logic
    const [shipmentToPrint, setShipmentToPrint] = React.useState<{ shipment: Shipment; type: PrintType } | null>(null);

    const handleTriggerPrint = (shipment: Shipment, type: PrintType) => {
        setShipmentToPrint({ shipment, type });
    };

    React.useEffect(() => {
        if (shipmentToPrint) {
            const timer = setTimeout(() => {
                window.print();
                setShipmentToPrint(null);
            }, 100); 

            return () => clearTimeout(timer);
        }
    }, [shipmentToPrint]);

    const canSubmit = hasPermission('create_shipments');
    const canReview = hasPermission('review_shipments');
    const isAdminOrManager = currentUser?.role === 'Admin' || currentUser?.role === 'Yönetici';

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!productName || !quantity || !lotNumber) {
            toast({ title: "Hata", description: "Lütfen ürün, lot numarası ve miktar alanlarını doldurun.", variant: "destructive" })
            return
        }
        await addShipment({
            productName,
            lotNumber,
            stripLotNumber: stripLotNumber || undefined,
            quantity: parseFloat(quantity),
        })
        setProductName("")
        setLotNumber("")
        setStripLotNumber("")
        setQuantity("")
        toast({ title: "Başarılı", description: "Sevkiyat kaydı oluşturuldu ve onaya gönderildi." })
    }

    const handleOpenReviewDialog = (shipment: Shipment, decision: 'Onaylandı' | 'Reddedildi') => {
        setSelectedShipment(shipment)
        setReviewDecision(decision)
        setQcNotes(shipment.qcNotes || "") // Pre-fill notes if they exist
        setReviewDialogOpen(true)
    }

    const handleConfirmReview = async () => {
        if (!selectedShipment || !reviewDecision) return
        if (reviewDecision === 'Reddedildi' && !qcNotes.trim()) {
            toast({ title: "Hata", description: "Reddetme nedenini açıklama alanına girmeniz zorunludur.", variant: "destructive" })
            return
        }
        await reviewShipment(selectedShipment.id, reviewDecision, qcNotes)
        setReviewDialogOpen(false)
        toast({ title: "Başarılı", description: "Kayıt başarıyla güncellendi." })
    }
    
    const handleDeleteShipment = async (shipmentId: string) => {
        await deleteShipment(shipmentId);
        toast({
            title: "Başarılı",
            description: "Sevkiyat kaydı başarıyla silindi.",
        });
    };

    const getDialogTitle = () => {
      if (!selectedShipment) return "";
      if (selectedShipment.status === 'Şartlı Kabul Bekliyor') {
        return `Şartlı Kabul Değerlendirmesi (${reviewDecision})`;
      }
      const base = `Onay Formu (${reviewDecision})`;
      if (selectedShipment.status === 'Kapsül Fabrikası Onayı Bekliyor') {
        return `Kapsül Fabrikası ${base}`;
      }
      return `Sevkiyat ${base}`;
    }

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
                        <h1 className="text-3xl font-bold">Cup-Örs Sevkiyat</h1>
                        <p className="text-muted-foreground">
                            Ürünleri tartıp kalite kontrol onayı için sevkiyat kaydı oluşturun.
                        </p>
                    </div>
                </div>

                {canSubmit && (
                    <Card>
                        <form onSubmit={handleSubmit}>
                            <CardHeader>
                                <CardTitle>Yeni Sevkiyat Kaydı</CardTitle>
                                <CardDescription>
                                    Ürün adı, lot numarası ve miktarını girerek kaydı onaya gönderin.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                <div className="space-y-2 lg:col-span-1">
                                    <Label htmlFor="productName">Ürün Adı</Label>
                                    <Select value={productName} onValueChange={setProductName}>
                                        <SelectTrigger id="productName">
                                            <SelectValue placeholder="Ürün Seçin" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {productOptions.map(opt => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2 lg:col-span-1">
                                    <Label htmlFor="lotNumber">Lot Numarası</Label>
                                    <Input
                                        id="lotNumber"
                                        value={lotNumber}
                                        onChange={(e) => setLotNumber(e.target.value)}
                                        placeholder="Örn: 1X150705"
                                    />
                                </div>
                                <div className="space-y-2 lg:col-span-1">
                                    <Label htmlFor="stripLotNumber">Şerit Lot Numarası</Label>
                                    <Input
                                        id="stripLotNumber"
                                        value={stripLotNumber}
                                        onChange={(e) => setStripLotNumber(e.target.value)}
                                        placeholder="Varsa şerit lot no girin"
                                    />
                                </div>
                                <div className="space-y-2 lg:col-span-1">
                                    <Label htmlFor="quantity">Miktar (kg)</Label>
                                    <Input
                                        id="quantity"
                                        type="number"
                                        value={quantity}
                                        onChange={(e) => setQuantity(e.target.value)}
                                        placeholder="Örn: 5,2"
                                    />
                                </div>
                            </CardContent>
                            <CardFooter>
                                <Button type="submit">Onaya Gönder</Button>
                            </CardFooter>
                        </form>
                    </Card>
                )}

                <Card>
                    <CardHeader>
                        <CardTitle>Sevkiyat Geçmişi</CardTitle>
                        <CardDescription>
                            Tüm sevkiyat kayıtları ve onay durumları.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Ürün Adı</TableHead>
                                    <TableHead>Lot No.</TableHead>
                                    <TableHead>Şerit Lot No.</TableHead>
                                    <TableHead>Miktar (kg)</TableHead>
                                    <TableHead>Operatör</TableHead>
                                    <TableHead>Durum</TableHead>
                                    <TableHead>K.K. Onaycısı</TableHead>
                                    <TableHead>Kapsül Fab. Onaycısı</TableHead>
                                    <TableHead>Notlar</TableHead>
                                    <TableHead className="text-right">Eylemler</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {shipments.map((shipment) => {
                                    const canEditReview = shipment.status !== 'Onay Bekliyor' && isSameDay(shipment.qcTimestamp, new Date());
                                    const showReviewActions = canReview && (shipment.status === 'Onay Bekliyor' || shipment.status === 'Kapsül Fabrikası Onayı Bekliyor' || canEditReview);
                                    const showManagerActions = isAdminOrManager && shipment.status === 'Şartlı Kabul Bekliyor';

                                    return (
                                    <TableRow key={shipment.id}>
                                        <TableCell className="font-medium">{shipment.productName}</TableCell>
                                        <TableCell>{shipment.lotNumber}</TableCell>
                                        <TableCell>{shipment.stripLotNumber || '—'}</TableCell>
                                        <TableCell>{shipment.quantity.toLocaleString('tr-TR')}</TableCell>
                                        <TableCell>
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <div>{shipment.operatorName}</div>
                                                    <div className="text-xs text-muted-foreground">{new Date(shipment.submissionTimestamp).toLocaleString('tr-TR')}</div>
                                                </div>
                                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleTriggerPrint(shipment, 'operator')}>
                                                    <Printer className="h-4 w-4" />
                                                    <span className="sr-only">Operatör Etiketi Yazdır</span>
                                                </Button>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={
                                                shipment.status === "Onaylandı" ? "default" :
                                                shipment.status === "Reddedildi" ? "destructive" :
                                                "secondary"
                                            } className={cn({
                                                "bg-green-600 hover:bg-green-700 text-white": shipment.status === "Onaylandı",
                                                "bg-yellow-500 hover:bg-yellow-600 text-white": shipment.status === "Onay Bekliyor",
                                                "bg-blue-500 hover:bg-blue-600 text-white": shipment.status === "Kapsül Fabrikası Onayı Bekliyor",
                                                "bg-purple-500 hover:bg-purple-600 text-white": shipment.status === "Şartlı Kabul Bekliyor",
                                            })}>
                                                {shipment.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                        {shipment.qcTechnicianName ? (
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    {shipment.qcTechnicianName}
                                                    {shipment.qcTimestamp && <div className="text-xs text-muted-foreground">{new Date(shipment.qcTimestamp).toLocaleString('tr-TR')}</div>}
                                                </div>
                                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleTriggerPrint(shipment, 'qc')}>
                                                    <Printer className="h-4 w-4" />
                                                    <span className="sr-only">Kalite Kontrol Etiketi Yazdır</span>
                                                </Button>
                                            </div>
                                        ) : '—'}
                                        </TableCell>
                                        <TableCell>
                                            {shipment.capsuleFactoryApproverName ? (
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        {shipment.capsuleFactoryApproverName}
                                                        {shipment.capsuleFactoryApprovalTimestamp && <div className="text-xs text-muted-foreground">{new Date(shipment.capsuleFactoryApprovalTimestamp).toLocaleString('tr-TR')}</div>}
                                                    </div>
                                                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleTriggerPrint(shipment, 'factory')}>
                                                        <Printer className="h-4 w-4" />
                                                        <span className="sr-only">Kapsül Fabrikası Etiketi Yazdır</span>
                                                    </Button>
                                                </div>
                                            ) : '—'}
                                        </TableCell>
                                        <TableCell className="max-w-[200px] truncate" title={shipment.qcNotes || ''}>{shipment.qcNotes || '—'}</TableCell>
                                        <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            {(showReviewActions || showManagerActions || isAdminOrManager) && (
                                                <AlertDialog>
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button aria-haspopup="true" size="icon" variant="ghost" className="h-8 w-8">
                                                                <MoreHorizontal className="h-4 w-4" />
                                                                <span className="sr-only">Menüyü aç</span>
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end">
                                                            <DropdownMenuLabel>İşlemler</DropdownMenuLabel>
                                                            {showReviewActions && (
                                                                <>
                                                                    <DropdownMenuItem onSelect={() => handleOpenReviewDialog(shipment, 'Onaylandı')}>
                                                                        Onayla
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem onSelect={() => handleOpenReviewDialog(shipment, 'Reddedildi')} className="text-destructive">
                                                                        Reddet
                                                                    </DropdownMenuItem>
                                                                </>
                                                            )}
                                                            {showManagerActions && (
                                                                <>
                                                                    <DropdownMenuItem onSelect={() => handleOpenReviewDialog(shipment, 'Onaylandı')}>
                                                                        Şartlı Kabulü Onayla
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem onSelect={() => handleOpenReviewDialog(shipment, 'Reddedildi')} className="text-destructive">
                                                                        Kesin Olarak Reddet
                                                                    </DropdownMenuItem>
                                                                </>
                                                            )}
                                                            {isAdminOrManager && !showReviewActions && !showManagerActions && (
                                                                <AlertDialogTrigger asChild>
                                                                    <DropdownMenuItem className="text-destructive">
                                                                        <Trash2 className="mr-2 h-4 w-4" /> Sil
                                                                    </DropdownMenuItem>
                                                                </AlertDialogTrigger>
                                                            )}
                                                            {isAdminOrManager && (showReviewActions || showManagerActions) && (
                                                                <>
                                                                    <DropdownMenuSeparator />
                                                                    <AlertDialogTrigger asChild>
                                                                        <DropdownMenuItem className="text-destructive">
                                                                            <Trash2 className="mr-2 h-4 w-4" /> Sil
                                                                        </DropdownMenuItem>
                                                                    </AlertDialogTrigger>
                                                                </>
                                                            )}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                     <AlertDialogContent>
                                                        <AlertDialogHeader>
                                                            <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                                                            <AlertDialogDescription>
                                                                Bu eylem geri alınamaz. Bu sevkiyat kaydını kalıcı olarak silecektir.
                                                            </AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel>İptal</AlertDialogCancel>
                                                            <AlertDialogAction
                                                                onClick={() => handleDeleteShipment(shipment.id)}
                                                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                                            >
                                                                Sil
                                                            </AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            )}
                                        </div>
                                        </TableCell>
                                    </TableRow>
                                )})}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>

            <Dialog open={isReviewDialogOpen} onOpenChange={setReviewDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{getDialogTitle()}</DialogTitle>
                        <DialogDescription>
                            <b>Ürün:</b> {selectedShipment?.productName} <br />
                            <b>Lot No:</b> {selectedShipment?.lotNumber} <br />
                            <b>Şerit Lot No:</b> {selectedShipment?.stripLotNumber || 'Yok'} <br />
                            <b>Miktar:</b> {selectedShipment?.quantity} kg <br />
                            <b>Operatör:</b> {selectedShipment?.operatorName}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <Label htmlFor="qcNotes">
                            Açıklamalar {reviewDecision === 'Reddedildi' && <span className="text-red-500">* (Zorunlu)</span>}
                        </Label>
                        <Textarea
                            id="qcNotes"
                            value={qcNotes}
                            onChange={(e) => setQcNotes(e.target.value)}
                            placeholder={reviewDecision === 'Reddedildi' ? 'Reddetme nedenini buraya yazın...' : 'İsteğe bağlı notlar...'}
                            rows={4}
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setReviewDialogOpen(false)}>İptal</Button>
                        <Button onClick={handleConfirmReview}>Kaydet</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {shipmentToPrint && ReactDOM.createPortal(
                <div className="printable-area">
                    <PrintTicket shipment={shipmentToPrint.shipment} printType={shipmentToPrint.type} />
                </div>,
                document.body
            )}
        </>
    )
}
