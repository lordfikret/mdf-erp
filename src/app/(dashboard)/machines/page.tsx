
"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { MoreHorizontal, PlusCircle } from "lucide-react"
import { useStore, type Machine, type Department } from "@/lib/store"

import { Button } from "@/components/ui/button"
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


export default function MachinesPage() {
  const router = useRouter();
  const { machines, departments, addMachine, deleteMachine, updateMachine, categories, addCategory, addDepartment } = useStore();
  
  // Add Machine Dialog State
  const [isAddMachineDialogOpen, setAddMachineDialogOpen] = React.useState(false);
  const [newMachineName, setNewMachineName] = React.useState("");
  const [newMachineCategory, setNewMachineCategory] = React.useState("");
  const [newMachineDepartment, setNewMachineDepartment] = React.useState("");

  // Edit Machine Dialog State
  const [isEditMachineDialogOpen, setEditMachineDialogOpen] = React.useState(false);
  const [editingMachine, setEditingMachine] = React.useState<Machine | null>(null);
  const [editedMachineName, setEditedMachineName] = React.useState("");
  const [editedMachineCategory, setEditedMachineCategory] = React.useState("");
  const [editedMachineDepartment, setEditedMachineDepartment] = React.useState("");

  // New Dialogs State for Category and Department
  const [isAddCategoryDialogOpen, setAddCategoryDialogOpen] = React.useState(false);
  const [newCategoryName, setNewCategoryName] = React.useState("");
  
  const [isAddDepartmentDialogOpen, setAddDepartmentDialogOpen] = React.useState(false);
  const [newDepartmentName, setNewDepartmentName] = React.useState("");
  const [newDepartmentCategory, setNewDepartmentCategoryForNewDept] = React.useState("");


  const departmentsForNewMachine = React.useMemo(() => {
    if (!newMachineCategory) return [];
    return departments.filter(d => d.category === newMachineCategory).sort((a,b) => a.name.localeCompare(b.name));
  }, [departments, newMachineCategory]);
  
  const departmentsForEditedMachine = React.useMemo(() => {
    if (!editedMachineCategory) return [];
    return departments.filter(d => d.category === editedMachineCategory).sort((a,b) => a.name.localeCompare(b.name));
  }, [departments, editedMachineCategory]);
  
  const handleSaveNewMachine = async () => {
    if (!newMachineName || !newMachineDepartment) {
        alert("Lütfen tüm alanları doldurun.");
        return;
    }
    const newMachine: Omit<Machine, 'id' | 'activity' | 'status'> = {
        name: newMachineName,
        department: newMachineDepartment,
    };
    await addMachine(newMachine);
    setAddMachineDialogOpen(false);
    setNewMachineName("");
    setNewMachineCategory("");
    setNewMachineDepartment("");
  };

  const handleOpenEditDialog = (machine: Machine) => {
    if (!machine.id) return;
    const machineDept = departments.find(d => d.name === machine.department);
    setEditingMachine(machine);
    setEditedMachineName(machine.name);
    setEditedMachineCategory(machineDept?.category || "");
    setEditedMachineDepartment(machine.department);
    setEditMachineDialogOpen(true);
  };

  const handleUpdateMachine = async () => {
    if (!editingMachine || !editedMachineName || !editedMachineDepartment) {
      alert("Lütfen tüm alanları doldurun.");
      return;
    }
    await updateMachine(editingMachine.id!, {
      name: editedMachineName,
      department: editedMachineDepartment,
    });
    setEditMachineDialogOpen(false);
    setEditingMachine(null);
  };

  const handleDelete = (machineId: string) => {
    deleteMachine(machineId);
  }
  
  const handleReportMalfunction = () => {
    router.push('/maintenance');
  }

  const handleSaveNewCategory = async () => {
    if (!newCategoryName) {
        alert("Lütfen başlık adını girin.");
        return;
    }
    await addCategory({ name: newCategoryName });
    setAddCategoryDialogOpen(false);
    setNewCategoryName("");
  };

  const handleSaveNewDepartment = async () => {
    if (!newDepartmentName || !newDepartmentCategory) {
        alert("Lütfen tüm alanları doldurun.");
        return;
    }
    await addDepartment({ name: newDepartmentName, category: newDepartmentCategory });
    setAddDepartmentDialogOpen(false);
    setNewDepartmentName("");
    setNewDepartmentCategoryForNewDept("");
  };
  
  const groupedMachines = React.useMemo(() => {
    const groups: { [key: string]: { [key: string]: Machine[] } } = {};
    
    categories.forEach(cat => {
        groups[cat.name] = {};
    });

    departments.forEach(dep => {
        if (groups[dep.category]) {
            if (!groups[dep.category][dep.name]) {
                groups[dep.category][dep.name] = [];
            }
        }
    });

    machines.forEach(machine => {
        const machineDepartment = departments.find(d => d.name === machine.department);
        if (machineDepartment && groups[machineDepartment.category]) {
            if (!groups[machineDepartment.category][machine.department]) {
                groups[machineDepartment.category][machine.department] = [];
            }
            groups[machineDepartment.category][machine.department].push(machine);
        }
    });
    
    return groups;
  }, [machines, departments, categories]);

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
                                {categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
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
                                {categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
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
                </div>
                <DialogFooter>
                    <Button type="submit" onClick={handleSaveNewMachine}>Kaydet</Button>
                </DialogFooter>
                </DialogContent>
            </Dialog>
          </div>
        </div>

        <Accordion type="multiple" defaultValue={categories.map(c => c.name)} className="w-full space-y-6">
            {Object.entries(groupedMachines).map(([category, departmentList]) => (
              Object.keys(departmentList).length > 0 && (
                <AccordionItem value={category} key={category} className="border-none">
                    <AccordionTrigger className="text-2xl font-bold p-0 hover:no-underline">
                        {category.toUpperCase()}
                    </AccordionTrigger>
                    <AccordionContent className="pt-4 space-y-4">
                        <Accordion type="multiple" defaultValue={Object.keys(departmentList)} className="w-full space-y-4">
                            {Object.entries(departmentList).map(([departmentName, machineList]) => (
                                machineList.length > 0 && (
                                <AccordionItem value={departmentName} key={departmentName} className="border-none">
                                    <Card>
                                        <AccordionTrigger className="px-6 py-4 text-lg font-semibold hover:no-underline">
                                            <div className="flex items-center gap-3">
                                            {departmentName} <Badge variant="secondary">{machineList.length}</Badge>
                                            </div>
                                        </AccordionTrigger>
                                        <AccordionContent className="px-0 pb-0">
                                            <CardContent className="p-0">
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
                                                        <AlertDialog>
                                                            <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button aria-haspopup="true" size="icon" variant="ghost">
                                                                <MoreHorizontal className="h-4 w-4" />
                                                                <span className="sr-only">Menüyü aç</span>
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end">
                                                                <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                                                <DropdownMenuItem onSelect={() => handleOpenEditDialog(machine)}>Düzenle</DropdownMenuItem>
                                                                <DropdownMenuItem onSelect={handleReportMalfunction}>Arıza Bildir</DropdownMenuItem>
                                                                <AlertDialogTrigger asChild>
                                                                    <DropdownMenuItem className="text-destructive">Sil</DropdownMenuItem>
                                                                </AlertDialogTrigger>
                                                            </DropdownMenuContent>
                                                            </DropdownMenu>
                                                            <AlertDialogContent>
                                                                <AlertDialogHeader>
                                                                    <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                                                                    <AlertDialogDescription>
                                                                    Bu eylem geri alınamaz. Bu, makineyi kalıcı olarak silecek.
                                                                    </AlertDialogDescription>
                                                                </AlertDialogHeader>
                                                                <AlertDialogFooter>
                                                                    <AlertDialogCancel>İptal</AlertDialogCancel>
                                                                    <AlertDialogAction onClick={() => machine.id && handleDelete(machine.id)}>Sil</AlertDialogAction>
                                                                </AlertDialogFooter>
                                                            </AlertDialogContent>
                                                        </AlertDialog>
                                                    </TableCell>
                                                    </TableRow>
                                                ))}
                                                </TableBody>
                                            </Table>
                                            </CardContent>
                                        </AccordionContent>
                                    </Card>
                                </AccordionItem>
                                )
                            ))}
                        </Accordion>
                    </AccordionContent>
                </AccordionItem>
              )
            ))}
        </Accordion>
      </div>

      <Dialog open={isEditMachineDialogOpen} onOpenChange={setEditMachineDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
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
                    <Input id="edit-name" value={editedMachineName} onChange={(e) => setEditedMachineName(e.target.value)} className="col-span-3" />
                </div>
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
                            {categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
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
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditMachineDialogOpen(false)}>İptal</Button>
              <Button type="submit" onClick={handleUpdateMachine}>Kaydet</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
