
"use client"

import * as React from "react"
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
import { MoreHorizontal } from "lucide-react"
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
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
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

export default function SevkiyatPage() {
    const { shipments, addShipment, reviewShipment, currentUser } = useStore()
    const { toast } = useToast()

    // Operator form state
    const [productName, setProductName] = React.useState("")
    const [lotNumber, setLotNumber] = React.useState("")
    const [quantity, setQuantity] = React.useState("")

    // QC Dialog state
    const [isReviewDialogOpen, setReviewDialogOpen] = React.useState(false)
    const [selectedShipment, setSelectedShipment] = React.useState<Shipment | null>(null)
    const [qcNotes, setQcNotes] = React.useState("")
    const [reviewDecision, setReviewDecision] = React.useState<'Onaylandı' | 'Reddedildi' | null>(null)

    const canSubmit = currentUser?.role === 'Operatör' || currentUser?.role === 'Admin' || currentUser?.role === 'Yönetici'
    const canReview = currentUser?.role === 'Kalite Kontrol Teknisyeni' || currentUser?.role === 'Admin' || currentUser?.role === 'Yönetici'

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!productName || !quantity || !lotNumber) {
            toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" })
            return
        }
        await addShipment({
            productName,
            lotNumber,
            quantity: parseFloat(quantity),
        })
        setProductName("")
        setLotNumber("")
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
                            <CardContent className="grid md:grid-cols-3 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="productName">Ürün Adı</Label>
                                    <Input
                                        id="productName"
                                        value={productName}
                                        onChange={(e) => setProductName(e.target.value)}
                                        placeholder="Örn: 9mm Cup"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="lotNumber">Lot Numarası</Label>
                                    <Input
                                        id="lotNumber"
                                        value={lotNumber}
                                        onChange={(e) => setLotNumber(e.target.value)}
                                        placeholder="Örn: LOT-2024-07"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="quantity">Miktar (kg)</Label>
                                    <Input
                                        id="quantity"
                                        type="number"
                                        value={quantity}
                                        onChange={(e) => setQuantity(e.target.value)}
                                        placeholder="Örn: 150.5"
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
                                    <TableHead>Miktar (kg)</TableHead>
                                    <TableHead>Operatör</TableHead>
                                    <TableHead>Gönderim Tarihi</TableHead>
                                    <TableHead>Durum</TableHead>
                                    <TableHead>Kalite Kontrolcü</TableHead>
                                    <TableHead>Onay Tarihi</TableHead>
                                    <TableHead>K.K. Notu</TableHead>
                                    {canReview && <TableHead className="text-right">Eylemler</TableHead>}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {shipments.map((shipment) => {
                                    const canEditReview = shipment.status !== 'Onay Bekliyor' && isSameDay(shipment.qcTimestamp, new Date());
                                    return (
                                    <TableRow key={shipment.id}>
                                        <TableCell className="font-medium">{shipment.productName}</TableCell>
                                        <TableCell>{shipment.lotNumber}</TableCell>
                                        <TableCell>{shipment.quantity.toLocaleString('tr-TR')}</TableCell>
                                        <TableCell>{shipment.operatorName}</TableCell>
                                        <TableCell>{new Date(shipment.submissionTimestamp).toLocaleString('tr-TR')}</TableCell>
                                        <TableCell>
                                            <Badge variant={
                                                shipment.status === "Onaylandı" ? "default" :
                                                shipment.status === "Reddedildi" ? "destructive" :
                                                "secondary"
                                            } className={cn({
                                                "bg-green-600 hover:bg-green-700": shipment.status === "Onaylandı",
                                                "bg-yellow-500 hover:bg-yellow-600": shipment.status === "Onay Bekliyor",
                                            })}>
                                                {shipment.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>{shipment.qcTechnicianName || '—'}</TableCell>
                                        <TableCell>{shipment.qcTimestamp ? new Date(shipment.qcTimestamp).toLocaleString('tr-TR') : '—'}</TableCell>
                                        <TableCell className="max-w-[200px] truncate" title={shipment.qcNotes || ''}>{shipment.qcNotes || '—'}</TableCell>
                                        {canReview && (
                                            <TableCell className="text-right">
                                                {(shipment.status === 'Onay Bekliyor' || canEditReview) && (
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button aria-haspopup="true" size="icon" variant="ghost">
                                                                <MoreHorizontal className="h-4 w-4" />
                                                                <span className="sr-only">Menüyü aç</span>
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end">
                                                            <DropdownMenuLabel>İşlemler</DropdownMenuLabel>
                                                            <DropdownMenuItem onSelect={() => handleOpenReviewDialog(shipment, 'Onaylandı')}>
                                                                Onayla
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onSelect={() => handleOpenReviewDialog(shipment, 'Reddedildi')} className="text-destructive">
                                                                Reddet
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                )}
                                            </TableCell>
                                        )}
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
                        <DialogTitle>Sevkiyat Onay Formu ({reviewDecision})</DialogTitle>
                        <DialogDescription>
                            <b>Ürün:</b> {selectedShipment?.productName} <br />
                            <b>Lot No:</b> {selectedShipment?.lotNumber} <br />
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
        </>
    )
}
