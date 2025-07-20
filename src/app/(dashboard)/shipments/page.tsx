
"use client"

import * as React from "react"
import { useStore } from "@/lib/store"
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
import { MoreHorizontal, PlusCircle, Trash2, Loader2 } from "lucide-react"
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

// We will need a new data type for these shipments in the store.
// For now, let's define a local type.
export type PalletShipment = {
    id: string;
    shipmentNumber: string;
    description: string;
    palletCount: number;
    status: 'Hazırlanıyor' | 'Yüklendi' | 'Yolda' | 'Teslim Edildi';
    createdDate: string;
    creator: string;
};

// Placeholder data until store integration
const initialShipments: PalletShipment[] = [
    { id: '1', shipmentNumber: 'SEVK-2024-001', description: 'Ankara Depo Sevkiyatı', palletCount: 12, status: 'Yolda', createdDate: '20.07.2024', creator: 'Ali Veli' },
    { id: '2', shipmentNumber: 'SEVK-2024-002', description: 'İhracat - Almanya', palletCount: 20, status: 'Yüklendi', createdDate: '19.07.2024', creator: 'Ayşe Yılmaz' },
];

export default function ShipmentsPage() {
    // These will be replaced by store actions
    const [shipments, setShipments] = React.useState(initialShipments);
    const [isDialogOpen, setDialogOpen] = React.useState(false);
    const { toast } = useToast();

    // Form state
    const [shipmentNumber, setShipmentNumber] = React.useState("");
    const [description, setDescription] = React.useState("");
    const [palletCount, setPalletCount] = React.useState("");
    const [status, setStatus] = React.useState<'Hazırlanıyor' | 'Yüklendi' | 'Yolda' | 'Teslim Edildi'>("Hazırlanıyor");

    const handleAddShipment = () => {
        if (!shipmentNumber || !description || !palletCount) {
            toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
            return;
        }
        const newShipment: PalletShipment = {
            id: String(Date.now()),
            shipmentNumber,
            description,
            palletCount: parseInt(palletCount, 10),
            status,
            createdDate: new Date().toLocaleDateString('tr-TR'),
            creator: "Mevcut Kullanıcı" // Placeholder
        };
        setShipments(prev => [newShipment, ...prev]);
        setDialogOpen(false);
        // Reset form
        setShipmentNumber("");
        setDescription("");
        setPalletCount("");
        setStatus("Hazırlanıyor");
        toast({ title: "Başarılı", description: "Yeni sevkiyat oluşturuldu." });
    };

  return (
    <>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Sevkiyat Yönetimi</h1>
            <p className="text-muted-foreground">
              Palet bazlı sevkiyatları oluşturun ve takip edin.
            </p>
          </div>
          <Button onClick={() => setDialogOpen(true)}>
            <PlusCircle className="h-4 w-4 mr-2" />
            Yeni Sevkiyat Oluştur
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sevkiyat Listesi</CardTitle>
            <CardDescription>
              Oluşturulan tüm palet sevkiyatları ve durumları.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sevkiyat No</TableHead>
                  <TableHead>Açıklama</TableHead>
                  <TableHead>Palet Miktarı</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead>Oluşturan</TableHead>
                  <TableHead>Tarih</TableHead>
                  <TableHead><span className="sr-only">Eylemler</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shipments.map((shipment) => (
                  <TableRow key={shipment.id}>
                    <TableCell className="font-medium">{shipment.shipmentNumber}</TableCell>
                    <TableCell>{shipment.description}</TableCell>
                    <TableCell>{shipment.palletCount}</TableCell>
                    <TableCell>
                      <Badge className={cn({
                          "bg-blue-500": shipment.status === "Hazırlanıyor",
                          "bg-orange-500": shipment.status === "Yüklendi",
                          "bg-purple-500": shipment.status === "Yolda",
                          "bg-green-600": shipment.status === "Teslim Edildi",
                      })}>
                        {shipment.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{shipment.creator}</TableCell>
                    <TableCell>{shipment.createdDate}</TableCell>
                    <TableCell className="text-right">
                       <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button aria-haspopup="true" size="icon" variant="ghost">
                            <MoreHorizontal className="h-4 w-4" />
                            <span className="sr-only">Menüyü aç</span>
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                            <DropdownMenuItem>Durumu Güncelle</DropdownMenuItem>
                            <DropdownMenuItem>Detayları Düzenle</DropdownMenuItem>
                             <DropdownMenuItem className="text-destructive focus:text-destructive-foreground">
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
          </CardContent>
        </Card>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[525px]">
          <DialogHeader>
            <DialogTitle>Yeni Sevkiyat Oluştur</DialogTitle>
            <DialogDescription>
              Sevkiyat detaylarını girerek kaydı oluşturun.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
                <Label htmlFor="shipmentNumber">Sevkiyat Numarası</Label>
                <Input id="shipmentNumber" value={shipmentNumber} onChange={(e) => setShipmentNumber(e.target.value)} placeholder="Örn: SEVK-2024-003"/>
            </div>
             <div className="space-y-2">
                <Label htmlFor="description">Açıklama</Label>
                <Textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Sevkiyat içeriği, müşteri veya hedef depo bilgisi..."/>
            </div>
             <div className="space-y-2">
                <Label htmlFor="palletCount">Palet Miktarı</Label>
                <Input id="palletCount" type="number" value={palletCount} onChange={(e) => setPalletCount(e.target.value)} placeholder="Örn: 15"/>
            </div>
            <div className="space-y-2">
                <Label htmlFor="status">Durum</Label>
                 <Select value={status} onValueChange={(v) => setStatus(v as any)}>
                    <SelectTrigger id="status">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="Hazırlanıyor">Hazırlanıyor</SelectItem>
                        <SelectItem value="Yüklendi">Yüklendi</SelectItem>
                        <SelectItem value="Yolda">Yolda</SelectItem>
                        <SelectItem value="Teslim Edildi">Teslim Edildi</SelectItem>
                    </SelectContent>
                </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>İptal</Button>
            <Button onClick={handleAddShipment}>Oluştur</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
