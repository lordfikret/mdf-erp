"use client"

import * as React from "react"
import { useStore, type PartMapping, type Machine, type MoldLog, type CupLog, type OrsLog, type LeadcoreLog, type FmjPresLog } from "@/lib/store"
import {
  Card,
  CardContent,
  CardDescription,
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
  SelectGroup,
  SelectLabel
} from "@/components/ui/select"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { Calendar as CalendarIcon, Search, Printer, Download, BrainCircuit, Loader2 } from "lucide-react"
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


type CombinedLog = MoldLog | CupLog | OrsLog | LeadcoreLog | FmjPresLog;

type AnalysisResult = {
  [machineName: string]: {
    [station: string]: {
      totalProduction: number;
      count: number;
      avgProduction: number;
      maxProduction: number;
      minProduction: number;
    }
  }
}

const PrintableAnalysis = ({ analysisResult }: { analysisResult: AnalysisResult | null }) => {
    if (!analysisResult) return null;
    return (
        <div className="printable-table printable-landscape bg-white text-black p-4">
            <h1 className="text-2xl font-bold mb-4 text-center">Kalıp Zımba Ömür Analizi Raporu</h1>
            {Object.entries(analysisResult).map(([machineName, stations]) => (
                <div key={machineName} className="mb-6 page-break-after">
                    <h2 className="text-xl font-semibold mb-2 border-b pb-1">{machineName}</h2>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>İstasyon</TableHead>
                                <TableHead>Toplam Üretim</TableHead>
                                <TableHead>Parça Kullanım Sayısı</TableHead>
                                <TableHead>Ortalama Üretim</TableHead>
                                <TableHead>En Yüksek Üretim</TableHead>
                                <TableHead>En Düşük Üretim</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {Object.entries(stations).map(([stationName, data]) => (
                                <TableRow key={stationName}>
                                    <TableCell>{stationName}</TableCell>
                                    <TableCell>{data.totalProduction.toLocaleString('tr-TR')}</TableCell>
                                    <TableCell>{data.count.toLocaleString('tr-TR')}</TableCell>
                                    <TableCell>{Math.round(data.avgProduction).toLocaleString('tr-TR')}</TableCell>
                                    <TableCell>{data.maxProduction.toLocaleString('tr-TR')}</TableCell>
                                    <TableCell>{data.minProduction.toLocaleString('tr-TR')}</TableCell>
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
            printWindow.document.write('<html><head><title>Rapor Yazdır</title>');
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
        dataLoaded
    } = useStore()
    const { toast } = useToast();

    // Filters State
    const [date, setDate] = React.useState<DateRange | undefined>({
        from: new Date(new Date().setMonth(new Date().getMonth() - 1)),
        to: new Date(),
    });
    const [selectedPartId, setSelectedPartId] = React.useState<string>("all");
    const [selectedMachine, setSelectedMachine] = React.useState<string>("all");
    const [isProcessing, setIsProcessing] = React.useState(false);

    const [analysisResult, setAnalysisResult] = React.useState<AnalysisResult | null>(null);
    const [filteredLogsForAnalysis, setFilteredLogsForAnalysis] = React.useState<CombinedLog[]>([]);
    
    // AI Dialog
    const [isAnalysisDialogOpen, setAnalysisDialogOpen] = React.useState(false);
    const [isAnalyzing, setIsAnalyzing] = React.useState(false);
    const [aiAnalysisResult, setAiAnalysisResult] = React.useState<MoldAnalysisOutput | null>(null);
    
    // Print Dialog
    const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);

    React.useEffect(() => {
        fetchMoldLogs()
        fetchCupLogs()
        fetchOrsLogs()
        fetchLeadcoreLogs()
        fetchFmjPresLogs()
        fetchPartMappings()
        fetchMachines()
    }, [fetchMoldLogs, fetchCupLogs, fetchOrsLogs, fetchLeadcoreLogs, fetchFmjPresLogs, fetchPartMappings, fetchMachines])
    
    const allLogs = React.useMemo(() => [
        ...moldLogs, ...cupLogs, ...orsLogs, ...leadcoreLogs, ...fmjPresLogs
    ], [moldLogs, cupLogs, orsLogs, leadcoreLogs, fmjPresLogs]);

    const handleAnalyze = () => {
        if (!date?.from || selectedPartId === 'all') {
            toast({
                title: "Eksik Bilgi",
                description: "Lütfen bir tarih aralığı ve bir parça seçin.",
                variant: "destructive"
            });
            return;
        }
        
        setIsProcessing(true);
        setAnalysisResult(null);

        const part = partMappings.find(p => p.id === selectedPartId);
        if (!part) {
            setIsProcessing(false);
            return;
        }
        
        const fromDate = date.from;
        fromDate.setHours(0, 0, 0, 0);
        const toDate = date.to ? date.to : date.from;
        toDate.setHours(23, 59, 59, 999);

        let filteredLogs = allLogs.filter(log => {
            const logDate = new Date(log.createdAt);
            return log.partName === part.partName && logDate >= fromDate && logDate <= toDate;
        });
        
        if(selectedMachine !== "all") {
            filteredLogs = filteredLogs.filter(log => log.machineName === selectedMachine);
        }
        
        setFilteredLogsForAnalysis(filteredLogs); // Save for AI analysis

        const result = _.chain(filteredLogs)
            .groupBy('machineName')
            .mapValues(machineLogs => 
                _.chain(machineLogs)
                    .groupBy('station')
                    .mapValues(stationLogs => {
                        const productions = stationLogs.map(l => l.totalProductionCount);
                        const totalProduction = _.sum(productions);
                        const count = productions.length;
                        return {
                            totalProduction,
                            count,
                            avgProduction: count > 0 ? totalProduction / count : 0,
                            maxProduction: count > 0 ? _.max(productions) || 0 : 0,
                            minProduction: count > 0 ? _.min(productions) || 0 : 0,
                        };
                    })
                    .value()
            )
            .value();
            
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
        if (!analysisResult) {
            toast({ title: "Veri Yok", description: "Dışa aktarılacak analiz sonucu bulunamadı." });
            return;
        }

        const dataToExport = Object.entries(analysisResult).flatMap(([machineName, stations]) => 
            Object.entries(stations).map(([stationName, data]) => ({
                'Makine Adı': machineName,
                'İstasyon': stationName,
                'Toplam Üretim': data.totalProduction,
                'Parça Kullanım Sayısı': data.count,
                'Ortalama Üretim': Math.round(data.avgProduction),
                'En Yüksek Üretim': data.maxProduction,
                'En Düşük Üretim': data.minProduction,
            }))
        );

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

    const allDataIsLoaded = dataLoaded.moldLogs && dataLoaded.cupLogs && dataLoaded.orsLogs && dataLoaded.leadcoreLogs && dataLoaded.fmjPresLogs && dataLoaded.partMappings && dataLoaded.machines;

    return (
        <>
            <Card>
                <CardHeader>
                    <CardTitle>Kalıp & Zımba Ömür Analizi</CardTitle>
                    <CardDescription>Belirtilen kriterlere göre kalıp ve zımbaların kullanım ömrü ve performansını analiz edin.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="flex flex-wrap items-end gap-4 p-4 border rounded-lg bg-muted/50">
                        <div className="space-y-2">
                            <Label>Tarih Aralığı</Label>
                            <Popover>
                                <PopoverTrigger asChild>
                                <Button
                                    id="date"
                                    variant={"outline"}
                                    className={cn(
                                    "w-[280px] justify-start text-left font-normal bg-background",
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
                        <div className="space-y-2">
                            <Label htmlFor="partNameSelect">Parça</Label>
                            <Select value={selectedPartId} onValueChange={setSelectedPartId}>
                                <SelectTrigger id="partNameSelect" className="w-[280px] bg-background"><SelectValue placeholder="Parça Seçin" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all" disabled>Lütfen bir parça seçin</SelectItem>
                                    {Object.entries(_.groupBy(partMappings, 'section')).map(([section, parts]) => (
                                        <SelectGroup key={section}>
                                            <SelectLabel>{section}</SelectLabel>
                                            {(parts as PartMapping[]).map(part => (
                                                <SelectItem key={part.id} value={part.id}>{part.partName} ({part.partPrefix})</SelectItem>
                                            ))}
                                        </SelectGroup>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="machineName">Makine (İsteğe Bağlı)</Label>
                            <Select value={selectedMachine} onValueChange={setSelectedMachine}>
                                <SelectTrigger id="machineName" className="w-[280px] bg-background"><SelectValue placeholder="Makine Seçin" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Tüm Makineler</SelectItem>
                                    {machines.map(m => <SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="flex gap-2">
                            <Button onClick={handleAnalyze} disabled={isProcessing}>
                                {isProcessing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                                Analiz Et
                            </Button>
                            <Button variant="outline" onClick={handleExport} disabled={!analysisResult}><Download className="mr-2 h-4 w-4" /> Excel'e Aktar</Button>
                            <Button variant="outline" onClick={() => setIsPrintDialogOpen(true)} disabled={!analysisResult}><Printer className="mr-2 h-4 w-4" /> Yazdır</Button>
                            <Button variant="outline" onClick={handleAiAnalyze} disabled={!analysisResult || isAnalyzing}>
                                {isAnalyzing ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <BrainCircuit className="mr-2 h-4 w-4" />} AI Analizi
                            </Button>
                        </div>
                    </div>

                    <div>
                        {isProcessing && (
                            <div className="flex justify-center items-center h-64">
                                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                            </div>
                        )}
                        {analysisResult && Object.keys(analysisResult).length === 0 && (
                            <div className="text-center py-16 text-muted-foreground">
                                Seçilen kriterlere uygun kayıt bulunamadı.
                            </div>
                        )}
                        {analysisResult && Object.keys(analysisResult).length > 0 && (
                            <div className="space-y-6">
                                {Object.entries(analysisResult).map(([machineName, stations]) => (
                                    <Card key={machineName}>
                                        <CardHeader>
                                            <CardTitle>{machineName}</CardTitle>
                                        </CardHeader>
                                        <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                            {Object.entries(stations).map(([stationName, data]) => (
                                                <Card key={stationName} className="bg-muted/30">
                                                    <CardHeader className="pb-2">
                                                        <CardTitle className="text-base">{stationName}</CardTitle>
                                                    </CardHeader>
                                                    <CardContent className="space-y-2 text-sm">
                                                        <div className="flex justify-between items-center border-b pb-1">
                                                            <span className="text-muted-foreground">Toplam Üretim Adedi:</span>
                                                            <span className="font-bold text-lg">{data.totalProduction.toLocaleString('tr-TR')}</span>
                                                        </div>
                                                        <div className="flex justify-between items-center border-b pb-1">
                                                            <span className="text-muted-foreground">Parça Kullanım Sayısı:</span>
                                                            <span className="font-semibold">{data.count} kez</span>
                                                        </div>
                                                        <div className="flex justify-between items-center border-b pb-1">
                                                            <span className="text-muted-foreground">Ortalama Üretim Adedi:</span>
                                                            <span className="font-semibold">{Math.round(data.avgProduction).toLocaleString('tr-TR')}</span>
                                                        </div>
                                                        <div className="flex justify-between items-center border-b pb-1">
                                                            <span className="text-muted-foreground">En Yüksek Üretim:</span>
                                                            <span className="font-semibold text-green-600">{data.maxProduction.toLocaleString('tr-TR')}</span>
                                                        </div>
                                                        <div className="flex justify-between items-center">
                                                            <span className="text-muted-foreground">En Düşük Üretim:</span>
                                                            <span className="font-semibold text-red-600">{data.minProduction.toLocaleString('tr-TR')}</span>
                                                        </div>
                                                    </CardContent>
                                                </Card>
                                            ))}
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>

            <Dialog open={isAnalysisDialogOpen} onOpenChange={setAnalysisDialogOpen}>
                <DialogContent className="sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <BrainCircuit /> Yapay Zeka Kalıp/Zımba Analizi
                        </DialogTitle>
                        <DialogDescription>
                        {isAnalyzing ? "Yapay zeka, tüm kayıtları analiz ediyor..." : "Yapay zeka, mevcut kalıp ve zımba kayıtlarını analiz etti."}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-6 max-h-[60vh] overflow-y-auto pr-4">
                        {isAnalyzing ? (
                        <div className="flex flex-col items-center justify-center gap-4 p-8">
                            <Loader2 className="h-10 w-10 animate-spin text-primary" />
                            <p className="text-muted-foreground">Analiz ediliyor, lütfen bekleyin...</p>
                        </div>
                        ) : aiAnalysisResult && (
                        <div className="space-y-4">
                            <div>
                                <h3 className="font-semibold mb-2 text-lg">Genel Değerlendirme</h3>
                                <p className="text-sm text-muted-foreground bg-muted/50 p-4 rounded-md whitespace-pre-wrap">{aiAnalysisResult.overallAssessment}</p>
                            </div>
                            <div>
                                <h3 className="font-semibold mb-2 text-lg text-blue-600">Önemli Tespitler</h3>
                                <ul className="space-y-2 list-disc list-inside">
                                    {aiAnalysisResult.keyFindings.map((item, index) => (
                                        <li key={index} className="text-sm text-muted-foreground">{item}</li>
                                    ))}
                                </ul>
                            </div>
                            <div>
                                <h3 className="font-semibold mb-2 text-lg text-destructive">Geliştirilecek Alanlar</h3>
                                <ul className="space-y-2 list-disc list-inside">
                                    {aiAnalysisResult.areasForImprovement.map((item, index) => (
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
            <PrintDialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
                <PrintableAnalysis analysisResult={analysisResult} />
            </PrintDialog>
        </>
    );
}