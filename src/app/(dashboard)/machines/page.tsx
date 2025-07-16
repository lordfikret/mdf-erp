
"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { MoreHorizontal, PlusCircle, Trash2, GripVertical, X, Loader2, ArrowDown, ArrowUp } from "lucide-react"
import { useStore, type Machine, type Department, type Category, type Hat, type MetricDefinition } from "@/lib/store"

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
import { ScrollArea } from "@/components/ui/scroll-area"


const MetricDefinitionsEditor = ({ definitions, setDefinitions }: { definitions: MetricDefinition[], setDefinitions: React.Dispatch<React.SetStateAction<MetricDefinition[]>> }) => {
    
    const handleAddDefinition = () => {
        setDefinitions([...definitions, { name: '', type: 'number', role: 'info' }]);
    };

    const handleRemoveDefinition = (index: number) => {
        setDefinitions(definitions.filter((_, i) => i !== index));
    };

    const handleDefinitionChange = <K extends keyof MetricDefinition>(index: number, field: K, value: MetricDefinition[K]) => {
        const newDefinitions = [...definitions];
        newDefinitions[index][field] = value;
        setDefinitions(newDefinitions);
    };

    return (
        <div className="space-y-4">
            <Label>Metrik Tanımları</Label>
            <div className="p-4 border rounded-md space-y-3 bg-muted/50 max-h-60 overflow-y-auto">
                {definitions.length === 0 && (
                     <p className="text-sm text-center text-muted-foreground py-4">Henüz metrik tanımlanmadı.</p>
                )}
                {definitions.map((def, index) => (
                    <div key={index} className="flex items-center gap-2 p-2 border rounded-md bg-background">
                       <GripVertical className="h-5 w-5 text-muted-foreground cursor-grab" />
                       <Input 
                           value={def.name} 
                           onChange={(e) => handleDefinitionChange(index, 'name', e.target.value)} 
                           placeholder="Metrik Adı (örn: Üretilen Adet)"
                           className="flex-grow"
                        />
                        <Select value={def.type} onValueChange={(v) => handleDefinitionChange(index, 'type', v as MetricDefinition['type'])}>
                            <SelectTrigger className="w-[120px]">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="number">Sayı</SelectItem>
                                <SelectItem value="text">Metin</SelectItem>
                                <SelectItem value="textarea">Açıklama</SelectItem>
                            </SelectContent>
                        </Select>
                        <Select value={def.role} onValueChange={(v) => handleDefinitionChange(index, 'role', v as MetricDefinition['role'])}>
                            <SelectTrigger className="w-[180px]">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="primary">Birincil Üretim</SelectItem>
                                <SelectItem value="secondary">İkincil Üretim</SelectItem>
                                <SelectItem value="Toplam">Toplam (Paketleme)</SelectItem>
                                <SelectItem value="scrap">Hurda</SelectItem>
                                <SelectItem value="secondary_scrap">İkinci Seçim Hurda</SelectItem>
                                <SelectItem value="salvage">Kurtarılan (2. Seçim)</SelectItem>
                                <SelectItem value="tertiary_salvage">Kurtarılan (3. Seçim)</SelectItem>
                                <SelectItem value="info">Bilgi</SelectItem>
                            </SelectContent>
                        </Select>
                        <Button variant="ghost" size="icon" onClick={() => handleRemoveDefinition(index)}>
                            <X className="h-4 w-4" />
                        </Button>
                    </div>
                ))}
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handleAddDefinition}>Metrik Ekle</Button>
             <p className="text-xs text-muted-foreground">
                Makineye özel veri giriş alanlarını tanımlayın. `Birincil Üretim` ve `İkincil Üretim` rolleri üretim adedini, `Hurda` rolü ise fireleri temsil eder.
             </p>
        </div>
    );
};


export default function MachinesPage() {
  const router = useRouter();
  const store = useStore();
  const { toast } = useToast();
  
  // Local state for department ordering
  const [orderedDepartments, setOrderedDepartments] = React.useState<Record<string, Department[]>>({});
  const [hasOrderChanged, setHasOrderChanged] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    store.fetchMachines();
    store.fetchDepartments();
    store.fetchHats();
    store.fetchCategories();
  }, [store.fetchMachines, store.fetchDepartments, store.fetchHats, store.fetchCategories]);
  
  // When departments from store change, update the local ordered state
  React.useEffect(() => {
    if (store.departments.length > 0) {
      const groupedByHat: Record<string, Department[]> = store.hats.reduce((acc, hat) => {
        acc[hat.name] = store.departments
          .filter(dep => dep.hat === hat.name)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        return acc;
      }, {} as Record<string, Department[]>);
      setOrderedDepartments(groupedByHat);
    }
  }, [store.departments, store.hats]);

  const handleMoveDepartment = (hatName: string, index: number, direction: 'up' | 'down') => {
    setOrderedDepartments(prev => {
      const newDepartments = [...(prev[hatName] || [])];
      const newIndex = direction === 'up' ? index - 1 : index + 1;

      if (newIndex < 0 || newIndex >= newDepartments.length) {
        return prev; // Invalid move
      }

      // Swap elements
      [newDepartments[index], newDepartments[newIndex]] = [newDepartments[newIndex], newDepartments[index]];

      setHasOrderChanged(prevChanged => ({ ...prevChanged, [hatName]: true }));
      
      return { ...prev, [hatName]: newDepartments };
    });
  };

  const handleSaveOrder = async (hatName: string) => {
    const departmentsToUpdate = orderedDepartments[hatName];
    if (!departmentsToUpdate) return;
    
    await store.updateDepartmentOrder(departmentsToUpdate);
    setHasOrderChanged(prevChanged => ({ ...prevChanged, [hatName]: false }));
    toast({
      title: "Başarılı",
      description: `"${hatName}" hattının sıralaması güncellendi.`,
    });
  };

  const isAdminOrManager = store.currentUser?.role === 'Admin' || store.currentUser?.role === 'Yönetici';
  
  // Add Machine Dialog State
  const [isAddMachineDialogOpen, setAddMachineDialogOpen] = React.useState(false);
  const [newMachineName, setNewMachineName] = React.useState("");
  const [newMachineCategory, setNewMachineCategory] = React.useState("");
  const [newMachineHat, setNewMachineHat] = React.useState("");
  const [newMachineDepartment, setNewMachineDepartment] = React.useState("");
  const [newMachineMetricDefs, setNewMachineMetricDefs] = React.useState<MetricDefinition[]>([]);
  const [newMachineHourlyCapacity, setNewMachineHourlyCapacity] = React.useState("");

  // Edit Machine Dialog State
  const [isEditMachineDialogOpen, setEditMachineDialogOpen] = React.useState(false);
  const [editingMachine, setEditingMachine] = React.useState<Machine | null>(null);
  const [editedMachineName, setEditedMachineName] = React.useState("");
  const [editedMachineCategory, setEditedMachineCategory] = React.useState("");
  const [editedMachineHat, setEditedMachineHat] = React.useState("");
  const [editedMachineDepartment, setEditedMachineDepartment] = React.useState("");
  const [editedMachineMetricDefs, setEditedMachineMetricDefs] = React.useState<MetricDefinition[]>([]);
  const [editedMachineHourlyCapacity, setEditedMachineHourlyCapacity] = React.useState("");

  // Copy Machine Dialog State
  const [isCopyDialogOpen, setCopyDialogOpen] = React.useState(false);
  const [machineToCopy, setMachineToCopy] = React.useState<Machine | null>(null);
  const [newCopiedMachineName, setNewCopiedMachineName] = React.useState("");

  // New Dialogs State for Category, Hat, Department
  const [isAddCategoryDialogOpen, setAddCategoryDialogOpen] = React.useState(false);
  const [newCategoryName, setNewCategoryName] = React.useState("");

  const [isAddHatDialogOpen, setAddHatDialogOpen] = React.useState(false);
  const [newHatName, setNewHatName] = React.useState("");
  const [newHatCategory, setNewHatCategoryForNewHat] = React.useState("");
  
  const [isAddDepartmentDialogOpen, setAddDepartmentDialogOpen] = React.useState(false);
  const [newDepartmentName, setNewDepartmentName] = React.useState("");
  const [newDepartmentCategoryForNewDept, setNewDepartmentCategoryForNewDept] = React.useState("");
  const [newDepartmentHat, setNewDepartmentHatForNewDept] = React.useState("");
  
  // Delete confirmation state
  const [isDeleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [machineToDeleteId, setMachineToDeleteId] = React.useState<string | null>(null);

  const hatsForNewMachine = React.useMemo(() => {
    if (!newMachineCategory) return [];
    return store.hats.filter(h => h.category === newMachineCategory).sort((a,b) => a.name.localeCompare(b.name));
  }, [store.hats, newMachineCategory]);

  const departmentsForNewMachine = React.useMemo(() => {
    if (!newMachineHat) return [];
    return store.departments.filter(d => d.hat === newMachineHat).sort((a,b) => a.name.localeCompare(b.name));
  }, [store.departments, newMachineHat]);
  
  const hatsForEditedMachine = React.useMemo(() => {
    if (!editedMachineCategory) return [];
    return store.hats.filter(h => h.category === editedMachineCategory).sort((a,b) => a.name.localeCompare(b.name));
  }, [store.hats, editedMachineCategory]);
  
  const departmentsForEditedMachine = React.useMemo(() => {
    if (!editedMachineHat) return [];
    return store.departments.filter(d => d.hat === editedMachineHat).sort((a,b) => a.name.localeCompare(b.name));
  }, [store.departments, editedMachineHat]);

  const hatsForNewDepartment = React.useMemo(() => {
    if (!newDepartmentCategoryForNewDept) return [];
    return store.hats.filter(h => h.category === newDepartmentCategoryForNewDept).sort((a,b) => a.name.localeCompare(b.name));
  }, [store.hats, newDepartmentCategoryForNewDept]);
  
  const handleSaveNewMachine = async () => {
    if (!newMachineName || !newMachineDepartment || newMachineMetricDefs.length === 0) {
        toast({ title: "Hata", description: "Lütfen makine adı, bölüm ve en az bir metrik tanımı girin.", variant: "destructive" });
        return;
    }
    if (newMachineMetricDefs.some(def => !def.name)) {
        toast({ title: "Hata", description: "Lütfen tüm metrik tanımlarına bir ad verin.", variant: "destructive" });
        return;
    }

    const newMachine: Omit<Machine, 'id' | 'status'> = {
        name: newMachineName,
        department: newMachineDepartment,
        metricDefinitions: newMachineMetricDefs,
        hourlyCapacity: newMachineHourlyCapacity ? parseInt(newMachineHourlyCapacity, 10) : undefined,
    };
    await store.addMachine(newMachine);
    setAddMachineDialogOpen(false);
    setNewMachineName("");
    setNewMachineCategory("");
    setNewMachineHat("");
    setNewMachineDepartment("");
    setNewMachineMetricDefs([]);
    setNewMachineHourlyCapacity("");
  };

  const handleOpenEditDialog = (machine: Machine) => {
    if (!machine.id) return;
    const machineDept = store.departments.find(d => d.name === machine.department);
    const machineHat = machineDept ? store.hats.find(h => h.name === machineDept.hat) : null;
    setEditingMachine(machine);
    setEditedMachineName(machine.name);
    setEditedMachineCategory(machineHat?.category || "");
    setEditedMachineHat(machineDept?.hat || "");
    setEditedMachineDepartment(machine.department);
    setEditedMachineMetricDefs(machine.metricDefinitions || []);
    setEditedMachineHourlyCapacity(String(machine.hourlyCapacity || ""));
    setEditMachineDialogOpen(true);
  };

  const handleUpdateMachine = async () => {
    if (!editingMachine || !editedMachineName || !editedMachineDepartment || editedMachineMetricDefs.length === 0) {
      toast({ title: "Hata", description: "Lütfen tüm zorunlu alanları doldurun ve en az bir metrik tanımı olduğundan emin olun.", variant: "destructive" });
      return;
    }
     if (editedMachineMetricDefs.some(def => !def.name)) {
      toast({ title: "Hata", description: "Lütfen tüm metrik tanımlarına bir ad verin.", variant: "destructive" });
      return;
    }
    await store.updateMachine(editingMachine.id!, {
      department: editedMachineDepartment,
      metricDefinitions: editedMachineMetricDefs,
      hourlyCapacity: editedMachineHourlyCapacity ? parseInt(editedMachineHourlyCapacity, 10) : undefined,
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

  const handleSaveNewHat = async () => {
    if (!newHatName || !newHatCategory) {
        toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
        return;
    }
    await store.addHat({ name: newHatName, category: newHatCategory });
    setAddHatDialogOpen(false);
    setNewHatName("");
    setNewHatCategoryForNewHat("");
  };

  const handleSaveNewDepartment = async () => {
    if (!newDepartmentName || !newDepartmentHat) {
        toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
        return;
    }
    await store.addDepartment({ name: newDepartmentName, hat: newDepartmentHat, sortOrder: 999 });
    setAddDepartmentDialogOpen(false);
    setNewDepartmentName("");
    setNewDepartmentCategoryForNewDept("");
    setNewDepartmentHatForNewDept("");
  };

  const handleDeleteCategory = async (category: Category) => {
    const result = await store.deleteCategory(category.id);
    if (result.success) {
        toast({
            title: "Başarılı",
            description: `"${category.name}" kategorisi silindi.`,
        });
    } else {
        toast({
            title: "Hata",
            description: result.error,
            variant: "destructive",
        });
    }
  };

    const handleDeleteHat = async (hat: Hat) => {
        const result = await store.deleteHat(hat.id);
        if (result.success) {
            toast({
                title: "Başarılı",
                description: `"${hat.name}" hattı silindi.`,
            });
        } else {
            toast({
                title: "Hata",
                description: result.error,
                variant: "destructive",
            });
        }
    };
    
    const handleDeleteDepartment = async (department: Department) => {
        const result = await store.deleteDepartment(department.id);
        if (result.success) {
            toast({
                title: "Başarılı",
                description: `"${department.name}" bölümü silindi.`,
            });
        } else {
            toast({
                title: "Hata",
                description: result.error,
                variant: "destructive",
            });
        }
    };

    const handleOpenCopyDialog = (machine: Machine) => {
        setMachineToCopy(machine);
        setNewCopiedMachineName(`${machine.name} - Kopya`);
        setCopyDialogOpen(true);
    };

    const handleConfirmCopy = async () => {
        if (!machineToCopy || !newCopiedMachineName.trim()) {
            toast({ title: "Hata", description: "Lütfen yeni makine için bir ad girin.", variant: "destructive" });
            return;
        }
        if (newCopiedMachineName.trim().toLowerCase() === machineToCopy.name.toLowerCase()) {
            toast({ title: "Hata", description: "Yeni makine adı orijinalinden farklı olmalıdır.", variant: "destructive" });
            return;
        }

        const result = await store.copyMachine(machineToCopy.id, newCopiedMachineName.trim());
        
        if (result.success) {
            toast({ title: "Başarılı", description: `"${machineToCopy.name}" makinesi "${newCopiedMachineName.trim()}" olarak kopyalandı.` });
            setCopyDialogOpen(false);
            setMachineToCopy(null);
            setNewCopiedMachineName("");
        } else {
            toast({ title: "Hata", description: result.error, variant: "destructive" });
        }
    };
  
  const groupedMachines = React.useMemo(() => {
    const groups: { [key: string]: { [key: string]: { [key: string]: Machine[] } } } = {};
    
    store.categories.forEach(cat => {
        groups[cat.name] = {};
    });

    store.hats.forEach(hat => {
        if (groups[hat.category]) {
            if (!groups[hat.category][hat.name]) {
                groups[hat.category][hat.name] = {};
            }
        }
    });

    Object.values(orderedDepartments).flat().forEach(dep => {
        const hat = store.hats.find(h => h.name === dep.hat);
        if (hat && groups[hat.category]?.[hat.name]) {
             if (!groups[hat.category][hat.name][dep.name]) {
                groups[hat.category][hat.name][dep.name] = [];
            }
        }
    });

    store.machines.forEach(machine => {
        const machineDepartment = store.departments.find(d => d.name === machine.department);
        if (machineDepartment) {
            const machineHat = store.hats.find(h => h.name === machineDepartment.hat);
            if (machineHat && groups[machineHat.category]?.[machineHat.name]?.[machine.department]) {
                groups[machineHat.category][machineHat.name][machine.department].push(machine);
            }
        }
    });
    
    return groups;
  }, [store.machines, store.departments, store.hats, store.categories, orderedDepartments]);

  if (!store.dataLoaded.machines || !store.dataLoaded.departments || !store.dataLoaded.hats || !store.dataLoaded.categories || !store.currentUser) {
    return (
        <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  const sortedCategories = [...store.categories].sort((a,b) => a.name.localeCompare(b.name));

  return (
    <>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Makineler</h1>
            <p className="text-muted-foreground">
              Üretimdeki makineleri hiyerarşik olarak yönetin.
            </p>
          </div>
          <div className="flex gap-2">
            {isAdminOrManager && (
              <>
                <Dialog open={isAddCategoryDialogOpen} onOpenChange={setAddCategoryDialogOpen}>
                    <DialogTrigger asChild>
                        <Button variant="outline">Yeni Kategori Ekle</Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>Yeni Kategori Ekle</DialogTitle>
                        <DialogDescription>
                        Yeni bir ana kategori ekleyin (örn: 9mm, 5.56mm).
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="category-name" className="text-right">
                            Kategori Adı
                        </Label>
                        <Input id="category-name" value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} placeholder="örn: 7.62mm" className="col-span-3" />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="submit" onClick={handleSaveNewCategory}>Kaydet</Button>
                    </DialogFooter>
                    </DialogContent>
                </Dialog>

                <Dialog open={isAddHatDialogOpen} onOpenChange={setAddHatDialogOpen}>
                    <DialogTrigger asChild>
                        <Button variant="outline">Yeni Hat Ekle</Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>Yeni Hat Ekle</DialogTitle>
                        <DialogDescription>
                        Mevcut bir kategorinin altına yeni bir üretim hattı ekleyin.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="hat-category" className="text-right">
                                Kategori
                            </Label>
                            <Select value={newHatCategory} onValueChange={setNewHatCategoryForNewHat}>
                                <SelectTrigger className="col-span-3">
                                    <SelectValue placeholder="Kategori Seçin" />
                                </SelectTrigger>
                                <SelectContent>
                                    {store.categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="hat-name" className="text-right">
                            Hat Adı
                        </Label>
                        <Input id="hat-name" value={newHatName} onChange={(e) => setNewHatName(e.target.value)} placeholder="örn: Kovan Hattı" className="col-span-3" />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="submit" onClick={handleSaveNewHat}>Kaydet</Button>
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
                        Mevcut bir hattın altına yeni bir bölüm ekleyin.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="dept-category" className="text-right">
                                Kategori
                            </Label>
                            <Select value={newDepartmentCategoryForNewDept} onValueChange={(v) => {
                                setNewDepartmentCategoryForNewDept(v);
                                setNewDepartmentHatForNewDept("");
                            }}>
                                <SelectTrigger className="col-span-3">
                                    <SelectValue placeholder="Kategori Seçin" />
                                </SelectTrigger>
                                <SelectContent>
                                    {store.categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                         <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="dept-hat" className="text-right">
                                Hat
                            </Label>
                            <Select value={newDepartmentHat} onValueChange={setNewDepartmentHatForNewDept} disabled={!newDepartmentCategoryForNewDept}>
                                <SelectTrigger className="col-span-3">
                                    <SelectValue placeholder={newDepartmentCategoryForNewDept ? "Hat Seçin" : "Önce Kategori Seçin"} />
                                </SelectTrigger>
                                <SelectContent>
                                    {hatsForNewDepartment.map(hat => <SelectItem key={hat.id} value={hat.name}>{hat.name}</SelectItem>)}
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
                    <DialogContent className="sm:max-w-xl">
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
                            Kategori
                            </Label>
                            <Select value={newMachineCategory} onValueChange={(value) => {
                                setNewMachineCategory(value);
                                setNewMachineHat("");
                                setNewMachineDepartment("");
                            }}>
                                <SelectTrigger className="col-span-3">
                                    <SelectValue placeholder="Kategori Seçin" />
                                </SelectTrigger>
                                <SelectContent>
                                    {store.categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                         <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="hat" className="text-right">
                                Hat
                            </Label>
                            <Select value={newMachineHat} onValueChange={(value) => {
                                setNewMachineHat(value);
                                setNewMachineDepartment("");
                            }} disabled={!newMachineCategory}>
                                <SelectTrigger className="col-span-3">
                                    <SelectValue placeholder={newMachineCategory ? "Hat Seçin" : "Önce Kategori Seçin"} />
                                </SelectTrigger>
                                <SelectContent>
                                    {hatsForNewMachine.map(hat => <SelectItem key={hat.id} value={hat.name}>{hat.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                          <Label htmlFor="department" className="text-right">
                              Bölüm
                          </Label>
                          <Select value={newMachineDepartment} onValueChange={setNewMachineDepartment} disabled={!newMachineHat}>
                              <SelectTrigger className="col-span-3">
                                  <SelectValue placeholder={newMachineHat ? "Bölüm Seçin" : "Önce Hat Seçin"} />
                              </SelectTrigger>
                              <SelectContent>
                                  {departmentsForNewMachine.map(dep => <SelectItem key={dep.id} value={dep.name}>{dep.name}</SelectItem>)}
                              </SelectContent>
                          </Select>
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                          <Label htmlFor="capacity" className="text-right">
                              Saatlik Kapasite
                          </Label>
                          <Input id="capacity" type="number" value={newMachineHourlyCapacity} onChange={(e) => setNewMachineHourlyCapacity(e.target.value)} placeholder="örn: 1000" className="col-span-3" />
                        </div>
                        <MetricDefinitionsEditor definitions={newMachineMetricDefs} setDefinitions={setNewMachineMetricDefs} />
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
            {Object.entries(groupedMachines).sort(([a], [b]) => a.localeCompare(b)).map(([categoryName, hatList]) => (
                <AccordionItem value={categoryName} key={categoryName} className="border-none bg-card rounded-lg shadow-sm">
                    <div className="flex items-center gap-2">
                        <AccordionTrigger className="text-2xl font-bold p-4 hover:no-underline flex-grow text-left">
                            {categoryName.toUpperCase()}
                        </AccordionTrigger>
                         {isAdminOrManager && (
                          <div className="pr-4">
                              <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive h-8 w-8">
                                          <Trash2 className="h-4 w-4" />
                                          <span className="sr-only">{categoryName} Kategorisini Sil</span>
                                      </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                      <AlertDialogHeader>
                                          <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                                          <AlertDialogDescription>
                                            Bu eylem geri alınamaz. "{categoryName}" kategorisini kalıcı olarak silecektir. Bu kategoriye ait tüm boş hatlar ve bölümler de silinecektir. Eğer altında herhangi bir makine varsa, silme işlemi başarısız olacaktır.
                                          </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                          <AlertDialogCancel>İptal</AlertDialogCancel>
                                          <AlertDialogAction
                                              className={buttonVariants({ variant: "destructive" })}
                                              onClick={() => {
                                                  const category = store.categories.find(c => c.name === categoryName);
                                                  if(category) handleDeleteCategory(category);
                                              }}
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
                      {Object.keys(hatList).length > 0 ? (
                        <Accordion type="multiple" defaultValue={Object.keys(hatList)} className="w-full space-y-4">
                            {Object.entries(hatList).sort(([a], [b]) => a.localeCompare(b)).map(([hatName, departmentList]) => {
                                const hat = store.hats.find(h => h.name === hatName);
                                return (
                                <AccordionItem value={hatName} key={hatName} className="border rounded-md bg-muted/20">
                                    <div className="flex items-center">
                                        <AccordionTrigger className="px-6 py-4 text-xl font-semibold hover:no-underline flex-grow">
                                            {hatName}
                                        </AccordionTrigger>
                                        <div className="flex items-center pr-4 gap-2">
                                            {hasOrderChanged[hatName] && (
                                                <Button size="sm" onClick={() => handleSaveOrder(hatName)}>Sıralamayı Kaydet</Button>
                                            )}
                                            {isAdminOrManager && hat && (
                                                <AlertDialog>
                                                    <AlertDialogTrigger asChild>
                                                        <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive h-8 w-8">
                                                            <Trash2 className="h-4 w-4" />
                                                            <span className="sr-only">{hatName} Hattını Sil</span>
                                                        </Button>
                                                    </AlertDialogTrigger>
                                                    <AlertDialogContent>
                                                        <AlertDialogHeader>
                                                            <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                                                            <AlertDialogDescription>
                                                                Bu eylem geri alınamaz. "{hatName}" hattını kalıcı olarak silecektir. Bu hatta ait tüm boş bölümler de silinecektir. Eğer hat altında herhangi bir makine varsa, silme işlemi başarısız olacaktır.
                                                            </AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel>İptal</AlertDialogCancel>
                                                            <AlertDialogAction
                                                                className={buttonVariants({ variant: "destructive" })}
                                                                onClick={() => handleDeleteHat(hat)}
                                                            >
                                                                Sil
                                                            </AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            )}
                                        </div>
                                    </div>
                                    <AccordionContent className="px-4 pb-4 space-y-4 border-t bg-card">
                                        {(orderedDepartments[hatName] || []).map((department, index) => {
                                            const machineList = groupedMachines[categoryName]?.[hatName]?.[department.name] || [];
                                            return (
                                                <AccordionItem value={department.name} key={department.id} className="border rounded-md">
                                                    <div className="flex items-center">
                                                    <AccordionTrigger className="px-6 py-4 text-lg font-semibold hover:no-underline flex-grow">
                                                        <div className="flex items-center gap-3">
                                                        {department.name} <Badge variant="secondary">{machineList.length}</Badge>
                                                        </div>
                                                    </AccordionTrigger>
                                                    <div className="flex items-center gap-1 pr-2">
                                                        <Button variant="ghost" size="icon" onClick={() => handleMoveDepartment(hatName, index, 'up')} disabled={index === 0}>
                                                            <ArrowUp className="h-4 w-4" />
                                                        </Button>
                                                        <Button variant="ghost" size="icon" onClick={() => handleMoveDepartment(hatName, index, 'down')} disabled={index === (orderedDepartments[hatName] || []).length - 1}>
                                                            <ArrowDown className="h-4 w-4" />
                                                        </Button>
                                                        {isAdminOrManager && (
                                                            <AlertDialog>
                                                                <AlertDialogTrigger asChild>
                                                                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive h-8 w-8">
                                                                        <Trash2 className="h-4 w-4" />
                                                                        <span className="sr-only">{department.name} Bölümünü Sil</span>
                                                                    </Button>
                                                                </AlertDialogTrigger>
                                                                <AlertDialogContent>
                                                                    <AlertDialogHeader>
                                                                        <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                                                                        <AlertDialogDescription>
                                                                            Bu eylem geri alınamaz. "{department.name}" bölümünü kalıcı olarak silecektir. Bu işlem yalnızca bölüme atanmış makine yoksa gerçekleştirilebilir.
                                                                        </AlertDialogDescription>
                                                                    </AlertDialogHeader>
                                                                    <AlertDialogFooter>
                                                                        <AlertDialogCancel>İptal</AlertDialogCancel>
                                                                        <AlertDialogAction
                                                                            className={buttonVariants({ variant: "destructive" })}
                                                                            onClick={() => handleDeleteDepartment(department)}
                                                                        >
                                                                            Sil
                                                                        </AlertDialogAction>
                                                                    </AlertDialogFooter>
                                                                </AlertDialogContent>
                                                            </AlertDialog>
                                                        )}
                                                    </div>
                                                    </div>
                                                    <AccordionContent className="px-0 pb-0 border-t">
                                                    {machineList.length > 0 ? (
                                                        <Table>
                                                            <TableHeader>
                                                            <TableRow>
                                                                <TableHead className="pl-6">Makine Adı</TableHead>
                                                                <TableHead>Durum</TableHead>
                                                                <TableHead className="pr-6 text-right">Eylemler</TableHead>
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
                                                                <TableCell className="text-right pr-6">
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
                                                                            <DropdownMenuItem onSelect={() => handleOpenCopyDialog(machine)}>Kopyala</DropdownMenuItem>
                                                                            <DropdownMenuItem onSelect={() => handleOpenDeleteDialog(machine.id)} className="text-destructive focus:bg-destructive/90 focus:text-destructive-foreground">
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
                                                        ) : (
                                                            <div className="px-6 py-4 text-sm text-center text-muted-foreground">
                                                                Bu bölümde henüz makine eklenmedi.
                                                            </div>
                                                        )}
                                                    </AccordionContent>
                                                </AccordionItem>
                                            )
                                        })}
                                    </AccordionContent>
                                </AccordionItem>
                            )})}
                        </Accordion>
                      ) : (
                         <div className="px-2 py-4 text-sm text-center text-muted-foreground">
                            Bu kategoriye henüz hat eklenmedi.
                        </div>
                      )}
                  </AccordionContent>
                </AccordionItem>
            ))}
        </Accordion>
      </div>

      <Dialog open={isEditMachineDialogOpen} onOpenChange={setEditMachineDialogOpen}>
        <DialogContent className="sm:max-w-xl">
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
                        Kategori
                    </Label>
                    <Select value={editedMachineCategory} onValueChange={(value) => {
                        setEditedMachineCategory(value);
                        setEditedMachineHat("");
                        setEditedMachineDepartment("");
                    }}>
                        <SelectTrigger className="col-span-3">
                            <SelectValue placeholder="Kategori Seçin" />
                        </SelectTrigger>
                        <SelectContent>
                            {store.categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="edit-hat" className="text-right">
                        Hat
                    </Label>
                    <Select value={editedMachineHat} onValueChange={(value) => {
                        setEditedMachineHat(value);
                        setEditedMachineDepartment("");
                    }} disabled={!editedMachineCategory}>
                        <SelectTrigger className="col-span-3">
                            <SelectValue placeholder={editedMachineCategory ? "Hat Seçin" : "Önce Kategori Seçin"} />
                        </SelectTrigger>
                        <SelectContent>
                            {hatsForEditedMachine.map(hat => <SelectItem key={hat.id} value={hat.name}>{hat.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="edit-department" className="text-right">
                        Bölüm
                    </Label>
                    <Select value={editedMachineDepartment} onValueChange={setEditedMachineDepartment} disabled={!editedMachineHat}>
                        <SelectTrigger className="col-span-3">
                            <SelectValue placeholder={editedMachineHat ? "Bölüm Seçin" : "Önce Hat Seçin"} />
                        </SelectTrigger>
                        <SelectContent>
                            {departmentsForEditedMachine.map(dep => <SelectItem key={dep.id} value={dep.name}>{dep.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                 <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="edit-capacity" className="text-right">
                        Saatlik Kapasite
                    </Label>
                    <Input id="edit-capacity" type="number" value={editedMachineHourlyCapacity} onChange={(e) => setEditedMachineHourlyCapacity(e.target.value)} placeholder="örn: 1000" className="col-span-3" />
                </div>
                <MetricDefinitionsEditor definitions={editedMachineMetricDefs} setDefinitions={setEditedMachineMetricDefs} />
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

      <Dialog open={isCopyDialogOpen} onOpenChange={setCopyDialogOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Makineyi Kopyala</DialogTitle>
                <DialogDescription>
                    "{machineToCopy?.name}" makinesinin bir kopyasını oluşturuyorsunuz. Yeni makine için benzersiz bir ad girin.
                </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="copy-name" className="text-right">
                        Yeni Makine Adı
                    </Label>
                    <Input
                        id="copy-name"
                        value={newCopiedMachineName}
                        onChange={(e) => setNewCopiedMachineName(e.target.value)}
                        className="col-span-3"
                    />
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                    <Label className="text-right">Kopyalanan Bölüm</Label>
                    <Input value={machineToCopy?.department || ''} disabled className="col-span-3" />
                </div>
                 <p className="text-xs text-muted-foreground col-span-full text-center">
                    Tüm metrik tanımları ve saatlik kapasite bilgisi de kopyalanacaktır.
                </p>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setCopyDialogOpen(false)}>İptal</Button>
                <Button onClick={handleConfirmCopy}>Kopyayı Oluştur</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
