

"use client"
import { isPackagingMachine, metricDisplayName } from "@/lib/machine-metric-contract";
import { normalizePackagingQualityMetrics } from "@/lib/filling-line-metric-binding";

import * as React from "react"
import Link from "next/link"
import { useStore, type ProductionEntry, type WorkOrder, type Machine, type GeneratedLot } from "@/lib/store"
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
import { MoreHorizontal, Loader2, Trash2, Sun, Moon, Sunset, Package, Workflow, HardDrive, Calendar as CalendarIcon } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { format, subDays } from "date-fns"
import { tr } from "date-fns/locale"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import { cn, parseTurkishDate } from "@/lib/utils"
import { ScrollArea } from "@/components/ui/scroll-area"

const MetricInput = ({ metric, value, onChange, availableLots, onLotSelect }: { metric: Machine['metricDefinitions'][0], value: string, onChange: (value: string) => void, availableLots: GeneratedLot[], onLotSelect: (lotNumber: string) => void }) => {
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

    if (metric.type === 'capsule_lot' || metric.name.toLowerCase().includes('lot')) {
        const groupedLots = availableLots.reduce((acc, lot) => {
            const dateKey = format(new Date(lot.createdAt), 'd MMMM yyyy, EEEE', { locale: tr });
            if (!acc[dateKey]) {
                acc[dateKey] = [];
            }
            acc[dateKey].push(lot);
            return acc;
        }, {} as Record<string, GeneratedLot[]>);

        return (
            <div className="space-y-4">
                <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Lot seçmek için butona tıklayın veya manuel girin" className={cn(className)} />
                <div className="space-y-3 pt-1">
                    {Object.keys(groupedLots).length > 0 ? Object.entries(groupedLots).map(([date, lots]) => (
                        <div key={date}>
                            <h4 className="font-semibold text-sm mb-2 border-b pb-1">{date}</h4>
                            <div className="flex flex-wrap gap-2">
                                {lots.map(lot => (
                                    <Button
                                        key={lot.id}
                                        type="button"
                                        variant={value === lot.lotNumber ? "default" : "outline"}
                                        onClick={() => onLotSelect(lot.lotNumber)}
                                        className="flex-grow font-mono text-base h-10"
                                    >
                                        {lot.lotNumber}
                                    </Button>
                                ))}
                            </div>
                        </div>
                    )) : (
                        <p className="text-xs text-muted-foreground p-2 text-center">Son 3 günde oluşturulmuş kullanılabilir lot bulunamadı.</p>
                    )}
                </div>
            </div>
        );
    }
    
    if (metric.type === 'select' && metric.options && metric.options.length > 0) {
        return (
            <div className="flex flex-wrap gap-2">
                {metric.options.map(option => (
                     <Button
                        key={option}
                        type="button"
                        variant={value === option ? "default" : "outline"}
                        onClick={() => onChange(option)}
                        className="flex-grow"
                    >
                        {option}
                    </Button>
                ))}
            </div>
        )
    }

    switch (metric.type) {
        case 'textarea':
            return <Textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={metric.name} className={cn(className)} />
        case 'text':
            return <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={metric.name} className={cn(className)} />
        case 'number':
        default:
            return <Input 
                type="number" 
                value={value} 
                onChange={(e) => onChange(e.target.value)} 
                placeholder="0" 
                className={cn(className)} 
                onWheel={(e) => (e.target as HTMLElement).blur()}
                onKeyDown={(e) => {
                    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                      e.preventDefault();
                    }
                }}
            />
    }
}

const parseLotNumberForHat = (lotNumber: string) => {
    return lotNumber.substring(2, 3);
};

const PRODUCTION_CLOCK_STORAGE_KEY = 'medef:production-entry-clock';
const QUANTITY_METRIC_ROLES = new Set(['primary', 'secondary', 'Toplam', 'scrap', 'secondary_scrap', 'salvage', 'tertiary_salvage']);

const createProductionSubmissionId = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};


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
        generatedLots,
        dataLoaded,
        fetchRecentProductionEntries,
        fetchMachines,
        fetchWorkOrders,
        fetchDepartments,
        fetchHats,
        fetchCategories,
        fetchGeneratedLots,
    } = useStore();
    const { toast } = useToast();

    // Form state
    const [selectedCategory, setSelectedCategory] = React.useState("");
    const [selectedHat, setSelectedHat] = React.useState("");
    const [selectedDepartment, setSelectedDepartment] = React.useState("");
    const [selectedMachine, setSelectedMachine] = React.useState("");
    const [selectedWorkOrder, setSelectedWorkOrder] = React.useState("");
    const [metricValues, setMetricValues] = React.useState<Record<string, string>>({});
    const [entryDateString, setEntryDateString] = React.useState(format(new Date(), 'dd.MM.yyyy HH:mm:ss'));
    const [isAutomaticEntryDate, setIsAutomaticEntryDate] = React.useState(true);
    const [manualEntryDate, setManualEntryDate] = React.useState<Date>(new Date());
    const [manualEntryTime, setManualEntryTime] = React.useState(format(new Date(), 'HH:mm:ss'));
    const automaticDisplayTimestampRef = React.useRef(new Date());
    const automaticQueryTimestampRef = React.useRef(new Date(0));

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
    
    // Confirmation Dialog state
    const [isConfirmDialogOpen, setConfirmDialogOpen] = React.useState(false);
    const [entryToConfirm, setEntryToConfirm] = React.useState<any>(null);
    const [isConfirmingSave, setIsConfirmingSave] = React.useState(false);
    const saveLockRef = React.useRef(false);

    const canManageEntries = hasPermission('manage_production_entries');

    // Keep the visible clock current after refreshes and keep every automatic
    // entry strictly later than the previous one, even when entries are saved
    // within the same second.
    React.useEffect(() => {
        if (typeof window === 'undefined') return;

        let savedDisplayTimestamp = 0;
        let savedQueryTimestamp = 0;
        try {
            const saved = JSON.parse(localStorage.getItem(PRODUCTION_CLOCK_STORAGE_KEY) || '{}');
            const displayDate = saved.displayTimestamp ? new Date(saved.displayTimestamp) : null;
            const queryDate = saved.queryTimestamp ? new Date(saved.queryTimestamp) : null;
            if (displayDate && !Number.isNaN(displayDate.getTime())) savedDisplayTimestamp = displayDate.getTime();
            if (queryDate && !Number.isNaN(queryDate.getTime())) savedQueryTimestamp = queryDate.getTime();
        } catch {
            // A malformed browser value should never prevent production entry.
        }

        const initialDisplayTimestamp = Math.max(Date.now(), savedDisplayTimestamp);
        const initialQueryTimestamp = Math.max(initialDisplayTimestamp, savedQueryTimestamp);
        automaticDisplayTimestampRef.current = new Date(initialDisplayTimestamp);
        automaticQueryTimestampRef.current = new Date(initialQueryTimestamp);

        const updateClock = () => {
            if (!isAutomaticEntryDate) return;
            const nextTimestamp = Math.max(Date.now(), automaticDisplayTimestampRef.current.getTime());
            automaticDisplayTimestampRef.current = new Date(nextTimestamp);
            setEntryDateString(format(automaticDisplayTimestampRef.current, 'dd.MM.yyyy HH:mm:ss'));
        };

        updateClock();
        const timer = window.setInterval(updateClock, 1000);
        return () => window.clearInterval(timer);
    }, [isAutomaticEntryDate]);
     
     // Sync filters with selected form states
     React.useEffect(() => {
         setFilterCategory(selectedCategory || "all");
     }, [selectedCategory]);

     React.useEffect(() => {
         setFilterHat(selectedHat || "all");
     }, [selectedHat]);

     React.useEffect(() => {
         setFilterDepartment(selectedDepartment || "all");
     }, [selectedDepartment]);

     React.useEffect(() => {
         setFilterMachine(selectedMachine || "all");
     }, [selectedMachine]);
    
    // Initial data fetch
    React.useEffect(() => {
        fetchMachines();
        fetchWorkOrders();
        fetchDepartments();
        fetchHats();
        fetchCategories();
        fetchGeneratedLots();
    }, [fetchMachines, fetchWorkOrders, fetchDepartments, fetchHats, fetchCategories, fetchGeneratedLots]);
    
    // Fetch recent entries when filters change
    React.useEffect(() => {
        fetchRecentProductionEntries({
            category: filterCategory,
            hat: filterHat,
            department: filterDepartment,
            machine: filterMachine,
            limit: 15
        });
    }, [
        filterCategory, filterHat, filterDepartment, filterMachine, fetchRecentProductionEntries
    ]);


    // Derived state for select options
    const isAdminOrManager = currentUser?.role === 'Admin' || currentUser?.role === 'Yönetici';
    const userAssignedMachines = currentUser?.assignedMachines || [];
    
    const assignedMachineDetails = React.useMemo(() => {
        if (isAdminOrManager) return machines;
        return machines.filter(m => userAssignedMachines.includes(m.name));
    }, [machines, userAssignedMachines, isAdminOrManager]);

    const assignedDepartmentNames = React.useMemo(() => [...new Set(assignedMachineDetails.map(m => m.department))], [assignedMachineDetails]);
    const assignedHatNames = React.useMemo(() => {
        const depts = departments.filter(d => assignedDepartmentNames.includes(d.name));
        return [...new Set(depts.map(d => d.hat))];
    }, [departments, assignedDepartmentNames]);
    const assignedCategoryNames = React.useMemo(() => {
        const hts = hats.filter(h => assignedHatNames.includes(h.name));
        return [...new Set(hts.map(h => h.category))];
    }, [hats, assignedHatNames]);


    const availableCategories = React.useMemo(() => {
        if (isAdminOrManager) return categories.sort((a,b) => a.sortOrder - b.sortOrder);
        return categories.filter(c => assignedCategoryNames.includes(c.name)).sort((a,b) => a.sortOrder - b.sortOrder);
    }, [categories, assignedCategoryNames, isAdminOrManager]);

    const availableHats = React.useMemo(() => {
        if (!selectedCategory) return [];
        const hatsInCategory = hats.filter(h => h.category === selectedCategory);
        if (isAdminOrManager) return hatsInCategory.sort((a,b) => a.sortOrder - b.sortOrder);
        return hatsInCategory.filter(h => assignedHatNames.includes(h.name)).sort((a,b) => a.sortOrder - b.sortOrder);
    }, [hats, selectedCategory, assignedHatNames, isAdminOrManager]);

    const availableDepartments = React.useMemo(() => {
        if (!selectedHat) return [];
        const deptsInHat = departments.filter(d => d.hat === selectedHat);
        if (isAdminOrManager) return deptsInHat.sort((a,b) => a.sortOrder - b.sortOrder);
        return deptsInHat.filter(d => assignedDepartmentNames.includes(d.name)).sort((a,b) => a.sortOrder - b.sortOrder);
    }, [departments, selectedHat, assignedDepartmentNames, isAdminOrManager]);
    
    const availableMachines = React.useMemo(() => {
        if (!selectedDepartment) return [];
        const machinesInDept = machines.filter(m => m.department === selectedDepartment);
        if (isAdminOrManager) return machinesInDept.sort((a,b) => a.name.localeCompare(b.name));
        return machinesInDept.filter(m => userAssignedMachines.includes(m.name)).sort((a,b) => a.name.localeCompare(b.name));
    }, [machines, selectedDepartment, userAssignedMachines, isAdminOrManager]);
    
    const selectedMachineObject = React.useMemo(() => machines.find(m => m.name === selectedMachine), [machines, selectedMachine]);
    
    const activeWorkOrdersForHat = React.useMemo(() => {
        if (!selectedHat) return [];
        return workOrders.filter(wo => wo.hat === selectedHat && (wo.status === 'Devam Ediyor' || wo.status === 'Bekliyor'));
    }, [selectedHat, workOrders]);
    
    const availableLots = React.useMemo(() => {
        const threeDaysAgo = new Date();
        threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

        let filteredLots = generatedLots
            .filter(lot => 
                lot.status === 'Kullanılabilir' && 
                new Date(lot.createdAt) >= threeDaysAgo
            );

        const deptLower = (selectedDepartment || "").toLowerCase();

        if (deptLower.includes("1. hat") || deptLower.includes("1.hat")) {
            filteredLots = filteredLots.filter(lot => parseLotNumberForHat(lot.lotNumber) === '1');
        } else if (deptLower.includes("2. hat") || deptLower.includes("2.hat")) {
            filteredLots = filteredLots.filter(lot => parseLotNumberForHat(lot.lotNumber) === '2');
        } else if (deptLower.includes("3. hat") || deptLower.includes("3.hat")) {
            filteredLots = filteredLots.filter(lot => parseLotNumberForHat(lot.lotNumber) === '3');
        }

        return filteredLots.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }, [generatedLots, selectedDepartment]);

    // Derived state for filter options
    const filterHatsOptions = React.useMemo(() => {
      if (isAdminOrManager) return filterCategory === "all" ? hats : hats.filter(h => h.category === filterCategory);
      return hats.filter(h => assignedHatNames.includes(h.name) && (filterCategory === 'all' || h.category === filterCategory));
    }, [hats, filterCategory, assignedHatNames, isAdminOrManager]);

    const filterDepartmentsOptions = React.useMemo(() => {
        const deptsInHats = departments.filter(d => filterHatsOptions.some(h => h.name === d.hat));
        if (isAdminOrManager) return filterHat === "all" ? deptsInHats : deptsInHats.filter(d => d.hat === filterHat);
        return deptsInHats.filter(d => assignedDepartmentNames.includes(d.name) && (filterHat === 'all' || d.hat === filterHat));
    }, [departments, filterHat, filterHatsOptions, assignedDepartmentNames, isAdminOrManager]);

    const filterMachinesOptions = React.useMemo(() => {
        const machinesInDepts = machines.filter(m => filterDepartmentsOptions.some(d => d.name === m.department));
        if (isAdminOrManager) return filterDepartment === "all" ? machinesInDepts : machinesInDepts.filter(m => m.department === filterDepartment);
        return machinesInDepts.filter(m => userAssignedMachines.includes(m.name) && (filterDepartment === 'all' || m.department === filterDepartment));
    }, [machines, filterDepartment, filterDepartmentsOptions, userAssignedMachines, isAdminOrManager]);


    // Reset lower-level selections when a higher-level selection changes
    React.useEffect(() => { setSelectedHat(""); }, [selectedCategory]);
    React.useEffect(() => { setSelectedDepartment(""); }, [selectedHat]);
    React.useEffect(() => { setSelectedMachine(""); }, [selectedDepartment]);
    React.useEffect(() => { setSelectedWorkOrder(''); setMetricValues({}); }, [selectedMachine]);
    
    React.useEffect(() => {
        if (selectedCategory === "Kapsül Montaj") {
            const kapsulMontajHat = availableHats.find(h => h.name === 'Kapsül Montaj Hattı');
            if (kapsulMontajHat) {
                setSelectedHat('Kapsül Montaj Hattı');
            }
        }
    }, [selectedCategory, availableHats]);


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
        let hasQuantityValue = false;
        let missingFields: string[] = [];
        let invalidNumericFields: string[] = [];

        for (const def of selectedMachineObject?.metricDefinitions || []) {
            const value = metricValues[def.name] || '';
            if (def.required && !value.trim()) {
                missingFields.push(def.name);
            }
            if (def.type === 'number') {
                const trimmedValue = value.trim();
                const parsedValue = trimmedValue === '' ? 0 : Number(trimmedValue);
                if (trimmedValue !== '' && (!Number.isFinite(parsedValue) || !Number.isInteger(parsedValue))) {
                    invalidNumericFields.push(def.name);
                    continue;
                }
                if (QUANTITY_METRIC_ROLES.has(def.role) && parsedValue < 0) {
                    invalidNumericFields.push(`${def.name} (negatif olamaz)`);
                    continue;
                }
                let numValue = parsedValue;
                 if (def.unitMultiplier && def.unitMultiplier > 1) {
                    numValue *= def.unitMultiplier;
                }
                metrics[def.name] = numValue;
                if (QUANTITY_METRIC_ROLES.has(def.role) && numValue > 0) hasQuantityValue = true;
            } else {
                metrics[def.name] = value;
            }
        }

        if (missingFields.length > 0) {
            toast({
                title: "Zorunlu Alanlar Eksik",
                description: `Lütfen şu alanları doldurun: ${missingFields.join(', ')}`,
                variant: "destructive",
            });
            return;
        }

        if (invalidNumericFields.length > 0) {
            toast({
                title: "Geçersiz Adet",
                description: `Şu alanları pozitif tam sayı olarak kontrol edin: ${invalidNumericFields.join(', ')}`,
                variant: "destructive",
            });
            return;
        }

        if (!hasQuantityValue) {
            toast({
                title: "Hata",
                description: "Lütfen en az bir üretim, hurda veya kurtarma adedi girin.",
                variant: "destructive",
            });
            return;
        }

        try {
            if (selectedMachineObject) Object.assign(metrics, normalizePackagingQualityMetrics(selectedMachineObject, metrics));
        } catch (error) {
            toast({ title: 'B Kalite toplamını kontrol edin', description: error instanceof Error ? error.message : 'B Kalite toplamı uyumsuz.', variant: 'destructive' });
            return;
        }
        let timestampForSave = entryDateString;
        let queryTimestampForSave: string | undefined;

        if (isAutomaticEntryDate) {
            const nextDisplayTimestamp = Math.max(
                Date.now(),
                automaticDisplayTimestampRef.current.getTime() + 1000,
            );
            const nextQueryTimestamp = Math.max(
                nextDisplayTimestamp,
                automaticQueryTimestampRef.current.getTime() + 1,
            );
            const nextDisplayDate = new Date(nextDisplayTimestamp);
            const nextQueryDate = new Date(nextQueryTimestamp);
            automaticDisplayTimestampRef.current = nextDisplayDate;
            automaticQueryTimestampRef.current = nextQueryDate;
            timestampForSave = format(nextDisplayDate, 'dd.MM.yyyy HH:mm:ss');
            queryTimestampForSave = nextQueryDate.toISOString();
            setEntryDateString(timestampForSave);
            try {
                localStorage.setItem(PRODUCTION_CLOCK_STORAGE_KEY, JSON.stringify({
                    displayTimestamp: nextDisplayDate.toISOString(),
                    queryTimestamp: nextQueryDate.toISOString(),
                }));
            } catch {
                // Browser storage is only a convenience; Firestore remains the source of truth.
            }
        }

        const entryDate = parseTurkishDate(timestampForSave);
        if (!entryDate || isNaN(entryDate.getTime())) {
            toast({
                title: "Hata",
                description: "Geçersiz giriş tarihi formatı. Lütfen GG.AA.YYYY formatında girin.",
                variant: "destructive",
            });
            return;
        }

        const workOrder = workOrders.find(wo => wo.id === selectedWorkOrder);
        if (workOrder && workOrder.uretimBaslamaTarihi) {
            const workOrderStartDate = parseTurkishDate(workOrder.uretimBaslamaTarihi);
            if (workOrderStartDate && entryDate < workOrderStartDate) {
                toast({
                    title: "Hata",
                    description: `Giriş tarihi, iş emri başlama tarihinden (${workOrder.uretimBaslamaTarihi}) önce olamaz!`,
                    variant: "destructive",
                });
                return;
            }
        }

        setEntryToConfirm({
            metricDefinitionsSnapshot: selectedMachineObject?.metricDefinitions,
            machine: selectedMachine,
            workOrder: workOrder,
            metrics: metrics,
            date: timestampForSave,
            queryTimestamp: queryTimestampForSave,
            submissionId: createProductionSubmissionId(),
        });
        setConfirmDialogOpen(true);
    }
    
    const handleConfirmAndSave = async () => {
        if (!entryToConfirm || saveLockRef.current) return;
        saveLockRef.current = true;
        setIsConfirmingSave(true);
        
        try {
            await addProductionEntry({ 
                machine: entryToConfirm.machine,
                metrics: entryToConfirm.metrics, 
                metricDefinitionsSnapshot: entryToConfirm.metricDefinitionsSnapshot,
                workOrderId: entryToConfirm.workOrder.id,
                entryDateString: entryToConfirm.date,
                entryQueryTimestamp: entryToConfirm.queryTimestamp,
                submissionId: entryToConfirm.submissionId,
            });

            // Reset form
            setMetricValues({});
            
            toast({
                title: "Başarılı",
                description: "Üretim verisi başarıyla kaydedildi.",
            });

            setConfirmDialogOpen(false);
            setEntryToConfirm(null);
        } catch(e) {
             toast({
                title: "Hata",
                description: "Kayıt sırasında bir hata oluştu.",
                variant: "destructive",
            });
        } finally {
            saveLockRef.current = false;
            setIsConfirmingSave(false);
        }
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
    
    const setDateTimeForShift = (date: Date, time: string) => {
        const formattedDate = format(date, 'dd.MM.yyyy');
        const [hours, minutes, seconds] = time.split(':').map(Number);
        const nextDate = new Date(date);
        nextDate.setHours(hours || 0, minutes || 0, seconds || 0, 0);
        setManualEntryDate(nextDate);
        setManualEntryTime(time);
        setIsAutomaticEntryDate(false);
        setEntryDateString(`${formattedDate} ${time}`);
    };

    const useCurrentAutomaticTime = () => {
        setIsAutomaticEntryDate(true);
        setEntryDateString(format(new Date(), 'dd.MM.yyyy HH:mm:ss'));
    };

    const useManualEntryTime = () => {
        const currentDate = parseTurkishDate(entryDateString) || new Date();
        setManualEntryDate(currentDate);
        setManualEntryTime(format(currentDate, 'HH:mm:ss'));
        setIsAutomaticEntryDate(false);
        setEntryDateString(format(currentDate, 'dd.MM.yyyy HH:mm:ss'));
    };

    const updateManualEntryDate = (date: Date | undefined) => {
        if (!date) return;
        const [hours, minutes, seconds] = manualEntryTime.split(':').map(Number);
        const nextDate = new Date(date);
        nextDate.setHours(hours || 0, minutes || 0, seconds || 0, 0);
        setManualEntryDate(nextDate);
        setEntryDateString(format(nextDate, 'dd.MM.yyyy HH:mm:ss'));
    };

    const updateManualEntryTime = (time: string) => {
        setManualEntryTime(time);
        const [hours, minutes, seconds] = time.split(':').map(Number);
        const nextDate = new Date(manualEntryDate);
        nextDate.setHours(hours || 0, minutes || 0, seconds || 0, 0);
        setManualEntryDate(nextDate);
        setEntryDateString(format(nextDate, 'dd.MM.yyyy HH:mm:ss'));
    };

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
        
        const metrics: Record<string, string | number> = { ...selectedEntry.metrics };
        const machine = machines.find(m => m.name === selectedEntry.machine);
        for (const def of selectedEntry.metricDefinitionsSnapshot || machine?.metricDefinitions || []) {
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
    
    const allDataLoaded = dataLoaded.machines && dataLoaded.workOrders && dataLoaded.departments && dataLoaded.hats && dataLoaded.categories && dataLoaded.generatedLots;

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
                          <Label>Kategori</Label>
                           <div className="flex flex-wrap gap-2">
                            {availableCategories.map((cat) => (
                                <Button 
                                    key={cat.id} 
                                    type="button"
                                    variant={selectedCategory === cat.name ? "default" : "outline"}
                                    onClick={() => setSelectedCategory(cat.name)}
                                >
                                    {cat.name}
                                </Button>
                            ))}
                          </div>
                      </div>

                      {selectedCategory && (
                        <div className="space-y-2">
                            <Label>Hat</Label>
                            <div className="flex flex-wrap gap-2">
                                {availableHats.map((hat) => (
                                    <Button 
                                        key={hat.id} 
                                        type="button"
                                        variant={selectedHat === hat.name ? "default" : "outline"}
                                        onClick={() => setSelectedHat(hat.name)}
                                    >
                                        {hat.name}
                                    </Button>
                                ))}
                            </div>
                        </div>
                      )}

                      {selectedHat && (
                        <div className="space-y-2">
                            <Label>Bölüm</Label>
                             <div className="flex flex-wrap gap-2">
                                {availableDepartments.map((dept) => (
                                    <Button 
                                        key={dept.id} 
                                        type="button"
                                        variant={selectedDepartment === dept.name ? "default" : "outline"}
                                        onClick={() => setSelectedDepartment(dept.name)}
                                    >
                                        {dept.name}
                                    </Button>
                                ))}
                            </div>
                        </div>
                      )}

                      {selectedDepartment && (
                        <div className="space-y-2">
                            <Label>Makine</Label>
                            <div className="flex flex-wrap gap-2">
                                {availableMachines.map((machine) => (
                                    <Button 
                                        key={machine.id} 
                                        type="button"
                                        variant={selectedMachine === machine.name ? "default" : "outline"}
                                        onClick={() => setSelectedMachine(machine.name)}
                                    >
                                        {machine.name}
                                    </Button>
                                ))}
                                {availableMachines.length === 0 && <p className="text-sm text-muted-foreground p-2">Bu bölümde yetkili olduğunuz makine bulunmuyor.</p>}
                            </div>
                        </div>
                      )}

                      {selectedHat && (
                        <div className="space-y-2">
                            <Label>İş Emri</Label>
                            <div className="flex flex-wrap gap-2">
                                {activeWorkOrdersForHat.map((order) => (
                                    <Button 
                                        key={order.id} 
                                        type="button"
                                        variant={selectedWorkOrder === order.id ? "default" : "outline"}
                                        onClick={() => setSelectedWorkOrder(order.id)}
                                    >
                                        {order.id_custom} {order.markalama ? `(${order.markalama})` : ''}
                                    </Button>
                                ))}
                                {activeWorkOrdersForHat.length === 0 && <p className="text-sm text-muted-foreground p-2">Bu hatta aktif iş emri bulunmuyor.</p>}
                            </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Personel Vardiyası</Label>
                            <div className="flex gap-2">
                                <Button type="button" variant={metricValues['Vardiya'] === 'X' ? "default" : "outline"} size="sm" onClick={() => setVardiya('X')}>
                                    <Sun className="mr-2 h-4 w-4" />
                                    X Sabah
                                </Button>
                                <Button type="button" variant={metricValues['Vardiya'] === 'Y' ? "default" : "outline"} size="sm" onClick={() => setVardiya('Y')}>
                                    <Sunset className="mr-2 h-4 w-4" />
                                    Y Akşam
                                </Button>
                                <Button type="button" variant={metricValues['Vardiya'] === 'Z' ? "default" : "outline"} size="sm" onClick={() => setVardiya('Z')}>
                                    <Moon className="mr-2 h-4 w-4" />
                                    Z Gece
                                </Button>
                            </div>
                        </div>
                         <div className="space-y-2">
                          <Label htmlFor="entry-date">Giriş Tarihi ve Saati</Label>
                           <div className="flex gap-2">
                                <Button
                                    type="button"
                                    variant={isAutomaticEntryDate ? "default" : "outline"}
                                    className="flex-1"
                                    onClick={useCurrentAutomaticTime}
                                >
                                    Otomatik Tarih
                                </Button>
                                <Button
                                    type="button"
                                    variant={!isAutomaticEntryDate ? "default" : "outline"}
                                    className="flex-1"
                                    onClick={useManualEntryTime}
                                >
                                    Manuel Tarih
                                </Button>
                           </div>
                           {isAutomaticEntryDate ? (
                               <Input id="entry-date" value={entryDateString} readOnly />
                           ) : (
                               <div className="flex gap-2">
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <Button type="button" variant="outline" className="flex-1 justify-start font-normal">
                                                <CalendarIcon className="mr-2 h-4 w-4" />
                                                {format(manualEntryDate, 'dd.MM.yyyy')}
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start">
                                            <Calendar
                                                mode="single"
                                                selected={manualEntryDate}
                                                onSelect={updateManualEntryDate}
                                                initialFocus
                                                locale={tr}
                                            />
                                        </PopoverContent>
                                    </Popover>
                                    <Input
                                        type="time"
                                        step="1"
                                        value={manualEntryTime}
                                        onChange={(e) => updateManualEntryTime(e.target.value)}
                                        className="w-[135px]"
                                    />
                               </div>
                           )}
                           <div className="flex flex-wrap gap-2 pt-1">
                                <Button type="button" variant="outline" size="sm" onClick={() => setDateTimeForShift(new Date(), '15:45:00')}>{format(new Date(), 'dd.MM')} X</Button>
                                <Button type="button" variant="outline" size="sm" onClick={() => setDateTimeForShift(new Date(), '23:45:00')}>{format(new Date(), 'dd.MM')} Y</Button>
                                <Button type="button" variant="outline" size="sm" onClick={() => setDateTimeForShift(subDays(new Date(), 1), '15:45:00')}>{format(subDays(new Date(), 1), 'dd.MM')} X</Button>
                                <Button type="button" variant="outline" size="sm" onClick={() => setDateTimeForShift(subDays(new Date(), 1), '23:45:00')}>{format(subDays(new Date(), 1), 'dd.MM')} Y</Button>
                           </div>
                        </div>
                      </div>

                      {selectedMachineObject && selectedMachineObject.metricDefinitions && selectedMachineObject.metricDefinitions.length > 0 ? (
                        selectedMachineObject.metricDefinitions.map(metric => (
                            <div key={metric.name} className="space-y-2">
                                <Label htmlFor={`metric-${metric.name}`}>
                                  {metricDisplayName(metric, isPackagingMachine(selectedMachineObject))}
                                  {metric.required && <span className="text-red-500 ml-1">*</span>}
                                </Label>
                                <MetricInput
                                    metric={metric}
                                    value={metricValues[metric.name] || ""}
                                    onChange={value => setMetricValues(prev => ({ ...prev, [metric.name]: value }))}
                                    availableLots={availableLots}
                                    onLotSelect={(lotNumber) => setMetricValues(prev => ({ ...prev, [metric.name]: lotNumber }))}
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
                        <Select value={filterHat} onValueChange={setFilterHat}>
                             <SelectTrigger><SelectValue placeholder="Hat Seç" /></SelectTrigger>
                            <SelectContent><SelectItem value="all">Tüm Hatlar</SelectItem>{filterHatsOptions.map(h => <SelectItem key={h.id} value={h.name}>{h.name}</SelectItem>)}</SelectContent>
                        </Select>
                         <Select value={filterDepartment} onValueChange={setFilterDepartment}>
                             <SelectTrigger><SelectValue placeholder="Bölüm Seç" /></SelectTrigger>
                            <SelectContent><SelectItem value="all">Tüm Bölümler</SelectItem>{filterDepartmentsOptions.map(d => <SelectItem key={d.id} value={d.name}>{d.name}</SelectItem>)}</SelectContent>
                        </Select>
                         <Select value={filterMachine} onValueChange={setFilterMachine}>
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
                          {canManageEntries && <TableHead className="text-right">Eylemler</TableHead>}
                          </TableRow>
                      </TableHeader>
                      <TableBody>
                          {productionEntries.length > 0 ? (productionEntries.map((entry) => {
                              const workOrder = workOrders.find(wo => wo.id === entry.workOrderId);
                              const machineDef = machines.find(m => m.name === entry.machine);
                              const orderedMetrics = machineDef?.metricDefinitions 
                                  ? machineDef.metricDefinitions
                                      .map(def => def.name)
                                      .filter(name => entry.metrics[name] !== undefined && entry.metrics[name] !== '' && entry.metrics[name] !== 0)
                                  : Object.keys(entry.metrics);

                              return (
                              <TableRow key={entry.id}>
                                  <TableCell className="font-medium">{entry.machine}</TableCell>
                                  <TableCell>{workOrder?.id_custom || '—'}</TableCell>
                                  <TableCell>{entry.operator}</TableCell>
                                  <TableCell className="text-sm">
                                      {orderedMetrics.map((key) => {
                                          const value = entry.metrics[key];
                                          const lowerCaseKey = key.toLowerCase();
                                          const isImportant = lowerCaseKey === 'üretim adedi' || lowerCaseKey === 'paketlenen adet';
                                          const isScrap = lowerCaseKey.includes('hurda');
                                          const isDisposal = lowerCaseKey.includes('imha');
                                          return (
                                              <div key={key} className={cn(
                                                  isImportant && 'font-bold',
                                                  isScrap && 'text-red-600',
                                                  isDisposal && 'text-orange-500',
                                              )}>
                                                <span className="text-muted-foreground">{key}:</span> {typeof value === 'number' ? value.toLocaleString('tr-TR') : value}
                                              </div>
                                          )
                                      })}
                                  </TableCell>
                                  <TableCell className="text-muted-foreground text-xs">{entry.timestamp}</TableCell>
                                  {canManageEntries && (
                                      <TableCell className="text-right">
                                        <DropdownMenu modal={false}>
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
                                                <DropdownMenuItem className="text-destructive focus:bg-destructive/90 focus:text-destructive-foreground" onSelect={() => handleDeleteClick(entry.id)}>
                                                    <Trash2 className="mr-2 h-4 w-4" /> Sil
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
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
             <ScrollArea className="max-h-[60vh] -mr-6 pr-6">
                <div className="grid gap-4 py-4 pr-2">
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
                    {selectedEntry && (selectedEntry.metricDefinitionsSnapshot || machines.find(m => m.name === selectedEntry.machine)?.metricDefinitions || []).map(metric => (
                        <div key={metric.name} className="grid grid-cols-4 items-start gap-4">
                            <Label htmlFor={`edit-metric-${metric.name}`} className="text-right pt-2">
                                {metricDisplayName(metric, isPackagingMachine({ name: selectedEntry.machine, department: selectedEntry.department }))}
                            </Label>
                            <div className="col-span-3">
                            <MetricInput 
                                metric={metric}
                                value={editMetricValues[metric.name] || ""}
                                onChange={value => setEditMetricValues(prev => ({...prev, [metric.name]: value}))}
                                availableLots={availableLots}
                                onLotSelect={(lotNumber) => setEditMetricValues(prev => ({ ...prev, [metric.name]: lotNumber }))}
                            />
                            </div>
                        </div>
                    ))}
                    {canManageEntries && (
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
            </ScrollArea>
            <DialogFooter>
                <Button variant="outline" onClick={() => setEditDialogOpen(false)}>İptal</Button>
                <Button onClick={handleSaveChanges} disabled={isSaving}>
                  {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Değişiklikleri Kaydet
                </Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
       <Dialog open={isConfirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Girişi Onayla</DialogTitle>
            <DialogDescription>
              Lütfen girdiğiniz verileri son bir kez kontrol edin.
            </DialogDescription>
          </DialogHeader>
          {entryToConfirm && (
            <div className="py-4 space-y-4 text-base">
                <div className="grid grid-cols-2 gap-2 p-4 rounded-md border bg-muted/50">
                    <div className="flex items-center gap-2">
                        <HardDrive className="h-4 w-4 text-muted-foreground" />
                        <span className="font-semibold">Makine:</span>
                    </div>
                    <span className="text-right font-medium">{entryToConfirm.machine}</span>

                    <div className="flex items-center gap-2">
                         <Workflow className="h-4 w-4 text-muted-foreground" />
                        <span className="font-semibold">İş Emri:</span>
                    </div>
                    <span className="text-right font-medium">{entryToConfirm.workOrder.id_custom}</span>
                </div>
                 <div className="p-3 rounded-md border">
                    <p className="font-semibold mb-2 text-center">Girilen Değerler</p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                        {Object.entries(entryToConfirm.metrics).map(([key, value]) => {
                            if ((typeof value === 'number' && value > 0) || (typeof value === 'string' && value.trim() !== '')) {
                                return (
                                    <React.Fragment key={key}>
                                        <span className="text-muted-foreground">{key}:</span>
                                        <span className="text-right font-medium">{typeof value === 'number' ? value.toLocaleString('tr-TR') : value}</span>
                                    </React.Fragment>
                                )
                            }
                            return null;
                        })}
                    </div>
                 </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDialogOpen(false)} disabled={isConfirmingSave}>
              İptal
            </Button>
            <Button onClick={handleConfirmAndSave} disabled={isConfirmingSave}>
                {isConfirmingSave && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Onayla ve Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
