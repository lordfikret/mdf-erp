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
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/firebase/config";
import { collection, doc, getDocs, setDoc, deleteDoc, writeBatch } from "firebase/firestore";
import { Loader2, Plus, Edit, Trash2, Settings, PlusCircle, Check, Search, RefreshCw, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// Şablon listesi (Kullanıcının ilettiği Excel dosyalarına göre dolduruldu)
const DEFAULT_TEMPLATES = [
  {
    id: "FR-URT-FFD-02",
    documentNo: "FR-URT-FFD-02",
    documentName: "0,223 REM KAPSÜL ÇAKMA VE PERÇİNLEME KALİTE KONTROL FORMU",
    revisionNo: "00",
    revisionDate: "-",
    releaseDate: "26.03.2025",
    techDrawNo: "100115-M09-002-R00",
    productName: "0,223 REM",
    machineIds: [],
    parameters: [
      { key: "caseFollowNo", name: "Kapsüllü Kovan Takip No", type: "text" },
      { key: "caseGauge", name: "Kovan Mastarı (GO/NOGO)", type: "go_nogo" },
      { key: "primerGauge", name: "Kapsül Mastarı (GO/NOGO)", type: "go_nogo" },
      { key: "depths", name: "Kapsül Derinliği (mm) [12 Ölçüm]", type: "number_array", count: 12, min: "0.05", max: "0.20" },
      { key: "cameraControl", name: "Kamera Kontrol (GO/NOGO)", type: "go_nogo" },
      { key: "visualControl", name: "Göz Kontrol (GO/NOGO)", type: "go_nogo" },
      { key: "notes", name: "Ek Açıklamalar", type: "text" }
    ]
  },
  {
    id: "FR-URT-FFD-07",
    documentNo: "FR-URT-FFD-07",
    documentName: "0,223 REM FİŞEK KALİTE KONTROL FORMU",
    revisionNo: "00",
    revisionDate: "-",
    releaseDate: "26.03.2025",
    techDrawNo: "100115-M09-002-R00",
    productName: "0,223 REM",
    machineIds: [],
    parameters: [
      { key: "bulletFollowNo", name: "Fişek Takip No", type: "text" },
      { key: "weighingCheck", name: "Tartım Kontrolü (GO/NOGO)", type: "go_nogo" },
      { key: "bulletDiameter", name: "Çekirdek Çapı (mm) [5 Ölçüm]", type: "number_array", count: 5, min: "5.68", max: "5.70" },
      { key: "bulletLength", name: "Fişek Boyu (mm) [5 Ölçüm]", type: "number_array", count: 5, min: "56.40", max: "57.40" },
      { key: "leakageTest", name: "Sızdırmazlık Testi (GO/NOGO)", type: "go_nogo" },
      { key: "visualControl", name: "Görsel Göz Kontrolü (GO/NOGO)", type: "go_nogo" },
      { key: "notes", name: "Ek Açıklamalar", type: "text" }
    ]
  },
  {
    id: "FR-URT-FFD-08",
    documentNo: "FR-URT-FFD-08",
    documentName: "0,223 REM FİŞEK OPTİK KALİTE KONTROL FORMU",
    revisionNo: "00",
    revisionDate: "-",
    releaseDate: "26.03.2025",
    techDrawNo: "100115-M09-002-R00",
    productName: "0,223 REM",
    machineIds: [],
    parameters: [
      { key: "opticalFollowNo", name: "Optik Takip No", type: "text" },
      { key: "deformedEnd", name: "Kovan Uç Formu Deforme (Adet)", type: "text" },
      { key: "crackedCase", name: "Kovan Çatlak (Adet)", type: "text" },
      { key: "thinGroove", name: "Tırnak İnce (Adet)", type: "text" },
      { key: "incorrectPrimer", name: "Kapsül Hatalı Çakılmış (Adet)", type: "text" },
      { key: "shortLength", name: "Fişek Boyu Kısa (Adet)", type: "text" },
      { key: "scratchedCase", name: "Kovan Yüzeyi Çizik (Adet)", type: "text" },
      { key: "scratchedFmj", name: "Çekirdek Yüzeyi Çizik (Adet)", type: "text" },
      { key: "deformedPrimer", name: "Kapsül Deforme / Çizik (Adet)", type: "text" },
      { key: "scratchedGroove", name: "Tırnak Çizik (Adet)", type: "text" },
      { key: "lacqueringProblem", name: "Kapsül Laklama Hatası (Adet)", type: "text" },
      { key: "burrHeadstamp", name: "Marka Çizik / Çapak (Adet)", type: "text" },
      { key: "packagingQty", name: "Paketleme Adedi", type: "text" },
      { key: "notes", name: "Ek Açıklamalar", type: "text" }
    ]
  },
  {
    id: "FR-URT-FFD-09",
    documentNo: "FR-URT-FFD-09",
    documentName: "0,223 REM TARTIM DOĞRULAMA FORMU",
    revisionNo: "00",
    revisionDate: "-",
    releaseDate: "26.03.2025",
    techDrawNo: "100115-M09-002-R00",
    productName: "0,223 REM",
    machineIds: [],
    parameters: [
      { key: "scaleNo", name: "Terazi / Tartım No", type: "text" },
      { key: "calibrationVerify", name: "Kalibrasyon Doğrulama (GO/NOGO)", type: "go_nogo" },
      { key: "stdWeight", name: "Standart Ağırlık (g)", type: "text" },
      { key: "measuredWeight", name: "Ölçülen Ağırlık (g)", type: "text" },
      { key: "deviation", name: "Sapma Miktarı (g)", type: "text" },
      { key: "resultStatus", name: "Sonuç Kararı (GO/NOGO)", type: "go_nogo" },
      { key: "notes", name: "Ek Açıklamalar", type: "text" }
    ]
  },
  {
    id: "FR-URT-FFD-11",
    documentNo: "FR-URT-FFD-11",
    documentName: "0,223 REM PAKETLEME KALİTE KONTROL FORMU",
    revisionNo: "00",
    revisionDate: "-",
    releaseDate: "26.03.2025",
    techDrawNo: "100115-M09-002-R00",
    productName: "0,223 REM",
    machineIds: [],
    parameters: [
      { key: "packagingFollowNo", name: "Paketleme Takip No", type: "text" },
      { key: "boxLabelCheck", name: "Kutu Etiket Kontrolü (GO/NOGO)", type: "go_nogo" },
      { key: "desiccantCheck", name: "Nem Alıcı Jel Varlığı (GO/NOGO)", type: "go_nogo" },
      { key: "lotNoCheck", name: "Koli Etiketi ve Lot No Kontrolü (GO/NOGO)", type: "go_nogo" },
      { key: "qtyCount", name: "Paketlenen Adet Bilgisi", type: "text" },
      { key: "notes", name: "Ek Açıklamalar", type: "text" }
    ]
  },
  {
    id: "FR-URT-FFD-13",
    documentNo: "FR-URT-FFD-13",
    documentName: "0,223 REM DOLUM MAKİNASI ÜRETİM ADETLERİ KAYIT FORMU",
    revisionNo: "00",
    revisionDate: "-",
    releaseDate: "26.03.2025",
    techDrawNo: "100115-M09-002-R00",
    productName: "0,223 REM",
    machineIds: [],
    parameters: [
      { key: "workOrderNo", name: "İş Emri Numarası", type: "text" },
      { key: "shift", name: "Vardiya", type: "text" },
      { key: "producedQty", name: "Dolum Yapılan Üretim Adedi", type: "text" },
      { key: "downtimeCode", name: "Varsa Duruş Kodu", type: "text" },
      { key: "downtimeDuration", name: "Duruş Süresi (Dakika)", type: "text" },
      { key: "notes", name: "Ek Açıklamalar", type: "text" }
    ]
  },
  {
    id: "FR-URT-FFD-14",
    documentNo: "FR-URT-FFD-14",
    documentName: "0,223 REM KAPSÜL ÇAKMA MAKİNASI ÜRETİM ADETLERİ FORMU",
    revisionNo: "00",
    revisionDate: "-",
    releaseDate: "26.03.2025",
    techDrawNo: "100115-M09-002-R00",
    productName: "0,223 REM",
    machineIds: [],
    parameters: [
      { key: "workOrderNo", name: "İş Emri Numarası", type: "text" },
      { key: "shift", name: "Vardiya", type: "text" },
      { key: "producedQty", name: "Çakılan Kapsül Adedi", type: "text" },
      { key: "downtimeCode", name: "Duruş Kodu", type: "text" },
      { key: "downtimeDuration", name: "Duruş Süresi (Dakika)", type: "text" },
      { key: "notes", name: "Ek Açıklamalar", type: "text" }
    ]
  },
  {
    id: "FR-URT-FFD-14-TARTIM",
    documentNo: "FR-URT-FFD-14-TARTIM",
    documentName: "0,223 REM TARTIM ADET FORMU",
    revisionNo: "00",
    revisionDate: "-",
    releaseDate: "26.03.2025",
    techDrawNo: "100115-M09-002-R00",
    productName: "0,223 REM",
    machineIds: [],
    parameters: [
      { key: "workOrderNo", name: "İş Emri Numarası", type: "text" },
      { key: "shift", name: "Vardiya", type: "text" },
      { key: "producedQty", name: "Tartılan Ürün Adedi", type: "text" },
      { key: "downtimeCode", name: "Duruş Kodu", type: "text" },
      { key: "downtimeDuration", name: "Duruş Süresi (Dakika)", type: "text" },
      { key: "notes", name: "Ek Açıklamalar", type: "text" }
    ]
  },
  {
    id: "FR-URT-FFD-17",
    documentNo: "FR-URT-FFD-17",
    documentName: "0,223 REM LAKLAMA MAKİNASI ÜRETİM ADETLERİ KAYIT FORMU",
    revisionNo: "00",
    revisionDate: "-",
    releaseDate: "26.03.2025",
    techDrawNo: "100115-M09-002-R00",
    productName: "0,223 REM",
    machineIds: [],
    parameters: [
      { key: "workOrderNo", name: "İş Emri Numarası", type: "text" },
      { key: "shift", name: "Vardiya", type: "text" },
      { key: "producedQty", name: "Laklanan Ürün Adedi", type: "text" },
      { key: "downtimeCode", name: "Duruş Kodu", type: "text" },
      { key: "downtimeDuration", name: "Duruş Süresi (Dakika)", type: "text" },
      { key: "notes", name: "Ek Açıklamalar", type: "text" }
    ]
  }
];

export default function FormTanimlamaPage() {
  const { machines, fetchMachines, dataLoaded } = useStore();
  const { toast } = useToast();
  
  const [templates, setTemplates] = React.useState<any[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [searchQuery, setSearchQuery] = React.useState<string>("");
  
  // Dialog/Modal State
  const [isOpen, setIsOpen] = React.useState<boolean>(false);
  const [editingTemplate, setEditingTemplate] = React.useState<any | null>(null);

  // Form Fields State
  const [documentNo, setDocumentNo] = React.useState("");
  const [documentName, setDocumentName] = React.useState("");
  const [revisionNo, setRevisionNo] = React.useState("00");
  const [revisionDate, setRevisionDate] = React.useState("-");
  const [releaseDate, setReleaseDate] = React.useState("");
  const [techDrawNo, setTechDrawNo] = React.useState("");
  const [productName, setProductName] = React.useState("0,223 REM");
  const [selectedMachineIds, setSelectedMachineIds] = React.useState<string[]>([]);
  const [parameters, setParameters] = React.useState<any[]>([]);

  React.useEffect(() => {
    fetchMachines();
    loadTemplates();
  }, [fetchMachines]);

  const loadTemplates = async () => {
    setIsLoading(true);
    try {
      const qSnapshot = await getDocs(collection(db, "qcFormDefinitions"));
      if (qSnapshot.empty) {
        // Eğer veritabanı tamamen boşsa varsayılan şablonları ekleyelim
        await handleRestoreDefaults(true);
      } else {
        const list = qSnapshot.docs.map(doc => doc.data());
        // Doküman numarasına göre sıralı gösterelim
        list.sort((a: any, b: any) => a.documentNo.localeCompare(b.documentNo));
        setTemplates(list);
        setIsLoading(false);
      }
    } catch (error) {
      console.error("Şablonlar yüklenirken hata:", error);
      toast({
        title: "Hata",
        description: "Form tanımlamaları yüklenirken bir hata oluştu.",
        variant: "destructive"
      });
      setIsLoading(false);
    }
  };

  const handleRestoreDefaults = async (silent = false) => {
    if (!silent && !confirm("Tüm form tanımlama şablonlarını fabrika ayarlarına sıfırlamak istiyor musunuz? Mevcut düzenlemeleriniz kaybolacaktır.")) {
      return;
    }
    
    setIsLoading(true);
    try {
      const batch = writeBatch(db);
      
      // Önce mevcutları silelim (silent değilse veya sıfırlama istenmişse)
      const qSnapshot = await getDocs(collection(db, "qcFormDefinitions"));
      qSnapshot.docs.forEach(doc => {
        batch.delete(doc.ref);
      });
      
      // Varsayılanları yazalım
      DEFAULT_TEMPLATES.forEach(t => {
        const docRef = doc(db, "qcFormDefinitions", t.id);
        batch.set(docRef, t);
      });
      
      await batch.commit();
      
      if (!silent) {
        toast({
          title: "Başarılı",
          description: "Tüm form tanımlama şablonları başarıyla yüklendi."
        });
      }
      
      setTemplates(DEFAULT_TEMPLATES);
    } catch (e) {
      console.error("Varsayılan şablon yükleme hatası:", e);
      toast({
        title: "Hata",
        description: "Varsayılan şablonlar yüklenirken hata oluştu.",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenDialog = (template: any | null = null) => {
    if (template) {
      setEditingTemplate(template);
      setDocumentNo(template.documentNo || "");
      setDocumentName(template.documentName || "");
      setRevisionNo(template.revisionNo || "00");
      setRevisionDate(template.revisionDate || "-");
      setReleaseDate(template.releaseDate || "");
      setTechDrawNo(template.techDrawNo || "");
      setProductName(template.productName || "0,223 REM");
      setSelectedMachineIds(template.machineIds || []);
      setParameters(template.parameters || []);
    } else {
      setEditingTemplate(null);
      setDocumentNo("");
      setDocumentName("");
      setRevisionNo("00");
      setRevisionDate("-");
      setReleaseDate("");
      setTechDrawNo("");
      setProductName("0,223 REM");
      setSelectedMachineIds([]);
      setParameters([
        { key: "notes", name: "Ek Açıklamalar", type: "text" }
      ]);
    }
    setIsOpen(true);
  };

  const handleToggleMachine = (machineId: string) => {
    setSelectedMachineIds(prev => 
      prev.includes(machineId)
        ? prev.filter(id => id !== machineId)
        : [...prev, machineId]
    );
  };

  const handleAddParameter = () => {
    const newKey = `param_${Date.now()}`;
    setParameters(prev => [
      ...prev,
      { key: newKey, name: `Ölçüm Alanı ${prev.length + 1}`, type: "text", count: 1, min: "", max: "" }
    ]);
  };

  const handleRemoveParameter = (index: number) => {
    setParameters(prev => prev.filter((_, i) => i !== index));
  };

  const handleParameterChange = (index: number, field: string, value: any) => {
    setParameters(prev => prev.map((p, i) => {
      if (i === index) {
        return { ...p, [field]: value };
      }
      return p;
    }));
  };

  const handleSave = async () => {
    if (!documentNo.trim() || !documentName.trim()) {
      toast({
        title: "Hata",
        description: "Lütfen Doküman No ve Doküman Adı giriniz.",
        variant: "destructive"
      });
      return;
    }

    const templateId = documentNo.trim().replace(/\s+/g, "-");
    const cleanParameters = parameters.filter(p => p.name.trim() !== "");

    const newTemplate = {
      id: templateId,
      documentNo: documentNo.trim(),
      documentName: documentName.trim(),
      revisionNo: revisionNo.trim(),
      revisionDate: revisionDate.trim(),
      releaseDate: releaseDate.trim(),
      techDrawNo: techDrawNo.trim(),
      productName: productName.trim(),
      machineIds: selectedMachineIds,
      parameters: cleanParameters
    };

    try {
      await setDoc(doc(db, "qcFormDefinitions", templateId), newTemplate);
      
      // Eğer eski ID değiştiyse ve eski kayıt varsa onu silelim
      if (editingTemplate && editingTemplate.id !== templateId) {
        await deleteDoc(doc(db, "qcFormDefinitions", editingTemplate.id));
      }

      toast({
        title: "Başarılı",
        description: "Şablon başarıyla kaydedildi."
      });
      setIsOpen(false);
      loadTemplates();
    } catch (error) {
      console.error("Kaydetme hatası:", error);
      toast({
        title: "Hata",
        description: "Şablon kaydedilirken hata oluştu.",
        variant: "destructive"
      });
    }
  };

  const handleDelete = async (templateId: string) => {
    if (confirm("Bu form şablonunu silmek istediğinize emin misiniz? Bu işlem geri alınamaz.")) {
      try {
        await deleteDoc(doc(db, "qcFormDefinitions", templateId));
        toast({
          title: "Başarılı",
          description: "Şablon başarıyla silindi."
        });
        loadTemplates();
      } catch (error) {
        console.error("Silme hatası:", error);
        toast({
          title: "Hata",
          description: "Şablon silinirken hata oluştu.",
          variant: "destructive"
        });
      }
    }
  };

  // Arama filtresi
  const filteredTemplates = templates.filter(t => 
    t.documentNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.documentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (t.productName && t.productName.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  if (!dataLoaded.machines || isLoading) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Settings className="h-6 w-6 text-indigo-600" /> Kalite Kontrol Şablon Tanımlamaları
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Operatörlerin dijital form giriş ekranlarında doldurdukları form tasarımlarını buradan yapılandırın.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => handleRestoreDefaults(false)} className="text-slate-600 hover:text-slate-900 text-xs">
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Varsayılanları Yükle
          </Button>
          <Button onClick={() => handleOpenDialog()} size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs">
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Yeni Form Tanımla
          </Button>
        </div>
      </div>

      <div className="flex items-center space-x-2 bg-white p-3 rounded-lg border shadow-sm max-w-md">
        <Search className="h-4 w-4 text-muted-foreground" />
        <Input 
          type="text" 
          placeholder="Doküman No veya Form Adı ile ara..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="border-0 focus-visible:ring-0 h-8 p-0 text-xs"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredTemplates.map((t) => (
          <Card key={t.id} className="border-slate-200 bg-white hover:shadow-md transition-shadow flex flex-col justify-between">
            <CardHeader className="pb-3 border-b bg-slate-50/50">
              <div className="flex justify-between items-start">
                <Badge variant="outline" className="font-mono text-[10px] font-bold text-indigo-600 border-indigo-200 bg-indigo-50/30">
                  {t.documentNo}
                </Badge>
                <div className="text-[10px] text-slate-500 font-mono">
                  Rev: {t.revisionNo}
                </div>
              </div>
              <CardTitle className="text-sm font-bold text-slate-800 line-clamp-2 mt-2 leading-tight min-h-[36px]">
                {t.documentName}
              </CardTitle>
              <CardDescription className="text-[10px] flex justify-between pt-1">
                <span>Yayım: {t.releaseDate || "—"}</span>
                <span>T.Resim: {t.techDrawNo || "—"}</span>
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 flex-1 flex flex-col justify-between text-xs space-y-4">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Ürün Tanımı:</span>
                  <span className="font-medium text-slate-800">{t.productName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Ölçüm Sütunları:</span>
                  <span className="font-bold text-indigo-600">{t.parameters?.length || 0} Parametre</span>
                </div>
                <div className="space-y-1">
                  <span className="text-muted-foreground text-[10px]">İlişkili Makineler:</span>
                  <div className="flex flex-wrap gap-1">
                    {t.machineIds && t.machineIds.map((mid: string) => {
                      const mName = machines.find(m => m.id === mid)?.name || mid;
                      return (
                        <Badge key={mid} variant="secondary" className="bg-slate-100 text-slate-700 text-[9px] font-medium py-0 px-1.5 border">
                          {mName}
                        </Badge>
                      );
                    })}
                    {(!t.machineIds || t.machineIds.length === 0) && (
                      <span className="text-muted-foreground italic text-[10px]">Tüm makineler doldurabilir</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-1.5 pt-3 border-t">
                <Button size="sm" variant="ghost" onClick={() => handleOpenDialog(t)} className="text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 text-xs px-2 h-8">
                  <Edit className="h-3.5 w-3.5 mr-1" /> Düzenle
                </Button>
                <Button size="sm" variant="ghost" onClick={() => handleDelete(t.id)} className="text-rose-600 hover:text-rose-800 hover:bg-rose-50 text-xs px-2 h-8">
                  <Trash2 className="h-3.5 w-3.5 mr-1" /> Sil
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}

        {filteredTemplates.length === 0 && (
          <div className="col-span-full bg-white p-8 text-center text-muted-foreground italic border rounded-lg">
            Arama kriterine uygun form şablonu bulunamadı.
          </div>
        )}
      </div>

      {/* DETAY MODAL DİALOG */}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-800 flex items-center gap-2 border-b pb-2">
              <FileText className="h-5 w-5 text-indigo-600" />
              {editingTemplate ? `${editingTemplate.documentNo} Şablonunu Düzenle` : "Yeni Şablon Form Tanımla"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Formun antet bilgilerini ve veri girişi yapılacak olan ölçüm alanlarını (sütunlarını) yapılandırın.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* ANTET BİLGİLERİ */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4 bg-slate-50 border rounded-md text-xs">
              <div className="space-y-1">
                <Label className="text-[10px] font-bold">Doküman Numarası</Label>
                <Input value={documentNo} onChange={(e) => setDocumentNo(e.target.value)} placeholder="örn: FR-URT-FFD-02" className="h-8 text-xs font-mono" />
              </div>
              <div className="space-y-1 col-span-1 md:col-span-2">
                <Label className="text-[10px] font-bold">Form Başlığı / Doküman Adı</Label>
                <Input value={documentName} onChange={(e) => setDocumentName(e.target.value)} placeholder="örn: 0,223 REM FİŞEK KALİTE KONTROL FORMU" className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold">Revizyon No</Label>
                <Input value={revisionNo} onChange={(e) => setRevisionNo(e.target.value)} className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold">Revizyon Tarihi</Label>
                <Input value={revisionDate} onChange={(e) => setRevisionDate(e.target.value)} className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold">Yayım Tarihi</Label>
                <Input value={releaseDate} onChange={(e) => setReleaseDate(e.target.value)} placeholder="örn: 26.03.2025" className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold">Teknik Resim No</Label>
                <Input value={techDrawNo} onChange={(e) => setTechDrawNo(e.target.value)} placeholder="örn: 100115-M09-002-R00" className="h-8 text-xs" />
              </div>
              <div className="space-y-1 col-span-1 md:col-span-2">
                <Label className="text-[10px] font-bold">Ürün Tanımı (Product)</Label>
                <Input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="örn: 0,223 REM" className="h-8 text-xs" />
              </div>
            </div>

            {/* MAKİNE YETKİLENDİRME */}
            <div className="space-y-2">
              <Label className="font-bold text-slate-700 text-xs">Bu Formu Doldurmaya Yetkili Makineler</Label>
              <div className="flex flex-wrap gap-1.5 p-3 border rounded-md bg-slate-50/50 max-h-[120px] overflow-y-auto">
                {machines.map(m => {
                  const isSelected = selectedMachineIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleToggleMachine(m.id)}
                      className={cn(
                        "text-[10px] px-2 py-1 rounded-full border transition-all flex items-center gap-1",
                        isSelected 
                          ? "bg-indigo-50 border-indigo-300 text-indigo-700 font-bold" 
                          : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      {isSelected && <Check className="h-2.5 w-2.5" />}
                      {m.name}
                    </button>
                  );
                })}
              </div>
              <p className="text-[9px] text-muted-foreground">Herhangi bir makine seçmezseniz, form tüm makinelerde doldurulabilir olacaktır.</p>
            </div>

            {/* PARAMETRELER (ÖLÇÜM ALANLARI) */}
            <div className="space-y-4">
              <div className="flex justify-between items-center border-b pb-2">
                <span className="font-bold text-slate-700 text-xs">Ölçüm Sütunları ve Form Parametreleri</span>
                <Button size="sm" onClick={handleAddParameter} className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-7 px-2">
                  <PlusCircle className="mr-1 h-3.5 w-3.5" /> Sütun Ekle
                </Button>
              </div>

              <div className="space-y-2 border p-2 rounded-md bg-slate-100 max-h-[300px] overflow-y-auto">
                {parameters.map((p, idx) => (
                  <div key={p.key} className="flex gap-2 items-center bg-white p-2 rounded border text-xs justify-between">
                    <div className="flex-1 max-w-[160px]">
                      <Input
                        placeholder="Değişken Adı (örn: ceketCap)"
                        value={p.key}
                        onChange={(e) => handleParameterChange(idx, "key", e.target.value)}
                        className="h-7 text-[10px] font-mono"
                        disabled={p.key === "notes"}
                      />
                    </div>
                    <div className="flex-1">
                      <Input
                        placeholder="Görünen Sütun Adı (örn: Çekirdek Çapı)"
                        value={p.name}
                        onChange={(e) => handleParameterChange(idx, "name", e.target.value)}
                        className="h-7 text-[10px] font-bold"
                      />
                    </div>

                    <div className="w-[130px]">
                      <Select 
                        value={p.type} 
                        onValueChange={(val: any) => handleParameterChange(idx, "type", val)}
                        disabled={p.key === "notes"}
                      >
                        <SelectTrigger className="h-7 text-[10px] bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="text" className="text-[10px]">Metin Girişi (Text)</SelectItem>
                          <SelectItem value="boolean" className="text-[10px]">Onay Kutusu (Go ✔)</SelectItem>
                          <SelectItem value="go_nogo" className="text-[10px]">Çift Buton (GO/NOGO)</SelectItem>
                          <SelectItem value="number_array" className="text-[10px]">Ölçüm Serisi (N adet sayı)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* DİNAMİK PARAMETRE AYARLARI */}
                    {p.type === "number_array" && (
                      <div className="flex items-center gap-1 w-[180px] border-l pl-2">
                        <span className="text-[9px] text-muted-foreground">Adet:</span>
                        <Input
                          type="number"
                          value={p.count || 1}
                          onChange={(e) => handleParameterChange(idx, "count", parseInt(e.target.value) || 1)}
                          className="h-7 w-10 text-center text-[10px]"
                        />
                        <span className="text-[9px] text-muted-foreground">Min:</span>
                        <Input
                          placeholder="Min"
                          value={p.min || ""}
                          onChange={(e) => handleParameterChange(idx, "min", e.target.value)}
                          className="h-7 w-12 text-center text-[10px]"
                        />
                        <span className="text-[9px] text-muted-foreground">Max:</span>
                        <Input
                          placeholder="Max"
                          value={p.max || ""}
                          onChange={(e) => handleParameterChange(idx, "max", e.target.value)}
                          className="h-7 w-12 text-center text-[10px]"
                        />
                      </div>
                    )}

                    {p.key !== "notes" ? (
                      <Button size="icon" variant="ghost" onClick={() => handleRemoveParameter(idx)} className="h-7 w-7 text-rose-500 hover:text-rose-700 hover:bg-rose-50">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : (
                      <div className="w-7 h-7" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter className="border-t pt-4">
            <Button variant="outline" size="sm" onClick={() => setIsOpen(false)} className="text-xs">İptal</Button>
            <Button onClick={handleSave} size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs">Şablonu Kaydet</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
