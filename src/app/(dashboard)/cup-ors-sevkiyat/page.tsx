
"use client"

import * as React from "react"
import Link from "next/link"
import { useStore, type CupShipment } from "@/lib/store"
import { format } from "date-fns"
import { tr } from "date-fns/locale"
import { DateRange } from "react-day-picker"
import * as XLSX from "xlsx"
import { renderToStaticMarkup } from 'react-dom/server';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import QRCode from 'qrcode';
import { db } from "@/lib/firebase/config"
import { collection, query, orderBy, onSnapshot, addDoc, deleteDoc, doc } from "firebase/firestore"
import { ScrollArea } from "@/components/ui/scroll-area"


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
import { MoreHorizontal, Printer, Trash2, Loader2, Calendar as CalendarIcon, PackageCheck, Factory, AlertTriangle, Download, UserCheck, Edit, CheckCircle, XCircle, Undo2, PauseCircle, ClipboardCheck, QrCode, ScanLine, ExternalLink } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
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
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { CupShipmentQrLabel } from "@/components/cup-ors/cup-shipment-qr-label"
import mobile from './mobile.module.css'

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

type PrintType = 'operator' | 'qc' | 'kf' | 'kk_conditional' | 'kf_conditional';
type ApprovalType = 'qc' | 'kf' | 'kk_conditional' | 'kf_conditional' | 'pending';


const CheckIcon = () => (
    <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
    </svg>
);

const CrossIcon = () => (
    <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
);

const PendingIcon = () => (
    <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
);

const ApprovalBox = ({ title, approverName, timestamp, notes, status }: { title: string, approverName: string | null, timestamp: string | null, notes: string | null, status: 'approved' | 'rejected' | 'conditionally_accepted' | 'conditionally_rejected' | 'pending' }) => {
    const isPositive = status === 'approved' || status === 'conditionally_accepted';
    const isPending = status === 'pending';
    
    let colorClass, bgColor, icon, statusText;

    if (isPending) {
        colorClass = "border-orange-600 text-orange-700";
        bgColor = "bg-orange-50";
        icon = <PendingIcon />;
        statusText = "BEKLEMEDE";
    } else if (isPositive) {
        colorClass = "border-green-600 text-green-700";
        bgColor = "bg-green-50";
        icon = <CheckIcon />;
        statusText = status === 'approved' ? 'ONAYLANDI' : 'ŞARTLI KABUL EDİLDİ';
    } else { // Rejected
        colorClass = "border-red-600 text-red-700";
        bgColor = "bg-red-50";
        icon = <CrossIcon />;
        statusText = 'REDDEDİLDİ';
    }


    return (
        <div className={`p-2 border rounded-md text-xs space-y-1 ${bgColor}`}>
            <div className="flex justify-between items-center font-bold text-sm">
                <div className="flex items-center gap-2">
                    {icon}
                    <span className={colorClass}>{title}</span>
                </div>
                <span className={colorClass}>{statusText}</span>
            </div>
            <div className="pl-1">
                <p><strong>Onaylayan:</strong> {approverName || '—'}</p>
                <p><strong>Tarih:</strong> {timestamp ? new Date(timestamp).toLocaleString('tr-TR') : '—'}</p>
                {notes && <p><strong>Not:</strong> {notes}</p>}
            </div>
        </div>
    );
}

const productOptions = [
  "Cup (9mm)",
  "Cup (5.56mm)",
  "Cup (7.62mm)",
  "Örs (9mm)",
  "Örs (5.56mm)",
  "Örs (7.62mm)",
];

const statusOptions = [
    'Onay Bekliyor',
    'Beklemede',
    'Kapsül Fabrikası Onayı Bekliyor',
    'Şartlı Kabul Bekliyor (KK)',
    'Şartlı Kabul Bekliyor (KF)',
    'Reddedildi'
];

const OperatorLabel = ({ shipment }: { shipment: CupShipment }) => {
    return (
        <div className="printable-label bg-white text-black p-4 border rounded-md font-sans text-sm">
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
            {shipment.stripThickness && (
                <div className="flex justify-between border-b pb-1">
                    <span className="font-bold">Şerit Kalınlığı:</span>
                    <span className="font-semibold">{shipment.stripThickness}</span>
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
    );
};

const ProductLabel = React.forwardRef<HTMLDivElement, { 
    data: any, 
    width: number, 
    height: number 
}>(({ data, width, height }, ref) => {
    // 1mm = ~3.78px for standard 96dpi screen
    const pxWidth = width * 3.78;
    const pxHeight = height * 3.78;
    
    return (
        <div 
            ref={ref}
            className="printable-label bg-white text-black font-sans flex flex-col justify-between overflow-hidden"
            style={{ 
                width: `${pxWidth}px`, 
                height: `${pxHeight}px`, 
                padding: '8px',
                boxSizing: 'border-box',
                border: '1px solid black',
            }}
        >
            {/* Üst Kısım: Kalibre ve Ş.Kalın */}
            <div className="flex justify-between pb-[2px] mb-[2px] shrink-0">
                <div className="flex flex-col w-1/2 pr-1">
                    <span className="font-bold text-[9px] uppercase leading-none text-gray-700 mb-[2px]">KALİBRE</span>
                    <span className="font-extrabold text-[14px] uppercase leading-none whitespace-nowrap">{data.caliber === 'Diğer' ? data.caliberOther : data.caliber}</span>
                </div>
                <div className="flex flex-col w-1/2 items-end border-l border-black pl-1">
                    <span className="font-bold text-[9px] uppercase leading-none text-gray-700 mb-[2px]">Ş.KALIN</span>
                    <span className="font-extrabold text-[14px] uppercase leading-none whitespace-nowrap">{data.stripThickness}</span>
                </div>
            </div>
            
            {/* Alt Kısım: Diğer Bilgiler */}
            <div className="flex flex-col gap-[2px]">
                <div className="font-bold text-[11px] uppercase whitespace-nowrap leading-[1.2]">TARİH: {format(new Date(), 'dd.MM.yyyy HH:mm')}</div>
                <div className="font-bold text-[11px] uppercase whitespace-nowrap leading-[1.2]">VARDİYA: {data.shift} - M.GÖZ: {data.machineEye}</div>
                <div className="font-bold text-[11px] uppercase whitespace-nowrap leading-[1.2]">ÇAP: {data.diameter} - BOY: {data.heightValue}</div>
                <div className="font-bold text-[11px] uppercase whitespace-nowrap leading-[1.2]">Ş.LOT: {data.stripLot}</div>
                <div className="font-bold text-[11px] uppercase whitespace-nowrap leading-[1.2]">OPERATÖR: {data.operatorName}</div>
                <div className="font-bold text-[11px] uppercase whitespace-nowrap leading-[1.2]">YIKAYAN: {data.washerName || ""}</div>
                
                {data.description && (
                    <div className="font-medium text-[9px] border-t border-black pt-1 mt-[2px] shrink-0 italic leading-normal whitespace-normal break-words">
                        NOT: {data.description}
                    </div>
                )}
            </div>
        </div>
    );
});
ProductLabel.displayName = 'ProductLabel';

const ApprovalLabel = ({ shipment, type }: { shipment: CupShipment; type: ApprovalType }) => {
    let approvalData: any = null;

    switch (type) {
        case 'qc':
            if (!shipment.qcTechnicianName) return null;
            if (shipment.status === 'Beklemede') {
                approvalData = {
                    title: "Kalite Kontrol",
                    approverName: shipment.qcTechnicianName,
                    timestamp: shipment.qcTimestamp,
                    notes: shipment.qcNotes,
                    status: 'pending'
                };
            } else {
                 approvalData = {
                    title: "Kalite Kontrol",
                    approverName: shipment.qcTechnicianName,
                    timestamp: shipment.qcTimestamp,
                    notes: shipment.qcNotes,
                    status: shipment.isQcApproved ? 'approved' : 'rejected'
                };
            }
            break;
        case 'kk_conditional':
            if (!shipment.kkConditionalApproverName) return null;
            approvalData = {
                title: "KK Şartlı Kabul",
                approverName: shipment.kkConditionalApproverName,
                timestamp: shipment.kkConditionalApprovalTimestamp,
                notes: shipment.kkConditionalApprovalNotes,
                status: shipment.isKkConditionalApproved ? 'conditionally_accepted' : 'conditionally_rejected'
            };
            break;
        case 'kf':
            if (!shipment.capsuleFactoryApproverName) return null;
            approvalData = {
                title: "Kapsül Fab.",
                approverName: shipment.capsuleFactoryApproverName,
                timestamp: shipment.capsuleFactoryApprovalTimestamp,
                notes: shipment.kfNotes,
                status: shipment.isKfApproved ? 'approved' : 'rejected'
            };
            break;
        case 'kf_conditional':
            if (!shipment.kfConditionalApproverName) return null;
            approvalData = {
                title: "KF Şartlı Kabul",
                approverName: shipment.kfConditionalApproverName,
                timestamp: shipment.kfConditionalApprovalTimestamp,
                notes: shipment.kfConditionalApprovalNotes,
                status: shipment.isKfConditionalApproved ? 'conditionally_accepted' : 'conditionally_rejected'
            };
            break;
    }

    if (!approvalData) return <div className="p-4">Bu işlem için yazdırılacak veri yok.</div>;

    return (
        <div className="printable-label bg-white text-black p-4 border rounded-md font-sans space-y-2">
            <div className="border-b pb-2 text-sm">
                <h3 className="font-bold text-center mb-1">ÜRÜN BİLGİSİ</h3>
                <div className="flex justify-between"><span className="font-bold">Ürün Adı:</span> <span className="font-semibold">{shipment.productName}</span></div>
                <div className="flex justify-between"><span className="font-bold">Lot No:</span> <span className="font-semibold">{shipment.lotNumber}</span></div>
                <div className="flex justify-between"><span className="font-bold">Miktar:</span> <span className="font-semibold">{shipment.quantity.toLocaleString('tr-TR')} kg</span></div>
            </div>
            <ApprovalBox {...approvalData} />
        </div>
    );
};

const PrintDialog = ({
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
        const printWindow = window.open('', '', 'height=600,width=800');
        if (printWindow) {
            printWindow.document.write('<html><head><title>Yazdır</title>');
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
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Etiket Önizleme</DialogTitle>
                    <DialogDescription>
                        Aşağıdaki etiket yazdırılacak. Onaylıyorsanız yazdırın.
                    </DialogDescription>
                </DialogHeader>
                <div>{children}</div>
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

const PrintableTable = ({ shipments }: { shipments: CupShipment[] }) => {
    return (
        <div className="printable-table printable-landscape bg-white text-black p-4">
            <h1 className="text-2xl font-bold mb-4 text-center">Cup/Örs Sevkiyat Geçmişi</h1>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Ürün Adı</TableHead>
                        <TableHead>Lot No.</TableHead>
                        <TableHead>Şerit Lot No.</TableHead>
                        <TableHead>Şerit Kalınlığı</TableHead>
                        <TableHead>Miktar (kg)</TableHead>
                        <TableHead>Operatör</TableHead>
                        <TableHead>Kayıt Tarihi</TableHead>
                        <TableHead>Durum</TableHead>
                        <TableHead>Notlar</TableHead>
                        <TableHead>K.K. Onaycısı</TableHead>
                        <TableHead>KK Onay Tarihi</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {shipments.map((shipment) => (
                        <TableRow key={shipment.id}>
                            <TableCell>{shipment.productName}</TableCell>
                            <TableCell>{shipment.lotNumber}</TableCell>
                            <TableCell>{shipment.stripLotNumber || '—'}</TableCell>
                            <TableCell>{shipment.stripThickness ? String(shipment.stripThickness).replace('.', ',') : '—'}</TableCell>
                            <TableCell>{shipment.quantity.toLocaleString('tr-TR')}</TableCell>
                            <TableCell>{shipment.operatorName}</TableCell>
                            <TableCell>{new Date(shipment.submissionTimestamp).toLocaleString('tr-TR')}</TableCell>
                            <TableCell>{shipment.status}</TableCell>
                            <TableCell className="max-w-[200px] whitespace-pre-wrap break-words">{`${shipment.operatorNotes || ''} ${shipment.qcNotes || ''} ${shipment.kfNotes || ''} ${shipment.kkConditionalApprovalNotes || ''} ${shipment.kfConditionalApprovalNotes || ''}`.trim() || '—'}</TableCell>
                            <TableCell>{shipment.qcTechnicianName || '—'}</TableCell>
                            <TableCell>{shipment.qcTimestamp ? new Date(shipment.qcTimestamp).toLocaleString('tr-TR') : '—'}</TableCell>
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
            printWindow.close();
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


export default function SevkiyatPage() {
    const labelRef = React.useRef<HTMLDivElement>(null);
    const { 
        cupShipments, addCupShipment, reviewCupShipment, ensureCupShipmentQr, revertCupShipmentStatus,
        deleteCupShipment, updateCupShipment, hasPermission, dataLoaded,
        pendingQcApprovalCount, pendingKfApprovalCount, pendingKkConditionalApprovalCount, pendingKfConditionalApprovalCount,
        currentUser, fetchAndSetCupShipments, isFetchingCupShipments, cupShipmentLoadError
    } = useStore()
    const { toast } = useToast()
    
    // Dynamic Product Management State
    interface CupOrsProduct {
      id: string;
      name: string;
    }
    const [products, setProducts] = React.useState<CupOrsProduct[]>([]);
    const [newProductName, setNewProductName] = React.useState("");
    const [isManageProductsOpen, setIsManageProductsOpen] = React.useState(false);

    React.useEffect(() => {
        const q = query(collection(db, 'cupOrsProducts'), orderBy('name', 'asc'));
        const unsubscribe = onSnapshot(q, async (snapshot) => {
            if (snapshot.empty) {
                const defaults = [
                    "Cup (9mm)",
                    "Cup (5.56mm)",
                    "Cup (7.62mm)",
                    "Cup (.223 Rem)",
                    "Örs (9mm)",
                    "Örs (5.56mm)",
                    "Örs (7.62mm)"
                ];
                // Avoid parallel execution collision
                const batchPromises = defaults.map(name => addDoc(collection(db, 'cupOrsProducts'), { name }));
                await Promise.all(batchPromises);
            } else {
                const loaded = snapshot.docs.map(doc => ({ id: doc.id, name: doc.data().name } as CupOrsProduct));
                setProducts(loaded);
            }
        }, (error) => {
            console.error("Error fetching cupOrsProducts:", error);
        });

        return () => unsubscribe();
    }, []);

    const handleAddProduct = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newProductName.trim()) return;
        
        if (products.some(p => p.name.toLowerCase() === newProductName.trim().toLowerCase())) {
            toast({ title: "Hata", description: "Bu ürün zaten listede mevcut.", variant: "destructive" });
            return;
        }

        try {
            await addDoc(collection(db, 'cupOrsProducts'), { name: newProductName.trim() });
            toast({ title: "Başarılı", description: "Yeni ürün başarıyla eklendi." });
            setNewProductName("");
        } catch (err: any) {
            toast({ title: "Hata", description: "Ürün eklenemedi: " + err.message, variant: "destructive" });
        }
    };

    const handleRemoveProduct = async (id: string) => {
        try {
            await deleteDoc(doc(db, 'cupOrsProducts', id));
            toast({ title: "Başarılı", description: "Ürün başarıyla silindi." });
        } catch (err: any) {
            toast({ title: "Hata", description: "Ürün silinemedi: " + err.message, variant: "destructive" });
        }
    };
    
    const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);
    const [isTablePrintDialogOpen, setIsTablePrintDialogOpen] = React.useState(false);
    const [isProductLabelDialogOpen, setIsProductLabelDialogOpen] = React.useState(false);
    const [shipmentToPrint, setShipmentToPrint] = React.useState<{ shipment: CupShipment; type: PrintType } | null>(null);
    const [qrPrintData, setQrPrintData] = React.useState<{ shipment: CupShipment; dataUrl: string; approvalUrl: string } | null>(null);
    const [isQrPrintDialogOpen, setIsQrPrintDialogOpen] = React.useState(false);
    const [qrLoadingShipmentId, setQrLoadingShipmentId] = React.useState<string | null>(null);

    const triggerIndividualPrint = (shipment: CupShipment, type: PrintType) => {
        setShipmentToPrint({ shipment, type });
        setIsPrintDialogOpen(true);
    };

    const handleOpenQrPrint = async (shipment: CupShipment) => {
        setQrLoadingShipmentId(shipment.id);
        try {
            const token = shipment.qrToken || await ensureCupShipmentQr(shipment.id);
            const approvalUrl = `${window.location.origin}/cup-ors-sevkiyat/qr/${encodeURIComponent(token)}`;
            const shortQrUrl = `${window.location.origin}/q/${encodeURIComponent(token)}`;
            const dataUrl = await QRCode.toDataURL(shortQrUrl, {
                errorCorrectionLevel: 'M',
                margin: 3,
                width: 1200,
            });
            setQrPrintData({ shipment: { ...shipment, qrToken: token }, dataUrl, approvalUrl });
            setIsQrPrintDialogOpen(true);
        } catch (error) {
            toast({
                title: "QR kod oluşturulamadı",
                description: error instanceof Error ? error.message : "Beklenmeyen bir hata oluştu.",
                variant: "destructive",
            });
        } finally {
            setQrLoadingShipmentId(null);
        }
    };

    const handlePrintQr = () => {
        if (!qrPrintData) return;
        const printWindow = window.open('', '_blank', 'width=700,height=850');
        if (!printWindow) {
            toast({ title: "Yazdırma penceresi açılamadı", description: "Tarayıcı açılır pencere iznini kontrol edin.", variant: "destructive" });
            return;
        }
        const markup = renderToStaticMarkup(<CupShipmentQrLabel shipment={qrPrintData.shipment} qrDataUrl={qrPrintData.dataUrl} />);
        const stylesheets = Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map(node => node.outerHTML).join('');
        printWindow.document.write(`<!doctype html><html><head><title>Cup-Örs Sevkiyat QR</title>${stylesheets}<style>
            @page { size: auto; margin: 0; }
            html, body {
                width: 100%;
                height: 100%;
                margin: 0;
                background: #fff;
                overflow: hidden;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
            }
            body {
                display: flex;
                align-items: stretch;
                justify-content: center;
            }
            .cup-shipment-qr-print-page {
                width: 100vw;
                height: 100vh;
                padding: min(1.8vw, 1.8vh, 2.2mm);
                box-sizing: border-box;
                display: flex;
                align-items: stretch;
                justify-content: center;
                background: #fff;
                overflow: hidden;
                page-break-after: avoid;
                page-break-before: avoid;
                page-break-inside: avoid;
            }
            .cup-shipment-qr-label {
                width: 100% !important;
                height: 100% !important;
                max-width: none !important;
                margin: 0 !important;
                padding: min(1.8vw, 1.8vh, 2.2mm) !important;
                box-sizing: border-box !important;
                border: max(1.5px, 0.3vmin) solid #0f172a !important;
                border-radius: clamp(2mm, 4vmin, 6mm) !important;
                box-shadow: none !important;
                display: flex !important;
                flex-direction: column !important;
                overflow: hidden !important;
            }
            .cup-shipment-qr-code {
                flex: 1 1 auto !important;
                min-height: 0 !important;
                min-width: 0 !important;
                width: 100% !important;
                padding: 0 0 min(1.2vw, 1.2vh, 1.6mm) 0 !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                overflow: hidden !important;
            }
            .cup-shipment-qr-code img {
                width: 100% !important;
                height: 100% !important;
                max-width: 100% !important;
                max-height: 100% !important;
                object-fit: contain !important;
                image-rendering: pixelated;
            }
            .cup-shipment-qr-details {
                flex: 0 0 auto !important;
                display: grid !important;
                grid-template-columns: minmax(11mm, 25%) minmax(0, 1fr) !important;
                align-content: start !important;
                min-width: 0 !important;
                height: auto !important;
                gap: min(0.7vw, 0.7vh, 1mm) min(1.2vw, 1.2vh, 1.7mm) !important;
                border-top: max(1.5px, 0.25vmin) solid #0f172a !important;
                border-left: 0 !important;
                padding: min(1.2vw, 1.2vh, 1.6mm) 0 0 0 !important;
                font-size: clamp(8pt, 4.4vmin, 16pt) !important;
                line-height: 1.08 !important;
                overflow: visible !important;
            }
            .cup-shipment-qr-details dt,
            .cup-shipment-qr-details dd {
                margin: 0 !important;
                min-width: 0 !important;
                overflow-wrap: anywhere !important;
            }
            .cup-shipment-qr-note-label {
                grid-column: 1 / -1 !important;
                margin-top: min(0.6vw, 0.6vh, 0.8mm) !important;
                padding-top: min(0.7vw, 0.7vh, 1mm) !important;
                border-top: max(1px, 0.18vmin) solid #64748b !important;
                font-size: 0.78em !important;
                line-height: 1 !important;
            }
            .cup-shipment-qr-note-value {
                grid-column: 1 / -1 !important;
                font-size: 0.88em !important;
                line-height: 1.04 !important;
                overflow-wrap: anywhere !important;
            }
            .cup-shipment-qr-label--note-long .cup-shipment-qr-note-value {
                font-size: max(5.8pt, 0.72em) !important;
                line-height: 1 !important;
            }
            .cup-shipment-qr-label--note-very-long .cup-shipment-qr-note-value {
                font-size: max(5.2pt, 0.62em) !important;
                line-height: 0.98 !important;
            }
            button { display: none !important; }
        </style></head><body><main class="cup-shipment-qr-print-page">${markup}</main></body></html>`);
        printWindow.document.close();
        printWindow.focus();
        window.setTimeout(() => {
            printWindow.print();
            printWindow.close();
        }, 700);
    };


    // Operator form state
    const [productName, setProductName] = React.useState("")
    const [lotNumber, setLotNumber] = React.useState("")
    const [stripLotNumber, setStripLotNumber] = React.useState("")
    const [stripThickness, setStripThickness] = React.useState<string>("");
    const [quantity, setQuantity] = React.useState("")
    const [description, setDescription] = React.useState("");

    // Product Label State
    const [labelData, setLabelData] = React.useState({
        caliber: "9mm",
        caliberOther: "",
        shift: "X",
        machineEye: "1",
        diameter: "",
        heightValue: "",
        stripThickness: "",
        stripLot: "",
        description: "",
        operatorName: currentUser?.name || "",
        operatorType: "Auto",
        washerName: ""
    });
    const [labelWidth, setLabelWidth] = React.useState(56);
    const [labelHeight, setLabelHeight] = React.useState(40);

    React.useEffect(() => {
        if (currentUser && labelData.operatorType === "Auto") {
            setLabelData(prev => ({ ...prev, operatorName: currentUser.name }));
        }
    }, [currentUser, labelData.operatorType]);

    // QC Dialog state
    const [isReviewDialogOpen, setReviewDialogOpen] = React.useState(false)
    const [selectedShipment, setSelectedShipment] = React.useState<CupShipment | null>(null)
    const [qcNotes, setQcNotes] = React.useState("")
    const [reviewDecision, setReviewDecision] = React.useState<'Onaylandı' | 'Reddet' | 'Beklemede' | null>(null)
    const [isReviewSubmitting, setIsReviewSubmitting] = React.useState(false)

    // Edit Dialog state
    const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
    const [shipmentToEdit, setShipmentToEdit] = React.useState<CupShipment | null>(null);

    // Delete dialog state
    const [shipmentToDelete, setShipmentToDelete] = React.useState<string | null>(null);
    const [isAlertOpen, setIsAlertOpen] = React.useState(false);

    // Filter and pagination state
    const [searchFilter, setSearchFilter] = React.useState("");
    const [statusFilter, setStatusFilter] = React.useState<'all' | string>('all');
    const [productFilter, setProductFilter] = React.useState<'all' | 'cup' | 'ors'>('all');
    const [date, setDate] = React.useState<DateRange | undefined>({
      from: new Date(new Date().setDate(new Date().getDate() - 2)), // 3 days including today
      to: new Date(),
    });
    const [showKkFollowUp, setShowKkFollowUp] = React.useState(false);

    const toDateInputValue = (d?: Date) => {
        if (!d || Number.isNaN(d.getTime())) return '';
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const parseDateInput = (value: string) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
        const [y, m, d] = value.split('-').map(Number);
        return new Date(y, m - 1, d);
    };

    const handleDateChange = (newDate: DateRange | undefined) => {
        if (newDate?.from && newDate?.to && !hasPermission('view_unlimited_shipment_history') && currentUser?.role !== 'Admin') {
            const diffTime = Math.abs(newDate.to.getTime() - newDate.from.getTime());
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            if (diffDays > 31) {
                toast({
                    title: "Kısıtlı Veri Aralığı",
                    description: "Standart kullanıcılar maksimum 1 aylık veri görüntüleyebilir. Lütfen daha dar bir aralık seçin.",
                    variant: "destructive"
                });
                return;
            }
        }
        setDate(newDate);
    };

    React.useEffect(() => {
        let cancelled = false;
        let unsubscribe: (() => void) | undefined;
        const setup = async () => {
            const unsub = await fetchAndSetCupShipments(date);
            if (typeof unsub === 'function') {
                if (cancelled) unsub();
                else unsubscribe = unsub;
            }
        };
        setup();
        return () => {
            cancelled = true;
            if (unsubscribe) unsubscribe();
        };
    }, [fetchAndSetCupShipments, date]);
    const [currentPage, setCurrentPage] = React.useState(1);
    const itemsPerPage = 50;
    
    const canCreate = hasPermission('create_cup_shipment');
    const canReviewQc = hasPermission('review_cup_shipment_qc');
    const canReviewKf = hasPermission('review_cup_shipment_kf');
    const canReviewConditional = hasPermission('review_cup_shipment_conditional');
    const canRevertBase = hasPermission('revert_cup_shipment_status');
    const canOverride = hasPermission('override_cup_shipment_status');
    const canDelete = hasPermission('delete_cup_shipment');
    const canEdit = hasPermission('edit_cup_shipment');
    const canUseQr = canCreate || canEdit || canReviewQc || canReviewKf || canReviewConditional || canRevertBase || canOverride;

    const handleStripThicknessButtonClick = (value: number) => {
        setStripThickness(String(value).replace('.', ','));
    };

    const filteredShipments = React.useMemo(() => {
        let shipments = cupShipments;

        // 1. Filter by date (ALWAYS respect the date)
        if (date?.from) {
          const fromDate = new Date(date.from);
          fromDate.setHours(0, 0, 0, 0);
          const toDate = date.to ? new Date(date.to) : new Date(date.from);
          toDate.setHours(23, 59, 59, 999);
          shipments = shipments.filter(shipment => {
              const shipmentDate = new Date(shipment.submissionTimestamp);
              return shipmentDate >= fromDate && shipmentDate <= toDate;
          });
        } else {
          // Return empty when date is empty to prevent showing all historical data
          return [];
        }

        // 2. Filter by Search Term
        if (searchFilter) {
            const lowerSearch = searchFilter.toLowerCase();
            shipments = shipments.filter(s => 
                s.lotNumber.toLowerCase().includes(lowerSearch) ||
                s.productName.toLowerCase().includes(lowerSearch) ||
                s.operatorName.toLowerCase().includes(lowerSearch) ||
                (s.stripLotNumber && s.stripLotNumber.toLowerCase().includes(lowerSearch))
            );
        }

        // 3. Apply KK Follow-up OR standard filters
        if (showKkFollowUp) {
            // KK şartlı kabul bekleyenleri ve olumlu/olumsuz karar verilenleri göster.
            shipments = shipments.filter(s => 
                s.status === 'Şartlı Kabul Bekliyor (KK)' || 
                s.isKkConditionalApproved === true ||
                s.isKkConditionalApproved === false
            );
        } else {
            // Normal filtreler
            if (productFilter !== 'all') {
                shipments = shipments.filter(shipment => {
                    const lowerCaseProduct = shipment.productName.toLowerCase();
                    if (productFilter === 'cup') return lowerCaseProduct.includes('cup');
                    if (productFilter === 'ors') return lowerCaseProduct.includes('örs');
                    return true;
                });
            }
            
            if (statusFilter !== 'all') {
                if(statusFilter === 'Şartlı Kabul Bekliyor') {
                    shipments = shipments.filter(s => s.status.startsWith('Şartlı Kabul Bekliyor'));
                } else if(statusFilter === 'Reddedildi') {
                    shipments = shipments.filter(s => s.status === 'Reddedildi');
                } else {
                    shipments = shipments.filter(s => s.status === statusFilter);
                }
            }
        }

        return [...shipments].sort((a, b) => new Date(b.submissionTimestamp).getTime() - new Date(a.submissionTimestamp).getTime());
    }, [cupShipments, date, statusFilter, productFilter, searchFilter, showKkFollowUp]);

    const paginatedShipments = React.useMemo(() => {
      const startIndex = (currentPage - 1) * itemsPerPage;
      return filteredShipments.slice(startIndex, startIndex + itemsPerPage);
    }, [filteredShipments, currentPage]);

    const totalPages = Math.ceil(filteredShipments.length / itemsPerPage);


    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!productName || !quantity || !lotNumber) {
            toast({ title: "Hata", description: "Lütfen ürün, lot numarası ve miktar alanlarını doldurun.", variant: "destructive" })
            return
        }

        const parsedStripThickness = stripThickness ? parseFloat(stripThickness.replace(',', '.')) : undefined;
        if (stripThickness && isNaN(parsedStripThickness as any)) {
            toast({ title: "Hata", description: "Lütfen geçerli bir şerit kalınlığı girin.", variant: "destructive" });
            return;
        }

        await addCupShipment({
            productName,
            lotNumber,
            stripLotNumber: stripLotNumber || undefined,
            stripThickness: parsedStripThickness,
            quantity: parseFloat(quantity),
            operatorNotes: description || undefined,
        })
        setProductName("")
        setLotNumber("")
        setStripLotNumber("")
        setStripThickness("")
        setQuantity("")
        setDescription("");
        toast({ title: "Başarılı", description: "Sevkiyat kaydı oluşturuldu ve onaya gönderildi." })
    }

    const handleOpenReviewDialog = (shipment: CupShipment, decision: 'Onaylandı' | 'Reddet' | 'Beklemede') => {
        setSelectedShipment(shipment)
        setReviewDecision(decision)
        setQcNotes(""); // Always start with empty notes for a new review
        setReviewDialogOpen(true)
    }

    const handleConfirmReview = async () => {
        if (!selectedShipment || !reviewDecision) return
        if (reviewDecision === 'Reddet' && !qcNotes.trim()) {
            toast({ title: "Hata", description: "Reddetme nedenini açıklama alanına girmeniz zorunludur.", variant: "destructive" })
            return
        }
        setIsReviewSubmitting(true)
        try {
            await reviewCupShipment(selectedShipment.id, reviewDecision, qcNotes, 'manual', selectedShipment.status)
            setReviewDialogOpen(false)
            toast({ title: "Başarılı", description: "Kayıt başarıyla güncellendi." })
        } catch (error) {
            toast({
                title: "İşlem yapılamadı",
                description: error instanceof Error ? error.message : "Beklenmeyen bir hata oluştu.",
                variant: "destructive",
            })
        } finally {
            setIsReviewSubmitting(false)
        }
    }
    
    const handleDeleteClick = (shipmentId: string) => {
      setShipmentToDelete(shipmentId);
      setIsAlertOpen(true);
    };

    const handleConfirmDelete = async () => {
        if (shipmentToDelete) {
          await deleteCupShipment(shipmentToDelete);
          toast({
              title: "Başarılı",
              description: "Sevkiyat kaydı başarıyla silindi.",
          });
          setShipmentToDelete(null);
          setIsAlertOpen(false);
        }
    };
    
    const handleRevertStatus = async (shipmentId: string) => {
        await revertCupShipmentStatus(shipmentId);
        toast({
            title: "Başarılı",
            description: "İşlem durumu bir önceki adıma geri alındı.",
        });
    };
    
    const handleExport = () => {
        if (filteredShipments.length === 0) {
            toast({ title: "Veri Yok", description: "Dışa aktarılacak veri bulunamadı." });
            return;
        }
        const dataToExport = filteredShipments.map(s => ({
            'Ürün Adı': s.productName,
            'Lot No.': s.lotNumber,
            'Şerit Lot No.': s.stripLotNumber || '—',
            'Şerit Kalınlığı': s.stripThickness || '—',
            'Miktar (kg)': s.quantity,
            'Operatör': s.operatorName,
            'Kayıt Tarihi': new Date(s.submissionTimestamp).toLocaleString('tr-TR'),
            'Durum': s.status,
            'Notlar': `${s.operatorNotes || ''} ${s.qcNotes || ''} ${s.kfNotes || ''} ${s.kkConditionalApprovalNotes || ''} ${s.kfConditionalApprovalNotes || ''}`.trim(),
            'Kalite Kontrolcü': s.qcTechnicianName || '—',
            'KK Onay Tarihi': s.qcTimestamp ? new Date(s.qcTimestamp).toLocaleString('tr-TR') : '—',
            'Kapsül Fab. Onaycısı': s.capsuleFactoryApproverName || '—',
            'Fabrika Onay Tarihi': s.capsuleFactoryApprovalTimestamp ? new Date(s.capsuleFactoryApprovalTimestamp).toLocaleString('tr-TR') : '—',
            'KK Şartlı Onaycı': s.kkConditionalApproverName || '—',
            'KK Şartlı Onay Tarihi': s.kkConditionalApprovalTimestamp ? new Date(s.kkConditionalApprovalTimestamp).toLocaleString('tr-TR') : '—',
            'KF Şartlı Onaycı': s.kfConditionalApproverName || '—',
            'KF Şartlı Onay Tarihi': s.kfConditionalApprovalTimestamp ? new Date(s.kfConditionalApprovalTimestamp).toLocaleString('tr-TR') : '—',
        }));
    
        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Sevkiyat Geçmişi");
        
        const colWidths = Object.keys(dataToExport[0]).map(key => ({
            wch: Math.max(key.length, ...dataToExport.map(row => String(row[key as keyof typeof row] || '').length)) + 2
        }));
        worksheet["!cols"] = colWidths;
    
        XLSX.writeFile(workbook, `CupOrsSevkiyat_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    const getDialogTitle = () => {
        if (!selectedShipment || !reviewDecision) return "";
        
        switch(selectedShipment.status) {
            case 'Onay Bekliyor':
                 return `KK Değerlendirmesi`;
            case 'Beklemede':
                 return `KK Değerlendirmesi (Beklemeden Çıkar)`;
            case 'Kapsül Fabrikası Onayı Bekliyor':
                 return `Kapsül Fabrikası Değerlendirmesi`;
            case 'Şartlı Kabul Bekliyor (KK)':
                 return `Yönetici Değerlendirmesi (KK Reddi Sonrası)`;
            case 'Şartlı Kabul Bekliyor (KF)':
                 return `Yönetici Değerlendirmesi (KF Reddi Sonrası)`;
            default:
                return "Onay Formu";
        }
    }
    
    const getDialogDescription = () => {
        if (!selectedShipment) return "";
        const baseDescription = (
            <>
                <b>Ürün:</b> {selectedShipment.productName} <br />
                <b>Lot No:</b> {selectedShipment.lotNumber} <br />
                <b>Miktar:</b> {selectedShipment.quantity} kg
            </>
        );

        switch (selectedShipment.status) {
            case 'Onay Bekliyor':
                return <>Kalite kontrol değerlendirmenizi ve notlarınızı girin. {baseDescription}</>;
            case 'Beklemede':
                return <>Beklemeye alınan bu ürün için nihai kararınızı girin. {baseDescription}</>;
            case 'Kapsül Fabrikası Onayı Bekliyor':
                return <>Kapsül fabrikası olarak onayınızı veya reddinizi belirtin. {baseDescription}</>;
            case 'Şartlı Kabul Bekliyor (KK)':
                return <>KK tarafından reddedilen bu ürün için yönetici olarak şartlı kabul kararınızı girin. Onaylarsanız ürün KF onayına gidecektir. {baseDescription}</>;
            case 'Şartlı Kabul Bekliyor (KF)':
                return <>KF tarafından reddedilen bu ürün için yönetici olarak nihai kararınızı girin. {baseDescription}</>;
            default:
                return baseDescription;
        }
    }

    const getRowColorClass = (productName: string) => {
        if (productName.includes("9mm")) {
            return "bg-green-100 dark:bg-green-900/30 hover:bg-green-200 dark:hover:bg-green-900/40";
        }
        if (productName.includes("5.56mm")) {
            return "bg-red-100 dark:bg-red-900/30 hover:bg-red-200 dark:hover:bg-red-900/40";
        }
        if (productName.includes("7.62mm")) {
            return "bg-blue-100 dark:bg-blue-900/30 hover:bg-blue-200 dark:hover:bg-blue-900/40";
        }
        return "";
    };

    if (!dataLoaded.cupShipments) {
        return (
            <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        );
    }

    return (
        <div>
            {cupShipmentLoadError && <div role="alert" className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{cupShipmentLoadError}</div>}
            <div className={cn("flex flex-col gap-8", mobile.page)}>
                <div className={cn("flex items-center justify-between", mobile.heading)}>
                    <div>
                        <h1 className="text-3xl font-bold">Cup-Örs Sevkiyat</h1>
                        <p className="text-muted-foreground">
                            Ürünleri tartıp kalite kontrol onayı için sevkiyat kaydı oluşturun.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button asChild size="lg" variant="outline">
                            <Link href="/cup-ors-sevkiyat/qr-tara"><ScanLine className="mr-2 h-5 w-5" />QR Tara</Link>
                        </Button>
                        <Button
                            size="lg"
                            className="bg-blue-600 hover:bg-blue-700 text-white font-bold"
                            onClick={() => setIsProductLabelDialogOpen(true)}
                        >
                            <Printer className="mr-2 h-5 w-5" /> Ürün Etiket Oluştur
                        </Button>
                    </div>
                </div>
                 <div className={cn("grid gap-4 md:grid-cols-2 lg:grid-cols-4", mobile.counters)}>
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Kalite Kontrol Onayı Bekleyenler</CardTitle>
                        <UserCheck className="h-4 w-4 text-yellow-500" />
                        </CardHeader>
                        <CardContent>
                        <div className="text-2xl font-bold">{pendingQcApprovalCount}</div>
                        <p className="text-xs text-muted-foreground">Kalite kontrol onayı veya bekletilen sevkiyat sayısı</p>
                        </CardContent>
                    </Card>
                     <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">KK Şartlı Kabul Bekleyenler</CardTitle>
                        <AlertTriangle className="h-4 w-4 text-amber-500" />
                        </CardHeader>
                        <CardContent>
                        <div className="text-2xl font-bold">{pendingKkConditionalApprovalCount}</div>
                        <p className="text-xs text-muted-foreground">KK reddi sonrası yönetici onayı bekleyenler</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Kapsül Fabrikası Onayı Bekleyenler</CardTitle>
                        <Factory className="h-4 w-4 text-blue-500" />
                        </CardHeader>
                        <CardContent>
                        <div className="text-2xl font-bold">{pendingKfApprovalCount}</div>
                        <p className="text-xs text-muted-foreground">Kapsül fabrikası onayı bekleyen sevkiyat sayısı</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">KF Şartlı Kabul Bekleyenler</CardTitle>
                        <AlertTriangle className="h-4 w-4 text-red-500" />
                        </CardHeader>
                        <CardContent>
                        <div className="text-2xl font-bold">{pendingKfConditionalApprovalCount}</div>
                        <p className="text-xs text-muted-foreground">KF reddi sonrası yönetici onayı bekleyenler</p>
                        </CardContent>
                    </Card>
                </div>


                {canCreate && (
                    <Card className={mobile.entry}>
                        <form onSubmit={handleSubmit}>
                            <CardHeader>
                                <CardTitle>Yeni Sevkiyat Kaydı</CardTitle>
                                <CardDescription>
                                    Ürün adı, lot numarası ve miktarını girerek kaydı onaya gönderin.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                    <div className="space-y-2 lg:col-span-1">
                                        <div className="flex justify-between items-center">
                                            <Label htmlFor="productName">Ürün Adı</Label>
                                            <Button 
                                                type="button" 
                                                variant="link" 
                                                size="sm" 
                                                className="h-auto p-0 text-xs flex items-center gap-1"
                                                onClick={() => setIsManageProductsOpen(true)}
                                            >
                                                <Edit className="h-3 w-3" /> Ürünleri Yönet
                                            </Button>
                                        </div>
                                        <Select value={productName} onValueChange={setProductName}>
                                            <SelectTrigger id="productName">
                                                <SelectValue placeholder="Ürün Seçin" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {products.map(p => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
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
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                     <div className="space-y-2">
                                        <Label>Şerit Kalınlığı</Label>
                                        <div className={cn("flex items-center gap-2", mobile.thickness)}>
                                            {[0.42, 0.52, 0.61, 0.67, 0.98].map((thickness) => (
                                                <Button
                                                    key={thickness}
                                                    type="button"
                                                    variant={stripThickness === String(thickness).replace('.', ',') ? "default" : "outline"}
                                                    onClick={() => handleStripThicknessButtonClick(thickness)}
                                                >
                                                    {String(thickness).replace('.', ',')}
                                                </Button>
                                            ))}
                                            <Input
                                                type="text"
                                                value={stripThickness}
                                                onChange={(e) => setStripThickness(e.target.value)}
                                                placeholder="Diğer..."
                                                className="w-24"
                                            />
                                        </div>
                                    </div>
                                     <div className="space-y-2">
                                        <Label htmlFor="description">Açıklama</Label>
                                        <Textarea 
                                            id="description" 
                                            value={description}
                                            onChange={(e) => setDescription(e.target.value)}
                                            placeholder="Sevkiyat ile ilgili ek notlar..."
                                            rows={2}
                                        />
                                    </div>
                                </div>
                            </CardContent>
                            <CardFooter>
                                <Button type="submit">Onaya Gönder</Button>
                            </CardFooter>
                        </form>
                    </Card>
                )}

                <Card className={mobile.history}>
                    <CardHeader>
                         <div className={cn("flex items-center justify-between", mobile.historyHeading)}>
                            <div>
                                <CardTitle>Sevkiyat Geçmişi</CardTitle>
                                <CardDescription>
                                    Tüm sevkiyat kayıtları ve onay durumları.
                                </CardDescription>
                            </div>
                            <div className={cn("flex items-center justify-end gap-2", mobile.filters)}>
                                 <Input
                                    placeholder="Ara (Lot, Ürün, Operatör...)"
                                    value={searchFilter}
                                    onChange={(e) => setSearchFilter(e.target.value)}
                                    className="max-w-xs"
                                />
                                {canReviewConditional && (
                                    <Button 
                                        variant={showKkFollowUp ? "default" : "outline"}
                                        onClick={() => setShowKkFollowUp(!showKkFollowUp)}
                                        className={cn(
                                            "gap-2",
                                            showKkFollowUp && "bg-blue-600 hover:bg-blue-700 text-white"
                                        )}
                                    >
                                        <ClipboardCheck className="h-4 w-4" />
                                        KK Şartlı Kabul
                                    </Button>
                                )}
                                <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as any)}>
                                    <SelectTrigger className="w-[220px]">
                                        <SelectValue placeholder="Duruma Göre Filtrele" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Tüm Durumlar</SelectItem>
                                        {statusOptions.map(opt => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <Select value={productFilter} onValueChange={(value) => setProductFilter(value as any)}>
                                    <SelectTrigger className="w-[180px]">
                                        <SelectValue placeholder="Ürün Türü Seçin" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Tüm Ürünler</SelectItem>
                                        <SelectItem value="cup">Cup Ürünleri</SelectItem>
                                        <SelectItem value="ors">Örs Ürünleri</SelectItem>
                                    </SelectContent>
                                </Select>
                                <div className="inline-flex h-10 w-full max-w-full shrink-0 flex-nowrap items-center justify-between gap-1.5 rounded-md border bg-background px-2.5 sm:w-auto sm:justify-start">
                                    <input
                                        id="date-from"
                                        type="date"
                                        aria-label="Başlangıç tarihi"
                                        value={toDateInputValue(date?.from)}
                                        onChange={(e) => {
                                            const from = parseDateInput(e.target.value);
                                            if (!from) return;
                                            const nextTo = date?.to && date.to >= from ? date.to : from;
                                            handleDateChange({ from, to: nextTo });
                                        }}
                                        className="h-8 w-[128px] min-w-0 shrink-0 bg-transparent text-xs font-medium text-foreground focus:outline-none sm:w-[134px] sm:text-sm"
                                    />
                                    <span className="shrink-0 text-xs text-muted-foreground">–</span>
                                    <input
                                        id="date-to"
                                        type="date"
                                        aria-label="Bitiş tarihi"
                                        value={toDateInputValue(date?.to)}
                                        onChange={(e) => {
                                            const to = parseDateInput(e.target.value);
                                            if (!to) return;
                                            const nextFrom = date?.from && date.from <= to ? date.from : to;
                                            handleDateChange({ from: nextFrom, to });
                                        }}
                                        className="h-8 w-[128px] min-w-0 shrink-0 bg-transparent text-xs font-medium text-foreground focus:outline-none sm:w-[134px] sm:text-sm"
                                    />
                                </div>
                                <Button onClick={() => setIsTablePrintDialogOpen(true)} variant="outline" disabled={filteredShipments.length === 0}>
                                    <Printer className="mr-2 h-4 w-4" /> Yazdır
                                </Button>
                                <Button onClick={handleExport} variant="outline" disabled={filteredShipments.length === 0}>
                                    <Download className="mr-2 h-4 w-4" />
                                    Excel'e Aktar
                                </Button>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="relative">
                        {isFetchingCupShipments && (
                            <div className="absolute inset-0 bg-white/50 backdrop-blur-[1px] z-10 flex items-center justify-center rounded-md">
                                <div className="flex flex-col items-center gap-2">
                                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                    <p className="text-sm font-medium">Veriler yükleniyor...</p>
                                </div>
                            </div>
                        )}
                        <Table className={mobile.records}>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Ürün Bilgisi</TableHead>
                                    <TableHead>Şerit Bilgisi</TableHead>
                                    <TableHead>Miktar (kg)</TableHead>
                                    <TableHead>Durum</TableHead>
                                    <TableHead>Notlar</TableHead>
                                    <TableHead>Operatör</TableHead>
                                    <TableHead>K.K. Onaycısı</TableHead>
                                    <TableHead>KK Şartlı Onaycısı</TableHead>
                                    <TableHead>Kapsül Fab. Onaycısı</TableHead>
                                    <TableHead>KF Şartlı Onaycısı</TableHead>
                                    <TableHead className="text-right">Eylemler</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {paginatedShipments.map((shipment) => {
                                    const showQcActions = canReviewQc && (shipment.status === 'Onay Bekliyor' || shipment.status === 'Beklemede');
                                    const showKkManagerActions = canReviewConditional && shipment.status === 'Şartlı Kabul Bekliyor (KK)';
                                    const showKfActions = canReviewKf && shipment.status === 'Kapsül Fabrikası Onayı Bekliyor';
                                    const showKfManagerActions = canReviewConditional && shipment.status === 'Şartlı Kabul Bekliyor (KF)';
                                    
                                    const canPerformAction = showQcActions || showKkManagerActions || showKfActions || showKfManagerActions || canDelete || canEdit || canRevertBase || canOverride || canUseQr;

                                    const isRejectedByQc = shipment.isQcApproved === false;
                                    const isRejectedByKf = shipment.isKfApproved === false;
                                    
                                    const combinedNotes = [shipment.operatorNotes, shipment.qcNotes, shipment.kfNotes, shipment.kkConditionalApprovalNotes, shipment.kfConditionalApprovalNotes]
                                      .filter(Boolean)
                                      .join(' / ');

                                    return (
                                    <TableRow key={shipment.id} className={cn(getRowColorClass(shipment.productName))}>
                                        <TableCell data-label="Ürün / Lot">
                                            <div className="font-medium">{shipment.productName}</div>
                                            <div className="text-base text-muted-foreground font-bold">Lot: {shipment.lotNumber}</div>
                                        </TableCell>
                                        <TableCell data-label="Şerit / Kalınlık">
                                            <div className="font-medium">{shipment.stripLotNumber || '—'}</div>
                                            <div className="text-xs text-muted-foreground">{shipment.stripThickness ? `${String(shipment.stripThickness).replace('.', ',')}mm` : '—'}</div>
                                        </TableCell>
                                        <TableCell data-label="Miktar" className="font-medium">{shipment.quantity.toLocaleString('tr-TR')} kg</TableCell>
                                        <TableCell data-label="Durum">
                                            <Badge variant={
                                                shipment.status.startsWith("Onaylandı") ? "default" :
                                                shipment.status.startsWith("Reddedildi") ? "destructive" :
                                                "secondary"
                                            } className={cn({
                                                "bg-green-600 hover:bg-green-700 text-white": shipment.status.startsWith("Onaylandı"),
                                                "bg-yellow-500 hover:bg-yellow-600 text-white": shipment.status.includes("Onay Bekliyor"),
                                                "bg-blue-500 hover:bg-blue-600 text-white": shipment.status.includes("Şartlı Kabul"),
                                                "bg-orange-500 hover:bg-orange-600 text-white": shipment.status === 'Beklemede',
                                                "bg-red-700 hover:bg-red-800": shipment.status.startsWith("Reddedildi"),
                                            })}>
                                                {shipment.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell data-label="Notlar" className="max-w-[150px] whitespace-pre-wrap break-words text-xs">{combinedNotes || '—'}</TableCell>
                                        <TableCell data-label="Operatör / Kayıt Tarihi">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <div>{shipment.operatorName}</div>
                                                    <div className="text-xs text-muted-foreground">{new Date(shipment.submissionTimestamp).toLocaleString('tr-TR')}</div>
                                                </div>
                                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => triggerIndividualPrint(shipment, 'operator')}>
                                                    <Printer className="h-4 w-4" />
                                                    <span className="sr-only">Operatör Etiketi Yazdır</span>
                                                </Button>
                                            </div>
                                        </TableCell>
                                        <TableCell data-label="Kalite Kontrol">
                                        {shipment.qcTechnicianName ? (
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <span className={cn(isRejectedByQc && 'text-destructive font-bold')}>{shipment.qcTechnicianName}</span>
                                                    {shipment.qcTimestamp && <div className="text-xs text-muted-foreground">{new Date(shipment.qcTimestamp).toLocaleString('tr-TR')}</div>}
                                                    {isRejectedByQc && <Badge variant="destructive" className="mt-1">RED</Badge>}
                                                </div>
                                                 <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => triggerIndividualPrint(shipment, 'qc')}>
                                                    <Printer className="h-4 w-4" />
                                                    <span className="sr-only">KK Etiketi Yazdır</span>
                                                </Button>
                                            </div>
                                        ) : '—'}
                                        </TableCell>
                                        <TableCell data-label="KK Şartlı Kabul">
                                            {shipment.kkConditionalApproverName ? (
                                                 <div className="flex items-center justify-between">
                                                    <div>
                                                        <span className={cn(shipment.isKkConditionalApproved && 'text-green-600 font-bold', !shipment.isKkConditionalApproved && 'text-destructive font-bold')}>{shipment.kkConditionalApproverName}</span>
                                                        {shipment.kkConditionalApprovalTimestamp && <div className="text-xs text-muted-foreground">{new Date(shipment.kkConditionalApprovalTimestamp).toLocaleString('tr-TR')}</div>}
                                                        <Badge className={cn({'bg-green-600 text-white': shipment.isKkConditionalApproved, 'bg-destructive': !shipment.isKkConditionalApproved})} >{shipment.isKkConditionalApproved ? 'ŞARTLI KABUL' : 'RED'}</Badge>
                                                    </div>
                                                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => triggerIndividualPrint(shipment, 'kk_conditional')}>
                                                        <Printer className="mr-2 h-4 w-4" />
                                                        <span className="sr-only">KK Şartlı Kabul Etiketi Yazdır</span>
                                                    </Button>
                                                </div>
                                            ) : '—'}
                                        </TableCell>
                                        <TableCell data-label="Kapsül Fabrikası">
                                            {shipment.capsuleFactoryApproverName ? (
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <span className={cn(isRejectedByKf && 'text-destructive font-bold')}>{shipment.capsuleFactoryApproverName}</span>
                                                        {shipment.capsuleFactoryApprovalTimestamp && <div className="text-xs text-muted-foreground">{new Date(shipment.capsuleFactoryApprovalTimestamp).toLocaleString('tr-TR')}</div>}
                                                        {isRejectedByKf && <Badge variant="destructive" className="mt-1">RED</Badge>}
                                                    </div>
                                                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => triggerIndividualPrint(shipment, 'kf')}>
                                                        <Printer className="h-4 w-4" />
                                                        <span className="sr-only">Fabrika Etiketi Yazdır</span>
                                                    </Button>
                                                </div>
                                            ) : '—'}
                                        </TableCell>
                                        <TableCell data-label="KF Şartlı Kabul">
                                            {shipment.kfConditionalApproverName ? (
                                                 <div className="flex items-center justify-between">
                                                    <div>
                                                        <span className={cn(shipment.isKfConditionalApproved && 'text-green-600 font-bold', !shipment.isKfConditionalApproved && 'text-destructive font-bold')}>{shipment.kfConditionalApproverName}</span>
                                                        {shipment.kfConditionalApprovalTimestamp && <div className="text-xs text-muted-foreground">{new Date(shipment.kfConditionalApprovalTimestamp).toLocaleString('tr-TR')}</div>}
                                                        <Badge className={cn({'bg-green-600 text-white': shipment.isKfConditionalApproved, 'bg-destructive': !shipment.isKfConditionalApproved})} >{shipment.isKfConditionalApproved ? 'ŞARTLI KABUL' : 'RED'}</Badge>
                                                    </div>
                                                     <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => triggerIndividualPrint(shipment, 'kf_conditional')}>
                                                        <Printer className="h-4 w-4" />
                                                        <span className="sr-only">KF Şartlı Kabul Etiketi Yazdır</span>
                                                    </Button>
                                                </div>
                                            ) : '—'}
                                        </TableCell>

                                        <TableCell data-label="İşlemler" className="text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            {canPerformAction && (
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button aria-haspopup="true" size="icon" variant="ghost" className="h-8 w-8">
                                                            <MoreHorizontal className="h-4 w-4" />
                                                            <span className="sr-only">Menüyü aç</span>
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className={mobile.actions}>
                                                        <DropdownMenuLabel>İşlemler</DropdownMenuLabel>
                                                        {canUseQr && (
                                                            <>
                                                                <DropdownMenuItem onSelect={(event) => { event.preventDefault(); void handleOpenQrPrint(shipment); }} disabled={qrLoadingShipmentId === shipment.id}>
                                                                    {qrLoadingShipmentId === shipment.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <QrCode className="mr-2 h-4 w-4" />}
                                                                    QR Yazdır
                                                                </DropdownMenuItem>
                                                                <DropdownMenuSeparator />
                                                            </>
                                                        )}
                                                        {(showQcActions || showKfActions || showKkManagerActions || showKfManagerActions) && (
                                                          <>
                                                            <DropdownMenuItem onSelect={(e) => { e.preventDefault(); handleOpenReviewDialog(shipment, 'Onaylandı')}}>
                                                                <CheckCircle className="mr-2 h-4 w-4" /> Onayla
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onSelect={(e) => { e.preventDefault(); handleOpenReviewDialog(shipment, 'Reddet')}} className="text-destructive">
                                                                <XCircle className="mr-2 h-4 w-4" /> Reddet
                                                            </DropdownMenuItem>
                                                            {showQcActions && shipment.status !== 'Beklemede' && (
                                                                <DropdownMenuItem onSelect={(e) => { e.preventDefault(); handleOpenReviewDialog(shipment, 'Beklemede')}} className="text-amber-600">
                                                                    <PauseCircle className="mr-2 h-4 w-4" /> Beklemeye Al
                                                                </DropdownMenuItem>
                                                            )}
                                                          </>
                                                        )}
                                                        {canEdit && (
                                                            <DropdownMenuItem onSelect={() => {
                                                                setShipmentToEdit(shipment);
                                                                setEditDialogOpen(true);
                                                            }}>
                                                                <Edit className="mr-2 h-4 w-4" /> Düzenle
                                                            </DropdownMenuItem>
                                                        )}
                                                        {((canRevertBase && !['Onay Bekliyor', 'Onaylandı', 'Reddedildi'].includes(shipment.status)) || (canOverride && shipment.status !== 'Onay Bekliyor')) && (
                                                          <DropdownMenuItem onSelect={() => handleRevertStatus(shipment.id)}>
                                                              <Undo2 className="mr-2 h-4 w-4" /> İşlemi Geri Al
                                                          </DropdownMenuItem>
                                                        )}
                                                        {canDelete && (
                                                            <>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    className="text-destructive focus:text-destructive-foreground"
                                                                    onSelect={(e) => { e.preventDefault(); handleDeleteClick(shipment.id)}}
                                                                >
                                                                    <Trash2 className="mr-2 h-4 w-4" /> Sil
                                                                </DropdownMenuItem>
                                                            </>
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            )}
                                        </div>
                                        </TableCell>
                                    </TableRow>
                                )})}
                            </TableBody>
                        </Table>
                        <div className={cn("flex items-center justify-end space-x-2 py-4", mobile.pagination)}>
                            <div className="flex-1 text-sm text-muted-foreground">
                                Toplam {filteredShipments.length} kayıttan {Math.min((currentPage - 1) * itemsPerPage + 1, filteredShipments.length)}-{Math.min(currentPage * itemsPerPage, filteredShipments.length)} arası gösteriliyor.
                            </div>
                            <div className="space-x-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
                                    disabled={currentPage === 1}
                                >
                                    Önceki
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
                                    disabled={currentPage === totalPages || totalPages === 0}
                                >
                                    Sonraki
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
            
            <PrintDialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
                {shipmentToPrint?.type === 'operator' && <OperatorLabel shipment={shipmentToPrint.shipment} />}
                {shipmentToPrint?.type && ['qc', 'kf', 'kk_conditional', 'kf_conditional'].includes(shipmentToPrint.type) && (
                    <ApprovalLabel shipment={shipmentToPrint.shipment} type={shipmentToPrint.type as ApprovalType} />
                )}
            </PrintDialog>

            <Dialog open={isQrPrintDialogOpen} onOpenChange={setIsQrPrintDialogOpen}>
                <DialogContent className={cn("max-w-lg", mobile.dialog)}>
                    <DialogHeader>
                        <DialogTitle>QR Sevkiyat Etiketi</DialogTitle>
                        <DialogDescription>Bu QR kodu kalite kontrol, şartlı kabul ve kapsül fabrikası aşamalarının tamamında geçerlidir.</DialogDescription>
                    </DialogHeader>
                    {qrPrintData && (
                        <div className="space-y-4">
                            <CupShipmentQrLabel shipment={qrPrintData.shipment} qrDataUrl={qrPrintData.dataUrl} />
                            <div className="flex flex-wrap justify-center gap-2">
                                <Button variant="outline" asChild>
                                    <a href={qrPrintData.approvalUrl} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Onay ekranını aç</a>
                                </Button>
                                <Button onClick={handlePrintQr}><Printer className="mr-2 h-4 w-4" />Yazdır</Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
             
             <TablePrintDialog
                open={isTablePrintDialogOpen}
                onOpenChange={setIsTablePrintDialogOpen}
            >
                <PrintableTable shipments={filteredShipments} />
            </TablePrintDialog>

            <Dialog open={isReviewDialogOpen} onOpenChange={setReviewDialogOpen}>
                <DialogContent className={mobile.dialog}>
                    <DialogHeader>
                        <DialogTitle>{getDialogTitle()}</DialogTitle>
                        <DialogDescription>
                            {getDialogDescription()}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <Label htmlFor="qcNotes">
                            Açıklamalar {(reviewDecision === 'Reddet' || reviewDecision === 'Beklemede') && <span className="text-red-500">* (Zorunlu)</span>}
                        </Label>
                        <Textarea
                            id="qcNotes"
                            value={qcNotes}
                            onChange={(e) => setQcNotes(e.target.value)}
                            placeholder={reviewDecision === 'Reddet' ? 'Reddetme nedenini buraya yazın...' : 'İsteğe bağlı notlar...'}
                            rows={4}
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setReviewDialogOpen(false)} disabled={isReviewSubmitting}>İptal</Button>
                        <Button onClick={handleConfirmReview} disabled={isReviewSubmitting}>{isReviewSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Kaydet</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <EditShipmentDialog
                shipment={shipmentToEdit}
                isOpen={isEditDialogOpen}
                onOpenChange={setEditDialogOpen}
                productOptions={products.map(p => p.name)}
                onSave={async (id, updates) => {
                    await updateCupShipment(id, updates);
                    setEditDialogOpen(false);
                    toast({ title: "Başarılı", description: "Sevkiyat kaydı güncellendi." });
                }}
            />

             <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Bu sevkiyat kaydı kalıcı olarak silinecektir. Bu işlem geri alınamaz.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>İptal</AlertDialogCancel>
                    <AlertDialogAction onClick={handleConfirmDelete}>Sil</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

            <Dialog open={isProductLabelDialogOpen} onOpenChange={setIsProductLabelDialogOpen}>
                <DialogContent className={cn("max-w-4xl max-h-[90vh] overflow-y-auto", mobile.dialog)}>
                    <DialogHeader>
                        <DialogTitle>Ürün Etiket Oluştur</DialogTitle>
                        <DialogDescription>
                            Üretim için etiket bilgilerini girin ve yazdırın.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 py-4">
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label>Kalibre</Label>
                                <div className="flex flex-wrap gap-2">
                                    {["9mm", "5.56mm", "7.62mm", "Diğer"].map((cal) => (
                                        <Button
                                            key={cal}
                                            type="button"
                                            variant={labelData.caliber === cal ? "default" : "outline"}
                                            size="sm"
                                            onClick={() => setLabelData({ ...labelData, caliber: cal })}
                                        >
                                            {cal}
                                        </Button>
                                    ))}
                                </div>
                                {labelData.caliber === "Diğer" && (
                                    <Input
                                        placeholder="Kalibre girin..."
                                        value={labelData.caliberOther}
                                        onChange={(e) => setLabelData({ ...labelData, caliberOther: e.target.value })}
                                        className="mt-2"
                                    />
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Vardiya</Label>
                                    <div className="flex gap-2">
                                        {["X", "Y", "Z"].map((s) => (
                                            <Button
                                                key={s}
                                                type="button"
                                                variant={labelData.shift === s ? "default" : "outline"}
                                                className="flex-1"
                                                onClick={() => setLabelData({ ...labelData, shift: s })}
                                            >
                                                {s}
                                            </Button>
                                        ))}
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label>Makine Göz</Label>
                                    <div className="grid grid-cols-4 gap-1">
                                        {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((eye) => (
                                            <Button
                                                key={eye}
                                                type="button"
                                                variant={labelData.machineEye === eye ? "default" : "outline"}
                                                size="sm"
                                                className="p-1 h-9 text-xs"
                                                onClick={() => setLabelData({ ...labelData, machineEye: eye })}
                                            >
                                                {eye}
                                            </Button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-4">
                                <div className="space-y-2">
                                    <Label>Çap</Label>
                                    <Input
                                        value={labelData.diameter}
                                        onChange={(e) => setLabelData({ ...labelData, diameter: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>Boy</Label>
                                    <Input
                                        value={labelData.heightValue}
                                        onChange={(e) => setLabelData({ ...labelData, heightValue: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>Şerit Kalınlığı</Label>
                                    <Input
                                        value={labelData.stripThickness}
                                        onChange={(e) => setLabelData({ ...labelData, stripThickness: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label>Şerit Lot No</Label>
                                <Input
                                    value={labelData.stripLot}
                                    onChange={(e) => setLabelData({ ...labelData, stripLot: e.target.value })}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label>Operatör</Label>
                                <div className="flex gap-2 mb-2">
                                    <Button
                                        key="op-auto"
                                        type="button"
                                        variant={labelData.operatorType === "Auto" ? "default" : "outline"}
                                        size="sm"
                                        onClick={() => setLabelData({ ...labelData, operatorType: "Auto", operatorName: currentUser?.name || "" })}
                                    >
                                        Sistem
                                    </Button>
                                    <Button
                                        key="op-manual"
                                        type="button"
                                        variant={labelData.operatorType === "Manual" ? "default" : "outline"}
                                        size="sm"
                                        onClick={() => setLabelData({ ...labelData, operatorType: "Manual" })}
                                    >
                                        Diğer
                                    </Button>
                                </div>
                                <Input 
                                    value={labelData.operatorName} 
                                    onChange={(e) => setLabelData({ ...labelData, operatorName: e.target.value })}
                                    disabled={labelData.operatorType === "Auto"} 
                                    placeholder="Operatör ismi girin..."
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="washerName">Yıkayan</Label>
                                <Input 
                                    id="washerName"
                                    value={labelData.washerName || ""} 
                                    onChange={(e) => setLabelData({ ...labelData, washerName: e.target.value })}
                                    placeholder="Yıkama yapan personelin adı..."
                                />
                            </div>

                            <div className="space-y-2">
                                <Label>Açıklama</Label>
                                <Textarea
                                    value={labelData.description}
                                    onChange={(e) => setLabelData({ ...labelData, description: e.target.value })}
                                    rows={2}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                                <div className="space-y-2">
                                    <Label>Genişlik (mm)</Label>
                                    <Input
                                        type="number"
                                        value={labelWidth}
                                        onChange={(e) => setLabelWidth(Number(e.target.value))}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>Yükseklik (mm)</Label>
                                    <Input
                                        type="number"
                                        value={labelHeight}
                                        onChange={(e) => setLabelHeight(Number(e.target.value))}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-col items-center justify-center bg-gray-100 dark:bg-gray-800 rounded-lg p-8 relative overflow-hidden">
                            <Label className="mb-4 text-gray-500 uppercase tracking-widest text-xs">Etiket Önizleme</Label>
                            
                            {/* Ekranda görünen önizleme */}
                            <div className="shadow-2xl bg-white overflow-hidden transition-transform" id="pdf-capture-area">
                                <ProductLabel data={labelData} width={labelWidth} height={labelHeight} ref={labelRef} />
                            </div>
                            
                            <p className="mt-12 text-xs text-gray-400 italic">Önizleme birebir boyuttadır.</p>
                        </div>
                    </div>

                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => setIsProductLabelDialogOpen(false)}>
                            İptal
                        </Button>
                        <Button 
                            onClick={async () => {
                                if (!labelRef.current) return;
                                
                                try {
                                    // Sadece görünür DOM'u yakala
                                    const canvas = await html2canvas(labelRef.current, {
                                        scale: 5, // Netlik için yüksek çözünürlük
                                        useCORS: true,
                                        logging: false,
                                        backgroundColor: '#ffffff',
                                    });

                                    const imgData = canvas.toDataURL('image/png', 1.0);
                                    const pdf = new jsPDF({
                                        orientation: labelWidth > labelHeight ? 'landscape' : 'portrait',
                                        unit: 'mm',
                                        format: [labelWidth, labelHeight]
                                    });

                                    // 0, 0 noktasından başlayıp tam mm boyutunda yerleştiriyoruz
                                    pdf.addImage(imgData, 'PNG', 0, 0, labelWidth, labelHeight, undefined, 'FAST');
                                    
                                    pdf.autoPrint();
                                    const hRef = pdf.output('bloburl');
                                    window.open(hRef, '_blank');
                                } catch (error) {
                                    console.error("PDF oluşturma hatası:", error);
                                }
                            }}
                            className="bg-blue-600 hover:bg-blue-700"
                        >
                            <Printer className="mr-2 h-4 w-4" /> PDF Yazdır
                        </Button>
                        <Button 
                            onClick={() => {
                                const content = renderToStaticMarkup(
                                    <ProductLabel data={labelData} width={labelWidth} height={labelHeight} />
                                );
                                const printWindow = window.open('', '', 'height=600,width=800');
                                if (printWindow) {
                                    printWindow.document.write('<html><head><title>Ürün Etiketi</title>');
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
                                    printWindow.document.write(`
                                        <style>
                                            ${styles}
                                            @page { size: ${labelWidth}mm ${labelHeight}mm; margin: 0; }
                                            body { margin: 0; padding: 0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                                            .printable-label { border: none !important; }
                                        </style>`);
                                    printWindow.document.write('</head><body>');
                                    printWindow.document.write(content);
                                    printWindow.document.write('</body></html>');
                                    printWindow.document.close();
                                    printWindow.focus();
                                    setTimeout(() => {
                                        printWindow.print();
                                        printWindow.close();
                                    }, 250);
                                }
                            }}
                            className="bg-green-600 hover:bg-green-700"
                        >
                            <Printer className="mr-2 h-4 w-4" /> Normal Yazdır
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isManageProductsOpen} onOpenChange={setIsManageProductsOpen}>
                <DialogContent className="sm:max-w-md bg-white text-black dark:bg-zinc-900 dark:text-white">
                    <DialogHeader>
                        <DialogTitle>Ürün Seçeneklerini Yönet</DialogTitle>
                        <DialogDescription>
                            Sevkiyat formunda listelenecek ürün isimlerini ekleyebilir veya silebilirsiniz.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleAddProduct} className="flex gap-2 py-4">
                        <Input 
                            placeholder="Yeni ürün adı (örn: Cup (.223 Rem))" 
                            value={newProductName}
                            onChange={(e) => setNewProductName(e.target.value)}
                            className="flex-grow"
                        />
                        <Button type="submit">Ekle</Button>
                    </form>
                    <ScrollArea className="max-h-[300px] border rounded-md p-2">
                        {products.length === 0 ? (
                            <p className="text-center text-sm text-muted-foreground py-4">Ürün bulunamadı.</p>
                        ) : (
                            <div className="divide-y">
                                {products.map((p) => (
                                    <div key={p.id} className="flex justify-between items-center py-2">
                                        <span className="font-medium text-sm">{p.name}</span>
                                        <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="text-destructive hover:bg-destructive/10 h-8 w-8"
                                            onClick={() => handleRemoveProduct(p.id)}
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </ScrollArea>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setIsManageProductsOpen(false)}>Kapat</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}

function EditShipmentDialog({
    shipment,
    isOpen,
    onOpenChange,
    onSave,
    productOptions,
}: {
    shipment: CupShipment | null;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    onSave: (id: string, updates: Partial<CupShipment>) => Promise<void>;
    productOptions: string[];
}) {
    const [formData, setFormData] = React.useState<Partial<CupShipment>>({});

    React.useEffect(() => {
        if (shipment) {
            setFormData({
                productName: shipment.productName,
                lotNumber: shipment.lotNumber,
                stripLotNumber: shipment.stripLotNumber,
                stripThickness: shipment.stripThickness,
                quantity: shipment.quantity,
                operatorNotes: shipment.operatorNotes,
                qcNotes: shipment.qcNotes,
                kfNotes: shipment.kfNotes,
                kkConditionalApprovalNotes: shipment.kkConditionalApprovalNotes,
                kfConditionalApprovalNotes: shipment.kfConditionalApprovalNotes,
            });
        }
    }, [shipment]);

    const handleChange = (field: keyof CupShipment, value: any) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleSave = () => {
        if (!shipment) return;
        onSave(shipment.id, formData);
    };

    if (!shipment) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className={cn("sm:max-w-lg", mobile.dialog)}>
                <DialogHeader>
                    <DialogTitle>Sevkiyat Kaydını Düzenle</DialogTitle>
                    <DialogDescription>
                        Lot: {shipment.lotNumber}. Lütfen dikkatli değişiklik yapın.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4 max-h-[60vh] overflow-y-auto pr-4">
                    <div className="space-y-2">
                        <Label htmlFor="edit-productName">Ürün Adı</Label>
                        <Select value={formData.productName} onValueChange={(value) => handleChange('productName', value)}>
                            <SelectTrigger id="edit-productName">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {productOptions.map(opt => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="edit-lotNumber">Lot Numarası</Label>
                        <Input id="edit-lotNumber" value={formData.lotNumber} onChange={(e) => handleChange('lotNumber', e.target.value)} />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="edit-stripLotNumber">Şerit Lot Numarası</Label>
                        <Input id="edit-stripLotNumber" value={formData.stripLotNumber || ''} onChange={(e) => handleChange('stripLotNumber', e.target.value)} />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="edit-stripThickness">Şerit Kalınlığı</Label>
                        <Input id="edit-stripThickness" type="number" value={formData.stripThickness || ''} onChange={(e) => handleChange('stripThickness', parseFloat(e.target.value))} />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="edit-quantity">Miktar (kg)</Label>
                        <Input id="edit-quantity" type="number" value={formData.quantity} onChange={(e) => handleChange('quantity', parseFloat(e.target.value))} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="edit-operatorNotes">Operatör Notları</Label>
                        <Textarea id="edit-operatorNotes" value={formData.operatorNotes || ''} onChange={(e) => handleChange('operatorNotes', e.target.value)} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="edit-qcNotes">Kalite Kontrol Notları</Label>
                        <Textarea id="edit-qcNotes" value={formData.qcNotes || ''} onChange={(e) => handleChange('qcNotes', e.target.value)} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="edit-kfNotes">Kapsül Fabrikası Notları</Label>
                        <Textarea id="edit-kfNotes" value={formData.kfNotes || ''} onChange={(e) => handleChange('kfNotes', e.target.value)} />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="edit-conditionalApprovalNotes">KK Şartlı Kabul Notları</Label>
                        <Textarea id="edit-conditionalApprovalNotes" value={formData.kkConditionalApprovalNotes || ''} onChange={(e) => handleChange('kkConditionalApprovalNotes', e.target.value)} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="edit-kfConditionalApprovalNotes">KF Şartlı Kabul Notları</Label>
                        <Textarea id="edit-kfConditionalApprovalNotes" value={formData.kfConditionalApprovalNotes || ''} onChange={(e) => handleChange('kfConditionalApprovalNotes', e.target.value)} />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button>
                    <Button onClick={handleSave}>Değişiklikleri Kaydet</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
