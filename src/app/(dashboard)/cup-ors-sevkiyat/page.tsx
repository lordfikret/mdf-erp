
"use client"

import * as React from "react"
import { createRoot } from "react-dom/client"
import { useStore, type CupShipment } from "@/lib/store"
import { format } from "date-fns"
import { tr } from "date-fns/locale"
import { DateRange } from "react-day-picker"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import { MoreHorizontal, Printer, Trash2, Loader2, Calendar as CalendarIcon, PackageCheck, Factory, AlertTriangle } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"

const isSameDay = (dateString: string | null, otherDate: Date) => {
    if (!dateString) return false;
    try {
        const d1 = new Date(dateString);
        return d1.getFullYear() === otherDate.getFullYear() &&
               d1.getMonth() === otherDate.getMonth() &&
               d1.getDate() === otherDate.getDate();
    } catch (e) {
        return false;
    }
};

type PrintType = 'operator' | 'qc' | 'factory';

const CheckIcon = () => (
    <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
    </svg>
);

const CrossIcon = () => (
    <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
);

const ApprovalBox = ({ title, approverName, timestamp, notes, status }: { title: string, approverName: string | null, timestamp: string | null, notes: string | null, status: 'approved' | 'rejected' }) => {
    if (!approverName) return null;
    
    const isApproved = status === 'approved';
    const colorClass = isApproved ? "border-green-600 text-green-700" : "border-red-600 text-red-700";
    const bgColor = isApproved ? "bg-green-50" : "bg-red-50";

    return (
        <div className={`p-2 border rounded-md text-xs space-y-1 ${bgColor}`}>
            <div className="flex justify-between items-center font-bold text-sm">
                <div className="flex items-center gap-2">
                    {isApproved ? <CheckIcon /> : <CrossIcon />}
                    <span className={colorClass}>{title}</span>
                </div>
                <span className={colorClass}>{isApproved ? 'ONAYLANDI' : 'REDDEDİLDİ'}</span>
            </div>
            <div className="pl-1">
                <p><strong>Onaylayan:</strong> {approverName}</p>
                <p><strong>Tarih:</strong> {timestamp ? new Date(timestamp).toLocaleString('tr-TR') : '—'}</p>
                {notes && <p><strong>Not:</strong> {notes}</p>}
            </div>
        </div>
    );
}

const PrintTicket = ({ shipment, printType }: { shipment: CupShipment, printType: PrintType }) => {
    const showQcApproval = printType === 'qc' || printType === 'factory';
    const showFactoryApproval = printType === 'factory';
    
    // Determine the status of QC approval
    let qcStatus: 'approved' | 'rejected' | null = null;
    if (shipment.status === 'Kapsül Fabrikası Onayı Bekliyor' || shipment.status === 'Onaylandı') {
        qcStatus = 'approved';
    } else if (shipment.status === 'Reddedildi' || shipment.status === 'Şartlı Kabul Bekliyor') {
        qcStatus = 'rejected';
    }
    
    // Determine the status of Factory/Final approval
    let factoryStatus: 'approved' | 'rejected' | null = null;
    if (shipment.status === 'Onaylandı') {
        factoryStatus = 'approved';
    } else if (shipment.status === 'Reddedildi') {
        factoryStatus = 'rejected';
    }
    
    const qcNotesOnly = shipment.qcNotes?.split('\n\n')[0];
    const otherNotes = shipment.qcNotes?.substring(qcNotesOnly?.length || 0).trim();

    return (
        <div className="printable-label font-sans text-black bg-white">
            <div className="space-y-1 text-sm">
                <div className="flex justify-between border-b pb-1">
                    <span className="font-bold">Ürün Adı:</span>
                    <span className="font-semibold">{shipment.productName}</span>
                </div>
                 <div className="flex justify-between border-b pb-1">
                    <span className="font-bold">Lot No:</span>
                    <span className="font-semibold">{shipment.lotNumber}</span>
                </div>
                {shipment.stripLotNumber && (
                    <div className="flex justify-between border-b pb-1">
                        <span className="font-bold">Şerit Lot No:</span>
                        <span className="font-semibold">{shipment.stripLotNumber}</span>
                    </div>
                )}
                 <div className="flex justify-between border-b pb-1">
                    <span className="font-bold">Miktar:</span>
                    <span className="font-semibold">{shipment.quantity.toLocaleString('tr-TR')} kg</span>
                </div>
                 <div className="flex justify-between border-b pb-1">
                    <span className="font-bold">Operatör:</span>
                    <span>{shipment.operatorName}</span>
                </div>
                 <div className="flex justify-between">
                    <span className="font-bold">Kayıt Tarihi:</span>
                    <span>{new Date(shipment.submissionTimestamp).toLocaleString('tr-TR')}</span>
                </div>
            </div>

            <div className="space-y-2 mt-2">
                {showQcApproval && qcStatus && (
                     <ApprovalBox 
                        title="Kalite Kontrol" 
                        approverName={shipment.qcTechnicianName} 
                        timestamp={shipment.qcTimestamp} 
                        notes={qcNotesOnly || null}
                        status={qcStatus} 
                    />
                )}
                {showFactoryApproval && factoryStatus && (
                    <ApprovalBox 
                        title="Kapsül Fabrikası / Yönetici" 
                        approverName={shipment.capsuleFactoryApproverName} 
                        timestamp={shipment.capsuleFactoryApprovalTimestamp}
                        notes={otherNotes || null}
                        status={factoryStatus} 
                    />
                )}
            </div>
        </div>
    );
};
PrintTicket.displayName = "PrintTicket";

const handlePrintWithIframe = (shipment: CupShipment, printType: PrintType) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'absolute';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) return;

    iframeDoc.open();
    iframeDoc.write(`
        <html>
            <head>
                <title>Etiket Yazdır</title>
                <script src="https://cdn.tailwindcss.com"></script>
            </head>
            <body>
                <div id="print-root"></div>
            </body>
        </html>
    `);
    iframeDoc.close();

    const printRootEl = iframeDoc.getElementById('print-root');
    if (!printRootEl) return;

    // Copy the main page's @page styles to the iframe
    const styleSheets = Array.from(document.styleSheets);
    styleSheets.forEach(styleSheet => {
        try {
            if (styleSheet.cssRules) {
                const pageRules = Array.from(styleSheet.cssRules).filter(rule => rule.cssText.startsWith('@page'));
                if (pageRules.length > 0) {
                    const newStyleEl = iframeDoc.createElement('style');
                    pageRules.forEach(rule => {
                        newStyleEl.appendChild(iframeDoc.createTextNode(rule.cssText));
                    });
                    iframeDoc.head.appendChild(newStyleEl);
                }
            }
        } catch (e) {
            console.warn('Could not copy @page styles:', e);
        }
    });

    const root = createRoot(printRootEl);
    root.render(<PrintTicket shipment={shipment} printType={printType} />);

    setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        document.body.removeChild(iframe);
    }, 500);
};

const productOptions = [
  "Cup (9mm)",
  "Cup (5.56mm)",
  "Örs (9mm)",
  "Örs (5.56mm)",
];

export default function SevkiyatPage() {
    const { cupShipments, addCupShipment, reviewCupShipment, deleteCupShipment, hasPermission, dataLoaded, fetchCupShipments } = useStore()
    const { toast } = useToast()

    React.useEffect(() => {
        fetchCupShipments();
    }, [fetchCupShipments]);

    // Operator form state
    const [productName, setProductName] = React.useState("")
    const [lotNumber, setLotNumber] = React.useState("")
    const [stripLotNumber, setStripLotNumber] = React.useState("")
    const [quantity, setQuantity] = React.useState("")

    // QC Dialog state
    const [isReviewDialogOpen, setReviewDialogOpen] = React.useState(false)
    const [selectedShipment, setSelectedShipment] = React.useState<CupShipment | null>(null)
    const [qcNotes, setQcNotes] = React.useState("")
    const [reviewDecision, setReviewDecision] = React.useState<'Onaylandı' | 'Reddedildi' | null>(null)
    
    // Date filter state
    const [date, setDate] = React.useState<DateRange | undefined>({
      from: new Date(new Date().setDate(new Date().getDate() - 30)),
      to: new Date(),
    });

    const canSubmit = hasPermission('create_shipments');
    const canReview = hasPermission('review_shipments');
    const isAdminOrManager = hasPermission('manage_users'); // Proxy for admin/manager

    const filteredShipments = React.useMemo(() => {
        if (!date?.from) return cupShipments;
        
        const fromDate = new Date(date.from);
        fromDate.setHours(0, 0, 0, 0);

        const toDate = date.to ? new Date(date.to) : new Date(date.from);
        toDate.setHours(23, 59, 59, 999);

        return cupShipments.filter(shipment => {
            const shipmentDate = new Date(shipment.submissionTimestamp);
            return shipmentDate >= fromDate && shipmentDate <= toDate;
        });
    }, [cupShipments, date]);

    const summaryStats = React.useMemo(() => {
        return filteredShipments.reduce((acc, shipment) => {
            if (shipment.status === 'Onay Bekliyor') {
                acc.pendingQc++;
            } else if (shipment.status === 'Kapsül Fabrikası Onayı Bekliyor') {
                acc.pendingFactory++;
            } else if (shipment.status === 'Şartlı Kabul Bekliyor') {
                acc.pendingConditional++;
            }
            return acc;
        }, { pendingQc: 0, pendingFactory: 0, pendingConditional: 0 });
    }, [filteredShipments]);


    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!productName || !quantity || !lotNumber) {
            toast({ title: "Hata", description: "Lütfen ürün, lot numarası ve miktar alanlarını doldurun.", variant: "destructive" })
            return
        }
        await addCupShipment({
            productName,
            lotNumber,
            stripLotNumber: stripLotNumber || undefined,
            quantity: parseFloat(quantity),
        })
        setProductName("")
        setLotNumber("")
        setStripLotNumber("")
        setQuantity("")
        toast({ title: "Başarılı", description: "Sevkiyat kaydı oluşturuldu ve onaya gönderildi." })
    }

    const handleOpenReviewDialog = (shipment: CupShipment, decision: 'Onaylandı' | 'Reddedildi') => {
        setSelectedShipment(shipment)
        setReviewDecision(decision)
        setQcNotes(""); // Always start with empty notes for a new review
        setReviewDialogOpen(true)
    }

    const handleConfirmReview = async () => {
        if (!selectedShipment || !reviewDecision) return
        if (reviewDecision === 'Reddedildi' && !qcNotes.trim()) {
            toast({ title: "Hata", description: "Reddetme nedenini açıklama alanına girmeniz zorunludur.", variant: "destructive" })
            return
        }
        await reviewCupShipment(selectedShipment.id, reviewDecision, qcNotes)
        setReviewDialogOpen(false)
        toast({ title: "Başarılı", description: "Kayıt başarıyla güncellendi." })
    }
    
    const handleDeleteShipment = async (shipmentId: string) => {
        await deleteCupShipment(shipmentId);
        toast({
            title: "Başarılı",
            description: "Sevkiyat kaydı başarıyla silindi.",
        });
    };

    const getDialogTitle = () => {
      if (!selectedShipment) return "";
      if (selectedShipment.status === 'Şartlı Kabul Bekliyor') {
        return `Şartlı Kabul Değerlendirmesi (${reviewDecision})`;
      }
      const base = `Onay Formu (${reviewDecision})`;
      if (selectedShipment.status === 'Kapsül Fabrikası Onayı Bekliyor') {
        return `Kapsül Fabrikası ${base}`;
      }
      return `Sevkiyat ${base}`;
    }

    if (!dataLoaded.cupShipments) {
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
                        <h1 className="text-3xl font-bold">Cup-Örs Sevkiyat</h1>
                        <p className="text-muted-foreground">
                            Ürünleri tartıp kalite kontrol onayı için sevkiyat kaydı oluşturun.
                        </p>
                    </div>
                     <Popover>
                        <PopoverTrigger asChild>
                        <Button
                            id="date"
                            variant={"outline"}
                            className={cn(
                            "w-[300px] justify-start text-left font-normal",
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
                        <PopoverContent className="w-auto p-0" align="end">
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

                <div className="grid gap-4 md:grid-cols-3">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Onay Bekleyen (KK)</CardTitle>
                        <PackageCheck className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                        <div className="text-2xl font-bold">{summaryStats.pendingQc}</div>
                        <p className="text-xs text-muted-foreground">Kalite kontrol onayı bekleyen sevkiyatlar</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Onay Bekleyen (Kapsül Fab.)</CardTitle>
                        <Factory className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                        <div className="text-2xl font-bold">{summaryStats.pendingFactory}</div>
                        <p className="text-xs text-muted-foreground">Kapsül fabrikası onayı bekleyen sevkiyatlar</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Şartlı Kabul Bekleyen</CardTitle>
                        <AlertTriangle className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                        <div className="text-2xl font-bold">{summaryStats.pendingConditional}</div>
                        <p className="text-xs text-muted-foreground">Yönetici onayı bekleyen şartlı kabuller</p>
                        </CardContent>
                    </Card>
                </div>


                {canSubmit && (
                    <Card>
                        <form onSubmit={handleSubmit}>
                            <CardHeader>
                                <CardTitle>Yeni Sevkiyat Kaydı</CardTitle>
                                <CardDescription>
                                    Ürün adı, lot numarası ve miktarını girerek kaydı onaya gönderin.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                <div className="space-y-2 lg:col-span-1">
                                    <Label htmlFor="productName">Ürün Adı</Label>
                                    <Select value={productName} onValueChange={setProductName}>
                                        <SelectTrigger id="productName">
                                            <SelectValue placeholder="Ürün Seçin" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {productOptions.map(opt => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2 lg:col-span-1">
                                    <Label htmlFor="lotNumber">Lot Numarası</Label>
                                    <Input
                                        id="lotNumber"
                                        value={lotNumber}
                                        onChange={(e) => setLotNumber(e.target.value)}
                                        placeholder="Örn: 1X150705"
                                    />
                                </div>
                                <div className="space-y-2 lg:col-span-1">
                                    <Label htmlFor="stripLotNumber">Şerit Lot Numarası</Label>
                                    <Input
                                        id="stripLotNumber"
                                        value={stripLotNumber}
                                        onChange={(e) => setStripLotNumber(e.target.value)}
                                        placeholder="Varsa şerit lot no girin"
                                    />
                                </div>
                                <div className="space-y-2 lg:col-span-1">
                                    <Label htmlFor="quantity">Miktar (kg)</Label>
                                    <Input
                                        id="quantity"
                                        type="number"
                                        value={quantity}
                                        onChange={(e) => setQuantity(e.target.value)}
                                        placeholder="Örn: 5,2"
                                    />
                                </div>
                            </CardContent>
                            <CardFooter>
                                <Button type="submit">Onaya Gönder</Button>
                            </CardFooter>
                        </form>
                    </Card>
                )}

                <Card>
                    <CardHeader>
                        <CardTitle>Sevkiyat Geçmişi</CardTitle>
                        <CardDescription>
                            Tüm sevkiyat kayıtları ve onay durumları.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Ürün Adı</TableHead>
                                    <TableHead>Lot No.</TableHead>
                                    <TableHead>Şerit Lot No.</TableHead>
                                    <TableHead>Miktar (kg)</TableHead>
                                    <TableHead>Operatör</TableHead>
                                    <TableHead>Durum</TableHead>
                                    <TableHead>K.K. Onaycısı</TableHead>
                                    <TableHead>Kapsül Fab. Onaycısı</TableHead>
                                    <TableHead>Notlar</TableHead>
                                    <TableHead className="text-right">Eylemler</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredShipments.map((shipment) => {
                                    const canEditReview = shipment.status !== 'Onay Bekliyor' && isSameDay(shipment.qcTimestamp, new Date());
                                    const showReviewActions = canReview && (shipment.status === 'Onay Bekliyor' || shipment.status === 'Kapsül Fabrikası Onayı Bekliyor' || canEditReview);
                                    const showManagerActions = isAdminOrManager && shipment.status === 'Şartlı Kabul Bekliyor';

                                    return (
                                    <TableRow key={shipment.id}>
                                        <TableCell className="font-medium">{shipment.productName}</TableCell>
                                        <TableCell>{shipment.lotNumber}</TableCell>
                                        <TableCell>{shipment.stripLotNumber || '—'}</TableCell>
                                        <TableCell>{shipment.quantity.toLocaleString('tr-TR')}</TableCell>
                                        <TableCell>
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <div>{shipment.operatorName}</div>
                                                    <div className="text-xs text-muted-foreground">{new Date(shipment.submissionTimestamp).toLocaleString('tr-TR')}</div>
                                                </div>
                                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handlePrintWithIframe(shipment, 'operator')}>
                                                    <Printer className="h-4 w-4" />
                                                    <span className="sr-only">Operatör Etiketi Yazdır</span>
                                                </Button>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={
                                                shipment.status === "Onaylandı" ? "default" :
                                                shipment.status === "Reddedildi" ? "destructive" :
                                                "secondary"
                                            } className={cn({
                                                "bg-green-600 hover:bg-green-700 text-white": shipment.status === "Onaylandı",
                                                "bg-yellow-500 hover:bg-yellow-600 text-white": shipment.status === "Onay Bekliyor",
                                                "bg-blue-500 hover:bg-blue-600 text-white": shipment.status === "Kapsül Fabrikası Onayı Bekliyor",
                                                "bg-purple-500 hover:bg-purple-600 text-white": shipment.status === "Şartlı Kabul Bekliyor",
                                            })}>
                                                {shipment.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                        {shipment.qcTechnicianName ? (
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    {shipment.qcTechnicianName}
                                                    {shipment.qcTimestamp && <div className="text-xs text-muted-foreground">{new Date(shipment.qcTimestamp).toLocaleString('tr-TR')}</div>}
                                                </div>
                                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handlePrintWithIframe(shipment, 'qc')}>
                                                    <Printer className="h-4 w-4" />
                                                    <span className="sr-only">Kalite Kontrol Etiketi Yazdır</span>
                                                </Button>
                                            </div>
                                        ) : '—'}
                                        </TableCell>
                                        <TableCell>
                                            {(shipment.capsuleFactoryApproverName || shipment.status === 'Reddedildi') ? (
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        {shipment.capsuleFactoryApproverName || (shipment.status === 'Reddedildi' ? 'Değerlendirildi' : '—')}
                                                        {shipment.capsuleFactoryApprovalTimestamp && <div className="text-xs text-muted-foreground">{new Date(shipment.capsuleFactoryApprovalTimestamp).toLocaleString('tr-TR')}</div>}
                                                    </div>
                                                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handlePrintWithIframe(shipment, 'factory')}>
                                                        <Printer className="h-4 w-4" />
                                                        <span className="sr-only">Kapsül Fabrikası Etiketi Yazdır</span>
                                                    </Button>
                                                </div>
                                            ) : '—'}
                                        </TableCell>
                                        <TableCell className="max-w-[200px] truncate" title={shipment.qcNotes || ''}>{shipment.qcNotes || '—'}</TableCell>
                                        <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            {(showReviewActions || showManagerActions || isAdminOrManager) && (
                                                <AlertDialog>
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button aria-haspopup="true" size="icon" variant="ghost" className="h-8 w-8">
                                                                <MoreHorizontal className="h-4 w-4" />
                                                                <span className="sr-only">Menüyü aç</span>
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end">
                                                            <DropdownMenuLabel>İşlemler</DropdownMenuLabel>
                                                            {showReviewActions && (
                                                                <>
                                                                    <DropdownMenuItem onSelect={() => handleOpenReviewDialog(shipment, 'Onaylandı')}>
                                                                        Onayla
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem onSelect={() => handleOpenReviewDialog(shipment, 'Reddedildi')} className="text-destructive">
                                                                        Reddet
                                                                    </DropdownMenuItem>
                                                                </>
                                                            )}
                                                            {showManagerActions && (
                                                                <>
                                                                    <DropdownMenuItem onSelect={() => handleOpenReviewDialog(shipment, 'Onaylandı')}>
                                                                        Şartlı Kabulü Onayla
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem onSelect={() => handleOpenReviewDialog(shipment, 'Reddedildi')} className="text-destructive">
                                                                        Kesin Olarak Reddet
                                                                    </DropdownMenuItem>
                                                                </>
                                                            )}
                                                            {isAdminOrManager && !showReviewActions && !showManagerActions && (
                                                                <AlertDialogTrigger asChild>
                                                                    <DropdownMenuItem className="text-destructive">
                                                                        <Trash2 className="mr-2 h-4 w-4" /> Sil
                                                                    </DropdownMenuItem>
                                                                </AlertDialogTrigger>
                                                            )}
                                                            {isAdminOrManager && (showReviewActions || showManagerActions) && (
                                                                <>
                                                                    <DropdownMenuSeparator />
                                                                    <AlertDialogTrigger asChild>
                                                                        <DropdownMenuItem className="text-destructive">
                                                                            <Trash2 className="mr-2 h-4 w-4" /> Sil
                                                                        </DropdownMenuItem>
                                                                    </AlertDialogTrigger>
                                                                </>
                                                            )}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                     <AlertDialogContent>
                                                        <AlertDialogHeader>
                                                            <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                                                            <AlertDialogDescription>
                                                                Bu eylem geri alınamaz. Bu sevkiyat kaydını kalıcı olarak silecektir.
                                                            </AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel>İptal</AlertDialogCancel>
                                                            <AlertDialogAction
                                                                onClick={() => handleDeleteShipment(shipment.id)}
                                                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                                            >
                                                                Sil
                                                            </AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            )}
                                        </div>
                                        </TableCell>
                                    </TableRow>
                                )})}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>

            <Dialog open={isReviewDialogOpen} onOpenChange={setReviewDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{getDialogTitle()}</DialogTitle>
                        <DialogDescription>
                            <b>Ürün:</b> {selectedShipment?.productName} <br />
                            <b>Lot No:</b> {selectedShipment?.lotNumber} <br />
                            <b>Şerit Lot No:</b> {selectedShipment?.stripLotNumber || 'Yok'} <br />
                            <b>Miktar:</b> {selectedShipment?.quantity} kg <br />
                            <b>Operatör:</b> {selectedShipment?.operatorName}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <Label htmlFor="qcNotes">
                            Açıklamalar {reviewDecision === 'Reddedildi' && <span className="text-red-500">* (Zorunlu)</span>}
                        </Label>
                        <Textarea
                            id="qcNotes"
                            value={qcNotes}
                            onChange={(e) => setQcNotes(e.target.value)}
                            placeholder={reviewDecision === 'Reddedildi' ? 'Reddetme nedenini buraya yazın...' : 'İsteğe bağlı notlar...'}
                            rows={4}
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setReviewDialogOpen(false)}>İptal</Button>
                        <Button onClick={handleConfirmReview}>Kaydet</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}

