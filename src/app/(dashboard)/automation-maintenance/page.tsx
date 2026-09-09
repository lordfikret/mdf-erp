'use client';

import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Search, 
  Filter, 
  Edit2, 
  Trash2, 
  CheckCircle2, 
  XCircle, 
  Clock,
  LayoutGrid,
  List,
  Download,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Loader2
} from 'lucide-react';
import { useStore } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { format, subDays, isWithinInterval, startOfDay, endOfDay } from "date-fns";
import { tr } from "date-fns/locale";
import { DateRange } from "react-day-picker";
import { cn, parseTurkishDate } from "@/lib/utils";
import * as XLSX from "xlsx";
import { AutomationFault } from '@/lib/data';

export default function AutomationMaintenancePage() {
  const { 
    automationFaults, 
    addAutomationFault, 
    updateAutomationFault, 
    deleteAutomationFault, 
    fetchAutomationFaults,
    departments,
    machines,
    users,
    dataLoaded,
    fetchDepartments,
    fetchMachines,
    fetchUsers,
    hasPermission 
  } = useStore();

  const sortedDepartments = [...departments].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const sortedMachines = [...machines].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const userNames = [...new Set(users.map(u => u.name))].sort((a, b) => a.localeCompare(b, 'tr'));
  const canManage = hasPermission('manage_automation_faults');

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [selectedFault, setSelectedFault] = useState<AutomationFault | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: subDays(new Date(), 30),
    to: new Date(),
  });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 30;

  const [formData, setFormData] = useState({
    department: '',
    machineName: '',
    type: 'Plansız' as 'Planlı' | 'Plansız',
    procedure: '',
    responsiblePersonnel: '',
    sparePartCode: '',
    operator: '',
    status: 'Çalışıyor' as 'Çalışıyor' | 'Çalışmıyor'
  });

  useEffect(() => {
    fetchAutomationFaults();
    fetchDepartments();
    fetchMachines();
    fetchUsers();
  }, [fetchAutomationFaults, fetchDepartments, fetchMachines, fetchUsers]);

  const handleExportExcel = () => {
    const dataToExport = automationFaults.map(fault => ({
      'Kayıt ID': fault.faultId,
      'Bölüm': fault.department,
      'Makine Adı': fault.machineName,
      'Arıza Tipi': fault.type,
      'Yapılan İşlem': fault.procedure,
      'Sorumlu Personel': fault.responsiblePersonnel,
      'Yedek Parça (Kod)': fault.sparePartCode || '',
      'Makine Operatörü': fault.operator,
      'Durum': fault.status,
      'Tarih': format(new Date(fault.createdAt || Date.now()), 'dd.MM.yyyy HH:mm', { locale: tr })
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Otomasyon Arızaları");
    XLSX.writeFile(workbook, `Otomasyon_Arizalari_${format(new Date(), 'dd_MM_yyyy')}.xlsx`);
  };

  const filteredAndSortedFaults = React.useMemo(() => {
    let result = [...automationFaults];

    // Search query filter
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(fault => 
        fault.faultId.toLowerCase().includes(q) ||
        fault.machineName.toLowerCase().includes(q) ||
        fault.procedure.toLowerCase().includes(q) ||
        fault.responsiblePersonnel.toLowerCase().includes(q)
      );
    }

    // Date range filter
    if (dateRange?.from && dateRange?.to) {
      const start = startOfDay(dateRange.from);
      const end = endOfDay(dateRange.to);
      result = result.filter(fault => {
        const faultDate = parseTurkishDate(fault.createdAt);
        if (!faultDate) return false;
        return isWithinInterval(faultDate, { start, end });
      });
    }

    // Sort by createdAt desc (Newest first)
    return result.sort((a, b) => {
      const dateA = parseTurkishDate(a.createdAt)?.getTime() || 0;
      const dateB = parseTurkishDate(b.createdAt)?.getTime() || 0;
      return dateB - dateA;
    });
  }, [automationFaults, searchQuery, dateRange]);

  const totalPages = Math.ceil(filteredAndSortedFaults.length / itemsPerPage);
  const paginatedFaults = filteredAndSortedFaults.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleAddFault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) {
      toast.error("Bu işlem için yetkiniz bulunmamaktadır.");
      return;
    }
    try {
      await addAutomationFault(formData);
      setIsAddDialogOpen(false);
      resetForm();
      toast.success("Arıza kaydı başarıyla oluşturuldu.");
    } catch (error) {
      toast.error("Arıza kaydı oluşturulurken bir hata oluştu.");
    }
  };

  const handleUpdateFault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFault) return;
    if (!canManage) {
      toast.error("Bu işlem için yetkiniz bulunmamaktadır.");
      return;
    }
    try {
      await updateAutomationFault(selectedFault.id, formData);
      setIsEditDialogOpen(false);
      setSelectedFault(null);
      resetForm();
      toast.success("Arıza kaydı güncellendi.");
    } catch (error) {
      toast.error("Arıza kaydı güncellenirken bir hata oluştu.");
    }
  };

  const handleDeleteFault = async (id: string) => {
    if (!canManage) {
      toast.error("Bu işlem için yetkiniz bulunmamaktadır.");
      return;
    }
    if (confirm("Bu arıza kaydını silmek istediğinize emin misiniz?")) {
      try {
        await deleteAutomationFault(id);
        toast.success("Arıza kaydı silindi.");
      } catch (error) {
        toast.error("Arıza kaydı silinirken bir hata oluştu.");
      }
    }
  };

  const openEditDialog = (fault: AutomationFault) => {
    setSelectedFault(fault);
    setFormData({
      department: fault.department,
      machineName: fault.machineName,
      type: fault.type,
      procedure: fault.procedure,
      responsiblePersonnel: fault.responsiblePersonnel,
      sparePartCode: fault.sparePartCode || '',
      operator: fault.operator,
      status: fault.status
    });
    setIsEditDialogOpen(true);
  };

  const resetForm = () => {
    setFormData({
      department: '',
      machineName: '',
      type: 'Plansız',
      procedure: '',
      responsiblePersonnel: '',
      sparePartCode: '',
      operator: '',
      status: 'Çalışıyor'
    });
  };

  const filteredFaults = automationFaults.filter(fault => 
    fault.faultId.toLowerCase().includes(searchQuery.toLowerCase()) ||
    fault.machineName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    fault.procedure.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (!hasPermission('view_automation_faults')) {
    return <div className="p-8 text-center">Bu sayfayı görüntülemek için yetkiniz bulunmamaktadır.</div>;
  }

  const allDataLoaded = dataLoaded.automationFaults
    && dataLoaded.departments
    && dataLoaded.machines
    && dataLoaded.users;

  if (!allDataLoaded) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 bg-slate-50/50 min-h-screen">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Otomasyon Arıza Yönetimi</h1>
          <p className="text-slate-500 mt-1">Sistemdeki otomasyon arızalarını takip edin ve yönetin.</p>
        </div>
        <div className="flex items-center gap-2">
           <div className="bg-white border rounded-lg p-1 flex items-center shadow-sm">
            <Button 
              variant={viewMode === 'table' ? 'secondary' : 'ghost'} 
              size="sm" 
              onClick={() => setViewMode('table')}
              className="px-3"
            >
              <List className="h-4 w-4 mr-2" />
              Liste
            </Button>
            <Button 
              variant={viewMode === 'grid' ? 'secondary' : 'ghost'} 
              size="sm" 
              onClick={() => setViewMode('grid')}
              className="px-3"
            >
              <LayoutGrid className="h-4 w-4 mr-2" />
              Kart
            </Button>
          </div>
          <Button 
            variant="outline" 
            onClick={handleExportExcel}
            className="border-green-600 text-green-600 hover:bg-green-50 transition-all active:scale-95"
          >
            <Download className="h-4 w-4 mr-2" />
            Excel'e Aktar
          </Button>
          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            {canManage && (
              <DialogTrigger asChild>
                <Button className="bg-indigo-600 hover:bg-indigo-700 shadow-md transition-all active:scale-95">
                  <Plus className="h-4 w-4 mr-2" />
                  Yeni Kayıt Oluştur
                </Button>
              </DialogTrigger>
            )}
            <DialogContent className="sm:max-w-[600px]">
              <DialogHeader>
                <DialogTitle>Yeni Otomasyon Arıza Kaydı</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleAddFault} className="space-y-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="department">Bölüm</Label>
                    <Input 
                      id="department" 
                      list="department-names-list"
                      value={formData.department} 
                      onChange={(e) => setFormData({...formData, department: e.target.value})}
                      placeholder="Bölüm seçin veya yazın..."
                    />
                    <datalist id="department-names-list">
                      {sortedDepartments.map(dept => (
                        <option key={dept.id} value={dept.name} />
                      ))}
                    </datalist>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="machineName">Makine Adı</Label>
                    <Input 
                      id="machineName" 
                      list="machine-names-list"
                      value={formData.machineName} 
                      onChange={(e) => setFormData({...formData, machineName: e.target.value})}
                      placeholder="Makine seçin veya yazın..."
                    />
                    <datalist id="machine-names-list">
                      {sortedMachines.map(m => (
                        <option key={m.id} value={m.name} />
                      ))}
                    </datalist>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="type">Arıza Tipi</Label>
                    <Select value={formData.type} onValueChange={(val: any) => setFormData({...formData, type: val})}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Planlı">Planlı</SelectItem>
                        <SelectItem value="Plansız">Plansız</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="status">Durum</Label>
                    <Select value={formData.status} onValueChange={(val: any) => setFormData({...formData, status: val})}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Çalışıyor">Çalışıyor</SelectItem>
                        <SelectItem value="Çalışmıyor">Çalışmıyor</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="procedure">Yapılan İşlem</Label>
                  <Textarea 
                    id="procedure" 
                    value={formData.procedure} 
                    onChange={(e) => setFormData({...formData, procedure: e.target.value})}
                    placeholder="Arıza için yapılan işlemi detaylandırın..."
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="responsiblePersonnel">Sorumlu Personel</Label>
                    <Input 
                      id="responsiblePersonnel" 
                      list="user-names-list"
                      value={formData.responsiblePersonnel} 
                      onChange={(e) => setFormData({...formData, responsiblePersonnel: e.target.value})}
                      placeholder="Personel seçin veya yazın..."
                    />
                    <datalist id="user-names-list">
                      {userNames.map(name => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="operator">Makine Operatörü</Label>
                    <Input 
                      id="operator" 
                      value={formData.operator} 
                      onChange={(e) => setFormData({...formData, operator: e.target.value})}
                      placeholder="Operatör adı"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sparePartCode">Yedek Parça (Kod)</Label>
                  <Input 
                    id="sparePartCode" 
                    value={formData.sparePartCode} 
                    onChange={(e) => setFormData({...formData, sparePartCode: e.target.value})}
                    placeholder="Varsa parça kodunu girin"
                  />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsAddDialogOpen(false)}>İptal</Button>
                  <Button type="submit" className="bg-indigo-600 hover:bg-indigo-700">Kaydet</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card className="border-none shadow-sm overflow-hidden">
        <CardHeader className="bg-white border-b px-6 py-4">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input 
                placeholder="ID, makine veya işlem ara..." 
                className="pl-10 bg-slate-50 border-none focus-visible:ring-1 focus-visible:ring-indigo-500"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    id="date"
                    variant={"outline"}
                    className={cn(
                      "w-full sm:w-[300px] justify-start text-left font-normal bg-slate-50 border-none",
                      !dateRange && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dateRange?.from ? (
                      dateRange.to ? (
                        <>
                          {format(dateRange.from, "LLL dd, y", { locale: tr })} -{" "}
                          {format(dateRange.to, "LLL dd, y", { locale: tr })}
                        </>
                      ) : (
                        format(dateRange.from, "LLL dd, y", { locale: tr })
                      )
                    ) : (
                      <span>Tarih aralığı seçin</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end">
                  <Calendar
                    initialFocus
                    mode="range"
                    defaultMonth={dateRange?.from}
                    selected={dateRange}
                    onSelect={setDateRange}
                    numberOfMonths={2}
                    locale={tr}
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {viewMode === 'table' ? (
            <Table>
              <TableHeader className="bg-slate-50/50">
                <TableRow>
                  <TableHead className="font-semibold text-slate-700">Tarih</TableHead>
                  <TableHead className="font-semibold text-slate-700">ID</TableHead>
                  <TableHead className="font-semibold text-slate-700">Bölüm / Makine</TableHead>
                  <TableHead className="font-semibold text-slate-700">Tip</TableHead>
                  <TableHead className="font-semibold text-slate-700">Yapılan İşlem</TableHead>
                  <TableHead className="font-semibold text-slate-700">Sorumlu / Operatör</TableHead>
                  <TableHead className="font-semibold text-slate-700 text-center">Durum</TableHead>
                  <TableHead className="text-right"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedFaults.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-slate-500">
                      Kayıt bulunamadı.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedFaults.map((fault) => (
                    <TableRow key={fault.id} className="hover:bg-slate-50/50 transition-colors">
                      <TableCell className="text-sm text-slate-500">
                        {(() => {
                          const date = parseTurkishDate(fault.createdAt);
                          return date ? format(date, 'dd.MM.yy HH:mm', { locale: tr }) : '---';
                        })()}
                      </TableCell>
                      <TableCell className="font-medium text-indigo-600">{fault.faultId}</TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-slate-900">{fault.machineName}</span>
                          <span className="text-xs text-slate-500">{fault.department}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={fault.type === 'Planlı' ? 'outline' : 'secondary'} className={fault.type === 'Planlı' ? 'border-blue-200 text-blue-700 bg-blue-50' : 'bg-orange-50 text-orange-700 border-orange-200'}>
                          {fault.type}
                        </Badge>
                      </TableCell>
                      <TableCell className="min-w-[200px] whitespace-normal break-words">
                        {fault.procedure}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="text-sm font-medium">{fault.responsiblePersonnel}</span>
                          <span className="text-xs text-slate-500">Op: {fault.operator}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge className={fault.status === 'Çalışıyor' ? 'bg-emerald-500' : 'bg-red-500'}>
                          {fault.status === 'Çalışıyor' ? (
                            <><CheckCircle2 className="h-3 w-3 mr-1" /> Çalışıyor</>
                          ) : (
                            <><XCircle className="h-3 w-3 mr-1" /> Çalışmıyor</>
                          )}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {canManage && (
                            <>
                              <Button variant="ghost" size="icon" onClick={() => openEditDialog(fault)}>
                                <Edit2 className="h-4 w-4 text-slate-400 hover:text-indigo-600" />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => handleDeleteFault(fault.id)}>
                                <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 p-6">
              {paginatedFaults.map((fault) => (
                <Card key={fault.id} className="border border-slate-200 hover:border-indigo-200 hover:shadow-md transition-all group">
                  <CardHeader className="pb-2">
                    <div className="flex justify-between items-start">
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-indigo-500 uppercase tracking-wider">{fault.faultId}</span>
                        <CardTitle className="text-lg mt-1">{fault.machineName}</CardTitle>
                      </div>
                      <Badge className={fault.status === 'Çalışıyor' ? 'bg-emerald-500' : 'bg-red-500'}>
                        {fault.status === 'Çalışıyor' ? 'Çalışıyor' : 'Çalışmıyor'}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="text-sm text-slate-600 whitespace-normal break-words min-h-[60px]">
                      {fault.procedure}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-slate-50 p-2 rounded">
                        <span className="text-slate-400 block mb-1 uppercase">Sorumlu</span>
                        <span className="font-semibold text-slate-700">{fault.responsiblePersonnel}</span>
                      </div>
                      <div className="bg-slate-50 p-2 rounded">
                        <span className="text-slate-400 block mb-1 uppercase">Tip</span>
                        <span className="font-semibold text-slate-700">{fault.type}</span>
                      </div>
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t">
                      <span className="text-xs text-slate-400 flex items-center">
                        <Clock className="h-3 w-3 mr-1" />
                        {fault.createdAt}
                      </span>
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        {canManage && (
                          <>
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditDialog(fault)}>
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleDeleteFault(fault.id)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
        {totalPages > 1 && (
          <div className="p-4 border-t flex items-center justify-between bg-slate-50/30">
            <div className="text-sm text-slate-500">
              Toplam {filteredAndSortedFaults.length} kayıttan {(currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, filteredAndSortedFaults.length)} arası gösteriliyor
            </div>
            <div className="flex items-center gap-2">
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
              >
                <ChevronLeft className="h-4 w-4 mr-1" /> Önceki
              </Button>
              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                  <Button
                    key={page}
                    variant={currentPage === page ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setCurrentPage(page)}
                    className="w-8"
                  >
                    {page}
                  </Button>
                ))}
              </div>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
              >
                Sonraki <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Arıza Kaydını Düzenle - {selectedFault?.faultId}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUpdateFault} className="space-y-4 py-4">
             <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-department">Bölüm</Label>
                <Input 
                  id="edit-department" 
                  list="edit-department-names-list"
                  value={formData.department} 
                  onChange={(e) => setFormData({...formData, department: e.target.value})}
                />
                <datalist id="edit-department-names-list">
                  {sortedDepartments.map(dept => (
                    <option key={dept.id} value={dept.name} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-machineName">Makine Adı</Label>
                <Input 
                  id="edit-machineName" 
                  list="edit-machine-names-list"
                  value={formData.machineName} 
                  onChange={(e) => setFormData({...formData, machineName: e.target.value})}
                />
                <datalist id="edit-machine-names-list">
                  {sortedMachines.map(m => (
                    <option key={m.id} value={m.name} />
                  ))}
                </datalist>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-type">Arıza Tipi</Label>
                <Select value={formData.type} onValueChange={(val: any) => setFormData({...formData, type: val})}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Planlı">Planlı</SelectItem>
                    <SelectItem value="Plansız">Plansız</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-status">Durum</Label>
                <Select value={formData.status} onValueChange={(val: any) => setFormData({...formData, status: val})}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Çalışıyor">Çalışıyor</SelectItem>
                    <SelectItem value="Çalışmıyor">Çalışmıyor</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-procedure">Yapılan İşlem</Label>
              <Textarea 
                id="edit-procedure" 
                value={formData.procedure} 
                onChange={(e) => setFormData({...formData, procedure: e.target.value})}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-responsiblePersonnel">Sorumlu Personel</Label>
                <Input 
                  id="edit-responsiblePersonnel" 
                  list="edit-user-names-list"
                  value={formData.responsiblePersonnel} 
                  onChange={(e) => setFormData({...formData, responsiblePersonnel: e.target.value})}
                />
                <datalist id="edit-user-names-list">
                  {userNames.map(name => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-operator">Makine Operatörü</Label>
                <Input 
                  id="edit-operator" 
                  value={formData.operator} 
                  onChange={(e) => setFormData({...formData, operator: e.target.value})}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-sparePartCode">Yedek Parça (Kod)</Label>
              <Input 
                id="edit-sparePartCode" 
                value={formData.sparePartCode} 
                onChange={(e) => setFormData({...formData, sparePartCode: e.target.value})}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>İptal</Button>
              <Button type="submit" className="bg-indigo-600 hover:bg-indigo-700">Güncelle</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
