"use client";

import * as React from "react";
import { useStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
import { doc, getDoc, setDoc } from "firebase/firestore";
import { 
  Loader2, 
  CalendarIcon, 
  FileSpreadsheet, 
  Printer, 
  Save, 
  Check, 
  X, 
  ChevronRight, 
  AlertCircle 
} from "lucide-react";

// Vardiya Saat Tanımlamaları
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

export default function KaliteKontrolFormlariPage() {
  const { 
    currentUser, 
    machines, 
    workOrders, 
    fetchMachines, 
    fetchWorkOrders, 
    dataLoaded 
  } = useStore();
  const { toast } = useToast();

  // Seçim Alanları State'leri
  const [selectedDate, setSelectedDate] = React.useState<Date>(new Date());
  const [selectedShift, setSelectedShift] = React.useState<"Gündüz" | "Gece">(() => {
    const currentHour = new Date().getHours();
    return (currentHour >= 8 && currentHour < 20) ? "Gündüz" : "Gece";
  });
  const [selectedMachineId, setSelectedMachineId] = React.useState<string>("");
  
  // Yüklenen Form Verisi
  const [submissionId, setSubmissionId] = React.useState<string>("");
  const [formData, setFormData] = React.useState<any>(null);
  const [isDataLoading, setIsDataLoading] = React.useState<boolean>(false);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);

  // Verileri ilk açılışta çekelim
  React.useEffect(() => {
    fetchMachines();
    fetchWorkOrders();
  }, [fetchMachines, fetchWorkOrders]);

  // Kullanıcının yetkili olduğu makineleri filtreleyelim
  const authorizedMachines = React.useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'Admin' || currentUser.role === 'Yönetici') {
      return machines;
    }
    return machines.filter(m => currentUser.assignedMachines?.includes(m.id));
  }, [currentUser, machines]);

  // Seçilen makineye ait aktif iş emrini bulalım
  const activeWorkOrder = React.useMemo(() => {
    if (!selectedMachineId) return null;
    const selectedMachine = machines.find(m => m.id === selectedMachineId);
    if (!selectedMachine) return null;
    
    // İş emrindeki hat/makine eşleşmesini kontrol edelim
    return workOrders.find(wo => 
      wo.status === "Devam Ediyor" && 
      (wo.hat === selectedMachine.name || wo.hat === selectedMachine.department)
    );
  }, [selectedMachineId, workOrders, machines]);

  // Makine değiştikçe formu sıfırlayalım veya yükleyelim
  React.useEffect(() => {
    if (selectedMachineId) {
      loadOrCreateSubmission();
    } else {
      setFormData(null);
      setSubmissionId("");
    }
  }, [selectedMachineId, selectedDate, selectedShift]);

  const loadOrCreateSubmission = async () => {
    const dateStr = format(selectedDate, "yyyy-MM-dd");
    const id = `${dateStr}_${selectedMachineId}_${selectedShift}`;
    setSubmissionId(id);
    setIsDataLoading(true);

    try {
      const docRef = doc(db, "qcFormSubmissions", id);
      const docSnap = await getDoc(docRef);

      const selectedMachine = machines.find(m => m.id === selectedMachineId);

      if (docSnap.exists()) {
        setFormData(docSnap.data());
      } else {
        // Yeni boş kayıt hazırlayalım
        const defaultReadings: Record<string, any> = {};
        const hoursList = selectedShift === "Gündüz" ? DAY_SHIFT_HOURS : NIGHT_SHIFT_HOURS;
        
        hoursList.forEach(hour => {
          defaultReadings[hour] = {
            time: hour,
            caseFollowNo: "",
            operator: currentUser?.name || "",
            caseGaugeGo: false,
            caseGaugeNoGo: false,
            primerGaugeGo: false,
            primerGaugeNoGo: false,
            depths: Array(12).fill(""),
            cameraControl: false,
            visualControl: false,
            notes: ""
          };
        });

        const newSubmission = {
          id,
          date: format(selectedDate, "dd.MM.yyyy"),
          shift: selectedShift,
          machineId: selectedMachineId,
          machineName: selectedMachine?.name || "",
          workOrderNo: activeWorkOrder?.id_custom || "",
          productName: activeWorkOrder?.urun || "0,223 REM",
          headStamp: activeWorkOrder?.markalama || "",
          formType: "FR-URT-FFD-02", // İlk başladığımız şablon
          readings: defaultReadings,
          updatedAt: new Date().toISOString(),
          updatedBy: currentUser?.name || ""
        };

        setFormData(newSubmission);
      }
    } catch (error) {
      console.error("Form yüklenirken hata oluştu:", error);
      toast({
        title: "Hata",
        description: "Form verileri yüklenirken bir hata oluştu.",
        variant: "destructive"
      });
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleReadingChange = (hour: string, field: string, value: any) => {
    if (!formData) return;

    setFormData((prev: any) => {
      const updatedReadings = { ...prev.readings };
      const currentReading = { ...updatedReadings[hour] };

      if (field === "depths") {
        const { index, val } = value;
        const newDepths = [...currentReading.depths];
        newDepths[index] = val;
        currentReading.depths = newDepths;
      } else if (field === "caseGaugeGo" && value === true) {
        currentReading.caseGaugeGo = true;
        currentReading.caseGaugeNoGo = false;
      } else if (field === "caseGaugeNoGo" && value === true) {
        currentReading.caseGaugeGo = false;
        currentReading.caseGaugeNoGo = true;
      } else if (field === "primerGaugeGo" && value === true) {
        currentReading.primerGaugeGo = true;
        currentReading.primerGaugeNoGo = false;
      } else if (field === "primerGaugeNoGo" && value === true) {
        currentReading.primerGaugeGo = false;
        currentReading.primerGaugeNoGo = true;
      } else {
        currentReading[field] = value;
      }

      updatedReadings[hour] = currentReading;

      return {
        ...prev,
        readings: updatedReadings
      };
    });
  };

  const handleSave = async () => {
    if (!submissionId || !formData) return;
    setIsSaving(true);

    try {
      const docRef = doc(db, "qcFormSubmissions", submissionId);
      
      const saveData = {
        ...formData,
        // Aktif iş emri güncellenmişse son halini yazalım
        workOrderNo: formData.workOrderNo || activeWorkOrder?.id_custom || "",
        productName: formData.productName || activeWorkOrder?.urun || "0,223 REM",
        headStamp: formData.headStamp || activeWorkOrder?.markalama || "",
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.name || ""
      };

      await setDoc(docRef, saveData);
      setFormData(saveData);

      toast({
        title: "Başarılı",
        description: "Kalite kontrol formu kaydedildi.",
      });
    } catch (error) {
      console.error("Kaydetme hatası:", error);
      toast({
        title: "Hata",
        description: "Form kaydedilirken bir hata oluştu.",
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleExcelExport = () => {
    if (!submissionId) return;
    window.open(`/api/download-qc-excel?id=${submissionId}`, "_blank");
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

  const hoursList = selectedShift === "Gündüz" ? DAY_SHIFT_HOURS : NIGHT_SHIFT_HOURS;

  return (
    <div className="space-y-6 pb-12">
      {/* SEÇİM KARTI */}
      <Card className="border-slate-200 bg-white/50 backdrop-blur-sm shadow-sm dark:bg-slate-900/50">
        <CardHeader className="pb-4">
          <CardTitle className="text-xl font-bold flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
            <FileSpreadsheet className="h-5 w-5" /> Dijital Kalite Kontrol Formları
          </CardTitle>
          <CardDescription>
            Kontrol yapacağınız makineyi ve vardiyayı seçerek yarım saatlik periyodik ölçümleri doldurabilirsiniz.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-end">
            <div className="space-y-2">
              <Label>Tarih</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-full justify-start text-left font-normal bg-white dark:bg-slate-900", !selectedDate && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {selectedDate ? format(selectedDate, "d MMMM yyyy", { locale: tr }) : <span>Tarih seçin</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={selectedDate} onSelect={(d) => d && setSelectedDate(d)} initialFocus locale={tr} />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <Label>Vardiya</Label>
              <Select value={selectedShift} onValueChange={(val: any) => setSelectedShift(val)}>
                <SelectTrigger className="bg-white dark:bg-slate-900"><SelectValue placeholder="Vardiya Seçin" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Gündüz">Gündüz (08:00 - 20:00)</SelectItem>
                  <SelectItem value="Gece">Gece (20:30 - 07:30)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Makine Hattı</Label>
              <Select value={selectedMachineId} onValueChange={setSelectedMachineId}>
                <SelectTrigger className="bg-white dark:bg-slate-900"><SelectValue placeholder="Makine Seçin" /></SelectTrigger>
                <SelectContent>
                  {authorizedMachines.map(m => (
                    <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                  ))}
                  {authorizedMachines.length === 0 && (
                    <SelectItem value="none" disabled>Yetkili makine bulunamadı</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="flex gap-2">
              {formData && (
                <>
                  <Button onClick={handleSave} className="bg-emerald-600 hover:bg-emerald-700 text-white flex-1" disabled={isSaving}>
                    {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                    Kaydet
                  </Button>
                  <Button onClick={handleExcelExport} variant="outline" className="border-indigo-200 hover:bg-indigo-50 dark:hover:bg-slate-800 text-indigo-600 dark:text-indigo-400">
                    <FileSpreadsheet className="h-4 w-4" />
                  </Button>
                  <Button onClick={handlePrint} variant="outline" className="border-slate-200">
                    <Printer className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* FORM DETAYI */}
      {isDataLoading ? (
        <div className="flex flex-col items-center justify-center py-12 space-y-4">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
          <span className="text-sm text-muted-foreground font-medium">Form yükleniyor, lütfen bekleyin...</span>
        </div>
      ) : formData ? (
        <Card className="border-slate-200 shadow-lg bg-white dark:bg-slate-950 overflow-hidden">
          <CardHeader className="bg-slate-50 dark:bg-slate-900 border-b pb-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <CardTitle className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <span>0,223 REM KAPSÜL ÇAKMA ve PERÇİNLEME KALİTE KONTROL FORMU</span>
                </CardTitle>
                <div className="flex flex-wrap gap-x-6 gap-y-2 mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>Doküman No: <strong className="text-slate-800 dark:text-slate-200">FR-URT-FFD-02</strong></span>
                  <span>Revizyon: <strong className="text-slate-800 dark:text-slate-200">-</strong></span>
                  <span>Tarih: <strong className="text-slate-800 dark:text-slate-200">{formData.date}</strong></span>
                  <span>Vardiya: <strong className="text-slate-800 dark:text-slate-200">{formData.shift}</strong></span>
                </div>
              </div>
              <div className="bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 text-xs px-3 py-1.5 rounded-full font-bold border border-indigo-100">
                Makine: {formData.machineName}
              </div>
            </div>

            {/* ÜST BİLGİ ALANLARI */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-4 border-t border-slate-200 text-xs bg-white dark:bg-slate-950 p-3 rounded-md shadow-inner">
              <div className="space-y-1">
                <span className="text-slate-400 font-medium">İş Emri No:</span>
                <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                  {formData.workOrderNo || activeWorkOrder?.id_custom || "Belirtilmemiş"}
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-400 font-medium">Makine Hattı:</span>
                <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">{formData.machineName}</p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-400 font-medium">Ürün Tanımı:</span>
                <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                  {formData.productName || activeWorkOrder?.urun || "0,223 REM"}
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-400 font-medium">Markalama:</span>
                <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                  {formData.headStamp || activeWorkOrder?.markalama || "0,223 REM"}
                </p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0 relative">
            <div className="overflow-x-auto max-w-full">
              <Table className="min-w-[1200px] border-collapse text-xs select-none">
                <TableHeader className="bg-slate-100 dark:bg-slate-900 font-bold border-b border-slate-200">
                  <TableRow>
                    <TableHead className="w-[80px] text-center border-r">Kontrol Saati</TableHead>
                    <TableHead className="w-[150px] border-r">Kapsüllü Kovan Takip No</TableHead>
                    <TableHead className="w-[130px] border-r">Operatör</TableHead>
                    <TableHead className="w-[90px] text-center border-r" colSpan={2}>Kovan Mastarı</TableHead>
                    <TableHead className="w-[90px] text-center border-r" colSpan={2}>Kapsül Mastarı</TableHead>
                    <TableHead className="text-center border-r" colSpan={12}>
                      Kapsül Derinliği (mm) <span className="font-normal block text-[10px] text-slate-400">(Min: 0,05 - Max: 0,20)</span>
                    </TableHead>
                    <TableHead className="w-[70px] text-center border-r">Kamera</TableHead>
                    <TableHead className="w-[70px] text-center border-r">Göz</TableHead>
                    <TableHead className="min-w-[180px]">Ek Açıklamalar</TableHead>
                  </TableRow>
                  <TableRow className="bg-slate-50 dark:bg-slate-800 text-[10px] border-b">
                    <TableHead className="border-r"></TableHead>
                    <TableHead className="border-r"></TableHead>
                    <TableHead className="border-r"></TableHead>
                    <TableHead className="text-center font-bold text-emerald-600 w-[45px] border-r">GO (✔)</TableHead>
                    <TableHead className="text-center font-bold text-rose-600 w-[45px] border-r">NOGO (X)</TableHead>
                    <TableHead className="text-center font-bold text-emerald-600 w-[45px] border-r">GO (✔)</TableHead>
                    <TableHead className="text-center font-bold text-rose-600 w-[45px] border-r">NOGO (X)</TableHead>
                    {Array.from({ length: 12 }).map((_, i) => (
                      <TableHead key={i} className="text-center font-bold min-w-[38px] p-1 border-r text-[9px]">{i + 1}</TableHead>
                    ))}
                    <TableHead className="text-center font-bold border-r w-[70px]"> (✔)</TableHead>
                    <TableHead className="text-center font-bold border-r w-[70px]"> (✔)</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {hoursList.map((hour) => {
                    const rowData = formData.readings[hour] || {};
                    return (
                      <TableRow key={hour} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/30 border-b transition-colors">
                        {/* SAAT */}
                        <TableCell className="text-center font-bold text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 border-r py-2">
                          {hour}
                        </TableCell>
                        
                        {/* TAKİP NO */}
                        <TableCell className="border-r p-1">
                          <Input
                            value={rowData.caseFollowNo || ""}
                            onChange={(e) => handleReadingChange(hour, "caseFollowNo", e.target.value)}
                            placeholder="Takip No"
                            className="h-8 text-xs font-mono bg-white dark:bg-slate-900 border-slate-200 focus:border-indigo-400"
                          />
                        </TableCell>

                        {/* OPERATÖR */}
                        <TableCell className="border-r p-1">
                          <Input
                            value={rowData.operator || ""}
                            onChange={(e) => handleReadingChange(hour, "operator", e.target.value)}
                            className="h-8 text-xs bg-white dark:bg-slate-900 border-slate-200"
                          />
                        </TableCell>

                        {/* KOVAN GAUGE GO */}
                        <TableCell className="text-center p-1 border-r">
                          <button
                            type="button"
                            onClick={() => handleReadingChange(hour, "caseGaugeGo", !rowData.caseGaugeGo)}
                            className={cn(
                              "h-7 w-7 rounded border flex items-center justify-center mx-auto transition-all",
                              rowData.caseGaugeGo 
                                ? "bg-emerald-100 border-emerald-400 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400" 
                                : "border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30"
                            )}
                          >
                            {rowData.caseGaugeGo && <Check className="h-4 w-4 stroke-[3]" />}
                          </button>
                        </TableCell>

                        {/* KOVAN GAUGE NOGO */}
                        <TableCell className="text-center p-1 border-r">
                          <button
                            type="button"
                            onClick={() => handleReadingChange(hour, "caseGaugeNoGo", !rowData.caseGaugeNoGo)}
                            className={cn(
                              "h-7 w-7 rounded border flex items-center justify-center mx-auto transition-all",
                              rowData.caseGaugeNoGo 
                                ? "bg-rose-100 border-rose-400 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400" 
                                : "border-slate-200 hover:border-rose-300 hover:bg-rose-50/30"
                            )}
                          >
                            {rowData.caseGaugeNoGo && <X className="h-4 w-4 stroke-[3]" />}
                          </button>
                        </TableCell>

                        {/* KAPSÜL GAUGE GO */}
                        <TableCell className="text-center p-1 border-r">
                          <button
                            type="button"
                            onClick={() => handleReadingChange(hour, "primerGaugeGo", !rowData.primerGaugeGo)}
                            className={cn(
                              "h-7 w-7 rounded border flex items-center justify-center mx-auto transition-all",
                              rowData.primerGaugeGo 
                                ? "bg-emerald-100 border-emerald-400 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400" 
                                : "border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30"
                            )}
                          >
                            {rowData.primerGaugeGo && <Check className="h-4 w-4 stroke-[3]" />}
                          </button>
                        </TableCell>

                        {/* KAPSÜL GAUGE NOGO */}
                        <TableCell className="text-center p-1 border-r">
                          <button
                            type="button"
                            onClick={() => handleReadingChange(hour, "primerGaugeNoGo", !rowData.primerGaugeNoGo)}
                            className={cn(
                              "h-7 w-7 rounded border flex items-center justify-center mx-auto transition-all",
                              rowData.primerGaugeNoGo 
                                ? "bg-rose-100 border-rose-400 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400" 
                                : "border-slate-200 hover:border-rose-300 hover:bg-rose-50/30"
                            )}
                          >
                            {rowData.primerGaugeNoGo && <X className="h-4 w-4 stroke-[3]" />}
                          </button>
                        </TableCell>

                        {/* 12 ADET KAPSÜL DERİNLİĞİ INPUTU */}
                        {Array.from({ length: 12 }).map((_, idx) => {
                          const val = rowData.depths ? rowData.depths[idx] : "";
                          const numVal = parseFloat(String(val).replace(',', '.'));
                          
                          // Tolerans kontrolü: Min 0.05 - Max 0.20
                          const isOutOfTolerance = !isNaN(numVal) && (numVal < 0.05 || numVal > 0.20);
                          
                          return (
                            <TableCell key={idx} className="p-0 border-r text-center">
                              <input
                                type="text"
                                value={val || ""}
                                onChange={(e) => handleReadingChange(hour, "depths", { index: idx, val: e.target.value })}
                                className={cn(
                                  "h-9 w-full text-center border-0 bg-transparent text-xs outline-none focus:bg-indigo-50/50 dark:focus:bg-indigo-950/20 font-mono",
                                  isOutOfTolerance && "bg-rose-100 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 font-bold"
                                )}
                                placeholder="-"
                              />
                            </TableCell>
                          );
                        })}

                        {/* KAMERA KONTROL */}
                        <TableCell className="text-center p-1 border-r">
                          <button
                            type="button"
                            onClick={() => handleReadingChange(hour, "cameraControl", !rowData.cameraControl)}
                            className={cn(
                              "h-7 w-7 rounded border flex items-center justify-center mx-auto transition-all",
                              rowData.cameraControl 
                                ? "bg-emerald-100 border-emerald-400 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400" 
                                : "border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30"
                            )}
                          >
                            {rowData.cameraControl && <Check className="h-4 w-4 stroke-[3]" />}
                          </button>
                        </TableCell>

                        {/* GÖZ KONTROL */}
                        <TableCell className="text-center p-1 border-r">
                          <button
                            type="button"
                            onClick={() => handleReadingChange(hour, "visualControl", !rowData.visualControl)}
                            className={cn(
                              "h-7 w-7 rounded border flex items-center justify-center mx-auto transition-all",
                              rowData.visualControl 
                                ? "bg-emerald-100 border-emerald-400 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400" 
                                : "border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30"
                            )}
                          >
                            {rowData.visualControl && <Check className="h-4 w-4 stroke-[3]" />}
                          </button>
                        </TableCell>

                        {/* EK AÇIKLAMALAR */}
                        <TableCell className="p-1">
                          <input
                            type="text"
                            value={rowData.notes || ""}
                            onChange={(e) => handleReadingChange(hour, "notes", e.target.value)}
                            className="h-8 w-full border-0 bg-transparent text-xs px-2 outline-none focus:bg-indigo-50/50 dark:focus:bg-indigo-950/20"
                            placeholder="Açıklama girin..."
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
          
          <div className="bg-slate-50 dark:bg-slate-900 border-t p-4 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs font-semibold text-slate-500">
            <div className="flex items-center gap-1.5 text-rose-500">
              <AlertCircle className="h-4 w-4" />
              <span>Kapsül derinliği 0.05mm - 0.20mm aralığı dışında girilirse kırmızı olarak vurgulanacaktır.</span>
            </div>
            <div className="flex items-center gap-2">
              <Button onClick={handleSave} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold" disabled={isSaving}>
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                Formu Kaydet
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-lg py-20 px-4 bg-slate-50/30">
          <FileSpreadsheet className="h-12 w-12 text-slate-300 mb-4 stroke-[1.5]" />
          <h3 className="text-base font-bold text-slate-600 dark:text-slate-400">Ölçüm Formu Yüklenmedi</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm text-center">
            Yukarıdaki menüden tarih, vardiya ve yetkili olduğunuz makineyi seçerek kalite kontrol formunu açabilirsiniz.
          </p>
        </div>
      )}
    </div>
  );
}
