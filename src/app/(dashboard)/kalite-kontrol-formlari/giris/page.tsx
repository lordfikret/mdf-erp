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
import { collection, doc, getDoc, getDocs, setDoc, query, where, orderBy, deleteDoc } from "firebase/firestore";
import { Badge } from "@/components/ui/badge";
import { 
  Loader2, 
  CalendarIcon, 
  FileSpreadsheet, 
  Printer, 
  Save, 
  Check, 
  X, 
  ChevronRight, 
  AlertCircle, 
  PlusCircle, 
  FileText,
  ArrowLeft,
  Trash2
} from "lucide-react";

const DAY_SHIFT_HOURS = [
  "08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", 
  "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", 
  "16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00", "19:30", "20:00"
];

const NIGHT_SHIFT_HOURS = [
  "20:30", "21:00", "21:30", "22:00", "22:30", "23:00", "23:30", 
  "00:00", "00:30", "01:00", "01:30", "02:00", "02:30", "03:00", "03:30", 
  "04:00", "04:30", "05:00", "05:30", "06:00", "06:30", "07:00", "07:30"
];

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
  const [formTemplates, setFormTemplates] = React.useState<any[]>([]);
  const [isListLoading, setIsListLoading] = React.useState<boolean>(true);

  // Aktif Form Giriş Ekranı
  const [activeForm, setActiveForm] = React.useState<any | null>(null);
  const [activeTemplate, setActiveTemplate] = React.useState<any | null>(null);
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
  const [newFormTemplateId, setNewFormTemplateId] = React.useState<string>("");

  React.useEffect(() => {
    fetchMachines();
    fetchWorkOrders();
    loadFormTemplates();
  }, [fetchMachines, fetchWorkOrders]);

  // Tarih değiştikçe o günün formlarını çekelim
  React.useEffect(() => {
    loadSubmissions();
  }, [filterDate]);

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

      // Şablonu eşleştir (Eğer makinenin adında Kapsül veya Çakma geçiyorsa otomatik FR-URT-FFD-02 seçelim)
      if (selectedMachine?.name.toLowerCase().includes("çakma") || selectedMachine?.name.toLowerCase().includes("kapsül")) {
        setNewFormTemplateId("FR-URT-FFD-02");
      }
    }
  }, [newFormMachineId, machines, workOrders]);

  const loadFormTemplates = async () => {
    try {
      const qSnap = await getDocs(collection(db, "qcFormDefinitions"));
      const list = qSnap.docs.map(doc => doc.data());
      setFormTemplates(list);
    } catch (e) {
      console.error("Şablonlar yüklenirken hata:", e);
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

  const handleCreateNewForm = async () => {
    if (!newFormMachineId || !newFormTemplateId) {
      toast({
        title: "Hata",
        description: "Lütfen Makine ve Form Şablonu seçiniz.",
        variant: "destructive"
      });
      return;
    }

    const dateStr = format(newFormDate, "dd.MM.yyyy");
    const docDateId = format(newFormDate, "yyyy-MM-dd");
    const id = `${docDateId}_${newFormMachineId}_${newFormShift}`;

    try {
      // 1. Zaten bu kombinasyon var mı bakalım
      const docRef = doc(db, "qcFormSubmissions", id);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        toast({
          title: "Bilgi",
          description: "Bu makine ve vardiyaya ait form zaten oluşturulmuş. Giriş ekranına yönlendiriliyorsunuz."
        });
        openFormForSubmission(docSnap.data());
        setIsNewFormOpen(false);
        return;
      }

      // 2. Yoksa yeni oluşturalım
      const selectedTemplate = formTemplates.find(t => t.id === newFormTemplateId);
      const selectedMachine = machines.find(m => m.id === newFormMachineId);

      const defaultReadings: Record<string, any> = {};
      const hoursList = newFormShift === "Gündüz" ? DAY_SHIFT_HOURS : NIGHT_SHIFT_HOURS;

      hoursList.forEach(hour => {
        const defaultReadingValues: Record<string, any> = {
          time: hour,
          operator: currentUser?.name || ""
        };

        // Şablon parametrelerine göre varsayılan boş veri yapısı kuralım
        selectedTemplate.parameters.forEach((p: any) => {
          if (p.type === "number_array") {
            defaultReadingValues[p.key] = Array(p.count || 1).fill("");
          } else if (p.type === "boolean" || p.type === "go_nogo") {
            defaultReadingValues[p.key] = false; // GO / NOGO veya checkbox
          } else {
            defaultReadingValues[p.key] = "";
          }
        });

        defaultReadings[hour] = defaultReadingValues;
      });

      const newSubmission = {
        id,
        date: dateStr,
        shift: newFormShift,
        machineId: newFormMachineId,
        machineName: selectedMachine?.name || "",
        workOrderNo: newFormWorkOrderNo.trim(),
        productName: newFormProduct.trim(),
        headStamp: newFormHeadStamp.trim(),
        formType: newFormTemplateId,
        techDrawNo: selectedTemplate?.techDrawNo || "—",
        readings: defaultReadings,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.name || ""
      };

      await setDoc(docRef, newSubmission);
      toast({
        title: "Başarılı",
        description: "Yeni kalite formu başarıyla başlatıldı."
      });
      
      openFormForSubmission(newSubmission);
      setIsNewFormOpen(false);
      loadSubmissions();
    } catch (e: any) {
      console.error("Form oluşturulamadı:", e);
      toast({
        title: "Hata",
        description: "Form oluşturulurken bir hata oluştu: " + e.message,
        variant: "destructive"
      });
    }
  };

  const openFormForSubmission = (sub: any) => {
    const template = formTemplates.find(t => t.id === sub.formType) || {
      id: sub.formType,
      documentNo: sub.formType,
      documentName: sub.productName + " Kalite Kontrol Formu",
      revisionNo: "-",
      revisionDate: "-",
      releaseDate: "",
      techDrawNo: sub.techDrawNo || "",
      productName: sub.productName,
      parameters: []
    };
    setActiveTemplate(template);
    setActiveForm(sub);
  };

  const handleValueChange = (hour: string, paramKey: string, value: any, extra?: any) => {
    if (!activeForm) return;

    setActiveForm((prev: any) => {
      const updatedReadings = { ...prev.readings };
      const currentReading = { ...updatedReadings[hour] };

      if (extra && extra.type === "number_array") {
        const { index } = extra;
        const arrayVal = [...(currentReading[paramKey] || [])];
        arrayVal[index] = value;
        currentReading[paramKey] = arrayVal;
      } else if (extra && extra.type === "go_nogo") {
        // GO / NOGO çift buton kontrolü
        // Eşleşen alanda 'GO' veya 'NOGO' saklayabiliriz
        currentReading[paramKey] = value; 
      } else {
        currentReading[paramKey] = value;
      }

      updatedReadings[hour] = currentReading;

      return {
        ...prev,
        readings: updatedReadings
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
        description: "Değişiklikler kaydedildi."
      });
      loadSubmissions();
    } catch (e: any) {
      console.error("Kaydetme hatası:", e);
      toast({
        title: "Hata",
        description: "Kaydedilemedi: " + e.message,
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

  const handleExportExcel = () => {
    if (!activeForm) return;
    window.open(`/api/download-qc-excel?id=${activeForm.id}`, "_blank");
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

  const hoursList = activeForm?.shift === "Gündüz" ? DAY_SHIFT_HOURS : NIGHT_SHIFT_HOURS;

  return (
    <div className="space-y-6 pb-12">
      {/* BASKI MEDYA STİLLERİ (PDF GÖRÜNÜMÜ İÇİN BİREBİR ŞABLON TASARIMI) */}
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
            width: 297mm !important; /* A4 Yatay genişliği */
            min-height: 210mm !important;
            margin: 0 auto !important;
            padding: 8mm !important;
            box-sizing: border-box !important;
            background: white !important;
            color: black !important;
          }
          /* Grid ve Borders */
          .print-table {
            width: 100% !important;
            border-collapse: collapse !important;
            border: 2px solid black !important;
          }
          .print-table th, .print-table td {
            border: 1px solid black !important;
            padding: 2px 4px !important;
            text-align: center !important;
            font-size: 8px !important;
            color: black !important;
            height: 18px !important;
          }
          /* Antet Yapısı */
          .print-header {
            width: 100% !important;
            border: 2px solid black !important;
            border-collapse: collapse !important;
            margin-bottom: 6px !important;
          }
          .print-header td {
            border: 1px solid black !important;
            padding: 4px !important;
            font-size: 9px !important;
            font-weight: bold !important;
          }
          .print-title {
            text-align: center !important;
            font-size: 11px !important;
            line-height: 1.3 !important;
          }
          .print-metadata {
            width: 100% !important;
            border: 1px solid black !important;
            border-collapse: collapse !important;
            margin-bottom: 6px !important;
          }
          .print-metadata td {
            border: 1px solid black !important;
            padding: 3px 6px !important;
            font-size: 9px !important;
            font-weight: bold !important;
          }
          .print-input-text {
            border: none !important;
            width: 100% !important;
            text-align: center !important;
            font-size: 8px !important;
            background: transparent !important;
          }
        }
        @page {
          size: landscape;
          margin: 0;
        }
      `}</style>

      {/* 1. LİSTELEME EKRANI (LİSTE VE YENİ FORM BAŞLATMA) */}
      {!activeForm ? (
        <div className="space-y-6">
          <Card className="border-slate-200 bg-white shadow-sm">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-4 gap-4">
              <div>
                <CardTitle className="text-xl font-bold flex items-center gap-2 text-indigo-600">
                  <FileText className="h-5 w-5" /> Kalite Kontrol Form Girişleri
                </CardTitle>
                <CardDescription>
                  Seçtiğiniz tarihte doldurulan formları görebilir veya yeni bir makine için ölçüm formu başlatabilirsiniz.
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
                      <TableHead>Form Şablonu</TableHead>
                      <TableHead>Son Güncelleme</TableHead>
                      <TableHead className="text-right">İşlem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {submissions.map((sub) => (
                      <TableRow 
                        key={sub.id} 
                        onClick={() => openFormForSubmission(sub)}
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
                        <TableCell className="font-mono text-xs text-slate-500">{sub.formType}</TableCell>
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
        // 2. KULLANICI AKTİF FORM VERİ GİRİŞİ VE BASKI ALANI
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

          {/* MATBUU PDF / RAPOR TASARIMI (BASKIDA BİREBİR RESMİ DÜZENDE BASILIR) */}
          <div className="bg-white text-black p-4 border-2 border-black rounded shadow-md print:border-none print:shadow-none print:p-0">
            {/* ANTET TABLOSU (LOGO - BAŞLIK - RESMİ BİLGİLER) */}
            <table className="print-header w-full border-collapse mb-4" style={{ border: "2px solid black" }}>
              <tbody>
                <tr>
                  {/* LOGO SÜTUNU */}
                  <td className="p-2 border border-black text-center" style={{ width: "20%", border: "1px solid black", verticalAlign: "middle" }}>
                    <img 
                      src="/MEDEF_LOGO.png" 
                      alt="Logo" 
                      className="mx-auto"
                      style={{ height: "45px", objectFit: "contain" }} 
                    />
                  </td>
                  
                  {/* BAŞLIK SÜTUNU */}
                  <td className="p-2 border border-black text-center" style={{ width: "55%", border: "1px solid black", verticalAlign: "middle" }}>
                    <div className="font-bold text-center text-xs md:text-sm tracking-wide">
                      <p>{activeTemplate?.productName} PRIMING AND RIVETING QUALITY CONTROL FORM</p>
                      <p>{activeTemplate?.documentName}</p>
                    </div>
                  </td>
                  
                  {/* DOKÜMAN KONTROL BİLGİLERİ */}
                  <td className="p-0 border border-black text-xs" style={{ width: "25%", border: "1px solid black" }}>
                    <table className="w-full border-none">
                      <tbody>
                        <tr className="border-b border-black"><td className="p-1 border-r border-black font-semibold" style={{ width: "50%" }}>Dokuman No:</td><td className="p-1 font-mono font-bold">{activeTemplate?.documentNo}</td></tr>
                        <tr className="border-b border-black"><td className="p-1 border-r border-black font-semibold">Revizyon No:</td><td className="p-1">{activeTemplate?.revisionNo}</td></tr>
                        <tr className="border-b border-black"><td className="p-1 border-r border-black font-semibold">Revizyon Tarihi</td><td className="p-1">{activeTemplate?.revisionDate}</td></tr>
                        <tr><td className="p-1 border-r border-black font-semibold">Yayım Tarihi:</td><td className="p-1">{activeTemplate?.releaseDate}</td></tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </tbody>
            </table>

            {/* METADATA GRID TABLOSU */}
            <table className="print-metadata w-full border-collapse mb-4" style={{ border: "2px solid black" }}>
              <tbody>
                <tr>
                  <td className="p-1.5 border border-black bg-slate-50 font-bold" style={{ width: "15%", border: "1px solid black" }}>İş Emri No / Work Order No</td>
                  <td className="p-1.5 border border-black font-semibold" style={{ width: "35%", border: "1px solid black" }}>
                    <input 
                      type="text" 
                      value={activeForm.workOrderNo || ""} 
                      onChange={(e) => setActiveForm({...activeForm, workOrderNo: e.target.value})}
                      className="print-input-text font-mono font-bold w-full bg-transparent outline-none focus:bg-slate-50 no-print"
                    />
                    <span className="only-print hidden">{activeForm.workOrderNo}</span>
                  </td>
                  <td className="p-1.5 border border-black bg-slate-50 font-bold" style={{ width: "15%", border: "1px solid black" }}>Teknik Resim No / Tech. Draw. No:</td>
                  <td className="p-1.5 border border-black font-mono" style={{ width: "35%", border: "1px solid black" }}>{activeTemplate?.techDrawNo}</td>
                </tr>
                <tr>
                  <td className="p-1.5 border border-black bg-slate-50 font-bold" style={{ border: "1px solid black" }}>Makine Hattı / Machine Line</td>
                  <td className="p-1.5 border border-black font-semibold" style={{ border: "1px solid black" }}>{activeForm.machineName}</td>
                  <td className="p-1.5 border border-black bg-slate-50 font-bold" style={{ border: "1px solid black" }}>Tarih / Date</td>
                  <td className="p-1.5 border border-black font-mono font-bold" style={{ border: "1px solid black" }}>{activeForm.date}</td>
                </tr>
                <tr>
                  <td className="p-1.5 border border-black bg-slate-50 font-bold" style={{ border: "1px solid black" }}>Ürün Tanımı / Product</td>
                  <td className="p-1.5 border border-black font-semibold" style={{ border: "1px solid black" }}>
                    <input 
                      type="text" 
                      value={activeForm.productName || ""} 
                      onChange={(e) => setActiveForm({...activeForm, productName: e.target.value})}
                      className="print-input-text w-full bg-transparent outline-none focus:bg-slate-50 no-print"
                    />
                    <span className="only-print hidden">{activeForm.productName}</span>
                  </td>
                  <td className="p-1.5 border border-black bg-slate-50 font-bold" style={{ border: "1px solid black" }}>Markalama / Head Stamp</td>
                  <td className="p-1.5 border border-black font-semibold" style={{ border: "1px solid black" }}>
                    <input 
                      type="text" 
                      value={activeForm.headStamp || ""} 
                      onChange={(e) => setActiveForm({...activeForm, headStamp: e.target.value})}
                      className="print-input-text w-full bg-transparent outline-none focus:bg-slate-50 no-print"
                    />
                    <span className="only-print hidden">{activeForm.headStamp}</span>
                  </td>
                </tr>
              </tbody>
            </table>

            {/* VERİ TABLOSU */}
            <div className="overflow-x-auto max-w-full">
              <table className="print-table w-full border-collapse" style={{ border: "2px solid black" }}>
                <thead>
                  <tr className="bg-slate-100 font-bold text-center">
                    <th className="p-1 border border-black text-center" rowSpan={3} style={{ width: "6%" }}>Kontrol Saati</th>
                    
                    {/* DİNAMİK BAŞLIKLAR */}
                    {activeTemplate?.parameters.map((p: any) => {
                      if (p.type === "number_array") {
                        return (
                          <th key={p.key} className="p-1 border border-black text-center" colSpan={p.count || 1}>
                            {p.name}
                          </th>
                        );
                      } else if (p.type === "go_nogo") {
                        return (
                          <th key={p.key} className="p-1 border border-black text-center" colSpan={2}>
                            {p.name}
                          </th>
                        );
                      } else {
                        return (
                          <th key={p.key} className="p-1 border border-black text-center" rowSpan={3} style={{ width: p.key === "notes" ? "15%" : "8%" }}>
                            {p.name}
                          </th>
                        );
                      }
                    })}
                  </tr>
                  
                  {/* ALT BAŞLIKLAR (GO/NOGO VE NUMBER INDEXES) */}
                  <tr className="bg-slate-50 text-[9px] text-center">
                    {activeTemplate?.parameters.map((p: any) => {
                      if (p.type === "number_array") {
                        return Array.from({ length: p.count || 1 }).map((_, idx) => (
                          <th key={`${p.key}_idx_${idx}`} className="p-0.5 border border-black font-semibold" style={{ width: "3%" }}>{idx + 1}</th>
                        ));
                      } else if (p.type === "go_nogo") {
                        return (
                          <>
                            <th key={`${p.key}_go`} className="p-0.5 border border-black font-bold text-emerald-700 text-[10px]" style={{ width: "4%" }}>GO (✔)</th>
                            <th key={`${p.key}_nogo`} className="p-0.5 border border-black font-bold text-rose-700 text-[10px]" style={{ width: "4%" }}>NO GO (X)</th>
                          </>
                        );
                      }
                      return null;
                    })}
                  </tr>

                  {/* TOLERANS LİMİTLERİ (EĞER BİR number_array TİPİNDE LİMİT TANIMLIYSA) */}
                  <tr className="bg-slate-50 text-[9px] text-center">
                    {activeTemplate?.parameters.map((p: any) => {
                      if (p.type === "number_array") {
                        return (
                          <th key={`${p.key}_tolerance`} className="p-0.5 border border-black font-bold text-indigo-700 bg-indigo-50/30" colSpan={p.count || 1}>
                            Min {p.min || "—"} - Max {p.max || "—"}
                          </th>
                        );
                      }
                      return null;
                    })}
                  </tr>
                </thead>
                <tbody>
                  {hoursList.map((hour: string) => {
                    const rowData = activeForm.readings[hour] || {};
                    return (
                      <tr key={hour} className="hover:bg-slate-50/50 print:hover:bg-transparent">
                        <td className="p-1 border border-black text-center font-bold bg-slate-50/75 print:bg-transparent">{hour}</td>
                        
                        {activeTemplate?.parameters.map((p: any) => {
                          const val = rowData[p.key];

                          if (p.type === "text") {
                            return (
                              <td key={p.key} className="p-0.5 border border-black">
                                <input 
                                  type="text" 
                                  value={val || ""} 
                                  onChange={(e) => handleValueChange(hour, p.key, e.target.value)}
                                  className="print-input-text w-full text-center outline-none border-none bg-transparent"
                                />
                                <span className="only-print hidden">{val}</span>
                              </td>
                            );
                          }

                          if (p.type === "boolean") {
                            return (
                              <td key={p.key} className="p-0.5 border border-black text-center">
                                <button
                                  type="button"
                                  onClick={() => handleValueChange(hour, p.key, !val)}
                                  className={cn(
                                    "h-6 w-6 rounded border flex items-center justify-center mx-auto transition-all no-print",
                                    val ? "bg-emerald-100 border-emerald-400 text-emerald-700" : "border-slate-200"
                                  )}
                                >
                                  {val && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                                </button>
                                <span className="only-print hidden">{val ? "✔" : ""}</span>
                              </td>
                            );
                          }

                          if (p.type === "go_nogo") {
                            const isGo = val === "GO" || val === true; // backward compatibility
                            const isNoGo = val === "NOGO";
                            return (
                              <>
                                <td key={`${p.key}_go`} className="p-0.5 border border-black text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleValueChange(hour, p.key, isGo ? "" : "GO")}
                                    className={cn(
                                      "h-6 w-6 rounded border flex items-center justify-center mx-auto transition-all no-print",
                                      isGo ? "bg-emerald-100 border-emerald-400 text-emerald-700" : "border-slate-200"
                                    )}
                                  >
                                    {isGo && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                                  </button>
                                  <span className="only-print hidden">{isGo ? "✔" : ""}</span>
                                </td>
                                <td key={`${p.key}_nogo`} className="p-0.5 border border-black text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleValueChange(hour, p.key, isNoGo ? "" : "NOGO")}
                                    className={cn(
                                      "h-6 w-6 rounded border flex items-center justify-center mx-auto transition-all no-print",
                                      isNoGo ? "bg-rose-100 border-rose-400 text-rose-700" : "border-slate-200"
                                    )}
                                  >
                                    {isNoGo && <X className="h-3.5 w-3.5 stroke-[3]" />}
                                  </button>
                                  <span className="only-print hidden">{isNoGo && "✔"}</span>
                                </td>
                              </>
                            );
                          }

                          if (p.type === "number_array") {
                            const arr = Array.isArray(val) ? val : Array(p.count || 1).fill("");
                            const minVal = p.min ? parseFloat(p.min) : -Infinity;
                            const maxVal = p.max ? parseFloat(p.max) : Infinity;

                            return Array.from({ length: p.count || 1 }).map((_, idx) => {
                              const numStr = arr[idx];
                              const numVal = parseFloat(String(numStr).replace(',', '.'));
                              const isOutOfTolerance = !isNaN(numVal) && (numVal < minVal || numVal > maxVal);

                              return (
                                <td 
                                  key={`${p.key}_cell_${idx}`} 
                                  className={cn(
                                    "p-0 border border-black text-center",
                                    isOutOfTolerance && "bg-rose-100 text-rose-600 print:bg-rose-100"
                                  )}
                                >
                                  <input
                                    type="text"
                                    value={numStr || ""}
                                    onChange={(e) => handleValueChange(hour, p.key, e.target.value, { type: "number_array", index: idx })}
                                    className={cn(
                                      "print-input-text w-full text-center h-7 outline-none border-none bg-transparent font-mono text-[9px]",
                                      isOutOfTolerance && "font-bold"
                                    )}
                                    placeholder="-"
                                  />
                                  <span className="only-print hidden">{numStr}</span>
                                </td>
                              );
                            });
                          }
                          return null;
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* ALT BİLGİLENDİRME (NO-PRINT) */}
          <div className="flex justify-between items-center no-print border-t pt-4 text-slate-500 font-medium text-xs">
            <span className="flex items-center gap-1 text-rose-500"><AlertCircle className="h-4 w-4" /> Ölçümler tolerans limitleri dışına çıktığında kırmızı boyanarak uyarır.</span>
            <Button onClick={handleSaveForm} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold" disabled={isSaving}>
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
              Formu Kaydet
            </Button>
          </div>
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
              Operatörlerin veri girişi yapabileceği yeni bir kalite kontrol tablosu oluşturun.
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
              <Label className="text-indigo-600 font-bold">Kullanılacak Form Şablonu (Sütun Yapısı)</Label>
              <Select value={newFormTemplateId} onValueChange={setNewFormTemplateId}>
                <SelectTrigger className="bg-white"><SelectValue placeholder="Şablon Seçin" /></SelectTrigger>
                <SelectContent>
                  {formTemplates.map(t => (
                    <SelectItem key={t.id} value={t.id}>{t.documentNo} - {t.documentName}</SelectItem>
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
