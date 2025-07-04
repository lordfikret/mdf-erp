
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
import { MoreHorizontal } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Textarea } from "@/components/ui/textarea"

const MetricInput = ({ metric, value, onChange }: { metric: Machine['metricDefinitions'][0], value: string, onChange: (value: string) => void }) => {
    switch (metric.type) {
        case 'textarea':
            return <Textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={metric.name} />
        case 'text':
            return <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={metric.name} />
        case 'number':
        default:
            return <Input type="number" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" />
    }
}

export default function UretimGirisiPage() {
    const { 
        productionEntries, 
        addProductionEntry, 
        updateProductionEntry,
        deleteProductionEntry, 
        currentUser,
        machines,
        workOrders
    } = useStore();
    const { toast } = useToast();
    const [selectedMachine, setSelectedMachine] = React.useState("");
    const [selectedWorkOrder, setSelectedWorkOrder] = React.useState("");
    const [metricValues, setMetricValues] = React.useState<Record<string, string>>({});
    const [selectedShift, setSelectedShift] = React.useState<'X' | 'Y' | 'Z' | ''>('');
    const [lotNumber, setLotNumber] = React.useState("");
    
    // Edit state
    const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
    const [selectedEntry, setSelectedEntry] = React.useState<ProductionEntry | null>(null);
    const [editMetricValues, setEditMetricValues] = React.useState<Record<string, string>>({});
    const [editTimestamp, setEditTimestamp] = React.useState("");
    const [editShift, setEditShift] = React.useState<'X' | 'Y' | 'Z' | ''>('');
    const [editLotNumber, setEditLotNumber] = React.useState('');
    const [editWorkOrder, setEditWorkOrder] = React.useState<WorkOrder | null>(null);

    const canManage = currentUser?.role === 'Admin' || currentUser?.role === 'Yönetici';
    
    const availableMachines = React.useMemo(() => {
        if (!currentUser) return [];
        // Create a copy before sorting to avoid mutating the original state array
        const machineList = [...machines].sort((a,b) => a.name.localeCompare(b.name));
        if (canManage) {
            return machineList;
        }
        return machineList.filter(m => currentUser.assignedMachines?.includes(m.name));
    }, [currentUser, machines, canManage]);
    
    const selectedMachineObject = React.useMemo(() => {
        return machines.find(m => m.name === selectedMachine);
    }, [machines, selectedMachine]);
    
    const activeWorkOrdersForMachine = React.useMemo(() => {
        if (!selectedMachineObject) return [];
        return workOrders.filter(wo => 
            wo.department === selectedMachineObject.department && (wo.status === 'Devam Ediyor' || wo.status === 'Bekliyor')
        );
    }, [selectedMachineObject, workOrders]);

    React.useEffect(() => {
        setMetricValues({});
        setSelectedShift('');
        setLotNumber('');
        setSelectedWorkOrder('');
    }, [selectedMachine]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!selectedMachine || !selectedShift || !lotNumber || !selectedWorkOrder) {
            toast({
                title: "Hata",
                description: "Lütfen makine, iş emri, vardiya ve lot numarasını eksiksiz girin.",
                variant: "destructive",
            });
            return;
        }
        
        const metrics: Record<string, string | number> = {};
        for (const def of selectedMachineObject?.metricDefinitions || []) {
            const value = metricValues[def.name] || (def.type === 'number' ? '0' : '');
            if (def.type === 'number') {
                metrics[def.name] = parseInt(value, 10) || 0;
            } else {
                metrics[def.name] = value;
            }
        }

        if (Object.keys(metrics).length === 0) {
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
            shift: selectedShift, 
            lotNumber,
            workOrderId: selectedWorkOrder,
        });

        // Reset form
        setSelectedMachine("");
        setSelectedWorkOrder("");
        setMetricValues({});
        setSelectedShift('');
        setLotNumber('');
        
        toast({
            title: "Başarılı",
            description: "Üretim verisi başarıyla kaydedildi.",
        });
    }
    
    const handleEditClick = (entry: ProductionEntry) => {
        setSelectedEntry(entry);
        const metricsAsString: Record<string, string> = {};
        for (const key in entry.metrics) {
            metricsAsString[key] = String(entry.metrics[key]);
        }
        setEditMetricValues(metricsAsString);
        setEditTimestamp(entry.timestamp);
        setEditShift(entry.shift);
        setEditLotNumber(entry.lotNumber);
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

        await updateProductionEntry(selectedEntry.id, {
            metrics,
            timestamp: editTimestamp,
            shift: editShift as 'X' | 'Y' | 'Z',
            lotNumber: editLotNumber,
        });
        
        setEditDialogOpen(false);
        setSelectedEntry(null);
        toast({
            title: "Güncellendi",
            description: "Giriş başarıyla güncellendi.",
        });
    };

    if (!currentUser) {
        return null; // or a loading skeleton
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
                          <Label htmlFor="machine-select">Makine</Label>
                          <Select value={selectedMachine} onValueChange={setSelectedMachine}>
                              <SelectTrigger id="machine-select">
                                  <SelectValue placeholder="Makine Seçin" />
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
                              disabled={!selectedMachine || activeWorkOrdersForMachine.length === 0}
                          >
                              <SelectTrigger id="work-order-select">
                                  <SelectValue placeholder={!selectedMachine ? "Önce Makine Seçin" : activeWorkOrdersForMachine.length === 0 ? "Aktif İş Emri Yok" : "İş Emri Seçin"} />
                              </SelectTrigger>
                              <SelectContent>
                                  {activeWorkOrdersForMachine.map((order) => (
                                      <SelectItem key={order.id} value={order.id}>
                                          {order.id_custom} - {order.description} ({order.produced.toLocaleString()}/{order.target.toLocaleString()})
                                      </SelectItem>
                                  ))}
                              </SelectContent>
                          </Select>
                      </div>

                      <div className="space-y-2">
                          <Label htmlFor="shift-select">Vardiya</Label>
                          <Select value={selectedShift} onValueChange={(v) => setSelectedShift(v as 'X' | 'Y' | 'Z' | '')}>
                              <SelectTrigger id="shift-select">
                                  <SelectValue placeholder="Vardiya Seçin" />
                              </SelectTrigger>
                              <SelectContent>
                                  <SelectItem value="X">X (Gündüz)</SelectItem>
                                  <SelectItem value="Y">Y (Akşam)</SelectItem>
                                  <SelectItem value="Z">Z (Gece)</SelectItem>
                              </SelectContent>
                          </Select>
                      </div>

                      <div className="space-y-2">
                          <Label htmlFor="lot-number">Lot Numarası</Label>
                          <Input
                              id="lot-number"
                              value={lotNumber}
                              onChange={(e) => setLotNumber(e.target.value)}
                              placeholder="Örn: 1X150704"
                          />
                      </div>

                      {selectedMachineObject?.metricDefinitions.length > 0 ? (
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
                      <Button type="submit" disabled={!selectedMachine || !selectedMachineObject?.metricDefinitions.length}>Kaydet</Button>
                  </CardFooter>
              </form>
          </Card>

          <Card className="flex flex-col">
              <CardHeader>
                  <CardTitle>Son Girişler</CardTitle>
                  <CardDescription>
                      Sisteme yapılan son üretim girişleri.
                  </CardDescription>
              </CardHeader>
              <CardContent className="flex-grow">
                   <Table>
                      <TableHeader>
                          <TableRow>
                          <TableHead>Makine</TableHead>
                          <TableHead>İş Emri</TableHead>
                          <TableHead>Lot No.</TableHead>
                          <TableHead>Vardiya</TableHead>
                          <TableHead>Operatör</TableHead>
                          <TableHead>Veriler</TableHead>
                          <TableHead>Zaman</TableHead>
                          {canManage && <TableHead className="text-right">Eylemler</TableHead>}
                          </TableRow>
                      </TableHeader>
                      <TableBody>
                          {productionEntries.slice(0, 10).map((entry) => {
                              const workOrder = workOrders.find(wo => wo.id === entry.workOrderId);
                              return (
                              <TableRow key={entry.id}>
                                  <TableCell className="font-medium">{entry.machine}</TableCell>
                                  <TableCell>{workOrder?.id_custom || '—'}</TableCell>
                                  <TableCell>{entry.lotNumber}</TableCell>
                                  <TableCell>{entry.shift}</TableCell>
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
                          )})}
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
                            value={editWorkOrder ? `${editWorkOrder.id_custom} - ${editWorkOrder.description}` : "İlişkili değil"}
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
                  <div className="grid grid-cols-4 items-center gap-4">
                      <Label htmlFor="edit-shift" className="text-right">
                          Vardiya
                      </Label>
                      <Select value={editShift} onValueChange={(v) => setEditShift(v as 'X' | 'Y' | 'Z' | '')}>
                          <SelectTrigger id="edit-shift" className="col-span-3">
                              <SelectValue placeholder="Vardiya Seçin" />
                          </SelectTrigger>
                          <SelectContent>
                              <SelectItem value="X">X (Gündüz)</SelectItem>
                              <SelectItem value="Y">Y (Akşam)</SelectItem>
                              <SelectItem value="Z">Z (Gece)</SelectItem>
                          </SelectContent>
                      </Select>
                  </div>
                  <div className="grid grid-cols-4 items-center gap-4">
                      <Label htmlFor="edit-lot-number" className="text-right">
                          Lot Numarası
                      </Label>
                      <Input
                          id="edit-lot-number"
                          value={editLotNumber}
                          onChange={(e) => setEditLotNumber(e.target.value)}
                          className="col-span-3"
                      />
                  </div>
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
                  <Button onClick={handleSaveChanges}>Değişiklikleri Kaydet</Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>
    </>
  )
}
