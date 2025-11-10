
"use client"

import * as React from "react"
import { useStore, type ProductionEntry, type Machine, type Department } from "@/lib/store"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Loader2, Search, Calendar as CalendarIcon, Download, Printer, Box, Mail, Eye } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format, startOfWeek, subDays, startOfMonth, endOfMonth, startOfDay, endOfDay } from "date-fns"
import { tr } from "date-fns/locale"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { type DateRange } from "react-day-picker"
import { cn, parseTurkishDate } from "@/lib/utils"
import _ from 'lodash';
import * as XLSX from "xlsx"
import { renderToStaticMarkup } from 'react-dom/server';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { getReportHtmlForKapsul, sendTestEmail } from "./actions";
import { Textarea } from "@/components/ui/textarea"


// Data structures for the report
type ReportRow = {
  date: string;
  vardiya: string;
  kalibre: string;
  hat1: Record<string, { uretim: number; hurda: number }>;
  hat2: Record<string, { uretim: number; hurda: number }>;
};

const PrintableTable = ({ id, data, totals, departments, machinesByDepartment }: { id: string, data: ReportRow[], totals: any, departments: Department[], machinesByDepartment: _.Dictionary<Machine[]> }) => (
    <div id={id} className="printable-table printable-landscape bg-white text-black p-4 font-sans text-xs">
        <h1 className="text-2xl font-bold mb-4 text-center">Kapsül Raporu</h1>
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead rowSpan={3} className="sticky left-0 bg-white z-30 w-28">Tarih</TableHead>
                    <TableHead rowSpan={3} className="sticky left-28 bg-white z-30 w-20">Vardiya</TableHead>
                    <TableHead rowSpan={3} className="sticky left-48 bg-white z-30 w-20">Kalibre</TableHead>
                    {departments.map(dept => {
                        const deptMachines = (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol'));
                        if (deptMachines.length === 0) return null;
                        const colSpan = deptMachines.reduce((acc, m) => {
                             if (m.name.toLowerCase().includes('manuel kontrol')) return acc; // Exclude from count
                            const isSimple = m.name.includes('Ecza Sürme') || m.name.includes('Kağıt Kesme') || m.name.includes('Paketleme');
                            return acc + (isSimple ? 2 : 4);
                        }, 0);
                        if (colSpan === 0) return null;
                        const deptName = dept.name.replace("Kapsül Montaj", "").trim();
                        return <TableHead key={dept.id} colSpan={colSpan} className="text-center p-1 border-l">{deptName}</TableHead>
                    })}
                </TableRow>
                <TableRow>
                    {departments.flatMap(dept => {
                        const deptMachines = (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol'));
                        return deptMachines.map(m => {
                            const isSimpleMachine = m.name.includes('Ecza Sürme') || m.name.includes('Kağıt Kesme') || m.name.includes('Paketleme');
                            const colSpan = isSimpleMachine ? 2 : 4;
                            const borderClass = m.name === 'Ecza Sürme (2.Hat)' ? 'border-l-2 border-gray-400' : 'border-l';
                            return <TableHead key={`${'${dept.id}'}-${'${m.id}'}-mach-header`} colSpan={colSpan} className={cn("text-center p-1 text-[10px] font-semibold", borderClass)}>{m.name}</TableHead>
                        });
                    })}
                </TableRow>
                <TableRow>
                    {departments.flatMap(dept =>
                        (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol')).flatMap(machine => {
                            const isSimpleMachine = machine.name.includes('Ecza Sürme') || machine.name.includes('Kağıt Kesme') || machine.name.includes('Paketleme');
                            const borderClass = machine.name === 'Ecza Sürme (2.Hat)' ? 'border-l-2 border-gray-400' : 'border-l';
                            
                            if (isSimpleMachine) {
                                return [
                                  <TableHead key={`${'${dept.id}'}-${'${machine.id}'}-uretim-subheader`} className={cn("text-center p-1 text-[9px]", borderClass)}>Üretim</TableHead>,
                                  <TableHead key={`${'${dept.id}'}-${'${machine.id}'}-hurda-subheader`} className="text-center p-1 border-l text-[9px]">Hurda</TableHead>
                                ];
                            }
                            return [
                                <TableHead key={`${'${dept.id}'}-${'${machine.id}'}-uretim-subheader`} className={cn("text-center p-1 text-[9px]", borderClass)}>Üretim</TableHead>,
                                <TableHead key={`${'${dept.id}'}-${'${machine.id}'}-hurda-subheader`} className="text-center p-1 border-l text-[9px]">Hurda</TableHead>,
                                <TableHead key={`${'${dept.id}'}-${'${machine.id}'}-ok-subheader`} className="text-center p-1 border-l text-[9px] font-bold">OK</TableHead>,
                                <TableHead key={`${'${dept.id}'}-${'${machine.id}'}-hata-subheader`} className="text-center p-1 border-l text-[9px] font-bold">HATA %</TableHead>
                            ];
                        })
                    )}
                </TableRow>
            </TableHeader>
            <TableBody>
                {data.map((row, index) => (
                    <TableRow key={index} className={cn(
                        { "bg-green-100 dark:bg-green-900/20 hover:bg-green-200 dark:hover:bg-green-900/30": row.kalibre === "SP" },
                        { "bg-red-100 dark:bg-red-900/20 hover:bg-red-200 dark:hover:bg-red-900/30": row.kalibre === "SR" },
                        { "bg-blue-100 dark:bg-blue-900/20 hover:bg-blue-200 dark:hover:bg-blue-900/30": row.kalibre === "LR" }
                    )}>
                        <TableCell className="sticky left-0 bg-inherit z-10 w-28">{row.date}</TableCell>
                        <TableCell className="text-center sticky left-28 bg-inherit z-10 w-20">{row.vardiya}</TableCell>
                        <TableCell className="text-center sticky left-48 bg-inherit z-10 w-20">{row.kalibre}</TableCell>
                        {departments.flatMap(dept =>
                            (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol')).flatMap(machine => {
                                const isSimpleMachine = machine.name.includes('Ecza Sürme') || machine.name.includes('Kağıt Kesme') || machine.name.includes('Paketleme');
                                const machineData = machine.name.includes('1.Hat') ? row.hat1[machine.name] : row.hat2[machine.name];
                                const uretim = machineData?.uretim || 0;
                                const hurda = machineData?.hurda || 0;
                                const borderClass = machine.name === 'Ecza Sürme (2.Hat)' ? 'border-l-2 border-gray-400' : 'border-l';
                                
                                if (isSimpleMachine) {
                                    return [
                                      <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-uretim-data-${'${index}'}`} className={cn("text-center", borderClass)}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</TableCell>,
                                      <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-hurda-data-${'${index}'}`} className="text-center border-l">{hurda > 0 ? hurda.toLocaleString('tr-TR') : '-'}</TableCell>
                                    ];
                                }
                                const ok = uretim - hurda;
                                const hataOrani = uretim > 0 ? (hurda / uretim) * 100 : 0;
                                return [
                                    <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-uretim-data-${'${index}'}`} className={cn("text-center", borderClass)}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</TableCell>,
                                    <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-hurda-data-${'${index}'}`} className="text-center border-l">{hurda > 0 ? hurda.toLocaleString('tr-TR') : '-'}</TableCell>,
                                    <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-ok-data-${'${index}'}`} className="text-center border-l font-semibold">{ok > 0 ? ok.toLocaleString('tr-TR') : '-'}</TableCell>,
                                    <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-hata-data-${'${index}'}`} className="text-center border-l font-semibold">{hataOrani > 0 ? `%${'${hataOrani.toFixed(2).replace(\'.\',\',\')}'}` : '-'}</TableCell>
                                ]
                            })
                        )}
                    </TableRow>
                ))}
                 <TableRow className="font-bold bg-gray-200">
                    <TableCell colSpan={3} className="text-center sticky left-0 bg-gray-200 z-10 w-[272px]">AY TOPLAMI</TableCell>
                    {departments.flatMap(dept =>
                        (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol')).flatMap(machine => {
                            const isSimpleMachine = machine.name.includes('Ecza Sürme') || machine.name.includes('Kağıt Kesme') || machine.name.includes('Paketleme');
                            const hatData = machine.name.includes('1.Hat') ? totals.hat1 : totals.hat2;
                            const uretim = hatData[machine.name]?.uretim || 0;
                            const hurda = hatData[machine.name]?.hurda || 0;
                             const borderClass = machine.name === 'Ecza Sürme (2.Hat)' ? 'border-l-2 border-gray-400' : 'border-l';

                            if (isSimpleMachine) {
                                return [
                                  <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-uretim-total`} className={cn("text-center", borderClass)}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</TableCell>,
                                  <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-hurda-total`} className="text-center border-l">{hurda > 0 ? hurda.toLocaleString('tr-TR') : '-'}</TableCell>
                                ];
                            }
                            const ok = uretim - hurda;
                            const hataOrani = uretim > 0 ? (hurda / uretim) * 100 : 0;
                            return [
                                <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-uretim-total`} className={cn("text-center", borderClass)}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</TableCell>,
                                <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-hurda-total`} className="text-center border-l">{hurda > 0 ? hurda.toLocaleString('tr-TR') : '-'}</TableCell>,
                                <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-ok-total`} className="text-center border-l">{ok > 0 ? ok.toLocaleString('tr-TR') : '-'}</TableCell>,
                                <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-hata-total`} className="text-center border-l">{hataOrani > 0 ? `%${'${hataOrani.toFixed(2).replace(\'.\',\',\')}'}` : '-'}</TableCell>
                            ]
                        })
                    )}
                </TableRow>
            </TableBody>
        </Table>
    </div>
);

const PrintDialog = ({
    open,
    onOpenChange,
    children,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    children: React.ReactNode;
}) => {
    const handlePrint = async () => {
        const contentElement = document.getElementById('print-dialog-table');
        if (contentElement) {
            const canvas = await html2canvas(contentElement, { scale: 2 });
            const imgData = canvas.toDataURL('image/png');
            
            const printWindow = window.open('', '', 'height=800,width=1200');
            if (printWindow) {
                printWindow.document.write('<html><head><title>Rapor Yazdır</title>');
                printWindow.document.write('<style>@page { size: landscape; margin: 0.5cm; } body { margin: 0; }</style>');
                printWindow.document.write('</head><body>');
                printWindow.document.write(`<img src="${'${imgData}'}" style="width: 100%;" />`);
                printWindow.document.write('</body></html>');
                printWindow.document.close();
                printWindow.focus();
                
                // Wait for image to load before printing
                printWindow.onload = function() {
                    printWindow.print();
                    printWindow.close();
                };
            }
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-6xl">
                <DialogHeader>
                    <DialogTitle>Rapor Yazdırma Önizlemesi</DialogTitle>
                    <DialogDescription>
                        Aşağıdaki rapor yazdırılacak. Tarayıcınızın yazdırma menüsünden "PDF olarak kaydet" seçeneğini kullanabilirsiniz.
                    </DialogDescription>
                </DialogHeader>
                <div className="max-h-[70vh] overflow-auto border rounded-md">
                    {children}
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


// Main component
export default function KapsulRaporuPage() {
  const {
    machines,
    departments,
    hats,
    fetchMachines,
    fetchDepartments,
    fetchHats,
    fetchAndSetProductionEntries,
    productionEntries,
    dataLoaded
  } = useStore();
  const { toast } = useToast();

  const [date, setDate] = React.useState<DateRange | undefined>({
    from: new Date(),
    to: new Date(),
  });

  const [reportData, setReportData] = React.useState<ReportRow[]>([]);
  const [reportTotals, setReportTotals] = React.useState<any>({});
  const [isLoading, setIsLoading] = React.useState(false);
  const [wasReportGenerated, setWasReportGenerated] = React.useState(false);
  const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = React.useState(false);
  
  // Email states
  const [isMailDialogOpen, setMailDialogOpen] = React.useState(false);
  const [isMailPreviewOpen, setMailPreviewOpen] = React.useState(false);
  const [mailRecipients, setMailRecipients] = React.useState("");
  const [mailSubject, setMailSubject] = React.useState("");
  const [mailPreviewHtml, setMailPreviewHtml] = React.useState("");
  const [isSendingMail, setIsSendingMail] = React.useState(false);


  React.useEffect(() => {
    fetchMachines();
    fetchDepartments();
    fetchHats();
  }, [fetchMachines, fetchDepartments, fetchHats]);

  const kapsulDepartments = React.useMemo(() => {
    const hatNames = new Set(hats.filter(h => h.category === 'Kapsül Montaj').map(h => h.name));
    return departments.filter(d => hatNames.has(d.hat)).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [departments, hats]);

  const machinesByDepartment = React.useMemo(() => {
    const sortedMachines = [...machines].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    return _.groupBy(sortedMachines, 'department');
  }, [machines]);


  const processEntries = React.useCallback((entries: ProductionEntry[]): { reportData: ReportRow[], totals: any } => {
    // 1. Sort entries by date first to ensure chronological order
    const sortedEntries = _.sortBy(entries, entry => parseTurkishDate(entry.timestamp).getTime());

    // 2. Group sorted entries
    const groupedByDateVardiyaKalibre = _.groupBy(sortedEntries, (entry) => {
        const vardiya = entry.metrics['Vardiya'] || 'Bilinmiyor';
        const kalibre = entry.metrics['Kalibre'] || 'Bilinmiyor';
        const datePart = parseTurkishDate(entry.timestamp).toLocaleDateString('tr-TR');
        return `${'${datePart}'}#${'${vardiya}'}#${'${kalibre}'}`;
    });

    // 3. Process groups into report rows
    const reportData: ReportRow[] = Object.entries(groupedByDateVardiyaKalibre).map(([key, groupEntries]) => {
        const [date, vardiya, kalibre] = key.split('#');
        const hat1Data: Record<string, { uretim: number; hurda: number }> = {};
        const hat2Data: Record<string, { uretim: number; hurda: number }> = {};

        groupEntries.forEach(entry => {
            const machine = machines.find(m => m.name === entry.machine);
            if (!machine) return;

            const uretim = Number(entry.metrics['Üretim Adedi']) || Number(entry.metrics['Paketlenen Adet']) || 0;
            const hurda = Number(entry.metrics['Hurda']) || Number(entry.metrics['Fire']) || 0;

            const targetHatData = machine.name.includes('1.Hat') ? hat1Data : hat2Data;
            if (!targetHatData[machine.name]) {
                targetHatData[machine.name] = { uretim: 0, hurda: 0 };
            }
            targetHatData[machine.name].uretim += uretim;
            targetHatData[machine.name].hurda += hurda;
        });

        return { date, vardiya, kalibre, hat1: hat1Data, hat2: hat2Data };
    });
    
    // Sort final report data again to be absolutely sure, as object key order isn't guaranteed
    reportData.sort((a, b) => {
        const dateA = parseTurkishDate(a.date);
        const dateB = parseTurkishDate(b.date);
        if(dateA.getTime() !== dateB.getTime()) {
           return dateA.getTime() - dateB.getTime();
        }
        // If dates are same, you might want to sort by vardiya or kalibre as a secondary criterion
        return a.vardiya.localeCompare(b.vardiya);
    });
    
    const totals: any = { hat1: {}, hat2: {} };
    kapsulDepartments.forEach(dept => {
      const deptMachines = machinesByDepartment[dept.name] || [];
      deptMachines.forEach(machine => {
        const targetHatTotals = machine.name.includes('1.Hat') ? totals.hat1 : totals.hat2;
        if (!targetHatTotals[machine.name]) {
            targetHatTotals[machine.name] = { uretim: 0, hurda: 0 };
        }
      })
    });

    reportData.forEach(row => {
        kapsulDepartments.forEach(dept => {
            const deptMachines = machinesByDepartment[dept.name] || [];
            deptMachines.forEach(machine => {
                if(row.hat1[machine.name]){
                    totals.hat1[machine.name].uretim += row.hat1[machine.name].uretim;
                    totals.hat1[machine.name].hurda += row.hat1[machine.name].hurda;
                }
                if(row.hat2[machine.name]){
                    if (!totals.hat2[machine.name]) {
                         totals.hat2[machine.name] = { uretim: 0, hurda: 0 };
                    }
                    totals.hat2[machine.name].uretim += row.hat2[machine.name].uretim;
                    totals.hat2[machine.name].hurda += row.hat2[machine.name].hurda;
                }
            })
        })
    });

    return { reportData, totals };
  }, [machines, kapsulDepartments, machinesByDepartment]);
  
  const packageTotals = React.useMemo(() => {
    if (!reportData) return { SP: 0, SR: 0, LR: 0 };
    
    const totals = { SP: 0, SR: 0, LR: 0 };
    const paketleme1 = machines.find(m => m.name.includes('Paketleme (1.Hat)'));
    const paketleme2 = machines.find(m => m.name.includes('Paketleme (2.Hat)'));

    reportData.forEach(row => {
        let rowTotal = 0;
        if (paketleme1 && row.hat1[paketleme1.name]) {
            rowTotal += row.hat1[paketleme1.name].uretim;
        }
        if (paketleme2 && row.hat2[paketleme2.name]) {
            rowTotal += row.hat2[paketleme2.name].uretim;
        }
        
        if (row.kalibre === 'SP') totals.SP += rowTotal;
        else if (row.kalibre === 'SR') totals.SR += rowTotal;
        else if (row.kalibre === 'LR') totals.LR += rowTotal;
    });

    return totals;

  }, [reportData, machines]);


  const handleGenerateReport = async () => {
    if (!date || !date.from) {
      toast({ title: "Tarih Gerekli", description: "Lütfen bir tarih aralığı seçin.", variant: "destructive" });
      return;
    }
    setIsLoading(true);
    setWasReportGenerated(true);

    // We fetch all "Kapsul Montaj" entries and then filter by date in the client.
    await fetchAndSetProductionEntries({
      date: undefined, // Fetch all
      selectedCategory: "Kapsül Montaj",
      selectedHat: "all",
      selectedDepartment: "all",
      selectedMachine: "all",
      selectedWorkOrder: "all",
    });
  };

  React.useEffect(() => {
    if (wasReportGenerated) {
        let entriesToProcess = productionEntries;
        if (date && date.from) {
            const from = startOfDay(date.from);
            const to = date.to ? endOfDay(date.to) : endOfDay(date.from);
            entriesToProcess = productionEntries.filter(entry => {
                const entryDate = parseTurkishDate(entry.timestamp);
                return !isNaN(entryDate.getTime()) && entryDate >= from && entryDate <= to;
            });
        }
        
        const { reportData, totals } = processEntries(entriesToProcess);
        setReportData(reportData);
        setReportTotals(totals);
        setIsLoading(false);
    }
  }, [productionEntries, wasReportGenerated, date, processEntries]);

  const setQuickDateRange = (range: 'today' | 'this_week' | 'this_month') => {
    const today = new Date();
    if (range === 'today') {
      setDate({ from: today, to: today });
    } else if (range === 'this_week') {
      setDate({ from: startOfWeek(today, { weekStartsOn: 1 }), to: today });
    } else if (range === 'this_month') {
        setDate({ from: startOfMonth(today), to: endOfMonth(today) });
    }
  };
  
  const handleExportExcel = () => {
        if (reportData.length === 0) {
            toast({ title: "Veri Yok", description: "Dışa aktarılacak veri bulunamadı." });
            return;
        }

        const headers: string[] = ['Tarih', 'Vardiya', 'Kalibre'];
        const subHeaders: string[] = ['', '', ''];
        const subSubHeaders: string[] = ['', '', ''];

        kapsulDepartments.forEach(dept => {
            const deptMachines = (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol'));
            let colCount = 0;
            deptMachines.forEach(m => {
                const isSimple = m.name.includes('Ecza Sürme') || m.name.includes('Kağıt Kesme') || m.name.includes('Paketleme');
                const machineCols = isSimple ? 2 : 4;
                colCount += machineCols;
                
                subHeaders.push(m.name);
                for (let i = 1; i < machineCols; i++) subHeaders.push('');

                if(isSimple) {
                    subSubHeaders.push('Üretim', 'Hurda');
                } else {
                    subSubHeaders.push('Üretim', 'Hurda', 'OK', 'HATA %');
                }
            });
            if (colCount > 0) {
                headers.push(dept.name.replace("Kapsül Montaj", "").trim());
                for (let i = 1; i < colCount; i++) headers.push('');
            }
        });

        const dataToExport = reportData.map(row => {
            const rowData: (string | number)[] = [row.date, row.vardiya, row.kalibre];
            kapsulDepartments.forEach(dept => {
                (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol')).forEach(m => {
                    const machineData = m.name.includes('1.Hat') ? row.hat1[machine.name] : row.hat2[machine.name];
                    const uretim = machineData?.uretim || 0;
                    const hurda = machineData?.hurda || 0;
                    const isSimple = m.name.includes('Ecza Sürme') || m.name.includes('Kağıt Kesme') || m.name.includes('Paketleme');

                    if(isSimple) {
                        rowData.push(uretim, hurda);
                    } else {
                        const ok = uretim - hurda;
                        const hataOrani = uretim > 0 ? `${'${((hurda / uretim) * 100).toFixed(2)}'}`%` : '0.00%';
                        rowData.push(uretim, hurda, ok, hataOrani);
                    }
                });
            });
            return rowData;
        });
        
        const totalsRow: (string | number)[] = ['AY TOPLAMI', '', ''];
        kapsulDepartments.forEach(dept => {
            (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol')).forEach(m => {
                 const hatData = m.name.includes('1.Hat') ? reportTotals.hat1 : reportTotals.hat2;
                 const uretim = hatData[machine.name]?.uretim || 0;
                 const hurda = hatData[machine.name]?.hurda || 0;
                 const isSimple = m.name.includes('Ecza Sürme') || m.name.includes('Kağıt Kesme') || m.name.includes('Paketleme');

                 if(isSimple) {
                     totalsRow.push(uretim, hurda);
                 } else {
                     const ok = uretim - hurda;
                     const hataOrani = uretim > 0 ? `${'${((hurda / uretim) * 100).toFixed(2)}'}`%` : '0.00%';
                     totalsRow.push(uretim, hurda, ok, hataOrani);
                 }
            });
        });

        const worksheet = XLSX.utils.aoa_to_sheet([headers, subHeaders, subSubHeaders, ...dataToExport, totalsRow]);

        const merges = [];
        let col = 3;
        kapsulDepartments.forEach(dept => {
            const deptMachines = (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol'));
             if (deptMachines.length === 0) return;
            const deptColSpan = deptMachines.reduce((acc, m) => {
                const isSimple = m.name.includes('Ecza Sürme') || m.name.includes('Kağıt Kesme') || m.name.includes('Paketleme');
                return acc + (isSimple ? 2 : 4);
            }, 0);
            if (deptColSpan > 1) merges.push({ s: { r: 0, c: col }, e: { r: 0, c: col + deptColSpan - 1 } });
            
            deptMachines.forEach(m => {
                const isSimple = m.name.includes('Ecza Sürme') || m.name.includes('Kağıt Kesme') || m.name.includes('Paketleme');
                const machineColSpan = isSimple ? 2 : 4;
                if (machineColSpan > 1) merges.push({ s: { r: 1, c: col }, e: { r: 1, c: col + machineColSpan - 1 } });
                col += machineColSpan;
            });
        });
        worksheet['!merges'] = merges;

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Kapsül Raporu");
        XLSX.writeFile(workbook, `KapsulRaporu_${'${format(new Date(), \'yyyy-MM-dd\')}'}.xlsx`);
    };

    const handleDownloadPdf = async () => {
        setIsDownloadingPdf(true);
        const reportElement = document.getElementById('printable-report-area');
        if (!reportElement) {
            toast({ title: "Hata", description: "Rapor içeriği bulunamadı.", variant: "destructive" });
            setIsDownloadingPdf(false);
            return;
        }

        try {
            const canvas = await html2canvas(reportElement, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF({
                orientation: 'landscape',
                unit: 'pt',
                format: 'a4',
            });
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            const imgWidth = canvas.width;
            const imgHeight = canvas.height;
            const ratio = imgWidth / imgHeight;
            const width = pdfWidth;
            const height = width / ratio;
            pdf.addImage(imgData, 'PNG', 0, 0, width, height);
            pdf.save('KapsulRaporu.pdf');
        } catch (error) {
            console.error("PDF oluşturma hatası:", error);
            toast({ title: "PDF Oluşturma Hatası", description: "PDF oluşturulurken bir sorun oluştu.", variant: "destructive" });
        } finally {
            setIsDownloadingPdf(false);
        }
    };
    
    const handlePreviewMail = async () => {
      if (reportData.length === 0) {
        toast({ title: "Veri Yok", description: "Önizleme için rapor verisi bulunamadı.", variant: "destructive"});
        return;
      }
      try {
        const { html } = await getReportHtmlForKapsul({ reportData, reportTotals, packageTotals });
        setMailPreviewHtml(html);
        setMailPreviewOpen(true);
      } catch (error) {
        console.error("Failed to generate mail preview:", error);
        toast({ title: "Önizleme Hatası", description: "E-posta önizlemesi oluşturulamadı.", variant: "destructive" });
      }
    };

    const handleSendMail = async () => {
      if (!mailRecipients) {
        toast({ title: "Alıcı Gerekli", description: "Lütfen en az bir alıcı e-posta adresi girin.", variant: "destructive" });
        return;
      }
      setIsSendingMail(true);
      try {
        const { html, text } = await getReportHtmlForKapsul({ reportData, reportTotals, packageTotals });
        
        const subject = mailSubject || `Kapsül Raporu - ${'${format(new Date(), \'dd.MM.yyyy\')}'}`;
        
        await sendTestEmail({
          to: mailRecipients.split(',').map(e => e.trim()),
          subject: subject,
          html,
          text,
        });

        toast({ title: "E-posta Gönderildi", description: "Rapor başarıyla alıcılara gönderildi." });
        setMailDialogOpen(false);
        setMailRecipients("");
        setMailSubject("");

      } catch (error) {
        console.error("Failed to send mail:", error);
        toast({ title: "Gönderim Hatası", description: "E-posta gönderilirken bir hata oluştu.", variant: "destructive" });
      } finally {
        setIsSendingMail(false);
      }
    };


  const allDataLoaded = dataLoaded.machines && dataLoaded.departments && dataLoaded.hats;
  
  if (!allDataLoaded) {
    return (
        <div className="flex h-full w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
      <>
        <div className="flex flex-col gap-8">
          <Card>
            <CardHeader>
              <CardTitle>Kapsül Raporu</CardTitle>
              <CardDescription>Kapsül Montaj Fabrikası için üretim verilerini filtreleyin ve görüntüleyin.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-end gap-2 p-4 border rounded-lg bg-muted/50">
                <div className="space-y-1">
                  <Label>Tarih Aralığı</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button id="date" variant={"outline"} className={cn("w-[260px] justify-start text-left font-normal bg-background", !date && "text-muted-foreground")}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {date?.from ? (date.to ? (<>{format(date.from, "d MMM, yyyy", { locale: tr })} - {format(date.to, "d MMM, yyyy", { locale: tr })}</>) : (format(date.from, "d MMM, yyyy", { locale: tr }))) : (<span>Tarih aralığı seçin</span>)}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar initialFocus mode="range" defaultMonth={date?.from} selected={date} onSelect={setDate} numberOfMonths={2} locale={tr} />
                    </PopoverContent>
                  </Popover>
                </div>
                <div className="flex items-center gap-2 border-l pl-4 ml-4">
                     <Button onClick={handleGenerateReport} disabled={isLoading}>
                        {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                        Raporu Oluştur
                    </Button>
                     <Button variant="outline" onClick={() => setQuickDateRange('today')}>Günlük</Button>
                     <Button variant="outline" onClick={() => setQuickDateRange('this_week')}>Haftalık</Button>
                     <Button variant="outline" onClick={() => setQuickDateRange('this_month')}>Aylık</Button>
                     <Button variant="outline" onClick={handlePreviewMail} disabled={!wasReportGenerated || reportData.length === 0}>
                        <Eye className="mr-2 h-4 w-4" /> Önizleme
                    </Button>
                    <Button variant="outline" onClick={() => setMailDialogOpen(true)} disabled={!wasReportGenerated || reportData.length === 0}>
                        <Mail className="mr-2 h-4 w-4" /> Mail Gönder
                    </Button>
                     <Button onClick={() => setIsPrintDialogOpen(true)} variant="outline" disabled={!wasReportGenerated || reportData.length === 0}>
                        <Printer className="mr-2 h-4 w-4" /> Yazdır
                    </Button>
                     <Button onClick={handleDownloadPdf} variant="outline" disabled={!wasReportGenerated || reportData.length === 0 || isDownloadingPdf}>
                        {isDownloadingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />} PDF İndir
                    </Button>
                    <Button onClick={handleExportExcel} variant="outline" disabled={!wasReportGenerated || reportData.length === 0}>
                        <Download className="mr-2 h-4 w-4" /> Excel'e Aktar
                    </Button>
                </div>
              </div>
            </CardContent>
          </Card>
          
            {wasReportGenerated && !isLoading && reportData.length > 0 && (
                 <Card>
                    <CardHeader>
                        <CardTitle>Dönem Özeti</CardTitle>
                    </CardHeader>
                    <CardContent className="flex items-start justify-between">
                        <div className="space-y-4">
                            <h3 className="text-lg font-semibold">Toplam Paketlenen Adetler</h3>
                            <div className="flex gap-8">
                                {Object.entries(packageTotals).map(([kalibre, total]) => (
                                    total > 0 && (
                                        <div key={kalibre} className="flex flex-col items-center gap-2">
                                            <div className="flex items-center gap-2">
                                                <div className={cn("w-4 h-4 rounded-sm", {
                                                    "bg-green-100 border border-green-600": kalibre === "SP",
                                                    "bg-red-100 border border-red-600": kalibre === "SR",
                                                    "bg-blue-100 border border-blue-600": kalibre === "LR",
                                                })}></div>
                                                <span className="font-bold text-lg">{kalibre}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                 <Box className="h-6 w-6 text-muted-foreground"/>
                                                <span className="text-2xl font-bold">{total.toLocaleString('tr-TR')}</span>
                                            </div>
                                        </div>
                                    )
                                ))}
                            </div>
                        </div>
                        <div>
                             <h3 className="text-lg font-semibold mb-2">Renk Açıklamaları</h3>
                             <div className="space-y-2">
                                <div className="flex items-center gap-2"><div className="w-4 h-4 rounded-sm bg-green-100 border border-green-600"></div><span className="text-sm">SP 9mm</span></div>
                                <div className="flex items-center gap-2"><div className="w-4 h-4 rounded-sm bg-red-100 border border-red-600"></div><span className="text-sm">SR 5.56mm</span></div>
                                <div className="flex items-center gap-2"><div className="w-4 h-4 rounded-sm bg-blue-100 border border-blue-600"></div><span className="text-sm">LR 7.62mm</span></div>
                             </div>
                        </div>
                    </CardContent>
                </Card>
            )}
          
            {isLoading && (
                <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
            )}
            {wasReportGenerated && !isLoading && (
                reportData.length > 0 ? (
                <Card id="printable-report-area">
                    <CardHeader>
                        <CardTitle>Üretim Verileri</CardTitle>
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                        <Table className="min-w-full border-collapse border">
                            <TableHeader>
                                <TableRow className="bg-muted/50">
                                    <TableHead className="text-center p-2 sticky left-0 bg-muted z-30 w-[112px]" rowSpan={3}>Tarih</TableHead>
                                    <TableHead className="text-center p-2 sticky left-[112px] bg-muted z-30 w-[80px]" rowSpan={3}>Vardiya</TableHead>
                                    <TableHead className="text-center p-2 sticky left-[192px] bg-muted z-30 w-[80px]" rowSpan={3}>Kalibre</TableHead>
                                    {kapsulDepartments.map(dept => {
                                        const deptMachines = (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol'));
                                        if (deptMachines.length === 0) return null;
                                        
                                        const colSpan = deptMachines.reduce((acc, m) => {
                                            const isSimple = m.name.includes('Ecza Sürme') || m.name.includes('Kağıt Kesme') || m.name.includes('Paketleme');
                                            return acc + (isSimple ? 2 : 4);
                                        }, 0);
                                        
                                        const deptName = dept.name.replace("Kapsül Montaj", "").trim();
                                        
                                        return (
                                            <TableHead key={dept.id} colSpan={colSpan} className="text-center p-2 border-l">{deptName}</TableHead>
                                        )
                                    })}
                                </TableRow>
                                <TableRow className="bg-muted/50">
                                    {kapsulDepartments.flatMap(dept => {
                                        const deptMachines = (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol'));
                                        return deptMachines.map(m => {
                                            const isSimpleMachine = m.name.includes('Ecza Sürme') || m.name.includes('Kağıt Kesme') || m.name.includes('Paketleme');
                                            const colSpan = isSimpleMachine ? 2 : 4;
                                            const borderClass = m.name === 'Ecza Sürme (2.Hat)' ? 'border-l-2 border-gray-400 dark:border-gray-600' : 'border-l';
                                            return <TableHead key={`${'${dept.id}'}-${'${m.id}'}-mach-header`} colSpan={colSpan} className={cn("text-center p-1 text-xs font-semibold", borderClass)}>{m.name}</TableHead>
                                        });
                                    })}
                                </TableRow>
                                <TableRow className="bg-muted/50">
                                    {kapsulDepartments.flatMap(dept =>
                                        (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol')).flatMap(machine => {
                                            const isSimpleMachine = machine.name.includes('Ecza Sürme') || machine.name.includes('Kağıt Kesme') || machine.name.includes('Paketleme');
                                            const borderClass = machine.name === 'Ecza Sürme (2.Hat)' ? 'border-l-2 border-gray-400 dark:border-gray-600' : 'border-l';
                                            
                                            if (isSimpleMachine) {
                                                return [
                                                    <TableHead key={`${'${dept.id}'}-${'${machine.id}'}-uretim-subheader`} className={cn("text-center p-1 text-xs", borderClass)}>Üretim Adedi</TableHead>,
                                                    <TableHead key={`${'${dept.id}'}-${'${machine.id}'}-hurda-subheader`} className="text-center p-1 border-l text-xs">Hurda</TableHead>
                                                ];
                                            }

                                            return [
                                                <TableHead key={`${'${dept.id}'}-${'${machine.id}'}-uretim-subheader`} className={cn("text-center p-1 text-xs", borderClass)}>Üretim Adedi</TableHead>,
                                                <TableHead key={`${'${dept.id}'}-${'${machine.id}'}-hurda-subheader`} className="text-center p-1 border-l text-xs">Hurda</TableHead>,
                                                <TableHead key={`${'${dept.id}'}-${'${machine.id}'}-ok-subheader`} className="text-center p-1 border-l text-xs font-bold bg-green-50 dark:bg-green-900/20">OK</TableHead>,
                                                <TableHead key={`${'${dept.id}'}-${'${machine.id}'}-hata-subheader`} className="text-center p-1 border-l text-xs font-bold bg-red-50 dark:bg-red-900/20">HATA ORANI</TableHead>
                                            ];
                                        })
                                    )}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                 {reportData.map((row, index) => (
                                     <TableRow key={index} className={cn(
                                        { "bg-green-100 dark:bg-green-900/20 hover:bg-green-200 dark:hover:bg-green-900/30": row.kalibre === "SP" },
                                        { "bg-red-100 dark:bg-red-900/20 hover:bg-red-200 dark:hover:bg-red-900/30": row.kalibre === "SR" },
                                        { "bg-blue-100 dark:bg-blue-900/20 hover:bg-blue-200 dark:hover:bg-blue-900/30": row.kalibre === "LR" }
                                    )}>
                                        <TableCell className="font-medium sticky left-0 bg-inherit z-10 w-[112px] text-xs">{row.date}</TableCell>
                                        <TableCell className="text-center sticky left-[112px] bg-inherit z-10 text-xs w-[80px]">{row.vardiya}</TableCell>
                                        <TableCell className="text-center sticky left-[192px] bg-inherit z-10 text-xs w-[80px]">{row.kalibre}</TableCell>
                                        {kapsulDepartments.flatMap(dept =>
                                            (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol')).flatMap(machine => {
                                                const isSimpleMachine = machine.name.includes('Ecza Sürme') || machine.name.includes('Kağıt Kesme') || machine.name.includes('Paketleme');
                                                const machineData = machine.name.includes('1.Hat') ? row.hat1[machine.name] : row.hat2[machine.name];
                                                const uretim = machineData?.uretim || 0;
                                                const hurda = machineData?.hurda || 0;
                                                const borderClass = machine.name === 'Ecza Sürme (2.Hat)' ? 'border-l-2 border-gray-400 dark:border-gray-600' : 'border-l';
                                                
                                                if (isSimpleMachine) {
                                                    return [
                                                        <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-uretim-data-${'${index}'}`} className={cn("text-center p-1 text-xs", borderClass)}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</TableCell>,
                                                        <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-hurda-data-${'${index}'}`} className="text-center p-1 border-l text-xs">{hurda > 0 ? hurda.toLocaleString('tr-TR') : '-'}</TableCell>
                                                    ];
                                                }

                                                const ok = uretim - hurda;
                                                const hataOrani = uretim > 0 ? (hurda / uretim) * 100 : 0;

                                                return [
                                                    <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-uretim-data-${'${index}'}`} className={cn("text-center p-1 text-xs", borderClass)}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</TableCell>,
                                                    <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-hurda-data-${'${index}'}`} className="text-center p-1 border-l text-xs">{hurda > 0 ? hurda.toLocaleString('tr-TR') : '-'}</TableCell>,
                                                    <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-ok-data-${'${index}'}`} className="text-center p-1 border-l font-semibold text-xs bg-green-50/50 dark:bg-green-900/10">{ok > 0 ? ok.toLocaleString('tr-TR') : '-'}</TableCell>,
                                                    <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-hata-data-${'${index}'}`} className="text-center p-1 border-l font-semibold text-xs bg-red-50/50 dark:bg-red-900/10">{hataOrani > 0 ? `%${'${hataOrani.toFixed(2).replace(\'.\',\',\')}'}` : '-'}</TableCell>
                                                ]
                                            })
                                        )}
                                    </TableRow>
                                ))}
                                <TableRow className="bg-muted/80 font-bold">
                                    <TableCell colSpan={3} className="text-center sticky left-0 bg-muted z-10 text-xs w-[272px]">AY TOPLAMI</TableCell>
                                     {kapsulDepartments.flatMap(dept =>
                                        (machinesByDepartment[dept.name] || []).filter(m => !m.name.toLowerCase().includes('manuel kontrol')).flatMap(machine => {
                                            const isSimpleMachine = machine.name.includes('Ecza Sürme') || machine.name.includes('Kağıt Kesme') || machine.name.includes('Paketleme');
                                            const hatData = machine.name.includes('1.Hat') ? reportTotals.hat1 : reportTotals.hat2;
                                            const uretim = hatData[machine.name]?.uretim || 0;
                                            const hurda = hatData[machine.name]?.hurda || 0;
                                            const borderClass = machine.name === 'Ecza Sürme (2.Hat)' ? 'border-l-2 border-gray-400 dark:border-gray-600' : 'border-l';

                                            if (isSimpleMachine) {
                                                return [
                                                    <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-uretim-total`} className={cn("text-center p-1 text-xs", borderClass)}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</TableCell>,
                                                    <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-hurda-total`} className="text-center p-1 border-l text-xs">{hurda > 0 ? hurda.toLocaleString('tr-TR') : '-'}</TableCell>
                                                ];
                                            }

                                            const ok = uretim - hurda;
                                            const hataOrani = uretim > 0 ? (hurda / uretim) * 100 : 0;
                                            
                                            return [
                                                <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-uretim-total`} className={cn("text-center p-1 text-xs", borderClass)}>{uretim > 0 ? uretim.toLocaleString('tr-TR') : '-'}</TableCell>,
                                                <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-hurda-total`} className="text-center p-1 border-l text-xs">{hurda > 0 ? hurda.toLocaleString('tr-TR') : '-'}</TableCell>,
                                                <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-ok-total`} className="text-center p-1 border-l font-semibold text-xs bg-green-50/50 dark:bg-green-900/10">{ok > 0 ? ok.toLocaleString('tr-TR') : '-'}</TableCell>,
                                                <TableCell key={`${'${dept.id}'}-${'${machine.id}'}-hata-total`} className="text-center p-1 border-l font-semibold text-xs bg-red-50/50 dark:bg-red-900/10">{hataOrani > 0 ? `%${'${hataOrani.toFixed(2).replace(\'.\',\',\')}'}` : '-'}</TableCell>
                                            ]
                                        })
                                    )}
                                </TableRow>
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
                ) : (
                    <div className="text-center py-16 text-muted-foreground">Seçilen kriterlere uygun kayıt bulunamadı.</div>
                )
            )}
        </div>
        <PrintDialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
            <PrintableTable id="print-dialog-table" data={reportData} totals={reportTotals} departments={kapsulDepartments} machinesByDepartment={machinesByDepartment} />
        </PrintDialog>
        
        <Dialog open={isMailPreviewOpen} onOpenChange={setMailPreviewOpen}>
            <DialogContent className="max-w-4xl h-[80vh]">
                <DialogHeader>
                    <DialogTitle>E-posta Önizlemesi</DialogTitle>
                </DialogHeader>
                <div className="h-full w-full border rounded-md overflow-hidden">
                    <iframe srcDoc={mailPreviewHtml} className="w-full h-full" title="E-posta Önizlemesi" />
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setMailPreviewOpen(false)}>Kapat</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <Dialog open={isMailDialogOpen} onOpenChange={setMailDialogOpen}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Raporu E-posta ile Gönder</DialogTitle>
                    <DialogDescription>
                        Oluşturulan raporu belirtilen alıcılara gönderin. Birden fazla alıcıyı virgülle ayırın.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor="mail-recipients">Alıcılar</Label>
                        <Textarea id="mail-recipients" value={mailRecipients} onChange={(e) => setMailRecipients(e.target.value)} placeholder="ornek@mail.com, diger@mail.com" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="mail-subject">Konu (İsteğe Bağlı)</Label>
                        <Input id="mail-subject" value={mailSubject} onChange={(e) => setMailSubject(e.target.value)} placeholder={`Kapsül Raporu - ${'${format(new Date(), \'dd.MM.yyyy\')}'}`} />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setMailDialogOpen(false)}>İptal</Button>
                    <Button onClick={handleSendMail} disabled={isSendingMail}>
                        {isSendingMail && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Gönder
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    </>
  );
}
