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
import { MoreHorizontal, PlusCircle } from "lucide-react"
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
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const machineData = [
    { name: "CUP 9MM", status: "Aktif", activity: "1 saat önce" },
    { name: "CUP 5.56", status: "Aktif", activity: "2 saat önce" },
    { name: "ÖRS 9MM", status: "Aktif", activity: "3 saat önce" },
    { name: "ÖRS 5.56", status: "Aktif", activity: "4 saat önce" },
    { name: "FMJ 1", status: "Bakımda", activity: "1 gün önce" },
    { name: "FMJ 2", status: "Aktif", activity: "5 saat önce" },
    { name: "FMJ OPTIK 1", status: "Pasif", activity: "3 gün önce" },
    { name: "KOVAN PRES 1", status: "Aktif", activity: "6 saat önce" },
    { name: "TIRNAK AÇMA 1", status: "Aktif", activity: "7 saat önce" },
    { name: "KAPSÜL ÇAKMA 1", status: "Bakımda", activity: "2 gün önce" },
    { name: "OTOMATİK DOLUM 1", status: "Aktif", activity: "8 saat önce" },
    { name: "LAKLAMA 1 - 9MM", status: "Pasif", activity: "5 gün önce" },
];


export default function MachinesPage() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Makineler</h1>
          <p className="text-muted-foreground">
            Üretimdeki makineleri yönetin.
          </p>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button>
              <PlusCircle className="h-4 w-4 mr-2" />
              Yeni Makine Ekle
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Yeni Makine Ekle</DialogTitle>
              <DialogDescription>
                Yeni makine bilgilerini buraya girin. Kaydet'e tıkladığınızda makine listeye eklenecektir.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="name" className="text-right">
                  Makine Adı
                </Label>
                <Input id="name" placeholder="örn: CUP 9MM" className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="model" className="text-right">
                  Model
                </Label>
                <Input id="model" placeholder="örn: Model XYZ-2024" className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="status" className="text-right">
                  Durum
                </Label>
                <Select>
                    <SelectTrigger className="col-span-3">
                        <SelectValue placeholder="Durum Seçin" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="active">Aktif</SelectItem>
                        <SelectItem value="maintenance">Bakımda</SelectItem>
                        <SelectItem value="inactive">Pasif</SelectItem>
                    </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="submit">Kaydet</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Makine Listesi</CardTitle>
          <CardDescription>
            Tüm makinelerin listesi ve durumları.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Makine Adı</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead>Son Aktivite</TableHead>
                <TableHead>
                  <span className="sr-only">Eylemler</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {machineData.map((machine) => (
                <TableRow key={machine.name}>
                  <TableCell className="font-medium">{machine.name}</TableCell>
                  <TableCell>
                    <Badge variant={machine.status === "Aktif" ? "default" : machine.status === "Bakımda" ? "destructive" : "secondary"}>
                      {machine.status}
                    </Badge>
                  </TableCell>
                  <TableCell>{machine.activity}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button aria-haspopup="true" size="icon" variant="ghost">
                          <MoreHorizontal className="h-4 w-4" />
                          <span className="sr-only">Menüyü aç</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                        <DropdownMenuItem>Düzenle</DropdownMenuItem>
                        <DropdownMenuItem>Arıza Bildir</DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive">Sil</DropdownMenuItem>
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
  )
}
