
"use client"

import * as React from "react"
import { useStore, type QuarantineItem } from "@/lib/store"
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
import { MoreHorizontal, PlusCircle, Loader2, Trash2, ShieldCheck, Edit } from "lucide-react"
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
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { format } from "date-fns"

const calculateQuarantineDuration = (entryDateStr: string, releaseDateStr?: string): string => {
    if (!releaseDateStr) return '—';

    try {
        const entryDate = new Date(entryDateStr);
        const releaseDate = new Date(releaseDateStr);
        let diff = releaseDate.getTime() - entryDate.getTime();

        if (isNaN(diff) || diff < 0) return '—';
        if (diff < 60000) return "< 1 dk";

        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
        const minutes = Math.floor((diff / 1000 / 60) % 60);

        const parts = [];
        if (days > 0) parts.push(`${days} gün`);
        if (hours > 0) parts.push(`${hours} saat`);
        if (minutes > 0 && days === 0) parts.push(`${minutes} dk`);
        
        return parts.length > 0 ? parts.join(' ') : "< 1 dk";
    } catch (e) {
        console.error("Error calculating duration:", e);
        return 'Hata';
    }
};

export default function KarantinaPage() {
    const { 
        quarantineItems, 
        fetchQuarantineItems,
        addQuarantineItem,
        releaseQuarantineItem,
        updateQuarantineItem,
        deleteQuarantineItem,
        hasPermission,
        currentUser,
        dataLoaded 
    } = useStore()
    const { toast } = useToast()

    React.useEffect(() => {
        fetchQuarantineItems();
    }, [fetchQuarantineItems]);

    // Dialog States
    const [isCreateDialogOpen, setCreateDialogOpen] = React.useState(false);
    const [isReleaseDialogOpen, setReleaseDialogOpen] = React.useState(false);
    const [itemToRelease, setItemToRelease] = React.useState<QuarantineItem | null>(null);
    const [quantityToRelease, setQuantityToRelease] = React.useState("");

    const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
    const [itemToEdit, setItemToEdit] = React.useState<QuarantineItem | null>(null);

    const canManage = hasPermission('manage_quarantine');
    const canManageQuarantineFully = currentUser?.role === 'Admin' || currentUser?.role === 'CEO' || currentUser?.role === 'ÜRETİM DİREKTÖRÜ';

    const activeItems = React.useMemo(() => quarantineItems.filter(item => item.status === 'active').sort((a, b) => new Date(b.entryDate).getTime() - new Date(a.entryDate).getTime()), [quarantineItems]);
    const historyItems = React.useMemo(() => quarantineItems.filter(item => item.status === 'released').sort((a, b) => (b.releaseDate ? new Date(b.releaseDate).getTime() : 0) - (a.releaseDate ? new Date(a.releaseDate).getTime() : 0)), [quarantineItems]);


    const handleReleaseClick = (item: QuarantineItem) => {
        setItemToRelease(item);
        setQuantityToRelease(String(item.approxQuantity)); // Pre-fill with full quantity
        setReleaseDialogOpen(true);
    };

    const handleConfirmRelease = async () => {
        if (!itemToRelease) return;
        const releaseAmount = parseInt(quantityToRelease, 10);
        if (isNaN(releaseAmount) || releaseAmount <= 0) {
            toast({ title: "Hata", description: "Lütfen geçerli bir miktar girin.", variant: "destructive" });
            return;
        }

        try {
            await releaseQuarantineItem(itemToRelease.id, releaseAmount);
            toast({ title: "Başarılı", description: "Ürün karantinadan çıkarıldı." });
            setItemToRelease(null);
            setQuantityToRelease("");
            setReleaseDialogOpen(false);
        } catch (error) {
            toast({ title: "Hata", description: "İşlem sırasında bir hata oluştu.", variant: "destructive" });
        }
    };
    
    const handleEditClick = (item: QuarantineItem) => {
        setItemToEdit(item);
        setEditDialogOpen(true);
    };

    if (!dataLoaded.quarantineItems) {
        return (
            <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        );
    }

  return (
    <div className="flex flex-col gap-8">
        <div>
          <h1 className="text-3xl font-bold">Karantina Yönetimi</h1>
          <p className="text-muted-foreground">
            Kalite kontrol veya diğer sebeplerle ayrılan ürünlerin takibini yapın.
          </p>
        </div>

        <Tabs defaultValue="active">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="active">Aktif Karantina ({activeItems.length})</TabsTrigger>
            <TabsTrigger value="history">Karantina Geçmişi ({historyItems.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="active">
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle>Aktif Karantina Listesi</CardTitle>
                            <CardDescription>Şu anda karantinada bulunan ürünler.</CardDescription>
                        </div>
                        {canManage && <Button onClick={() => setCreateDialogOpen(true)}><PlusCircle className="mr-2 h-4 w-4" /> Karantinaya Ürün Ekle</Button>}
                    </div>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Tarih</TableHead>
                                <TableHead>Karantina Kodu</TableHead>
                                <TableHead>İş Emri No</TableHead>
                                <TableHead>Kalibre</TableHead>
                                <TableHead>Ürün Türü</TableHead>
                                <TableHead>Lot No</TableHead>
                                <TableHead>Markalama</TableHead>
                                <TableHead>Grain</TableHead>
                                <TableHead>Yaklaşık Adet</TableHead>
                                <TableHead>Ağırlık (KG)</TableHead>
                                <TableHead>Sebep</TableHead>
                                <TableHead>Ekleyen</TableHead>
                                {canManageQuarantineFully && <TableHead className="text-right">Eylemler</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {activeItems.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell>{new Date(item.entryDate).toLocaleDateString('tr-TR')}</TableCell>
                                    <TableCell className="font-mono">{item.quarantineCode}</TableCell>
                                    <TableCell>{item.workOrderNumber}</TableCell>
                                    <TableCell>{item.caliber}</TableCell>
                                    <TableCell>{item.productType}</TableCell>
                                    <TableCell>{item.lotNumber}</TableCell>
                                    <TableCell>{item.marking}</TableCell>
                                    <TableCell>{item.grain}</TableCell>
                                    <TableCell>{item.approxQuantity.toLocaleString('tr-TR')}</TableCell>
                                    <TableCell>{item.weightKg.toLocaleString('tr-TR')}</TableCell>
                                    <TableCell className="max-w-xs truncate">{item.reason}</TableCell>
                                    <TableCell>{item.enteredBy}</TableCell>
                                    {canManageQuarantineFully && (
                                        <TableCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon">
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                                    <DropdownMenuItem onSelect={() => handleReleaseClick(item)}>
                                                        <ShieldCheck className="mr-2 h-4 w-4" /> Karantinadan Çıkar
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleEditClick(item)}>
                                                        <Edit className="mr-2 h-4 w-4" /> Düzenle
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    )}
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="history">
            <Card>
                <CardHeader>
                    <CardTitle>Karantina Geçmişi</CardTitle>
                    <CardDescription>Daha önce karantinaya alınıp çıkarılmış ürünlerin kaydı.</CardDescription>
                </CardHeader>
                <CardContent>
                     <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Giriş Tarihi</TableHead>
                                <TableHead>Çıkış Tarihi</TableHead>
                                <TableHead>Karantinada Kalma Süresi</TableHead>
                                <TableHead>Karantina Kodu</TableHead>
                                <TableHead>İş Emri No</TableHead>
                                <TableHead>Kalibre</TableHead>
                                <TableHead>Ürün Türü</TableHead>
                                <TableHead>Lot No</TableHead>
                                <TableHead>Yaklaşık Adet</TableHead>
                                <TableHead>Ağırlık (KG)</TableHead>
                                <TableHead>Sebep</TableHead>
                                <TableHead>Çıkaran</TableHead>
                                {canManageQuarantineFully && <TableHead className="text-right">Eylemler</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {historyItems.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell>{new Date(item.entryDate).toLocaleDateString('tr-TR')}</TableCell>
                                    <TableCell>{item.releaseDate ? new Date(item.releaseDate).toLocaleDateString('tr-TR') : '—'}</TableCell>
                                    <TableCell>{calculateQuarantineDuration(item.entryDate, item.releaseDate)}</TableCell>
                                    <TableCell className="font-mono">{item.quarantineCode}</TableCell>
                                    <TableCell>{item.workOrderNumber}</TableCell>
                                    <TableCell>{item.caliber}</TableCell>
                                    <TableCell>{item.productType}</TableCell>
                                    <TableCell>{item.lotNumber}</TableCell>
                                    <TableCell>{item.approxQuantity.toLocaleString('tr-TR')}</TableCell>
                                    <TableCell>{item.weightKg.toLocaleString('tr-TR')}</TableCell>
                                    <TableCell className="max-w-xs truncate">{item.reason}</TableCell>
                                    <TableCell>{item.releasedBy}</TableCell>
                                    {canManageQuarantineFully && (
                                        <TableCell className="text-right">
                                            <Button variant="destructive" size="icon" onClick={() => deleteQuarantineItem(item.id)}>
                                                <Trash2 className="h-4 w-4"/>
                                                <span className="sr-only">Kaydı Sil</span>
                                            </Button>
                                        </TableCell>
                                    )}
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
        
        <CreateItemDialog
            isOpen={isCreateDialogOpen}
            onOpenChange={setCreateDialogOpen}
            onSave={async (data) => {
                try {
                    await addQuarantineItem(data);
                    toast({ title: "Başarılı", description: "Ürün karantinaya eklendi." });
                    setCreateDialogOpen(false);
                } catch(e) {
                    toast({ title: "Hata", description: "Kayıt sırasında bir hata oluştu.", variant: "destructive" });
                }
            }}
        />

        <EditItemDialog
            item={itemToEdit}
            isOpen={isEditDialogOpen}
            onOpenChange={setEditDialogOpen}
            onSave={async (id, data) => {
                 try {
                    await updateQuarantineItem(id, data);
                    toast({ title: "Başarılı", description: "Karantina kaydı güncellendi." });
                    setEditDialogOpen(false);
                    setItemToEdit(null);
                } catch(e) {
                    toast({ title: "Hata", description: "Güncelleme sırasında bir hata oluştu.", variant: "destructive" });
                }
            }}
        />

        <Dialog open={isReleaseDialogOpen} onOpenChange={setReleaseDialogOpen}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Karantinadan Ürün Çıkar</DialogTitle>
                    <DialogDescription>
                        {itemToRelease?.productType} ({itemToRelease?.quarantineCode}) ürününden ne kadar çıkarmak istediğinizi belirtin.
                    </DialogDescription>
                </DialogHeader>
                 <div className="py-4">
                    <Label htmlFor="release-quantity">Çıkarılacak Adet</Label>
                    <Input
                        id="release-quantity"
                        type="number"
                        value={quantityToRelease}
                        onChange={(e) => setQuantityToRelease(e.target.value)}
                        placeholder={`Maksimum ${itemToRelease?.approxQuantity.toLocaleString() || 0}`}
                    />
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setReleaseDialogOpen(false)}>İptal</Button>
                    <Button onClick={handleConfirmRelease}>Onayla ve Çıkar</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    </div>
  )
}


const ItemForm = ({ formData, setFormData }: { formData: any, setFormData: (data: any) => void }) => {
    
    const handleChange = (field: keyof typeof formData, value: string) => {
        setFormData((prev: any) => ({...prev, [field]: value}));
    };
    
    const QuickButton = ({ value, field }: { value: string; field: keyof typeof formData }) => (
        <Button
            type="button"
            size="sm"
            variant={formData[field] === value ? "default" : "outline"}
            onClick={() => handleChange(field, value)}
            className="text-xs h-7"
        >
            {value}
        </Button>
    );

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 py-4">
            <div className="space-y-2">
                <Label htmlFor="quarantineCode">Karantina Kodu</Label>
                <Input id="quarantineCode" value={formData.quarantineCode} onChange={e => handleChange('quarantineCode', e.target.value)} placeholder="Otomatik kod için boş bırakın"/>
            </div>
            <div className="space-y-2">
                <Label htmlFor="workOrderNumber">İş Emri No</Label>
                <Input id="workOrderNumber" value={formData.workOrderNumber} onChange={e => handleChange('workOrderNumber', e.target.value)} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="approxQuantity">Yaklaşık Adet</Label>
                <Input id="approxQuantity" type="number" value={formData.approxQuantity} onChange={e => handleChange('approxQuantity', e.target.value)} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="weightKg">Ağırlık (KG)</Label>
                <Input id="weightKg" value={formData.weightKg} onChange={e => handleChange('weightKg', e.target.value)} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="caliber">Kalibre</Label>
                <Input id="caliber" value={formData.caliber} onChange={e => handleChange('caliber', e.target.value)} placeholder="Diğeri giriniz..."/>
                 <div className="flex gap-2 pt-1">
                    <QuickButton value="9x19mm" field="caliber" />
                    <QuickButton value="5.56x45mm" field="caliber" />
                    <QuickButton value="9x18mm" field="caliber" />
                </div>
            </div>
            <div className="space-y-2">
                <Label htmlFor="productType">Ürün Türü</Label>
                <Input id="productType" value={formData.productType} onChange={e => handleChange('productType', e.target.value)} placeholder="Diğeri giriniz..."/>
                <div className="flex gap-2 pt-1">
                    <QuickButton value="Fişek" field="productType" />
                    <QuickButton value="Kapsüllü Kovan" field="productType" />
                </div>
            </div>
             <div className="space-y-2">
                <Label htmlFor="lotNumber">Lot Numarası</Label>
                <Input id="lotNumber" value={formData.lotNumber} onChange={e => handleChange('lotNumber', e.target.value)} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="marking">Markalama</Label>
                <Input id="marking" value={formData.marking} onChange={e => handleChange('marking', e.target.value)} placeholder="Diğeri giriniz..."/>
                <div className="flex gap-2 pt-1">
                    <QuickButton value="Ammo" field="marking" />
                    <QuickButton value="Venom" field="marking" />
                </div>
            </div>
             <div className="space-y-2">
                <Label htmlFor="grain">Grain</Label>
                <Input id="grain" value={formData.grain} onChange={e => handleChange('grain', e.target.value)} />
            </div>
             <div className="space-y-2 col-span-1 md:col-span-2 lg:col-span-3">
                <Label htmlFor="reason">Karantinaya Alınma Sebebi</Label>
                <Textarea id="reason" value={formData.reason} onChange={e => handleChange('reason', e.target.value)} />
            </div>
        </div>
    );
}

const CreateItemDialog = ({ isOpen, onOpenChange, onSave }: { isOpen: boolean, onOpenChange: (open: boolean) => void, onSave: (data: any) => Promise<void> }) => {
    
    const [formData, setFormData] = React.useState({
        quarantineCode: "",
        workOrderNumber: "",
        caliber: "",
        lotNumber: "",
        productType: "",
        marking: "",
        grain: "",
        approxQuantity: "",
        weightKg: "",
        reason: "",
    });

    const handleSubmit = () => {
        const dataToSave = {
            ...formData,
            approxQuantity: parseInt(formData.approxQuantity) || 0,
            weightKg: parseFloat(formData.weightKg.replace(',', '.')) || 0,
        };
        onSave(dataToSave);
    }

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>Karantinaya Yeni Ürün Ekle</DialogTitle>
                    <DialogDescription>
                        Karantinaya alınacak ürünün bilgilerini girin.
                    </DialogDescription>
                </DialogHeader>
                <ItemForm formData={formData} setFormData={setFormData} />
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button>
                    <Button onClick={handleSubmit}>Kaydet</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

const EditItemDialog = ({ item, isOpen, onOpenChange, onSave }: { item: QuarantineItem | null, isOpen: boolean, onOpenChange: (open: boolean) => void, onSave: (id: string, data: any) => Promise<void> }) => {
    
    const [formData, setFormData] = React.useState({
        quarantineCode: "",
        workOrderNumber: "",
        caliber: "",
        lotNumber: "",
        productType: "",
        marking: "",
        grain: "",
        approxQuantity: "",
        weightKg: "",
        reason: "",
    });

    React.useEffect(() => {
        if (item) {
            setFormData({
                quarantineCode: item.quarantineCode,
                workOrderNumber: item.workOrderNumber,
                caliber: item.caliber,
                lotNumber: item.lotNumber,
                productType: item.productType,
                marking: item.marking,
                grain: item.grain,
                approxQuantity: String(item.approxQuantity),
                weightKg: String(item.weightKg),
                reason: item.reason,
            });
        }
    }, [item]);

    const handleSubmit = () => {
        if (!item) return;
        const dataToSave = {
            ...formData,
            approxQuantity: parseInt(formData.approxQuantity) || 0,
            weightKg: parseFloat(formData.weightKg.replace(',', '.')) || 0,
        };
        onSave(item.id, dataToSave);
    }

    if (!item) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>Karantina Kaydını Düzenle</DialogTitle>
                    <DialogDescription>
                        {item.quarantineCode} kodlu karantina kaydının bilgilerini güncelleyin.
                    </DialogDescription>
                </DialogHeader>
                <ItemForm formData={formData} setFormData={setFormData} />
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button>
                    <Button onClick={handleSubmit}>Değişiklikleri Kaydet</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
