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
  AlertCircle,
  Folder,
  ChevronRight,
  Search,
  History
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FrUrtFfd02 } from "@/components/qc-forms/fr-urt-ffd-02";
import { GenericQcForm } from "@/components/qc-forms/generic-qc-form";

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

  // Klasörleme Arayüzü State'leri
  const [currentFolder, setCurrentFolder] = React.useState<string | null>(null);
  const [excelTemplates, setExcelTemplates] = React.useState<string[]>([]);
  const [submissions, setSubmissions] = React.useState<any[]>([]);
  const [allSubmissions, setAllSubmissions] = React.useState<any[]>([]); // Klasör sayacı için tüm kayıtlar
  const [isListLoading, setIsListLoading] = React.useState<boolean>(true);
  const [searchQuery, setSearchQuery] = React.useState<string>("");

  // Aktif Form ve Excel Şablon Grid Verisi
  const [activeForm, setActiveForm] = React.useState<any | null>(null);
  const [formDefinitions, setFormDefinitions] = React.useState<any[]>([]);
  const [folders, setFolders] = React.useState<any[]>([]);
  const [sheetData, setSheetData] = React.useState<any | null>(null);
  const [isSheetLoading, setIsSheetLoading] = React.useState<boolean>(false);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);

  // Archive filters & tabs
  const [selectedTemplateForNewForm, setSelectedTemplateForNewForm] = React.useState<any | null>(null);
  const [activeTab, setActiveTab] = React.useState<"aktif" | "gecmis">("aktif");
  const [dateFilterDays, setDateFilterDays] = React.useState<number>(7);
  const [workOrderSearch, setWorkOrderSearch] = React.useState<string>("");
  const [isBatchPrintActive, setIsBatchPrintActive] = React.useState<boolean>(false);

  const activeDefinition = React.useMemo(() => {
    if (!activeForm) return null;
    const formType = activeForm.formType;
    return formDefinitions.find(d => d.id === formType || d.documentNo === formType || formType?.includes(d.id));
  }, [activeForm, formDefinitions]);

  // Yeni Form Diyaloğu State'leri
  const [isNewFormOpen, setIsNewFormOpen] = React.useState<boolean>(false);
  const [newFormDate, setNewFormDate] = React.useState<Date>(new Date());
  const [newFormShift, setNewFormShift] = React.useState<"Gündüz" | "Akşam" | "Gece">(() => {
    const hour = new Date().getHours();
    if (hour >= 8 && hour < 16) return "Gündüz";
    if (hour >= 16 && hour < 24) return "Akşam";
    return "Gece";
  });
  const [newFormMachineId, setNewFormMachineId] = React.useState<string>("");
  const [newFormWorkOrderNo, setNewFormWorkOrderNo] = React.useState<string>("");
  const [newFormProduct, setNewFormProduct] = React.useState<string>("0,223 REM");
  const [newFormHeadStamp, setNewFormHeadStamp] = React.useState<string>("");

  React.useEffect(() => {
    fetchMachines();
    fetchWorkOrders();
    loadExcelTemplates();
    loadAllSubmissions();
    
    // Fetch digital definitions & folders
    const fetchDefinitionsAndFolders = async () => {
      try {
        const [defSnap, folderSnap] = await Promise.all([
          getDocs(collection(db, "qcFormDefinitions")),
          getDocs(collection(db, "qcFormFolders"))
        ]);
        
        const defList = defSnap.docs.map(doc => doc.data());
        setFormDefinitions(defList);

        let folderList: any[] = folderSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        // Add a default "genel" folder if not exists
        if (!folderList.some(f => f.id === "genel")) {
          folderList.push({ id: "genel", name: "Genel Şablonlar" });
        }
        setFolders(folderList);
      } catch (err) {
        console.error("Definitions/folders load error:", err);
      }
    };
    fetchDefinitionsAndFolders();
  }, [fetchMachines, fetchWorkOrders]);

  // Klasör değiştiğinde altındaki kayıtları filtrele veya yükle
  React.useEffect(() => {
    if (currentFolder) {
      loadSubmissionsForFolder(currentFolder);
    }
  }, [currentFolder]);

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
    }
  }, [newFormMachineId, machines, workOrders]);

  const loadExcelTemplates = async () => {
    try {
      const res = await fetch('/api/list-qc-templates');
      const data = await res.json();
      setExcelTemplates(data.files || []);
    } catch (e) {
      console.error("Şablon listesi yüklenemedi:", e);
    }
  };

  // Tüm kayıtları önbelleğe yükle (klasör içindeki dosya sayılarını göstermek için)
  const loadAllSubmissions = async () => {
    try {
      const q = query(collection(db, "qcFormSubmissions"));
      const qSnap = await getDocs(q);
      const list = qSnap.docs.map(doc => doc.data());
      setAllSubmissions(list);
    } catch (e) {
      console.error("Özet sayaç verileri çekilemedi:", e);
    }
  };

  // Seçilen klasör (Excel Şablon Tipi) altındaki tüm kayıtları getir
  const loadSubmissionsForFolder = async (folderName: string) => {
    setIsListLoading(true);
    try {
      const q = query(collection(db, "qcFormSubmissions"), where("formType", "==", folderName));
      const qSnap = await getDocs(q);
      const list = qSnap.docs.map(doc => doc.data());
      // En son güncellenen en üstte olacak şekilde sıralayalım
      list.sort((a: any, b: any) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      setSubmissions(list);
    } catch (error) {
      console.error("Klasör kayıtları yüklenirken hata:", error);
    } finally {
      setIsListLoading(false);
    }
  };

  const fetchExcelSheetStructure = async () => {
    if (!activeForm) return;
    setIsSheetLoading(true);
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
    if (!newFormMachineId || !currentFolder) {
      toast({
        title: "Hata",
        description: "Lütfen Makine seçiniz.",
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

      // Başlangıç üst bilgilerini (Metadata) doldurma
      const defaultValues: Record<string, any> = {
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
        formType: selectedTemplateForNewForm ? selectedTemplateForNewForm.id : (currentFolder || ""),
        status: "Açık",
        values: defaultValues,
        readings: {},
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.name || ""
      };

      await setDoc(docRef, newSubmission);
      toast({
        title: "Başarılı",
        description: "Kalite kontrol formu başarıyla başlatıldı."
      });
      
      setActiveForm(newSubmission);
      setIsNewFormOpen(false);
      
      if (currentFolder) {
        loadSubmissionsForFolder(currentFolder);
        loadAllSubmissions();
      }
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
    setActiveForm((prev: any) => ({
      ...prev,
      values: {
        ...prev.values,
        [address]: value
      }
    }));
  };

  const handleTemplateValueChange = (hour: string, paramKey: string, value: any) => {
    if (!activeForm) return;

    setActiveForm((prev: any) => {
      const updatedReadings = { ...prev.readings };
      const currentReading = { ...updatedReadings[hour] || {} };

      if (activeDefinition) {
        currentReading[paramKey] = value;
        updatedReadings[hour] = currentReading;
        return {
          ...prev,
          readings: updatedReadings
        };
      }

      if (paramKey === "depths") {
        const { index, val } = value;
        const newDepths = [...(currentReading.depths || Array(12).fill(""))];
        newDepths[index] = val;
        currentReading.depths = newDepths;
      } else {
        currentReading[paramKey] = value;
        if (paramKey === "caseGaugeGo" && value) currentReading.caseGaugeNoGo = false;
        if (paramKey === "caseGaugeNoGo" && value) currentReading.caseGaugeGo = false;
        if (paramKey === "primerGaugeGo" && value) currentReading.primerGaugeNoGo = false;
        if (paramKey === "primerGaugeNoGo" && value) currentReading.primerGaugeGo = false;
      }

      updatedReadings[hour] = currentReading;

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
        const rowNum = hourIndex + 12;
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
          const colLetter = String.fromCharCode(72 + index);
          updatedValues[`${colLetter}${rowNum}`] = val;
        }
        
        if (paramKey === "cameraControl") updatedValues[`T${rowNum}`] = value ? "✔" : "";
        if (paramKey === "visualControl") updatedValues[`U${rowNum}`] = value ? "✔" : "";
        if (paramKey === "notes") updatedValues[`V${rowNum}`] = value;
      }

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
      if (currentFolder) {
        loadSubmissionsForFolder(currentFolder);
        loadAllSubmissions();
      }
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

  const isFormClosed = (sub: any) => {
    if (sub.status === "Kapalı") return true;
    try {
      const parts = sub.date.split(".");
      if (parts.length === 3) {
        const day = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const year = parseInt(parts[2], 10);
        
        let endTime = new Date(year, month, day);
        if (sub.shift === "Gündüz") {
          endTime.setHours(16, 0, 0);
        } else if (sub.shift === "Akşam") {
          endTime.setDate(endTime.getDate() + 1);
          endTime.setHours(0, 0, 0);
        } else if (sub.shift === "Gece") {
          endTime.setHours(8, 0, 0);
        }
        
        if (new Date() > endTime) {
          return true; // Auto-closed
        }
      }
    } catch (err) {
      console.error(err);
    }
    return false;
  };

  const handleCloseForm = async (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    if (!window.confirm("Bu kalite kontrol formunu kapatmak (arşivlemek) istediğinize emin misiniz? Kapatılan formlar 'Geçmiş Formlar' sekmesine taşınır.")) return;
    try {
      const docRef = doc(db, "qcFormSubmissions", id);
      await setDoc(docRef, { status: "Kapalı" }, { merge: true });
      toast({
        title: "Başarılı",
        description: "Form başarıyla kapatıldı ve arşive kaldırıldı."
      });
      loadAllSubmissions();
    } catch (err: any) {
      console.error("Form kapatma hatası:", err);
      toast({
        title: "Hata",
        description: "Form kapatılamadı: " + err.message,
        variant: "destructive"
      });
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
        if (currentFolder) {
          loadSubmissionsForFolder(currentFolder);
          loadAllSubmissions();
        }
      } catch (e) {
        console.error("Silme hatası:", e);
      }
    }
  };

  const handleExportExcel = async () => {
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

  // Klasör kartlarının arama filtresi
  const filteredTemplates = React.useMemo(() => {
    return excelTemplates.filter(filename => 
      filename.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [excelTemplates, searchQuery]);

  // Klasör başına kaç adet doldurulmuş form olduğunu sayan helper
  const getSubmissionCount = (templateName: string) => {
    return allSubmissions.filter(sub => sub.formType === templateName).length;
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
        }
        @page {
          size: landscape;
          margin: 0;
        }
      `}</style>

      {/* VERİ GİRİŞİ ETKİN DEĞİLKEN DOSYA YÖNETİCİSİ GÖSTERİMİ */}
      {!activeForm && (
        <div className="space-y-6">
          
          {/* A. BREADCRUMBS VE ARAMA ÇUBUĞU */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-4 border rounded-lg shadow-sm dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
              <span 
                className="hover:text-indigo-600 cursor-pointer transition-colors"
                onClick={() => setCurrentFolder(null)}
              >
                Kalite Kontrol Form Arşivi
              </span>
              {currentFolder && (
                <>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                  <span className="text-indigo-600 truncate max-w-[250px]">
                    {folders.find(f => f.id === currentFolder)?.name || currentFolder}
                  </span>
                </>
              )}
            </div>

            {/* Arama Kutusu (Sadece klasör listesindeyken görünür) */}
            {!currentFolder && (
              <div className="relative w-full sm:w-[250px]">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input 
                  type="text" 
                  placeholder="Klasörlerde ara..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 text-xs bg-white dark:bg-slate-950"
                />
              </div>
            )}

            {/* Klasörün içindeyken "Geri Dön" Butonu */}
            {currentFolder && (
              <Button 
                onClick={() => setCurrentFolder(null)} 
                variant="outline" 
                size="sm"
                className="text-xs border-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5 mr-1.5" /> Klasör Listesi
              </Button>
            )}
          </div>

          {/* B. LEVEL 1: DİNAMİK KLASÖRLER LİSTESİ */}
          {!currentFolder ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {folders
                .filter(f => f.name.toLowerCase().includes(searchQuery.toLowerCase()))
                .map((f) => {
                  // Bu klasörün altındaki şablonları bul
                  const templatesInFolder = formDefinitions.filter(t => (t.folderId || "genel") === f.id);
                  // Bu şablonlarla kaydedilmiş kayıtları say
                  const count = allSubmissions.filter(sub => templatesInFolder.some(t => t.id === sub.formType)).length;

                  return (
                    <Card 
                      key={f.id}
                      onClick={() => setCurrentFolder(f.id)}
                      className="group border border-slate-200 hover:border-indigo-400 hover:shadow-md cursor-pointer transition-all bg-white dark:bg-slate-900 overflow-hidden"
                    >
                      <CardContent className="p-4 flex items-start gap-3">
                        <div className="p-3 bg-amber-50 text-amber-500 rounded-lg group-hover:bg-amber-100 transition-colors dark:bg-amber-950/40 dark:text-amber-400">
                          <Folder className="h-6 w-6 stroke-[2] fill-amber-100 dark:fill-amber-950/20" />
                        </div>
                        <div className="space-y-1 overflow-hidden flex-1">
                          <p className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate mt-1" title={f.name}>
                            {f.name}
                          </p>
                          <p className="text-[10px] text-slate-400 flex items-center gap-1 font-semibold">
                            <History className="h-3 w-3" /> {count} adet arşivlenmiş kayıt
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
            </div>
          ) : (
            // C. LEVEL 2: KLASÖR İÇİNDEKİ ŞABLONLAR VE FORMLAR LİSTESİ
            <div className="space-y-6">
              {/* C1. BU KLASÖRE AİT DİJİTAL ŞABLONLAR (YENİ FORM BAŞLATMA ALANI) */}
              <div className="bg-white p-4 border rounded-lg shadow-sm dark:bg-slate-900 space-y-3">
                <span className="font-bold text-xs text-slate-800 dark:text-slate-200 block border-b pb-1.5">
                  📝 Bu Klasördeki Şablonlar (Yeni Form Girişi Başlat)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {formDefinitions
                    .filter(t => (t.folderId || "genel") === currentFolder)
                    .map((t) => (
                      <div 
                        key={t.id} 
                        className="p-2.5 border rounded-lg bg-slate-50/50 hover:bg-indigo-50/20 hover:border-indigo-200 transition-all flex flex-col justify-between"
                      >
                        <div className="space-y-1">
                          <Badge variant="outline" className="font-mono text-[8px] font-bold text-indigo-600 border-indigo-200 bg-indigo-50/30 px-1 py-0 h-4">
                            {t.documentNo}
                          </Badge>
                          {/* Adının hepsi tam okunsun, line-clamp veya truncate olmasın */}
                          <div className="font-bold text-xs text-slate-800 dark:text-slate-200 leading-tight">
                            {t.documentName}
                          </div>
                          <div className="text-[9px] text-slate-400">Ürün: {t.productName}</div>
                        </div>
                        <Button 
                          onClick={() => {
                            setSelectedTemplateForNewForm(t);
                            setNewFormProduct(t.productName || "");
                            setNewFormHeadStamp(t.techDrawNo || "");
                            setNewFormWorkOrderNo("");
                            setIsNewFormOpen(true);
                          }}
                          size="sm"
                          className="mt-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-[10px] h-6.5 w-full py-0.5"
                        >
                          <PlusCircle className="h-3 w-3 mr-1" /> Form Başlat
                        </Button>
                      </div>
                    ))}
                  {formDefinitions.filter(t => (t.folderId || "genel") === currentFolder).length === 0 && (
                    <span className="text-[10px] text-muted-foreground italic col-span-full">Bu klasöre tanımlanmış şablon bulunmuyor.</span>
                  )}
                </div>
              </div>

              {/* C2. ARŞİVLENMİŞ DOLDURULMUŞ FORMLAR LİSTESİ (SEKMELİ & FİLTRELİ) */}
              <Card className="border-slate-200 bg-white shadow-sm dark:bg-slate-900">
                <CardHeader className="pb-3 border-b flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-slate-50/50">
                  <div className="space-y-0.5">
                    <CardTitle className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                      <History className="h-4 w-4 text-indigo-500" />
                      Arşiv Kayıtları (Kalite Kontrol Form Girişleri)
                    </CardTitle>
                    <CardDescription className="text-[10px]">
                      Bu klasördeki şablonlar kullanılarak kaydedilmiş formların listesidir.
                    </CardDescription>
                  </div>

                  {/* FİLTRE VE İNDİRME AKSİYONLARI */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* İş Emri Arama Kutusu */}
                    <div className="relative">
                      <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                      <Input
                        type="text"
                        placeholder="İş Emri No Ara..."
                        value={workOrderSearch}
                        onChange={(e) => setWorkOrderSearch(e.target.value)}
                        className="pl-8 h-7 text-[10px] w-32 bg-white"
                      />
                    </div>

                    {/* Tarih Aralığı Filtresi (Son 1 hafta varsayılan) */}
                    <Select value={String(dateFilterDays)} onValueChange={(val) => setDateFilterDays(Number(val))}>
                      <SelectTrigger className="h-7 text-[10px] bg-white w-32">
                        <SelectValue placeholder="Tarih Sınırı" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="7" className="text-[10px]">🗓️ Son 7 Gün (1 Hafta)</SelectItem>
                        <SelectItem value="15" className="text-[10px]">🗓️ Son 15 Gün</SelectItem>
                        <SelectItem value="30" className="text-[10px]">🗓️ Son 30 Gün</SelectItem>
                        <SelectItem value="999" className="text-[10px]">🌐 Tüm Zamanlar</SelectItem>
                      </SelectContent>
                    </Select>

                    {/* Toplu PDF İndirme / Yazdırma Butonu */}
                    <Button
                      onClick={() => {
                        setIsBatchPrintActive(true);
                        setTimeout(() => {
                          window.print();
                          setIsBatchPrintActive(false);
                        }, 500);
                      }}
                      variant="outline"
                      size="sm"
                      className="h-7 text-[10px] border-indigo-200 text-indigo-600 hover:bg-indigo-50 font-semibold"
                    >
                      <Printer className="h-3.5 w-3.5 mr-1" /> Toplu PDF Yazdır
                    </Button>
                  </div>
                </CardHeader>

                {/* AKTİF / GEÇMİŞ FORMLAR SEKMELERİ */}
                <div className="border-b px-4 py-2 bg-slate-50/20 flex gap-2">
                  <button
                    onClick={() => setActiveTab("aktif")}
                    className={cn(
                      "px-3 py-1.5 text-xs font-bold rounded-md transition-all",
                      activeTab === "aktif" 
                        ? "bg-indigo-600 text-white shadow-sm" 
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    )}
                  >
                    Aktif Formlar (Açık)
                  </button>
                  <button
                    onClick={() => setActiveTab("gecmis")}
                    className={cn(
                      "px-3 py-1.5 text-xs font-bold rounded-md transition-all",
                      activeTab === "gecmis" 
                        ? "bg-indigo-600 text-white shadow-sm" 
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    )}
                  >
                    Geçmiş Formlar (Arşivlenmiş / Kapalı)
                  </button>
                </div>

                <CardContent className="pt-2">
                  <Table>
                    <TableHeader className="bg-slate-50 dark:bg-slate-800">
                      <TableRow>
                        <TableHead>Tarih</TableHead>
                        <TableHead>Vardiya</TableHead>
                        <TableHead>Makine Hattı</TableHead>
                        <TableHead>İş Emri No</TableHead>
                        <TableHead>Ürün Tanımı</TableHead>
                        <TableHead>Dolduran Operatör</TableHead>
                        <TableHead>Durum</TableHead>
                        <TableHead className="text-right">İşlem</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allSubmissions
                        .filter(sub => {
                          // 1. Klasör şablon eşleşmesi
                          const templatesInFolder = formDefinitions.filter(t => (t.folderId || "genel") === currentFolder);
                          if (!templatesInFolder.some(t => t.id === sub.formType)) return false;

                          // 2. İş Emri Arama Filtresi
                          if (workOrderSearch && !sub.workOrderNo?.toLowerCase()?.includes(workOrderSearch.toLowerCase())) {
                            return false;
                          }

                          // 3. Tarih Filtresi (Son N gün)
                          if (dateFilterDays !== 999) {
                            try {
                              const parts = sub.date.split(".");
                              if (parts.length === 3) {
                                const subDate = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
                                const limitDate = new Date();
                                limitDate.setDate(limitDate.getDate() - dateFilterDays);
                                if (subDate < limitDate) return false;
                              }
                            } catch (e) {
                              return false;
                            }
                          }

                          // 4. Aktif / Geçmiş Sekme Filtresi
                          const closed = isFormClosed(sub);
                          if (activeTab === "aktif") return !closed;
                          if (activeTab === "gecmis") return closed;

                          return true;
                        })
                        .map((sub) => {
                          const closed = isFormClosed(sub);
                          return (
                            <TableRow 
                              key={sub.id} 
                              onClick={() => setActiveForm(sub)}
                              className="cursor-pointer hover:bg-slate-50/70 transition-colors"
                            >
                              <TableCell className="font-bold text-slate-800 dark:text-slate-200">{sub.date}</TableCell>
                              <TableCell>
                                <Badge variant="secondary" className={cn(
                                  sub.shift === "Gündüz" ? "bg-amber-50 text-amber-700 border-amber-200" : 
                                  sub.shift === "Akşam" ? "bg-indigo-50 text-indigo-700 border-indigo-200" : 
                                  "bg-blue-50 text-blue-700 border-blue-200",
                                  "border text-[10px]"
                                )}>
                                  {sub.shift}
                                </Badge>
                              </TableCell>
                              <TableCell className="font-bold text-indigo-600 dark:text-indigo-400">{sub.machineName}</TableCell>
                              <TableCell className="font-mono text-xs">{sub.workOrderNo || "—"}</TableCell>
                              <TableCell className="font-semibold">{sub.productName}</TableCell>
                              <TableCell className="text-slate-500 font-medium text-xs">
                                {sub.updatedBy} ({format(new Date(sub.updatedAt), "HH:mm")})
                              </TableCell>
                              <TableCell>
                                <Badge className={cn(
                                  closed 
                                    ? "bg-slate-100 text-slate-600 border-slate-200" 
                                    : "bg-emerald-50 text-emerald-700 border-emerald-200 animate-pulse",
                                  "border text-[9px] font-semibold"
                                )}>
                                  {closed ? "Kapalı (Arşiv)" : "Açık (Aktif)"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                                  {/* Manuel Kapat Butonu (Sadece aktif formlarda çıkar) */}
                                  {!closed && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={(e) => handleCloseForm(sub.id, e)}
                                      className="h-7 text-[10px] text-amber-600 border-amber-200 hover:bg-amber-50 font-semibold px-2"
                                      title="Formu Kapat (Arşive Kaldır)"
                                    >
                                      Kapat
                                    </Button>
                                  )}
                                  
                                  <Button 
                                    size="icon" 
                                    variant="ghost" 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveForm(sub);
                                      setTimeout(() => window.print(), 500);
                                    }}
                                    className="h-7 w-7 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50"
                                    title="PDF Olarak İndir/Yazdır"
                                  >
                                    <Printer className="h-3.5 w-3.5" />
                                  </Button>

                                  <Button 
                                    size="icon" 
                                    variant="ghost" 
                                    onClick={(e) => handleDeleteSubmission(sub.id, e)}
                                    className="h-7 w-7 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                                    title="Sil"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      {allSubmissions.filter(sub => {
                        const templatesInFolder = formDefinitions.filter(t => (t.folderId || "genel") === currentFolder);
                        if (!templatesInFolder.some(t => t.id === sub.formType)) return false;
                        if (workOrderSearch && !sub.workOrderNo?.toLowerCase()?.includes(workOrderSearch.toLowerCase())) return false;
                        
                        const closed = isFormClosed(sub);
                        if (activeTab === "aktif") return !closed;
                        if (activeTab === "gecmis") return closed;
                        return true;
                      }).length === 0 && (
                        <TableRow>
                          <TableCell colSpan={8} className="py-12 text-center text-slate-400 text-[11px]">
                            Seçilen filtrelere uygun kalite kontrol form kaydı bulunamadı.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* VERİ GİRİŞİ ETKİNKEN FORM EDIT PANELI */}
      {activeForm && (
        <div className="space-y-6 print-area">
          <div className="flex justify-between items-center no-print">
            <Button onClick={() => setActiveForm(null)} variant="outline" className="border-slate-200 text-xs font-semibold">
              <ArrowLeft className="mr-2 h-4 w-4" /> Arşive Geri Dön
            </Button>
            <div className="flex gap-2">
              <Button onClick={handleSaveForm} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs" disabled={isSaving}>
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                Kaydet
              </Button>
              <Button onClick={handleExportExcel} variant="outline" className="border-indigo-200 text-indigo-600 hover:bg-indigo-50 text-xs font-semibold">
                <FileSpreadsheet className="h-4 w-4 mr-2" /> Excel İndir
              </Button>
              <Button onClick={handlePrint} variant="outline" className="border-slate-200 text-xs font-semibold">
                <Printer className="h-4 w-4 mr-2" /> Yazdır
              </Button>
            </div>
          </div>

          {/* DİNAMİK FORM RENDER ALANI */}
          {isSheetLoading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
              <span className="text-sm font-medium text-slate-500">Form yükleniyor...</span>
            </div>
          ) : activeDefinition ? (
            <GenericQcForm activeForm={activeForm} definition={activeDefinition} onChange={handleTemplateValueChange} />
          ) : isCustomFrUrtFfd02 ? (
            <FrUrtFfd02 activeForm={activeForm} onChange={handleTemplateValueChange} />
          ) : sheetData ? (
            // fallback Jenerik Excel Grid Arayüzü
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
              <PlusCircle className="h-5 w-5" /> Yeni Rapor Formu Başlat
            </DialogTitle>
            <DialogDescription>
              Aşağıdaki detayları doldurarak yeni ölçüm kayıt dosyasını oluşturun.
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
                    <SelectItem value="Gündüz">Gündüz (08:00 - 16:00)</SelectItem>
                    <SelectItem value="Akşam">Akşam (16:00 - 24:00)</SelectItem>
                    <SelectItem value="Gece">Gece (24:00 - 08:00)</SelectItem>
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
              <Label className="text-slate-400">Seçilen Kalite Şablonu</Label>
              <div className="p-2 border rounded bg-slate-50 text-[11px] font-mono text-slate-700 select-none font-bold">
                {selectedTemplateForNewForm 
                  ? `[${selectedTemplateForNewForm.documentNo}] - ${selectedTemplateForNewForm.documentName}` 
                  : "Varsayılan Klasör Şablonu"}
              </div>
            </div>
          </div>

          <DialogFooter className="border-t pt-4">
            <Button variant="outline" onClick={() => setIsNewFormOpen(false)}>İptal</Button>
            <Button onClick={handleCreateNewForm} className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">Dosyayı Oluştur</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* TOPLU YAZDIRMA (BATCH PRINT) GÖRÜNÜMÜ - SADECE BASKIDA GÖZÜKÜR */}
      {isBatchPrintActive && (
        <div className="fixed inset-0 bg-white z-[9999] overflow-y-auto print:block hidden">
          {allSubmissions
            .filter(sub => {
              const templatesInFolder = formDefinitions.filter(t => (t.folderId || "genel") === currentFolder);
              if (!templatesInFolder.some(t => t.id === sub.formType)) return false;
              if (workOrderSearch && !sub.workOrderNo?.toLowerCase()?.includes(workOrderSearch.toLowerCase())) return false;
              if (dateFilterDays !== 999) {
                try {
                  const parts = sub.date.split(".");
                  if (parts.length === 3) {
                    const subDate = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
                    const limitDate = new Date();
                    limitDate.setDate(limitDate.getDate() - dateFilterDays);
                    if (subDate < limitDate) return false;
                  }
                } catch (e) { return false; }
              }
              const closed = isFormClosed(sub);
              if (activeTab === "aktif") return !closed;
              if (activeTab === "gecmis") return closed;
              return true;
            })
            .map((sub, idx, arr) => {
              const def = formDefinitions.find(d => d.id === sub.formType);
              if (!def) return null;
              return (
                <div key={sub.id} style={{ pageBreakAfter: idx === arr.length - 1 ? "auto" : "always" }} className="mb-8 print:mb-0">
                  <GenericQcForm 
                    activeForm={sub} 
                    definition={def} 
                    onChange={() => {}} // No-op
                  />
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}
