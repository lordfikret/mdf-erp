"use client"

import * as React from "react"
import { useStore, type PartMapping, type Machine, type MoldLog, type CupLog, type OrsLog, type LeadcoreLog, type FmjPresLog } from "@/lib/store"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { 
  Calendar as CalendarIcon, 
  Search, 
  Printer, 
  Download, 
  BrainCircuit, 
  Loader2,
  TrendingUp,
  Activity,
  Layers,
  Wrench,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Award,
  Tag
} from "lucide-react"
import { type DateRange } from "react-day-picker"
import { format } from "date-fns"
import { tr } from "date-fns/locale"
import { cn } from "@/lib/utils"
import { useToast } from "@/hooks/use-toast"
import _ from 'lodash';
import * as XLSX from "xlsx"
import { renderToStaticMarkup } from 'react-dom/server';
import { runMoldUsageAnalysis } from "../actions"
import { type MoldAnalysisOutput } from "@/ai/flows/analyze-mold-usage-flow"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"

type CombinedLog = (MoldLog | CupLog | OrsLog | LeadcoreLog | FmjPresLog) & {
  sectionName?: string;
};

const SECTIONS = [
  "Tüm Bölümler",
  "Örs",
  "Cup",
  "Leadcore",
  "FMJ Pres",
  "Kovan Pres",
  "Tırnak Açma",
];

const parseCustomDate = (dateStr?: string) => {
  if (!dateStr) return null;
  
  // Eğer ISO formatındaysa veya tire ile ayrılmışsa (örn. 2026-07-28)
  if (dateStr.includes('-')) {
    const parsed = new Date(dateStr);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  
  // Eğer dd.MM.yyyy formatındaysa (örn. 28.07.2026)
  if (dateStr.includes('.')) {
    const parts = dateStr.split('.');
    if (parts.length === 3) {
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1; // 0-based month
      const year = parseInt(parts[2], 10);
      const parsed = new Date(year, month, day);
      return isNaN(parsed.getTime()) ? null : parsed;
    }
  }

  // Eğer dd/MM/yyyy formatındaysa
  if (dateStr.includes('/')) {
    const parts = dateStr.split('/');
    if (parts.length === 3) {
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      const parsed = new Date(year, month, day);
      return isNaN(parsed.getTime()) ? null : parsed;
    }
  }

  // Fallback
  const parsed = new Date(dateStr);
  return isNaN(parsed.getTime()) ? null : parsed;
};

const calculateDaysDifference = (installStr?: string, removalStr?: string, createdAt?: string) => {
  const startDate = parseCustomDate(installStr) || parseCustomDate(createdAt);
  const endDate = parseCustomDate(removalStr) || new Date();
  
  if (!startDate || !endDate) return 0;
  
  // Sadece tarih kısımlarını karşılaştırmak için saatleri sıfırlayalım
  const start = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  const end = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
  
  const diffTime = end.getTime() - start.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
};

type AnalysisSummary = {
  totalLogs: number;
  totalProduction: number;
  avgProduction: number;
  maxProduction: number;
  minProduction: number;
  scrapCount: number;
  topMachine: string;
  brandCounts: { [brand: string]: number };
  avgDays: number;
};

type MachineStationAnalysis = {
  [machineName: string]: {
    [station: string]: {
      totalProduction: number;
      count: number;
      avgProduction: number;
      maxProduction: number;
      minProduction: number;
      logs: CombinedLog[];
    }
  }
};

const PrintableAnalysis = ({ 
  analysisResult, 
  summary 
}: { 
  analysisResult: MachineStationAnalysis | null,
  summary: AnalysisSummary | null 
}) => {
    if (!analysisResult || !summary) return null;
    return (
        <div className="printable-table printable-landscape bg-white text-black p-6 font-sans">
            <div className="border-b pb-4 mb-6 text-center">
              <h1 className="text-2xl font-bold text-slate-900">Kalıp / Zımba Ömür ve Performans Analiz Raporu</h1>
              <p className="text-xs text-slate-500 mt-1">Rapor Tarihi: {format(new Date(), 'dd.MM.yyyy HH:mm', { locale: tr })}</p>
            </div>

            {/* Özet Metrikler */}
            <div className="grid grid-cols-4 gap-4 mb-6 text-center text-xs">
              <div className="p-3 bg-slate-50 border rounded">
                <span className="text-slate-500 block">Toplam Kayıt</span>
                <strong className="text-base text-slate-900">{summary.totalLogs} Adet</strong>
              </div>
              <div className="p-3 bg-slate-50 border rounded">
                <span className="text-slate-500 block">Toplam Üretim</span>
                <strong className="text-base text-indigo-700">{summary.totalProduction.toLocaleString('tr-TR')}</strong>
              </div>
              <div className="p-3 bg-slate-50 border rounded">
                <span className="text-slate-500 block">Ortalama Ömür</span>
                <strong className="text-base text-emerald-700">{Math.round(summary.avgProduction).toLocaleString('tr-TR')}</strong>
              </div>
              <div className="p-3 bg-slate-50 border rounded">
                <span className="text-slate-500 block">Hurda Sayısı</span>
                <strong className="text-base text-red-600">{summary.scrapCount} Adet</strong>
              </div>
            </div>

            {Object.entries(analysisResult).map(([machineName, stations]) => (
                <div key={machineName} className="mb-6 page-break-after">
                    <h2 className="text-lg font-bold mb-2 border-b pb-1 text-indigo-900">{machineName}</h2>
                    <Table className="text-xs">
                        <TableHeader>
                            <TableRow className="bg-slate-100">
                                <TableHead className="font-bold text-slate-800">İstasyon</TableHead>
                                <TableHead className="font-bold text-slate-800">Toplam Üretim</TableHead>
                                <TableHead className="font-bold text-slate-800">Kullanım Sayısı</TableHead>
                                <TableHead className="font-bold text-slate-800">Ortalama Ömür</TableHead>
                                <TableHead className="font-bold text-slate-800">Max Üretim</TableHead>
                                <TableHead className="font-bold text-slate-800">Min Üretim</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {Object.entries(stations).map(([stationName, data]) => (
                                <TableRow key={stationName}>
                                    <TableCell className="font-semibold">{stationName}</TableCell>
                                    <TableCell>{data.totalProduction.toLocaleString('tr-TR')}</TableCell>
                                    <TableCell>{data.count} kez</TableCell>
                                    <TableCell>{Math.round(data.avgProduction).toLocaleString('tr-TR')}</TableCell>
                                    <TableCell className="text-emerald-600 font-semibold">{data.maxProduction.toLocaleString('tr-TR')}</TableCell>
                                    <TableCell className="text-red-600 font-semibold">{data.minProduction.toLocaleString('tr-TR')}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            ))}
        </div>
    );
};

const PrintDialog = ({ open, onOpenChange, children }: { open: boolean, onOpenChange: (open: boolean) => void, children: React.ReactNode }) => {
    const handlePrint = () => {
        const content = renderToStaticMarkup(children);
        const printWindow = window.open('', '', 'height=800,width=1200');
        if (printWindow) {
            printWindow.document.write('<html><head><title>Kalıp Zımba Analiz Raporu</title>');
            const styles = Array.from(document.styleSheets).map(s => { try { return Array.from(s.cssRules).map(r => r.cssText).join('') } catch { return '' }}).join('\n');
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
            <DialogContent className="sm:max-w-4xl">
                <DialogHeader><DialogTitle>Rapor Yazdırma Önizlemesi</DialogTitle></DialogHeader>
                <div className="max-h-[60vh] overflow-auto border rounded-md">{children}</div>
                <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button><Button onClick={handlePrint}><Printer className="mr-2 h-4 w-4" /> Yazdır</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default function KalipZimbaOmurleriPage() {
    const { 
        moldLogs,
        cupLogs,
        orsLogs,
        leadcoreLogs,
        fmjPresLogs,
        partMappings,
        machines,
        fetchMoldLogs,
        fetchCupLogs,
        fetchOrsLogs,
        fetchLeadcoreLogs,
        fetchFmjPresLogs,
        fetchPartMappings,
        fetchMachines,
        historyReadErrors,
        dataLoaded
    } = useStore()
    const { toast } = useToast();

    // Filters State (Varsayılan Son 30 Gün)
    const [date, setDate] = React.useState<DateRange | undefined>({
        from: new Date(new Date().setDate(new Date().getDate() - 30)),
        to: new Date(),
    });
    
    const [selectedSection, setSelectedSection] = React.useState<string>("Tüm Bölümler");
    const [selectedPartId, setSelectedPartId] = React.useState<string>("all");
    const [selectedMachine, setSelectedMachine] = React.useState<string>("all");
    const [isProcessing, setIsProcessing] = React.useState(false);

    const [analysisResult, setAnalysisResult] = React.useState<MachineStationAnalysis | null>(null);
    const [analysisSummary, setAnalysisSummary] = React.useState<AnalysisSummary | null>(null);
    const [filteredLogsForAnalysis, setFilteredLogsForAnalysis] = React.useState<CombinedLog[]>([]);
    
    // AI Dialog
    const [isAnalysisDialogOpen, setAnalysisDialogOpen] = React.useState(false);
    const [isAnalyzing, setIsAnalyzing] = React.useState(false);
    const [aiAnalysisResult, setAiAnalysisResult] = React.useState<MoldAnalysisOutput | null>(null);
    
    // Print Dialog
    const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);

    React.useEffect(() => {
        fetchPartMappings()
        fetchMachines()
    }, [fetchPartMappings, fetchMachines])

    React.useEffect(() => {
        let cancelled = false;
        const releases: Array<() => void> = [];
        for (const fetchLogs of [fetchMoldLogs, fetchCupLogs, fetchOrsLogs, fetchLeadcoreLogs, fetchFmjPresLogs]) {
            void fetchLogs(date).then(stop => {
                if (cancelled) stop();
                else releases.push(stop);
            }).catch(() => toast({ title: "Analiz kayıtları yüklenemedi", variant: "destructive" }));
        }
        return () => { cancelled = true; releases.forEach(stop => stop()); };
    }, [fetchMoldLogs, fetchCupLogs, fetchOrsLogs, fetchLeadcoreLogs, fetchFmjPresLogs, date, toast])
    
    // Tüm logların birleştirilmesi (bölüm ismiyle etiketlenmiş)
    const allLogs = React.useMemo(() => {
        return [
            ...moldLogs.map(l => ({ ...l, sectionName: 'Kovan Pres' })),
            ...cupLogs.map(l => ({ ...l, sectionName: 'Cup' })),
            ...orsLogs.map(l => ({ ...l, sectionName: 'Örs' })),
            ...leadcoreLogs.map(l => ({ ...l, sectionName: 'Leadcore' })),
            ...fmjPresLogs.map(l => ({ ...l, sectionName: 'FMJ Pres' })),
        ];
    }, [moldLogs, cupLogs, orsLogs, leadcoreLogs, fmjPresLogs]);

    // Seçilen Bölüme göre parça listesi filtreleme
    const filteredPartMappings = React.useMemo(() => {
        if (selectedSection === "Tüm Bölümler") {
            return partMappings;
        }
        return partMappings.filter(p => p.section === selectedSection);
    }, [partMappings, selectedSection]);

    // Bölüm değiştiğinde parça seçimini sıfırla
    const handleSectionChange = (val: string) => {
        setSelectedSection(val);
        setSelectedPartId("all");
    };

    const handleAnalyze = () => {
        if (['moldLogs', 'cupLogs', 'orsLogs', 'leadcoreLogs', 'fmjPresLogs'].some(name => !dataLoaded[name as keyof typeof dataLoaded] || historyReadErrors[name as keyof typeof historyReadErrors])) {
            toast({ title: 'Analiz verileri hazır değil', description: 'Seçili aralığın kayıtları yüklenmeden veya okuma hatası giderilmeden analiz yapılmaz.', variant: 'destructive' });
            return;
        }
        if (!date?.from) {
            toast({
                title: "Eksik Bilgi",
                description: "Lütfen bir tarih aralığı seçin.",
                variant: "destructive"
            });
            return;
        }
        
        setIsProcessing(true);
        setAnalysisResult(null);
        setAnalysisSummary(null);

        const fromDate = new Date(date.from);
        fromDate.setHours(0, 0, 0, 0);
        const toDate = date.to ? new Date(date.to) : new Date(date.from);
        toDate.setHours(23, 59, 59, 999);

        // Bölüm ve Parça Filtreleme
        let filteredLogs = allLogs.filter(log => {
            const logDate = new Date(log.createdAt);
            const inDateRange = logDate >= fromDate && logDate <= toDate;
            
            const matchesSection = selectedSection === "Tüm Bölümler" || log.sectionName === selectedSection;
            
            let matchesPart = true;
            if (selectedPartId !== "all") {
                const targetPart = partMappings.find(p => p.id === selectedPartId);
                if (targetPart) {
                    matchesPart = log.partName === targetPart.partName;
                }
            }

            let matchesMachine = true;
            if (selectedMachine !== "all") {
                matchesMachine = log.machineName === selectedMachine;
            }

            return inDateRange && matchesSection && matchesPart && matchesMachine;
        });

        setFilteredLogsForAnalysis(filteredLogs);

        if (filteredLogs.length === 0) {
            setIsProcessing(false);
            setAnalysisResult({});
            return;
        }

        // Özet Metriklerin Hesaplanması
        const totalLogs = filteredLogs.length;
        const totalProduction = _.sumBy(filteredLogs, 'totalProductionCount');
        const avgProduction = totalLogs > 0 ? totalProduction / totalLogs : 0;
        const productions = filteredLogs.map(l => l.totalProductionCount);
        const maxProduction = _.max(productions) || 0;
        const minProduction = _.min(productions) || 0;
        const scrapCount = filteredLogs.filter(l => l.status === 'Hurda').length;

        // En çok kayıt olan makine
        const machineCounts = _.countBy(filteredLogs, 'machineName');
        const topMachine = Object.keys(machineCounts).reduce((a, b) => machineCounts[a] > machineCounts[b] ? a : b, '-');

        // Marka Dağılımı
        const brandCounts: { [brand: string]: number } = {};
        filteredLogs.forEach(l => {
            const b = l.brand || 'Belirtilmedi';
            brandCounts[b] = (brandCounts[b] || 0) + 1;
        });

        // Ortalama Kullanım Süresi Hesaplama
        const totalDays = _.sumBy(filteredLogs, log => calculateDaysDifference(log.installDate, log.removalDate, log.createdAt));
        const avgDays = totalLogs > 0 ? totalDays / totalLogs : 0;

        setAnalysisSummary({
            totalLogs,
            totalProduction,
            avgProduction,
            maxProduction,
            minProduction,
            scrapCount,
            topMachine,
            brandCounts,
            avgDays
        });

        // Makine ve İstasyon Bazlı Detay Gruplama
        const result: MachineStationAnalysis = {};
        const groupedByMachine = _.groupBy(filteredLogs, 'machineName');

        Object.entries(groupedByMachine).forEach(([machineName, mLogs]) => {
            result[machineName] = {};
            const groupedByStation = _.groupBy(mLogs, 'station');
            Object.entries(groupedByStation).forEach(([stationName, sLogs]) => {
                const prods = sLogs.map(l => l.totalProductionCount);
                const sumProd = _.sum(prods);
                const count = sLogs.length;
                result[machineName][stationName] = {
                    totalProduction: sumProd,
                    count,
                    avgProduction: count > 0 ? sumProd / count : 0,
                    maxProduction: count > 0 ? _.max(prods) || 0 : 0,
                    minProduction: count > 0 ? _.min(prods) || 0 : 0,
                    logs: sLogs
                };
            });
        });

        setAnalysisResult(result);
        setIsProcessing(false);
    }
    
    const handleAiAnalyze = async () => {
        if (filteredLogsForAnalysis.length === 0) {
            toast({ title: "Veri Yok", description: "Analiz edilecek kayıt bulunamadı.", variant: "destructive"});
            return;
        }
        setIsAnalyzing(true);
        setAiAnalysisResult(null);
        setAnalysisDialogOpen(true);
        try {
            const result = await runMoldUsageAnalysis({ logs: filteredLogsForAnalysis });
            setAiAnalysisResult(result);
        } catch (error) {
            console.error("AI analysis failed:", error);
            toast({ title: "Analiz Başarısız", description: "Yapay zeka analizi sırasında bir hata oluştu.", variant: "destructive" });
            setAnalysisDialogOpen(false);
        } finally {
            setIsAnalyzing(false);
        }
    }

    const handleExport = () => {
        if (!analysisResult || !analysisSummary) {
            toast({ title: "Veri Yok", description: "Dışa aktarılacak analiz sonucu bulunamadı." });
            return;
        }

        const dataToExport = filteredLogsForAnalysis.map(log => ({
            'Bölüm': log.sectionName || '-',
            'Makine Adı': log.machineName,
            'İstasyon': log.station,
            'Parça Adı': log.partName,
            'Marka': log.brand || 'Belirtilmedi',
            'Parça Kodu': log.partNumber || '-',
            'Durum': log.status || 'Aktif/Normal',
            'Takma Döngüsü': log.installCycle,
            'Takma Tarihi': log.installDate || '-',
            'Sökme Döngüsü': log.removalCycle || '-',
            'Sökme Tarihi': log.removalDate || '-',
            'Sökme Nedeni': log.removalReason || '-',
            'Kullanım Süresi (Gün)': calculateDaysDifference(log.installDate, log.removalDate, log.createdAt),
            'Toplam Üretim': log.totalProductionCount,
            'Takan/Söken Kişi': log.technicianName || '-',
            'Kaydı Giren': log.creatorName || '-',
            'Kayıt Tarihi': format(new Date(log.createdAt), 'dd.MM.yyyy HH:mm')
        }));

        if (dataToExport.length === 0) {
            toast({ title: "Veri Yok", description: "Dışa aktarılacak veri bulunamadı." });
            return;
        }
    
        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Ömür Analizi");
        
        const colWidths = Object.keys(dataToExport[0]).map(key => ({
            wch: Math.max(key.length, ...dataToExport.map(row => String(row[key as keyof typeof row] || '').length)) + 2
        }));
        worksheet["!cols"] = colWidths;
    
        XLSX.writeFile(workbook, `KalipZimbaOmurAnalizi_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    return (
        <div className="space-y-6 pb-12">
            {/* Filtre ve Arama Paneli */}
            <Card className="border-slate-200 shadow-sm">
                <CardHeader className="bg-slate-50/50 pb-4 border-b">
                    <div className="flex items-center gap-2">
                        <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                            <Activity className="h-5 w-5" />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-bold text-slate-900">Kalıp ve Zımba Ömür Analizi & Performans Raporu</CardTitle>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                        {/* Tarih Aralığı */}
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-700">Tarih Aralığı</Label>
                            <Popover>
                                <PopoverTrigger asChild>
                                <Button
                                    id="date"
                                    variant={"outline"}
                                    className={cn(
                                    "w-full justify-start text-left font-normal h-9 text-xs bg-white border-slate-200",
                                    !date && "text-slate-400"
                                    )}
                                >
                                    <CalendarIcon className="mr-2 h-4 w-4 text-indigo-600" />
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

                        {/* 1. Bölüm Seçimi */}
                        <div className="space-y-1.5">
                            <Label htmlFor="sectionSelect" className="text-xs font-semibold text-slate-700">1. Bölüm Seçiniz</Label>
                            <Select value={selectedSection} onValueChange={handleSectionChange}>
                                <SelectTrigger id="sectionSelect" className="h-9 text-xs bg-white"><SelectValue placeholder="Bölüm Seçin" /></SelectTrigger>
                                <SelectContent>
                                    {SECTIONS.map(sec => (
                                        <SelectItem key={sec} value={sec} className="text-xs">{sec}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* 2. Parça Seçimi (Bölüme göre filtrelenmiş) */}
                        <div className="space-y-1.5">
                            <Label htmlFor="partNameSelect" className="text-xs font-semibold text-slate-700">2. Parça Adı</Label>
                            <Select value={selectedPartId} onValueChange={setSelectedPartId}>
                                <SelectTrigger id="partNameSelect" className="h-9 text-xs bg-white"><SelectValue placeholder="Tüm Parçalar" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all" className="text-xs font-medium text-indigo-600">Tüm Parçalar ({filteredPartMappings.length})</SelectItem>
                                    {filteredPartMappings.map(part => (
                                        <SelectItem key={part.id} value={part.id} className="text-xs">
                                            {part.partName} [{part.partPrefix}]
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Makine Seçimi */}
                        <div className="space-y-1.5">
                            <Label htmlFor="machineName" className="text-xs font-semibold text-slate-700">3. Makine (İsteğe Bağlı)</Label>
                            <Select value={selectedMachine} onValueChange={setSelectedMachine}>
                                <SelectTrigger id="machineName" className="h-9 text-xs bg-white"><SelectValue placeholder="Tüm Makineler" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all" className="text-xs">Tüm Makineler</SelectItem>
                                    {machines.map(m => <SelectItem key={m.id} value={m.name} className="text-xs">{m.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {/* Butonlar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 mt-5 pt-4 border-t border-slate-100">
                        <div className="flex items-center gap-2">
                            <Button onClick={handleAnalyze} disabled={isProcessing} className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-9 font-medium shadow-sm">
                                {isProcessing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Search className="mr-1.5 h-4 w-4" />}
                                Analiz Et ve Raporla
                            </Button>

                            <Button variant="outline" onClick={handleAiAnalyze} disabled={!analysisResult || isAnalyzing} className="text-xs h-9 border-indigo-200 text-indigo-700 hover:bg-indigo-50">
                                {isAnalyzing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin"/> : <BrainCircuit className="mr-1.5 h-4 w-4 text-indigo-600" />} Yapay Zeka Özeti
                            </Button>
                        </div>

                        <div className="flex items-center gap-2">
                            <Button variant="outline" onClick={handleExport} disabled={!analysisResult} className="text-xs h-9">
                                <Download className="mr-1.5 h-4 w-4 text-emerald-600" /> Excel'e Aktar
                            </Button>
                            <Button variant="outline" onClick={() => setIsPrintDialogOpen(true)} disabled={!analysisResult} className="text-xs h-9">
                                <Printer className="mr-1.5 h-4 w-4 text-slate-600" /> Yazdır
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* YÜKLENİYOR DURUMU */}
            {isProcessing && (
                <div className="flex flex-col items-center justify-center h-64 bg-white rounded-xl border p-8 space-y-3">
                    <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
                    <p className="text-sm font-medium text-slate-600">Veriler taranıyor ve ömür analizi hesaplanıyor...</p>
                </div>
            )}

            {/* SONUÇ BULUNAMADI */}
            {analysisResult && Object.keys(analysisResult).length === 0 && !isProcessing && (
                <Card className="border-slate-200 shadow-sm">
                    <CardContent className="p-12 text-center space-y-3">
                        <Wrench className="h-10 w-10 text-slate-300 mx-auto" />
                        <p className="text-sm font-medium text-slate-700">Seçilen kriterlere ve tarih aralığına uygun kayıt bulunamadı.</p>
                        <p className="text-xs text-slate-400">Tarih aralığını genişletebilir veya farklı bir bölüm/parça seçebilirsiniz.</p>
                    </CardContent>
                </Card>
            )}

            {/* ANALİZ DETAYLARI & ÖZET KARTLAR */}
            {analysisResult && analysisSummary && Object.keys(analysisResult).length > 0 && !isProcessing && (
                <div className="space-y-6">
                    {/* ÖZET KARTLAR (KPI) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                        <Card className="border-slate-200/80 shadow-sm bg-gradient-to-br from-indigo-50/50 to-white">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div className="space-y-1">
                                    <span className="text-[11px] font-semibold uppercase text-indigo-600 tracking-wider">Toplam Kayıt</span>
                                    <div className="text-2xl font-bold text-slate-900">{analysisSummary.totalLogs} <span className="text-xs font-normal text-slate-500">Adet</span></div>
                                    <span className="text-[11px] text-slate-500 block">Kalıp/Zımba Değişimi</span>
                                </div>
                                <div className="p-3 bg-indigo-100/80 rounded-xl text-indigo-700">
                                    <Layers className="h-6 w-6" />
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-slate-200/80 shadow-sm bg-gradient-to-br from-emerald-50/50 to-white">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div className="space-y-1">
                                    <span className="text-[11px] font-semibold uppercase text-emerald-600 tracking-wider">Toplam Basım / Üretim</span>
                                    <div className="text-2xl font-bold text-slate-900">{analysisSummary.totalProduction.toLocaleString('tr-TR')}</div>
                                    <span className="text-[11px] text-slate-500 block">Toplam Basılan Döngü</span>
                                </div>
                                <div className="p-3 bg-emerald-100/80 rounded-xl text-emerald-700">
                                    <TrendingUp className="h-6 w-6" />
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-slate-200/80 shadow-sm bg-gradient-to-br from-blue-50/50 to-white">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div className="space-y-1">
                                    <span className="text-[11px] font-semibold uppercase text-blue-600 tracking-wider">Ortalama Kullanım Ömrü</span>
                                    <div className="text-2xl font-bold text-slate-900">{Math.round(analysisSummary.avgProduction).toLocaleString('tr-TR')}</div>
                                    <span className="text-[11px] text-slate-500 block">Parça Başına Ortalama</span>
                                </div>
                                <div className="p-3 bg-blue-100/80 rounded-xl text-blue-700">
                                    <Clock className="h-6 w-6" />
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-slate-200/80 shadow-sm bg-gradient-to-br from-amber-50/50 to-white">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div className="space-y-1">
                                    <span className="text-[11px] font-semibold uppercase text-amber-600 tracking-wider">En Yüksek Performans</span>
                                    <div className="text-2xl font-bold text-slate-900">{analysisSummary.maxProduction.toLocaleString('tr-TR')}</div>
                                    <span className="text-[11px] text-slate-500 block">Tek Parçada Rekor Üretim</span>
                                </div>
                                <div className="p-3 bg-amber-100/80 rounded-xl text-amber-700">
                                    <Award className="h-6 w-6" />
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* MARKA & MAKİNE DAĞILIMI ÖZETİ */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <Card className="border-slate-200 shadow-sm">
                            <CardHeader className="py-3 px-4 bg-slate-50/60 border-b">
                                <CardTitle className="text-xs font-bold text-slate-800 flex items-center gap-2">
                                    <Tag className="h-3.5 w-3.5 text-indigo-600" /> Marka Kullanım Dağılımı
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-4 space-y-2">
                                {Object.entries(analysisSummary.brandCounts).map(([brand, count]) => (
                                    <div key={brand} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-0">
                                        <span className="font-semibold text-slate-700">{brand}</span>
                                        <Badge variant="secondary" className="bg-indigo-50 text-indigo-700 font-mono">
                                            {count} Parça (%{Math.round((count / analysisSummary.totalLogs) * 100)})
                                        </Badge>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>

                        <Card className="border-slate-200 shadow-sm col-span-2">
                            <CardHeader className="py-3 px-4 bg-slate-50/60 border-b">
                                <CardTitle className="text-xs font-bold text-slate-800 flex items-center gap-2">
                                    <Activity className="h-3.5 w-3.5 text-indigo-600" /> Analiz Edilen Bölüm ve Parça Özeti
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-4 text-xs space-y-2">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">Seçilen Bölüm</span>
                                        <span className="text-slate-900 font-bold">{selectedSection}</span>
                                    </div>
                                    <div>
                                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">En Yoğun Kullanılan Makine</span>
                                        <span className="text-indigo-600 font-bold">{analysisSummary.topMachine}</span>
                                    </div>
                                    <div>
                                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">Ortalama Kullanım Süresi</span>
                                        <span className="text-indigo-700 font-bold">{analysisSummary.avgDays.toFixed(1)} Gün</span>
                                    </div>
                                    <div>
                                        <span className="text-slate-400 block text-[10px] uppercase font-semibold text-red-600">Hurdaya Ayrılan Parça</span>
                                        <span className="text-red-600 font-bold">{analysisSummary.scrapCount} Adet</span>
                                    </div>
                                    <div>
                                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">En Düşük Üretim Performansı</span>
                                        <span className="text-slate-900 font-bold">{analysisSummary.minProduction.toLocaleString('tr-TR')} Adet</span>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* MAKİNE & İSTASYON BAZLI DETAYLI LİSTE */}
                    <div className="space-y-6">
                        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                            <Wrench className="h-5 w-5 text-indigo-600" /> Makine ve İstasyon Bazlı Kullanım Ömürleri
                        </h2>

                        {Object.entries(analysisResult).map(([machineName, stations]) => (
                            <Card key={machineName} className="border-slate-200 shadow-sm overflow-hidden">
                                <CardHeader className="bg-slate-900 text-white py-3 px-5 flex flex-row items-center justify-between">
                                    <CardTitle className="text-sm font-bold flex items-center gap-2">
                                        <span>{machineName}</span>
                                    </CardTitle>
                                    <Badge className="bg-indigo-500/30 text-indigo-200 border-indigo-400/40 text-[11px]">
                                        {Object.keys(stations).length} İstasyon Kullanıldı
                                    </Badge>
                                </CardHeader>
                                <CardContent className="p-4 space-y-4 bg-slate-50/40">
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {Object.entries(stations).map(([stationName, data]) => (
                                            <Card key={stationName} className="border-slate-200 bg-white shadow-sm hover:border-indigo-200 transition-colors">
                                                <CardHeader className="pb-2 bg-slate-50/80 border-b py-2.5 px-4 flex flex-row items-center justify-between">
                                                    <CardTitle className="text-xs font-bold text-slate-800">{stationName}</CardTitle>
                                                    <Badge variant="outline" className="text-[10px] font-semibold bg-white text-indigo-700 border-indigo-200">
                                                        {data.count} Değişim
                                                    </Badge>
                                                </CardHeader>
                                                <CardContent className="p-4 space-y-2.5 text-xs">
                                                    <div className="flex justify-between items-center border-b border-slate-100 pb-1.5">
                                                        <span className="text-slate-500">Toplam Üretim:</span>
                                                        <span className="font-bold text-slate-900 text-sm">{data.totalProduction.toLocaleString('tr-TR')}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center border-b border-slate-100 pb-1.5">
                                                        <span className="text-slate-500">Ortalama Ömür:</span>
                                                        <span className="font-semibold text-indigo-600">{Math.round(data.avgProduction).toLocaleString('tr-TR')}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center border-b border-slate-100 pb-1.5">
                                                        <span className="text-slate-500">Maksimum Ömür:</span>
                                                        <span className="font-semibold text-emerald-600">{data.maxProduction.toLocaleString('tr-TR')}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center">
                                                        <span className="text-slate-500">Minimum Ömür:</span>
                                                        <span className="font-semibold text-red-600">{data.minProduction.toLocaleString('tr-TR')}</span>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}
                                    </div>

                                    {/* KULLANIM VE DEĞİŞİM KRONOLOJİSİ TABLOSU */}
                                    <div className="border rounded-lg bg-white overflow-hidden mt-4">
                                        <div className="bg-slate-100/60 p-3 border-b text-xs font-bold text-slate-700">
                                            {machineName} - Parça Kullanım ve Değişim Tarihleri ({Object.values(stations).flatMap(s => s.logs).length} Kayıt)
                                        </div>
                                        <Table className="text-xs">
                                            <TableHeader className="bg-slate-50">
                                                <TableRow>
                                                    <TableHead className="font-semibold text-slate-700">Bölüm</TableHead>
                                                    <TableHead className="font-semibold text-slate-700">İstasyon</TableHead>
                                                    <TableHead className="font-semibold text-slate-700">Parça Adı</TableHead>
                                                    <TableHead className="font-semibold text-slate-700">Marka</TableHead>
                                                    <TableHead className="font-semibold text-slate-700">Parça Kodu</TableHead>
                                                    <TableHead className="font-semibold text-slate-700">Takma Tarihi / Döngü</TableHead>
                                                    <TableHead className="font-semibold text-slate-700">Sökme Tarihi / Döngü</TableHead>
                                                    <TableHead className="font-semibold text-slate-700">Kullanım Süresi</TableHead>
                                                    <TableHead className="font-semibold text-slate-700">Sökme Nedeni</TableHead>
                                                    <TableHead className="font-semibold text-slate-700">Takan / Söken</TableHead>
                                                    <TableHead className="font-semibold text-slate-700">Giren</TableHead>
                                                    <TableHead className="font-semibold text-slate-700 text-right">Üretim Miktarı</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {Object.values(stations).flatMap(s => s.logs).map(log => (
                                                    <TableRow key={log.id} className="hover:bg-slate-50/80">
                                                        <TableCell className="font-medium text-slate-900">{log.sectionName || '-'}</TableCell>
                                                        <TableCell>{log.station}</TableCell>
                                                        <TableCell className="font-medium">{log.partName}</TableCell>
                                                        <TableCell>
                                                            {log.brand ? (
                                                                <Badge variant="outline" className="bg-slate-50 text-slate-700 font-normal text-[11px]">
                                                                    {log.brand}
                                                                </Badge>
                                                            ) : <span className="text-slate-400 italic text-[11px]">-</span>}
                                                        </TableCell>
                                                        <TableCell className="font-mono text-indigo-700 font-semibold">{log.partNumber || '-'}</TableCell>
                                                        <TableCell>
                                                            <div>{log.installDate || '-'}</div>
                                                            <div className="text-[10px] text-slate-400">Döngü: {log.installCycle.toLocaleString()}</div>
                                                        </TableCell>
                                                        <TableCell>
                                                            <div>{log.removalDate || '-'}</div>
                                                            <div className="text-[10px] text-slate-400">Döngü: {log.removalCycle ? log.removalCycle.toLocaleString() : '-'}</div>
                                                        </TableCell>
                                                        <TableCell>
                                                            <div className="font-semibold text-slate-800">
                                                                {calculateDaysDifference(log.installDate, log.removalDate, log.createdAt)} Gün
                                                            </div>
                                                            {!log.removalDate && (
                                                                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[9px] font-normal h-4 py-0 px-1 mt-0.5 inline-flex items-center">
                                                                    Aktif
                                                                </Badge>
                                                            )}
                                                        </TableCell>
                                                        <TableCell>
                                                            {log.removalReason ? (
                                                                <Badge variant="secondary" className="bg-amber-50 text-amber-700 text-[10px]">
                                                                    {log.removalReason}
                                                                </Badge>
                                                            ) : <span className="text-slate-400">-</span>}
                                                        </TableCell>
                                                        <TableCell>{log.technicianName || '-'}</TableCell>
                                                        <TableCell>{log.creatorName || '-'}</TableCell>
                                                        <TableCell className="text-right font-bold text-indigo-600">
                                                            {log.totalProductionCount.toLocaleString('tr-TR')}
                                                        </TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                </div>
            )}

            {/* AI ANALİZ DİALOGU */}
            <Dialog open={isAnalysisDialogOpen} onOpenChange={setAnalysisDialogOpen}>
                <DialogContent className="sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-indigo-600">
                            <BrainCircuit className="h-5 w-5" /> Yapay Zeka Kalıp/Zımba Analiz Raporu
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-500">
                        {isAnalyzing ? "Yapay zeka tüm verileri tarayarak ömür ve aşınma analizini yapıyor..." : "Mevcut kalıp/zımba kullanım verilerinin yapay zeka tarafından çıkarılan özet tespiti."}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-6 max-h-[60vh] overflow-y-auto pr-2">
                        {isAnalyzing ? (
                        <div className="flex flex-col items-center justify-center gap-4 p-8">
                            <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
                            <p className="text-xs text-slate-500">Analiz ediliyor, lütfen bekleyin...</p>
                        </div>
                        ) : aiAnalysisResult && (
                        <div className="space-y-4">
                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                                <h3 className="font-bold mb-2 text-sm text-slate-900">Genel Değerlendirme</h3>
                                <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">{aiAnalysisResult.overallAssessment}</p>
                            </div>
                            <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-100">
                                <h3 className="font-bold mb-2 text-sm text-indigo-900 flex items-center gap-1.5">
                                    <CheckCircle2 className="h-4 w-4 text-indigo-600" /> Önemli Tespitler
                                </h3>
                                <ul className="space-y-1.5 list-disc list-inside">
                                    {aiAnalysisResult.keyFindings.map((item, index) => (
                                        <li key={index} className="text-xs text-indigo-950">{item}</li>
                                    ))}
                                </ul>
                            </div>
                            <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-100">
                                <h3 className="font-bold mb-2 text-sm text-amber-900 flex items-center gap-1.5">
                                    <AlertTriangle className="h-4 w-4 text-amber-600" /> Geliştirilecek Alanlar & Tavsiyeler
                                </h3>
                                <ul className="space-y-1.5 list-disc list-inside">
                                    {aiAnalysisResult.areasForImprovement.map((item, index) => (
                                        <li key={index} className="text-xs text-amber-950">{item}</li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setAnalysisDialogOpen(false)} className="h-9 text-xs">Kapat</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <PrintDialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
                <PrintableAnalysis analysisResult={analysisResult} summary={analysisSummary} />
            </PrintDialog>
        </div>
    );
}
