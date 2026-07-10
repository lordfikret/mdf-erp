"use client";

import * as React from "react";
import { useStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { tr } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { db } from "@/lib/firebase/config";
import { collection, doc, getDoc, getDocs, setDoc, query, where, deleteDoc } from "firebase/firestore";
import { 
  Loader2, 
  CalendarIcon, 
  FileSpreadsheet, 
  Printer, 
  Save, 
  PlusCircle, 
  FileText,
  ArrowLeft,
  Trash2,
  AlertCircle
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FrUrtFfd02 } from "@/components/qc-forms/fr-urt-ffd-02";

// Helper to get Excel column letter (1 -> A, 2 -> B, ..., 27 -> AA)
function getColLetter(colIndex: number): string {
  let temp = colIndex;
  let letter = "";
  while (temp > 0) {
    let modulo = (temp - 1) % 26;
    letter = String.fromCharCode(65 + modulo) + letter;
    temp = Math.floor((temp - modulo) / 26);
  }
  return letter;
}

interface CellInputProps {
  initialValue: string;
  onChange: (val: string) => void;
  className?: string;
}

// Local input component to prevent page-wide laggy renders
const CellInput: React.FC<CellInputProps> = ({
  initialValue,
  onChange,
  className
}) => {
  const [val, setVal] = React.useState(initialValue);

  React.useEffect(() => {
    setVal(initialValue);
  }, [initialValue]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let v = e.target.value;
    if (v.toLowerCase() === 'g' || v.toLowerCase() === 'y') v = '✔';
    if (v.toLowerCase() === 'n' || v.toLowerCase() === 'x') v = 'X';
    setVal(v);
  };

  const handleBlur = () => {
    if (val !== initialValue) {
      onChange(val);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      (e.target as HTMLInputElement).blur();
    }
  };

  return (
    <input
      type="text"
      value={val}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className={className}
      placeholder=" "
    />
  );
};

export default function KaliteFormGirisiPage() {
  const { 
    currentUser, 
    machines, 
    workOrders, 
    fetchMachines, 
    fetchWorkOrders, 
    dataLoaded 
  } = useStore();
  const { toast } = useToast();

  // Liste ve Tarih Seçimi
  const [filterDate, setFilterDate] = React.useState<Date>(new Date());
  const [submissions, setSubmissions] = React.useState<any[]>([]);
  const [excelTemplates, setExcelTemplates] = React.useState<string[]>([]);
  const [isListLoading, setIsListLoading] = React.useState<boolean>(true);

  // Aktif Form ve Excel Şablon Grid Verisi
  const [activeForm, setActiveForm] = React.useState<any | null>(null);
  const [sheetData, setSheetData] = React.useState<any | null>(null);
  const [isSheetLoading, setIsSheetLoading] = React.useState<boolean>(false);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);

  // Yeni Form Diyaloğu State'leri
  const [isNewFormOpen, setIsNewFormOpen] = React.useState<boolean>(false);
  const [newFormDate, setNewFormDate] = React.useState<Date>(new Date());
  const [newFormShift, setNewFormShift] = React.useState<"Gündüz" | "Gece">(() => {
    const hour = new Date().getHours();
    return (hour >= 8 && hour < 20) ? "Gündüz" : "Gece";
  });
  const [newFormMachineId, setNewFormMachineId] = React.useState<string>("");
  const [newFormWorkOrderNo, setNewFormWorkOrderNo] = React.useState<string>("");
  const [newFormProduct, setNewFormProduct] = React.useState<string>("0,223 REM");
  const [newFormHeadStamp, setNewFormHeadStamp] = React.useState<string>("");
  const [newFormTemplateFilename, setNewFormTemplateFilename] = React.useState<string>("");

  React.useEffect(() => {
    fetchMachines();
    fetchWorkOrders();
    loadExcelTemplates();
  }, [fetchMachines, fetchWorkOrders]);

  React.useEffect(() => {
    loadSubmissions();
  }, [filterDate]);

  // Aktif form veya vardiya değiştiğinde şablonu çözüp grid oluşturma
  React.useEffect(() => {
    if (activeForm) {
      fetchExcelSheetStructure();
    } else {
      setSheetData(null);
    }
  }, [activeForm]);

  // Kullanıcının yetkili olduğu makineler
  const authorizedMachines = React.useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'Admin' || currentUser.role === 'Yönetici') {
      return machines;
    }
    return machines.filter(m => currentUser.assignedMachines?.includes(m.id));
  }, [currentUser, machines]);

  // Seçilen makineye göre otomatik iş emri bulma
  React.useEffect(() => {
    if (newFormMachineId) {
      const selectedMachine = machines.find(m => m.id === newFormMachineId);
      const activeWO = workOrders.find(wo => 
        wo.status === "Devam Ediyor" && 
        selectedMachine && (wo.hat === selectedMachine.name || wo.hat === selectedMachine.department)
      );
      if (activeWO) {
        setNewFormWorkOrderNo(activeWO.id_custom || "");
        setNewFormProduct(activeWO.urun || "0,223 REM");
        setNewFormHeadStamp(activeWO.markalama || "");
      } else {
        setNewFormWorkOrderNo("");
        setNewFormProduct("0,223 REM");
        setNewFormHeadStamp("");
      }

      // Şablonu eşleştir (Dosya adında ilgili makine terimleri geçiyorsa otomatik seçelim)
      const foundTemplate = excelTemplates.find(t => 
        t.toLowerCase().includes("kapsül") || t.toLowerCase().includes("çakma")
      );
      if (foundTemplate) {
        setNewFormTemplateFilename(foundTemplate);
      }
    }
  }, [newFormMachineId, machines, workOrders, excelTemplates]);

  const loadExcelTemplates = async () => {
    try {
      const res = await fetch('/api/list-qc-templates');
      const data = await res.json();
      setExcelTemplates(data.files || []);
    } catch (e) {
      console.error("Şablon listesi yüklenemedi:", e);
    }
  };

  const loadSubmissions = async () => {
    setIsListLoading(true);
    const dateStr = format(filterDate, "dd.MM.yyyy");
    try {
      const q = query(collection(db, "qcFormSubmissions"), where("date", "==", dateStr));
      const qSnap = await getDocs(q);
      const list = qSnap.docs.map(doc => doc.data());
      setSubmissions(list);
    } catch (error) {
      console.error("Kayıtlar yüklenirken hata:", error);
    } finally {
      setIsListLoading(false);
    }
  };

  const fetchExcelSheetStructure = async () => {
    if (!activeForm) return;
    setIsSheetLoading(true);
    // Vardiyaya göre sayfa indeksini seçelim: Gündüz -> 0, Gece -> 1
    const sheetIndex = activeForm.shift === "Gece" ? 1 : 0;
    try {
      const res = await fetch(`/api/parse-qc-excel-template?filename=${encodeURIComponent(activeForm.formType)}&sheetIndex=${sheetIndex}`);
      if (!res.ok) throw new Error("Şablon çözümlenemedi");
      const data = await res.json();
      setSheetData(data);
    } catch (e: any) {
      console.error("Hata:", e);
      toast({
        title: "Şablon Hatası",
        description: "Excel şablon yapısı çözümlenemedi.",
        variant: "destructive"
      });
    } finally {
      setIsSheetLoading(false);
    }
  };

  const handleCreateNewForm = async () => {
    if (!newFormMachineId || !newFormTemplateFilename) {
      toast({
        title: "Hata",
        description: "Lütfen Makine ve Excel Şablonu seçiniz.",
        variant: "destructive"
      });
      return;
    }

    const dateStr = format(newFormDate, "dd.MM.yyyy");
    const docDateId = format(newFormDate, "yyyy-MM-dd");
    const id = `${docDateId}_${newFormMachineId}_${newFormShift}`;

    try {
      const docRef = doc(db, "qcFormSubmissions", id);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        toast({
          title: "Bilgi",
          description: "Bu makine ve vardiyaya ait form zaten oluşturulmuş.",
        });
        setActiveForm(docSnap.data());
        setIsNewFormOpen(false);
        return;
      }

      const selectedMachine = machines.find(m => m.id === newFormMachineId);

      // Excel koordinatlarına göre başlangıç üst bilgilerini (Metadata) otomatik dolduralım
      const defaultValues: Record<string, any> = {
        // C5: İş Emri, C6: Makine, C7: Ürün, C8: Markalama, X7: Tarih
        "C5": newFormWorkOrderNo.trim(),
        "C6": selectedMachine?.name || "",
        "C7": newFormProduct.trim(),
        "C8": newFormHeadStamp.trim(),
        "X7": dateStr
      };

      const newSubmission = {
        id,
        date: dateStr,
        shift: newFormShift,
        machineId: newFormMachineId,
        machineName: selectedMachine?.name || "",
        workOrderNo: newFormWorkOrderNo.trim(),
        productName: newFormProduct.trim(),
        headStamp: newFormHeadStamp.trim(),
        formType: newFormTemplateFilename, // Şablonun tam dosya adı
        values: defaultValues, // Tüm hücre girişleri burada saklanacak
        readings: {}, // Custom şablon girişleri için
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.name || ""
      };

      await setDoc(docRef, newSubmission);
      toast({
        title: "Başarılı",
        description: "Excel form girişi başarıyla başlatıldı."
      });
      
      setActiveForm(newSubmission);
      setIsNewFormOpen(false);
      loadSubmissions();
    } catch (e: any) {
      console.error("Form başlatılamadı:", e);
      toast({
        title: "Hata",
        description: "Form başlatılamadı: " + e.message,
        variant: "destructive"
      });
    }
  };

  const handleCellChange = (address: string, value: string) => {
    if (!activeForm) return;
    
    // Değerleri anında saklayalım
    setActiveForm((prev: any) => ({
      ...prev,
      values: {
        ...prev.values,
        [address]: value
      }
    }));
  };

  // Piksel Mükemmel formlar için özel veri değişim yöneticisi
  const handleTemplateValueChange = (hour: string, paramKey: string, value: any) => {
    if (!activeForm) return;

    setActiveForm((prev: any) => {
      const updatedReadings = { ...prev.readings };
      const currentReading = { ...updatedReadings[hour] || {} };

      if (paramKey === "depths") {
        const { index, val } = value;
        const newDepths = [...(currentReading.depths || Array(12).fill(""))];
        newDepths[index] = val;
        currentReading.depths = newDepths;
      } else {
        currentReading[paramKey] = value;
        // Mutually exclusive checkbox reset for UI readings
        if (paramKey === "caseGaugeGo" && value) currentReading.caseGaugeNoGo = false;
        if (paramKey === "caseGaugeNoGo" && value) currentReading.caseGaugeGo = false;
        if (paramKey === "primerGaugeGo" && value) currentReading.primerGaugeNoGo = false;
        if (paramKey === "primerGaugeNoGo" && value) currentReading.primerGaugeGo = false;
      }

      updatedReadings[hour] = currentReading;

      // Excel çıktısının da çalışması için arka planda hücre koordinat haritasını da güncelleyelim
      const updatedValues = { ...prev.values };
      
      const dayHours = [
        "08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", 
        "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", 
        "16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00", "19:30", "20:00"
      ];
      const nightHours = [
        "20:30", "21:00", "21:30", "22:00", "22:30", "23:00", "23:30", 
        "00:00", "00:30", "01:00", "01:30", "02:00", "02:30", "03:00", "03:30", 
        "04:00", "04:30", "05:00", "05:30", "06:00", "06:30", "07:00", "07:30"
      ];
      const hoursList = prev.shift === "Gece" ? nightHours : dayHours;
      const hourIndex = hoursList.indexOf(hour);

      if (hourIndex !== -1) {
        const rowNum = hourIndex + 12; // Hem gündüz hem gece vardiyası şablonda 12. satırdan başlar
        if (paramKey === "caseFollowNo") updatedValues[`B${rowNum}`] = value;
        if (paramKey === "operator") updatedValues[`C${rowNum}`] = value;
        
        if (paramKey === "caseGaugeGo") {
          updatedValues[`D${rowNum}`] = value ? "✔" : "";
          if (value) updatedValues[`E${rowNum}`] = "";
        }
        if (paramKey === "caseGaugeNoGo") {
          updatedValues[`E${rowNum}`] = value ? "✔" : "";
          if (value) updatedValues[`D${rowNum}`] = "";
        }
        if (paramKey === "primerGaugeGo") {
          updatedValues[`F${rowNum}`] = value ? "✔" : "";
          if (value) updatedValues[`G${rowNum}`] = "";
        }
        if (paramKey === "primerGaugeNoGo") {
          updatedValues[`G${rowNum}`] = value ? "✔" : "";
          if (value) updatedValues[`F${rowNum}`] = "";
        }
        
        if (paramKey === "depths") {
          const { index, val } = value;
          const colLetter = String.fromCharCode(72 + index); // H harfi 72. ASCII kodudur
          updatedValues[`${colLetter}${rowNum}`] = val;
        }
        
        if (paramKey === "cameraControl") updatedValues[`T${rowNum}`] = value ? "✔" : "";
        if (paramKey === "visualControl") updatedValues[`U${rowNum}`] = value ? "✔" : "";
        if (paramKey === "notes") updatedValues[`V${rowNum}`] = value;
      }

      // Metadata değişimleri ve kök alan senkronizasyonu
      let workOrderNo = prev.workOrderNo;
      let productName = prev.productName;
      let headStamp = prev.headStamp;

      if (hour === "C5") {
        updatedValues["C5"] = value;
        workOrderNo = value;
      }
      if (hour === "C7") {
        updatedValues["C7"] = value;
        productName = value;
      }
      if (hour === "C8") {
        updatedValues["C8"] = value;
        headStamp = value;
      }

      return {
        ...prev,
        workOrderNo,
        productName,
        headStamp,
        readings: updatedReadings,
        values: updatedValues
      };
    });
  };

  const handleSaveForm = async () => {
    if (!activeForm) return;
    setIsSaving(true);
    try {
      const docRef = doc(db, "qcFormSubmissions", activeForm.id);
      const updatedForm = {
        ...activeForm,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.name || ""
      };
      await setDoc(docRef, updatedForm);
      setActiveForm(updatedForm);
      toast({
        title: "Başarılı",
        description: "Form verileri kaydedildi."
      });
      loadSubmissions();
    } catch (e: any) {
      console.error("Kaydetme hatası:", e);
      toast({
        title: "Hata",
        description: "Form kaydedilemedi: " + e.message,
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSubmission = async (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    if (confirm("Bu form kaydını tamamen silmek istediğinize emin misiniz? Arşiv verileri kalıcı olarak kaybolacaktır.")) {
      try {
        await deleteDoc(doc(db, "qcFormSubmissions", id));
        toast({
          title: "Başarılı",
          description: "Form kaydı silindi."
        });
        loadSubmissions();
      } catch (e) {
        console.error("Silme hatası:", e);
      }
    }
  };

  const handleExportExcel = async () => {
    if (!activeForm) return;
    setIsSaving(true);
    try {
      // İndirmeden önce son verileri otomatik veritabanına kaydet
      const docRef = doc(db, "qcFormSubmissions", activeForm.id);
      const updatedForm = {
        ...activeForm,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.name || ""
      };
      await setDoc(docRef, updatedForm);
      setActiveForm(updatedForm);

      // İndirme API'sine yönlendir
      window.open(`/api/download-qc-excel?id=${activeForm.id}`, "_blank");
      toast({
        title: "Başarılı",
        description: "Form kaydedildi ve Excel indiriliyor."
      });
    } catch (e: any) {
      console.error("Excel indirme hatası:", e);
      toast({
        title: "Hata",
        description: "Kaydetme ve indirme başarısız oldu.",
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (!dataLoaded.machines || !dataLoaded.workOrders || !currentUser) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Özel Tasarıma Sahip Form Eşleşmesi (FR-URT-FFD-02)
  const isCustomFrUrtFfd02 = activeForm?.formType?.toLowerCase()?.includes("fr-urt-ffd-02") || activeForm?.formType === "FR-URT-FFD-02";

  return (
    <div className="space-y-6 pb-12">
      {/* TARAYICI BASKI MODU STİLLERİ */}
      <style jsx global>{`
        @media print {
          body {
            background-color: white !important;
            color: black !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          header, nav, aside, .no-print, button, select, input:not([type="text"]), .popover, footer {
            display: none !important;
          }
          .main-content {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
          }
          .print-area {
            display: block !important;
            width: 297mm !important;
            margin: 0 auto !important;
            padding: 10mm !important;
            box-sizing: border-box !important;
            background: white !important;
            color: black !important;
          }
          .excel-grid-table {
            border: 2px solid black !important;
            border-collapse: collapse !important;
            width: 100% !important;
          }
          .excel-grid-table td {
            border: 1px solid black !important;
            color: black !important;
            font-size: 8px !important;
            padding: 2px !important;
            height: auto !important;
          }
          .excel-input {
            border: none !important;
            text-align: center !important;
            background: transparent !important;
            font-size: 8px !important;
            color: black !important;
          }
          .only-print-text {
            display: inline !important;
          }
        }
        @page {
          size: landscape;
          margin: 0;
        }
      `}</style>

      {/* 1. SEÇİM VE LİSTE EKRANI */}
      {!activeForm ? (
        <div className="space-y-6">
          <Card className="border-slate-200 bg-white shadow-sm">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-4 gap-4">
              <div>
                <CardTitle className="text-xl font-bold flex items-center gap-2 text-indigo-600">
                  <FileText className="h-5 w-5" /> Kalite Kontrol Form Girişleri
                </CardTitle>
                <CardDescription>
                  Seçtiğiniz tarihte doldurulan Excel formlarını yönetebilir veya yeni bir ölçüm formu başlatabilirsiniz.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-[200px] justify-start text-left font-normal bg-white">
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {format(filterDate, "d MMMM yyyy", { locale: tr })}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <Calendar mode="single" selected={filterDate} onSelect={(d) => d && setFilterDate(d)} initialFocus locale={tr} />
                  </PopoverContent>
                </Popover>

                <Button onClick={() => setIsNewFormOpen(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">
                  <PlusCircle className="mr-2 h-4 w-4" /> Yeni Form Başlat
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {isListLoading ? (
                <div className="flex h-48 w-full items-center justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
                </div>
              ) : (
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead>Tarih</TableHead>
                      <TableHead>Vardiya</TableHead>
                      <TableHead>Makine Hattı</TableHead>
                      <TableHead>İş Emri No</TableHead>
                      <TableHead>Ürün Tanımı</TableHead>
                      <TableHead>Excel Şablonu</TableHead>
                      <TableHead>Son Güncelleme</TableHead>
                      <TableHead className="text-right">İşlem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {submissions.map((sub) => (
                      <TableRow 
                        key={sub.id} 
                        onClick={() => setActiveForm(sub)}
                        className="cursor-pointer hover:bg-slate-50/70 transition-colors"
                      >
                        <TableCell className="font-semibold text-slate-800">{sub.date}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" className={cn(
                            sub.shift === "Gündüz" ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-blue-50 text-blue-700 border-blue-200",
                            "border"
                          )}>
                            {sub.shift}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-bold text-indigo-600">{sub.machineName}</TableCell>
                        <TableCell className="font-mono text-xs">{sub.workOrderNo || "—"}</TableCell>
                        <TableCell className="font-semibold">{sub.productName}</TableCell>
                        <TableCell className="font-mono text-xs text-slate-500 max-w-[200px] truncate">{sub.formType}</TableCell>
                        <TableCell className="text-slate-400 text-xs">
                          {sub.updatedBy} ({format(new Date(sub.updatedAt), "HH:mm")})
                        </TableCell>
                        <TableCell className="text-right">
                          <Button 
                            size="icon" 
                            variant="ghost" 
                            onClick={(e) => handleDeleteSubmission(sub.id, e)}
                            className="h-8 w-8 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    {submissions.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={8} className="h-24 text-center text-muted-foreground italic bg-slate-50/20">
                          Seçilen tarihte doldurulmuş herhangi bir kalite kontrol formu bulunamadı.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        // 2. FORM VERİ GİRİŞ EKRANI
        <div className="space-y-6 print-area">
          {/* BASKIDA GÖZÜKMEYEN MENÜ BARI */}
          <div className="flex justify-between items-center no-print">
            <Button onClick={() => setActiveForm(null)} variant="outline" className="border-slate-200">
              <ArrowLeft className="mr-2 h-4 w-4" /> Form Listesine Dön
            </Button>
            <div className="flex gap-2">
              <Button onClick={handleSaveForm} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold" disabled={isSaving}>
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                Formu Kaydet
              </Button>
              <Button onClick={handleExportExcel} variant="outline" className="border-indigo-200 text-indigo-600 hover:bg-indigo-50">
                <FileSpreadsheet className="h-4 w-4 mr-2" /> Excel İndir
              </Button>
              <Button onClick={handlePrint} variant="outline" className="border-slate-200">
                <Printer className="h-4 w-4 mr-2" /> PDF / Yazdır
              </Button>
            </div>
          </div>

          {/* DİNAMİK RENDER MOTORU */}
          {isSheetLoading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
              <span className="text-sm font-medium text-slate-500">Form yükleniyor...</span>
            </div>
          ) : isCustomFrUrtFfd02 ? (
            // A. PİKSEL-MÜKEMMEL EL TASARIMI (FR-URT-FFD-02)
            <FrUrtFfd02 activeForm={activeForm} onChange={handleTemplateValueChange} />
          ) : sheetData ? (
            // B. JENERİK EXCEL GRID MOTORU (Diğer tüm şablonlar için)
            <div className="bg-slate-100 dark:bg-slate-900 p-1 border rounded-lg shadow-inner overflow-auto max-h-[75vh] border-slate-300 dark:border-slate-800">
              <table className="excel-grid-table border-collapse select-none text-[11px] font-sans bg-white dark:bg-slate-950 shadow-sm" style={{ border: "2px solid #64748b" }}>
                <colgroup>
                  <col style={{ width: 35 }} className="no-print" />
                  {sheetData.colWidths?.map((width: number, idx: number) => (
                    <col key={idx} style={{ width: `${width}px` }} />
                  ))}
                </colgroup>
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 no-print" style={{ height: "20px" }}>
                    <th className="bg-slate-200 dark:bg-slate-700 border-r border-slate-300 text-center text-[10px] text-slate-500 font-bold font-mono"></th>
                    {Array.from({ length: sheetData.colCount }).map((_, cIdx) => (
                      <th key={cIdx} className="bg-slate-100 dark:bg-slate-800 border-r border-slate-300 text-center text-[10px] text-slate-500 font-semibold font-mono">
                        {getColLetter(cIdx + 1)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sheetData.rows.map((row: any) => (
                    <tr key={row.rowNumber} style={{ height: `${row.rowHeight}px` }} className="border-b border-slate-200 dark:border-slate-800">
                      <td className="bg-slate-100 dark:bg-slate-800 border-r border-slate-300 text-center text-[9px] text-slate-500 font-semibold font-mono no-print" style={{ verticalAlign: "middle" }}>
                        {row.rowNumber}
                      </td>
                      {row.cells.map((cell: any) => {
                        if (cell.isHidden) return null;
                        
                        const hasVal = cell.displayValue && cell.displayValue.trim() !== "";
                        const isEditable = !hasVal && !cell.formula && (cell.row >= 5 || cell.col >= 2);
                        
                        const dbVal = activeForm.values?.[cell.address];
                        const showVal = dbVal !== undefined ? dbVal : cell.displayValue;

                        const cellStyle: React.CSSProperties = {
                          textAlign: cell.style.align || 'left',
                          verticalAlign: cell.style.valign === 'middle' ? 'middle' : cell.style.valign || 'top',
                          fontWeight: cell.style.bold ? 'bold' : 'normal',
                          fontStyle: cell.style.italic ? 'italic' : 'normal',
                          backgroundColor: cell.style.bgColor || (isEditable ? '#ffffff' : 'transparent'),
                          color: cell.style.fontColor || 'inherit',
                          fontSize: cell.style.fontSize ? `${cell.style.fontSize * 0.9}px` : 'inherit',
                          border: cell.style.border ? '1px solid #cbd5e1' : '1px solid #f1f5f9',
                          padding: '3px 6px',
                        };

                        return (
                          <td
                            key={cell.address}
                            rowSpan={cell.rowSpan}
                            colSpan={cell.colSpan}
                            style={cellStyle}
                            className={cn(
                              "relative",
                              isEditable && "border-slate-300 dark:border-slate-700"
                            )}
                          >
                            {isEditable ? (
                              <>
                                <CellInput
                                  initialValue={dbVal || ""}
                                  onChange={(val) => handleCellChange(cell.address, val)}
                                  className="excel-input absolute inset-0 w-full h-full border-0 bg-transparent text-center focus:bg-indigo-50/50 focus:ring-1 focus:ring-indigo-400 outline-none px-1 py-0.5 no-print"
                                />
                                <span className="only-print hidden text-center w-full block">{dbVal || ""}</span>
                              </>
                            ) : (
                              showVal
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 border border-dashed rounded-lg bg-slate-50/30">
              <AlertCircle className="h-10 w-10 text-slate-300 mb-2" />
              <span className="text-sm font-semibold text-slate-500">Excel verisi yüklenemedi.</span>
            </div>
          )}
        </div>
      )}

      {/* YENİ FORM OLUŞTURMA DİALOG MODAL */}
      <Dialog open={isNewFormOpen} onOpenChange={setIsNewFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2 border-b pb-2 text-indigo-600">
              <PlusCircle className="h-5 w-5" /> Yeni Kalite Formu Başlat
            </DialogTitle>
            <DialogDescription>
              Veri girişi yapacağınız Excel şablonunu seçin ve formu oluşturun.
            </DialogDescription>
          </DialogHeader>
          
          <div className="grid gap-4 py-4 text-xs font-semibold text-slate-700">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Tarih</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-start text-left font-normal bg-white">
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {format(newFormDate, "d MMMM yyyy", { locale: tr })}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={newFormDate} onSelect={(d) => d && setNewFormDate(d)} initialFocus locale={tr} />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-1.5">
                <Label>Vardiya</Label>
                <Select value={newFormShift} onValueChange={(val: any) => setNewFormShift(val)}>
                  <SelectTrigger className="bg-white"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Gündüz">Gündüz (08:00 - 20:00)</SelectItem>
                    <SelectItem value="Gece">Gece (20:30 - 07:30)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Makine Hattı</Label>
              <Select value={newFormMachineId} onValueChange={setNewFormMachineId}>
                <SelectTrigger className="bg-white"><SelectValue placeholder="Makine Seçin" /></SelectTrigger>
                <SelectContent>
                  {authorizedMachines.map(m => (
                    <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                  ))}
                  {authorizedMachines.length === 0 && (
                    <SelectItem value="none" disabled>Yetkili makineniz bulunmuyor</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>İş Emri No (Work Order No)</Label>
                <Input 
                  value={newFormWorkOrderNo} 
                  onChange={(e) => setNewFormWorkOrderNo(e.target.value)} 
                  placeholder="örn: 1052" 
                />
              </div>

              <div className="space-y-1.5">
                <Label>Ürün Tanımı (Product)</Label>
                <Input 
                  value={newFormProduct} 
                  onChange={(e) => setNewFormProduct(e.target.value)} 
                  placeholder="örn: 0,223 REM" 
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Markalama (Head Stamp)</Label>
              <Input 
                value={newFormHeadStamp} 
                onChange={(e) => setNewFormHeadStamp(e.target.value)} 
                placeholder="örn: MD 0,223 REM" 
              />
            </div>

            <div className="space-y-1.5 border-t pt-4">
              <Label className="text-indigo-600 font-bold">Kullanılacak Excel Şablonu</Label>
              <Select value={newFormTemplateFilename} onValueChange={setNewFormTemplateFilename}>
                <SelectTrigger className="bg-white"><SelectValue placeholder="Excel Şablonu Seçin" /></SelectTrigger>
                <SelectContent>
                  {excelTemplates.map(filename => (
                    <SelectItem key={filename} value={filename}>{filename}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter className="border-t pt-4">
            <Button variant="outline" onClick={() => setIsNewFormOpen(false)}>İptal</Button>
            <Button onClick={handleCreateNewForm} className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">Formu Başlat</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
