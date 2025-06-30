
"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { MoreHorizontal, PlusCircle } from "lucide-react"
import { useStore, type Machine } from "@/lib/store"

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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"


export default function MachinesPage() {
  const router = useRouter();
  const { machines, departments, addMachine, deleteMachine, updateMachine } = useStore();

  const departmentNames = React.useMemo(() => departments.map(d => d.name).sort(), [departments]);
  
  // Add Dialog State
  const [isAddDialogOpen, setAddDialogOpen] = React.useState(false);
  const [newMachineName, setNewMachineName] = React.useState("");
  const [newMachineDepartment, setNewMachineDepartment] = React.useState("");

  // Edit Dialog State
  const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
  const [editingMachine, setEditingMachine] = React.useState<Machine | null>(null);
  const [editedMachineName, setEditedMachineName] = React.useState("");
  const [editedMachineDepartment, setEditedMachineDepartment] = React.useState("");
  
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
    setAddDialogOpen(false);
    setNewMachineName("");
    setNewMachineDepartment("");
  };

  const handleOpenEditDialog = (machine: Machine) => {
    if (!machine.id) return;
    setEditingMachine(machine);
    setEditedMachineName(machine.name);
    setEditedMachineDepartment(machine.department);
    setEditDialogOpen(true);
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
    setEditDialogOpen(false);
    setEditingMachine(null);
  };


  const handleDelete = (machineId: string) => {
    deleteMachine(machineId);
  }
  
  const handleReportMalfunction = () => {
    router.push('/maintenance');
  }
  
  const groupedMachines = React.useMemo(() => {
    const groups: { [key: string]: Machine[] } = {};
    
    departmentNames.forEach(dep => {
        groups[dep] = [];
    });
    groups['Diğer'] = [];
    
    machines.forEach(machine => {
        const departmentKey = departmentNames.includes(machine.department) ? machine.department : 'Diğer';
        groups[departmentKey].push(machine);
    });

    for (const key in groups) {
        groups[key].sort((a, b) => a.name.localeCompare(b.name));
    }

    return groups;
  }, [machines, departmentNames]);

  const allDepartmentKeys = React.useMemo(() => Object.keys(groupedMachines), [groupedMachines]);


  return (
    <>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Makineler</h1>
            <p className="text-muted-foreground">
              Üretimdeki makineleri bölümlerine göre yönetin.
            </p>
          </div>
          <Dialog open={isAddDialogOpen} onOpenChange={setAddDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => setAddDialogOpen(true)}>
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
                  <Label htmlFor="department" className="text-right">
                    Bölüm
                  </Label>
                  <Select value={newMachineDepartment} onValueChange={setNewMachineDepartment}>
                      <SelectTrigger className="col-span-3">
                          <SelectValue placeholder="Bölüm Seçin" />
                      </SelectTrigger>
                      <SelectContent>
                          {departmentNames.map(dep => <SelectItem key={dep} value={dep}>{dep}</SelectItem>)}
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

        <Accordion type="multiple" defaultValue={allDepartmentKeys} className="w-full space-y-4">
          {Object.entries(groupedMachines).map(([department, machineList]) => (
            machineList.length > 0 && (
              <AccordionItem value={department} key={department} className="border-none">
                  <Card>
                      <AccordionTrigger className="px-6 py-4 text-lg font-semibold hover:no-underline">
                        <div className="flex items-center gap-3">
                          {department} <Badge variant="secondary">{machineList.length}</Badge>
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
      </div>

      <Dialog open={isEditDialogOpen} onOpenChange={setEditDialogOpen}>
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
                    <Label htmlFor="edit-department" className="text-right">
                        Bölüm
                    </Label>
                    <Select value={editedMachineDepartment} onValueChange={setEditedMachineDepartment}>
                        <SelectTrigger className="col-span-3">
                            <SelectValue placeholder="Bölüm Seçin" />
                        </SelectTrigger>
                        <SelectContent>
                            {departmentNames.map(dep => <SelectItem key={dep} value={dep}>{dep}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditDialogOpen(false)}>İptal</Button>
              <Button type="submit" onClick={handleUpdateMachine}>Kaydet</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
