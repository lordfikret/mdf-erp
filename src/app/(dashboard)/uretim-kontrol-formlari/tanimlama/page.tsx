"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/firebase/config";
import { collection, doc, getDocs, setDoc, deleteDoc, writeBatch } from "firebase/firestore";
import { Loader2, Plus, Edit, Trash2, Settings, PlusCircle, Check, Search, RefreshCw, FileText, Folder, FolderPlus, Eye, Layout, Info, ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// Varsayılan klasör listesi
const DEFAULT_FOLDERS = [
  { id: "genel", name: "Genel" },
  { id: "kapsul-cakma", name: "Kapsül Çakma" },
  { id: "fisek-uretim", name: "Fişek Üretim" },
  { id: "paketleme-ve-dolum", name: "Paketleme ve Dolum" }
];

// Şablon listesi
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
    folderId: "kapsul-cakma",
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
    folderId: "fisek-uretim",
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
    folderId: "fisek-uretim",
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
    folderId: "paketleme-ve-dolum",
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
    folderId: "paketleme-ve-dolum",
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
    folderId: "paketleme-ve-dolum",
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
    folderId: "kapsul-cakma",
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
    folderId: "paketleme-ve-dolum",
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
    folderId: "kapsul-cakma",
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

/* ─────────────────────────────────────────────
   Performanslı Parametre Düzenleme Satırı (Local State)
   ───────────────────────────────────────────── */
interface ParameterRowProps {
  p: any;
  idx: number;
  parametersCount: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onChange: (field: string, val: any) => void;
  onRemove: () => void;
}

const ParameterRow: React.FC<ParameterRowProps> = ({
  p,
  idx,
  parametersCount,
  onMoveUp,
  onMoveDown,
  onChange,
  onRemove
}) => {
  const [localKey, setLocalKey] = React.useState(p.key);
  const [localName, setLocalName] = React.useState(p.name);
  const [localMin, setLocalMin] = React.useState(p.min || "");
  const [localMax, setLocalMax] = React.useState(p.max || "");
  const [localCount, setLocalCount] = React.useState(p.count || 1);

  React.useEffect(() => {
    setLocalKey(p.key);
  }, [p.key]);

  React.useEffect(() => {
    setLocalName(p.name);
  }, [p.name]);

  React.useEffect(() => {
    setLocalMin(p.min || "");
  }, [p.min]);

  React.useEffect(() => {
    setLocalMax(p.max || "");
  }, [p.max]);

  React.useEffect(() => {
    setLocalCount(p.count || 1);
  }, [p.count]);

  const handleBlurKey = () => {
    if (localKey !== p.key) {
      onChange("key", localKey);
    }
  };

  const handleBlurName = () => {
    if (localName !== p.name) {
      onChange("name", localName);
    }
  };

  const handleBlurMin = () => {
    if (localMin !== p.min) {
      onChange("min", localMin);
    }
  };

  const handleBlurMax = () => {
    if (localMax !== p.max) {
      onChange("max", localMax);
    }
  };

  const handleBlurCount = () => {
    if (localCount !== p.count) {
      onChange("count", localCount);
    }
  };

  return (
    <div className="flex gap-2 items-center bg-white p-2 rounded border text-xs justify-between">
      {/* Sıralama Butonları */}
      <div className="flex flex-col gap-0.5 border-r pr-1.5 no-print">
        <button
          type="button"
          onClick={onMoveUp}
          disabled={idx === 0}
          className="h-3 w-4 p-0 text-slate-400 hover:text-indigo-600 disabled:opacity-20 flex items-center justify-center transition-colors"
          title="Yukarı Kaydır"
        >
          <ChevronDown className="h-3 w-3 rotate-180" />
        </button>
        <button
          type="button"
          onClick={onMoveDown}
          disabled={idx === parametersCount - 1}
          className="h-3 w-4 p-0 text-slate-400 hover:text-indigo-600 disabled:opacity-20 flex items-center justify-center transition-colors"
          title="Aşağı Kaydır"
        >
          <ChevronDown className="h-3 w-3" />
        </button>
      </div>

      {/* Değişken (Key) */}
      <div className="flex-1 max-w-[120px]">
        <Input
          placeholder="Değişken"
          value={localKey}
          onChange={(e) => setLocalKey(e.target.value)}
          onBlur={handleBlurKey}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className="h-7 text-[10px] font-mono"
          disabled={p.key === "notes"}
        />
      </div>

      {/* Görünen Sütun Adı (Name) */}
      <div className="flex-1">
        <Input
          placeholder="Görünen Sütun Adı"
          value={localName}
          onChange={(e) => setLocalName(e.target.value)}
          onBlur={handleBlurName}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className="h-7 text-[10px] font-bold"
        />
      </div>

      {/* Tip Seçimi (Type) */}
      <div className="w-[110px]">
        <Select 
          value={p.type} 
          onValueChange={(val: any) => onChange("type", val)}
          disabled={p.key === "notes"}
        >
          <SelectTrigger className="h-7 text-[9px] bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="text-xs">
            <SelectItem value="text">Metin Girişi</SelectItem>
            <SelectItem value="boolean">Onay (✔)</SelectItem>
            <SelectItem value="go_nogo">GO / NOGO</SelectItem>
            <SelectItem value="number_array">Ölçüm Serisi</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Ölçüm Serisi Detayları */}
      {p.type === "number_array" && (
        <div className="flex items-center gap-1 w-[150px] border-l pl-1">
          <span className="text-[8px] text-muted-foreground">N:</span>
          <Input
            type="number"
            value={localCount}
            onChange={(e) => setLocalCount(parseInt(e.target.value) || 1)}
            onBlur={handleBlurCount}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            className="h-7 w-8 text-center text-[10px] p-0"
          />
          <span className="text-[8px] text-muted-foreground">Min:</span>
          <Input
            placeholder="Min"
            value={localMin}
            onChange={(e) => setLocalMin(e.target.value)}
            onBlur={handleBlurMin}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            className="h-7 w-10 text-center text-[9px] p-0"
          />
          <span className="text-[8px] text-muted-foreground">Max:</span>
          <Input
            placeholder="Max"
            value={localMax}
            onChange={(e) => setLocalMax(e.target.value)}
            onBlur={handleBlurMax}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            className="h-7 w-10 text-center text-[9px] p-0"
          />
        </div>
      )}

      {/* Sil Butonu */}
      {p.key !== "notes" ? (
        <Button size="icon" variant="ghost" onClick={onRemove} className="h-7 w-7 text-rose-500 hover:text-rose-700 hover:bg-rose-50">
          <Trash2 className="h-3 w-3" />
        </Button>
      ) : (
        <div className="w-7 h-7" />
      )}
    </div>
  );
};

export default function FormTanimlamaPage() {
  const { machines, fetchMachines, dataLoaded, hasPermission } = useStore();
  const { toast } = useToast();
  const router = useRouter();
  
  const [templates, setTemplates] = React.useState<any[]>([]);
  const [folders, setFolders] = React.useState<any[]>([]);
  const [activeFolderId, setActiveFolderId] = React.useState<string>("all");
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [searchQuery, setSearchQuery] = React.useState<string>("");
  
  // Dialog/Modal State
  const [isOpen, setIsOpen] = React.useState<boolean>(false);
  const [isFolderDialogOpen, setIsFolderDialogOpen] = React.useState<boolean>(false);
  const [newFolderName, setNewFolderName] = React.useState<string>("");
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
  const [selectedFolderId, setSelectedFolderId] = React.useState<string>("genel");
  const [parameters, setParameters] = React.useState<any[]>([]);
  const [hasOperator, setHasOperator] = React.useState<boolean>(true);
  const [hasControlDate, setHasControlDate] = React.useState<boolean>(true);

  // Preview Form State (Simulated variables)
  const [previewValues, setPreviewValues] = React.useState<Record<string, any>>({});

  React.useEffect(() => {
    if (dataLoaded && !hasPermission('qc_define_template')) {
      toast({
        title: "Yetkisiz Erişim",
        description: "Form tanımlama yetkiniz bulunmamaktadır.",
        variant: "destructive"
      });
      router.replace("/uretim-kontrol-formlari/giris");
    }
  }, [dataLoaded, hasPermission, router, toast]);

  React.useEffect(() => {
    fetchMachines();
    loadTemplatesAndFolders();
  }, [fetchMachines]);

  const loadTemplatesAndFolders = async () => {
    setIsLoading(true);
    try {
      // 1. Klasörleri Çek
      const foldersSnapshot = await getDocs(collection(db, "qcFormFolders"));
      let folderList = foldersSnapshot.docs.map(doc => doc.data());
      if (foldersSnapshot.empty) {
        for (const f of DEFAULT_FOLDERS) {
          await setDoc(doc(db, "qcFormFolders", f.id), f);
        }
        folderList = DEFAULT_FOLDERS;
      }
      folderList.sort((a: any, b: any) => a.name.localeCompare(b.name));
      setFolders(folderList);

      // 2. Şablonları Çek
      const qSnapshot = await getDocs(collection(db, "qcFormDefinitions"));
      if (qSnapshot.empty) {
        await handleRestoreDefaults(true);
      } else {
        const list = qSnapshot.docs.map(doc => doc.data());
        list.sort((a: any, b: any) => a.documentNo.localeCompare(b.documentNo));
        setTemplates(list);
        setIsLoading(false);
      }
    } catch (error) {
      console.error("Şablon veya klasörler yüklenirken hata:", error);
      toast({
        title: "Hata",
        description: "Veriler yüklenirken hata oluştu.",
        variant: "destructive"
      });
      setIsLoading(false);
    }
  };

  const handleCreateFolder = async () => {
    if (!hasPermission('manage_qc_storage')) {
      toast({ title: "Yetkisiz İşlem", description: "Klasör oluşturma yetkiniz bulunmamaktadır.", variant: "destructive" });
      return;
    }
    if (!newFolderName.trim()) return;
    const folderId = newFolderName.trim().toLowerCase().replace(/\s+/g, "-");
    const newFolder = { id: folderId, name: newFolderName.trim() };

    if (folders.some(folder => folder.id === folderId)) {
      toast({ title: "Klasör zaten var", description: "Aynı isimde başka bir klasör bulunuyor.", variant: "destructive" });
      return;
    }
    
    try {
      await setDoc(doc(db, "qcFormFolders", folderId), newFolder);
      toast({
        title: "Başarılı",
        description: `"${newFolderName}" klasörü oluşturuldu.`
      });
      setNewFolderName("");
      setIsFolderDialogOpen(false);
      loadTemplatesAndFolders();
    } catch (e) {
      console.error(e);
      toast({
        title: "Hata",
        description: "Klasör eklenirken bir hata oluştu.",
        variant: "destructive"
      });
    }
  };

  const handleDeleteFolder = async (folderId: string, folderName: string) => {
    if (!hasPermission('manage_qc_storage')) {
      toast({ title: "Yetkisiz İşlem", description: "Klasör silme yetkiniz bulunmamaktadır.", variant: "destructive" });
      return;
    }
    if (folderId === "genel") {
      toast({ title: "Hata", description: "Genel klasörü silinemez.", variant: "destructive" });
      return;
    }
    if (!confirm(`"${folderName}" klasörünü silmek istediğinize emin misiniz? Bu klasörün içindeki formlar 'Genel' klasörüne taşınacaktır.`)) {
      return;
    }

    try {
      // Klasördeki formları Genel klasörüne taşıyalım
      const batch = writeBatch(db);
      const affectedTemplates = templates.filter(t => t.folderId === folderId);
      affectedTemplates.forEach(t => {
        const docRef = doc(db, "qcFormDefinitions", t.id);
        batch.update(docRef, { folderId: "genel" });
      });
      
      // Klasör dokümanını silelim
      batch.delete(doc(db, "qcFormFolders", folderId));
      await batch.commit();

      toast({
        title: "Klasör Silindi",
        description: `Klasör silindi ve içerisindeki ${affectedTemplates.length} şablon Genel klasörüne taşındı.`
      });
      
      if (activeFolderId === folderId) {
        setActiveFolderId("all");
      }
      loadTemplatesAndFolders();
    } catch (e) {
      console.error(e);
    }
  };

  const handleRestoreDefaults = async (silent = false) => {
    if (!hasPermission('qc_define_template')) {
      toast({ title: "Yetkisiz İşlem", description: "Varsayılan şablonları değiştirme yetkiniz bulunmamaktadır.", variant: "destructive" });
      return;
    }
    if (!silent && !confirm("Tüm şablonları sıfırlamak istiyor musunuz? Mevcut düzenlemeleriniz silinecektir.")) {
      return;
    }
    
    setIsLoading(true);
    try {
      const batch = writeBatch(db);
      
      // Temizle
      const qSnapshot = await getDocs(collection(db, "qcFormDefinitions"));
      qSnapshot.docs.forEach(doc => {
        batch.delete(doc.ref);
      });
      
      // Klasörleri sıfırla
      const foldersSnapshot = await getDocs(collection(db, "qcFormFolders"));
      foldersSnapshot.docs.forEach(doc => {
        batch.delete(doc.ref);
      });

      DEFAULT_FOLDERS.forEach(f => {
        batch.set(doc(db, "qcFormFolders", f.id), f);
      });

      DEFAULT_TEMPLATES.forEach(t => {
        batch.set(doc(db, "qcFormDefinitions", t.id), t);
      });
      
      await batch.commit();
      
      if (!silent) {
        toast({
          title: "Başarılı",
          description: "Fabrika şablonları ve klasörleri yüklendi."
        });
      }
      
      setFolders(DEFAULT_FOLDERS);
      setTemplates(DEFAULT_TEMPLATES);
    } catch (e) {
      console.error(e);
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
      setSelectedFolderId(template.folderId || "genel");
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
      setSelectedFolderId(activeFolderId !== "all" ? activeFolderId : "genel");
      setSelectedMachineIds([]);
      setParameters([
        { key: "notes", name: "Ek Açıklamalar", type: "text" }
      ]);
    }
    setPreviewValues({});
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

  const handleMoveParameterUp = (index: number) => {
    if (index === 0) return;
    setParameters(prev => {
      const list = [...prev];
      const temp = list[index];
      list[index] = list[index - 1];
      list[index - 1] = temp;
      return list;
    });
  };

  const handleMoveParameterDown = (index: number) => {
    if (index === parameters.length - 1) return;
    setParameters(prev => {
      const list = [...prev];
      const temp = list[index];
      list[index] = list[index + 1];
      list[index + 1] = temp;
      return list;
    });
  };

  const handleParameterChange = (index: number, field: string, value: any) => {
    setParameters(prev => prev.map((p, i) => {
      if (i === index) {
        return { ...p, [field]: value };
      }
      return p;
    }));
  };

  const handleMoveTemplate = async (template: any, targetFolderId: string) => {
    if (!hasPermission('qc_define_template')) {
      toast({ title: "Yetkisiz İşlem", description: "Şablon taşıma yetkiniz bulunmamaktadır.", variant: "destructive" });
      return;
    }
    try {
      const updated = { ...template, folderId: targetFolderId };
      await setDoc(doc(db, "qcFormDefinitions", template.id), updated);
      toast({
        title: "Taşındı",
        description: `Form "${folders.find(f => f.id === targetFolderId)?.name || 'Genel'}" klasörüne taşındı.`
      });
      loadTemplatesAndFolders();
    } catch (e) {
      console.error(e);
    }
  };

  const handleSave = async () => {
    if (!hasPermission('qc_define_template')) {
      toast({ title: "Yetkisiz İşlem", description: "Şablon kaydetme yetkiniz bulunmamaktadır.", variant: "destructive" });
      return;
    }
    if (!documentNo.trim() || !documentName.trim()) {
      toast({
        title: "Hata",
        description: "Lütfen Doküman No ve Doküman Adı giriniz.",
        variant: "destructive"
      });
      return;
    }

    const templateId = documentNo.trim().replace(/\s+/g, "-");
    const cleanParameters = parameters
      .filter(p => p && typeof p.name === "string" && p.name.trim() !== "")
      .map(p => ({ ...p, key: String(p.key || "").trim(), name: p.name.trim() }))
      .filter(p => p.key);

    const duplicate = templates.find(template =>
      template.documentNo?.trim().toLocaleLowerCase("tr-TR") === documentNo.trim().toLocaleLowerCase("tr-TR")
      && template.id !== editingTemplate?.id
    );
    if (duplicate) {
      toast({ title: "Doküman numarası kullanımda", description: "Aynı doküman numarasına sahip ikinci bir şablon oluşturulamaz.", variant: "destructive" });
      return;
    }

    const newTemplate = {
      id: templateId,
      documentNo: documentNo.trim(),
      documentName: documentName.trim(),
      revisionNo: revisionNo.trim(),
      revisionDate: revisionDate.trim(),
      releaseDate: releaseDate.trim(),
      techDrawNo: techDrawNo.trim(),
      productName: productName.trim(),
      folderId: selectedFolderId,
      machineIds: selectedMachineIds,
      parameters: cleanParameters
    };

    try {
      await setDoc(doc(db, "qcFormDefinitions", templateId), newTemplate);
      
      if (editingTemplate && editingTemplate.id !== templateId) {
        await deleteDoc(doc(db, "qcFormDefinitions", editingTemplate.id));
      }

      toast({
        title: "Başarılı",
        description: "Şablon kaydedildi."
      });
      setIsOpen(false);
      loadTemplatesAndFolders();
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
    if (!hasPermission('qc_define_template')) {
      toast({ title: "Yetkisiz İşlem", description: "Şablon silme yetkiniz bulunmamaktadır.", variant: "destructive" });
      return;
    }
    if (confirm("Bu form şablonunu silmek istediğinize emin misiniz?")) {
      try {
        await deleteDoc(doc(db, "qcFormDefinitions", templateId));
        toast({
          title: "Başarılı",
          description: "Şablon silindi."
        });
        loadTemplatesAndFolders();
      } catch (error) {
        console.error(error);
      }
    }
  };

  // Arama ve Klasör filtresi
  const filteredTemplates = templates.filter(t => {
    const matchesSearch = t.documentNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          t.documentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (t.productName && t.productName.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesFolder = activeFolderId === "all" || t.folderId === activeFolderId;
    return matchesSearch && matchesFolder;
  });

  if (!dataLoaded.machines || isLoading) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* BAŞLIK VE HIZLI EYLEMLER */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Settings className="h-6 w-6 text-indigo-600" /> Kalite Kontrol Şablon Tanımlamaları
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Form yapılarını, ölçüm kolonlarını, klasörleri yönetin ve canlı önizleme ile tasarlayın.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => handleRestoreDefaults(false)} className="text-slate-600 hover:text-slate-900 text-xs">
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Varsayılanları Sıfırla
          </Button>
          <Button onClick={() => setIsFolderDialogOpen(true)} variant="outline" size="sm" className="text-xs">
            <FolderPlus className="mr-1.5 h-3.5 w-3.5 text-emerald-600" /> Klasör Oluştur
          </Button>
          <Button onClick={() => handleOpenDialog()} size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Yeni Form Tanımla
          </Button>
        </div>
      </div>

      {/* KLASÖRLER (SEKMELER/SIDEBAR) */}
      <div className="flex flex-wrap gap-2 items-center bg-slate-50 p-2.5 rounded-lg border">
        <Button
          variant={activeFolderId === "all" ? "default" : "ghost"}
          size="sm"
          onClick={() => setActiveFolderId("all")}
          className="text-xs h-8"
        >
          <Layout className="h-3.5 w-3.5 mr-1" /> Tüm Şablonlar ({templates.length})
        </Button>
        
        {folders.map(f => {
          const count = templates.filter(t => t.folderId === f.id).length;
          return (
            <div key={f.id} className="flex items-center gap-1 group">
              <Button
                variant={activeFolderId === f.id ? "default" : "ghost"}
                size="sm"
                onClick={() => setActiveFolderId(f.id)}
                className="text-xs h-8"
              >
                <Folder className="h-3.5 w-3.5 mr-1 text-amber-500" /> {f.name} ({count})
              </Button>
              {f.id !== "genel" && (
                <button 
                  onClick={() => handleDeleteFolder(f.id, f.name)}
                  className="opacity-0 group-hover:opacity-100 hover:text-red-600 text-slate-400 p-1 transition-opacity"
                  title="Klasörü Sil"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* ARAMA BARI */}
      <div className="flex items-center space-x-2 bg-white p-3 rounded-lg border shadow-sm max-w-md">
        <Search className="h-4 w-4 text-muted-foreground" />
        <Input 
          type="text" 
          placeholder="Doküman No, form adı veya ürün arayın..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="border-0 focus-visible:ring-0 h-8 p-0 text-xs"
        />
      </div>

      {/* ŞABLON KARTLARI IZGARASI - DAHA UFACIK VE KOMPAKT */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {filteredTemplates.map((t) => (
          <Card key={t.id} className="border-slate-200 bg-white hover:shadow-md transition-shadow flex flex-col justify-between text-xs">
            <CardHeader className="p-3 border-b bg-slate-50/50 space-y-1">
              <div className="flex justify-between items-center">
                <Badge variant="outline" className="font-mono text-[8px] font-bold text-indigo-600 border-indigo-200 bg-indigo-50/20 px-1 py-0 h-4">
                  {t.documentNo}
                </Badge>
                <span className="text-[9px] text-slate-500 font-mono">
                  Rev: {t.revisionNo}
                </span>
              </div>
              <CardTitle className="text-xs font-bold text-slate-800 line-clamp-2 mt-1 leading-tight min-h-[30px]" title={t.documentName}>
                {t.documentName}
              </CardTitle>
              <div className="flex justify-between text-[9px] text-slate-400 font-mono">
                <span>Yayım: {t.releaseDate || "—"}</span>
                <span>Resim: {t.techDrawNo || "—"}</span>
              </div>
            </CardHeader>
            <CardContent className="p-3 flex-1 flex flex-col justify-between space-y-2 text-[10px]">
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Ürün:</span>
                  <span className="font-medium text-slate-700 truncate max-w-[100px]">{t.productName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Kolonlar:</span>
                  <span className="font-bold text-indigo-600">{t.parameters?.length || 0} Alan</span>
                </div>
                <div className="space-y-0.5">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 text-[9px]">Klasör:</span>
                    <Select 
                      value={t.folderId || "genel"} 
                      onValueChange={(val) => handleMoveTemplate(t, val)}
                    >
                      <SelectTrigger className="h-4.5 text-[8px] px-1 bg-white border-slate-200 w-24 py-0">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {folders.map(f => (
                          <SelectItem key={f.id} value={f.id} className="text-[9px]">
                            📁 {f.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-0.5">
                  <span className="text-slate-400 text-[9px]">Makineler:</span>
                  <div className="flex flex-wrap gap-0.5 max-h-[35px] overflow-y-auto pt-0.5">
                    {t.machineIds && t.machineIds.map((mid: string) => {
                      const mName = machines.find(m => m.id === mid)?.name || mid;
                      return (
                        <Badge key={mid} variant="secondary" className="bg-slate-100 text-slate-600 text-[8px] font-normal py-0 px-1 border-0">
                          {mName}
                        </Badge>
                      );
                    })}
                    {(!t.machineIds || t.machineIds.length === 0) && (
                      <span className="text-slate-400 italic text-[8px]">Tümü yetkili</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-1 pt-2 border-t border-slate-100">
                <Button size="sm" variant="ghost" onClick={() => handleOpenDialog(t)} className="text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 text-[9px] px-1.5 h-6">
                  <Edit className="h-3 w-3 mr-0.5" /> Düzenle
                </Button>
                <Button size="sm" variant="ghost" onClick={() => handleDelete(t.id)} className="text-rose-600 hover:text-rose-800 hover:bg-rose-50 text-[9px] px-1.5 h-6">
                  <Trash2 className="h-3 w-3 mr-0.5" /> Sil
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}

        {filteredTemplates.length === 0 && (
          <div className="col-span-full bg-white p-8 text-center text-muted-foreground italic border rounded-lg">
            Bu klasörde henüz form tanımlanmamış veya arama sonucuna uygun kayıt yok.
          </div>
        )}
      </div>

      {/* KLASÖR OLUŞTURMA DİALOG */}
      <Dialog open={isFolderDialogOpen} onOpenChange={setIsFolderDialogOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-800 flex items-center gap-1.5">
              <FolderPlus className="h-5 w-5 text-emerald-600" />
              Yeni Klasör Oluştur
            </DialogTitle>
            <DialogDescription className="text-xs">
              Kalite kontrol formlarını gruplandırmak için bir klasör adı girin.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-3 text-xs">
            <div className="space-y-1">
              <Label>Klasör Adı</Label>
              <Input 
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Örn: Fişek Optik Kontrol"
                className="h-8 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsFolderDialogOpen(false)} className="text-xs">İptal</Button>
            <Button onClick={handleCreateFolder} size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">Oluştur</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DÜZENLEME VE ÖNİZLEME DİALOG MODAL (ÇİFT BÖLMELİ - SPLIT VIEW) */}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-[95vw] w-[1300px] max-h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-4 border-b bg-slate-50/50 flex flex-row items-center justify-between">
            <div>
              <DialogTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
                <FileText className="h-5 w-5 text-indigo-600" />
                {editingTemplate ? `${editingTemplate.documentNo} Şablonunu Düzenle & Önizle` : "Yeni Şablon Form Tanımla"}
              </DialogTitle>
              <DialogDescription className="text-[10px]">
                Sol bölmeden form yapısını yapılandırın; sağ bölmeden canlı form giriş önizlemesini anlık inceleyin.
              </DialogDescription>
            </div>
          </DialogHeader>

          <div className="flex-1 flex overflow-hidden min-h-[500px]">
            {/* SOL BÖLME: EDİTÖR */}
            <div className="flex-1 p-5 overflow-y-auto border-r space-y-5 max-w-[50%]">
              <span className="font-bold text-slate-800 text-xs block border-b pb-1">1. Şablon Bilgileri</span>
              
              {/* ANTET YAPILANDIRMASI */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold">Doküman Numarası</Label>
                  <Input value={documentNo} onChange={(e) => setDocumentNo(e.target.value)} placeholder="örn: FR-URT-FFD-02" className="h-8 text-xs font-mono" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold">Bulunduğu Klasör</Label>
                  <Select value={selectedFolderId} onValueChange={setSelectedFolderId}>
                    <SelectTrigger className="h-8 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {folders.map(f => (
                        <SelectItem key={f.id} value={f.id} className="text-xs">📁 {f.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 col-span-2">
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
                <div className="space-y-1 col-span-2">
                  <Label className="text-[10px] font-bold">Ürün Tanımı (Product)</Label>
                  <Input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="örn: 0,223 REM" className="h-8 text-xs" />
                </div>
              </div>


              {/* MAKİNE SEÇİMİ */}
              <div className="space-y-2">
                <Label className="font-bold text-slate-700 text-xs">Doldurmaya Yetkili Makineler</Label>
                <div className="flex flex-wrap gap-1 p-2 border rounded bg-slate-50 max-h-[100px] overflow-y-auto">
                  {machines.map(m => {
                    const isSelected = selectedMachineIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleToggleMachine(m.id)}
                        className={cn(
                          "text-[9px] px-2 py-0.5 rounded-full border transition-all flex items-center gap-1",
                          isSelected 
                            ? "bg-indigo-50 border-indigo-300 text-indigo-700 font-bold" 
                            : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50"
                        )}
                      >
                        {m.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SÜTUN DÜZENLEYİCİ */}
              <div className="space-y-3">
                <div className="flex justify-between items-center border-b pb-1">
                  <span className="font-bold text-slate-800 text-xs">2. Form Giriş Alanları</span>
                  <Button size="sm" onClick={handleAddParameter} className="bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] h-6 px-2">
                    <PlusCircle className="mr-1 h-3 w-3" /> Sütun Ekle
                  </Button>
                </div>

                <div className="space-y-2 border p-2 rounded bg-slate-50 max-h-[280px] overflow-y-auto">
                  {parameters.map((p, idx) => (
                    <ParameterRow
                      key={p.key}
                      p={p}
                      idx={idx}
                      parametersCount={parameters.length}
                      onMoveUp={() => handleMoveParameterUp(idx)}
                      onMoveDown={() => handleMoveParameterDown(idx)}
                      onChange={(field, val) => handleParameterChange(idx, field, val)}
                      onRemove={() => handleRemoveParameter(idx)}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* SAĞ BÖLME: YATAY CANLI ÖNİZLEME (LANDSCAPE PREVIEW PANEL) */}
            <div className="w-[60%] bg-slate-100 p-5 overflow-y-auto flex flex-col items-center">
              <div className="w-full max-w-[100%] sticky top-0 bg-slate-100 z-10 pb-2 mb-2 flex justify-between items-center border-b border-slate-200">
                <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                  <Eye className="h-4 w-4 text-indigo-600" /> Yatay Canlı Şablon Önizlemesi (A4 Yatay Biçim)
                </span>
                <Badge className="bg-indigo-600 text-[10px] text-white">Yatay Düzen</Badge>
              </div>

              {/* A4 YATAY KAĞIT GÖRÜNÜMÜ */}
              <div className="w-full bg-white border border-slate-300 shadow-md p-6 text-[10px] space-y-4 font-sans rounded-sm min-h-[450px]">
                {/* GERÇEKÇİ LOGOLU ANTET TABLOSU */}
                <div className="grid grid-cols-4 border border-slate-400 text-center font-bold bg-white">
                  <div className="p-2 border-r border-slate-400 flex items-center justify-center col-span-1 h-14 bg-white">
                    <img src="/MEDEF_LOGO.png" alt="MEDEF Logo" className="h-10 object-contain" />
                  </div>
                  <div className="p-2 border-r border-slate-400 flex flex-col justify-center col-span-2 text-xs text-slate-800">
                    <span className="font-bold tracking-wide">{documentName || "FORM BAŞLIĞI"}</span>
                    {productName && <span className="text-[10px] font-normal text-slate-500 mt-1">Ürün: {productName}</span>}
                  </div>
                  <div className="p-2 text-left text-[8px] flex flex-col justify-center space-y-0.5 col-span-1 font-mono text-slate-700 bg-slate-50/50">
                    <div className="border-b border-slate-200 pb-0.5"><span className="font-bold text-slate-500">Dok. No:</span> {documentNo || "—"}</div>
                    <div className="border-b border-slate-200 pb-0.5"><span className="font-bold text-slate-500">Rev:</span> {revisionNo}</div>
                    <div><span className="font-bold text-slate-500">Yayım:</span> {releaseDate || "—"}</div>
                  </div>
                </div>

                {/* FORM ÜST BİLGİLERİ */}
                <div className="grid grid-cols-4 gap-2 bg-slate-50 p-2.5 rounded border border-slate-200 text-[9px] text-slate-600">
                  <div>
                    <span className="text-slate-400 block font-semibold">Tarih / Saat:</span>
                    <div className="font-mono mt-0.5 font-bold text-slate-700">14.07.2026 19:00:00</div>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-semibold">Hat / Makine:</span>
                    <div className="font-bold mt-0.5 text-slate-700">
                      {selectedMachineIds.length > 0 
                        ? machines.find(m => m.id === selectedMachineIds[0])?.name 
                        : "Seçili Makine Yok"}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-semibold">Operatör:</span>
                    <div className="font-bold mt-0.5 text-slate-700">Ali Yılmaz (Önizleme)</div>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-semibold">Teknik Resim No:</span>
                    <div className="font-mono mt-0.5 font-bold text-slate-700">{techDrawNo || "—"}</div>
                  </div>
                </div>

                {/* SÜTUN GİRİŞLERİ - YATAY DÜZEN (HORIZONTAL METRIC GRID) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  {parameters.map((p) => {
                    if (p.type === "number_array") {
                      const count = p.count || 5;
                      const dummyArray = Array.from({ length: count });
                      return (
                        <div key={p.key} className="space-y-1.5 p-2 bg-white rounded border border-slate-200 shadow-sm col-span-2">
                          <div className="flex justify-between items-center border-b pb-1 mb-1">
                            <span className="font-bold text-slate-800 text-[11px]">{p.name}</span>
                            {p.min && p.max && (
                              <span className="text-[8px] text-indigo-600 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded font-mono font-semibold">
                                Sınırlar: {p.min} - {p.max} mm
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {dummyArray.map((_, i) => {
                              const val = previewValues[`${p.key}_${i}`] || "";
                              const isOutOfRange = p.min && p.max && val !== "" && (parseFloat(val) < parseFloat(p.min) || parseFloat(val) > parseFloat(p.max));
                              return (
                                <div key={i} className="flex flex-col items-center">
                                  <span className="text-[7px] text-slate-400 mb-0.5 font-mono">Örnek {i+1}</span>
                                  <input 
                                    type="number" 
                                    placeholder="0.00"
                                    value={val}
                                    onChange={(e) => setPreviewValues(prev => ({ ...prev, [`${p.key}_${i}`]: e.target.value }))}
                                    className={cn(
                                      "h-7 w-11 border rounded text-center text-[10px] font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500",
                                      isOutOfRange ? "bg-red-50 border-red-300 text-red-700 font-bold" : "bg-white border-slate-200"
                                    )}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }

                    if (p.type === "go_nogo") {
                      const val = previewValues[p.key];
                      return (
                        <div key={p.key} className="flex justify-between items-center p-2 bg-white rounded border border-slate-200 shadow-sm">
                          <span className="font-bold text-slate-800 text-[10px]">{p.name}</span>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewValues(prev => ({ ...prev, [p.key]: "GO" }))}
                              className={cn(
                                "px-2.5 py-1 text-[9px] font-bold rounded border transition-colors",
                                val === "GO" 
                                  ? "bg-green-600 border-green-600 text-white" 
                                  : "bg-white border-slate-200 text-green-600 hover:bg-green-50"
                              )}
                            >
                              GO (✔)
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreviewValues(prev => ({ ...prev, [p.key]: "NOGO" }))}
                              className={cn(
                                "px-2.5 py-1 text-[9px] font-bold rounded border transition-colors",
                                val === "NOGO" 
                                  ? "bg-red-600 border-red-600 text-white" 
                                  : "bg-white border-slate-200 text-red-600 hover:bg-red-50"
                              )}
                            >
                              NO GO (X)
                            </button>
                          </div>
                        </div>
                      );
                    }

                    if (p.type === "boolean") {
                      const val = !!previewValues[p.key];
                      return (
                        <div key={p.key} className="flex justify-between items-center p-2 bg-white rounded border border-slate-200 shadow-sm">
                          <span className="font-bold text-slate-800 text-[10px]">{p.name}</span>
                          <input 
                            type="checkbox"
                            checked={val}
                            onChange={(e) => setPreviewValues(prev => ({ ...prev, [p.key]: e.target.checked }))}
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                        </div>
                      );
                    }

                    // default is text
                    return (
                      <div key={p.key} className="space-y-1 p-2 bg-white rounded border border-slate-200 shadow-sm col-span-2">
                        <Label className="font-bold text-slate-800 text-[10px] block">{p.name}</Label>
                        <input 
                          type="text" 
                          placeholder="Örnek metin girin..."
                          value={previewValues[p.key] || ""}
                          onChange={(e) => setPreviewValues(prev => ({ ...prev, [p.key]: e.target.value }))}
                          className="h-7 w-full border border-slate-200 rounded px-2 text-[10px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="border-t p-4 flex justify-between items-center bg-slate-50/50">
            <span className="text-[10px] text-muted-foreground italic">Kaydetmeden önce canlı önizlemeden kontrollerinizi doğrulayın.</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsOpen(false)} className="text-xs">İptal</Button>
              <Button onClick={handleSave} size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs">Şablonu Kaydet</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
