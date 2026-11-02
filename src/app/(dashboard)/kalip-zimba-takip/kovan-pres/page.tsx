
"use client"

import * as React from "react"
import { useStore, type MoldLog, type Machine, type PartMapping, type WorkOrder } from "@/lib/store"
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
import { Badge } from "@/components/ui/badge"
import { MoreHorizontal, PlusCircle, Loader2, Trash2, Printer, Download, Search, Check, Signature, BrainCircuit, Calendar as CalendarIcon } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectGroup,
  SelectLabel,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { useToast } from "@/hooks/use-toast"
import { useMoldBrands } from "@/hooks/use-mold-brands"
import { renderToStaticMarkup } from 'react-dom/server';
import * as XLSX from "xlsx"
import { format } from "date-fns"
import { tr } from 'date-fns/locale'
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { cn } from "@/lib/utils"
import { type DateRange } from "react-day-picker"
import { runMoldUsageAnalysis } from "../actions"
import { type MoldAnalysisOutput } from "@/ai/flows/analyze-mold-usage-flow"

const LogDialog = ({ log, machines, partMappings, workOrders, brands, onSave, onCancel }: { log?: MoldLog | null, machines: Machine[], partMappings: PartMapping[], workOrders: WorkOrder[], brands: string[], onSave: (data: any) => Promise<void>, onCancel: () => void }) => {
    const { toast } = useToast();
    const { categories, hats, departments, currentUser } = useStore();
    const isEditing = !!log;

    const [machineName, setMachineName] = React.useState(log?.machineName || "")
    const [station, setStation] = React.useState(log?.station || "")
    const [partId, setPartId] = React.useState(() => {
        const selectedPart = partMappings.find(p => p.partName === log?.partName && p.partPrefix === log?.partNumber?.substring(0, 4));
        return selectedPart?.id || "";
    });

    const [partName, setPartName] = React.useState(log?.partName || "")
    const [partNumberSuffix, setPartNumberSuffix] = React.useState(() => {
        if (!log || !log.partNumber) return "";
        const selectedPart = partMappings.find(p => p.id === partId);
        if (selectedPart && selectedPart.partPrefix && log.partNumber.startsWith(selectedPart.partPrefix)) {
            return log.partNumber.substring(selectedPart.partPrefix.length);
        }
        return log.partNumber;
    });

    const [brandSelect, setBrandSelect] = React.useState(log?.brand || "");
    const [brandCustom, setBrandCustom] = React.useState("");

    const [status, setStatus] = React.useState<MoldLog['status'] | undefined>(log?.status)
    const [installCycle, setInstallCycle] = React.useState(String(log?.installCycle || ""))
    const [installDate, setInstallDate] = React.useState(log?.installDate || '');
    const [removalCycle, setRemovalCycle] = React.useState(String(log?.removalCycle || ""))
    const [removalDate, setRemovalDate] = React.useState(log?.removalDate || '');
    const [removalReason, setRemovalReason] = React.useState(log?.removalReason || "")
    const [totalProductionCount, setTotalProductionCount] = React.useState(String(log?.totalProductionCount || "0"))
    const [workOrderId, setWorkOrderId] = React.useState(log?.workOrderId || "");
    const [technicianName, setTechnicianName] = React.useState(log?.technicianName || "");


    React.useEffect(() => {
        if (partId) {
            const selectedPart = partMappings.find(p => p.id === partId);
            if (selectedPart) {
                setPartName(selectedPart.partName);
            }
        } else {
            setPartName("");
        }
    }, [partId, partMappings]);

    React.useEffect(() => {
        if (isEditing) return; // Don't auto-calculate on edit to preserve existing data
        const install = parseInt(installCycle);
        const removal = parseInt(removalCycle);
        if (!isNaN(install) && !isNaN(removal) && removal > install) {
            setTotalProductionCount(String(removal - install));
        }
    }, [installCycle, removalCycle, isEditing]);


    const sortedCategories = React.useMemo(() => [...categories].sort((a, b) => a.sortOrder - b.sortOrder), [categories]);

    const groupedMachines = React.useMemo(() => {
        const isAdminOrManager = currentUser?.role === 'Admin' || currentUser?.role === 'Yönetici' || currentUser?.role === 'ÜRETİM DİREKTÖRÜ' || currentUser?.role === 'CEO';
        const userAssignedMachines = currentUser?.assignedMachines || [];

        const availableMachines = isAdminOrManager ? machines : machines.filter(m => userAssignedMachines.includes(m.name));
        
        return sortedCategories.map(category => {
            const hatsInCategory = hats.filter(h => h.category === category.name).sort((a, b) => a.sortOrder - b.sortOrder);
            return {
                ...category,
                hats: hatsInCategory.map(hat => {
                    const departmentsInHat = departments.filter(d => d.hat === hat.name).sort((a, b) => a.sortOrder - b.sortOrder);
                    return {
                        ...hat,
                        departments: departmentsInHat.map(department => {
                            const machinesInDepartment = availableMachines.filter(m => m.department === department.name).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
                            return { ...department, machines: machinesInDepartment };
                        })
                    }
                })
            }
        });
    }, [machines, categories, hats, departments, sortedCategories, currentUser]);

    const activeWorkOrders = React.useMemo(() => {
        return workOrders.filter(wo => wo.status === 'Devam Ediyor' || wo.status === 'Bekliyor');
    }, [workOrders]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const selectedPart = partMappings.find(p => p.id === partId);
        
        const requiredFields = [machineName, station, installCycle, totalProductionCount];

        if (requiredFields.some(f => !f)) {
            toast({ title: "Eksik Bilgi", description: "Lütfen temel kayıt alanlarını (Makine, İstasyon, Takma Döngüsü, Toplam Üretim) doldurun.", variant: "destructive" })
            return;
        }

        const fullPartNumber = selectedPart 
            ? `${selectedPart.partPrefix}${partNumberSuffix}` 
            : (partNumberSuffix || "-");

        const finalBrand = brandSelect === "Diğer" ? (brandCustom.trim() || "Diğer") : brandSelect;

        const dataToSave = {
            machineName,
            station,
            partName: partName || (selectedPart ? selectedPart.partName : "Belirtilmedi"),
            brand: finalBrand || undefined,
            partNumber: fullPartNumber,
            status,
            installCycle: parseInt(installCycle),
            installDate: installDate || undefined,
            removalCycle: removalCycle ? parseInt(removalCycle) : undefined,
            removalDate: removalDate || undefined,
            removalReason,
            technicianName: technicianName || undefined,
            totalProductionCount: parseInt(totalProductionCount),
            workOrderId: workOrderId || undefined,
        };
        
        await onSave(dataToSave);
        onCancel();
    }
    
    const setAutoDate = (setter: React.Dispatch<React.SetStateAction<string>>) => {
        setter(format(new Date(), 'dd.MM.yyyy'));
    }

    return (
        <DialogContent className="sm:max-w-4xl">
             <form onSubmit={handleSubmit}>
                <DialogHeader>
                    <DialogTitle>{isEditing ? 'Kaydı Düzenle' : 'Yeni Kayıt Girişi'}</DialogTitle>
                    <DialogDescription>
                        {isEditing ? `"${log?.partName || 'Parça'} - ${log?.partNumber || ''}" kaydını düzenleyin.` : 'Yeni kalıp veya zımba bilgisini girin.'}
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="machineName">Makine Adı <span className="text-red-500">*</span></Label>
                            <Select value={machineName} onValueChange={setMachineName}>
                                <SelectTrigger id="machineName"><SelectValue placeholder="Makine Seçin" /></SelectTrigger>
                                <SelectContent>
                                {groupedMachines.map(category => (
                                    <SelectGroup key={category.id}>
                                        <SelectLabel>{category.name}</SelectLabel>
                                        {category.hats.map(hat => hat.departments.map(dept => dept.machines.map(machine => (
                                            <SelectItem key={machine.id} value={machine.name}>
                                                {machine.name}
                                            </SelectItem>
                                        ))))}
                                    </SelectGroup>
                                ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="station">Makine İstasyonu <span className="text-red-500">*</span></Label>
                            <Input id="station" value={station} onChange={e => setStation(e.target.value)} placeholder="Örn: İstasyon 1" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="partNameSelect">Parça Adı <span className="text-slate-400 font-normal">(İsteğe Bağlı)</span></Label>
                            <Select value={partId} onValueChange={setPartId}>
                                <SelectTrigger id="partNameSelect"><SelectValue placeholder="Parça Seçin (Opsiyonel)" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">Seçim Yok / Serbest Kod</SelectItem>
                                    {partMappings.filter(p => p.section === 'Kovan Pres').map(part => (
                                        <SelectItem key={part.id} value={part.id}>
                                            {part.partName} [{part.partPrefix}]
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="brandSelect">Marka <span className="text-slate-400 font-normal">(İsteğe Bağlı)</span></Label>
                            <Select value={brandSelect} onValueChange={setBrandSelect}>
                                <SelectTrigger id="brandSelect"><SelectValue placeholder="Marka Seçin" /></SelectTrigger>
                                <SelectContent>
                                    {brands.map(brand => (
                                        <SelectItem key={brand} value={brand}>{brand}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {brandSelect === "Diğer" && (
                                <Input 
                                    value={brandCustom} 
                                    onChange={e => setBrandCustom(e.target.value)} 
                                    placeholder="Marka adını giriniz..." 
                                    className="mt-2 text-xs" 
                                />
                            )}
                        </div>
                         <div className="space-y-2">
                            <Label htmlFor="partNumberSuffix">Parça Kodu / No <span className="text-slate-400 font-normal">(İsteğe Bağlı)</span></Label>
                            <Input id="partNumberSuffix" value={partNumberSuffix} onChange={e => setPartNumberSuffix(e.target.value)} placeholder="Örn: 001B veya serbest kod" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="workOrderId">İş Emri (İsteğe Bağlı)</Label>
                            <Select value={workOrderId} onValueChange={setWorkOrderId}>
                                <SelectTrigger id="workOrderId"><SelectValue placeholder="İş Emri Seçin" /></SelectTrigger>
                                <SelectContent>
                                    {activeWorkOrders.map(wo => (
                                        <SelectItem key={wo.id} value={wo.id}>{wo.id_custom} - {wo.markalama}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="technicianName">Takan/Söken Kişi</Label>
                            <Input id="technicianName" value={technicianName} onChange={e => setTechnicianName(e.target.value)} placeholder="İsim Soyisim" />
                        </div>
                    </div>
                    <div className="space-y-2">
                        <Label>Durum</Label>
                        <RadioGroup value={status} onValueChange={(v) => setStatus(v as any)} className="flex items-center gap-6">
                            <div className="flex items-center space-x-2">
                                <RadioGroupItem value="Hurda" id="s-hurda" />
                                <Label htmlFor="s-hurda">Hurda</Label>
                            </div>
                            <div className="flex items-center space-x-2">
                                <RadioGroupItem value="İnceleme" id="s-inceleme" />
                                <Label htmlFor="s-inceleme">İnceleme</Label>
                            </div>
                            <div className="flex items-center space-x-2">
                                <RadioGroupItem value="Değişim" id="s-degisim" />
                                <Label htmlFor="s-degisim">Değişim</Label>
                            </div>
                        </RadioGroup>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2 p-3 border rounded-md bg-muted/30">
                           <div className="flex justify-between items-center">
                                <h4 className="font-semibold text-center flex-1">Takma</h4>
                                <Button type="button" size="sm" variant="outline" onClick={() => setAutoDate(setInstallDate)}>Oto Tarih</Button>
                            </div>
                            <Label htmlFor="installDate">Tarih</Label>
                            <Input id="installDate" type="text" value={installDate} onChange={e => setInstallDate(e.target.value)} placeholder="GG.AA.YYYY" />
                            <Label htmlFor="installCycle">Koç Döngüsü <span className="text-red-500">*</span></Label>
                            <Input id="installCycle" type="number" value={installCycle} onChange={e => setInstallCycle(e.target.value)} placeholder="0" onWheel={(e) => (e.target as HTMLElement).blur()} onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); } }} />
                        </div>
                       
                        <div className="space-y-2 p-3 border rounded-md bg-muted/30">
                            <div className="flex justify-between items-center">
                                <h4 className="font-semibold text-center flex-1">Sökme</h4>
                                <Button type="button" size="sm" variant="outline" onClick={() => setAutoDate(setRemovalDate)}>Oto Tarih</Button>
                            </div>
                             <Label htmlFor="removalDate">Tarih</Label>
                             <Input id="removalDate" type="text" value={removalDate} onChange={e => setRemovalDate(e.target.value)} placeholder="GG.AA.YYYY" />
                            <Label htmlFor="removalCycle">Koç Döngüsü</Label>
                            <Input id="removalCycle" type="number" value={removalCycle} onChange={e => {
                                const removal = e.target.value;
                                setRemovalCycle(removal);
                                const install = parseInt(installCycle, 10);
                                const removalVal = parseInt(removal, 10);
                                if (!isNaN(install) && !isNaN(removalVal) && removalVal > install) {
                                    setTotalProductionCount(String(removalVal - install));
                                }
                            }} placeholder="0" onWheel={(e) => (e.target as HTMLElement).blur()} onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); } }} />
                        </div>
                    </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="removalReason">Sökme Nedeni</Label>
                            <Textarea id="removalReason" value={removalReason} onChange={e => setRemovalReason(e.target.value)} placeholder="Kırıldı, aşındı vb." />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="totalProduction">Parlatma Dahil Toplam Üretim Adedi <span className="text-red-500">*</span></Label>
                            <Input id="totalProduction" type="number" value={totalProductionCount} onChange={e => setTotalProductionCount(e.target.value)} placeholder="0" onWheel={(e) => (e.target as HTMLElement).blur()} onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); } }} />
                        </div>
                        </div>
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onCancel}>İptal</Button>
                    <Button type="submit">{isEditing ? 'Değişiklikleri Kaydet' : 'Kaydı Oluştur'}</Button>
                </DialogFooter>
            </form>
        </DialogContent>
    )
}

const PrintableForm = ({ log }: { log: MoldLog }) => {
    if (!log) return null;

    return (
        <div className="printable-form-container bg-white text-black p-4">
            <header className="text-center mb-8 border-b-2 border-black pb-4">
                <h1 className="text-3xl font-bold">KALIP / ZIMBA TAKİP FORMU</h1>
            </header>

            <section className="grid grid-cols-2 gap-x-8 gap-y-4 mb-6 border-b border-gray-300 pb-4 text-sm">
                <div><strong className="w-32 inline-block">Makine Adı:</strong> {log.machineName}</div>
                <div><strong className="w-32 inline-block">İstasyon:</strong> {log.station}</div>
                <div><strong className="w-32 inline-block">Parça Adı/Kodu:</strong> {log.partName}</div>
                <div><strong className="w-32 inline-block">Parça No:</strong> {log.partNumber}</div>
                <div><strong className="w-32 inline-block">Durum:</strong> {log.status || 'Belirtilmedi'}</div>
                <div><strong className="w-32 inline-block">Toplam Üretim:</strong> {log.totalProductionCount.toLocaleString('tr-TR')} adet</div>
                <div><strong className="w-32 inline-block">Giren Kişi:</strong> {log.creatorName}</div>
                <div><strong className="w-32 inline-block">Giriş Tarihi:</strong> {new Date(log.createdAt).toLocaleString('tr-TR')}</div>
            </section>

            <section className="grid grid-cols-2 gap-6 text-sm">
                <div className="border p-4 rounded-md">
                    <h2 className="font-bold text-lg text-center mb-4">TAKMA</h2>
                    <div className="space-y-3">
                        <div><strong>Tarih:</strong> {log.installDate || '—'}</div>
                        <div><strong>Koç Döngüsü:</strong> {log.installCycle.toLocaleString('tr-TR')}</div>
                    </div>
                </div>
                <div className="border p-4 rounded-md">
                    <h2 className="font-bold text-lg text-center mb-4">SÖKME</h2>
                    <div className="space-y-3">
                        <div><strong>Tarih:</strong> {log.removalDate || '—'}</div>
                        <div><strong>Koç Döngüsü:</strong> {log.removalCycle ? log.removalCycle.toLocaleString('tr-TR') : '—'}</div>
                    </div>
                </div>
            </section>
            
            <section className="mt-6 text-sm">
                <h2 className="font-bold text-lg mb-2">Sökme Nedeni</h2>
                <p className="border p-4 rounded-md min-h-[60px] bg-gray-50">{log.removalReason || 'Girilmedi'}</p>
            </section>

            <footer className="mt-12 text-center text-xs text-gray-500">
                Bu form Medef Defence ERP sistemi tarafından oluşturulmuştur.
            </footer>
        </div>
    );
};

const FormPrintDialog = ({
    open,
    onOpenChange,
    children,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    children: React.ReactNode;
}) => {
    const handlePrint = () => {
        const content = renderToStaticMarkup(children);
        const printWindow = window.open('', '', 'height=800,width=1200');
        if (printWindow) {
            printWindow.document.write('<html><head><title>Form Yazdır</title>');
            const styles = Array.from(document.styleSheets)
              .map(styleSheet => {
                  try {
                      return Array.from(styleSheet.cssRules)
                          .map(rule => rule.cssText)
                          .join('');
                  } catch (e) {
                      console.log('Access to stylesheet %s is denied. Skipping.', styleSheet.href);
                      return '';
                  }
              })
              .join('\n');
            printWindow.document.write(`<style>${styles}</style>`);
            printWindow.document.write('</head><body>');
            printWindow.document.write(content);
            printWindow.document.write('</body></html>');
            printWindow.document.close();
            printWindow.focus();
            printWindow.print();
            printWindow.close();
        }
    };
    
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Form Önizleme</DialogTitle>
                    <DialogDescription>Aşağıdaki form yazdırılacak. Onaylıyorsanız yazdırın.</DialogDescription>
                </DialogHeader>
                <div>{children}</div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button>
                    <Button onClick={handlePrint}><Printer className="mr-2 h-4 w-4" /> Yazdır</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

const PrintableTable = ({ logs, workOrders }: { logs: MoldLog[], workOrders: WorkOrder[] }) => {
    const workOrderMap = new Map(workOrders.map(wo => [wo.id, wo.id_custom]));
    return (
        <div className="printable-table printable-landscape bg-white text-black p-4">
            <h1 className="text-2xl font-bold mb-4 text-center">Kalıp Zımba Geçmişi</h1>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>İş Emri No</TableHead>
                        <TableHead>Makine / İstasyon</TableHead>
                        <TableHead>Parça Bilgisi</TableHead>
                        <TableHead>Durum</TableHead>
                        <TableHead>Takan/Söken Kişi</TableHead>
                        <TableHead>Takma Döngüsü</TableHead>
                        <TableHead>Sökme Döngüsü</TableHead>
                        <TableHead>Sökme Nedeni</TableHead>
                        <TableHead>Toplam Üretim</TableHead>
                        <TableHead>Giren</TableHead>
                        <TableHead>Giriş Tarihi</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {logs.map((log) => (
                        <TableRow key={log.id}>
                            <TableCell>{log.workOrderId ? workOrderMap.get(log.workOrderId) || 'N/A' : '—'}</TableCell>
                             <TableCell>
                                <div className="font-medium">{log.machineName}</div>
                                <div className="text-sm text-muted-foreground">{log.station}</div>
                            </TableCell>
                            <TableCell>
                                <div className="font-medium">{log.partName}</div>
                                <div className="text-sm text-muted-foreground">{log.partNumber || '—'}</div>
                            </TableCell>
                            <TableCell>{log.status || '—'}</TableCell>
                            <TableCell>{log.technicianName || '—'}</TableCell>
                            <TableCell>{log.installCycle.toLocaleString()}</TableCell>
                            <TableCell>{log.removalCycle ? log.removalCycle.toLocaleString() : '—'}</TableCell>
                            <TableCell>{log.removalReason || '—'}</TableCell>
                            <TableCell>{log.totalProductionCount.toLocaleString()}</TableCell>
                            <TableCell>{log.creatorName}</TableCell>
                            <TableCell>{new Date(log.createdAt).toLocaleString('tr-TR')}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
};

const TablePrintDialog = ({
    open,
    onOpenChange,
    children,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    children: React.ReactNode;
}) => {
     const handlePrint = () => {
        const content = renderToStaticMarkup(children);
        const printWindow = window.open('', '', 'height=800,width=1200');
        if (printWindow) {
            printWindow.document.write('<html><head><title>Tablo Yazdır</title>');
            const styles = Array.from(document.styleSheets)
              .map(styleSheet => {
                  try {
                      return Array.from(styleSheet.cssRules)
                          .map(rule => rule.cssText)
                          .join('');
                  } catch (e) {
                      return '';
                  }
              })
              .join('\n');
            printWindow.document.write(`<style>${styles}</style>`);
            printWindow.document.write('</head><body>');
            printWindow.document.write(content);
            printWindow.document.write('</body></html>');
            printWindow.document.close();
            printWindow.focus();
            printWindow.print();
        }
    };
    
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>Tablo Yazdırma Önizlemesi</DialogTitle>
                    <DialogDescription>
                        Aşağıdaki tablo yazdırılacak. Onaylıyorsanız yazdırın.
                    </DialogDescription>
                </DialogHeader>
                <div className="max-h-[60vh] overflow-auto border rounded-md">
                    <div>{children}</div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        Kapat
                    </Button>
                    <Button onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" /> Yazdır
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};


export default function KovanPresTakipPage() {
    const { 
        moldLogs, 
        addMoldLog, 
        updateMoldLog,
        deleteMoldLog,
        machines,
        partMappings,
        workOrders,
        fetchMoldLogs,
        fetchMachines,
        fetchCategories,
        fetchHats,
        fetchDepartments,
        fetchPartMappings,
        fetchWorkOrders,
        hasPermission,
        historyReadErrors,
        dataLoaded 
    } = useStore()
    
    const [searchTerm, setSearchTerm] = React.useState("");
    const [cycleSearchTerm, setCycleSearchTerm] = React.useState("");
    const { toast } = useToast()

    // Dialog States
    const [isDialogOpen, setDialogOpen] = React.useState(false);
    const [editingLog, setEditingLog] = React.useState<MoldLog | null>(null);
    const [isAlertOpen, setIsAlertOpen] = React.useState(false);
    const [logToDelete, setLogToDelete] = React.useState<string | null>(null);
    const [isAnalysisDialogOpen, setAnalysisDialogOpen] = React.useState(false);
    const [isAnalyzing, setIsAnalyzing] = React.useState(false);
    const [analysisResult, setAnalysisResult] = React.useState<MoldAnalysisOutput | null>(null);
    
    // Print Dialog State
    const [logToPrint, setLogToPrint] = React.useState<MoldLog | null>(null);
    const [isFormPrintDialogOpen, setIsFormPrintDialogOpen] = React.useState(false);
    const [isTablePrintDialogOpen, setIsTablePrintDialogOpen] = React.useState(false);

    // Date filter state (Varsayılan Son 7 Gün)
    const [date, setDate] = React.useState<DateRange | undefined>({
      from: new Date(new Date().setDate(new Date().getDate() - 6)),
      to: new Date(),
    });
    
    const workOrderMap = React.useMemo(() => new Map(workOrders.map(wo => [wo.id, wo.id_custom])), [workOrders]);

    const triggerIndividualPrint = (log: MoldLog) => {
        setLogToPrint(log);
        setIsFormPrintDialogOpen(true);
    };

    const canManage = hasPermission('manage_mold_logs');
    React.useEffect(() => {
        if (historyReadErrors.moldLogs) toast({ title: "Kayıtlar güncellenemedi", description: historyReadErrors.moldLogs, variant: "destructive" });
    }, [historyReadErrors.moldLogs, toast]);
    const { brands, addBrand } = useMoldBrands(moldLogs.map(log => log.brand), {
        migrateLegacy: canManage,
    });

    React.useEffect(() => {
        fetchMachines()
        fetchCategories()
        fetchHats()
        fetchDepartments()
        fetchPartMappings()
        fetchWorkOrders()
    }, [fetchMachines, fetchCategories, fetchHats, fetchDepartments, fetchPartMappings, fetchWorkOrders])
    React.useEffect(() => {
        let cancelled = false;
        let release: (() => void) | undefined;
        void fetchMoldLogs(date).then(stop => {
            if (cancelled) stop();
            else release = stop;
        }).catch(() => toast({ title: "Kayıtlar yüklenemedi", variant: "destructive" }));
        return () => { cancelled = true; release?.(); };
    }, [fetchMoldLogs, date, toast])

    
    const filteredLogs = React.useMemo(() => {
        let logs = moldLogs.filter(log => {
            const matchesGeneral = log.machineName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                log.station.toLowerCase().includes(searchTerm.toLowerCase()) ||
                log.partName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (log.partNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                (log.workOrderId && workOrderMap.get(log.workOrderId)?.toLowerCase().includes(searchTerm.toLowerCase()));

            const matchesCycle = cycleSearchTerm === "" || 
                String(log.installCycle).includes(cycleSearchTerm) || 
                (log.removalCycle && String(log.removalCycle).includes(cycleSearchTerm));

            return matchesGeneral && matchesCycle;
        });

        if (date?.from) {
            const fromDate = new Date(date.from);
            fromDate.setHours(0, 0, 0, 0);
            const toDate = date.to ? new Date(date.to) : new Date(date.from);
            toDate.setHours(23, 59, 59, 999);
            logs = logs.filter(log => {
                const logDate = new Date(log.createdAt);
                return logDate >= fromDate && logDate <= toDate;
            });
        }
        
        return logs;
    }, [moldLogs, searchTerm, cycleSearchTerm, date, workOrderMap]);

    const handleOpenDialog = (log: MoldLog | null = null) => {
        setEditingLog(log);
        setDialogOpen(true);
    }

    const handleDeleteClick = (id: string) => {
        setLogToDelete(id);
        setIsAlertOpen(true);
    };

    const handleConfirmDelete = async () => {
        if (logToDelete) {
            await deleteMoldLog(logToDelete);
            toast({ title: "Başarılı", description: "Kayıt başarıyla silindi." });
            setLogToDelete(null);
            setIsAlertOpen(false);
        }
    };
    
    const handleSaveLog = async (data: Partial<MoldLog>) => {
        if (editingLog) {
            await updateMoldLog(editingLog.id, { ...editingLog, ...data });
            toast({ title: "Başarılı", description: "Kayıt güncellendi." });
        } else {
            await addMoldLog(data);
            toast({ title: "Başarılı", description: "Yeni kayıt oluşturuldu." });
        }
        if (data.brand) void addBrand(data.brand).catch(() => {});
    };

    const handleAnalyze = async () => {
        if (moldLogs.length === 0) {
            toast({ title: "Veri Yok", description: "Analiz edilecek kayıt bulunamadı.", variant: "destructive"});
            return;
        }
        setIsAnalyzing(true);
        setAnalysisResult(null);
        setAnalysisDialogOpen(true);
        try {
            const result = await runMoldUsageAnalysis({ logs: moldLogs });
            setAnalysisResult(result);
        } catch (error) {
            console.error("AI analysis failed:", error);
            toast({ title: "Analiz Başarısız", description: "Yapay zeka analizi sırasında bir hata oluştu.", variant: "destructive" });
            setAnalysisDialogOpen(false);
        } finally {
            setIsAnalyzing(false);
        }
    }

    const handleExport = () => {
        if (filteredLogs.length === 0) {
            toast({ title: "Veri Yok", description: "Dışa aktarılacak veri bulunamadı." });
            return;
        }
        const dataToExport = filteredLogs.map(log => ({
            'İş Emri No': log.workOrderId ? workOrderMap.get(log.workOrderId) || 'N/A' : '',
            'Makine Adı': log.machineName,
            'İstasyon': log.station,
            'Parça Adı / Lazer Kodu': log.partName,
            'Parça No': log.partNumber || '—',
            'Marka': log.brand || 'Belirtilmedi',
            'Durum': log.status || 'Belirtilmedi',
            'Takma Tarihi': log.installDate,
            'Takma Koç Döngüsü': log.installCycle,
            'Sökme Tarihi': log.removalDate,
            'Sökme Koç Döngüsü': log.removalCycle || '',
            'Sökme Nedeni': log.removalReason || '',
            'Takan/Söken Kişi': log.technicianName || '',
            'Toplam Üretim Adedi': log.totalProductionCount,
            'Oluşturan': log.creatorName,
            'Oluşturma Tarihi': new Date(log.createdAt).toLocaleString('tr-TR'),
        }));
    
        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Kalıp Zımba Geçmişi");
        
        const colWidths = Object.keys(dataToExport[0]).map(key => ({
            wch: Math.max(key.length, ...dataToExport.map(row => String(row[key as keyof typeof row] || '').length)) + 2
        }));
        worksheet["!cols"] = colWidths;
    
        XLSX.writeFile(workbook, `KovanPresTakip_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    if (!dataLoaded.moldLogs || !dataLoaded.machines || !dataLoaded.categories || !dataLoaded.hats || !dataLoaded.departments) {
        return (
            <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        );
    }

  return (
    <div>
        <Card>
            <CardHeader>
                <CardTitle>Kayıt Geçmişi</CardTitle>
                <CardDescription>Girilen tüm kovan pres zımba kayıtları.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex items-center justify-between py-4">
                    <div className="flex items-center gap-2">
                        <Input
                            placeholder="Kayıtlarda ara..."
                            value={searchTerm}
                            onChange={(event) => setSearchTerm(event.target.value)}
                            className="max-w-sm"
                        />
                        <Input
                            placeholder="Döngü No ara..."
                            value={cycleSearchTerm}
                            onChange={(event) => setCycleSearchTerm(event.target.value)}
                            className="w-[150px]"
                        />
                        <Popover>
                            <PopoverTrigger asChild>
                            <Button
                                id="date"
                                variant={"outline"}
                                className={cn(
                                "w-[260px] justify-start text-left font-normal",
                                !date && "text-muted-foreground"
                                )}
                            >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {date?.from ? (
                                date.to ? (
                                    <>
                                        {format(date.from, "d MMM, yyyy", { locale: tr })} -{" "}
                                        {format(date.to, "d MMM, yyyy", { locale: tr })}
                                    </>
                                ) : (
                                    format(date.from, "d MMM, yyyy", { locale: tr })
                                )
                                ) : (
                                <span>Tarih aralığı seçin</span>
                                )}
                            </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                                initialFocus
                                mode="range"
                                defaultMonth={date?.from}
                                selected={date}
                                onSelect={setDate}
                                numberOfMonths={2}
                                locale={tr}
                            />
                            </PopoverContent>
                        </Popover>
                    </div>
                    <div className="flex gap-2">
                        {canManage && <Button onClick={() => handleOpenDialog()}><PlusCircle className="mr-2 h-4 w-4" /> Yeni Kayıt Oluştur</Button>}
                        <Button onClick={handleAnalyze} variant="outline" disabled={isAnalyzing}>
                            {isAnalyzing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <BrainCircuit className="mr-2 h-4 w-4" />}
                            Analiz
                        </Button>
                        <Button onClick={() => setIsTablePrintDialogOpen(true)} variant="outline" disabled={filteredLogs.length === 0}>
                            <Printer className="mr-2 h-4 w-4" /> Yazdır
                        </Button>
                        <Button onClick={handleExport} variant="outline" disabled={filteredLogs.length === 0}>
                            <Download className="mr-2 h-4 w-4" /> Excel'e Aktar
                        </Button>
                    </div>
                </div>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>İş Emri No</TableHead>
                            <TableHead>Makine / İstasyon</TableHead>
                            <TableHead>Parça Bilgisi</TableHead>
                            <TableHead>Marka</TableHead>
                            <TableHead>Durum</TableHead>
                            <TableHead>Takan/Söken Kişi</TableHead>
                            <TableHead>Takma Döngüsü</TableHead>
                            <TableHead>Sökme Döngüsü</TableHead>
                            <TableHead>Sökme Nedeni</TableHead>
                            <TableHead>Toplam Üretim</TableHead>
                            <TableHead>Giren</TableHead>
                            {canManage && <TableHead className="text-right">Eylemler</TableHead>}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {filteredLogs.map((log) => {
                            return (
                            <TableRow key={log.id}>
                                <TableCell>{log.workOrderId ? workOrderMap.get(log.workOrderId) || 'N/A' : '—'}</TableCell>
                                <TableCell>
                                    <div className="font-medium">{log.machineName}</div>
                                    <div className="text-sm text-muted-foreground">{log.station}</div>
                                </TableCell>
                                <TableCell>
                                    <div className="font-medium">{log.partName}</div>
                                    <div className="text-sm text-muted-foreground">{log.partNumber || '—'}</div>
                                </TableCell>
                                <TableCell>
                                    {log.brand ? (
                                        <Badge variant="outline" className="bg-slate-50 text-slate-700 font-normal text-xs border-slate-200">
                                            {log.brand}
                                        </Badge>
                                    ) : (
                                        <span className="text-slate-400 italic text-xs">-</span>
                                    )}
                                </TableCell>
                                <TableCell>
                                    {log.status && <Badge>{log.status}</Badge>}
                                </TableCell>
                                 <TableCell>{log.technicianName || '—'}</TableCell>
                                <TableCell>
                                    <div>{log.installCycle.toLocaleString()}</div>
                                    {log.installDate && <div className="text-xs text-muted-foreground">{log.installDate}</div>}
                                </TableCell>
                                <TableCell>
                                    <div>{log.removalCycle ? log.removalCycle.toLocaleString() : '—'}</div>
                                    {log.removalDate && <div className="text-xs text-muted-foreground">{log.removalDate}</div>}
                                </TableCell>
                                <TableCell>
                                    {log.removalReason || '—'}
                                </TableCell>
                                <TableCell>{log.totalProductionCount.toLocaleString()}</TableCell>
                                <TableCell>
                                    <div>{log.creatorName}</div>
                                    <div className="text-xs text-muted-foreground">{new Date(log.createdAt).toLocaleString('tr-TR')}</div>
                                </TableCell>
                                {canManage && (
                                    <TableCell className="text-right">
                                        <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button aria-haspopup="true" size="icon" variant="ghost">
                                            <MoreHorizontal className="h-4 w-4" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                            <DropdownMenuItem onSelect={() => handleOpenDialog(log)}>Düzenle</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => triggerIndividualPrint(log)}>
                                                <Printer className="mr-2 h-4 w-4" /> Yazdır
                                            </DropdownMenuItem>
                                            <DropdownMenuItem className="text-destructive focus:text-destructive-foreground" onSelect={() => handleDeleteClick(log.id)}>
                                                <Trash2 className="mr-2 h-4 w-4" /> Sil
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                        </DropdownMenu>
                                    </TableCell>
                                )}
                            </TableRow>
                            )
                        })}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>

        <Dialog open={isDialogOpen} onOpenChange={(open) => {
            if (!open) setEditingLog(null);
            setDialogOpen(open);
        }}>
            <LogDialog
                key={editingLog?.id || 'new'}
                log={editingLog}
                machines={machines}
                partMappings={partMappings}
                workOrders={workOrders}
                brands={brands}
                onSave={handleSaveLog}
                onCancel={() => setDialogOpen(false)}
            />
        </Dialog>

         <Dialog open={isAnalysisDialogOpen} onOpenChange={setAnalysisDialogOpen}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <BrainCircuit /> Yapay Zeka Kalıp/Zımba Analizi
                    </DialogTitle>
                    <DialogDescription>
                    {isAnalyzing
                        ? "Yapay zeka, tüm kayıtları analiz ediyor. Bu işlem birkaç saniye sürebilir."
                        : "Yapay zeka, mevcut kalıp ve zımba kayıtlarını analiz etti."}
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-6 max-h-[60vh] overflow-y-auto pr-4">
                    {isAnalyzing && (
                    <div className="flex flex-col items-center justify-center gap-4 p-8">
                        <Loader2 className="h-10 w-10 animate-spin text-primary" />
                        <p className="text-muted-foreground">Analiz ediliyor, lütfen bekleyin...</p>
                    </div>
                    )}
                    {analysisResult && (
                    <div className="space-y-4">
                        <div>
                            <h3 className="font-semibold mb-2 text-lg">Genel Değerlendirme</h3>
                            <p className="text-sm text-muted-foreground bg-muted/50 p-4 rounded-md whitespace-pre-wrap">{analysisResult.overallAssessment}</p>
                        </div>
                        <div>
                            <h3 className="font-semibold mb-2 text-lg text-blue-600">Önemli Tespitler</h3>
                            <ul className="space-y-2 list-disc list-inside">
                                {analysisResult.keyFindings.map((item, index) => (
                                    <li key={index} className="text-sm text-muted-foreground">{item}</li>
                                ))}
                            </ul>
                        </div>
                        <div>
                            <h3 className="font-semibold mb-2 text-lg text-destructive">Geliştirilecek Alanlar</h3>
                            <ul className="space-y-2 list-disc list-inside">
                                {analysisResult.areasForImprovement.map((item, index) => (
                                    <li key={index} className="text-sm text-muted-foreground">{item}</li>
                                ))}
                            </ul>
                        </div>
                    </div>
                    )}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setAnalysisDialogOpen(false)}>Kapat</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <FormPrintDialog open={isFormPrintDialogOpen} onOpenChange={setIsFormPrintDialogOpen}>
            {logToPrint && <PrintableForm log={logToPrint} />}
        </FormPrintDialog>
        
        <TablePrintDialog open={isTablePrintDialogOpen} onOpenChange={setIsTablePrintDialogOpen}>
            <PrintableTable logs={filteredLogs} workOrders={workOrders} />
        </TablePrintDialog>

        <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
            <AlertDialogContent>
                <AlertDialogHeader>
                <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                <AlertDialogDescription>
                    Bu kayıt kalıcı olarak silinecektir. Bu işlem geri alınamaz.
                </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                <AlertDialogCancel>İptal</AlertDialogCancel>
                <AlertDialogAction onClick={handleConfirmDelete}>Sil</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </div>
  )
}
