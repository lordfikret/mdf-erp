"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/firebase/config";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { 
  Loader2, 
  FileSpreadsheet, 
  Save, 
  ExternalLink, 
  AlertCircle,
  Folder,
  ChevronRight,
  PlusCircle,
  FileText,
  ArrowLeft,
  Settings,
  FolderPlus,
  RefreshCw,
  Clock,
  Zap,
  ArrowUpRight
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";

export default function GoogleETabloPage() {
  const { toast } = useToast();
  
  // Yetki ve Veri Altyapısı
  const { 
    currentUser, 
    hasPermission, 
    workOrders, 
    fetchWorkOrders, 
    machines, 
    fetchMachines 
  } = useStore();

  const canManageSettings = hasPermission('manage_qc_storage') || currentUser?.role === 'Admin';
  const canCreateForms = hasPermission('create_qc_storage_forms') || currentUser?.role === 'Admin';
  
  // Google Drive Bağlantı Ayarları
  const [rootFolderId, setRootFolderId] = React.useState<string>("");
  const [serviceAccountEmail, setServiceAccountEmail] = React.useState<string>("Yükleniyor...");
  const [isConfigured, setIsConfigured] = React.useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = React.useState<boolean>(false);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);

  // Klasör Gezgini State'leri
  const [currentFolderId, setCurrentFolderId] = React.useState<string>("");
  const [folderHistory, setFolderHistory] = React.useState<Array<{ id: string; name: string }>>([]);
  const [folders, setFolders] = React.useState<any[]>([]);
  const [files, setFiles] = React.useState<any[]>([]);
  const [templates, setTemplates] = React.useState<any[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [isExplorerLoading, setIsExplorerLoading] = React.useState<boolean>(false);

  // Son Doldurulan Dosyalar & Aktif İş Emri Kısayolları
  const [recentFiles, setRecentFiles] = React.useState<any[]>([]);
  const [allRootFolders, setAllRootFolders] = React.useState<any[]>([]); // Kök klasörlerin tümü (iş emri haritalaması için)

  // Aktif Düzenlenen Dosya
  const [activeFile, setActiveFile] = React.useState<any | null>(null);

  // Yeni Klasör / Yeni Form State'leri
  const [isNewFormOpen, setIsNewFormOpen] = React.useState<boolean>(false);
  const [isNewFolderOpen, setIsNewFolderOpen] = React.useState<boolean>(false);
  
  const [newFolderName, setNewFolderName] = React.useState<string>("");
  const [selectedTemplateId, setSelectedTemplateId] = React.useState<string>("");
  const [newFormName, setNewFormName] = React.useState<string>("");
  const [isCreating, setIsCreating] = React.useState<boolean>(false);

  React.useEffect(() => {
    loadConfiguration();
    fetchWorkOrders();
    fetchMachines();
    loadRecentFiles();
  }, []);

  // Modal her açıldığında şablon listesini Google Drive'dan canlı olarak tekrar çek
  React.useEffect(() => {
    if (isNewFormOpen && rootFolderId) {
      loadTemplates(rootFolderId);
    }
  }, [isNewFormOpen, rootFolderId]);

  // Şablon seçildiğinde dosya adını otomatik olarak tarihli doldur
  React.useEffect(() => {
    if (selectedTemplateId && templates.length > 0) {
      const selectedTemplate = templates.find(t => t.id === selectedTemplateId);
      if (selectedTemplate) {
        const templateName = selectedTemplate.name.replace(/\.[^/.]+$/, ""); // Uzantıyı kaldır (.xlsx veya .xls)
        const today = new Date();
        const dd = String(today.getDate()).padStart(2, '0');
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const yyyy = today.getFullYear();
        const dateStr = `${dd}.${mm}.${yyyy}`;
        
        setNewFormName(`${dateStr} - ${templateName}`);
      }
    } else {
      setNewFormName("");
    }
  }, [selectedTemplateId, templates]);

  // Son Açılan Dosyaları Yükle
  const loadRecentFiles = () => {
    try {
      const stored = localStorage.getItem("medef_recent_qc_files");
      if (stored) {
        setRecentFiles(JSON.parse(stored));
      }
    } catch (e) {
      console.error("Son açılan dosyalar okunamadı:", e);
    }
  };

  // Yeni Açılan Dosyayı Geçmişe Kaydet
  const saveRecentFile = (file: any) => {
    try {
      let current = [...recentFiles];
      current = current.filter(f => f.id !== file.id); // Varsa eskisini kaldır
      current.unshift({
        id: file.id,
        name: file.name,
        webViewLink: file.webViewLink,
        parentId: currentFolderId
      });
      current = current.slice(0, 5); // Son 5 dosya ile sınırla
      setRecentFiles(current);
      localStorage.setItem("medef_recent_qc_files", JSON.stringify(current));
    } catch (e) {
      console.error("Son açılan dosya kaydedilemedi:", e);
    }
  };

  // Konfigürasyonu yükle
  const loadConfiguration = async () => {
    setIsLoading(true);
    try {
      // 1. Kök Klasör ID'sini Firestore'dan al
      const docRef = doc(db, "qcSettings", "googleDrive");
      const docSnap = await getDoc(docRef);
      let rId = "";
      if (docSnap.exists()) {
        rId = docSnap.data().rootFolderId || "";
        setRootFolderId(rId);
        setCurrentFolderId(rId);
      }

      // 2. Servis hesabı e-postasını alalım
      try {
        const credRes = await fetch("/api/gdrive/service-account-info");
        if (credRes.ok) {
          const credData = await credRes.json();
          setServiceAccountEmail(credData.client_email || "Bilinmiyor");
        }
      } catch (e) {
        setServiceAccountEmail("Servis hesabı okunamadı");
      }

      if (rId) {
        setIsConfigured(true);
        loadFolderContents(rId);
        loadTemplates(rId);
      } else {
        setIsConfigured(false);
      }
    } catch (e) {
      console.error("Yükleme hatası:", e);
    } finally {
      setIsLoading(false);
    }
  };

  // Google Drive Şablonlarını Yükle
  const loadTemplates = async (rId: string) => {
    try {
      const foldersRes = await fetch(`/api/gdrive/list-folders?parentId=${rId}`);
      const foldersData = await foldersRes.json();
      if (!foldersRes.ok) return;

      // Klasör adı kontrolünü Türkçe ve İngilizce karakter esnekliğine göre yapalım
      const templatesFolder = foldersData.folders?.find(
        (f: any) => f.name.toLowerCase().includes("şablon") || 
                    f.name.toLowerCase().includes("sablon") || 
                    f.name.toLowerCase().includes("template")
      );

      if (templatesFolder) {
        const templatesRes = await fetch(`/api/gdrive/list-files?parentId=${templatesFolder.id}`);
        const templatesData = await templatesRes.json();
        if (templatesRes.ok) {
          setTemplates(templatesData.files || []);
        }
      } else {
        const filesRes = await fetch(`/api/gdrive/list-files?parentId=${rId}`);
        const filesData = await filesRes.json();
        if (filesRes.ok) {
          setTemplates(filesData.files || []);
        }
      }
    } catch (error) {
      console.error("Şablonlar yüklenemedi:", error);
    }
  };

  // Google Drive Klasör İçeriğini Yükle
  const loadFolderContents = async (folderId: string) => {
    if (!folderId) return;
    setIsExplorerLoading(true);
    try {
      // 1. Klasörleri listele
      const foldersRes = await fetch(`/api/gdrive/list-folders?parentId=${folderId}`);
      const foldersData = await foldersRes.json();
      if (!foldersRes.ok) {
        throw new Error(foldersData.error || "Klasör listesi alınamadı");
      }
      setFolders(foldersData.folders || []);
      
      // Kök klasördeyseniz, iş emri kısayolları için tüm klasörleri önbelleğe kaydet
      if (folderId === rootFolderId) {
        setAllRootFolders(foldersData.folders || []);
      }

      // 2. Dosyaları listele
      const filesRes = await fetch(`/api/gdrive/list-files?parentId=${folderId}`);
      const filesData = await filesRes.json();
      if (!filesRes.ok) {
        throw new Error(filesData.error || "Dosya listesi alınamadı");
      }
      setFiles(filesData.files || []);
    } catch (e: any) {
      console.error("Klasör içeriği yüklenemedi:", e);
      toast({
        title: "Hata",
        description: e.message || "Google Drive verileri yüklenemedi.",
        variant: "destructive"
      });
    } finally {
      setIsExplorerLoading(false);
    }
  };

  // Kök Klasör Ayarlarını Kaydet
  const handleSaveSettings = async () => {
    setIsSaving(true);
    try {
      const docRef = doc(db, "qcSettings", "googleDrive");
      await setDoc(docRef, { rootFolderId }, { merge: true });
      toast({
        title: "Başarılı",
        description: "Google Drive Kök Klasör ID başarıyla güncellendi."
      });
      setIsSettingsOpen(false);
      setIsConfigured(!!rootFolderId);
      if (rootFolderId) {
        setCurrentFolderId(rootFolderId);
        setFolderHistory([]);
        loadFolderContents(rootFolderId);
        loadTemplates(rootFolderId);
      }
    } catch (e: any) {
      console.error(e);
      toast({
        title: "Hata",
        description: "Ayarlar kaydedilemedi.",
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Klasöre Çift Tıklama / Girme İşlemi
  const handleNavigateToFolder = (folderId: string, folderName: string) => {
    setActiveFile(null); // Açık dosyayı kapat
    setFolderHistory(prev => [...prev, { id: currentFolderId, name: folderHistory.length === 0 ? "Kök Klasör" : folderHistory[folderHistory.length - 1].name }]);
    setCurrentFolderId(folderId);
    loadFolderContents(folderId);
  };

  // Breadcrumb Dosya Yolunda Geri Gitme
  const handleNavigateBack = (historyIndex: number) => {
    setActiveFile(null);
    if (historyIndex === -1) {
      // Kök klasöre git
      setCurrentFolderId(rootFolderId);
      setFolderHistory([]);
      loadFolderContents(rootFolderId);
    } else {
      const target = folderHistory[historyIndex];
      setCurrentFolderId(target.id);
      setFolderHistory(prev => prev.slice(0, historyIndex));
      loadFolderContents(target.id);
    }
  };

  // Yeni Klasör Oluşturma
  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    setIsCreating(true);
    try {
      const res = await fetch("/api/gdrive/create-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newFolderName.trim(), parentId: currentFolderId })
      });
      const data = await res.json();
      if (res.ok) {
        toast({ title: "Başarılı", description: "Klasör başarıyla oluşturuldu." });
        setNewFolderName("");
        setIsNewFolderOpen(false);
        loadFolderContents(currentFolderId);
      } else {
        throw new Error(data.error || "Klasör oluşturulamadı");
      }
    } catch (e: any) {
      toast({ title: "Hata", description: e.message, variant: "destructive" });
    } finally {
      setIsCreating(false);
    }
  };

  // Aktif İş Emri İçin Otomatik Google Drive Klasörü Oluşturma
  const handleCreateWorkOrderFolder = async (idCustom: string, product: string, machine: string) => {
    setIsCreating(true);
    const folderName = `İş Emri ${idCustom} - ${product} (${machine})`;
    try {
      const res = await fetch("/api/gdrive/create-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: folderName, parentId: rootFolderId })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast({ 
          title: "Başarılı", 
          description: `İş Emri klasörü otomatik oluşturuldu.` 
        });
        
        // Kök klasör listesini yenile
        await loadFolderContents(rootFolderId);
        
        // Kullanıcıyı doğrudan bu klasörün içine sok
        setFolderHistory([{ id: rootFolderId, name: "Kök Klasör" }]);
        setCurrentFolderId(data.folder.id);
        loadFolderContents(data.folder.id);
      } else {
        throw new Error(data.error || "Klasör oluşturulamadı");
      }
    } catch (e: any) {
      console.error(e);
      toast({ title: "Hata", description: e.message, variant: "destructive" });
    } finally {
      setIsCreating(false);
    }
  };

  // Yeni Form (E-Tablo Kopyası) Oluşturma
  const handleCreateForm = async () => {
    if (!selectedTemplateId || !newFormName.trim()) {
      toast({ title: "Hata", description: "Lütfen şablon seçin ve dosya adı girin.", variant: "destructive" });
      return;
    }
    setIsCreating(true);
    try {
      const res = await fetch("/api/gdrive/create-file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          templateId: selectedTemplateId, 
          newFileName: newFormName.trim(), 
          destinationFolderId: currentFolderId 
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast({ title: "Başarılı", description: "Kalite kontrol formu Google Drive'da oluşturuldu." });
        setIsNewFormOpen(false);
        setNewFormName("");
        loadFolderContents(currentFolderId);
        
        // Aç ve geçmişe ekle
        setActiveFile(data.file);
        saveRecentFile(data.file);
      } else {
        throw new Error(data.error || "Şablon kopyalanamadı.");
      }
    } catch (e: any) {
      toast({ title: "Hata", description: e.message, variant: "destructive" });
    } finally {
      setIsCreating(false);
    }
  };

  // Google Sheets URL'sini embed modunda minimalize eden yardımcı
  const getEmbedUrl = (url: string) => {
    if (!url) return "";
    const matches = url.match(/\/d\/([a-zA-Z0-9-_]+)/);
    if (matches && matches[1]) {
      return `https://docs.google.com/spreadsheets/d/${matches[1]}/edit?rm=minimal`;
    }
    return url;
  };

  // Aktif iş emirleri listesi
  const activeWorkOrders = React.useMemo(() => {
    return workOrders.filter(wo => wo.status === "Devam Ediyor");
  }, [workOrders]);

  // Belirtilen iş emri kimliğiyle eşleşen bir kök klasörün olup olmadığını kontrol eder
  const getWorkOrderFolder = (idCustom: string) => {
    if (!idCustom) return null;
    return allRootFolders.find(f => f.name.includes(idCustom)) || null;
  };

  // Hızlı Kısayoldan Klasöre Atlama
  const handleQuickJumpToFolder = (folderId: string, folderName: string) => {
    setActiveFile(null);
    setFolderHistory([{ id: rootFolderId, name: "Kök Klasör" }]);
    setCurrentFolderId(folderId);
    loadFolderContents(folderId);
  };

  if (!hasPermission('view_quality_control')) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center text-slate-500 font-semibold">
        Bu sayfayı görüntülemek için yetkiniz bulunmamaktadır.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      
      {/* 1. KURULUM EKRANI (Eğer Kök Klasör Ayarlanmadıysa) */}
      {!isConfigured ? (
        canManageSettings ? (
          <Card className="border-slate-200 bg-white shadow-md max-w-xl mx-auto mt-10">
            <CardHeader className="text-center pb-2">
              <div className="p-3 bg-emerald-50 text-emerald-600 rounded-full w-12 h-12 flex items-center justify-center mx-auto mb-2">
                <FileSpreadsheet className="h-6 w-6" />
              </div>
              <CardTitle className="text-lg font-bold">Google Drive Kalite Kontrol Depolama Kurulumu</CardTitle>
              <CardDescription>
                Kalite kontrol verilerinizi doğrudan Google Drive klasörlerinizde depolamak için aşağıdaki kurulumu tamamlayın.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              
              <Alert className="bg-blue-50/50 border-blue-200 text-blue-900">
                <AlertCircle className="h-4 w-4 text-blue-600" />
                <AlertTitle className="font-bold text-xs">Servis Hesabı Paylaşım İzni</AlertTitle>
                <AlertDescription className="text-[11px] leading-relaxed mt-1">
                  Lütfen Google Drive'ınızda kalite kontrol formları için bir ana klasör oluşturun ve bu klasörü aşağıdaki e-posta adresine **Düzenleyici (Editor)** olarak paylaştırın:
                  <div className="mt-2 p-1.5 bg-white border border-blue-100 rounded font-mono font-bold text-blue-700 text-center select-all cursor-pointer">
                    {serviceAccountEmail}
                  </div>
                </AlertDescription>
              </Alert>

              <div className="space-y-1.5 pt-2">
                <Label className="font-semibold text-slate-700">Google Drive Kök Klasör ID</Label>
                <Input 
                  value={rootFolderId} 
                  onChange={(e) => setRootFolderId(e.target.value)} 
                  placeholder="Örn: 1A2b3C4d5E6f7G8h9I0j..." 
                  className="bg-white"
                />
                <span className="text-[10px] text-slate-400">
                  Oluşturduğunuz klasörün linkindeki `/folders/` kısmından sonra gelen uzun harf/sayı dizisidir.
                </span>
              </div>

              <Button 
                onClick={handleSaveSettings} 
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                disabled={isSaving || !rootFolderId}
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                Bağlantıyı Kur ve Gezgini Başlat
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-slate-200 bg-white shadow-md max-w-md mx-auto mt-10 p-6 text-center">
            <AlertCircle className="h-10 w-10 text-amber-500 mx-auto mb-2" />
            <h3 className="font-bold text-sm text-slate-800">Sistem Bağlantısı Hazır Değil</h3>
            <p className="text-xs text-slate-500 mt-1">
              Google Drive kalite kontrol depolama bağlantısı henüz kurulmamış. Lütfen sistem yöneticinizle iletişime geçin.
            </p>
          </Card>
        )
      ) : (
        
        // 2. AKTİF DOSYA GEZGİNİ ARAYÜZÜ
        <div className="space-y-6">
          
          {/* A. GEZGİN ÜST KONTROL BARI */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-4 border rounded-lg shadow-sm dark:bg-slate-900 no-print">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
              <span 
                className="hover:text-emerald-600 cursor-pointer transition-colors"
                onClick={() => handleNavigateBack(-1)}
              >
                GKK Depolama (GDrive)
              </span>
              {folderHistory.map((folder, idx) => (
                <React.Fragment key={folder.id}>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                  <span 
                    className="hover:text-emerald-600 cursor-pointer transition-colors max-w-[120px] truncate"
                    onClick={() => handleNavigateBack(idx)}
                  >
                    {folder.name}
                  </span>
                </React.Fragment>
              ))}
              {currentFolderId !== rootFolderId && (
                <>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                  <span className="text-emerald-600 font-bold truncate max-w-[180px]">
                    Aktif Klasör
                  </span>
                </>
              )}
            </div>

            {/* İŞLEM BUTONLARI */}
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                size="icon"
                onClick={() => loadFolderContents(currentFolderId)}
                className="h-8 w-8 border-slate-200"
                disabled={isExplorerLoading}
              >
                <RefreshCw className={cn("h-4 w-4 text-slate-500", isExplorerLoading && "animate-spin")} />
              </Button>
              {canManageSettings && (
                <Button 
                  onClick={() => setIsSettingsOpen(true)} 
                  variant="outline" 
                  className="text-xs border-slate-200"
                >
                  <Settings className="h-3.5 w-3.5 mr-1.5 text-slate-500" /> Ayarlar
                </Button>
              )}
              {canManageSettings && (
                <Button 
                  onClick={() => setIsNewFolderOpen(true)}
                  variant="outline"
                  className="text-xs border-slate-200"
                >
                  <FolderPlus className="h-3.5 w-3.5 mr-1.5 text-emerald-600" /> Yeni Klasör
                </Button>
              )}
              {canCreateForms && (
                <Button 
                  onClick={() => setIsNewFormOpen(true)} 
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs"
                >
                  <PlusCircle className="h-3.5 w-3.5 mr-1.5" /> Yeni Form (Google Sheet)
                </Button>
              )}
            </div>
          </div>

          {/* DİNAMİK CANLI HIZLI KISAYOLLAR PANELİ (Sadece editör açık değilken görünür) */}
          {!activeFile && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 no-print">
              
              {/* C. AKTİF İŞ EMİRLERİ VE OTOMATİK KLASÖR OLUŞTURMA */}
              <Card className="border-slate-200 bg-white shadow-sm dark:bg-slate-900">
                <CardHeader className="pb-2 flex flex-row items-center gap-2 space-y-0">
                  <Zap className="h-4 w-4 text-amber-500 stroke-[2.5]" />
                  <div>
                    <CardTitle className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      Aktif İş Emirleri & Drive Klasörleri
                    </CardTitle>
                    <CardDescription className="text-[10px]">
                      Sistemde devam eden iş emirlerine ait Drive klasörlerine buradan 1-tıkla erişebilir veya olmayanları otomatik açabilirsiniz.
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 max-h-[220px] overflow-y-auto">
                  {activeWorkOrders.map((wo) => {
                    const folder = getWorkOrderFolder(wo.id_custom || "");
                    
                    return (
                      <div 
                        key={wo.id}
                        className="flex items-center justify-between p-2 rounded-lg border bg-slate-50/50 dark:bg-slate-800/20 text-xs"
                      >
                        <div className="space-y-0.5">
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            İş Emri {wo.id_custom}
                          </span>
                          <span className="text-[10px] text-slate-400 block truncate max-w-[180px]">
                            {wo.urun} ({wo.hat || "Makine Belirsiz"})
                          </span>
                        </div>

                        {folder ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleQuickJumpToFolder(folder.id, folder.name)}
                            className="h-8 text-[11px] border-emerald-200 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 font-bold"
                          >
                            <Folder className="h-3.5 w-3.5 mr-1" /> Klasöre Git
                          </Button>
                        ) : (
                          canManageSettings ? (
                            <Button
                              size="sm"
                              onClick={() => handleCreateWorkOrderFolder(wo.id_custom || "", wo.urun || "Bilinmiyor", wo.hat || "Bilinmiyor")}
                              className="h-8 text-[11px] bg-indigo-50 text-indigo-600 hover:bg-indigo-100 hover:text-indigo-700 font-bold"
                              disabled={isCreating}
                            >
                              <PlusCircle className="h-3.5 w-3.5 mr-1" /> Klasör Oluştur
                            </Button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">Klasör Açılmamış</span>
                          )
                        )}
                      </div>
                    );
                  })}
                  {activeWorkOrders.length === 0 && (
                    <div className="text-center text-slate-400 py-6 text-xs italic">
                      Şu anda aktif devam eden iş emri bulunmuyor.
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* D. SON AÇILAN / DÜZENLENEN FORMLAR KISAYOLU */}
              <Card className="border-slate-200 bg-white shadow-sm dark:bg-slate-900">
                <CardHeader className="pb-2 flex flex-row items-center gap-2 space-y-0">
                  <Clock className="h-4 w-4 text-emerald-500 stroke-[2.5]" />
                  <div>
                    <CardTitle className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      Son Çalışılan Formlar
                    </CardTitle>
                    <CardDescription className="text-[10px]">
                      Operatörün en son üzerinde çalıştığı 5 form dosyası. Doğrudan tıklayarak kaldığınız yerden yazmaya devam edin.
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 max-h-[220px] overflow-y-auto">
                  {recentFiles.map((file) => (
                    <div 
                      key={file.id}
                      onClick={() => setActiveFile(file)}
                      className="flex items-center justify-between p-2 rounded-lg border bg-slate-50/50 hover:bg-emerald-50/30 cursor-pointer transition-colors text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileSpreadsheet className="h-4 w-4 text-emerald-500 shrink-0" />
                        <span className="font-bold text-slate-800 dark:text-slate-200 truncate pr-2">
                          {file.name}
                        </span>
                      </div>
                      <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                  ))}
                  {recentFiles.length === 0 && (
                    <div className="text-center text-slate-400 py-6 text-xs italic">
                      Henüz geçmiş dosya kaydı bulunmuyor.
                    </div>
                  )}
                </CardContent>
              </Card>

            </div>
          )}

          {/* E. HÜCRE/KLASÖR DİZİN GÖRÜNÜMÜ VEYA EMBED EDİTÖR */}
          {activeFile ? (
            // DOSYA EDİTÖRÜ AÇIKSA
            <div className="space-y-4">
              <div className="flex justify-between items-center bg-white p-3 border rounded-lg shadow-sm dark:bg-slate-900 no-print">
                <div className="flex items-center gap-2">
                  <Button onClick={() => setActiveFile(null)} variant="outline" size="sm" className="border-slate-200">
                    <ArrowLeft className="mr-1.5 h-4 w-4" /> Kapat / Gezgine Dön
                  </Button>
                  <span className="font-bold text-xs text-slate-700 dark:text-slate-200 ml-2">
                    Düzenlenen Dosya: <span className="text-emerald-600">{activeFile.name}</span>
                  </span>
                </div>
                <Button 
                  onClick={() => window.open(activeFile.webViewLink, "_blank")} 
                  variant="outline" 
                  size="sm" 
                  className="border-slate-200 text-emerald-600 hover:bg-emerald-50"
                >
                  <ExternalLink className="mr-1.5 h-4 w-4" /> Drive'da Tam Ekran Aç
                </Button>
              </div>

              {/* DÜZENLENEBİLİR GOOGLE SHEETS IFRAME (Geliştirilmiş Ölçeklendirme ve Sığdırma) */}
              <Card className="border-slate-200 shadow-md overflow-hidden bg-slate-900">
                <CardContent className="p-0">
                  <div className="w-full overflow-hidden" style={{ height: "calc(100vh - 200px)", minHeight: "650px" }}>
                    <iframe 
                      src={getEmbedUrl(activeFile.webViewLink)}
                      className="border-none origin-top-left"
                      style={{ 
                        width: "117.6%", // 100 / 0.85 (zoomed out viewport width)
                        height: "117.6%", // 100 / 0.85
                        transform: "scale(0.85)", // Zoom out by 15% to fit more cells
                        minHeight: "765px"
                      }}
                      allowFullScreen
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : (
            
            // KLASÖR GEZGİNİ LİSTESİ
            <Card className="border-slate-200 bg-white shadow-sm dark:bg-slate-900">
              <CardHeader className="pb-2 border-b">
                <CardTitle className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Dizin İçeriği ({folderHistory.length === 0 ? "Kök Klasör" : folderHistory[folderHistory.length - 1].name})
                </CardTitle>
                <CardDescription>
                  Google Drive'daki gerçek dosya hiyerarşisi aşağıda listelenmiştir. Çift tıklayarak klasörlere girebilir, dosyalara tıklayarak düzenleyebilirsiniz.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {isExplorerLoading ? (
                  <div className="flex flex-col items-center justify-center py-24 space-y-3">
                    <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
                    <span className="text-xs text-slate-400 font-medium">Google Drive verileri taranıyor...</span>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    
                    {/* KLASÖRLER (FOLDERS) */}
                    {folders.map((folder) => (
                      <div 
                        key={folder.id}
                        onDoubleClick={() => handleNavigateToFolder(folder.id, folder.name)}
                        onClick={() => handleNavigateToFolder(folder.id, folder.name)}
                        className="flex items-center gap-3 p-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 cursor-pointer transition-colors"
                      >
                        <div className="p-2 bg-amber-50 text-amber-500 rounded dark:bg-amber-950/20 dark:text-amber-400">
                          <Folder className="h-5 w-5 fill-current" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate">{folder.name}</p>
                          <p className="text-[10px] text-slate-400">Klasör • Google Drive</p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-slate-300" />
                      </div>
                    ))}

                    {/* DOSYALAR (FILES) */}
                    {files.map((file) => {
                      // Şablon klasörünü normal dosyalarda gizleyelim (sadece şablon oluşturma kutusunda çıkması için)
                      if (file.name.toLowerCase().includes("şablon") || file.name.toLowerCase().includes("sablon") || file.name.toLowerCase().includes("template")) return null;

                      return (
                        <div 
                          key={file.id}
                          onClick={() => {
                            setActiveFile(file);
                            saveRecentFile(file);
                          }}
                          className="flex items-center gap-3 p-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 cursor-pointer transition-colors"
                        >
                          <div className="p-2 bg-emerald-50 text-emerald-600 rounded dark:bg-emerald-950/20 dark:text-emerald-400">
                            <FileSpreadsheet className="h-5 w-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate">{file.name}</p>
                            <p className="text-[10px] text-slate-400">Google E-Tablo • Düzenlemek için tıklayın</p>
                          </div>
                          <Button size="sm" variant="ghost" className="text-[10px] h-7 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50">
                            Aç
                          </Button>
                        </div>
                      );
                    })}

                    {/* BOŞ KLASÖR DURUMU */}
                    {folders.length === 0 && files.filter(f => !f.name.toLowerCase().includes("şablon") && !f.name.toLowerCase().includes("sablon") && !f.name.toLowerCase().includes("template")).length === 0 && (
                      <div className="py-20 text-center text-slate-400">
                        <Folder className="h-10 w-10 mx-auto text-slate-200 mb-2" />
                        <p className="font-semibold text-xs">Bu Klasör Boş</p>
                        <p className="text-[10px]">Gezginde henüz başka klasör veya form dosyası bulunmuyor.</p>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* F. AYARLAR DIALOG KUTUSU */}
          <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="text-sm font-bold flex items-center gap-2 border-b pb-2 text-slate-800">
                  <Settings className="h-4 w-4 text-slate-500" /> Google Drive Bağlantı Ayarları
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-3 text-xs font-semibold text-slate-700">
                <div className="p-3 bg-slate-50 border rounded text-[11px] text-slate-500 font-medium">
                  Google Drive klasörünüzü şu servis hesabı mail adresiyle **Düzenleyici (Editor)** olarak paylaştığınızdan emin olun:
                  <div className="mt-2 p-1 bg-white border font-mono font-bold text-slate-800 select-all cursor-pointer text-center">
                    {serviceAccountEmail}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Google Drive Kök Klasör ID</Label>
                  <Input 
                    value={rootFolderId} 
                    onChange={(e) => setRootFolderId(e.target.value)} 
                    placeholder="Kök klasör ID" 
                    className="bg-white"
                  />
                </div>
              </div>
              <DialogFooter className="border-t pt-3">
                <Button variant="outline" size="sm" onClick={() => setIsSettingsOpen(false)}>İptal</Button>
                <Button onClick={handleSaveSettings} size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold" disabled={isSaving}>
                  Kaydet
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* G. YENİ KLASÖR OLUŞTURMA DIALOG KUTUSU */}
          <Dialog open={isNewFolderOpen} onOpenChange={setIsNewFolderOpen}>
            <DialogContent className="max-w-xs">
              <DialogHeader>
                <DialogTitle className="text-sm font-bold flex items-center gap-2 border-b pb-2 text-emerald-600">
                  <FolderPlus className="h-4 w-4" /> Yeni Klasör Oluştur
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-3 py-2 text-xs font-semibold text-slate-700">
                <div className="space-y-1.5">
                  <Label>Klasör Adı</Label>
                  <Input 
                    value={newFolderName} 
                    onChange={(e) => setNewFolderName(e.target.value)} 
                    placeholder="Örn: 0,223 REM Kapsül Çakma" 
                    className="bg-white"
                  />
                </div>
              </div>
              <DialogFooter className="border-t pt-3">
                <Button variant="outline" size="sm" onClick={() => setIsNewFolderOpen(false)}>İptal</Button>
                <Button onClick={handleCreateFolder} size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold" disabled={isCreating || !newFolderName.trim()}>
                  {isCreating ? "Oluşturuluyor..." : "Oluştur"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* H. YENİ FORM OLUŞTURMA DIALOG KUTUSU */}
          <Dialog open={isNewFormOpen} onOpenChange={setIsNewFormOpen}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="text-sm font-bold flex items-center gap-2 border-b pb-2 text-emerald-600">
                  <PlusCircle className="h-4 w-4" /> Yeni Form (Google Sheet) Oluştur
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2 text-xs font-semibold text-slate-700">
                
                <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded text-[11px] text-emerald-800 font-medium">
                  Gezginde `_Şablonlar` adında bir klasör oluşturup içerisine şablon Excel/Google Sheet dosyalarını koyarsanız, o şablonlar otomatik olarak aşağıdaki listede belirecektir.
                </div>

                <div className="space-y-1.5">
                  <Label>Şablon Seçin</Label>
                  <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}>
                    <SelectTrigger className="bg-white"><SelectValue placeholder="Şablon Dosyası Seçin" /></SelectTrigger>
                    <SelectContent>
                      {templates.map(t => (
                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                      ))}
                      {templates.length === 0 && (
                        <SelectItem value="none" disabled>Lütfen önce _Şablonlar klasörüne şablon ekleyin</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Oluşturulacak Dosya Adı</Label>
                  <Input 
                    value={newFormName} 
                    onChange={(e) => setNewFormName(e.target.value)} 
                    placeholder="Örn: 2026-07-13 - Gündüz Vardiyası" 
                    className="bg-white"
                  />
                  <span className="text-[10px] text-slate-400 block font-normal leading-tight">
                    Şablon Google Drive'da kopyalanacak ve bu isimle kaydedilerek aktif klasörün altına yerleştirilecektir.
                  </span>
                </div>
              </div>
              <DialogFooter className="border-t pt-3">
                <Button variant="outline" size="sm" onClick={() => setIsNewFormOpen(false)}>İptal</Button>
                <Button onClick={handleCreateForm} size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold" disabled={isCreating || !selectedTemplateId || !newFormName.trim()}>
                  {isCreating ? "Dosya Kopyalanıyor..." : "Formu Oluştur ve Aç"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </div>
  );
}
