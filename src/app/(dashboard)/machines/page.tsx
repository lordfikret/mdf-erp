
"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { MoreHorizontal, PlusCircle, Trash2 } from "lucide-react"
import { useStore, type Machine, type Department, type Category } from "@/lib/store"

import { Button, buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardContent,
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
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import { Textarea } from "@/components/ui/textarea"


export default function MachinesPage() {
  const router = useRouter();
  const store = useStore();
  const { toast } = useToast();

  const isAdminOrManager = store.currentUser?.role === 'Admin' || store.currentUser?.role === 'Yönetici';
  
  // Add Machine Dialog State
  const [isAddMachineDialogOpen, setAddMachineDialogOpen] = React.useState(false);
  const [newMachineName, setNewMachineName] = React.useState("");
  const [newMachineCategory, setNewMachineCategory] = React.useState("");
  const [newMachineDepartment, setNewMachineDepartment] = React.useState("");
  const [newMachineOutputTypes, setNewMachineOutputTypes] = React.useState("Üretilen Adet, Hurda Adedi");

  // Edit Machine Dialog State
  const [isEditMachineDialogOpen, setEditMachineDialogOpen] = React.useState(false);
  const [editingMachine, setEditingMachine] = React.useState<Machine | null>(null);
  const [editedMachineName, setEditedMachineName] = React.useState("");
  const [editedMachineCategory, setEditedMachineCategory] = React.useState("");
  const [editedMachineDepartment, setEditedMachineDepartment] = React.useState("");
  const [editedMachineOutputTypes, setEditedMachineOutputTypes] = React.useState("");

  // New Dialogs State for Category and Department
  const [isAddCategoryDialogOpen, setAddCategoryDialogOpen] = React.useState(false);
  const [newCategoryName, setNewCategoryName] = React.useState("");
  
  const [isAddDepartmentDialogOpen, setAddDepartmentDialogOpen] = React.useState(false);
  const [newDepartmentName, setNewDepartmentName] = React.useState("");
  const [newDepartmentCategory, setNewDepartmentCategoryForNewDept] = React.useState("");
  
  // Delete confirmation state
  const [isDeleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [machineToDeleteId, setMachineToDeleteId] = React.useState<string | null>(null);


  const departmentsForNewMachine = React.useMemo(() => {
    if (!newMachineCategory) return [];
    return store.departments.filter(d => d.category === newMachineCategory).sort((a,b) => a.name.localeCompare(b.name));
  }, [store.departments, newMachineCategory]);
  
  const departmentsForEditedMachine = React.useMemo(() => {
    if (!editedMachineCategory) return [];
    return store.departments.filter(d => d.category === editedMachineCategory).sort((a,b) => a.name.localeCompare(b.name));
  }, [store.departments, editedMachineCategory]);
  
  const handleSaveNewMachine = async () => {
    if (!newMachineName || !newMachineDepartment || !newMachineOutputTypes) {
        toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
        return;
    }
    const outputTypes = newMachineOutputTypes.split(',').map(s => s.trim()).filter(Boolean);
    if (outputTypes.length === 0) {
      toast({ title: "Hata", description: "Lütfen en az bir çıktı türü girin.", variant: "destructive" });
      return;
    }

    const newMachine: Omit<Machine, 'id' | 'activity' | 'status'> = {
        name: newMachineName,
        department: newMachineDepartment,
        outputTypes: outputTypes,
    };
    await store.addMachine(newMachine);
    setAddMachineDialogOpen(false);
    setNewMachineName("");
    setNewMachineCategory("");
    setNewMachineDepartment("");
    setNewMachineOutputTypes("Üretilen Adet, Hurda Adedi");
  };

  const handleOpenEditDialog = (machine: Machine) => {
    if (!machine.id) return;
    const machineDept = store.departments.find(d => d.name === machine.department);
    setEditingMachine(machine);
    setEditedMachineName(machine.name);
    setEditedMachineCategory(machineDept?.category || "");
    setEditedMachineDepartment(machine.department);
    setEditedMachineOutputTypes(machine.outputTypes?.join(', ') || "");
    setEditMachineDialogOpen(true);
  };

  const handleUpdateMachine = async () => {
    if (!editingMachine || !editedMachineName || !editedMachineDepartment || !editedMachineOutputTypes) {
      toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
      return;
    }
    const outputTypes = editedMachineOutputTypes.split(',').map(s => s.trim()).filter(Boolean);
     if (outputTypes.length === 0) {
      toast({ title: "Hata", description: "Lütfen en az bir çıktı türü girin.", variant: "destructive" });
      return;
    }
    await store.updateMachine(editingMachine.id!, {
      department: editedMachineDepartment,
      outputTypes: outputTypes
    });
    setEditMachineDialogOpen(false);
    setEditingMachine(null);
  };

  const handleOpenDeleteDialog = (machineId: string) => {
    setMachineToDeleteId(machineId);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (machineToDeleteId) {
        store.deleteMachine(machineToDeleteId);
    }
    setDeleteDialogOpen(false);
    setMachineToDeleteId(null);
  };
  
  const handleReportMalfunction = () => {
    router.push('/maintenance');
  }

  const handleSaveNewCategory = async () => {
    if (!newCategoryName) {
        toast({ title: "Hata", description: "Lütfen başlık adını girin.", variant: "destructive" });
        return;
    }
    await store.addCategory({ name: newCategoryName });
    setAddCategoryDialogOpen(false);
    setNewCategoryName("");
  };

  const handleSaveNewDepartment = async () => {
    if (!newDepartmentName || !newDepartmentCategory) {
        toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
        return;
    }
    await store.addDepartment({ name: newDepartmentName, category: newDepartmentCategory });
    setAddDepartmentDialogOpen(false);
    setNewDepartmentName("");
    setNewDepartmentCategoryForNewDept("");
  };

  const handleDeleteCategory = async (category: Category) => {
    const result = await store.deleteCategory(category.id);
    if (result.success) {
        toast({
            title: "Başarılı",
            description: `"${category.name}" başlığı silindi.`,
        });
    } else {
        toast({
            title: "Hata",
            description: result.error,
            variant: "destructive",
        });
    }
  };
  
  const groupedMachines = React.useMemo(() => {
    const groups: { [key: string]: { [key: string]: Machine[] } } = {};
    
    store.categories.forEach(cat => {
        groups[cat.name] = {};
    });

    store.departments.forEach(dep => {
        if (groups[dep.category]) {
            if (!groups[dep.category][dep.name]) {
                groups[dep.category][dep.name] = [];
            }
        }
    });

    store.machines.forEach(machine => {
        const machineDepartment = store.departments.find(d => d.name === machine.department);
        if (machineDepartment && groups[machineDepartment.category]) {
            if (!groups[machineDepartment.category][machine.department]) {
                groups[machineDepartment.category][machine.department] = [];
            }
            groups[machineDepartment.category][machine.department].push(machine);
        }
    });
    
    return groups;
  }, [store.machines, store.departments, store.categories]);

  if (!store.currentUser) return null;

  return (
    <>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Makineler</h1>
            <p className="text-muted-foreground">
              Üretimdeki makineleri kategorilerine ve bölümlerine göre yönetin.
            </p>
          </div>
          <div className="flex gap-2">
            {isAdminOrManager && (
              <>
                <Dialog open={isAddCategoryDialogOpen} onOpenChange={setAddCategoryDialogOpen}>
                    <DialogTrigger asChild>
                        <Button variant="outline">Yeni Başlık Ekle</Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>Yeni Başlık (Kategori) Ekle</DialogTitle>
                        <DialogDescription>
                        Yeni bir ana kategori başlığı ekleyin (örn: 9mm, 5.56mm).
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="category-name" className="text-right">
                            Başlık Adı
                        </Label>
                        <Input id="category-name" value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} placeholder="örn: 7.62mm" className="col-span-3" />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="submit" onClick={handleSaveNewCategory}>Kaydet</Button>
                    </DialogFooter>
                    </DialogContent>
                </Dialog>

                <Dialog open={isAddDepartmentDialogOpen} onOpenChange={setAddDepartmentDialogOpen}>
                    <DialogTrigger asChild>
                        <Button variant="outline">Yeni Bölüm Ekle</Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>Yeni Bölüm Ekle</DialogTitle>
                        <DialogDescription>
                        Mevcut bir başlığın altına yeni bir bölüm ekleyin.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="department-category" className="text-right">
                                Başlık
                            </Label>
                            <Select value={newDepartmentCategory} onValueChange={setNewDepartmentCategoryForNewDept}>
                                <SelectTrigger className="col-span-3">
                                    <SelectValue placeholder="Başlık Seçin" />
                                </SelectTrigger>
                                <SelectContent>
                                    {store.categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="department-name" className="text-right">
                            Bölüm Adı
                        </Label>
                        <Input id="department-name" value={newDepartmentName} onChange={(e) => setNewDepartmentName(e.target.value)} placeholder="örn: Kovan Pres" className="col-span-3" />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="submit" onClick={handleSaveNewDepartment}>Kaydet</Button>
                    </DialogFooter>
                    </DialogContent>
                </Dialog>

                <Dialog open={isAddMachineDialogOpen} onOpenChange={setAddMachineDialogOpen}>
                    <DialogTrigger asChild>
                    <Button onClick={() => setAddMachineDialogOpen(true)}>
                        <PlusCircle className="h-4 w-4 mr-2" />
                        Yeni Makine Ekle
                    </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-[525px]">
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
                        <Input id="name" value={newMachineName} onChange={(e) => setNewMachineName(e.target.value)} placeholder="örn: CUP 9MM" className="col-span-3" />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="category" className="text-right">
                            Başlık
                            </Label>
                            <Select value={newMachineCategory} onValueChange={(value) => {
                            setNewMachineCategory(value);
                            setNewMachineDepartment("");
                            }}>
                                <SelectTrigger className="col-span-3">
                                    <SelectValue placeholder="Başlık Seçin" />
                                </SelectTrigger>
                                <SelectContent>
                                    {store.categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                          <Label htmlFor="department" className="text-right">
                              Bölüm
                          </Label>
                          <Select value={newMachineDepartment} onValueChange={setNewMachineDepartment} disabled={!newMachineCategory}>
                              <SelectTrigger className="col-span-3">
                                  <SelectValue placeholder={newMachineCategory ? "Bölüm Seçin" : "Önce başlık seçin"} />
                              </SelectTrigger>
                              <SelectContent>
                                  {departmentsForNewMachine.map(dep => <SelectItem key={dep.id} value={dep.name}>{dep.name}</SelectItem>)}
                              </SelectContent>
                          </Select>
                        </div>
                        <div className="grid grid-cols-4 items-start gap-4">
                          <Label htmlFor="output-types" className="text-right pt-2">
                            Çıktı Türleri
                          </Label>
                          <div className="col-span-3 space-y-1.5">
                            <Textarea id="output-types" value={newMachineOutputTypes} onChange={(e) => setNewMachineOutputTypes(e.target.value)} placeholder="örn: Üretilen Adet, Hurda Adedi" />
                            <p className="text-xs text-muted-foreground">Makinenin ürettiği farklı sonuçları virgülle ayırarak girin.</p>
                          </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="submit" onClick={handleSaveNewMachine}>Kaydet</Button>
                    </DialogFooter>
                    </DialogContent>
                </Dialog>
              </>
            )}
          </div>
        </div>

        <Accordion type="multiple" defaultValue={store.categories.map(c => c.name)} className="w-full space-y-6">
            {store.categories.map((category) => {
              const departmentList = groupedMachines[category.name] || {};
              const hasDepartments = Object.keys(departmentList).length > 0;
              
              return (
              <AccordionItem value={category.name} key={category.id} className="border-none bg-card rounded-lg shadow-sm">
                  <div className="flex items-center gap-2">
                      <AccordionTrigger className="text-2xl font-bold p-4 hover:no-underline flex-grow text-left">
                          {category.name.toUpperCase()}
                      </AccordionTrigger>
                      {isAdminOrManager && (
                          <div className="pr-4">
                              <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive h-8 w-8">
                                          <Trash2 className="h-4 w-4" />
                                          <span className="sr-only">{category.name} Başlığını Sil</span>
                                      </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                      <AlertDialogHeader>
                                          <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                                          <AlertDialogDescription>
                                            Bu eylem geri alınamaz. "{category.name}" başlığını kalıcı olarak silecektir. Bu başlığa ait tüm boş bölümler de silinecektir. Eğer başlık altında herhangi bir makine varsa, silme işlemi başarısız olacaktır.
                                          </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                          <AlertDialogCancel>İptal</AlertDialogCancel>
                                          <AlertDialogAction
                                              className={buttonVariants({ variant: "destructive" })}
                                              onClick={() => handleDeleteCategory(category)}
                                          >
                                              Sil
                                          </AlertDialogAction>
                                      </AlertDialogFooter>
                                  </AlertDialogContent>
                              </AlertDialog>
                          </div>
                      )}
                  </div>
                  <AccordionContent className="pt-0 pb-4 px-4 space-y-4">
                    {hasDepartments ? (
                      <Accordion type="multiple" defaultValue={Object.keys(departmentList)} className="w-full space-y-4">
                          {Object.entries(departmentList).map(([departmentName, machineList]) => (
                              machineList.length > 0 && (
                              <AccordionItem value={departmentName} key={departmentName} className="border rounded-md">
                                  <AccordionTrigger className="px-6 py-4 text-lg font-semibold hover:no-underline">
                                      <div className="flex items-center gap-3">
                                      {departmentName} <Badge variant="secondary">{machineList.length}</Badge>
                                      </div>
                                  </AccordionTrigger>
                                  <AccordionContent className="px-0 pb-0 border-t">
                                      <Table>
                                          <TableHeader>
                                          <TableRow>
                                              <TableHead className="pl-6">Makine Adı</TableHead>
                                              <TableHead>Durum</TableHead>
                                              <TableHead>Son Aktivite</TableHead>
                                              <TableHead className="pr-6">
                                              <span className="sr-only">Eylemler</span>
                                              </TableHead>
                                          </TableRow>
                                          </TableHeader>
                                          <TableBody>
                                          {machineList.map((machine) => (
                                              <TableRow key={machine.id}>
                                              <TableCell className="font-medium pl-6">{machine.name}</TableCell>
                                              <TableCell>
                                                  <Badge variant={machine.status === "Bakımda" ? "destructive" : "default"}>
                                                  {machine.status}
                                                  </Badge>
                                              </TableCell>
                                              <TableCell>{machine.activity}</TableCell>
                                              <TableCell className="pr-6">
                                                  <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                      <Button aria-haspopup="true" size="icon" variant="ghost">
                                                        <MoreHorizontal className="h-4 w-4" />
                                                        <span className="sr-only">Menüyü aç</span>
                                                      </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                      <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                                      <DropdownMenuItem onSelect={handleReportMalfunction}>Arıza Bildir</DropdownMenuItem>
                                                      {isAdminOrManager && (
                                                        <>
                                                          <DropdownMenuItem onSelect={() => handleOpenEditDialog(machine)}>Düzenle</DropdownMenuItem>
                                                          <DropdownMenuItem onSelect={() => machine.id && handleOpenDeleteDialog(machine.id)} className="text-destructive focus:bg-destructive/90 focus:text-destructive-foreground">
                                                            Sil
                                                          </DropdownMenuItem>
                                                        </>
                                                      )}
                                                    </DropdownMenuContent>
                                                  </DropdownMenu>
                                              </TableCell>
                                              </TableRow>
                                          ))}
                                          </TableBody>
                                      </Table>
                                  </AccordionContent>
                              </AccordionItem>
                              )
                          ))}
                      </Accordion>
                      ) : (
                        <div className="px-2 text-sm text-muted-foreground">
                          Bu başlığa henüz bölüm eklenmedi.
                        </div>
                      )}
                  </AccordionContent>
              </AccordionItem>
            )})}
        </Accordion>
      </div>

      <Dialog open={isEditMachineDialogOpen} onOpenChange={setEditMachineDialogOpen}>
        <DialogContent className="sm:max-w-[525px]">
            <DialogHeader>
                <DialogTitle>Makineyi Düzenle</DialogTitle>
                <DialogDescription>
                    Makine bilgilerini güncelleyin. Kaydet'e tıkladığınızda değişiklikler uygulanacaktır.
                </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="edit-name" className="text-right">
                        Makine Adı
                    </Label>
                    <Input id="edit-name" value={editedMachineName} className="col-span-3" disabled />
                </div>
                 <p className="text-xs text-muted-foreground text-center -mt-2 col-span-full px-4">
                    Makine adı, ilişkili verilerin bütünlüğü için değiştirilemez.
                </p>
                <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="edit-category" className="text-right">
                        Başlık
                    </Label>
                    <Select value={editedMachineCategory} onValueChange={(value) => {
                        setEditedMachineCategory(value);
                        setEditedMachineDepartment("");
                    }}>
                        <SelectTrigger className="col-span-3">
                            <SelectValue placeholder="Başlık Seçin" />
                        </SelectTrigger>
                        <SelectContent>
                            {store.categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="edit-department" className="text-right">
                        Bölüm
                    </Label>
                    <Select value={editedMachineDepartment} onValueChange={setEditedMachineDepartment} disabled={!editedMachineCategory}>
                        <SelectTrigger className="col-span-3">
                            <SelectValue placeholder={editedMachineCategory ? "Bölüm Seçin" : "Önce başlık seçin"} />
                        </SelectTrigger>
                        <SelectContent>
                            {departmentsForEditedMachine.map(dep => <SelectItem key={dep.id} value={dep.name}>{dep.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid grid-cols-4 items-start gap-4">
                    <Label htmlFor="edit-output-types" className="text-right pt-2">
                      Çıktı Türleri
                    </Label>
                    <div className="col-span-3 space-y-1.5">
                      <Textarea id="edit-output-types" value={editedMachineOutputTypes} onChange={(e) => setEditedMachineOutputTypes(e.target.value)} placeholder="örn: Üretilen Adet, Hurda Adedi" />
                      <p className="text-xs text-muted-foreground">Makinenin ürettiği farklı sonuçları virgülle ayırarak girin.</p>
                    </div>
                </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditMachineDialogOpen(false)}>İptal</Button>
              <Button type="submit" onClick={handleUpdateMachine}>Kaydet</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                <AlertDialogDescription>
                Bu eylem geri alınamaz. Bu, makineyi kalıcı olarak silecek.
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>İptal</AlertDialogCancel>
                <AlertDialogAction onClick={handleConfirmDelete} className={buttonVariants({ variant: "destructive" })}>Sil</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
