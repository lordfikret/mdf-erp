
"use client"

import * as React from "react"
import { useGkkProductGroups } from '@/hooks/use-gkk-product-groups'
import { GkkProductCatalog } from '@/components/gkk-product-catalog'
import type { GkkProductGroup } from '@/lib/gkk-product-groups'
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

const DefinitionDialog = ({
  isOpen,
  setOpen,
  onSave,
  item,
  itemType,
  groups,
}: {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  onSave: (data: { name: string; code?: string; groupId?: string }) => void;
  item: { id: string; name: string; code?: string; groupId?: string } | null;
  itemType: ItemType;
  groups: GkkProductGroup[];
}) => {
  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [groupId, setGroupId] = React.useState('');
  const needsCode = itemType === 'supplier' || itemType === 'product';
  const { toast } = useToast();

  React.useEffect(() => {
    if (item) {
      setName(item.name);
      setCode(item.code || "");
      setGroupId(item.groupId || '');
    } else {
      setName("");
      setCode("");
      setGroupId('');
    }
  }, [item, isOpen]);

  const typeLabels = {
    supplier: { title: "Tedarikçi", description: "tedarikçi firma kodu ve adı" },
    product: { title: "Ürün", description: "gelen ürün kodu ve adı" },
    type: { title: "Tür", description: "ürün türü (örn: hammadde)" },
  };

  const handleSubmit = () => {
    if (!name.trim() || (needsCode && !code.trim())) {
        toast({ title: "Eksik Bilgi", description: `Lütfen ${typeLabels[itemType].title} için tüm alanları doldurun.`, variant: "destructive" });
        return;
    }
    const dataToSave: { name: string; code?: string; groupId?: string } = { name: name.trim() };
    if (itemType === 'product') dataToSave.groupId = groupId;
    if (needsCode) {
      dataToSave.code = code.trim();
    }
    onSave(dataToSave);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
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
            {itemType === 'product' && <div className="space-y-2"><Label htmlFor="product-group">Grup</Label><select id="product-group" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={groupId} onChange={event => setGroupId(event.target.value)}><option value="">Gruplanmamış</option>{groupId && !groups.some(group => group.id === groupId) && <option value={groupId}>Mevcut grup</option>}{groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}</select></div>}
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

  const productGroups = useGkkProductGroups();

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

  const handleSave = async (data: { name: string; code?: string; groupId?: string }) => {
    try {
        const isEditing = !!dialogItem;

        if (dialogType === 'supplier') {
            const payload = { name: data.name, code: data.code || '' };
            if (isEditing) await updateGkkSupplier(dialogItem.id, payload);
            else await addGkkSupplier(payload);
        } else if (dialogType === 'product') {
            const payload = { name: data.name, code: data.code || '', groupId: data.groupId || '' };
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
                <GkkProductCatalog {...productGroups} onNew={() => handleOpenDialog('product')} onEdit={item => handleOpenDialog('product', item)} onDelete={id => handleDeleteClick(id, 'product')} />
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
        groups={productGroups.groups}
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
