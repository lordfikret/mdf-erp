

"use client"

import * as React from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { MoreHorizontal, PlusCircle, Trash2, GripVertical, X, Loader2, ArrowDown, ArrowUp, Upload, Trash, Users } from "lucide-react"
import { useStore, type Machine, type Department, type Category, type Hat, type MetricDefinition, type User } from "@/lib/store"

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
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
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
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import { Textarea } from "@/components/ui/textarea"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Checkbox } from "@/components/ui/checkbox"
import { isBQualityMetric } from "@/lib/machine-metric-contract"


const MetricDefinitionsEditor = ({ definitions, setDefinitions }: { definitions: MetricDefinition[], setDefinitions: React.Dispatch<React.SetStateAction<MetricDefinition[]>> }) => {
    
    const handleAddDefinition = () => {
        setDefinitions([...definitions, { id: crypto.randomUUID(), name: '', type: 'number', role: 'info', options: [], required: false, unitMultiplier: 1 }]);
    };

    const handleRemoveDefinition = (index: number) => {
        setDefinitions(definitions.filter((_, i) => i !== index));
    };

    const handleDefinitionChange = <K extends keyof MetricDefinition>(index: number, field: K, value: MetricDefinition[K]) => {
        const newDefinitions = [...definitions];
        newDefinitions[index] = { ...newDefinitions[index], [field]: value };
        setDefinitions(newDefinitions);
    };

    const handleMoveDefinition = (index: number, direction: 'up' | 'down') => {
        const newDefinitions = [...definitions];
        const newIndex = direction === 'up' ? index - 1 : index + 1;
        if (newIndex < 0 || newIndex >= newDefinitions.length) return;
        [newDefinitions[index], newDefinitions[newIndex]] = [newDefinitions[newIndex], newDefinitions[index]];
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
                    <div key={index} className="flex items-start gap-2 p-2 border rounded-md bg-background">
                       <div className="flex flex-col items-center">
                           <Button variant="ghost" size="icon" className="h-5 w-5" onClick={() => handleMoveDefinition(index, 'up')} disabled={index === 0}>
                               <ArrowUp className="h-3 w-3" />
                           </Button>
                           <GripVertical className="h-5 w-5 text-muted-foreground cursor-grab" />
                           <Button variant="ghost" size="icon" className="h-5 w-5" onClick={() => handleMoveDefinition(index, 'down')} disabled={index === definitions.length - 1}>
                               <ArrowDown className="h-3 w-3" />
                           </Button>
                       </div>
                       <div className="flex-grow space-y-2">
                            <div className="flex items-center gap-2">
                                <Input 
                                   value={def.name} 
                                   onChange={(e) => handleDefinitionChange(index, 'name', e.target.value)} 
                                   placeholder="Metrik Adı (örn: Üretilen Adet)"
                                   className="flex-grow"
                                />
                                {isBQualityMetric(def.name) && def.name !== 'B Kalite' && <Badge variant="secondary">B Kalite</Badge>}
                                <Select value={def.type} onValueChange={(v) => handleDefinitionChange(index, 'type', v as MetricDefinition['type'])}>
                                    <SelectTrigger className="w-[120px]">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="number">Sayı</SelectItem>
                                        <SelectItem value="text">Metin</SelectItem>
                                        <SelectItem value="textarea">Açıklama</SelectItem>
                                        <SelectItem value="select">Seçenek</SelectItem>
                                        <SelectItem value="capsule_lot">Kapsül Lot</SelectItem>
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
                                 <div className="flex items-center space-x-2">
                                    <Checkbox 
                                        id={`required-${index}`} 
                                        checked={def.required}
                                        onCheckedChange={(checked) => handleDefinitionChange(index, 'required', !!checked)}
                                    />
                                    <Label htmlFor={`required-${index}`} className="text-sm font-normal">Zorunlu</Label>
                                </div>
                                <Button variant="ghost" size="icon" onClick={() => handleRemoveDefinition(index)}>
                                    <X className="h-4 w-4" />
                                </Button>
                            </div>
                            {def.type === 'select' && (
                                <div className="pl-2">
                                    <Label className="text-xs text-muted-foreground">Seçenekler (virgülle ayırın)</Label>
                                    <Input
                                        value={(def.options || []).join(', ')}
                                        onChange={(e) => handleDefinitionChange(index, 'options', e.target.value.split(',').map(s => s.trim()))}
                                        placeholder="örn: 9mm, 5.56mm, 7.62mm"
                                        className="mt-1 h-8"
                                    />
                                </div>
                            )}
                            <div className="pl-2">
                                <Label className="text-xs text-muted-foreground">Birim Çarpanı</Label>
                                <Input
                                    type="number"
                                    value={def.unitMultiplier || ''}
                                    onChange={(e) => handleDefinitionChange(index, 'unitMultiplier', e.target.value ? parseInt(e.target.value, 10) : undefined)}
                                    placeholder="örn: 1000 (1 tepsi = 1000 adet)"
                                    className="mt-1 h-8"
                                />
                            </div>
                       </div>
                    </div>
                ))}
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handleAddDefinition}>Metrik Ekle</Button>
             <p className="text-xs text-muted-foreground">
                Üretim toplamında Toplam alanı varsa o, yoksa Birincil Üretim alanları kullanılır. İkincil Üretim ayrıca gösterilir; üretime tekrar eklenmez. Paketlemede B Kalite, hurdadan ayrı değerlendirilir. Birim Çarpanı, doğrudan üretim girişindeki sayıyı bu değerle çarparak kaydeder; dolum tablosunda gerçek adet girilir.
             </p>
        </div>
    );
};


export default function MachinesPage() {
  const router = useRouter();
  const store = useStore();
  const { toast } = useToast();

  React.useEffect(() => {
    void store.fetchMachines();
    void store.fetchDepartments();
    void store.fetchHats();
    void store.fetchCategories();
    void store.fetchUsers();
  }, [store.fetchMachines, store.fetchDepartments, store.fetchHats, store.fetchCategories, store.fetchUsers]);
  
  // Local state for ordering
  const [orderedCategories, setOrderedCategories] = React.useState<Category[]>([]);
  const [orderedHats, setOrderedHats] = React.useState<Record<string, Hat[]>>({});
  const [orderedDepartments, setOrderedDepartments] = React.useState<Record<string, Department[]>>({});
  const [orderedMachines, setOrderedMachines] = React.useState<Record<string, Machine[]>>({});

  const [hasCategoryOrderChanged, setHasCategoryOrderChanged] = React.useState(false);
  const [hasHatOrderChanged, setHasHatOrderChanged] = React.useState<Record<string, boolean>>({});
  const [hasDepartmentOrderChanged, setHasDepartmentOrderChanged] = React.useState<Record<string, boolean>>({});
  const [hasMachineOrderChanged, setHasMachineOrderChanged] = React.useState<Record<string, boolean>>({});


  React.useEffect(() => {
    if (store.categories.length > 0) setOrderedCategories(store.categories.sort((a,b) => a.sortOrder - b.sortOrder));
    if (store.hats.length > 0) {
        const grouped = store.categories.reduce((acc, cat) => {
            acc[cat.name] = store.hats.filter(h => h.category === cat.name).sort((a,b) => a.sortOrder - b.sortOrder);
            return acc;
        }, {} as Record<string, Hat[]>);
        setOrderedHats(grouped);
    }
    if (store.departments.length > 0) {
      const grouped = store.hats.reduce((acc, hat) => {
        acc[hat.name] = store.departments.filter(d => d.hat === hat.name).sort((a,b) => a.sortOrder - b.sortOrder);
        return acc;
      }, {} as Record<string, Department[]>);
      setOrderedDepartments(grouped);
    }
    if (store.machines.length > 0) {
        const grouped = store.departments.reduce((acc, dept) => {
            acc[dept.name] = store.machines.filter(m => m.department === dept.name).sort((a,b) => (a.sortOrder || 0) - (b.sortOrder || 0));
            return acc;
        }, {} as Record<string, Machine[]>);
        setOrderedMachines(grouped);
    }
  }, [store.categories, store.hats, store.departments, store.machines]);

  const handleMoveItem = (
      list: any[], 
      setList: (newList: any[]) => void, 
      index: number, 
      direction: 'up' | 'down', 
      setChanged: (val: boolean) => void
    ) => {
    const newList = [...list];
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= newList.length) return;
    [newList[index], newList[newIndex]] = [newList[newIndex], newList[index]];
    setList(newList);
    setChanged(true);
  };
  
  const handleMoveGroupedItem = (
    groupedList: Record<string, any[]>,
    setGroupedList: (newGroupedList: Record<string, any[]>) => void,
    groupKey: string,
    index: number,
    direction: 'up' | 'down',
    setChanged: (key: string, val: boolean) => void
  ) => {
    const list = groupedList[groupKey] || [];
    const newList = [...list];
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= newList.length) return;
    [newList[index], newList[newIndex]] = [newList[newIndex], newList[index]];
    setGroupedList({ ...groupedList, [groupKey]: newList });
    setChanged(groupKey, true);
  }

  const handleSaveOrder = async (type: 'category' | 'hat' | 'department' | 'machine', key?: string) => {
    let toastMessage = "";
    switch(type) {
        case 'category':
            await store.updateCategoryOrder(orderedCategories);
            setHasCategoryOrderChanged(false);
            toastMessage = "Kategori sıralaması güncellendi.";
            break;
        case 'hat':
            if (key) {
                await store.updateHatOrder(orderedHats[key]);
                setHasHatOrderChanged(prev => ({...prev, [key]: false}));
                toastMessage = `"${key}" kategorisindeki hatların sıralaması güncellendi.`;
            }
            break;
        case 'department':
             if (key) {
                await store.updateDepartmentOrder(orderedDepartments[key]);
                setHasDepartmentOrderChanged(prev => ({...prev, [key]: false}));
                toastMessage = `"${key}" hattındaki bölümlerin sıralaması güncellendi.`;
            }
            break;
        case 'machine':
            if(key) {
                await store.updateMachineOrder(orderedMachines[key]);
                setHasMachineOrderChanged(prev => ({...prev, [key]: false}));
                toastMessage = `"${key}" bölümündeki makinelerin sıralaması güncellendi.`;
            }
            break;
    }
    toast({ title: "Başarılı", description: toastMessage });
  };
  
  const handleResponsibilityChange = async (type: 'category' | 'hat' | 'department' | 'machine', id: string, userId: string) => {
      let itemName = '';
      try {
        switch(type) {
            case 'category':
                await store.updateCategory(id, { responsibleUserId: userId });
                itemName = store.categories.find(c => c.id === id)?.name || '';
                break;
            case 'hat':
                await store.updateHat(id, { responsibleUserId: userId });
                itemName = store.hats.find(h => h.id === id)?.name || '';
                break;
            case 'department':
                await store.updateDepartment(id, { responsibleUserId: userId });
                itemName = store.departments.find(d => d.id === id)?.name || '';
                break;
            case 'machine':
                // This case is now handled by handleMachineResponsibilityChange
                return;
        }
        toast({ title: "Atama Başarılı", description: `"${itemName}" için sorumlu personel güncellendi.` });
      } catch (error) {
        toast({ title: "Hata", description: "Sorumlu personel güncellenirken bir hata oluştu.", variant: "destructive" });
      }
  };

  const handleMachineResponsibilityChange = async (machineId: string, userIds: string[]) => {
      try {
          await store.updateMachine(machineId, { responsibleUserIds: userIds });
          const machineName = store.machines.find(m => m.id === machineId)?.name || '';
          toast({ title: "Atama Başarılı", description: `"${machineName}" için sorumlu operatörler güncellendi.` });
      } catch (error) {
          toast({ title: "Hata", description: "Sorumlu operatörler güncellenirken bir hata oluştu.", variant: "destructive" });
      }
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
  const [newMachineWorkingHours, setNewMachineWorkingHours] = React.useState("16");
  const [newMachineImageUrl, setNewMachineImageUrl] = React.useState("");

  // Edit Machine Dialog State
  const [isEditMachineDialogOpen, setEditMachineDialogOpen] = React.useState(false);
  const [editingMachine, setEditingMachine] = React.useState<Machine | null>(null);
  const [editedMachineName, setEditedMachineName] = React.useState("");
  const [editedMachineCategory, setEditedMachineCategory] = React.useState("");
  const [editedMachineHat, setEditedMachineHat] = React.useState("");
  const [editedMachineDepartment, setEditedMachineDepartment] = React.useState("");
  const [editedMachineMetricDefs, setEditedMachineMetricDefs] = React.useState<MetricDefinition[]>([]);
  const [isSavingMachine, setIsSavingMachine] = React.useState(false);
  const machineSaveLock = React.useRef(false);
  const [editedMachineHourlyCapacity, setEditedMachineHourlyCapacity] = React.useState("");
  const [editedMachineWorkingHours, setEditedMachineWorkingHours] = React.useState("16");
  const [editedMachineImageUrl, setEditedMachineImageUrl] = React.useState("");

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

  const handleSaveNewMachine = () => {
    if (!newMachineName || !newMachineDepartment || newMachineMetricDefs.length === 0) {
        toast({ title: "Hata", description: "Lütfen makine adı, bölüm ve en az bir metrik tanımı girin.", variant: "destructive" });
        return;
    }
    if (newMachineMetricDefs.some(def => !def.name)) {
        toast({ title: "Hata", description: "Lütfen tüm metrik tanımlarına bir ad verin.", variant: "destructive" });
        return;
    }

    store.addMachine({
        name: newMachineName,
        department: newMachineDepartment,
        metricDefinitions: newMachineMetricDefs,
        hourlyCapacity: newMachineHourlyCapacity ? parseInt(newMachineHourlyCapacity, 10) : undefined,
        workingHoursPerDay: newMachineWorkingHours ? parseInt(newMachineWorkingHours, 10) as 8 | 16 | 24 : 16,
        imageUrl: newMachineImageUrl || undefined,
        sortOrder: 999
    });
    
    setAddMachineDialogOpen(false);
    setNewMachineName("");
    setNewMachineCategory("");
    setNewMachineHat("");
    setNewMachineDepartment("");
    setNewMachineMetricDefs([]);
    setNewMachineHourlyCapacity("");
    setNewMachineWorkingHours("16");
    setNewMachineImageUrl("");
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
    setEditedMachineMetricDefs((machine.metricDefinitions || []).map(metric => ({ ...metric })));
    setEditedMachineHourlyCapacity(String(machine.hourlyCapacity || ""));
    setEditedMachineWorkingHours(String(machine.workingHoursPerDay || "16"));
    setEditedMachineImageUrl(machine.imageUrl || "");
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
    
    if (machineSaveLock.current) return;
    machineSaveLock.current = true; setIsSavingMachine(true);
    try {
    await store.updateMachine(editingMachine.id!, {
      department: editedMachineDepartment,
      metricDefinitions: editedMachineMetricDefs,
      metricSchemaRevision: editingMachine.metricSchemaRevision || 0,
      hourlyCapacity: editedMachineHourlyCapacity ? parseInt(editedMachineHourlyCapacity, 10) : undefined,
      workingHoursPerDay: editedMachineWorkingHours ? parseInt(editedMachineWorkingHours, 10) as 8 | 16 | 24 : 16,
      imageUrl: editedMachineImageUrl || undefined,
    });

    setEditMachineDialogOpen(false);
    setEditingMachine(null);
    toast({ title: 'Makine ve bağlı tablo metrikleri güncellendi' });
    } catch (error) { toast({ title: 'Makine kaydedilemedi', description: error instanceof Error ? error.message : 'Metrik eşleştirmelerini kontrol edin.', variant: 'destructive' }); }
    finally { machineSaveLock.current = false; setIsSavingMachine(false); }
  };

  const handleDelete = async (type: 'category' | 'hat' | 'department' | 'machine', data: any) => {
    let result: { success: boolean; error?: string } | undefined;
    
    switch (type) {
      case 'category':
        result = await store.deleteCategory(data.id);
        break;
      case 'hat':
        result = await store.deleteHat(data.id);
        break;
      case 'department':
        result = await store.deleteDepartment(data.id);
        break;
      case 'machine':
        result = await store.deleteMachine(data.id);
        break;
    }

    if (result && result.success) {
      toast({ title: "Başarılı", description: `"${data.name}" başarıyla silindi.` });
    } else if (result) {
      toast({ title: "Hata", description: result.error, variant: "destructive" });
    }
  };
  
  const handleReportMalfunction = () => {
    router.push('/maintenance');
  }

  const handleSaveNewCategory = async () => {
    if (!newCategoryName) {
        toast({ title: "Hata", description: "Lütfen başlık adını girin.", variant: "destructive" });
        return;
    }
    await store.addCategory({ name: newCategoryName, sortOrder: 999 });
    setAddCategoryDialogOpen(false);
    setNewCategoryName("");
  };

  const handleSaveNewHat = async () => {
    if (!newHatName || !newHatCategory) {
        toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
        return;
    }
    await store.addHat({ name: newHatName, category: newHatCategory, sortOrder: 999 });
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

  const allDataLoaded = store.dataLoaded.machines
    && store.dataLoaded.departments
    && store.dataLoaded.hats
    && store.dataLoaded.categories
    && store.dataLoaded.users
    && store.currentUser;

  if (!allDataLoaded) {
    return (
        <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Makineler & Sorumlular</h1>
            <p className="text-muted-foreground">
              Fabrika hiyerarşisini yönetin ve her seviye için sorumlu personel atayın.
            </p>
          </div>
          <div className="flex gap-2">
            {isAdminOrManager && (
              <>
                <Button variant="outline" onClick={() => setAddCategoryDialogOpen(true)}>Yeni Kategori</Button>
                <Button variant="outline" onClick={() => setAddHatDialogOpen(true)}>Yeni Hat</Button>
                <Button variant="outline" onClick={() => setAddDepartmentDialogOpen(true)}>Yeni Bölüm</Button>
                <Button onClick={() => setAddMachineDialogOpen(true)}>
                    <PlusCircle className="h-4 w-4 mr-2" />
                    Yeni Makine
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="space-y-2">
            {hasCategoryOrderChanged && (
                <Card className="p-2 bg-yellow-100 dark:bg-yellow-900/30">
                    <div className="flex items-center justify-between">
                        <p className="text-sm font-medium">Kategori sıralamasını kaydetmediniz.</p>
                        <Button size="sm" onClick={() => handleSaveOrder('category')}>Sıralamayı Kaydet</Button>
                    </div>
                </Card>
            )}
            {orderedCategories.map((category, index) => (
                <Accordion type="multiple" defaultValue={orderedCategories.map(c => c.name)} key={category.id} className="w-full bg-card rounded-lg shadow-sm border">
                    <AccordionItem value={category.name} className="border-none">
                        <div className="flex items-center gap-2 p-4">
                            <AccordionTrigger className="text-2xl font-bold p-0 hover:no-underline flex-grow text-left">
                                {category.name.toUpperCase()}
                            </AccordionTrigger>
                             <div className="flex items-center gap-2">
                                <Label htmlFor={`sorumlu-cat-${category.id}`} className="text-sm text-muted-foreground">Sorumlu:</Label>
                                <Select
                                    defaultValue={category.responsibleUserId}
                                    onValueChange={(userId) => handleResponsibilityChange('category', category.id, userId)}
                                >
                                    <SelectTrigger className="w-[180px]">
                                        <SelectValue placeholder="Personel Seç" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {store.users.map(user => <SelectItem key={user.id} value={user.id}>{user.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="flex items-center gap-1">
                                <Button variant="ghost" size="icon" onClick={() => handleMoveItem(orderedCategories, setOrderedCategories, index, 'up', setHasCategoryOrderChanged)} disabled={index === 0}>
                                    <ArrowUp className="h-4 w-4" />
                                </Button>
                                <Button variant="ghost" size="icon" onClick={() => handleMoveItem(orderedCategories, setOrderedCategories, index, 'down', setHasCategoryOrderChanged)} disabled={index === orderedCategories.length - 1}>
                                    <ArrowDown className="h-4 w-4" />
                                </Button>
                                {isAdminOrManager && (
                                <div className="pr-2">
                                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive h-8 w-8" onClick={() => handleDelete('category', category)}>
                                        <Trash2 className="h-4 w-4" />
                                        <span className="sr-only">{category.name} Kategorisini Sil</span>
                                    </Button>
                                </div>
                                )}
                            </div>
                        </div>
                        <AccordionContent className="pt-0 pb-4 px-4 space-y-4">
                            {hasHatOrderChanged[category.name] && (
                                 <Card className="p-2 bg-yellow-100 dark:bg-yellow-900/30">
                                    <div className="flex items-center justify-between">
                                        <p className="text-sm font-medium">"{category.name}" kategorisindeki hatların sıralamasını kaydetmediniz.</p>
                                        <Button size="sm" onClick={() => handleSaveOrder('hat', category.name)}>Sıralamayı Kaydet</Button>
                                    </div>
                                </Card>
                            )}
                            {(orderedHats[category.name] || []).map((hat, hatIndex) => (
                                <Accordion type="multiple" defaultValue={(orderedHats[category.name] || []).map(h => h.name)} key={hat.id} className="w-full border rounded-md bg-muted/20">
                                    <AccordionItem value={hat.name} className="border-b-0">
                                        <div className="flex items-center p-2">
                                            <AccordionTrigger className="px-4 py-2 text-xl font-semibold hover:no-underline flex-grow">
                                                {hat.name}
                                            </AccordionTrigger>
                                            <div className="flex items-center gap-2">
                                                <Label htmlFor={`sorumlu-hat-${hat.id}`} className="text-sm text-muted-foreground">Sorumlu:</Label>
                                                <Select
                                                    defaultValue={hat.responsibleUserId}
                                                     onValueChange={(userId) => handleResponsibilityChange('hat', hat.id, userId)}
                                                >
                                                    <SelectTrigger className="w-[180px]">
                                                        <SelectValue placeholder="Personel Seç" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {store.users.map(user => <SelectItem key={user.id} value={user.id}>{user.name}</SelectItem>)}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="flex items-center pr-4 gap-1 ml-4">
                                                <Button variant="ghost" size="icon" onClick={() => handleMoveGroupedItem(orderedHats, setOrderedHats, category.name, hatIndex, 'up', (k,v) => setHasHatOrderChanged(prev=>({...prev, [k]:v})))} disabled={hatIndex === 0}>
                                                    <ArrowUp className="h-4 w-4" />
                                                </Button>
                                                <Button variant="ghost" size="icon" onClick={() => handleMoveGroupedItem(orderedHats, setOrderedHats, category.name, hatIndex, 'down', (k,v) => setHasHatOrderChanged(prev=>({...prev, [k]:v})))} disabled={hatIndex === (orderedHats[category.name] || []).length - 1}>
                                                    <ArrowDown className="h-4 w-4" />
                                                </Button>
                                                {isAdminOrManager && (
                                                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive h-8 w-8" onClick={() => handleDelete('hat', hat)}>
                                                        <Trash2 className="h-4 w-4" />
                                                        <span className="sr-only">{hat.name} Hattını Sil</span>
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                        <AccordionContent className="px-4 pb-4 space-y-4 border-t bg-card">
                                             {hasDepartmentOrderChanged[hat.name] && (
                                                <Card className="p-2 bg-yellow-100 dark:bg-yellow-900/30">
                                                    <div className="flex items-center justify-between">
                                                        <p className="text-sm font-medium">"{hat.name}" hattındaki bölüm sıralamasını kaydetmediniz.</p>
                                                        <Button size="sm" onClick={() => handleSaveOrder('department', hat.name)}>Sıralamayı Kaydet</Button>
                                                    </div>
                                                </Card>
                                            )}
                                            {(orderedDepartments[hat.name] || []).map((department, deptIndex) => (
                                                <Accordion type="multiple" defaultValue={(orderedDepartments[hat.name] || []).map(d => d.name)} key={department.id}>
                                                    <AccordionItem value={department.name} className="border rounded-md">
                                                        <div className="flex items-center p-2">
                                                        <AccordionTrigger className="px-4 py-2 text-lg font-semibold hover:no-underline flex-grow">
                                                            <div className="flex items-center gap-3">
                                                            {department.name} <Badge variant="secondary">{(orderedMachines[department.name] || []).length}</Badge>
                                                            </div>
                                                        </AccordionTrigger>
                                                        <div className="flex items-center gap-2">
                                                            <Label htmlFor={`sorumlu-dept-${department.id}`} className="text-sm text-muted-foreground">Sorumlu:</Label>
                                                            <Select
                                                                defaultValue={department.responsibleUserId}
                                                                onValueChange={(userId) => handleResponsibilityChange('department', department.id, userId)}
                                                            >
                                                                <SelectTrigger className="w-[180px]">
                                                                    <SelectValue placeholder="Personel Seç" />
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    {store.users.map(user => <SelectItem key={user.id} value={user.id}>{user.name}</SelectItem>)}
                                                                </SelectContent>
                                                            </Select>
                                                        </div>
                                                        <div className="flex items-center gap-1 pr-2 ml-4">
                                                            <Button variant="ghost" size="icon" onClick={() => handleMoveGroupedItem(orderedDepartments, setOrderedDepartments, hat.name, deptIndex, 'up', (k,v)=>setHasDepartmentOrderChanged(prev=>({...prev,[k]:v})))} disabled={deptIndex === 0}>
                                                                <ArrowUp className="h-4 w-4" />
                                                            </Button>
                                                            <Button variant="ghost" size="icon" onClick={() => handleMoveGroupedItem(orderedDepartments, setOrderedDepartments, hat.name, deptIndex, 'down', (k,v)=>setHasDepartmentOrderChanged(prev=>({...prev,[k]:v})))} disabled={deptIndex === (orderedDepartments[hat.name] || []).length - 1}>
                                                                <ArrowDown className="h-4 w-4" />
                                                            </Button>
                                                            {isAdminOrManager && (
                                                                <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive h-8 w-8" onClick={() => handleDelete('department', department)}>
                                                                    <Trash2 className="h-4 w-4" />
                                                                    <span className="sr-only">{department.name} Bölümünü Sil</span>
                                                                </Button>
                                                            )}
                                                        </div>
                                                        </div>
                                                        <AccordionContent className="px-0 pb-0 border-t">
                                                            {hasMachineOrderChanged[department.name] && (
                                                                <div className="p-2 bg-yellow-100 dark:bg-yellow-900/30 border-b">
                                                                    <div className="flex items-center justify-between">
                                                                        <p className="text-sm font-medium">"{department.name}" bölümündeki makine sıralamasını kaydetmediniz.</p>
                                                                        <Button size="sm" onClick={() => handleSaveOrder('machine', department.name)}>Sıralamayı Kaydet</Button>
                                                                    </div>
                                                                </div>
                                                            )}
                                                            {(orderedMachines[department.name] || []).length > 0 ? (
                                                            <Table>
                                                                <TableHeader>
                                                                <TableRow>
                                                                    <TableHead className="pl-6 w-[80px]">Sıra</TableHead>
                                                                    <TableHead>Makine Adı</TableHead>
                                                                    <TableHead>Sorumlu Operatörler</TableHead>
                                                                    <TableHead>Çalışma Süresi</TableHead>
                                                                    <TableHead>Durum</TableHead>
                                                                    <TableHead className="pr-6 text-right">Eylemler</TableHead>
                                                                </TableRow>
                                                                </TableHeader>
                                                                <TableBody>
                                                                {(orderedMachines[department.name] || []).map((machine, machineIndex) => (
                                                                    <TableRow key={machine.id}>
                                                                    <TableCell className="pl-6">
                                                                        <div className="flex items-center gap-1">
                                                                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleMoveGroupedItem(orderedMachines, setOrderedMachines, department.name, machineIndex, 'up', (k,v)=>setHasMachineOrderChanged(prev=>({...prev,[k]:v})))} disabled={machineIndex === 0}>
                                                                                <ArrowUp className="h-3 w-3" />
                                                                            </Button>
                                                                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleMoveGroupedItem(orderedMachines, setOrderedMachines, department.name, machineIndex, 'down', (k,v)=>setHasMachineOrderChanged(prev=>({...prev,[k]:v})))} disabled={machineIndex === (orderedMachines[department.name] || []).length - 1}>
                                                                                <ArrowDown className="h-3 w-3" />
                                                                            </Button>
                                                                        </div>
                                                                    </TableCell>
                                                                    <TableCell className="font-medium">{machine.name}</TableCell>
                                                                    <TableCell>
                                                                        <DropdownMenu>
                                                                            <DropdownMenuTrigger asChild>
                                                                                <Button variant="outline" className="w-[180px]">
                                                                                    <Users className="mr-2 h-4 w-4" />
                                                                                    {machine.responsibleUserIds?.length || 0} Operatör Seçili
                                                                                </Button>
                                                                            </DropdownMenuTrigger>
                                                                            <DropdownMenuContent className="w-56">
                                                                                <DropdownMenuLabel>Operatör Ata</DropdownMenuLabel>
                                                                                <DropdownMenuSeparator />
                                                                                <ScrollArea className="h-48">
                                                                                    {store.users.map(user => (
                                                                                        <DropdownMenuCheckboxItem
                                                                                            key={user.id}
                                                                                            checked={machine.responsibleUserIds?.includes(user.id)}
                                                                                            onCheckedChange={(checked) => {
                                                                                                const currentIds = machine.responsibleUserIds || [];
                                                                                                const newIds = checked
                                                                                                    ? [...currentIds, user.id]
                                                                                                    : currentIds.filter(id => id !== user.id);
                                                                                                handleMachineResponsibilityChange(machine.id, newIds);
                                                                                            }}
                                                                                        >
                                                                                            {user.name}
                                                                                        </DropdownMenuCheckboxItem>
                                                                                    ))}
                                                                                </ScrollArea>
                                                                            </DropdownMenuContent>
                                                                        </DropdownMenu>
                                                                    </TableCell>
                                                                    <TableCell>
                                                                        <Badge variant="outline" className="bg-slate-50 text-slate-700 font-mono">
                                                                            {machine.workingHoursPerDay || 16} Saat
                                                                        </Badge>
                                                                    </TableCell>
                                                                    <TableCell>
                                                                        <Badge variant={machine.status === "Bakımda" ? "destructive" : "default"}>
                                                                        {machine.status}
                                                                        </Badge>
                                                                    </TableCell>
                                                                    <TableCell className="text-right pr-6">
                                                                        <DropdownMenu modal={false}>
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
                                                                                <DropdownMenuItem onSelect={() => handleDelete('machine', machine)} className="text-destructive focus:bg-destructive/90 focus:text-destructive-foreground">
                                                                                    <Trash2 className="mr-2 h-4 w-4" /> Sil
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
                                                </Accordion>
                                            ))}
                                        </AccordionContent>
                                    </AccordionItem>
                                </Accordion>
                            ))}
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
            ))}
        </div>
      </div>

      <Dialog open={isAddCategoryDialogOpen} onOpenChange={setAddCategoryDialogOpen}>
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
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="working-hours" className="text-right">
                        Günlük Çalışma
                    </Label>
                    <Select value={newMachineWorkingHours} onValueChange={setNewMachineWorkingHours}>
                        <SelectTrigger className="col-span-3">
                            <SelectValue placeholder="Çalışma Süresi Seçin" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="8">8 Saat (1 Vardiya)</SelectItem>
                            <SelectItem value="16">16 Saat (2 Vardiya)</SelectItem>
                            <SelectItem value="24">24 Saat (3 Vardiya)</SelectItem>
                        </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="image-url" className="text-right">
                        Resim URL'si
                    </Label>
                    <Input id="image-url" value={newMachineImageUrl} onChange={(e) => setNewMachineImageUrl(e.target.value)} placeholder="https://i.hizliresim.com/4p5gs1q.png" className="col-span-3" />
                  </div>
                  {newMachineImageUrl && (
                      <div className="grid grid-cols-4 items-start gap-4">
                        <div className="col-start-2 col-span-3">
                            <Image src={newMachineImageUrl} alt="Resim Önizlemesi" width={100} height={100} className="rounded-md border object-cover" />
                        </div>
                    </div>
                  )}
                  <MetricDefinitionsEditor definitions={newMachineMetricDefs} setDefinitions={setNewMachineMetricDefs} />
              </div>
              <DialogFooter>
                  <Button type="button" onClick={handleSaveNewMachine}>Kaydet</Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>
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
                <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="edit-working-hours" className="text-right">
                        Günlük Çalışma
                    </Label>
                    <Select value={editedMachineWorkingHours} onValueChange={setEditedMachineWorkingHours}>
                        <SelectTrigger className="col-span-3">
                            <SelectValue placeholder="Çalışma Süresi Seçin" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="8">8 Saat (1 Vardiya)</SelectItem>
                            <SelectItem value="16">16 Saat (2 Vardiya)</SelectItem>
                            <SelectItem value="24">24 Saat (3 Vardiya)</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                 <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="edit-image-url" className="text-right">
                        Resim URL'si
                    </Label>
                    <Input id="edit-image-url" value={editedMachineImageUrl} onChange={(e) => setEditedMachineImageUrl(e.target.value)} placeholder="https://i.hizliresim.com/4p5gs1q.png" className="col-span-3" />
                 </div>
                 {editedMachineImageUrl && (
                      <div className="grid grid-cols-4 items-start gap-4">
                        <div className="col-start-2 col-span-3">
                            <Image src={editedMachineImageUrl} alt="Resim Önizlemesi" width={100} height={100} className="rounded-md border object-cover" />
                        </div>
                    </div>
                  )}
                <MetricDefinitionsEditor definitions={editedMachineMetricDefs} setDefinitions={setEditedMachineMetricDefs} />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditMachineDialogOpen(false)}>İptal</Button>
              <Button type="submit" disabled={isSavingMachine} onClick={handleUpdateMachine}>{isSavingMachine ? 'Kaydediliyor…' : 'Kaydet'}</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
      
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
