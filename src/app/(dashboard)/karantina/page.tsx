
"use client"

import * as React from "react"
import { useStore, type QuarantineItem } from "@/lib/store"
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
import { MoreHorizontal, PlusCircle, Loader2, Trash2, ShieldCheck, Edit, Printer, FileText, FileCheck } from "lucide-react"
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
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

import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { format } from "date-fns"

const calculateQuarantineDuration = (entryDateStr: string, releaseDateStr?: string): string => {
    if (!releaseDateStr) return '—';

    try {
        const entryDate = new Date(entryDateStr);
        const releaseDate = new Date(releaseDateStr);
        let diff = releaseDate.getTime() - entryDate.getTime();

        if (isNaN(diff) || diff < 0) return '—';
        if (diff < 60000) return "< 1 dk";

        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
        const minutes = Math.floor((diff / 1000 / 60) % 60);

        const parts = [];
        if (days > 0) parts.push(`${days} gün`);
        if (hours > 0) parts.push(`${hours} saat`);
        if (minutes > 0 && days === 0) parts.push(`${minutes} dk`);
        
        return parts.length > 0 ? parts.join(' ') : "< 1 dk";
    } catch (e) {
        console.error("Error calculating duration:", e);
        return 'Hata';
    }
};

const QuarantineLabel = ({ item, width, height }: { item: QuarantineItem, width: number, height: number }) => {
    return (
        <div className="printable-label bg-white text-black p-4 border-2 border-black rounded-none font-sans flex flex-col" style={{ width: `${width}mm`, height: `${height}mm`, boxSizing: 'border-box', overflow: 'hidden' }}>
            <div className="text-center border-b-2 border-black pb-1 mb-2">
                <h2 className="text-lg font-bold uppercase tracking-tight">KARANTİNA ETİKETİ</h2>
                <div className="text-sm font-bold font-mono tracking-wider">{item.quarantineCode}</div>
            </div>
            
            <div className="flex-grow grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] leading-tight">
                <div className="font-bold border-b border-gray-100 pb-0.5">Tarih:</div>
                <div className="border-b border-gray-100 pb-0.5">{format(new Date(item.entryDate), 'dd.MM.yyyy')}</div>
                
                <div className="font-bold border-b border-gray-100 pb-0.5">İş Emri:</div>
                <div className="border-b border-gray-100 pb-0.5 font-semibold truncate">{item.workOrderNumber}</div>
                
                <div className="font-bold border-b border-gray-100 pb-0.5">Tür/Kal:</div>
                <div className="border-b border-gray-100 pb-0.5 truncate">{item.productType} / {item.caliber}</div>
                
                <div className="font-bold border-b border-gray-100 pb-0.5">Lot No:</div>
                <div className="border-b border-gray-100 pb-0.5 font-semibold truncate">{item.lotNumber}</div>
                
                <div className="font-bold border-b border-gray-100 pb-0.5">Miktar:</div>
                <div className="border-b border-gray-100 pb-0.5 font-bold">{item.approxQuantity.toLocaleString('tr-TR')} Adet</div>
                
                <div className="font-bold border-b border-gray-100 pb-0.5">Ağırlık:</div>
                <div className="border-b border-gray-100 pb-0.5 font-bold">{item.weightKg.toLocaleString('tr-TR')} KG</div>
                
                <div className="font-bold col-span-2 pt-0.5">Sebep:</div>
                <div className="col-span-2 text-[9px] italic bg-gray-50 p-1 border border-dashed border-gray-200 min-h-[30px] max-h-[60px] overflow-hidden whitespace-pre-wrap leading-tight">
                    {item.reason}
                </div>
            </div>
            
            <div className="mt-auto pt-1 border-t-2 border-black flex justify-between items-end text-[7px]">
                <div>
                    <div className="font-bold uppercase text-gray-400">Yetkili</div>
                    <div className="font-semibold">{item.enteredBy}</div>
                </div>
                <div className="text-right">
                    <div className="font-bold uppercase text-gray-400">Tarih</div>
                    <div>{format(new Date(), 'dd.MM.yyyy HH:mm')}</div>
                </div>
            </div>
        </div>
    );
};

const QuarantineReleaseForm = ({ 
    item, 
    releaseDate,
    releaseReason,
    releaseQuantity,
    signee1Name,
    signee1Role,
    signee2Name,
    signee2Role,
    signee3Name,
    signee3Role,
    senderName,
    senderRole,
    receiverName,
    receiverRole
}: { 
    item: QuarantineItem, 
    releaseDate: string,
    releaseReason: string,
    releaseQuantity: string,
    signee1Name: string,
    signee1Role: string,
    signee2Name: string,
    signee2Role: string,
    signee3Name: string,
    signee3Role: string,
    senderName: string,
    senderRole: string,
    receiverName: string,
    receiverRole: string
}) => {
    return (
        <div className="printable-form bg-white text-black p-8 font-sans text-[12px] leading-relaxed max-w-[210mm] mx-auto border border-gray-200">
            {/* Header Table */}
            <table className="w-full border-collapse border border-black mb-6">
                <tbody>
                    <tr>
                        <td className="border border-black p-2 text-center w-[100px]" rowSpan={4}>
                            <img 
                                src="https://images.crunchbase.com/image/upload/c_pad,h_256,w_256,f_auto,q_auto:eco,dpr_1/54a422821e1b446994fa413bb11a79ac" 
                                alt="Logo" 
                                className="w-20 h-20 object-contain mx-auto"
                            />
                        </td>
                        <td className="border border-black p-4 text-center font-bold text-lg" rowSpan={4}>
                            KARANTİNA ALANI<br />ÜRÜN ÇIKIŞ ONAY FORMU
                        </td>
                        <td className="border border-black px-2 py-1 font-semibold bg-gray-50 w-[120px]">Doküman No</td>
                        <td className="border border-black px-2 py-1 font-mono w-[100px]">KK-FR-25</td>
                    </tr>
                    <tr>
                        <td className="border border-black px-2 py-1 font-semibold bg-gray-50">Revizyon No</td>
                        <td className="border border-black px-2 py-1 font-mono">01</td>
                    </tr>
                    <tr>
                        <td className="border border-black px-2 py-1 font-semibold bg-gray-50">Revizyon Tarihi</td>
                        <td className="border border-black px-2 py-1 font-mono">15.01.2024</td>
                    </tr>
                    <tr>
                        <td className="border border-black px-2 py-1 font-semibold bg-gray-50">Yayın Tarihi</td>
                        <td className="border border-black px-2 py-1 font-mono">01.01.2024</td>
                    </tr>
                </tbody>
            </table>

            {/* Summary Info */}
            <div className="grid grid-cols-2 gap-x-12 mb-6">
                <div className="space-y-2">
                    <div className="grid grid-cols-[160px_1fr]">
                        <span className="font-bold">KARANTİNA KODU</span>
                        <span className="font-mono">: {item.quarantineCode}</span>
                    </div>
                    <div className="grid grid-cols-[160px_1fr]">
                        <span className="font-bold">GİRİŞ TARİHİ</span>
                        <span>: {format(new Date(item.entryDate), 'dd.MM.yyyy')}</span>
                    </div>
                    <div className="grid grid-cols-[160px_1fr]">
                        <span className="font-bold">İŞ EMRİ NO.</span>
                        <span>: {item.workOrderNumber}</span>
                    </div>
                    <div className="grid grid-cols-[160px_1fr]">
                        <span className="font-bold">LOT NUMARASI</span>
                        <span>: {item.lotNumber}</span>
                    </div>
                </div>
                <div className="space-y-2">
                    <div className="grid grid-cols-[160px_1fr]">
                        <span className="font-bold">KALİBRE</span>
                        <span>: {item.caliber}</span>
                    </div>
                    <div className="grid grid-cols-[160px_1fr]">
                        <span className="font-bold">ÜRÜN TÜRÜ</span>
                        <span>: {item.productType}</span>
                    </div>
                    <div className="grid grid-cols-[160px_1fr]">
                        <span className="font-bold">MARKALAMA/GRAIN</span>
                        <span>: {item.marking} {item.grain}</span>
                    </div>
                    <div className="grid grid-cols-[160px_1fr]">
                        <span className="font-bold">YAKLAŞIK ADET</span>
                        <span>: {item.approxQuantity.toLocaleString('tr-TR')}</span>
                    </div>
                </div>
            </div>

            <div className="mb-6 p-2 border border-black bg-gray-50">
                <span className="font-bold">KARANTİNAYA ALINMA SEBEBİ / AÇIKLAMA:</span>
                <div className="mt-1 italic">{item.reason}</div>
            </div>

            <div className="grid grid-cols-2 gap-x-12 mb-6 font-bold">
                <div className="grid grid-cols-[160px_1fr] p-2 border border-black bg-yellow-50">
                    <span>ÇIKIŞ YAPACAK ADET</span>
                    <span>: {releaseQuantity} adet</span>
                </div>
                <div className="grid grid-cols-[160px_1fr] p-2 border border-black bg-yellow-50">
                    <span>KARANTİNA ÇIKIŞ TARİHİ</span>
                    <span>: {format(new Date(releaseDate), 'dd.MM.yyyy')}</span>
                </div>
            </div>

            <div className="mb-6 min-h-[100px]">
                <div className="font-bold border-b border-black mb-2 pb-1">KARANTİNADAN ÇIKIŞ SEBEBİ / TALİMATLAR:</div>
                <div className="text-justify whitespace-pre-wrap">{releaseReason}</div>
            </div>

            {/* Transfer Signatures */}
            <div className="grid grid-cols-2 gap-12 mb-12 border-y border-black py-6">
                <div className="text-center">
                    <div className="font-bold uppercase mb-8">TESLİM EDEN:</div>
                    <div className="font-bold">{senderName}</div>
                    <div className="text-[10px]">{senderRole}</div>
                    <div className="mt-4 italic text-[10px]">İmza</div>
                </div>
                <div className="text-center">
                    <div className="font-bold uppercase mb-8">TESLİM ALAN:</div>
                    <div className="font-bold">{receiverName}</div>
                    <div className="text-[10px]">{receiverRole}</div>
                    <div className="mt-4 italic text-[10px]">İmza</div>
                </div>
            </div>

            {/* Approval Footer */}
            <div className="mt-8 mb-8 text-center text-[13px]">
                <span className="font-bold">{format(new Date(item.entryDate), 'dd.MM.yyyy')}</span> tarihinde karantinaya alınan 
                <span className="font-bold mx-1">{item.lotNumber}</span> lot numaralı 
                <span className="font-bold mx-1">{item.productType}</span> ürünlerinin karantina alanından çıkması uygundur.
            </div>

            <div className="grid grid-cols-3 gap-4 text-center">
                <div className="space-y-1">
                    <div className="font-bold underline">{signee1Name}</div>
                    <div className="text-[10px] font-semibold">{signee1Role}</div>
                    <div className="text-[10px] text-gray-400 italic">İmza</div>
                    <div className="text-[10px]">{format(new Date(releaseDate), 'dd.MM.yyyy')}</div>
                </div>
                <div className="space-y-1">
                    <div className="font-bold underline">{signee2Name}</div>
                    <div className="text-[10px] font-semibold">{signee2Role}</div>
                    <div className="text-[10px] text-gray-400 italic">İmza</div>
                    <div className="text-[10px]">....../....../.........</div>
                </div>
                <div className="space-y-1">
                    <div className="font-bold underline">{signee3Name}</div>
                    <div className="text-[10px] font-semibold">{signee3Role}</div>
                    <div className="text-[10px] text-gray-400 italic">İmza</div>
                    <div className="text-[10px]">....../....../.........</div>
                </div>
            </div>
        </div>
    );
};

const ReleaseFormDialog = ({
    open,
    onOpenChange,
    item,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    item: QuarantineItem | null;
}) => {
    const [releaseDate, setReleaseDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));
    const [releaseReason, setReleaseReason] = React.useState("");
    const [releaseQuantity, setReleaseQuantity] = React.useState("");
    
    const [senderName, setSenderName] = React.useState("");
    const [senderRole, setSenderRole] = React.useState("Kalite Kontrol Mühendisi");
    const [receiverName, setReceiverName] = React.useState("");
    const [receiverRole, setReceiverRole] = React.useState("Üretim Mühendisi");

    const [signee1Name, setSignee1Name] = React.useState("");
    const [signee1Role, setSignee1Role] = React.useState("Kalite Kontrol Mühendisi");
    const [signee2Name, setSignee2Name] = React.useState("Mehmet Samir IŞIK");
    const [signee2Role, setSignee2Role] = React.useState("Üretim Direktörü");
    const [signee3Name, setSignee3Name] = React.useState("Salih Zeki AVCI");
    const [signee3Role, setSignee3Role] = React.useState("Genel Müdür");

    React.useEffect(() => {
        if (open && item) {
            setReleaseQuantity(String(item.approxQuantity));
            setSenderName(item.enteredBy);
            setSignee1Name(item.enteredBy);
            setReleaseReason("Ürünler üretim personeli tarafından full form mastarı kontrol edilerek seçilecektir.");
        }
    }, [open, item]);

    const handlePrint = () => {
        if (!item) return;
        const printArea = document.getElementById('quarantine-release-print-area');
        if (!printArea) return;
        const content = printArea.innerHTML;

        const printWindow = window.open('', '', 'height=800,width=1200');
        if (printWindow) {
            printWindow.document.write('<html><head><title>Karantina Çıkış Formu</title>');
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
                    @page { size: A4; margin: 10mm; }
                    body { margin: 0; font-family: sans-serif; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                    .printable-form { border: none !important; box-shadow: none !important; }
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
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-[1000px] max-h-[95vh] overflow-hidden flex flex-col">
                <DialogHeader>
                    <DialogTitle>Karantina Çıkış Onay Formu</DialogTitle>
                </DialogHeader>
                
                <div className="grid grid-cols-2 gap-6 overflow-y-auto pr-2">
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>Çıkış Tarihi</Label>
                                <Input type="date" value={releaseDate} onChange={(e) => setReleaseDate(e.target.value)} />
                            </div>
                            <div className="space-y-2">
                                <Label>Çıkış Adedi</Label>
                                <Input type="number" value={releaseQuantity} onChange={(e) => setReleaseQuantity(e.target.value)} />
                            </div>
                        </div>
                        
                        <div className="space-y-2">
                            <Label>Karantinadan Çıkış Sebebi / Talimatlar</Label>
                            <Textarea rows={3} value={releaseReason} onChange={(e) => setReleaseReason(e.target.value)} />
                        </div>

                        <div className="grid grid-cols-2 gap-4 p-4 border rounded-md bg-blue-50/30">
                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-blue-700">TESLİM EDEN</Label>
                                <Input className="h-8 text-xs" value={senderName} onChange={(e) => setSenderName(e.target.value)} placeholder="İsim Soyisim" />
                                <Input className="h-8 text-xs" value={senderRole} onChange={(e) => setSenderRole(e.target.value)} placeholder="Görev" />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-blue-700">TESLİM ALAN</Label>
                                <Input className="h-8 text-xs" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} placeholder="İsim Soyisim" />
                                <Input className="h-8 text-xs" value={receiverRole} onChange={(e) => setReceiverRole(e.target.value)} placeholder="Görev" />
                            </div>
                        </div>

                        <div className="space-y-2 p-4 border rounded-md bg-green-50/30">
                            <Label className="text-xs font-bold text-green-700">ONAYLAR</Label>
                            <div className="grid grid-cols-3 gap-2">
                                <div className="space-y-1">
                                    <Input className="h-8 text-[10px]" value={signee1Name} onChange={(e) => setSignee1Name(e.target.value)} placeholder="KK Müh." />
                                    <Input className="h-8 text-[10px]" value={signee1Role} onChange={(e) => setSignee1Role(e.target.value)} />
                                </div>
                                <div className="space-y-1">
                                    <Input className="h-8 text-[10px]" value={signee2Name} onChange={(e) => setSignee2Name(e.target.value)} placeholder="Üretim Dir." />
                                    <Input className="h-8 text-[10px]" value={signee2Role} onChange={(e) => setSignee2Role(e.target.value)} />
                                </div>
                                <div className="space-y-1">
                                    <Input className="h-8 text-[10px]" value={signee3Name} onChange={(e) => setSignee3Name(e.target.value)} placeholder="Gn. Md." />
                                    <Input className="h-8 text-[10px]" value={signee3Role} onChange={(e) => setSignee3Role(e.target.value)} />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="bg-gray-100 p-4 rounded-lg overflow-auto border shadow-inner h-full min-h-[400px]">
                        <div id="quarantine-release-print-area">
                            {item && (
                                <QuarantineReleaseForm 
                                    item={item} 
                                    releaseDate={releaseDate}
                                    releaseReason={releaseReason}
                                    releaseQuantity={releaseQuantity}
                                    signee1Name={signee1Name}
                                    signee1Role={signee1Role}
                                    signee2Name={signee2Name}
                                    signee2Role={signee2Role}
                                    signee3Name={signee3Name}
                                    signee3Role={signee3Role}
                                    senderName={senderName}
                                    senderRole={senderRole}
                                    receiverName={receiverName}
                                    receiverRole={receiverRole}
                                />
                            )}
                        </div>
                    </div>
                </div>

                <DialogFooter className="mt-4 pt-4 border-t">
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Kapat</Button>
                    <Button onClick={handlePrint} className="bg-blue-600 hover:bg-blue-700">
                        <Printer className="mr-2 h-4 w-4" /> Formu Yazdır (A4)
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

const QuarantineDecisionForm = ({ 
    item, 
    description,
    signee1Name,
    signee1Role,
    signee2Name,
    signee2Role,
    signee3Name,
    signee3Role
}: { 
    item: QuarantineItem, 
    description: string,
    signee1Name: string,
    signee1Role: string,
    signee2Name: string,
    signee2Role: string,
    signee3Name: string,
    signee3Role: string
}) => {
    return (
        <div className="printable-form bg-white text-black p-8 font-sans text-[12px] leading-relaxed max-w-[210mm] mx-auto border border-gray-200">
            {/* Header Table */}
            <table className="w-full border-collapse border border-black mb-6">
                <tbody>
                    <tr>
                        <td className="border border-black p-2 text-center w-[100px]" rowSpan={4}>
                            <img 
                                src="https://images.crunchbase.com/image/upload/c_pad,h_256,w_256,f_auto,q_auto:eco,dpr_1/54a422821e1b446994fa413bb11a79ac" 
                                alt="Logo" 
                                className="w-20 h-20 object-contain mx-auto"
                            />
                        </td>
                        <td className="border border-black p-4 text-center font-bold text-lg" rowSpan={4}>
                            KARANTİNA ALANI<br />ÜRÜN KARAR FORMU
                        </td>
                        <td className="border border-black px-2 py-1 font-semibold bg-gray-50 w-[120px]">Doküman No</td>
                        <td className="border border-black px-2 py-1 font-mono w-[100px]">KK-FR-24</td>
                    </tr>
                    <tr>
                        <td className="border border-black px-2 py-1 font-semibold bg-gray-50">Revizyon No</td>
                        <td className="border border-black px-2 py-1 font-mono">01</td>
                    </tr>
                    <tr>
                        <td className="border border-black px-2 py-1 font-semibold bg-gray-50">Revizyon Tarihi</td>
                        <td className="border border-black px-2 py-1 font-mono">15.01.2024</td>
                    </tr>
                    <tr>
                        <td className="border border-black px-2 py-1 font-semibold bg-gray-50">Yayın Tarihi</td>
                        <td className="border border-black px-2 py-1 font-mono">01.01.2024</td>
                    </tr>
                </tbody>
            </table>

            {/* Summary Info */}
            <div className="space-y-2 mb-6">
                <div className="grid grid-cols-[180px_1fr]">
                    <span className="font-bold">KARANTİNA KODU</span>
                    <span className="font-mono">: {item.quarantineCode}</span>
                </div>
                <div className="grid grid-cols-[180px_1fr]">
                    <span className="font-bold">KALİBRE</span>
                    <span>: {item.caliber}</span>
                </div>
                <div className="grid grid-cols-[180px_1fr]">
                    <span className="font-bold">ÜRÜN TÜRÜ</span>
                    <span>: {item.productType}</span>
                </div>
                <div className="grid grid-cols-[180px_1fr]">
                    <span className="font-bold">KARANTİNAYA ALINMA TARİHİ</span>
                    <span>: {format(new Date(item.entryDate), 'dd.MM.yyyy')}</span>
                </div>
                <div className="grid grid-cols-[180px_1fr]">
                    <span className="font-bold">İŞ EMRİ NO.</span>
                    <span>: {item.workOrderNumber}</span>
                </div>
                <div className="grid grid-cols-[180px_1fr]">
                    <span className="font-bold">LOT NUMARASI</span>
                    <span>: {item.lotNumber}</span>
                </div>
                <div className="grid grid-cols-[180px_1fr]">
                    <span className="font-bold">MARKALAMA/GRAIN</span>
                    <span>: {item.marking} {item.grain}</span>
                </div>
            </div>

            {/* Detailed Table */}
            <table className="w-full border-collapse border border-black mb-6 text-center">
                <thead className="bg-gray-100 font-bold">
                    <tr>
                        <td className="border border-black px-2 py-1">KARANTİNA KODU</td>
                        <td className="border border-black px-2 py-1">LOT NUMARASI</td>
                        <td className="border border-black px-2 py-1">YAKLAŞIK ADET</td>
                        <td className="border border-black px-2 py-1">NET AĞIRLIK (kg)</td>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td className="border border-black px-2 py-1 font-mono">{item.quarantineCode}</td>
                        <td className="border border-black px-2 py-1">{item.lotNumber}</td>
                        <td className="border border-black px-2 py-1">{item.approxQuantity.toLocaleString('tr-TR')}</td>
                        <td className="border border-black px-2 py-1">{item.weightKg.toLocaleString('tr-TR')}</td>
                    </tr>
                    <tr className="font-bold">
                        <td className="border border-black px-2 py-1" colSpan={2}>TOPLAM</td>
                        <td className="border border-black px-2 py-1">{item.approxQuantity.toLocaleString('tr-TR')}</td>
                        <td className="border border-black px-2 py-1">{item.weightKg.toLocaleString('tr-TR')}</td>
                    </tr>
                </tbody>
            </table>

            {/* Narrative Content */}
            <div className="space-y-4 mb-8">
                <div className="text-justify leading-relaxed whitespace-pre-wrap min-h-[100px]">
                    {description}
                </div>
            </div>

            {/* Signatures */}
            <div className="grid grid-cols-2 gap-8 mt-12">
                <div className="text-center pt-8">
                    {/* Empty space for signature */}
                </div>
                <div className="text-center">
                    <div className="font-bold underline mb-1">{signee1Name}</div>
                    <div className="font-semibold italic">{signee1Role}</div>
                    <div className="mt-1">{format(new Date(item.entryDate), 'dd.MM.yyyy')}</div>
                </div>
            </div>

            <div className="mt-12 space-y-12">
                <div className="border border-black p-4 rounded-sm min-h-[120px]">
                    <div className="font-bold mb-8">{signee2Role} Kararı:</div>
                    <div className="grid grid-cols-2">
                        <div className="text-gray-400 italic text-[10px]">Onay/Ret/Şartlı Kabul Şerhi Buraya Yazılır</div>
                        <div className="text-center">
                            <div className="font-bold">{signee2Name}</div>
                            <div className="text-[10px]">{signee2Role}</div>
                            <div className="text-[10px]">....../....../.........</div>
                        </div>
                    </div>
                </div>

                <div className="border border-black p-4 rounded-sm min-h-[120px]">
                    <div className="font-bold mb-8">{signee3Role} Kararı:</div>
                    <div className="grid grid-cols-2">
                        <div className="text-gray-400 italic text-[10px]">Onay/Ret/Şartlı Kabul Şerhi Buraya Yazılır</div>
                        <div className="text-center">
                            <div className="font-bold">{signee3Name}</div>
                            <div className="text-[10px]">{signee3Role}</div>
                            <div className="text-[10px]">....../....../.........</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const DecisionFormDialog = ({
    open,
    onOpenChange,
    item,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    item: QuarantineItem | null;
}) => {
    const [description, setDescription] = React.useState("");
    const [signee1Name, setSignee1Name] = React.useState("");
    const [signee1Role, setSignee1Role] = React.useState("Kalite Kontrol Mühendisi");
    const [signee2Name, setSignee2Name] = React.useState("Mehmet Samir IŞIK");
    const [signee2Role, setSignee2Role] = React.useState("Üretim Direktörü");
    const [signee3Name, setSignee3Name] = React.useState("Salih Zeki AVCI");
    const [signee3Role, setSignee3Role] = React.useState("Genel Müdür");

    React.useEffect(() => {
        if (open && item) {
            // Pre-fill with a default template but let user change it
            const template = `${item.reason} sebebi ile karantina alanına girişi yapılan, ${item.workOrderNumber} iş emri numaralı, ${item.lotNumber} lot numarasına sahip ${item.marking} ${item.grain} markalama ile üretimi gerçekleştirilen ${item.caliber} ${item.productType} ürünleri Karantina Alanına alınmıştır.`;
            setDescription(template);
            setSignee1Name(item.enteredBy);
        }
    }, [open, item]);
    const handlePrint = () => {
        if (!item) return;
        const printArea = document.getElementById('quarantine-decision-print-area');
        if (!printArea) return;
        const content = printArea.innerHTML;

        const printWindow = window.open('', '', 'height=800,width=1200');
        if (printWindow) {
            printWindow.document.write('<html><head><title>Ürün Karar Formu</title>');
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
                    @page { size: A4; margin: 15mm; }
                    body { margin: 0; font-family: sans-serif; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                    .printable-form { border: none !important; box-shadow: none !important; }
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
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-[900px] max-h-[90vh] overflow-hidden flex flex-col">
                <DialogHeader>
                    <DialogTitle>Ürün Karar Formu Önizleme</DialogTitle>
                    <DialogDescription>
                        A4 formatında yazdırılacak olan karar formunun önizlemesi.
                    </DialogDescription>
                </DialogHeader>
                
                <div className="grid gap-6 mb-6">
                    <div className="space-y-2">
                        <Label htmlFor="form-description">Form Açıklaması</Label>
                        <Textarea 
                            id="form-description" 
                            rows={3} 
                            value={description} 
                            onChange={(e) => setDescription(e.target.value)}
                        />
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                        <div className="space-y-2 p-3 border rounded-md bg-gray-50">
                            <Label className="text-[10px] uppercase text-gray-500">1. Onay (Hazırlayan)</Label>
                            <Input 
                                size={1}
                                className="h-8 text-xs"
                                value={signee1Name} 
                                onChange={(e) => setSignee1Name(e.target.value)}
                                placeholder="İsim Soyisim"
                            />
                            <Input 
                                size={1}
                                className="h-8 text-xs"
                                value={signee1Role} 
                                onChange={(e) => setSignee1Role(e.target.value)}
                                placeholder="Görev"
                            />
                        </div>
                        <div className="space-y-2 p-3 border rounded-md bg-gray-50">
                            <Label className="text-[10px] uppercase text-gray-500">2. Onay (Üretim)</Label>
                            <Input 
                                size={1}
                                className="h-8 text-xs"
                                value={signee2Name} 
                                onChange={(e) => setSignee2Name(e.target.value)}
                                placeholder="İsim Soyisim"
                            />
                            <Input 
                                size={1}
                                className="h-8 text-xs"
                                value={signee2Role} 
                                onChange={(e) => setSignee2Role(e.target.value)}
                                placeholder="Görev"
                            />
                        </div>
                        <div className="space-y-2 p-3 border rounded-md bg-gray-50">
                            <Label className="text-[10px] uppercase text-gray-500">3. Onay (Yönetim)</Label>
                            <Input 
                                size={1}
                                className="h-8 text-xs"
                                value={signee3Name} 
                                onChange={(e) => setSignee3Name(e.target.value)}
                                placeholder="İsim Soyisim"
                            />
                            <Input 
                                size={1}
                                className="h-8 text-xs"
                                value={signee3Role} 
                                onChange={(e) => setSignee3Role(e.target.value)}
                                placeholder="Görev"
                            />
                        </div>
                    </div>
                </div>

                <div className="flex-grow overflow-y-auto bg-gray-100 p-4 rounded-lg">
                    <div id="quarantine-decision-print-area">
                        {item && (
                            <QuarantineDecisionForm 
                                item={item} 
                                description={description}
                                signee1Name={signee1Name}
                                signee1Role={signee1Role}
                                signee2Name={signee2Name}
                                signee2Role={signee2Role}
                                signee3Name={signee3Name}
                                signee3Role={signee3Role}
                            />
                        )}
                    </div>
                </div>

                <DialogFooter className="mt-4">
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        Kapat
                    </Button>
                    <Button onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" /> Formu Yazdır (A4)
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

const PrintDialog = ({
    open,
    onOpenChange,
    item,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    item: QuarantineItem | null;
}) => {
    const [width, setWidth] = React.useState(100);
    const [height, setHeight] = React.useState(70);

    const handlePrint = () => {
        if (!item) return;
        const printArea = document.getElementById('quarantine-print-area');
        if (!printArea) return;
        const content = printArea.innerHTML;

        const printWindow = window.open('', '', 'height=800,width=1200');
        if (printWindow) {
            printWindow.document.write('<html><head><title>Etiket Yazdır</title>');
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
                    @page { size: ${width}mm ${height}mm; margin: 0; }
                    body { margin: 0; font-family: sans-serif; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                    .print-wrapper { width: ${width}mm; height: ${height}mm; display: flex; justify-content: center; align-items: center; }
                </style>`);
            printWindow.document.write('</head><body>');
            printWindow.document.write(`<div class="print-wrapper">${content}</div>`);
            printWindow.document.write('</body></html>');
            printWindow.document.close();
            printWindow.focus();
            setTimeout(() => {
                printWindow.print();
                printWindow.close();
            }, 250);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Etiket Önizleme ve Ayarlar</DialogTitle>
                    <DialogDescription>
                        Etiket boyutlarını ayarlayın ve önizlemeyi kontrol edin.
                    </DialogDescription>
                </DialogHeader>
                
                <div className="grid grid-cols-2 gap-4 mb-4">
                    <div className="space-y-2">
                        <Label htmlFor="label-width">Genişlik (mm)</Label>
                        <Input 
                            id="label-width" 
                            type="number" 
                            value={width} 
                            onChange={(e) => setWidth(Number(e.target.value))} 
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="label-height">Yükseklik (mm)</Label>
                        <Input 
                            id="label-height" 
                            type="number" 
                            value={height} 
                            onChange={(e) => setHeight(Number(e.target.value))} 
                        />
                    </div>
                </div>

                <div className="py-8 flex justify-center bg-gray-100 rounded-lg overflow-auto max-h-[500px]">
                    <div id="quarantine-print-area">
                        {item && <QuarantineLabel item={item} width={width} height={height} />}
                    </div>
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

export default function KarantinaPage() {
    const { 
        quarantineItems, 
        fetchQuarantineItems,
        addQuarantineItem,
        releaseQuarantineItem,
        updateQuarantineItem,
        deleteQuarantineItem,
        hasPermission,
        dataLoaded 
    } = useStore()
    const { toast } = useToast()

    React.useEffect(() => {
        fetchQuarantineItems();
    }, [fetchQuarantineItems]);

    // Dialog States
    const [isCreateDialogOpen, setCreateDialogOpen] = React.useState(false);
    const [isReleaseDialogOpen, setReleaseDialogOpen] = React.useState(false);
    const [itemToRelease, setItemToRelease] = React.useState<QuarantineItem | null>(null);
    const [quantityToRelease, setQuantityToRelease] = React.useState("");

    const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
    const [itemToEdit, setItemToEdit] = React.useState<QuarantineItem | null>(null);

    const [isPrintDialogOpen, setPrintDialogOpen] = React.useState(false);
    const [isDecisionDialogOpen, setDecisionDialogOpen] = React.useState(false);
    const [isReleaseFormDialogOpen, setReleaseFormDialogOpen] = React.useState(false);
    const [itemToPrint, setItemToPrint] = React.useState<QuarantineItem | null>(null);

    const canManage = hasPermission('manage_quarantine');

    const activeItems = React.useMemo(() => quarantineItems.filter(item => item.status === 'active').sort((a, b) => new Date(b.entryDate).getTime() - new Date(a.entryDate).getTime()), [quarantineItems]);
    const historyItems = React.useMemo(() => quarantineItems.filter(item => item.status === 'released').sort((a, b) => (b.releaseDate ? new Date(b.releaseDate).getTime() : 0) - (a.releaseDate ? new Date(a.releaseDate).getTime() : 0)), [quarantineItems]);


    const handleReleaseClick = (item: QuarantineItem) => {
        setItemToRelease(item);
        setQuantityToRelease(String(item.approxQuantity)); // Pre-fill with full quantity
        setReleaseDialogOpen(true);
    };

    const handleConfirmRelease = async () => {
        if (!itemToRelease) return;
        const releaseAmount = parseInt(quantityToRelease, 10);
        if (isNaN(releaseAmount) || releaseAmount <= 0) {
            toast({ title: "Hata", description: "Lütfen geçerli bir miktar girin.", variant: "destructive" });
            return;
        }

        try {
            await releaseQuarantineItem(itemToRelease.id, releaseAmount);
            toast({ title: "Başarılı", description: "Ürün karantinadan çıkarıldı." });
            setItemToRelease(null);
            setQuantityToRelease("");
            setReleaseDialogOpen(false);
        } catch (error) {
            toast({ title: "Hata", description: "İşlem sırasında bir hata oluştu.", variant: "destructive" });
        }
    };
    
    const handleEditClick = (item: QuarantineItem) => {
        setItemToEdit(item);
        setEditDialogOpen(true);
    };

    const handlePrintClick = (item: QuarantineItem) => {
        setItemToPrint(item);
        setPrintDialogOpen(true);
    };

    const handleDecisionClick = (item: QuarantineItem) => {
        setItemToPrint(item);
        setDecisionDialogOpen(true);
    };

    const handleReleaseFormClick = (item: QuarantineItem) => {
        setItemToPrint(item);
        setReleaseFormDialogOpen(true);
    };

    if (!dataLoaded.quarantineItems) {
        return (
            <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        );
    }

  return (
    <div className="flex flex-col gap-8">
        <div>
          <h1 className="text-3xl font-bold">Karantina Yönetimi</h1>
          <p className="text-muted-foreground">
            Kalite kontrol veya diğer sebeplerle ayrılan ürünlerin takibini yapın.
          </p>
        </div>

        <Tabs defaultValue="active">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="active">Aktif Karantina ({activeItems.length})</TabsTrigger>
            <TabsTrigger value="history">Karantina Geçmişi ({historyItems.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="active">
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle>Aktif Karantina Listesi</CardTitle>
                            <CardDescription>Şu anda karantinada bulunan ürünler.</CardDescription>
                        </div>
                        {canManage && <Button onClick={() => setCreateDialogOpen(true)}><PlusCircle className="mr-2 h-4 w-4" /> Karantinaya Ürün Ekle</Button>}
                    </div>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Tarih</TableHead>
                                <TableHead>Karantina Kodu</TableHead>
                                <TableHead>İş Emri No</TableHead>
                                <TableHead>Kalibre</TableHead>
                                <TableHead>Ürün Türü</TableHead>
                                <TableHead>Lot No</TableHead>
                                <TableHead>Markalama</TableHead>
                                <TableHead>Grain</TableHead>
                                <TableHead>Yaklaşık Adet</TableHead>
                                <TableHead>Ağırlık (KG)</TableHead>
                                <TableHead>Sebep</TableHead>
                                <TableHead>Ekleyen</TableHead>
                                {canManage && <TableHead className="text-right">Eylemler</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {activeItems.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell>{new Date(item.entryDate).toLocaleDateString('tr-TR')}</TableCell>
                                    <TableCell className="font-mono">{item.quarantineCode}</TableCell>
                                    <TableCell>{item.workOrderNumber}</TableCell>
                                    <TableCell>{item.caliber}</TableCell>
                                    <TableCell>{item.productType}</TableCell>
                                    <TableCell>{item.lotNumber}</TableCell>
                                    <TableCell>{item.marking}</TableCell>
                                    <TableCell>{item.grain}</TableCell>
                                    <TableCell>{item.approxQuantity.toLocaleString('tr-TR')}</TableCell>
                                    <TableCell>{item.weightKg.toLocaleString('tr-TR')}</TableCell>
                                    <TableCell className="whitespace-pre-wrap">{item.reason}</TableCell>
                                    <TableCell>{item.enteredBy}</TableCell>
                                    {canManage && (
                                        <TableCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon">
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                                    <DropdownMenuItem onSelect={() => handleReleaseClick(item)}>
                                                        <ShieldCheck className="mr-2 h-4 w-4" /> Karantinadan Çıkar
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleEditClick(item)}>
                                                        <Edit className="mr-2 h-4 w-4" /> Düzenle
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handlePrintClick(item)}>
                                                        <Printer className="mr-2 h-4 w-4" /> Etiket Yazdır
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleDecisionClick(item)}>
                                                        <FileText className="mr-2 h-4 w-4" /> Ürün Karar Formu
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleReleaseFormClick(item)}>
                                                        <FileCheck className="mr-2 h-4 w-4" /> Karantina Çıkış Formu
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    )}
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="history">
            <Card>
                <CardHeader>
                    <CardTitle>Karantina Geçmişi</CardTitle>
                    <CardDescription>Daha önce karantinaya alınıp çıkarılmış ürünlerin kaydı.</CardDescription>
                </CardHeader>
                <CardContent>
                     <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Giriş Tarihi</TableHead>
                                <TableHead>Çıkış Tarihi</TableHead>
                                <TableHead>Karantinada Kalma Süresi</TableHead>
                                <TableHead>Karantina Kodu</TableHead>
                                <TableHead>İş Emri No</TableHead>
                                <TableHead>Kalibre</TableHead>
                                <TableHead>Ürün Türü</TableHead>
                                <TableHead>Lot No</TableHead>
                                <TableHead>Yaklaşık Adet</TableHead>
                                <TableHead>Ağırlık (KG)</TableHead>
                                <TableHead>Sebep</TableHead>
                                <TableHead>Çıkaran</TableHead>
                                {canManage && <TableHead className="text-right">Eylemler</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {historyItems.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell>{new Date(item.entryDate).toLocaleDateString('tr-TR')}</TableCell>
                                    <TableCell>{item.releaseDate ? new Date(item.releaseDate).toLocaleDateString('tr-TR') : '—'}</TableCell>
                                    <TableCell>{calculateQuarantineDuration(item.entryDate, item.releaseDate)}</TableCell>
                                    <TableCell className="font-mono">{item.quarantineCode}</TableCell>
                                    <TableCell>{item.workOrderNumber}</TableCell>
                                    <TableCell>{item.caliber}</TableCell>
                                    <TableCell>{item.productType}</TableCell>
                                    <TableCell>{item.lotNumber}</TableCell>
                                    <TableCell>{item.approxQuantity.toLocaleString('tr-TR')}</TableCell>
                                    <TableCell>{item.weightKg.toLocaleString('tr-TR')}</TableCell>
                                    <TableCell className="whitespace-pre-wrap">{item.reason}</TableCell>
                                    <TableCell>{item.releasedBy}</TableCell>
                                    {canManage && (
                                        <TableCell className="text-right flex justify-end gap-2">
                                            <Button variant="outline" size="icon" onClick={() => handlePrintClick(item)} title="Etiket Yazdır">
                                                <Printer className="h-4 w-4" />
                                            </Button>
                                            <Button variant="outline" size="icon" onClick={() => handleDecisionClick(item)} title="Ürün Karar Formu">
                                                <FileText className="h-4 w-4" />
                                            </Button>
                                            <Button variant="outline" size="icon" onClick={() => handleReleaseFormClick(item)} title="Karantina Çıkış Formu">
                                                <FileCheck className="h-4 w-4" />
                                            </Button>
                                            <Button variant="destructive" size="icon" onClick={() => deleteQuarantineItem(item.id)}>
                                                <Trash2 className="h-4 w-4"/>
                                                <span className="sr-only">Kaydı Sil</span>
                                            </Button>
                                        </TableCell>
                                    )}
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
        
        <CreateItemDialog
            isOpen={isCreateDialogOpen}
            onOpenChange={setCreateDialogOpen}
            onSave={async (data) => {
                try {
                    await addQuarantineItem(data);
                    toast({ title: "Başarılı", description: "Ürün karantinaya eklendi." });
                    setCreateDialogOpen(false);
                } catch(e) {
                    toast({ title: "Hata", description: "Kayıt sırasında bir hata oluştu.", variant: "destructive" });
                }
            }}
        />

        <EditItemDialog
            item={itemToEdit}
            isOpen={isEditDialogOpen}
            onOpenChange={setEditDialogOpen}
            onSave={async (id, data) => {
                 try {
                    await updateQuarantineItem(id, data);
                    toast({ title: "Başarılı", description: "Karantina kaydı güncellendi." });
                    setEditDialogOpen(false);
                    setItemToEdit(null);
                } catch(e) {
                    toast({ title: "Hata", description: "Güncelleme sırasında bir hata oluştu.", variant: "destructive" });
                }
            }}
        />

        <Dialog open={isReleaseDialogOpen} onOpenChange={setReleaseDialogOpen}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Karantinadan Ürün Çıkar</DialogTitle>
                    <DialogDescription>
                        {itemToRelease?.productType} ({itemToRelease?.quarantineCode}) ürününden ne kadar çıkarmak istediğinizi belirtin.
                    </DialogDescription>
                </DialogHeader>
                 <div className="py-4">
                    <Label htmlFor="release-quantity">Çıkarılacak Adet</Label>
                    <Input
                        id="release-quantity"
                        type="number"
                        value={quantityToRelease}
                        onChange={(e) => setQuantityToRelease(e.target.value)}
                        placeholder={`Maksimum ${itemToRelease?.approxQuantity.toLocaleString() || 0}`}
                    />
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setReleaseDialogOpen(false)}>İptal</Button>
                    <Button onClick={handleConfirmRelease}>Onayla ve Çıkar</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <PrintDialog 
            open={isPrintDialogOpen} 
            onOpenChange={setPrintDialogOpen} 
            item={itemToPrint} 
        />

        <DecisionFormDialog
            open={isDecisionDialogOpen}
            onOpenChange={setDecisionDialogOpen}
            item={itemToPrint}
        />

        <ReleaseFormDialog 
            open={isReleaseFormDialogOpen}
            onOpenChange={setReleaseFormDialogOpen}
            item={itemToPrint}
        />
    </div>
  )
}


const ItemForm = ({ formData, setFormData }: { formData: any, setFormData: (data: any) => void }) => {
    
    const handleChange = (field: keyof typeof formData, value: string) => {
        setFormData((prev: any) => ({...prev, [field]: value}));
    };
    
    const QuickButton = ({ value, field }: { value: string; field: keyof typeof formData }) => (
        <Button
            type="button"
            size="sm"
            variant={formData[field] === value ? "default" : "outline"}
            onClick={() => handleChange(field, value)}
            className="text-xs h-7"
        >
            {value}
        </Button>
    );

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 py-4">
            <div className="space-y-2">
                <Label htmlFor="quarantineCode">Karantina Kodu</Label>
                <Input id="quarantineCode" value={formData.quarantineCode} onChange={e => handleChange('quarantineCode', e.target.value)} placeholder="Otomatik kod için boş bırakın"/>
            </div>
            <div className="space-y-2">
                <Label htmlFor="workOrderNumber">İş Emri No</Label>
                <Input id="workOrderNumber" value={formData.workOrderNumber} onChange={e => handleChange('workOrderNumber', e.target.value)} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="approxQuantity">Yaklaşık Adet</Label>
                <Input id="approxQuantity" type="number" value={formData.approxQuantity} onChange={e => handleChange('approxQuantity', e.target.value)} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="weightKg">Ağırlık (KG)</Label>
                <Input id="weightKg" value={formData.weightKg} onChange={e => handleChange('weightKg', e.target.value)} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="caliber">Kalibre</Label>
                <Input id="caliber" value={formData.caliber} onChange={e => handleChange('caliber', e.target.value)} placeholder="Diğeri giriniz..."/>
                 <div className="flex gap-2 pt-1">
                    <QuickButton value="9x19mm" field="caliber" />
                    <QuickButton value="5.56x45mm" field="caliber" />
                    <QuickButton value="9x18mm" field="caliber" />
                </div>
            </div>
            <div className="space-y-2">
                <Label htmlFor="productType">Ürün Türü</Label>
                <Input id="productType" value={formData.productType} onChange={e => handleChange('productType', e.target.value)} placeholder="Diğeri giriniz..."/>
                <div className="flex gap-2 pt-1">
                    <QuickButton value="Fişek" field="productType" />
                    <QuickButton value="Kapsüllü Kovan" field="productType" />
                </div>
            </div>
             <div className="space-y-2">
                <Label htmlFor="lotNumber">Lot Numarası</Label>
                <Input id="lotNumber" value={formData.lotNumber} onChange={e => handleChange('lotNumber', e.target.value)} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="marking">Markalama</Label>
                <Input id="marking" value={formData.marking} onChange={e => handleChange('marking', e.target.value)} placeholder="Diğeri giriniz..."/>
                <div className="flex gap-2 pt-1">
                    <QuickButton value="Ammo" field="marking" />
                    <QuickButton value="Venom" field="marking" />
                </div>
            </div>
             <div className="space-y-2">
                <Label htmlFor="grain">Grain</Label>
                <Input id="grain" value={formData.grain} onChange={e => handleChange('grain', e.target.value)} />
            </div>
             <div className="space-y-2 col-span-1 md:col-span-2 lg:col-span-3">
                <Label htmlFor="reason">Karantinaya Alınma Sebebi</Label>
                <Textarea id="reason" value={formData.reason} onChange={e => handleChange('reason', e.target.value)} />
            </div>
        </div>
    );
}

const CreateItemDialog = ({ isOpen, onOpenChange, onSave }: { isOpen: boolean, onOpenChange: (open: boolean) => void, onSave: (data: any) => Promise<void> }) => {
    
    const [formData, setFormData] = React.useState({
        quarantineCode: "",
        workOrderNumber: "",
        caliber: "",
        lotNumber: "",
        productType: "",
        marking: "",
        grain: "",
        approxQuantity: "",
        weightKg: "",
        reason: "",
    });

    const handleSubmit = () => {
        const dataToSave = {
            ...formData,
            approxQuantity: parseInt(formData.approxQuantity) || 0,
            weightKg: parseFloat(formData.weightKg.replace(',', '.')) || 0,
        };
        onSave(dataToSave);
    }

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>Karantinaya Yeni Ürün Ekle</DialogTitle>
                    <DialogDescription>
                        Karantinaya alınacak ürünün bilgilerini girin.
                    </DialogDescription>
                </DialogHeader>
                <ItemForm formData={formData} setFormData={setFormData} />
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button>
                    <Button onClick={handleSubmit}>Kaydet</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

const EditItemDialog = ({ item, isOpen, onOpenChange, onSave }: { item: QuarantineItem | null, isOpen: boolean, onOpenChange: (open: boolean) => void, onSave: (id: string, data: any) => Promise<void> }) => {
    
    const [formData, setFormData] = React.useState({
        quarantineCode: "",
        workOrderNumber: "",
        caliber: "",
        lotNumber: "",
        productType: "",
        marking: "",
        grain: "",
        approxQuantity: "",
        weightKg: "",
        reason: "",
    });

    React.useEffect(() => {
        if (item) {
            setFormData({
                quarantineCode: item.quarantineCode,
                workOrderNumber: item.workOrderNumber,
                caliber: item.caliber,
                lotNumber: item.lotNumber,
                productType: item.productType,
                marking: item.marking,
                grain: item.grain,
                approxQuantity: String(item.approxQuantity),
                weightKg: String(item.weightKg),
                reason: item.reason,
            });
        }
    }, [item]);

    const handleSubmit = () => {
        if (!item) return;
        const dataToSave = {
            ...formData,
            approxQuantity: parseInt(formData.approxQuantity) || 0,
            weightKg: parseFloat(formData.weightKg.replace(',', '.')) || 0,
        };
        onSave(item.id, dataToSave);
    }

    if (!item) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>Karantina Kaydını Düzenle</DialogTitle>
                    <DialogDescription>
                        {item.quarantineCode} kodlu karantina kaydının bilgilerini güncelleyin.
                    </DialogDescription>
                </DialogHeader>
                <ItemForm formData={formData} setFormData={setFormData} />
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>İptal</Button>
                    <Button onClick={handleSubmit}>Değişiklikleri Kaydet</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
