"use client"

import * as React from "react"
import { useStore, type PartMapping } from "@/lib/store"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { 
  MoreHorizontal, 
  PlusCircle, 
  Loader2, 
  Trash2, 
  Edit3, 
  Search, 
  Layers, 
  Tag, 
  Component, 
  Bookmark
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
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
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/hooks/use-toast"
import _ from "lodash"

const SECTIONS = [
  "Örs",
  "Cup",
  "Leadcore",
  "FMJ Pres",
  "Kovan Pres",
  "Tırnak Açma",
];

const DEFAULT_BRANDS = ["ARDA", "AKS", "Diğer"];

const PartDialog = ({
  part,
  onSave,
  onCancel,
}: {
  part?: PartMapping | null,
  onSave: (data: Omit<PartMapping, 'id'>) => Promise<void>,
  onCancel: () => void,
}) => {
  const { toast } = useToast();
  const isEditing = !!part;

  const [section, setSection] = React.useState(part?.section || "");
  const [partName, setPartName] = React.useState(part?.partName || "");
  const [partPrefix, setPartPrefix] = React.useState(part?.partPrefix || "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!section || !partName || !partPrefix) {
      toast({ title: "Eksik Bilgi", description: "Lütfen Bölüm, Parça Adı ve Parça Ön Eki alanlarını doldurun.", variant: "destructive" });
      return;
    }
    await onSave({ section, partName, partPrefix });
    onCancel();
  };

  return (
    <DialogContent className="sm:max-w-lg border-slate-200">
      <form onSubmit={handleSubmit}>
        <DialogHeader className="space-y-1">
          <div className="flex items-center gap-2 text-indigo-600">
            <Component className="h-5 w-5" />
            <DialogTitle className="text-lg font-bold">{isEditing ? 'Parça Tanımını Düzenle' : 'Yeni Parça Tanımla'}</DialogTitle>
          </div>
          <DialogDescription className="text-xs text-slate-500">
            Kalıp ve zımba takibinde kullanılacak yeni parça adı ve sabit kod ön ekini tanımlayın.
          </DialogDescription>
        </DialogHeader>

        <div className="py-5 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="section" className="text-xs font-semibold text-slate-700">Bölüm <span className="text-red-500">*</span></Label>
            <Select value={section} onValueChange={setSection}>
              <SelectTrigger id="section" className="h-9 text-xs"><SelectValue placeholder="Bölüm Seçin" /></SelectTrigger>
              <SelectContent>
                {SECTIONS.map(s => <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="partName" className="text-xs font-semibold text-slate-700">Parça Adı <span className="text-red-500">*</span></Label>
            <Input id="partName" value={partName} onChange={e => setPartName(e.target.value)} placeholder="Örn: Kalıp Zımbası, Şekillendirme Kalıbı" className="h-9 text-xs" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="partPrefix" className="text-xs font-semibold text-slate-700">Parça Ön Eki (Kod Başlığı) <span className="text-red-500">*</span></Label>
            <Input id="partPrefix" value={partPrefix} onChange={e => setPartPrefix(e.target.value.toUpperCase())} placeholder="Örn: 42PC, KZ-01" className="h-9 text-xs font-mono uppercase" />
            <p className="text-[11px] text-slate-400">Bu ön ek kayıt oluşturulurken varsayılan kod başlığı olarak önerilecektir.</p>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" size="sm" onClick={onCancel} className="h-9 text-xs">İptal</Button>
          <Button type="submit" size="sm" className="h-9 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium">{isEditing ? 'Değişiklikleri Kaydet' : 'Parçayı Kaydet'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
};

export default function ParcaTanimlamaPage() {
  const { 
    partMappings,
    addPartMapping,
    updatePartMapping,
    deletePartMapping,
    fetchPartMappings,
    hasPermission,
    dataLoaded 
  } = useStore()
  const { toast } = useToast()

  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedSectionFilter, setSelectedSectionFilter] = React.useState<string>("all");

  // Local Brand State (Markalar Yönetimi)
  const [brands, setBrands] = React.useState<string[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("mold_brands");
      if (saved) {
        try { return JSON.parse(saved); } catch (e) { }
      }
    }
    return DEFAULT_BRANDS;
  });
  const [newBrandName, setNewBrandName] = React.useState("");

  // Dialog States
  const [isDialogOpen, setDialogOpen] = React.useState(false);
  const [editingPart, setEditingPart] = React.useState<PartMapping | null>(null);
  const [isAlertOpen, setIsAlertOpen] = React.useState(false);
  const [partToDelete, setPartToDelete] = React.useState<string | null>(null);
  
  const canManage = hasPermission('manage_mold_logs');

  React.useEffect(() => {
    fetchPartMappings()
  }, [fetchPartMappings])

  const handleAddBrand = () => {
    if (!newBrandName.trim()) return;
    const trimmed = newBrandName.trim();
    if (brands.includes(trimmed)) {
      toast({ title: "Zaten Var", description: "Bu marka zaten listede mevcut.", variant: "destructive" });
      return;
    }
    const updated = [...brands, trimmed];
    setBrands(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem("mold_brands", JSON.stringify(updated));
    }
    setNewBrandName("");
    toast({ title: "Başarılı", description: "Yeni marka listeye eklendi." });
  };

  const handleDeleteBrand = (brandToDelete: string) => {
    if (brandToDelete === "Diğer") {
      toast({ title: "Silinemez", description: "'Diğer' seçeneği sistem varsayılanıdır, silinemez.", variant: "destructive" });
      return;
    }
    const updated = brands.filter(b => b !== brandToDelete);
    setBrands(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem("mold_brands", JSON.stringify(updated));
    }
    toast({ title: "Başarılı", description: "Marka listeden çıkarıldı." });
  };
  
  // Arama & filtreli veriler
  const filteredParts = React.useMemo(() => {
    return partMappings.filter(part => {
      const matchesSearch = 
        part.partName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        part.partPrefix.toLowerCase().includes(searchTerm.toLowerCase()) ||
        part.section.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesSection = selectedSectionFilter === "all" || part.section === selectedSectionFilter;
      return matchesSearch && matchesSection;
    });
  }, [partMappings, searchTerm, selectedSectionFilter]);

  const groupedParts = React.useMemo(() => {
    return _.groupBy(filteredParts, 'section');
  }, [filteredParts]);

  const handleOpenDialog = (part: PartMapping | null = null) => {
    setEditingPart(part);
    setDialogOpen(true);
  }
  
  const handleDeleteClick = (id: string) => {
    setPartToDelete(id);
    setIsAlertOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (partToDelete) {
      await deletePartMapping(partToDelete);
      toast({ title: "Başarılı", description: "Parça tanımı başarıyla silindi." });
      setPartToDelete(null);
      setIsAlertOpen(false);
    }
  };
  
  const handleSavePart = async (data: Omit<PartMapping, 'id'>) => {
    if (editingPart) {
      await updatePartMapping(editingPart.id, data);
      toast({ title: "Başarılı", description: "Parça tanımı güncellendi." });
    } else {
      await addPartMapping(data);
      toast({ title: "Başarılı", description: "Yeni parça tanımlandı." });
    }
  };

  if (!dataLoaded.partMappings) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Üst Başlık & İstatistik Kartları */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200/80 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
              <Layers className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Parça ve Marka Tanımlama Yönetimi</h1>
              <p className="text-xs text-slate-500">Kalıp/Zımba takip modüllerinde kullanılacak parça adları, ön ekler ve marka listesi</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-4 px-4 py-2 bg-slate-50 rounded-lg border border-slate-200/60 text-xs">
            <div>
              <span className="text-slate-400 block text-[10px] font-semibold uppercase">Toplam Parça</span>
              <span className="text-slate-900 font-bold text-sm">{partMappings.length} Adet</span>
            </div>
            <div className="w-[1px] h-7 bg-slate-200" />
            <div>
              <span className="text-slate-400 block text-[10px] font-semibold uppercase">Marka Sayısı</span>
              <span className="text-indigo-600 font-bold text-sm">{brands.length} Marka</span>
            </div>
          </div>

          {canManage && (
            <Button onClick={() => handleOpenDialog()} className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs shadow-sm">
              <PlusCircle className="mr-1.5 h-4 w-4" /> Yeni Parça Ekle
            </Button>
          )}
        </div>
      </div>

      {/* Sekme Menüsü: Parça Tanımları / Marka Yönetimi */}
      <Tabs defaultValue="parts" className="w-full space-y-6">
        <TabsList className="bg-slate-100/80 p-1 border border-slate-200">
          <TabsTrigger value="parts" className="text-xs font-semibold data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Component className="w-3.5 h-3.5 mr-1.5 text-indigo-600" />
            Parça Tanımlama Listesi ({partMappings.length})
          </TabsTrigger>
          <TabsTrigger value="brands" className="text-xs font-semibold data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Tag className="w-3.5 h-3.5 mr-1.5 text-indigo-600" />
            Marka Tanımlamaları ({brands.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: PARÇA TANIMLAMA LİSTESİ */}
        <TabsContent value="parts" className="space-y-6 m-0">
          {/* Filtre ve Arama Çubuğu */}
          <Card className="border-slate-200/80 shadow-sm">
            <CardContent className="p-4">
              <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
                <div className="relative w-full sm:w-80">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    placeholder="Parça adı, ön ek ara..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 h-9 text-xs bg-slate-50/50"
                  />
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Label className="text-xs font-semibold text-slate-600 whitespace-nowrap">Bölüm Filtresi:</Label>
                  <Select value={selectedSectionFilter} onValueChange={setSelectedSectionFilter}>
                    <SelectTrigger className="h-9 text-xs w-full sm:w-44 bg-slate-50/50">
                      <SelectValue placeholder="Tüm Bölümler" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all" className="text-xs">Tüm Bölümler ({partMappings.length})</SelectItem>
                      {SECTIONS.map(sec => {
                        const count = partMappings.filter(p => p.section === sec).length;
                        return (
                          <SelectItem key={sec} value={sec} className="text-xs">
                            {sec} ({count})
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Bölüm Bazlı Liste Gösterimi */}
          {filteredParts.length === 0 ? (
            <Card className="border-slate-200/80 shadow-sm">
              <CardContent className="p-12 text-center space-y-3">
                <Component className="h-10 w-10 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-600">Aranan kriterlere uygun parça tanımı bulunamadı.</p>
                <p className="text-xs text-slate-400">Arama kelimesini değiştirebilir veya yeni bir parça tanımı ekleyebilirsiniz.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-6">
              {SECTIONS.map(section => {
                const sectionParts = groupedParts[section];
                if (!sectionParts || sectionParts.length === 0) return null;

                return (
                  <Card key={section} className="border-slate-200/80 shadow-sm overflow-hidden">
                    <CardHeader className="bg-slate-50/80 py-3.5 px-5 border-b flex flex-row items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <Bookmark className="h-4 w-4 text-indigo-600" />
                        <CardTitle className="text-sm font-bold text-slate-800">{section} Bölümü</CardTitle>
                        <Badge variant="secondary" className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-semibold border-indigo-200">
                          {sectionParts.length} Parça
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="p-0">
                      <Table>
                        <TableHeader className="bg-slate-100/40">
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="text-xs font-semibold text-slate-600 w-1/2">Parça Adı</TableHead>
                            <TableHead className="text-xs font-semibold text-slate-600">Parça Ön Eki (Kod Başlığı)</TableHead>
                            {canManage && <TableHead className="text-xs font-semibold text-slate-600 text-right pr-6">Eylemler</TableHead>}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {sectionParts.map((part) => (
                            <TableRow key={part.id} className="hover:bg-slate-50/60 transition-colors">
                              <TableCell className="font-medium text-xs text-slate-900">
                                {part.partName}
                              </TableCell>

                              <TableCell className="text-xs">
                                <Badge className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-mono text-[11px] border border-indigo-200/80 shadow-none font-bold">
                                  {part.partPrefix}
                                </Badge>
                              </TableCell>

                              {canManage && (
                                <TableCell className="text-right pr-4">
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button size="icon" variant="ghost" className="h-8 w-8 hover:bg-slate-100 text-slate-600">
                                        <MoreHorizontal className="h-4 w-4" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-36">
                                      <DropdownMenuLabel className="text-[11px]">Seçenekler</DropdownMenuLabel>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem onSelect={() => handleOpenDialog(part)} className="text-xs cursor-pointer">
                                        <Edit3 className="mr-2 h-3.5 w-3.5 text-slate-500" /> Düzenle
                                      </DropdownMenuItem>
                                      <DropdownMenuItem 
                                        className="text-xs text-red-600 focus:text-red-700 focus:bg-red-50 cursor-pointer" 
                                        onSelect={() => handleDeleteClick(part.id)}
                                      >
                                        <Trash2 className="mr-2 h-3.5 w-3.5 text-red-500" /> Sil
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
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: MARKA TANIMLAMALARI LİSTESİ */}
        <TabsContent value="brands" className="space-y-6 m-0">
          <Card className="border-slate-200/80 shadow-sm">
            <CardHeader className="bg-slate-50/50 py-4 px-6 border-b">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-base font-bold text-slate-900">Markalar Listesi</CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Kalıp ve zımba takip kayıt ekranlarında seçilebilecek markalar.
                  </CardDescription>
                </div>
                {canManage && (
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder="Yeni marka adı..."
                      value={newBrandName}
                      onChange={(e) => setNewBrandName(e.target.value)}
                      className="h-9 text-xs w-48 bg-white"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleAddBrand();
                      }}
                    />
                    <Button onClick={handleAddBrand} className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-9">
                      <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Ekle
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {brands.map((brand, index) => (
                  <div 
                    key={brand} 
                    className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-indigo-200 hover:bg-indigo-50/20 transition-all shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      {brand !== "Diğer" ? (
                        <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
                          {index + 1}
                        </div>
                      ) : (
                        <div className="w-7 h-7 rounded-lg bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-xs">
                          •
                        </div>
                      )}
                      <div>
                        <span className="text-sm font-bold text-slate-900 block">{brand}</span>
                      </div>
                    </div>

                    {canManage && brand !== "Diğer" && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                        onClick={() => handleDeleteBrand(brand)}
                        title="Markayı Sil"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Parça Ekleme / Düzenleme Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={(open) => {
        if (!open) setEditingPart(null);
        setDialogOpen(open);
      }}>
        <PartDialog
          key={editingPart?.id || 'new'}
          part={editingPart}
          onSave={handleSavePart}
          onCancel={() => setDialogOpen(false)}
        />
      </Dialog>
      
      {/* Silme Onay Dialog */}
      <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Parça tanımı silinsin mi?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Bu parça tanımı sistemden kalıcı olarak silinecektir. Takip kayıtları etkilenmeyebilir ancak yeni kayıtlarda bu ön ek önerilmeyecektir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs h-8">İptal</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="bg-red-600 hover:bg-red-700 text-xs h-8">
              Kalıcı Olarak Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
