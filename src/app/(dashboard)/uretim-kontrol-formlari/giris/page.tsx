"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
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
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import { db } from "@/lib/firebase/config";
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc, updateDoc, query, where, limit, orderBy } from "firebase/firestore";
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
  FolderPlus,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  Search,
  History,
  MoreVertical,
  Edit3,
  MoveRight,
  X,
  CheckCircle2,
  Clock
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

const isFormClosed = (sub: any) => {
  if (sub.status === "Kapalı") return true;
  try {
    const parts = sub.date.split(".");
    if (parts.length === 3) {
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      let endTime = new Date(year, month, day);
      if (sub.shift === "Gündüz") endTime.setHours(16, 0, 0);
      else if (sub.shift === "Akşam") { endTime.setDate(endTime.getDate() + 1); endTime.setHours(0, 0, 0); }
      else if (sub.shift === "Gece") endTime.setHours(8, 0, 0);
      if (new Date() > endTime) return true;
    }
  } catch (err) { console.error(err); }
  return false;
};

export default function KaliteFormGirisiPage() {
  const {
    currentUser,
    machines,
    workOrders,
    fetchMachines,
    fetchWorkOrders,
    dataLoaded,
    hasPermission
  } = useStore();
  const { toast } = useToast();
  const router = useRouter();

  React.useEffect(() => {
    if (dataLoaded && !hasPermission('view_quality_control')) {
      toast({
        title: "Yetkisiz Erişim",
        description: "Üretim Kontrol Formları sayfasını görüntüleme yetkiniz bulunmamaktadır.",
        variant: "destructive"
      });
      router.replace("/dashboard");
    }
  }, [dataLoaded, hasPermission, router, toast]);

  // --- STATE ---
  const [formDefinitions, setFormDefinitions] = React.useState<any[]>([]);
  const [definitionFolders, setDefinitionFolders] = React.useState<any[]>([]);
  const [submissions, setSubmissions] = React.useState<any[]>([]);
  const [isSubmissionsLoading, setIsSubmissionsLoading] = React.useState(false);
  const [folderSearchQuery, setFolderSearchQuery] = React.useState("");

  // Arşiv Klasör Sistemi
  const [archiveFolders, setArchiveFolders] = React.useState<any[]>([]);
  const [selectedArchiveFolder, setSelectedArchiveFolder] = React.useState<string | null>(null);
  const [isCreateFolderOpen, setIsCreateFolderOpen] = React.useState(false);
  const [newFolderName, setNewFolderName] = React.useState("");
  const [editingFolderId, setEditingFolderId] = React.useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = React.useState("");
  const [folderContextMenu, setFolderContextMenu] = React.useState<string | null>(null);

  // Form taşıma
  const [moveFormId, setMoveFormId] = React.useState<string | null>(null);
  const [moveDialogOpen, setMoveDialogOpen] = React.useState(false);
  const [moveTargetFolder, setMoveTargetFolder] = React.useState("");

  // Form düzenleme
  const [activeForm, setActiveForm] = React.useState<any | null>(null);
  const [sheetData, setSheetData] = React.useState<any | null>(null);
  const [isSheetLoading, setIsSheetLoading] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [pendingPrint, setPendingPrint] = React.useState(false);

  // Yeni form oluşturma
  const [selectedTemplate, setSelectedTemplate] = React.useState<any | null>(null);
  const [isNewFormOpen, setIsNewFormOpen] = React.useState(false);
  const [newFormDate, setNewFormDate] = React.useState<Date>(new Date());
  const [newFormShift, setNewFormShift] = React.useState<"Gündüz" | "Akşam" | "Gece">(() => {
    const hour = new Date().getHours();
    if (hour >= 8 && hour < 16) return "Gündüz";
    if (hour >= 16 && hour < 24) return "Akşam";
    return "Gece";
  });
  const [newFormMachineId, setNewFormMachineId] = React.useState("");
  const [newFormWorkOrderNo, setNewFormWorkOrderNo] = React.useState("");
  const [newFormProduct, setNewFormProduct] = React.useState("0,223 REM");
  const [newFormHeadStamp, setNewFormHeadStamp] = React.useState("");

  // Arama ve filtreler
  const [searchQuery, setSearchQuery] = React.useState("");
  const [activeTab, setActiveTab] = React.useState<"aktif" | "gecmis">("aktif");

  // Batch print
  const [isBatchPrintActive, setIsBatchPrintActive] = React.useState(false);

  // --- DERIVED ---
  const activeDefinition = React.useMemo(() => {
    if (!activeForm) return null;
    const formType = activeForm.formType;
    return formDefinitions.find(d => d.id === formType)
      || formDefinitions.find(d => d.documentNo === formType)
      || formDefinitions.find(d => formType?.startsWith(`${d.id}-`));
  }, [activeForm, formDefinitions]);

  const authorizedMachines = React.useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'Admin' || currentUser.role === 'Yönetici') return machines;
    return machines.filter(m => currentUser.assignedMachines?.includes(m.id));
  }, [currentUser, machines]);

  // Arşiv klasörüne göre filtrelenen formlar
  const filteredSubmissions = React.useMemo(() => {
    let subs = submissions;

    // Arşiv klasörü seçilmişse ona göre filtrele
    if (selectedArchiveFolder) {
      if (selectedArchiveFolder === "__unassigned__") {
        subs = subs.filter(s => !s.archiveFolderId);
      } else {
        subs = subs.filter(s => s.archiveFolderId === selectedArchiveFolder);
      }
    }

    // Arama filtresi
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      subs = subs.filter(s =>
        s.workOrderNo?.toLowerCase()?.includes(q) ||
        s.machineName?.toLowerCase()?.includes(q) ||
        s.productName?.toLowerCase()?.includes(q) ||
        s.date?.toLowerCase()?.includes(q)
      );
    }

    // Aktif/Geçmiş sekme filtresi
    subs = subs.filter(s => {
      const closed = isFormClosed(s);
      if (activeTab === "aktif") return !closed;
      return closed;
    });

    // Son güncellenen en üstte
    subs.sort((a: any, b: any) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    return subs;
  }, [submissions, selectedArchiveFolder, searchQuery, activeTab]);

  // --- EFFECTS ---
  React.useEffect(() => {
    fetchMachines();
    fetchWorkOrders();
    loadAllData();
  }, [fetchMachines, fetchWorkOrders]);

  React.useEffect(() => {
    loadSubmissions(selectedArchiveFolder);
  }, [selectedArchiveFolder]);

  React.useEffect(() => {
    if (activeForm?.id) {
      fetchExcelSheetStructure();
    } else if (!activeForm) {
      setSheetData(null);
    }
  }, [activeForm?.id, activeForm?.shift]);

  React.useEffect(() => {
    if (!pendingPrint || !activeForm || isSheetLoading) return;
    const timer = window.setTimeout(() => {
      window.print();
      setPendingPrint(false);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [pendingPrint, activeForm, isSheetLoading]);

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

  // --- DATA LOADING ---
  const loadAllData = async () => {
    try {
      const [defSnap, folderSnap, archFolderSnap] = await Promise.all([
        getDocs(collection(db, "qcFormDefinitions")),
        getDocs(collection(db, "qcFormFolders")),
        getDocs(collection(db, "qcArchiveFolders"))
      ]);

      setFormDefinitions(defSnap.docs.map(d => d.data()));

      let fList: any[] = folderSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (!fList.some(f => f.id === "genel")) {
        fList.push({ id: "genel", name: "Genel Şablonlar" });
      }
      setDefinitionFolders(fList);

      setArchiveFolders(archFolderSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      // Listenin de güncellenmesini tetikle
      loadSubmissions(selectedArchiveFolder);
    } catch (err) {
      console.error("Veri yükleme hatası:", err);
    }
  };

  const loadSubmissions = async (folderId: string | null) => {
    setIsSubmissionsLoading(true);
    try {
      let q;
      if (folderId === "__unassigned__") {
        q = query(
          collection(db, "qcFormSubmissions"),
          where("archiveFolderId", "==", ""),
          orderBy("updatedAt", "desc"),
          limit(100)
        );
      } else if (folderId) {
        q = query(
          collection(db, "qcFormSubmissions"),
          where("archiveFolderId", "==", folderId),
          orderBy("updatedAt", "desc")
        );
      } else {
        q = query(
          collection(db, "qcFormSubmissions"),
          orderBy("updatedAt", "desc"),
          limit(100)
        );
      }

      const qSnap = await getDocs(q);
      const subList = qSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      setSubmissions(subList);
    } catch (err) {
      console.error("Form yükleme hatası:", err);
    } finally {
      setIsSubmissionsLoading(false);
    }
  };

  const fetchExcelSheetStructure = async () => {
    if (!activeForm) return;
    setIsSheetLoading(true);
    const sheetIndex = activeForm.shift === "Gece" ? 1 : 0;
    try {
      const res = await fetch(`/api/parse-qc-excel-template?filename=${encodeURIComponent(activeForm.formType)}&sheetIndex=${sheetIndex}`);
      if (!res.ok) throw new Error("Şablon çözümlenemedi");
      setSheetData(await res.json());
    } catch (e: any) {
      console.error("Hata:", e);
    } finally {
      setIsSheetLoading(false);
    }
  };

  // --- ARŞİV KLASÖR İŞLEMLERİ ---
  const handleCreateArchiveFolder = async () => {
    if (!hasPermission('qc_create_folder')) {
      toast({
        title: "Yetkisiz İşlem",
        description: "Klasör oluşturma yetkiniz bulunmamaktadır.",
        variant: "destructive"
      });
      return;
    }
    if (!newFolderName.trim()) return;
    try {
      const id = `af_${Date.now()}`;
      await setDoc(doc(db, "qcArchiveFolders", id), {
        id,
        name: newFolderName.trim(),
        createdAt: new Date().toISOString(),
        createdBy: currentUser?.name || ""
      });
      toast({ title: "Başarılı", description: `"${newFolderName.trim()}" klasörü oluşturuldu.` });
      setNewFolderName("");
      setIsCreateFolderOpen(false);
      loadAllData();
    } catch (err: any) {
      toast({ title: "Hata", description: err.message, variant: "destructive" });
    }
  };

  const handleRenameArchiveFolder = async (id: string) => {
    if (!hasPermission('qc_create_folder')) {
      toast({
        title: "Yetkisiz İşlem",
        description: "Klasör düzenleme yetkiniz bulunmamaktadır.",
        variant: "destructive"
      });
      return;
    }
    if (!editingFolderName.trim()) return;
    try {
      await updateDoc(doc(db, "qcArchiveFolders", id), { name: editingFolderName.trim() });
      toast({ title: "Başarılı", description: "Klasör adı güncellendi." });
      setEditingFolderId(null);
      setEditingFolderName("");
      loadAllData();
    } catch (err: any) {
      toast({ title: "Hata", description: err.message, variant: "destructive" });
    }
  };

  const handleDeleteArchiveFolder = async (id: string) => {
    if (!hasPermission('qc_delete_folder')) {
      toast({
        title: "Yetkisiz İşlem",
        description: "Klasör silme yetkiniz bulunmamaktadır.",
        variant: "destructive"
      });
      return;
    }
    if (!window.confirm("Bu klasörü silmek istediğinize emin misiniz? İçindeki formlar klasörsüze taşınacaktır.")) return;
    try {
      // İçindeki formların archiveFolderId'sini kaldır
      const formsInFolderSnap = await getDocs(
        query(collection(db, "qcFormSubmissions"), where("archiveFolderId", "==", id))
      );
      for (const d of formsInFolderSnap.docs) {
        await updateDoc(doc(db, "qcFormSubmissions", d.id), { archiveFolderId: "" });
      }
      await deleteDoc(doc(db, "qcArchiveFolders", id));
      toast({ title: "Başarılı", description: "Klasör silindi." });
      if (selectedArchiveFolder === id) setSelectedArchiveFolder(null);
      loadAllData();
    } catch (err: any) {
      toast({ title: "Hata", description: err.message, variant: "destructive" });
    }
  };

  const handleMoveFormToFolder = async (targetId?: string) => {
    if (!hasPermission('manage_qc_storage')) {
      toast({ title: "Yetkisiz İşlem", description: "Form taşıma yetkiniz bulunmamaktadır.", variant: "destructive" });
      return;
    }
    if (!moveFormId) return;
    const folderId = targetId !== undefined ? targetId : moveTargetFolder;
    try {
      await updateDoc(doc(db, "qcFormSubmissions", moveFormId), {
        archiveFolderId: folderId || ""
      });
      toast({ title: "Başarılı", description: "Form taşındı." });
      setMoveDialogOpen(false);
      setMoveFormId(null);
      setMoveTargetFolder("");
      loadAllData();
    } catch (err: any) {
      toast({ title: "Hata", description: err.message, variant: "destructive" });
    }
  };

  // --- FORM CRUD ---
  const handleCreateNewForm = async () => {
    if (!hasPermission('create_qc_storage_forms')) {
      toast({ title: "Yetkisiz İşlem", description: "Yeni form oluşturma yetkiniz bulunmamaktadır.", variant: "destructive" });
      return;
    }
    if (!newFormMachineId) {
      toast({ title: "Hata", description: "Lütfen Makine seçiniz.", variant: "destructive" });
      return;
    }
    if (!selectedTemplate) {
      toast({ title: "Hata", description: "Lütfen bir şablon seçiniz.", variant: "destructive" });
      return;
    }

    if (selectedTemplate.machineIds?.length > 0 && !selectedTemplate.machineIds.includes(newFormMachineId)) {
      toast({ title: "Yetkisiz Makine", description: "Seçilen şablon bu makine için tanımlanmamış.", variant: "destructive" });
      return;
    }

    const dateStr = format(newFormDate, "dd.MM.yyyy");
    const docDateId = format(newFormDate, "yyyy-MM-dd");
    const id = `${docDateId}_${newFormMachineId}_${newFormShift}_${selectedTemplate.id || "gen"}`;

    try {
      const docRef = doc(db, "qcFormSubmissions", id);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        toast({ title: "Bilgi", description: "Bu makine ve vardiyaya ait form zaten oluşturulmuş." });
        setActiveForm(docSnap.data());
        setIsNewFormOpen(false);
        return;
      }

      const selectedMachine = machines.find(m => m.id === newFormMachineId);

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
        formType: selectedTemplate.id,
        templateName: selectedTemplate.documentName || "",
        status: "Açık",
        archiveFolderId: selectedArchiveFolder === "__unassigned__" ? "" : (selectedArchiveFolder || ""),
        values: defaultValues,
        readings: {},
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.name || ""
      };

      await setDoc(docRef, newSubmission);
      toast({ title: "Başarılı", description: "Kalite kontrol formu başarıyla başlatıldı." });
      setActiveForm(newSubmission);
      setIsNewFormOpen(false);
      loadAllData();
    } catch (e: any) {
      toast({ title: "Hata", description: "Form başlatılamadı: " + e.message, variant: "destructive" });
    }
  };

  const handleCellChange = (address: string, value: string) => {
    if (!activeForm) return;
    setActiveForm((prev: any) => ({
      ...prev,
      values: { ...prev.values, [address]: value }
    }));
  };

  const handleTemplateValueChange = (hour: string, paramKey: string, value: any) => {
    if (!activeForm) return;
    setActiveForm((prev: any) => {
      const updatedReadings = { ...prev.readings };
      const currentReading = { ...updatedReadings[hour] || {} };
      const updatedValues = { ...prev.values };
      let workOrderNo = prev.workOrderNo;
      let productName = prev.productName;
      let headStamp = prev.headStamp;

      // Header fields are edited by the FR-URT-FFD-02 component using the
      // same callback as table readings. Keep both the visible metadata and
      // the Excel cell map in sync.
      if (hour === "C5") { updatedValues.C5 = value; workOrderNo = value; }
      if (hour === "C6") { updatedValues.C6 = value; }
      if (hour === "C7") { updatedValues.C7 = value; productName = value; }
      if (hour === "C8") { updatedValues.C8 = value; headStamp = value; }

      if (activeDefinition) {
        currentReading[paramKey] = value;
        updatedReadings[hour] = currentReading;
        return { ...prev, workOrderNo, productName, headStamp, readings: updatedReadings, values: updatedValues };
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
        if (paramKey === "caseGaugeGo") { updatedValues[`D${rowNum}`] = value ? "✔" : ""; if (value) updatedValues[`E${rowNum}`] = ""; }
        if (paramKey === "caseGaugeNoGo") { updatedValues[`E${rowNum}`] = value ? "✔" : ""; if (value) updatedValues[`D${rowNum}`] = ""; }
        if (paramKey === "primerGaugeGo") { updatedValues[`F${rowNum}`] = value ? "✔" : ""; if (value) updatedValues[`G${rowNum}`] = ""; }
        if (paramKey === "primerGaugeNoGo") { updatedValues[`G${rowNum}`] = value ? "✔" : ""; if (value) updatedValues[`F${rowNum}`] = ""; }
        if (paramKey === "depths") { const { index, val } = value; updatedValues[`${String.fromCharCode(72 + index)}${rowNum}`] = val; }
        if (paramKey === "cameraControl") updatedValues[`T${rowNum}`] = value ? "✔" : "";
        if (paramKey === "visualControl") updatedValues[`U${rowNum}`] = value ? "✔" : "";
        if (paramKey === "notes") updatedValues[`V${rowNum}`] = value;
      }

      return { ...prev, workOrderNo, productName, headStamp, readings: updatedReadings, values: updatedValues };
    });
  };

  const handleSaveForm = async () => {
    if (!activeForm) return;
    if (!hasPermission('create_qc_storage_forms') && !hasPermission('manage_qc_storage')) {
      toast({ title: "Yetkisiz İşlem", description: "Form kaydetme yetkiniz bulunmamaktadır.", variant: "destructive" });
      return;
    }
    if (isFormClosed(activeForm)) {
      toast({ title: "Form kapalı", description: "Kapalı formlar değiştirilemez.", variant: "destructive" });
      return;
    }
    setIsSaving(true);
    try {
      const docRef = doc(db, "qcFormSubmissions", activeForm.id);
      const updatedForm = { ...activeForm, updatedAt: new Date().toISOString(), updatedBy: currentUser?.name || "" };
      await setDoc(docRef, updatedForm);
      setActiveForm(updatedForm);
      toast({ title: "Başarılı", description: "Form verileri kaydedildi." });
      loadAllData();
    } catch (e: any) {
      toast({ title: "Hata", description: "Form kaydedilemedi: " + e.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCloseForm = async (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    if (!hasPermission('qc_close_form')) {
      toast({ title: "Yetkisiz İşlem", description: "Form kapatma yetkiniz bulunmamaktadır.", variant: "destructive" });
      return;
    }
    if (!window.confirm("Bu formu kapatmak istediğinize emin misiniz?")) return;
    try {
      await updateDoc(doc(db, "qcFormSubmissions", id), { status: "Kapalı" });
      toast({ title: "Başarılı", description: "Form kapatıldı." });
      loadAllData();
    } catch (err: any) {
      toast({ title: "Hata", description: err.message, variant: "destructive" });
    }
  };

  const handleDeleteSubmission = async (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    if (!hasPermission('qc_delete_form')) {
      toast({ title: "Yetkisiz İşlem", description: "Form silme yetkiniz bulunmamaktadır.", variant: "destructive" });
      return;
    }
    if (!confirm("Bu form kaydını tamamen silmek istediğinize emin misiniz?")) return;
    try {
      await deleteDoc(doc(db, "qcFormSubmissions", id));
      toast({ title: "Başarılı", description: "Form kaydı silindi." });
      loadAllData();
    } catch (e) {
      console.error("Silme hatası:", e);
    }
  };

  const handleExportExcel = async () => {
    if (!activeForm) return;
    if (isSaving) return;
    setIsSaving(true);
    try {
      const docRef = doc(db, "qcFormSubmissions", activeForm.id);
      const updatedForm = { ...activeForm, updatedAt: new Date().toISOString(), updatedBy: currentUser?.name || "" };
      await setDoc(docRef, updatedForm);
      setActiveForm(updatedForm);
      const response = await fetch(`/api/download-qc-excel?id=${encodeURIComponent(activeForm.id)}`);
      if (!response.ok) throw new Error(await response.text());
      const blob = await response.blob();
      const disposition = response.headers.get("content-disposition") || "";
      const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || `Dolu_${activeForm.formType}.xlsx`;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast({ title: "Başarılı", description: "Excel indiriliyor." });
    } catch (e: any) {
      toast({ title: "Hata", description: "İndirme başarısız.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportPdf = async () => {
    if (!activeForm || isSaving) return;
    const printArea = document.querySelector(".print-area") as HTMLElement | null;
    if (!printArea) return;
    setIsSaving(true);
    try {
      const canvas = await html2canvas(printArea, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 6;
      const imageWidth = pageWidth - margin * 2;
      const imageHeight = canvas.height * imageWidth / canvas.width;
      const pageImageHeight = pageHeight - margin * 2;
      let offset = 0;
      while (offset < imageHeight) {
        if (offset > 0) pdf.addPage();
        const sourceY = Math.round(offset * canvas.width / imageWidth);
        const sourceHeight = Math.min(canvas.height - sourceY, Math.round(pageImageHeight * canvas.width / imageWidth));
        const pageCanvas = document.createElement("canvas");
        pageCanvas.width = canvas.width;
        pageCanvas.height = sourceHeight;
        pageCanvas.getContext("2d")?.drawImage(canvas, 0, sourceY, canvas.width, sourceHeight, 0, 0, canvas.width, sourceHeight);
        pdf.addImage(pageCanvas.toDataURL("image/png"), "PNG", margin, margin, imageWidth, sourceHeight * imageWidth / canvas.width);
        offset += pageImageHeight;
      }
      pdf.save(`Dolu_${activeForm.date}_${activeForm.formType}.pdf`);
      toast({ title: "Başarılı", description: "PDF indirildi." });
    } catch (e: any) {
      toast({ title: "Hata", description: "PDF oluşturulamadı: " + e.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePrint = () => {
    if (isSheetLoading) {
      toast({ title: "Form hazırlanıyor", description: "Yazdırmadan önce formun yüklenmesini bekleyin." });
      return;
    }
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => window.print()));
  };

  // --- RENDER GUARD ---
  if (!dataLoaded.machines || !dataLoaded.workOrders || !currentUser) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const isCustomFrUrtFfd02 = activeForm?.formType?.toLowerCase()?.includes("fr-urt-ffd-02") || activeForm?.formType === "FR-URT-FFD-02";

  // Klasörlerdeki form sayıları
  const getFolderCount = (folderId: string) => {
    if (folderId === "__unassigned__") return submissions.filter((s: any) => !s.archiveFolderId).length;
    return submissions.filter((s: any) => s.archiveFolderId === folderId).length;
  };

  return (
    <div className="space-y-0 pb-12">
      {/* BASKI STİLLERİ */}
      <style jsx global>{`
        @media print {
          body { background-color: white !important; color: black !important; padding: 0 !important; margin: 0 !important; }
          header, nav, aside, .no-print, button, select, input:not([type="text"]), .popover, footer { display: none !important; }
          .main-content { margin: 0 !important; padding: 0 !important; width: 100% !important; max-width: 100% !important; }
          .print-area { display: block !important; width: 297mm !important; margin: 0 auto !important; padding: 10mm !important; box-sizing: border-box !important; background: white !important; color: black !important; }
          .excel-grid-table { border: 2px solid black !important; border-collapse: collapse !important; width: 100% !important; }
          .excel-grid-table td { border: 1px solid black !important; color: black !important; font-size: 8px !important; padding: 2px !important; height: auto !important; }
          .excel-input { border: none !important; text-align: center !important; background: transparent !important; font-size: 8px !important; color: black !important; }
        }
        @page { size: landscape; margin: 0; }
      `}</style>

      {/* ================================================================ */}
      {/* FORM EDİTÖR GÖRÜNÜMÜ (Bir form seçildiğinde) */}
      {/* ================================================================ */}
      {activeForm ? (
        <div className="space-y-4 print-area">
          <div className="flex justify-between items-center no-print bg-white border rounded-lg p-3 shadow-sm">
            <Button onClick={() => setActiveForm(null)} variant="outline" size="sm" className="text-xs font-semibold">
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Arşive Dön
            </Button>
            <div className="flex gap-2">
              <Button onClick={handleSaveForm} size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs" disabled={isSaving}>
                {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Save className="h-3.5 w-3.5 mr-1.5" />} Kaydet
              </Button>
              <Button onClick={handleExportExcel} variant="outline" size="sm" disabled={isSaving} className="border-indigo-200 text-indigo-600 text-xs font-semibold">
                <FileSpreadsheet className="h-3.5 w-3.5 mr-1.5" /> Excel
              </Button>
              <Button onClick={handleExportPdf} variant="outline" size="sm" disabled={isSaving} className="border-rose-200 text-rose-600 text-xs font-semibold">
                <FileText className="h-3.5 w-3.5 mr-1.5" /> PDF
              </Button>
              <Button onClick={handlePrint} variant="outline" size="sm" className="text-xs font-semibold">
                <Printer className="h-3.5 w-3.5 mr-1.5" /> Yazdır
              </Button>
            </div>
          </div>

          {isSheetLoading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
              <span className="text-sm font-medium text-slate-500">Form yükleniyor...</span>
            </div>
          ) : activeDefinition ? (
            <GenericQcForm key={activeForm.id} activeForm={activeForm} definition={activeDefinition} onChange={handleTemplateValueChange} currentUserName={currentUser?.name || ""} />
          ) : isCustomFrUrtFfd02 ? (
            <FrUrtFfd02 key={activeForm.id} activeForm={activeForm} onChange={handleTemplateValueChange} currentUserName={currentUser?.name || ""} />
          ) : sheetData ? (
            <div className="bg-slate-100 dark:bg-slate-900 p-1 border rounded-lg shadow-inner overflow-auto max-h-[75vh] border-slate-300">
              <table className="excel-grid-table border-collapse select-none text-[11px] font-sans bg-white shadow-sm" style={{ border: "2px solid #64748b" }}>
                <colgroup>
                  <col style={{ width: 35 }} className="no-print" />
                  {sheetData.colWidths?.map((width: number, idx: number) => (
                    <col key={idx} style={{ width: `${width}px` }} />
                  ))}
                </colgroup>
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 no-print" style={{ height: "20px" }}>
                    <th className="bg-slate-200 border-r border-slate-300 text-center text-[10px] text-slate-500 font-bold font-mono"></th>
                    {Array.from({ length: sheetData.colCount }).map((_, cIdx) => (
                      <th key={cIdx} className="bg-slate-100 border-r border-slate-300 text-center text-[10px] text-slate-500 font-semibold font-mono">
                        {getColLetter(cIdx + 1)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sheetData.rows.map((row: any) => (
                    <tr key={row.rowNumber} style={{ height: `${row.rowHeight}px` }} className="border-b border-slate-200">
                      <td className="bg-slate-100 border-r border-slate-300 text-center text-[9px] text-slate-500 font-semibold font-mono no-print" style={{ verticalAlign: "middle" }}>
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
                          <td key={cell.address} rowSpan={cell.rowSpan} colSpan={cell.colSpan} style={cellStyle} className={cn("relative", isEditable && "border-slate-300")}>
                            {isEditable ? (
                              <>
                                <CellInput initialValue={dbVal || ""} onChange={(val) => handleCellChange(cell.address, val)} className="excel-input absolute inset-0 w-full h-full border-0 bg-transparent text-center focus:bg-indigo-50/50 focus:ring-1 focus:ring-indigo-400 outline-none px-1 py-0.5 no-print" />
                                <span className="only-print hidden text-center w-full block">{dbVal || ""}</span>
                              </>
                            ) : showVal}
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
      ) : (
        /* ================================================================ */
        /* ANA SAYFA: ŞABLONLAR + ARŞİV KLASÖR SİSTEMİ                     */
        /* ================================================================ */
        <div className="flex flex-col lg:flex-row gap-4 min-h-[calc(100vh-180px)]">

          {/* ---- SOL PANEL: ŞABLONLAR VE KLASÖRLER ---- */}
          <div className="w-full lg:w-72 xl:w-80 flex-shrink-0 space-y-3">
            {/* 1. Form Şablonları Bölümü */}
            <div className="bg-white border rounded-lg shadow-sm p-3 dark:bg-slate-900">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mb-2 border-b pb-2">
                <FileText className="h-3.5 w-3.5 text-indigo-500" /> Form Şablonları
              </h3>
              <div className="space-y-1 max-h-[25vh] overflow-y-auto pr-1">
                {definitionFolders.map(folder => {
                  const templates = formDefinitions.filter(t => (t.folderId || "genel") === folder.id);
                  if (templates.length === 0) return null;
                  return (
                    <div key={folder.id} className="mb-2">
                      <span className="text-[8px] font-bold text-slate-400 uppercase tracking-wider px-1">{folder.name}</span>
                      <div className="mt-0.5 space-y-0.5">
                        {templates.map(t => (
                          <button
                            key={t.id}
                            onClick={() => {
                              if (!hasPermission('create_qc_storage_forms')) {
                                toast({
                                  title: "Yetkisiz İşlem",
                                  description: "Yeni form doldurma başlatma yetkiniz bulunmamaktadır.",
                                  variant: "destructive"
                                });
                                return;
                              }
                              setSelectedTemplate(t);
                              setNewFormProduct(t.productName || "");
                              setNewFormHeadStamp(t.techDrawNo || "");
                              setNewFormWorkOrderNo("");
                              setIsNewFormOpen(true);
                            }}
                            className="w-full text-left px-2 py-1 rounded hover:bg-indigo-50 dark:hover:bg-indigo-950/30 transition-colors group border border-transparent hover:border-indigo-200 flex items-center gap-2"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="text-[10px] font-bold text-slate-700 dark:text-slate-300 leading-tight truncate">
                                {t.documentName}
                              </div>
                              <div className="text-[8px] text-slate-400 font-mono">{t.documentNo}</div>
                            </div>
                            <PlusCircle className="h-3 w-3 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2. Arşiv Klasörleri Bölümü */}
            <div className="bg-white border rounded-lg shadow-sm p-3 dark:bg-slate-900 flex flex-col">
              <div className="flex items-center justify-between border-b pb-2 mb-2">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <FolderOpen className="h-3.5 w-3.5 text-amber-500" /> Arşiv Klasörleri
                </h3>
                <Button
                  onClick={() => {
                    if (!hasPermission('qc_create_folder')) {
                      toast({
                        title: "Yetkisiz İşlem",
                        description: "Yeni klasör oluşturma yetkiniz bulunmamaktadır.",
                        variant: "destructive"
                      });
                      return;
                    }
                    setIsCreateFolderOpen(true);
                  }}
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                  title="Yeni Klasör Oluştur"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                </Button>
              </div>

              {/* Klasör Arama Girişi */}
              <div className="relative mb-2">
                <Search className="absolute left-2 top-1.5 h-3 w-3 text-slate-400" />
                <Input
                  placeholder="Klasörlerde ara..."
                  value={folderSearchQuery}
                  onChange={(e) => setFolderSearchQuery(e.target.value)}
                  className="pl-7 h-6 text-[9px] bg-slate-50"
                />
              </div>

              {/* Dikey Klasör Listesi */}
              <div className="space-y-0.5 max-h-[40vh] overflow-y-auto pr-1">
                {/* Tümü Seçeneği */}
                <button
                  onClick={() => setSelectedArchiveFolder(null)}
                  className={cn(
                    "w-full text-left px-2 py-1.5 rounded text-[10px] font-bold flex items-center gap-1.5 transition-all",
                    !selectedArchiveFolder
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300"
                  )}
                >
                  <Folder className="h-3.5 w-3.5" /> Tümü
                </button>

                {/* Klasörsüz Seçeneği */}
                <button
                  onClick={() => setSelectedArchiveFolder("__unassigned__")}
                  className={cn(
                    "w-full text-left px-2 py-1.5 rounded text-[10px] font-bold flex items-center gap-1.5 transition-all",
                    selectedArchiveFolder === "__unassigned__"
                      ? "bg-slate-700 text-white shadow-sm"
                      : "text-slate-500 hover:bg-slate-100"
                  )}
                >
                  <FileText className="h-3.5 w-3.5" /> Klasörsüz Formlar
                </button>

                {/* Kullanıcı Klasörleri */}
                {archiveFolders
                  .filter(af => af.name.toLowerCase().includes(folderSearchQuery.toLowerCase()))
                  .map(af => (
                    <div key={af.id} className="relative flex items-center group w-full">
                      {editingFolderId === af.id ? (
                        <div className="flex items-center gap-1 w-full px-1">
                          <Input
                            value={editingFolderName}
                            onChange={(e) => setEditingFolderName(e.target.value)}
                            className="h-6 text-[10px] flex-1 bg-white"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleRenameArchiveFolder(af.id);
                              if (e.key === 'Escape') setEditingFolderId(null);
                            }}
                          />
                          <Button size="sm" className="h-5 w-5 p-0" onClick={() => handleRenameArchiveFolder(af.id)}>
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                          </Button>
                          <Button size="sm" variant="ghost" className="h-5 w-5 p-0" onClick={() => setEditingFolderId(null)}>
                            <X className="h-3 w-3 text-rose-500" />
                          </Button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setSelectedArchiveFolder(af.id)}
                          className={cn(
                            "w-full text-left px-2 py-1.5 rounded text-[10px] font-bold flex items-center gap-1.5 transition-all truncate pr-10",
                            selectedArchiveFolder === af.id
                              ? "bg-amber-500 text-white shadow-sm"
                              : "text-amber-700 hover:bg-amber-50 border border-transparent hover:border-amber-200"
                          )}
                          title={af.name}
                        >
                          <Folder className="h-3.5 w-3.5 flex-shrink-0" />
                          <span className="truncate flex-1">{af.name}</span>
                        </button>
                      )}
                      
                      {editingFolderId !== af.id && (
                        <div className="absolute right-1 hidden group-hover:flex items-center gap-0.5">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingFolderId(af.id);
                              setEditingFolderName(af.name);
                            }}
                            className="p-1 rounded hover:bg-slate-200/50 text-slate-400 hover:text-slate-700"
                            title="Yeniden Adlandır"
                          >
                            <Edit3 className="h-2.5 w-2.5" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteArchiveFolder(af.id);
                            }}
                            className="p-1 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600"
                            title="Sil"
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          </div>

          {/* ---- SAĞ PANEL: ARŞİV KLASÖR SİSTEMİ + FORM LİSTESİ ---- */}
          <div className="flex-1 space-y-3 min-w-0">

            {/* Üst Bar: Arama + Yeni Klasör + Filtreler */}
            <div className="bg-white border rounded-lg shadow-sm p-3 dark:bg-slate-900">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-2 flex-1">
                  <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap flex items-center gap-1.5">
                    <FolderOpen className="h-4 w-4 text-amber-500" /> Form Arşivi
                  </h2>
                  <div className="relative flex-1 max-w-xs">
                    <Search className="absolute left-2 top-1.5 h-3.5 w-3.5 text-slate-400" />
                    <Input
                      placeholder="İş emri, makine, ürün ara..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-7 h-7 text-[10px] bg-slate-50"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    onClick={() => {
                      if (!hasPermission('qc_create_folder')) {
                        toast({
                          title: "Yetkisiz İşlem",
                          description: "Yeni klasör oluşturma yetkiniz bulunmamaktadır.",
                          variant: "destructive"
                        });
                        return;
                      }
                      setIsCreateFolderOpen(true);
                    }}
                    variant="outline"
                    size="sm"
                    className="h-7 text-[10px] font-semibold border-amber-200 text-amber-700 hover:bg-amber-50"
                  >
                    <FolderPlus className="h-3 w-3 mr-1" /> Yeni Klasör
                  </Button>
                  <Button
                    onClick={() => {
                      setIsBatchPrintActive(true);
                      setTimeout(() => { window.print(); setIsBatchPrintActive(false); }, 900);
                    }}
                    variant="outline"
                    size="sm"
                    className="h-7 text-[10px] font-semibold border-indigo-200 text-indigo-600 hover:bg-indigo-50"
                  >
                    <Printer className="h-3 w-3 mr-1" /> Toplu Yazdır
                  </Button>
                </div>
              </div>
            </div>
            {/* Seçili Klasör Bilgisi */}
            <div className="bg-white border rounded-lg shadow-sm dark:bg-slate-900 p-3 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Seçili Klasör: <span className="text-indigo-600 dark:text-indigo-400 font-extrabold">{selectedArchiveFolder ? (selectedArchiveFolder === "__unassigned__" ? "Klasörsüz Formlar" : archiveFolders.find(f => f.id === selectedArchiveFolder)?.name || "Yükleniyor...") : "Tüm Formlar"}</span>
              </span>
              {isSubmissionsLoading && (
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" /> Formlar yükleniyor...
                </div>
              )}
            </div>

            {/* Form Listesi ve Sekmeler */}
            <div className="bg-white border rounded-lg shadow-sm dark:bg-slate-900">
              {/* Aktif / Geçmiş Sekmeleri */}
              <div className="flex items-center gap-1.5 px-3 py-1.5 border-b bg-slate-50/50">
                <button
                  onClick={() => setActiveTab("aktif")}
                  className={cn(
                    "px-2.5 py-1 text-[10px] font-bold rounded transition-all flex items-center gap-1",
                    activeTab === "aktif" ? "bg-emerald-600 text-white" : "text-slate-500 hover:bg-slate-200"
                  )}
                >
                  <Clock className="h-3 w-3" /> Aktif Formlar
                </button>
                <button
                  onClick={() => setActiveTab("gecmis")}
                  className={cn(
                    "px-2.5 py-1 text-[10px] font-bold rounded transition-all flex items-center gap-1",
                    activeTab === "gecmis" ? "bg-slate-700 text-white" : "text-slate-500 hover:bg-slate-200"
                  )}
                >
                  <History className="h-3 w-3" /> Geçmiş Formlar
                </button>
              </div>

              {/* Form Tablosu */}
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/80 dark:bg-slate-800">
                      <TableHead className="text-[10px] font-bold">Tarih</TableHead>
                      <TableHead className="text-[10px] font-bold">Vardiya</TableHead>
                      <TableHead className="text-[10px] font-bold">Makine</TableHead>
                      <TableHead className="text-[10px] font-bold">İş Emri</TableHead>
                      <TableHead className="text-[10px] font-bold">Ürün</TableHead>
                      <TableHead className="text-[10px] font-bold">Şablon</TableHead>
                      <TableHead className="text-[10px] font-bold">Klasör</TableHead>
                      <TableHead className="text-[10px] font-bold">Operatör</TableHead>
                      <TableHead className="text-[10px] font-bold text-right">İşlem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSubmissions.map(sub => {
                      const closed = isFormClosed(sub);
                      const folderName = archiveFolders.find(f => f.id === sub.archiveFolderId)?.name;
                      return (
                        <TableRow
                          key={sub.id}
                          onClick={() => setActiveForm(sub)}
                          className="cursor-pointer hover:bg-indigo-50/40 transition-colors text-[11px]"
                        >
                          <TableCell className="font-bold text-slate-800">{sub.date}</TableCell>
                          <TableCell>
                            <Badge variant="secondary" className={cn(
                              sub.shift === "Gündüz" ? "bg-amber-50 text-amber-700 border-amber-200" :
                              sub.shift === "Akşam" ? "bg-indigo-50 text-indigo-700 border-indigo-200" :
                              "bg-blue-50 text-blue-700 border-blue-200",
                              "border text-[9px]"
                            )}>
                              {sub.shift}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-bold text-indigo-600">{sub.machineName}</TableCell>
                          <TableCell className="font-mono text-[10px]">{sub.workOrderNo || "—"}</TableCell>
                          <TableCell className="font-semibold max-w-[120px] truncate">{sub.productName}</TableCell>
                          <TableCell className="text-[9px] text-slate-500 max-w-[100px] truncate">{sub.templateName || "—"}</TableCell>
                          <TableCell>
                            {folderName ? (
                              <Badge variant="outline" className="text-[8px] border-amber-200 text-amber-700 bg-amber-50/50 font-semibold">
                                <Folder className="h-2 w-2 mr-0.5" />{folderName}
                              </Badge>
                            ) : (
                              <span className="text-[9px] text-slate-300">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-[10px] text-slate-500">{sub.updatedBy}</TableCell>
                          <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex justify-end gap-1">
                              {/* Taşı */}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => { setMoveFormId(sub.id); setMoveTargetFolder(sub.archiveFolderId || ""); setMoveDialogOpen(true); }}
                                className="h-6 w-6 p-0 text-amber-500 hover:text-amber-700 hover:bg-amber-50"
                                title="Klasöre Taşı"
                              >
                                <MoveRight className="h-3 w-3" />
                              </Button>
                              {/* Kapat (sadece aktif) */}
                              {!closed && hasPermission('qc_close_form') && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={(e) => handleCloseForm(sub.id, e)}
                                  className="h-6 w-6 p-0 text-orange-500 hover:text-orange-700 hover:bg-orange-50"
                                  title="Formu Kapat"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                </Button>
                              )}
                              {/* Yazdır */}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => { setPendingPrint(true); setActiveForm(sub); }}
                                className="h-6 w-6 p-0 text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50"
                                title="Yazdır"
                              >
                                <Printer className="h-3 w-3" />
                              </Button>
                              {/* Sil */}
                              {hasPermission('qc_delete_form') && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={(e) => handleDeleteSubmission(sub.id, e)}
                                  className="h-6 w-6 p-0 text-rose-400 hover:text-rose-600 hover:bg-rose-50"
                                  title="Sil"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {filteredSubmissions.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={9} className="py-16 text-center">
                          <div className="flex flex-col items-center gap-2 text-slate-400">
                            <FileText className="h-8 w-8" />
                            <span className="text-xs font-semibold">Seçilen filtrelere uygun form bulunamadı.</span>
                            <span className="text-[10px]">Yeni form oluşturmak için sol paneldeki şablonlardan birini seçin.</span>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* YENİ FORM OLUŞTURMA DİALOG MODAL */}
      {/* ================================================================ */}
      <Dialog open={isNewFormOpen} onOpenChange={setIsNewFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2 border-b pb-2 text-indigo-600">
              <PlusCircle className="h-5 w-5" /> Yeni Kalite Kontrol Formu
            </DialogTitle>
            <DialogDescription>
              Aşağıdaki detayları doldurarak yeni form oluşturun.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-3 text-xs font-semibold text-slate-700">
            {/* Şablon bilgisi */}
            {selectedTemplate && (
              <div className="p-2 border rounded-md bg-indigo-50/50 border-indigo-200">
                <div className="text-[10px] text-indigo-500 font-mono">{selectedTemplate.documentNo}</div>
                <div className="text-xs font-bold text-indigo-800">{selectedTemplate.documentName}</div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px]">Tarih</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-start text-left font-normal bg-white h-8 text-xs">
                      <CalendarIcon className="mr-1.5 h-3.5 w-3.5" />
                      {format(newFormDate, "d MMMM yyyy", { locale: tr })}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={newFormDate} onSelect={(d) => d && setNewFormDate(d)} initialFocus locale={tr} />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-1">
                <Label className="text-[10px]">Vardiya</Label>
                <Select value={newFormShift} onValueChange={(val: any) => setNewFormShift(val)}>
                  <SelectTrigger className="bg-white h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Gündüz">Gündüz (08-16)</SelectItem>
                    <SelectItem value="Akşam">Akşam (16-24)</SelectItem>
                    <SelectItem value="Gece">Gece (24-08)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px]">Makine Hattı</Label>
              <Select value={newFormMachineId} onValueChange={setNewFormMachineId}>
                <SelectTrigger className="bg-white h-8 text-xs"><SelectValue placeholder="Makine Seçin" /></SelectTrigger>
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

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px]">İş Emri No</Label>
                <Input value={newFormWorkOrderNo} onChange={(e) => setNewFormWorkOrderNo(e.target.value)} placeholder="örn: 1052" className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px]">Ürün Tanımı</Label>
                <Input value={newFormProduct} onChange={(e) => setNewFormProduct(e.target.value)} placeholder="örn: 0,223 REM" className="h-8 text-xs" />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px]">Markalama (Head Stamp)</Label>
              <Input value={newFormHeadStamp} onChange={(e) => setNewFormHeadStamp(e.target.value)} placeholder="örn: MD 0,223 REM" className="h-8 text-xs" />
            </div>
          </div>

          <DialogFooter className="border-t pt-3">
            <Button variant="outline" size="sm" onClick={() => setIsNewFormOpen(false)}>İptal</Button>
            <Button size="sm" onClick={handleCreateNewForm} className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">Formu Oluştur</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ================================================================ */}
      {/* YENİ ARŞİV KLASÖRÜ OLUŞTURMA DİALOG */}
      {/* ================================================================ */}
      <Dialog open={isCreateFolderOpen} onOpenChange={setIsCreateFolderOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-amber-700">
              <FolderPlus className="h-5 w-5" /> Yeni Arşiv Klasörü
            </DialogTitle>
            <DialogDescription>
              İş emri numarası veya istediğiniz bir isimle klasör oluşturun. Formları bu klasöre taşıyabilirsiniz.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-3">
            <Label className="text-xs font-semibold">Klasör Adı</Label>
            <Input
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="örn: İE-1052 / 0,223 REM Haziran"
              className="text-xs"
              onKeyDown={(e) => { if (e.key === 'Enter') handleCreateArchiveFolder(); }}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsCreateFolderOpen(false)}>İptal</Button>
            <Button size="sm" onClick={handleCreateArchiveFolder} className="bg-amber-600 hover:bg-amber-700 text-white font-semibold">Klasör Oluştur</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ================================================================ */}
      {/* FORM TAŞIMA DİALOG */}
      {/* ================================================================ */}
      <Dialog open={moveDialogOpen} onOpenChange={setMoveDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-amber-700">
              <MoveRight className="h-5 w-5" /> Formu Taşı
            </DialogTitle>
            <DialogDescription>
              Bu formu hangi klasöre taşımak istiyorsunuz?
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-3">
            <Label className="text-xs font-semibold">Hedef Klasör</Label>
            <Select value={moveTargetFolder} onValueChange={setMoveTargetFolder}>
              <SelectTrigger className="text-xs"><SelectValue placeholder="Klasör Seçin" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__remove__" className="text-xs">📂 Klasörsüz (Çıkar)</SelectItem>
                {archiveFolders.map(af => (
                  <SelectItem key={af.id} value={af.id} className="text-xs">📁 {af.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setMoveDialogOpen(false)}>İptal</Button>
            <Button
              size="sm"
              onClick={() => {
                const actualTarget = moveTargetFolder === "__remove__" ? "" : moveTargetFolder;
                handleMoveFormToFolder(actualTarget);
              }}
              className="bg-amber-600 hover:bg-amber-700 text-white font-semibold"
            >
              Taşı
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* TOPLU YAZDIRMA */}
      {isBatchPrintActive && (
        <div className="fixed inset-0 bg-white z-[9999] overflow-y-auto print:block hidden">
          {filteredSubmissions.map((sub, idx, arr) => {
            const def = formDefinitions.find(d => d.id === sub.formType || d.documentNo === sub.formType);
            if (!def) return null;
            return (
              <div key={sub.id} style={{ pageBreakAfter: idx === arr.length - 1 ? "auto" : "always" }} className="mb-8 print:mb-0">
                <GenericQcForm activeForm={sub} definition={def} onChange={() => {}} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
