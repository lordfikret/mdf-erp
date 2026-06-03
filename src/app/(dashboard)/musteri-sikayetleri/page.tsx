"use client";

import * as React from 'react';
import { 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  query, 
  orderBy, 
  onSnapshot,
  getDocs,
  limit
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { useToast } from '@/hooks/use-toast';
import { useStore } from '@/lib/store';
import { 
  Plus, 
  Search, 
  MessageSquareWarning, 
  Calendar, 
  User, 
  Layers, 
  CheckCircle, 
  Clock, 
  Trash2, 
  Edit, 
  ArrowLeft, 
  FileDown, 
  Settings, 
  Copy, 
  Check, 
  MessageCircle,
  HelpCircle,
  TrendingUp,
  FileSpreadsheet,
  AlertTriangle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogFooter, 
  DialogHeader, 
  DialogTitle 
} from '@/components/ui/dialog';
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

interface CustomerComplaint {
  id: string;
  complaintNo: string;
  complaintNoSeq: number;
  timestamp: string;
  customerName: string;
  detail: string;
  channel: string;
  department: string;
  returnStatus: string;
  rootCause: string;
  result: string;
  satisfaction: number;
  status: 'Yeni' | 'İnceleniyor' | 'Çözüldü' | 'İptal Edildi';
  createdAt: string;
}

export default function MusteriSikayetleriPage() {
  const { toast } = useToast();
  const { hasPermission, currentUser } = useStore();

  const [complaints, setComplaints] = React.useState<CustomerComplaint[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = React.useState<string>('all');

  // Modals
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [isDetailOpen, setIsDetailOpen] = React.useState(false);
  const [isHelpOpen, setIsHelpOpen] = React.useState(false);
  const [selectedComplaint, setSelectedComplaint] = React.useState<CustomerComplaint | null>(null);

  // Edit / Form States
  const [isEditing, setIsEditing] = React.useState(false);
  const [formCustomerName, setFormCustomerName] = React.useState('');
  const [formDetail, setFormDetail] = React.useState('');
  const [formChannel, setFormChannel] = React.useState('Mail');
  const [formDepartment, setFormDepartment] = React.useState('Seçilmedi');
  const [formReturnStatus, setFormReturnStatus] = React.useState('Değerlendiriliyor');
  const [formRootCause, setFormRootCause] = React.useState('');
  const [formResult, setFormResult] = React.useState('');
  const [formSatisfaction, setFormSatisfaction] = React.useState('0');
  const [formStatus, setFormStatus] = React.useState<'Yeni' | 'İnceleniyor' | 'Çözüldü' | 'İptal Edildi'>('Yeni');
  const [formTimestamp, setFormTimestamp] = React.useState('');

  const [copied, setCopied] = React.useState(false);

  // Firestore Subscription
  React.useEffect(() => {
    const complaintsCol = collection(db, 'customerComplaints');
    const q = query(complaintsCol, orderBy('complaintNoSeq', 'desc'));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as CustomerComplaint));
      setComplaints(data);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching complaints:", error);
      toast({ title: 'Hata', description: 'Veriler alınırken bir hata oluştu.', variant: 'destructive' });
      setLoading(false);
    });

    return () => unsubscribe();
  }, [toast]);

  const canView = hasPermission('view_customer_complaints') || currentUser?.role === 'Admin';
  const canManage = hasPermission('manage_customer_complaints') || currentUser?.role === 'Admin';

  if (!canView) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] gap-4">
        <AlertTriangle className="h-16 w-16 text-yellow-500 animate-pulse" />
        <h2 className="text-xl font-bold text-slate-800">Yetkisiz Erişim</h2>
        <p className="text-slate-500">Bu sayfayı görüntülemek için gerekli yetkiniz bulunmamaktadır.</p>
      </div>
    );
  }

  // Google Apps Script code for display
  const appsScriptCode = `function onSubmit(e) {
  var form = FormApp.getActiveForm();
  var responses = form.getResponses();
  var lastResponse = responses[responses.length - 1];
  var itemResponses = lastResponse.getItemResponses();

  var data = {
    customerName: "",
    detail: "",
    channel: "Google Form",
    timestamp: lastResponse.getTimestamp().toLocaleString("tr-TR")
  };

  // Google Form sorularına göre müşteri adını ve şikayeti eşleştirir
  for (var i = 0; i < itemResponses.length; i++) {
    var title = itemResponses[i].getItem().getTitle().toLowerCase();
    var response = itemResponses[i].getResponse();
    
    if (title.indexOf("müşteri") !== -1 || title.indexOf("firma") !== -1 || title.indexOf("ad") !== -1) {
      data.customerName = response;
    } else if (title.indexOf("şikayet") !== -1 || title.indexOf("detay") !== -1 || title.indexOf("konu") !== -1 || title.indexOf("açıklama") !== -1) {
      data.detail = response;
    }
  }

  // Eşleşme bulunamazsa sırayla 1. ve 2. soruları alır
  if (!data.customerName && itemResponses.length > 0) {
    data.customerName = itemResponses[0].getResponse();
  }
  if (!data.detail && itemResponses.length > 1) {
    data.detail = itemResponses[1].getResponse();
  }

  var url = "${typeof window !== 'undefined' ? window.location.origin : ''}/api/complaints-webhook";
  var options = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(data)
  };

  UrlFetchApp.fetch(url, options);
}`;

  const copyToClipboard = () => {
    navigator.clipboard.writeText(appsScriptCode);
    setCopied(true);
    toast({ title: 'Kopyalandı', description: 'Script kodu panoya kopyalandı.' });
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCreate = async () => {
    if (!formCustomerName || !formDetail) {
      toast({ title: 'Hata', description: 'Müşteri adı ve şikayet detayı alanları zorunludur.', variant: 'destructive' });
      return;
    }

    try {
      // Determine next sequence
      const complaintsCol = collection(db, 'customerComplaints');
      const q = query(complaintsCol, orderBy('complaintNoSeq', 'desc'), limit(1));
      const querySnapshot = await getDocs(q);
      
      let nextSeq = 1;
      if (!querySnapshot.empty) {
        const lastDoc = querySnapshot.docs[0].data();
        if (lastDoc.complaintNoSeq) {
          nextSeq = lastDoc.complaintNoSeq + 1;
        }
      }

      const complaintNo = `MS-${String(nextSeq).padStart(4, '0')}`;
      const nowStr = new Date().toLocaleString('tr-TR');

      await addDoc(complaintsCol, {
        complaintNo,
        complaintNoSeq: nextSeq,
        timestamp: formTimestamp || nowStr,
        customerName: formCustomerName,
        detail: formDetail,
        channel: formChannel,
        department: formDepartment,
        returnStatus: formReturnStatus,
        rootCause: formRootCause,
        result: formResult,
        satisfaction: Number(formSatisfaction),
        status: formStatus,
        createdAt: new Date().toISOString()
      });

      toast({ title: 'Başarılı', description: 'Şikayet başarıyla oluşturuldu.' });
      setIsCreateOpen(false);
      resetForm();
    } catch (e: any) {
      toast({ title: 'Hata', description: 'Şikayet eklenirken bir hata oluştu: ' + e.message, variant: 'destructive' });
    }
  };

  const handleUpdate = async () => {
    if (!selectedComplaint) return;

    try {
      const complaintRef = doc(db, 'customerComplaints', selectedComplaint.id);
      await updateDoc(complaintRef, {
        customerName: formCustomerName,
        detail: formDetail,
        channel: formChannel,
        department: formDepartment,
        returnStatus: formReturnStatus,
        rootCause: formRootCause,
        result: formResult,
        satisfaction: Number(formSatisfaction),
        status: formStatus,
        timestamp: formTimestamp
      });

      toast({ title: 'Başarılı', description: 'Şikayet başarıyla güncellendi.' });
      setIsEditing(false);
      setSelectedComplaint(prev => prev ? {
        ...prev,
        customerName: formCustomerName,
        detail: formDetail,
        channel: formChannel,
        department: formDepartment,
        returnStatus: formReturnStatus,
        rootCause: formRootCause,
        result: formResult,
        satisfaction: Number(formSatisfaction),
        status: formStatus,
        timestamp: formTimestamp
      } : null);
    } catch (e: any) {
      toast({ title: 'Hata', description: 'Güncelleme yapılamadı: ' + e.message, variant: 'destructive' });
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Bu şikayet kaydını kalıcı olarak silmek istediğinizden emin misiniz?")) return;
    try {
      await deleteDoc(doc(db, 'customerComplaints', id));
      toast({ title: 'Başarılı', description: 'Şikayet kaydı silindi.' });
      setIsDetailOpen(false);
    } catch (e: any) {
      toast({ title: 'Hata', description: 'Silme işlemi gerçekleştirilemedi.', variant: 'destructive' });
    }
  };

  const startEdit = (complaint: CustomerComplaint) => {
    setFormCustomerName(complaint.customerName);
    setFormDetail(complaint.detail);
    setFormChannel(complaint.channel);
    setFormDepartment(complaint.department);
    setFormReturnStatus(complaint.returnStatus);
    setFormRootCause(complaint.rootCause || '');
    setFormResult(complaint.result || '');
    setFormSatisfaction(String(complaint.satisfaction || 0));
    setFormStatus(complaint.status);
    setFormTimestamp(complaint.timestamp);
    setIsEditing(true);
  };

  const resetForm = () => {
    setFormCustomerName('');
    setFormDetail('');
    setFormChannel('Mail');
    setFormDepartment('Seçilmedi');
    setFormReturnStatus('Değerlendiriliyor');
    setFormRootCause('');
    setFormResult('');
    setFormSatisfaction('0');
    setFormStatus('Yeni');
    setFormTimestamp('');
  };

  const openDetails = (complaint: CustomerComplaint) => {
    setSelectedComplaint(complaint);
    startEdit(complaint);
    setIsEditing(false);
    setIsDetailOpen(true);
  };

  const handleDownloadPdf = async (complaint: CustomerComplaint) => {
    const el = document.getElementById(`complaint-report-pdf-${complaint.id}`);
    if (!el) return;

    toast({ title: 'PDF Oluşturuluyor', description: 'Rapor hazırlanıyor...' });

    try {
      const canvas = await html2canvas(el, { scale: 2 });
      const imgData = canvas.toDataURL('image/jpeg', 0.85);

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: 'a4'
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const imgWidth = canvas.width;
      const imgHeight = canvas.height;
      const ratio = imgWidth / imgHeight;
      let finalImgWidth = pdfWidth - 40;
      let finalImgHeight = finalImgWidth / ratio;

      if (finalImgHeight > pdfHeight - 40) {
        finalImgHeight = pdfHeight - 40;
        finalImgWidth = finalImgHeight * ratio;
      }

      pdf.addImage(imgData, 'JPEG', 20, 20, finalImgWidth, finalImgHeight, undefined, 'FAST');
      pdf.save(`Sikayet_Raporu_${complaint.complaintNo}.pdf`);
      toast({ title: 'Başarılı', description: 'Rapor PDF olarak indirildi.' });
    } catch (err) {
      console.error(err);
      toast({ title: 'Hata', description: 'PDF oluşturulamadı.', variant: 'destructive' });
    }
  };

  // Metrics
  const totalCount = complaints.length;
  const pendingCount = complaints.filter(c => c.status === 'Yeni' || c.status === 'İnceleniyor').length;
  const solvedCount = complaints.filter(c => c.status === 'Çözüldü').length;
  
  const complaintsWithScore = complaints.filter(c => c.satisfaction > 0);
  const avgSatisfaction = complaintsWithScore.length > 0 
    ? (complaintsWithScore.reduce((sum, c) => sum + c.satisfaction, 0) / complaintsWithScore.length).toFixed(1)
    : '-';

  // Filters
  const filteredComplaints = complaints.filter(c => {
    const matchesSearch = c.customerName.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          c.complaintNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          c.detail.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    const matchesDept = departmentFilter === 'all' || c.department === departmentFilter;

    return matchesSearch && matchesStatus && matchesDept;
  });

  return (
    <div className="flex flex-col gap-6 p-4">
      {/* Page Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-800 tracking-tight flex items-center gap-2">
            <MessageSquareWarning className="h-6 w-6 text-indigo-600" /> Müşteri Şikayetleri Yönetimi
          </h1>
          <p className="text-slate-500 text-sm mt-0.5">
            Müşterilerden gelen geri bildirimleri anlık olarak izleyin, kök neden analizi yapın ve aksiyon alın.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setIsHelpOpen(true)} className="gap-1 text-slate-600 border-slate-300">
            <HelpCircle className="h-4 w-4" /> Google Form Entegrasyonu
          </Button>
          {canManage && (
            <Button size="sm" onClick={() => { resetForm(); setIsCreateOpen(true); }} className="gap-1 bg-indigo-600 hover:bg-indigo-700">
              <Plus className="h-4 w-4" /> Şikayet Oluştur
            </Button>
          )}
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="border border-slate-100 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500">Toplam Şikayet</p>
              <h3 className="text-2xl font-black text-slate-800 mt-1">{totalCount}</h3>
            </div>
            <div className="p-3 bg-indigo-50 rounded-full text-indigo-600"><MessageCircle className="h-5 w-5" /></div>
          </CardContent>
        </Card>
        
        <Card className="border border-slate-100 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500">Bekleyen / İncelenen</p>
              <h3 className="text-2xl font-black text-amber-600 mt-1">{pendingCount}</h3>
            </div>
            <div className="p-3 bg-amber-50 rounded-full text-amber-600"><Clock className="h-5 w-5" /></div>
          </CardContent>
        </Card>

        <Card className="border border-slate-100 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500">Sonuçlandırılan</p>
              <h3 className="text-2xl font-black text-green-600 mt-1">{solvedCount}</h3>
            </div>
            <div className="p-3 bg-green-50 rounded-full text-green-600"><CheckCircle className="h-5 w-5" /></div>
          </CardContent>
        </Card>

        <Card className="border border-slate-100 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500">Müşteri Memnuniyeti</p>
              <h3 className="text-2xl font-black text-sky-600 mt-1">{avgSatisfaction === '-' ? '-' : `${avgSatisfaction} / 5`}</h3>
            </div>
            <div className="p-3 bg-sky-50 rounded-full text-sky-600"><TrendingUp className="h-5 w-5" /></div>
          </CardContent>
        </Card>
      </div>

      {/* Filters Card */}
      <Card className="border border-slate-200/80 shadow-sm">
        <CardContent className="p-3 flex flex-wrap gap-4 items-center justify-between">
          <div className="flex flex-1 min-w-[280px] items-center bg-slate-50 border rounded-lg px-2 py-1.5 focus-within:ring-2 focus-within:ring-indigo-500">
            <Search className="h-4 w-4 text-slate-400 mr-2" />
            <input 
              type="text" 
              placeholder="Şikayet no, müşteri adı veya detaylarda ara..." 
              className="bg-transparent text-sm w-full outline-none text-slate-700"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex gap-2">
            <div className="w-[150px]">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Durum Seç" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tüm Durumlar</SelectItem>
                  <SelectItem value="Yeni">Yeni</SelectItem>
                  <SelectItem value="İnceleniyor">İnceleniyor</SelectItem>
                  <SelectItem value="Çözüldü">Çözüldü</SelectItem>
                  <SelectItem value="İptal Edildi">İptal Edildi</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-[150px]">
              <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Departman Seç" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tüm Departmanlar</SelectItem>
                  <SelectItem value="Seçilmedi">Seçilmedi</SelectItem>
                  <SelectItem value="Kalite">Kalite</SelectItem>
                  <SelectItem value="Üretim">Üretim</SelectItem>
                  <SelectItem value="Satış">Satış</SelectItem>
                  <SelectItem value="Lojistik">Lojistik</SelectItem>
                  <SelectItem value="Planlama">Planlama</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main List */}
      <Card className="border border-slate-200/80 shadow-sm flex-grow min-h-[400px]">
        <CardHeader className="bg-slate-50/50 border-b py-3 px-4">
          <CardTitle className="text-sm font-bold text-slate-700">Şikayet Girdileri Listesi ({filteredComplaints.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="text-center py-20 text-slate-400">Yükleniyor...</div>
          ) : filteredComplaints.length === 0 ? (
            <div className="text-center py-20 text-slate-400">
              <MessageSquareWarning className="h-10 w-10 mx-auto text-slate-300 mb-2" />
              Kayıt bulunamadı.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 font-semibold border-b">
                    <th className="p-3 w-[100px]">Şikayet No</th>
                    <th className="p-3 w-[120px]">Tarih</th>
                    <th className="p-3 w-[150px]">Müşteri</th>
                    <th className="p-3">Şikayet Detayı</th>
                    <th className="p-3 w-[100px]">Kanal</th>
                    <th className="p-3 w-[120px]">İlgili Departman</th>
                    <th className="p-3 w-[100px]">Durum</th>
                    <th className="p-3 w-[80px] text-center">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredComplaints.map((c) => (
                    <tr 
                      key={c.id} 
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                      onClick={() => openDetails(c)}
                    >
                      <td className="p-3 font-mono font-bold text-indigo-600">{c.complaintNo}</td>
                      <td className="p-3 text-slate-500 whitespace-nowrap">{c.timestamp}</td>
                      <td className="p-3 font-semibold text-slate-700 whitespace-nowrap">{c.customerName}</td>
                      <td className="p-3 text-slate-600 max-w-[300px] truncate">{c.detail}</td>
                      <td className="p-3">
                        <Badge variant="outline" className="text-[10px] whitespace-nowrap bg-white">
                          {c.channel}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <span className={cn(
                          "px-2 py-0.5 rounded text-[10px] font-medium",
                          c.department === 'Kalite' && "bg-rose-50 text-rose-700 border border-rose-100",
                          c.department === 'Üretim' && "bg-amber-50 text-amber-700 border border-amber-100",
                          c.department === 'Satış' && "bg-sky-50 text-sky-700 border border-sky-100",
                          c.department === 'Lojistik' && "bg-purple-50 text-purple-700 border border-purple-100",
                          c.department === 'Planlama' && "bg-teal-50 text-teal-700 border border-teal-100",
                          c.department === 'Seçilmedi' && "bg-slate-100 text-slate-600"
                        )}>
                          {c.department}
                        </span>
                      </td>
                      <td className="p-3">
                        <span className={cn(
                          "px-2.5 py-0.5 rounded-full text-[10px] font-semibold",
                          c.status === 'Yeni' && "bg-blue-100 text-blue-700",
                          c.status === 'İnceleniyor' && "bg-amber-100 text-amber-700",
                          c.status === 'Çözüldü' && "bg-green-100 text-green-700",
                          c.status === 'İptal Edildi' && "bg-slate-200 text-slate-600"
                        )}>
                          {c.status}
                        </span>
                      </td>
                      <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openDetails(c)}>
                          <Edit className="h-3.5 w-3.5 text-slate-500" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Manual Create Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Yeni Müşteri Şikayeti Oluştur</DialogTitle>
            <DialogDescription>
              Şikayet kaydını manuel olarak sisteme ekleyin.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-4">
            <div className="space-y-1 col-span-2">
              <Label className="text-xs font-semibold text-slate-700">Müşteri / Firma Adı *</Label>
              <Input value={formCustomerName} onChange={(e) => setFormCustomerName(e.target.value)} placeholder="Örn: X Savunma Sanayi A.Ş." />
            </div>

            <div className="space-y-1 col-span-2">
              <Label className="text-xs font-semibold text-slate-700">Şikayet Açıklaması / Detayı *</Label>
              <Textarea value={formDetail} onChange={(e) => setFormDetail(e.target.value)} rows={3} placeholder="Şikayetin içeriği..." />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-700">Kanal</Label>
              <Select value={formChannel} onValueChange={setFormChannel}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Mail">Mail</SelectItem>
                  <SelectItem value="Telefon">Telefon</SelectItem>
                  <SelectItem value="Yüz Yüze">Yüz Yüze</SelectItem>
                  <SelectItem value="Google Form">Google Form</SelectItem>
                  <SelectItem value="Diğer">Diğer</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-700">Kayıt Tarihi (Opsiyonel)</Label>
              <Input value={formTimestamp} onChange={(e) => setFormTimestamp(e.target.value)} placeholder="Örn: 03.06.2026 12:45" />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-700">İlgili Departman</Label>
              <Select value={formDepartment} onValueChange={formDepartment => setFormDepartment(formDepartment)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Seçilmedi">Seçilmedi</SelectItem>
                  <SelectItem value="Kalite">Kalite</SelectItem>
                  <SelectItem value="Üretim">Üretim</SelectItem>
                  <SelectItem value="Satış">Satış</SelectItem>
                  <SelectItem value="Lojistik">Lojistik</SelectItem>
                  <SelectItem value="Planlama">Planlama</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-700">İade Durumu</Label>
              <Select value={formReturnStatus} onValueChange={formReturnStatus => setFormReturnStatus(formReturnStatus)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Değerlendiriliyor">Değerlendiriliyor</SelectItem>
                  <SelectItem value="İade Alındı">İade Alındı</SelectItem>
                  <SelectItem value="İade Yok">İade Yok</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateOpen(false)}>İptal</Button>
            <Button onClick={handleCreate} className="bg-indigo-600 hover:bg-indigo-700">Oluştur</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail / Action Dialog */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex justify-between items-center text-lg font-bold pr-6">
              <span>Şikayet Detayı & Yönetim</span>
              {selectedComplaint && (
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => handleDownloadPdf(selectedComplaint)} className="h-8 gap-1">
                    <FileDown className="h-3.5 w-3.5" /> Rapor İndir (PDF)
                  </Button>
                  {canManage && (
                    <Button variant="destructive" size="sm" onClick={() => handleDelete(selectedComplaint.id)} className="h-8 gap-1">
                      <Trash2 className="h-3.5 w-3.5" /> Sil
                    </Button>
                  )}
                </div>
              )}
            </DialogTitle>
          </DialogHeader>

          {selectedComplaint && (
            <div className="space-y-6 py-4">
              {/* PDF Preview Area */}
              <div 
                id={`complaint-report-pdf-${selectedComplaint.id}`}
                className="bg-white p-6 rounded-lg border border-slate-200 space-y-4 text-slate-800"
              >
                {/* Header */}
                <div className="flex justify-between items-start border-b pb-4">
                  <div>
                    <h2 className="text-lg font-black text-indigo-700 tracking-tight">MÜŞTERİ ŞİKAYETİ VE AKSİYON RAPORU</h2>
                    <p className="text-xs text-slate-500 font-bold mt-1">MEDEF ERP 2026 | KALİTE KONTROL BÖLÜMÜ</p>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-mono font-bold text-slate-600 block">{selectedComplaint.complaintNo}</span>
                    <span className="text-xs text-slate-400 block">{selectedComplaint.timestamp}</span>
                  </div>
                </div>

                {/* Complaint Info */}
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="bg-slate-50 p-2.5 rounded border border-slate-100">
                    <span className="text-slate-400 font-bold block mb-0.5">Müşteri / Firma Adı</span>
                    <span className="font-bold text-slate-800">{selectedComplaint.customerName}</span>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded border border-slate-100">
                    <span className="text-slate-400 font-bold block mb-0.5">Kanal / Kaynak</span>
                    <span className="font-bold text-slate-800">{selectedComplaint.channel}</span>
                  </div>
                </div>

                {/* Complaint Detail */}
                <div className="bg-slate-50 p-3 rounded border border-slate-100 text-xs">
                  <span className="text-slate-400 font-bold block mb-1">Müşteri Şikayet Detayı</span>
                  <p className="text-slate-700 leading-relaxed font-mono whitespace-pre-wrap">{selectedComplaint.detail}</p>
                </div>

                {/* Details / Action Fields */}
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="bg-slate-50 p-2 rounded border border-slate-100">
                    <span className="text-slate-400 font-bold block mb-0.5">İlgili Departman</span>
                    <span className="font-bold text-slate-800">{selectedComplaint.department}</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded border border-slate-100">
                    <span className="text-slate-400 font-bold block mb-0.5">İade Durumu</span>
                    <span className="font-bold text-slate-800">{selectedComplaint.returnStatus}</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded border border-slate-100">
                    <span className="text-slate-400 font-bold block mb-0.5">İşlem Durumu</span>
                    <span className="font-bold text-slate-800">{selectedComplaint.status}</span>
                  </div>
                </div>

                {/* Root Cause & Actions */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2">
                  <div className="border border-slate-200 rounded p-3">
                    <span className="text-indigo-600 font-black block mb-1">KÖK NEDEN ANALİZİ</span>
                    <p className="text-slate-600 italic whitespace-pre-wrap">
                      {selectedComplaint.rootCause || "Kök neden henüz girilmedi."}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded p-3">
                    <span className="text-indigo-600 font-black block mb-1">ALINAN AKSİYON / SONUÇ</span>
                    <p className="text-slate-600 italic whitespace-pre-wrap">
                      {selectedComplaint.result || "Aksiyon/Sonuç henüz girilmedi."}
                    </p>
                  </div>
                </div>

                {/* Satisfaction */}
                {selectedComplaint.satisfaction > 0 && (
                  <div className="flex items-center justify-between border-t pt-3 text-xs">
                    <span className="font-bold text-slate-600">Çözüm Sonrası Müşteri Memnuniyeti Skorlama:</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <span 
                          key={star} 
                          className={cn(
                            "text-lg", 
                            star <= selectedComplaint.satisfaction ? "text-amber-500" : "text-slate-200"
                          )}
                        >
                          ★
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Edit Mode Controls (Shown only if user has manage permission) */}
              {canManage && (
                <div className="border-t pt-4 space-y-4">
                  <div className="flex justify-between items-center">
                    <h4 className="font-bold text-sm text-slate-700 flex items-center gap-1">
                      <Settings className="h-4 w-4 text-indigo-600" /> Şikayet Yönetim Paneli
                    </h4>
                    {!isEditing && (
                      <Button variant="outline" size="sm" onClick={() => startEdit(selectedComplaint)}>
                        <Edit className="h-3.5 w-3.5 mr-1" /> Düzenleme Modunu Aç
                      </Button>
                    )}
                  </div>

                  {isEditing && (
                    <div className="bg-slate-50 p-4 rounded-lg border space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-700">Müşteri / Firma Adı</Label>
                          <Input value={formCustomerName} onChange={(e) => setFormCustomerName(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-700">Kayıt Tarihi</Label>
                          <Input value={formTimestamp} onChange={(e) => setFormTimestamp(e.target.value)} />
                        </div>
                        
                        <div className="space-y-1 col-span-2">
                          <Label className="text-xs font-semibold text-slate-700">Şikayet Açıklaması</Label>
                          <Textarea value={formDetail} onChange={(e) => setFormDetail(e.target.value)} rows={2} />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-700">İlgili Sorumlu Departman</Label>
                          <Select value={formDepartment} onValueChange={formDepartment => setFormDepartment(formDepartment)}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Seçilmedi">Seçilmedi</SelectItem>
                              <SelectItem value="Kalite">Kalite</SelectItem>
                              <SelectItem value="Üretim">Üretim</SelectItem>
                              <SelectItem value="Satış">Satış</SelectItem>
                              <SelectItem value="Lojistik">Lojistik</SelectItem>
                              <SelectItem value="Planlama">Planlama</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-700">İade Durumu</Label>
                          <Select value={formReturnStatus} onValueChange={formReturnStatus => setFormReturnStatus(formReturnStatus)}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Değerlendiriliyor">Değerlendiriliyor</SelectItem>
                              <SelectItem value="İade Alındı">İade Alındı</SelectItem>
                              <SelectItem value="İade Yok">İade Yok</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-700">Şikayet Durumu</Label>
                          <Select value={formStatus} onValueChange={(val: any) => setFormStatus(val)}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Yeni">Yeni</SelectItem>
                              <SelectItem value="İnceleniyor">İnceleniyor</SelectItem>
                              <SelectItem value="Çözüldü">Çözüldü</SelectItem>
                              <SelectItem value="İptal Edildi">İptal Edildi</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs font-semibold text-slate-700">Müşteri Memnuniyet Skoru</Label>
                          <Select value={formSatisfaction} onValueChange={formSatisfaction => setFormSatisfaction(formSatisfaction)}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="0">Derecelendirilmedi</SelectItem>
                              <SelectItem value="1">1 Yıldız (Kötü)</SelectItem>
                              <SelectItem value="2">2 Yıldız (Orta Altı)</SelectItem>
                              <SelectItem value="3">3 Yıldız (Orta)</SelectItem>
                              <SelectItem value="4">4 Yıldız (İyi)</SelectItem>
                              <SelectItem value="5">5 Yıldız (Mükemmel)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1 col-span-2">
                          <Label className="text-xs font-semibold text-indigo-700 font-bold">Şikayet Kök Nedeni</Label>
                          <Textarea 
                            value={formRootCause} 
                            onChange={(e) => setFormRootCause(e.target.value)} 
                            placeholder="Yapılan inceleme sonucu şikayete yol açan kök neden detayları..."
                            rows={3} 
                          />
                        </div>

                        <div className="space-y-1 col-span-2">
                          <Label className="text-xs font-semibold text-indigo-700 font-bold">Düzeltici/Önleyici Aksiyon ve Sonuç</Label>
                          <Textarea 
                            value={formResult} 
                            onChange={(e) => setFormResult(e.target.value)} 
                            placeholder="Şikayetin giderilmesi için alınan aksiyonlar ve nihai durum..."
                            rows={3} 
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 border-t pt-3">
                        <Button variant="outline" size="sm" onClick={() => setIsEditing(false)}>İptal</Button>
                        <Button size="sm" onClick={handleUpdate} className="bg-indigo-600 hover:bg-indigo-700">Kaydet</Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Google Form Help Dialog */}
      <Dialog open={isHelpOpen} onOpenChange={setIsHelpOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Google Form Entegrasyon Kılavuzu</DialogTitle>
            <DialogDescription>
              Aşağıdaki adımları takip ederek müşteri şikayeti formunuzu bu ERP sistemine bağlayabilirsiniz.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-2 text-xs text-slate-700 leading-relaxed">
            <div className="space-y-1.5">
              <span className="font-bold text-slate-800">Adım 1: Google Form'a Gidin</span>
              <p>Müşterilerinizin doldurduğu veya dolduracağı Google Form sayfasını düzenleme modunda açın.</p>
            </div>

            <div className="space-y-1.5">
              <span className="font-bold text-slate-800">Adım 2: Apps Script Editörünü Açın</span>
              <p>Sağ üstteki üç nokta (...) menüsünden ya da üst menüdeki <b>Uzantılar (Extensions)</b> altından <b>Apps Script</b> seçeneğine tıklayın.</p>
            </div>

            <div className="space-y-1.5">
              <span className="font-bold text-slate-800">Adım 3: Kodu Yapıştırın</span>
              <p>Editördeki tüm varsayılan kodları silin ve aşağıdaki kodu kopyalayıp yapıştırın:</p>
              
              <div className="relative mt-2 border rounded-md bg-slate-900 text-slate-100 p-3 font-mono text-[10px] max-h-60 overflow-y-auto">
                <pre>{appsScriptCode}</pre>
                <Button 
                  size="icon" 
                  variant="ghost" 
                  onClick={copyToClipboard}
                  className="absolute right-2 top-2 h-7 w-7 text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="font-bold text-slate-800">Adım 4: Tetikleyici (Trigger) Ekleyin</span>
              <p>Apps Script ekranında sol taraftaki saat simgeli <b>Tetikleyiciler (Triggers)</b> sekmesine gelin. Sağ alttaki <b>Tetikleyici Ekle (Add Trigger)</b> butonuna basın:</p>
              <ul className="list-disc pl-5 space-y-1 mt-1 text-[11px]">
                <li>Çalıştırılacak fonksiyon: <code className="bg-slate-100 px-1 py-0.5 rounded">onSubmit</code></li>
                <li>Etkinlik kaynağını seçin: <code className="bg-slate-100 px-1 py-0.5 rounded">Formdan</code></li>
                <li>Etkinlik türünü seçin: <code className="bg-slate-100 px-1 py-0.5 rounded">Form gönderildiğinde (On form submit)</code></li>
              </ul>
              <p className="mt-1">Kaydet butonuna basın ve Google hesabınız için gerekli erişim izinlerini onaylayın.</p>
            </div>

            <div className="bg-indigo-50 border border-indigo-100 rounded-lg p-3 text-indigo-700 flex items-start gap-2">
              <CheckCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
              <span>
                <b>Harika! Entegrasyon Tamamlandı.</b> Artık müşterileriniz Google Formu doldurduğu anda, yeni şikayetler anında listelenmeye başlayacaktır.
              </span>
            </div>
          </div>

          <DialogFooter>
            <Button onClick={() => setIsHelpOpen(false)}>Kılavuzu Kapat</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
