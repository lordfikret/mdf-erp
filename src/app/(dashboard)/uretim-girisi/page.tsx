
"use client"

import * as React from "react"
import { useStore, type ProductionEntry, type WorkOrder, type Machine } from "@/lib/store"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useToast } from "@/hooks/use-toast"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { MoreHorizontal, Loader2 } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

const MetricInput = ({ metric, value, onChange }: { metric: Machine['metricDefinitions'][0], value: string, onChange: (value: string) => void }) => {
    const roleClasses = {
        primary: 'bg-green-50 dark:bg-green-900/30 border-green-500/30 focus-visible:ring-green-400',
        secondary: 'bg-green-50 dark:bg-green-900/30 border-green-500/30 focus-visible:ring-green-400',
        Toplam: 'bg-green-50 dark:bg-green-900/30 border-green-500/30 focus-visible:ring-green-400',
        scrap: 'bg-red-50 dark:bg-red-900/30 border-red-500/30 focus-visible:ring-red-400',
        secondary_scrap: 'bg-red-50 dark:bg-red-900/30 border-red-500/30 focus-visible:ring-red-400',
        salvage: 'bg-blue-50 dark:bg-blue-900/30 border-blue-500/30 focus-visible:ring-blue-400',
        tertiary_salvage: 'bg-purple-50 dark:bg-purple-900/30 border-purple-500/30 focus-visible:ring-purple-400',
        info: '', // default style
    };
    const className = roleClasses[metric.role];

    switch (metric.type) {
        case 'textarea':
            return <Textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={metric.name} className={cn(className)} />
        case 'text':
            return <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={metric.name} className={cn(className)} />
        case 'number':
        default:
            return <Input type="number" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" className={cn(className)} />
    }
}

export default function UretimGirisiPage() {
    const { 
        productionEntries, 
        addProductionEntry, 
        updateProductionEntry,
        deleteProductionEntry, 
        currentUser,
        hasPermission,
        machines,
        workOrders,
        departments,
        hats,
        categories,
        dataLoaded,
        fetchRecentProductionEntries,
        fetchMachines,
        fetchWorkOrders,
        fetchDepartments,
        fetchHats,
        fetchCategories,
    } = useStore();
    const { toast } = useToast();

    // Form state
    const [selectedHat, setSelectedHat] = React.useState("");
    const [selectedDepartment, setSelectedDepartment] = React.useState("");
    const [selectedMachine, setSelectedMachine] = React.useState("");
    const [selectedWorkOrder, setSelectedWorkOrder] = React.useState("");
    const [metricValues, setMetricValues] = React.useState<Record<string, string>>({});

    // Filter state for recent entries
    const [filterCategory, setFilterCategory] = React.useState("all");
    const [filterHat, setFilterHat] = React.useState("all");
    const [filterDepartment, setFilterDepartment] = React.useState("all");
    const [filterMachine, setFilterMachine] = React.useState("all");
    
    // Edit state
    const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
    const [selectedEntry, setSelectedEntry] = React.useState<ProductionEntry | null>(null);
    const [editMetricValues, setEditMetricValues] = React.useState<Record<string, string>>({});
    const [editTimestamp, setEditTimestamp] = React.useState("");
    const [editWorkOrder, setEditWorkOrder] = React.useState<WorkOrder | null>(null);
    const [isSaving, setIsSaving] = React.useState(false);

    const canManage = hasPermission('manage_work_orders');
    
    React.useEffect(() => {
        fetchMachines();
        fetchWorkOrders();
        fetchDepartments();
        fetchHats();
        fetchCategories();
    }, [fetchMachines, fetchWorkOrders, fetchDepartments, fetchHats, fetchCategories]);

    React.useEffect(() => {
        fetchRecentProductionEntries({
            category: filterCategory,
            hat: filterHat,
            department: filterDepartment,
            machine: filterMachine
        });
    }, [filterCategory, filterHat, filterDepartment, filterMachine, fetchRecentProductionEntries]);

    // Derived state for select options
    const availableHats = React.useMemo(() => hats.sort((a,b) => a.name.localeCompare(b.name)), [hats]);
    const availableDepartments = React.useMemo(() => !selectedHat ? [] : departments.filter(d => d.hat === selectedHat).sort((a,b) => a.sortOrder - b.sortOrder), [departments, selectedHat]);
    
    const availableMachines = React.useMemo(() => {
        if (!currentUser || !selectedDepartment) return [];

        const machinesInDept = machines
            .filter(m => m.department === selectedDepartment)
            .sort((a,b) => a.name.localeCompare(b.name));
        
        const isAdminOrManager = currentUser.role === 'Admin' || currentUser.role === 'Yönetici';
        if (isAdminOrManager) return machinesInDept;
        
        return machinesInDept.filter(m => currentUser.assignedMachines?.includes(m.name));
    }, [machines, selectedDepartment, currentUser]);
    
    const selectedMachineObject = React.useMemo(() => machines.find(m => m.name === selectedMachine), [machines, selectedMachine]);
    
    const activeWorkOrdersForHat = React.useMemo(() => {
        if (!selectedHat) return [];
        return workOrders.filter(wo => wo.hat === selectedHat && (wo.status === 'Devam Ediyor' || wo.status === 'Bekliyor'));
    }, [selectedHat, workOrders]);

    // Derived state for filter options
    const filterHatsOptions = React.useMemo(() => filterCategory === "all" ? hats : hats.filter(h => h.category === filterCategory), [hats, filterCategory]);
    const filterDepartmentsOptions = React.useMemo(() => filterHat === "all" ? departments.filter(d => filterHatsOptions.some(h => h.name === d.hat)) : departments.filter(d => d.hat === filterHat), [departments, filterHat, filterHatsOptions]);
    const filterMachinesOptions = React.useMemo(() => filterDepartment === "all" ? machines.filter(m => filterDepartmentsOptions.some(d => d.name === m.department)) : machines.filter(m => m.department === filterDepartment), [machines, filterDepartment, filterDepartmentsOptions]);

    // Reset lower-level selections when a higher-level selection changes
    React.useEffect(() => { setSelectedDepartment(""); setSelectedMachine(""); setSelectedWorkOrder(""); setMetricValues({}); }, [selectedHat]);
    React.useEffect(() => { setSelectedMachine(""); setSelectedWorkOrder(""); setMetricValues({}); }, [selectedDepartment]);
    React.useEffect(() => { setSelectedWorkOrder(''); setMetricValues({}); }, [selectedMachine]);

    // Reset filter selections
    React.useEffect(() => { setFilterHat("all"); }, [filterCategory]);
    React.useEffect(() => { setFilterDepartment("all"); }, [filterHat]);
    React.useEffect(() => { setFilterMachine("all"); }, [filterDepartment]);


    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!selectedMachine || !selectedWorkOrder) {
            toast({
                title: "Hata",
                description: "Lütfen makine ve iş emri seçin.",
                variant: "destructive",
            });
            return;
        }
        
        const metrics: Record<string, string | number> = {};
        let hasValue = false;
        for (const def of selectedMachineObject?.metricDefinitions || []) {
            const value = metricValues[def.name] || '';
            if (def.type === 'number') {
                const numValue = parseInt(value, 10) || 0;
                metrics[def.name] = numValue;
                if (numValue > 0) hasValue = true;
            } else {
                metrics[def.name] = value;
                if (value.trim() !== '') hasValue = true;
            }
        }

        if (!hasValue) {
            toast({
                title: "Hata",
                description: "Lütfen en az bir üretim değeri girin.",
                variant: "destructive",
            });
            return;
        }

        await addProductionEntry({ 
            machine: selectedMachine, 
            metrics, 
            workOrderId: selectedWorkOrder,
        });

        // Reset form
        setMetricValues({});
        
        toast({
            title: "Başarılı",
            description: "Üretim verisi başarıyla kaydedildi.",
        });
    }

    const setVardiya = (vardiya: 'X' | 'Y' | 'Z') => {
        const vardiyaMetricName = selectedMachineObject?.metricDefinitions.find(
            def => (def.name.toLowerCase() === 'vardiya' || def.name.toLowerCase() === 'shift') && def.type === 'text'
        )?.name;

        if (vardiyaMetricName) {
            setMetricValues(prev => ({ ...prev, [vardiyaMetricName]: vardiya }));
        } else {
            toast({
                title: "Uyarı",
                description: "Bu makine için 'Vardiya' adında bir metin alanı tanımlanmamış.",
                variant: "default",
            });
        }
    }
    
    const handleEditClick = (entry: ProductionEntry) => {
        setSelectedEntry(entry);
        const metricsAsString: Record<string, string> = {};
        for (const key in entry.metrics) {
            metricsAsString[key] = String(entry.metrics[key]);
        }
        setEditMetricValues(metricsAsString);
        setEditTimestamp(entry.timestamp);
        setEditWorkOrder(workOrders.find(wo => wo.id === entry.workOrderId) || null);
        setEditDialogOpen(true);
    };

    const handleDeleteClick = async (entryId: string) => {
        await deleteProductionEntry(entryId);
        toast({
            title: "Silindi",
            description: "Üretim girişi başarıyla silindi.",
        });
    }
    
    const handleSaveChanges = async () => {
        if (!selectedEntry || !selectedEntry.id) return;

        setIsSaving(true);
        
        const metrics: Record<string, string | number> = {};
        const machine = machines.find(m => m.name === selectedEntry.machine);
        for (const def of machine?.metricDefinitions || []) {
             const value = editMetricValues[def.name] || (def.type === 'number' ? '0' : '');
             if (def.type === 'number') {
                metrics[def.name] = parseInt(value, 10) || 0;
            } else {
                metrics[def.name] = value;
            }
        }

        try {
            await updateProductionEntry(selectedEntry.id, {
                metrics,
                timestamp: editTimestamp,
            });

            await fetchRecentProductionEntries({
                category: filterCategory,
                hat: filterHat,
                department: filterDepartment,
                machine: filterMachine
            });

            toast({
                title: "Güncellendi",
                description: "Giriş başarıyla güncellendi.",
            });

            setEditDialogOpen(false);
            setSelectedEntry(null);
        } catch (error) {
            console.error("Failed to save changes:", error);
            toast({
                title: "Hata",
                description: "Değişiklikler kaydedilemedi.",
                variant: "destructive",
            });
        } finally {
            setIsSaving(false);
        }
    };

    if (!dataLoaded.machines || !dataLoaded.workOrders || !dataLoaded.departments || !dataLoaded.hats || !dataLoaded.categories) {
         return (
            <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        );
    }

  return (
    <>
      <div className="flex flex-col gap-8">
        <div>
          <h1 className="text-3xl font-bold">Üretim Adedi Girişi</h1>
          <p className="text-muted-foreground">
            Yetkili olduğunuz makineler için üretim verilerini girin.
          </p>
        </div>
        
        <div className="grid gap-8 lg:grid-cols-2">
          <Card>
              <form onSubmit={handleSubmit}>
                  <CardHeader>
                      <CardTitle>Yeni Üretim Kaydı</CardTitle>
                      <CardDescription>
                          İlgili makineyi seçip bilgileri girin ve kaydedin.
                      </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                      <div className="space-y-2">
                          <Label htmlFor="hat-select">Hat</Label>
                          <Select value={selectedHat} onValueChange={setSelectedHat}>
                              <SelectTrigger id="hat-select">
                                  <SelectValue placeholder="Hat Seçin" />
                              </SelectTrigger>
                              <SelectContent>
                                  {availableHats.map((hat) => (
                                      <SelectItem key={hat.id} value={hat.name}>
                                          {hat.name}
                                      </SelectItem>
                                  ))}
                              </SelectContent>
                          </Select>
                      </div>

                      <div className="space-y-2">
                          <Label htmlFor="department-select">Bölüm</Label>
                          <Select value={selectedDepartment} onValueChange={setSelectedDepartment} disabled={!selectedHat}>
                              <SelectTrigger id="department-select">
                                  <SelectValue placeholder={!selectedHat ? "Önce Hat Seçin" : "Bölüm Seçin"} />
                              </SelectTrigger>
                              <SelectContent>
                                  {availableDepartments.map((dept) => (
                                      <SelectItem key={dept.id} value={dept.name}>
                                          {dept.name}
                                      </SelectItem>
                                  ))}
                              </SelectContent>
                          </Select>
                      </div>

                      <div className="space-y-2">
                          <Label htmlFor="machine-select">Makine</Label>
                          <Select value={selectedMachine} onValueChange={setSelectedMachine} disabled={!selectedDepartment}>
                              <SelectTrigger id="machine-select">
                                  <SelectValue placeholder={!selectedDepartment ? "Önce Bölüm Seçin" : availableMachines.length === 0 ? "Bu bölümde yetkili makine yok" : "Makine Seçin"} />
                              </SelectTrigger>
                              <SelectContent>
                                  {availableMachines.map((machine) => (
                                      <SelectItem key={machine.id} value={machine.name}>
                                          {machine.name}
                                      </SelectItem>
                                  ))}
                              </SelectContent>
                          </Select>
                      </div>

                      <div className="space-y-2">
                          <Label htmlFor="work-order-select">İş Emri</Label>
                          <Select 
                              value={selectedWorkOrder} 
                              onValueChange={setSelectedWorkOrder} 
                              disabled={!selectedHat || activeWorkOrdersForHat.length === 0}
                          >
                              <SelectTrigger id="work-order-select">
                                  <SelectValue placeholder={!selectedHat ? "Önce Hat Seçin" : activeWorkOrdersForHat.length === 0 ? "Bu hatta aktif iş emri yok" : "İş Emri Seçin"} />
                              </SelectTrigger>
                              <SelectContent>
                                  {activeWorkOrdersForHat.map((order) => (
                                      <SelectItem key={order.id} value={order.id}>
                                          {order.id_custom} - {order.markalama || 'Markalama Yok'} - Hedef: {order.target.toLocaleString()}
                                      </SelectItem>
                                  ))}
                              </SelectContent>
                          </Select>
                      </div>

                      <div className="space-y-2">
                          <Label>Vardiya Hızlı Seçim</Label>
                          <div className="flex gap-2">
                              <Button type="button" variant="outline" size="sm" onClick={() => setVardiya('X')}>X Gündüz</Button>
                              <Button type="button" variant="outline" size="sm" onClick={() => setVardiya('Y')}>Y Akşam</Button>
                              <Button type="button" variant="outline" size="sm" onClick={() => setVardiya('Z')}>Z Gece</Button>
                          </div>
                      </div>

                      {selectedMachineObject && selectedMachineObject.metricDefinitions && selectedMachineObject.metricDefinitions.length > 0 ? (
                        selectedMachineObject.metricDefinitions.map(metric => (
                            <div key={metric.name} className="space-y-2">
                                <Label htmlFor={`metric-${metric.name}`}>{metric.name}</Label>
                                <MetricInput
                                    metric={metric}
                                    value={metricValues[metric.name] || ""}
                                    onChange={value => setMetricValues(prev => ({ ...prev, [metric.name]: value }))}
                                />
                            </div>
                        ))
                      ) : selectedMachine ? (
                        <p className="text-sm text-muted-foreground p-2 text-center">
                            Bu makine için tanımlı metrik bulunamadı. Lütfen Makineler sayfasından ekleyin.
                        </p>
                      ) : null}
                  </CardContent>
                  <CardFooter>
                      <Button type="submit" disabled={!selectedMachine || !selectedWorkOrder || !selectedMachineObject?.metricDefinitions || selectedMachineObject.metricDefinitions.length === 0}>Kaydet</Button>
                  </CardFooter>
              </form>
          </Card>

          <Card className="flex flex-col">
              <CardHeader>
                  <CardTitle>Son Girişler</CardTitle>
                  <CardDescription>
                      Sisteme yapılan son üretim girişleri. Filtreleyerek belirli bir makineyi görebilirsiniz.
                  </CardDescription>
                   <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2">
                        <Select value={filterCategory} onValueChange={setFilterCategory}>
                            <SelectTrigger><SelectValue placeholder="Kategori Seç" /></SelectTrigger>
                            <SelectContent><SelectItem value="all">Tüm Kategoriler</SelectItem>{categories.map(c => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}</SelectContent>
                        </Select>
                        <Select value={filterHat} onValueChange={setFilterHat} disabled={filterCategory === "all"}>
                             <SelectTrigger><SelectValue placeholder="Hat Seç" /></SelectTrigger>
                            <SelectContent><SelectItem value="all">Tüm Hatlar</SelectItem>{filterHatsOptions.map(h => <SelectItem key={h.id} value={h.name}>{h.name}</SelectItem>)}</SelectContent>
                        </Select>
                         <Select value={filterDepartment} onValueChange={setFilterDepartment} disabled={filterHat === "all"}>
                             <SelectTrigger><SelectValue placeholder="Bölüm Seç" /></SelectTrigger>
                            <SelectContent><SelectItem value="all">Tüm Bölümler</SelectItem>{filterDepartmentsOptions.map(d => <SelectItem key={d.id} value={d.name}>{d.name}</SelectItem>)}</SelectContent>
                        </Select>
                         <Select value={filterMachine} onValueChange={setFilterMachine} disabled={filterDepartment === "all"}>
                            <SelectTrigger><SelectValue placeholder="Makine Seç" /></SelectTrigger>
                            <SelectContent><SelectItem value="all">Tüm Makineler</SelectItem>{filterMachinesOptions.map(m => <SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>)}</SelectContent>
                        </Select>
                   </div>
              </CardHeader>
              <CardContent className="flex-grow">
                   <Table>
                      <TableHeader>
                          <TableRow>
                          <TableHead>Makine</TableHead>
                          <TableHead>İş Emri</TableHead>
                          <TableHead>Operatör</TableHead>
                          <TableHead>Veriler</TableHead>
                          <TableHead>Zaman</TableHead>
                          {canManage && <TableHead className="text-right">Eylemler</TableHead>}
                          </TableRow>
                      </TableHeader>
                      <TableBody>
                          {productionEntries.length > 0 ? (productionEntries.map((entry) => {
                              const workOrder = workOrders.find(wo => wo.id === entry.workOrderId);
                              return (
                              <TableRow key={entry.id}>
                                  <TableCell className="font-medium">{entry.machine}</TableCell>
                                  <TableCell>{workOrder?.id_custom || '—'}</TableCell>
                                  <TableCell>{entry.operator}</TableCell>
                                  <TableCell className="text-sm">
                                      {Object.entries(entry.metrics).map(([key, value]) => (
                                          <div key={key}>
                                            <span className="text-muted-foreground">{key}:</span> {typeof value === 'number' ? value.toLocaleString('tr-TR') : value}
                                          </div>
                                      ))}
                                  </TableCell>
                                  <TableCell className="text-muted-foreground text-xs">{entry.timestamp}</TableCell>
                                  {canManage && (
                                      <TableCell className="text-right">
                                          <AlertDialog>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8">
                                                        <MoreHorizontal className="h-4 w-4" />
                                                        <span className="sr-only">Menüyü aç</span>
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                                    <DropdownMenuItem onSelect={() => handleEditClick(entry)}>
                                                        Düzenle
                                                    </DropdownMenuItem>
                                                    <AlertDialogTrigger asChild>
                                                        <DropdownMenuItem className="text-destructive focus:bg-destructive/90 focus:text-destructive-foreground">
                                                            Sil
                                                        </DropdownMenuItem>
                                                    </AlertDialogTrigger>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                        Bu eylem geri alınamaz. Bu, üretim girişini kalıcı olarak silecektir. Bu işlem, ilişkili iş emrinin ilerlemesini de güncelleyecektir.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>İptal</AlertDialogCancel>
                                                    <AlertDialogAction
                                                        onClick={() => handleDeleteClick(entry.id)}
                                                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                                    >
                                                        Sil
                                                    </AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                          </AlertDialog>
                                      </TableCell>
                                  )}
                              </TableRow>
                          )})) : (
                             <TableRow>
                                <TableCell colSpan={6} className="h-24 text-center">
                                    Filtre ile eşleşen sonuç bulunamadı.
                                </TableCell>
                            </TableRow>
                          )}
                      </TableBody>
                  </Table>
              </CardContent>
          </Card>
        </div>
      </div>
      
      <Dialog open={isEditDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent className="sm:max-w-md">
              <DialogHeader>
                  <DialogTitle>Girişi Düzenle</DialogTitle>
                  <DialogDescription>
                      {selectedEntry?.machine} için üretim verilerini güncelleyin.
                  </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                  <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="edit-work-order" className="text-right">
                            İş Emri
                        </Label>
                        <Input
                            id="edit-work-order"
                            value={editWorkOrder ? `${editWorkOrder.id_custom} - ${editWorkOrder.markalama}` : "İlişkili değil"}
                            className="col-span-3"
                            disabled
                        />
                    </div>
                  {selectedEntry && machines.find(m => m.name === selectedEntry.machine)?.metricDefinitions.map(metric => (
                      <div key={metric.name} className="grid grid-cols-4 items-center gap-4">
                          <Label htmlFor={`edit-metric-${metric.name}`} className="text-right">
                              {metric.name}
                          </Label>
                          <div className="col-span-3">
                            <MetricInput 
                                metric={metric}
                                value={editMetricValues[metric.name] || ""}
                                onChange={value => setEditMetricValues(prev => ({...prev, [metric.name]: value}))}
                            />
                          </div>
                      </div>
                  ))}
                  {canManage && (
                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="edit-timestamp" className="text-right">
                            Zaman
                        </Label>
                        <Input 
                            id="edit-timestamp" 
                            type="text"
                            value={editTimestamp}
                            onChange={(e) => setEditTimestamp(e.target.value)}
                            className="col-span-3"
                        />
                    </div>
                  )}
              </div>
              <DialogFooter>
                  <Button variant="outline" onClick={() => setEditDialogOpen(false)}>İptal</Button>
                  <Button onClick={handleSaveChanges} disabled={isSaving}>
                    {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Değişiklikleri Kaydet
                  </Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>
    </>
  )
}
