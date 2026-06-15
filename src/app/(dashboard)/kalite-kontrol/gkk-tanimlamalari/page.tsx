
"use client"

import * as React from "react"
import { useStore, type GkkSupplier, type GkkProduct, type GkkType } from "@/lib/store"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Loader2, PlusCircle, Trash2, MoreHorizontal } from "lucide-react"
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
import { useToast } from "@/hooks/use-toast"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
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

type ItemType = 'supplier' | 'product' | 'type';

interface CriteriaRow {
  name: string;
  nominal: string;
  min: string;
  max: string;
  unit: string;
}

const DefinitionDialog = ({
  isOpen,
  setOpen,
  onSave,
  item,
  itemType,
}: {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  onSave: (data: { name: string; code?: string; criteria?: any[] }) => void;
  item: { id: string; name: string; code?: string; criteria?: any[] } | null;
  itemType: ItemType;
}) => {
  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [criteria, setCriteria] = React.useState<CriteriaRow[]>([]);
  const needsCode = itemType === 'supplier' || itemType === 'product';
  const isProduct = itemType === 'product';
  const { toast } = useToast();

  React.useEffect(() => {
    if (item) {
      setName(item.name);
      setCode(item.code || "");
      if (item.criteria) {
        setCriteria(item.criteria.map(c => ({
          name: c.name,
          nominal: String(c.nominal),
          min: String(c.min),
          max: String(c.max),
          unit: c.unit
        })));
      } else {
        setCriteria([]);
      }
    } else {
      setName("");
      setCode("");
      setCriteria([]);
    }
  }, [item, isOpen]);

  const handleAddCriteria = () => {
    setCriteria(prev => [...prev, { name: "", nominal: "", min: "", max: "", unit: "mm" }]);
  };

  const handleRemoveCriteria = (index: number) => {
    setCriteria(prev => prev.filter((_, i) => i !== index));
  };

  const handleCriteriaChange = (index: number, field: keyof CriteriaRow, val: string) => {
    setCriteria(prev => prev.map((c, i) => i === index ? { ...c, [field]: val } : c));
  };

  const typeLabels = {
    supplier: { title: "Tedarikçi", description: "tedarikçi firma kodu ve adı" },
    product: { title: "Ürün", description: "gelen ürün kodu, adı ve ölçüm tolerans limitleri" },
    type: { title: "Tür", description: "ürün türü (örn: hammadde)" },
  };

  const handleSubmit = () => {
    if (!name.trim() || (needsCode && !code.trim())) {
        toast({ title: "Eksik Bilgi", description: `Lütfen ${typeLabels[itemType].title} için tüm alanları doldurun.`, variant: "destructive" });
        return;
    }

    const parsedCriteria = criteria.map(c => ({
      name: c.name.trim(),
      nominal: c.nominal.trim(),
      min: parseFloat(c.min.replace(",", ".")) || 0,
      max: parseFloat(c.max.replace(",", ".")) || 0,
      unit: c.unit.trim()
    })).filter(c => c.name !== "");

    const dataToSave: { name: string; code?: string; criteria?: any[] } = { name: name.trim() };
    if (needsCode) {
      dataToSave.code = code.trim();
    }
    if (isProduct) {
      dataToSave.criteria = parsedCriteria;
    }
    
    onSave(dataToSave);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent className={isProduct ? "max-w-2xl max-h-[85vh] overflow-y-auto" : "sm:max-w-md"}>
        <DialogHeader>
          <DialogTitle>{item ? `${typeLabels[itemType].title} Düzenle` : `Yeni ${typeLabels[itemType].title} Ekle`}</DialogTitle>
          <DialogDescription>
            Lütfen yeni {typeLabels[itemType].description} girin.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 space-y-4">
            {needsCode && (
                 <div className="space-y-2">
                    <Label htmlFor="code">Kod</Label>
                    <Input id="code" value={code} onChange={(e) => setCode(e.target.value)} />
                </div>
            )}
            <div className="space-y-2">
                <Label htmlFor="name">Ad</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>

            {/* Ürün Kalite Kriterleri Bölümü */}
            {isProduct && (
              <div className="space-y-3 border-t pt-4">
                <div className="flex justify-between items-center">
                  <Label className="font-bold text-slate-700">Kalite Kontrol Kriterleri (Tolerans Limitleri)</Label>
                  <Button type="button" size="xs" variant="outline" onClick={handleAddCriteria} className="text-xs h-7">
                    + Kriter Ekle
                  </Button>
                </div>
                {criteria.length === 0 ? (
                  <p className="text-[10px] text-muted-foreground italic">Henüz kalite kontrol kriteri tanımlanmamış. Bu ürünün raporu oluşturulurken ölçüm tablosu oluşabilmesi için lütfen kriter ekleyin.</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto border p-2 rounded">
                    {criteria.map((c, index) => (
                      <div key={index} className="grid grid-cols-5 gap-2 items-center text-xs">
                        <Input placeholder="Ölçü Adı (örn: Boy)" value={c.name} onChange={(e) => handleCriteriaChange(index, "name", e.target.value)} className="h-8 text-xs" />
                        <Input placeholder="Nominal (19.15)" value={c.nominal} onChange={(e) => handleCriteriaChange(index, "nominal", e.target.value)} className="h-8 text-xs text-center" />
                        <Input placeholder="Min" value={c.min} onChange={(e) => handleCriteriaChange(index, "min", e.target.value)} className="h-8 text-xs text-center" />
                        <Input placeholder="Max" value={c.max} onChange={(e) => handleCriteriaChange(index, "max", e.target.value)} className="h-8 text-xs text-center" />
                        <div className="flex gap-1 items-center">
                          <Input placeholder="Birim" value={c.unit} onChange={(e) => handleCriteriaChange(index, "unit", e.target.value)} className="h-8 text-xs w-16 text-center" />
                          <Button type="button" size="icon" variant="ghost" onClick={() => handleRemoveCriteria(index)} className="h-8 w-8 text-rose-500 hover:text-rose-700">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>İptal</Button>
          <Button onClick={handleSubmit}>{item ? 'Kaydet' : 'Oluştur'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};


export default function GkkTanimlamalariPage() {
  const {
    gkkSuppliers, gkkProducts, gkkTypes,
    fetchGkkSuppliers, fetchGkkProducts, fetchGkkTypes,
    addGkkSupplier, updateGkkSupplier, deleteGkkSupplier,
    addGkkProduct, updateGkkProduct, deleteGkkProduct,
    addGkkType, updateGkkType, deleteGkkType,
    dataLoaded
  } = useStore();
  const { toast } = useToast();

  const [isDialogOpen, setDialogOpen] = React.useState(false);
  const [dialogItem, setDialogItem] = React.useState<any>(null);
  const [dialogType, setDialogType] = React.useState<ItemType>('supplier');
  const [isAlertOpen, setAlertOpen] = React.useState(false);
  const [itemToDelete, setItemToDelete] = React.useState<{id: string, type: ItemType} | null>(null);

  React.useEffect(() => {
    fetchGkkSuppliers();
    fetchGkkProducts();
    fetchGkkTypes();
  }, [fetchGkkSuppliers, fetchGkkProducts, fetchGkkTypes]);

  const handleOpenDialog = (type: ItemType, item: any | null = null) => {
    setDialogType(type);
    setDialogItem(item);
    setDialogOpen(true);
  };
  
  const handleDeleteClick = (id: string, type: ItemType) => {
    setItemToDelete({id, type});
    setAlertOpen(true);
  };

  const handleSave = async (data: { name: string; code?: string }) => {
    try {
        const isEditing = !!dialogItem;

        if (dialogType === 'supplier') {
            const payload = { name: data.name, code: data.code || '' };
            if (isEditing) await updateGkkSupplier(dialogItem.id, payload);
            else await addGkkSupplier(payload);
        } else if (dialogType === 'product') {
            const payload = { name: data.name, code: data.code || '' };
            if (isEditing) await updateGkkProduct(dialogItem.id, payload);
            else await addGkkProduct(payload);
        } else if (dialogType === 'type') {
            const payload = { name: data.name };
            if (isEditing) await updateGkkType(dialogItem.id, payload);
            else await addGkkType(payload);
        }

        toast({
            title: "Başarılı",
            description: `Öğe başarıyla ${isEditing ? 'güncellendi' : 'eklendi'}.`
        });
        setDialogOpen(false);
    } catch (error) {
        console.error("Save operation failed:", error);
        toast({ title: "Hata", description: "İşlem sırasında bir hata oluştu.", variant: "destructive" });
    }
  };


  const confirmDelete = async () => {
    if (!itemToDelete) return;
    try {
        if (itemToDelete.type === 'supplier') await deleteGkkSupplier(itemToDelete.id);
        else if (itemToDelete.type === 'product') await deleteGkkProduct(itemToDelete.id);
        else if (itemToDelete.type === 'type') await deleteGkkType(itemToDelete.id);
        toast({ title: "Başarılı", description: "Öğe silindi." });
    } catch (error) {
        toast({ title: "Hata", description: "Öğe silinirken bir hata oluştu.", variant: "destructive" });
    } finally {
        setAlertOpen(false);
        setItemToDelete(null);
    }
  };

  const allDataLoaded = dataLoaded.gkkSuppliers && dataLoaded.gkkProducts && dataLoaded.gkkTypes;

  if (!allDataLoaded) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const renderTable = (title: string, data: any[], type: ItemType) => {
    const hasCode = type === 'supplier' || type === 'product';
    const sortedData = [...data].sort((a, b) => {
        if (hasCode) {
            return (a.code || '').localeCompare(b.code || '');
        }
        return a.name.localeCompare(b.name);
    });

    return (
      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle>{title}</CardTitle>
            <Button size="sm" onClick={() => handleOpenDialog(type)}>
              <PlusCircle className="mr-2 h-4 w-4" /> Yeni Ekle
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                {hasCode && <TableHead>Kod</TableHead>}
                <TableHead>Ad</TableHead>
                <TableHead className="text-right">Eylemler</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedData.map((item) => (
                <TableRow key={item.id}>
                  {hasCode && <TableCell className="font-mono">{item.code}</TableCell>}
                  <TableCell className="font-medium">{item.name}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4"/></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => handleOpenDialog(type, item)}>Düzenle</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => handleDeleteClick(item.id, type)} className="text-destructive">Sil</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    );
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>GKK Tanımlamaları</CardTitle>
          <CardDescription>
            Girdi Kalite Kontrol (GKK) formlarında kullanılacak olan Tedarikçi, Ürün ve Tür listelerini buradan yönetebilirsiniz.
          </CardDescription>
        </CardHeader>
        <CardContent>
            <Tabs defaultValue="suppliers">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="suppliers">Tedarikçiler</TabsTrigger>
                <TabsTrigger value="products">Ürünler</TabsTrigger>
                <TabsTrigger value="types">Türler</TabsTrigger>
              </TabsList>
              <TabsContent value="suppliers" className="mt-4">
                {renderTable('Tedarikçi Firmalar', gkkSuppliers, 'supplier')}
              </TabsContent>
              <TabsContent value="products" className="mt-4">
                {renderTable('Gelen Ürünler', gkkProducts, 'product')}
              </TabsContent>
              <TabsContent value="types" className="mt-4">
                {renderTable('Ürün Türleri', gkkTypes, 'type')}
              </TabsContent>
            </Tabs>
        </CardContent>
      </Card>
       <DefinitionDialog
        isOpen={isDialogOpen}
        setOpen={setDialogOpen}
        onSave={handleSave}
        item={dialogItem}
        itemType={dialogType}
      />
      <AlertDialog open={isAlertOpen} onOpenChange={setAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
            <AlertDialogDescription>
              Bu öğe kalıcı olarak silinecektir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Sil</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
