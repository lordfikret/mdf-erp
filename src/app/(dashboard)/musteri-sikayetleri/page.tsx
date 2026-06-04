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
  FileDown, 
  Settings, 
  Copy, 
  Check, 
  MessageCircle,
  HelpCircle,
  TrendingUp,
  AlertTriangle,
  Flame,
  Info,
  ShieldAlert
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
  contactInfo: string;
  caliber: string;
  lotNumber: string;
  purchaseDate: string;
  placeOfPurchase: string;
  storageCondition: string;
  originalPackaging: string;
  oneTimeOccurrence: string;
  natureOfIssue: string;
  detail: string;
  affectedRounds: string;
  totalFired: string;
  firearmBrandModel: string;
  firearmPurchaseDate: string;
  firearmTotalRounds: string;
  lastMaintenance: string;
  lastService: string;
  recoilSpringReplaced: string;
  roundsSinceRecoilSpring: string;
  firearmModified: string;
  modificationDetails: string;
  equipmentDamage: string;
  channel: string;
  department: string;
  returnStatus: string;
  rootCause: string;
  result: string;
  satisfaction: number;
  status: 'Yeni' | 'İnceleniyor' | 'Çözüldü' | 'İptal Edildi';
  createdAt: string;
  mediaUrls?: string;
}

const translateStatus = (status: string) => {
  switch (status) {
    case 'Yeni': return 'New';
    case 'İnceleniyor': return 'Under Investigation';
    case 'Çözüldü': return 'Resolved';
    case 'İptal Edildi': return 'Cancelled';
    default: return status;
  }
};

const translateReturn = (ret: string) => {
  switch (ret) {
    case 'Değerlendiriliyor': return 'Under Review';
    case 'İade Alındı': return 'Returned';
    case 'İade Yok': return 'No Return';
    default: return ret;
  }
};

const translateDept = (dept: string) => {
  switch (dept) {
    case 'Kalite': return 'Quality';
    case 'Üretim': return 'Production';
    case 'Satış': return 'Sales';
    case 'Lojistik': return 'Logistics';
    case 'Planlama': return 'Planning';
    case 'Seçilmedi': return 'Not Selected';
    default: return dept;
  }
};

const translatePackagingOrOccurrence = (val: string) => {
  switch (val) {
    case 'Yes': case 'Evet': return 'Yes';
    case 'No': case 'Hayır': return 'No';
    case 'Değerlendirilmedi': return 'Not Evaluated';
    default: return val;
  }
};

const formatDate = (dateStr: string): string => {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    
    return `${day}.${month}.${year} ${hours}:${minutes}`;
  } catch {
    return dateStr;
  }
};


const BilingualLabel = ({ english, turkish, required = false }: { english: string; turkish: string; required?: boolean }) => (
  <div className="flex flex-col gap-0.5 mb-1 text-left">
    <span className="text-xs font-semibold text-slate-700">
      {english} {required && <span className="text-rose-500 font-bold">*</span>}
    </span>
    <span className="text-[10px] italic font-normal text-slate-400">
      {turkish}
    </span>
  </div>
);

export default function MusteriSikayetleriPage() {
  const { toast } = useToast();
  const { hasPermission, currentUser } = useStore();

  const [complaints, setComplaints] = React.useState<CustomerComplaint[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = React.useState<string>('all');
  
  // Expanded rows state
  const [expandedRows, setExpandedRows] = React.useState<Record<string, boolean>>({});

  // Dynamic unique departments list
  const existingDepartments = React.useMemo(() => {
    const depts = new Set(['Seçilmedi', 'Kalite', 'Üretim', 'Satış', 'Lojistik', 'Planlama']);
    complaints.forEach(c => {
      if (c.department && c.department.trim()) {
        depts.add(c.department);
      }
    });
    return Array.from(depts);
  }, [complaints]);

  // Modals
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [isDetailOpen, setIsDetailOpen] = React.useState(false);
  const [isHelpOpen, setIsHelpOpen] = React.useState(false);
  const [selectedComplaint, setSelectedComplaint] = React.useState<CustomerComplaint | null>(null);

  // Edit / Form States
  const [isEditing, setIsEditing] = React.useState(false);
  const [formCustomerName, setFormCustomerName] = React.useState('');
  const [formContactInfo, setFormContactInfo] = React.useState('');
  const [formCaliber, setFormCaliber] = React.useState('');
  const [formLotNumber, setFormLotNumber] = React.useState('');
  const [formPurchaseDate, setFormPurchaseDate] = React.useState('');
  const [formPlaceOfPurchase, setFormPlaceOfPurchase] = React.useState('');
  const [formStorageCondition, setFormStorageCondition] = React.useState('');
  const [formOriginalPackaging, setFormOriginalPackaging] = React.useState('Değerlendirilmedi');
  const [formOneTimeOccurrence, setFormOneTimeOccurrence] = React.useState('Değerlendirilmedi');
  const [formNatureOfIssue, setFormNatureOfIssue] = React.useState('');
  const [formDetail, setFormDetail] = React.useState('');
  const [formAffectedRounds, setFormAffectedRounds] = React.useState('');
  const [formTotalFired, setFormTotalFired] = React.useState('');
  const [formFirearmBrandModel, setFormFirearmBrandModel] = React.useState('');
  const [formFirearmPurchaseDate, setFormFirearmPurchaseDate] = React.useState('');
  const [formFirearmTotalRounds, setFormFirearmTotalRounds] = React.useState('');
  const [formLastMaintenance, setFormLastMaintenance] = React.useState('');
  const [formLastService, setFormLastService] = React.useState('');
  const [formRecoilSpringReplaced, setFormRecoilSpringReplaced] = React.useState('');
  const [formRoundsSinceRecoilSpring, setFormRoundsSinceRecoilSpring] = React.useState('');
  const [formFirearmModified, setFormFirearmModified] = React.useState('No');
  const [formModificationDetails, setFormModificationDetails] = React.useState('');
  const [formEquipmentDamage, setFormEquipmentDamage] = React.useState('No');
  const [formChannel, setFormChannel] = React.useState('Google Form');
  const [formDepartment, setFormDepartment] = React.useState('Seçilmedi');
  const [formReturnStatus, setFormReturnStatus] = React.useState('Değerlendiriliyor');
  const [formRootCause, setFormRootCause] = React.useState('');
  const [formResult, setFormResult] = React.useState('');
  const [formSatisfaction, setFormSatisfaction] = React.useState('0');
  const [formStatus, setFormStatus] = React.useState<'Yeni' | 'İnceleniyor' | 'Çözüldü' | 'İptal Edildi'>('Yeni');
  const [formTimestamp, setFormTimestamp] = React.useState('');
  const [formMediaUrls, setFormMediaUrls] = React.useState('');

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

  // Google Apps Script code for E-Tablo (Google Sheets) integration
  const appsScriptCode = `function onEditSheet(e) {
  // Bu tetikleyici E-Tabloya yeni satır eklendiğinde çalışacaktır.
  // Not: Apps Script editöründe Tetikleyicilerden (Trigger) "Form Gönderildiğinde" (On Form Submit) olarak ayarlayınız.
  
  var sheet = SpreadsheetApp.getActiveSheet();
  var range = e.range;
  var row = range.getRow();
  
  // Sadece yeni eklenen satırın tüm verilerini çek
  var numColumns = sheet.getLastColumn();
  var values = sheet.getRange(row, 1, 1, numColumns).getValues()[0];
  
  // Kolon Sırasına Göre Eşleştirme (A=1, B=2, C=3, D=4 ...)
  // Soru başlıkları değişse bile, kolon sıraları korunduğu sürece bu kod ASLA bozulmaz.
  var data = {
    timestamp: values[0] ? String(values[0]) : new Date().toLocaleString("tr-TR"), // A Kolonu (Zaman damgası)
    customerName: values[1] ? String(values[1]) : "",       // B Kolonu (Company/Customer Name)
    contactInfo: values[2] ? String(values[2]) : "",        // C Kolonu (Contact Information)
    caliber: values[3] ? String(values[3]) : "",            // D Kolonu (Caliber)
    lotNumber: values[4] ? String(values[4]) : "",          // E Kolonu (Lot Number)
    purchaseDate: values[5] ? String(values[5]) : "",       // F Kolonu (Purchase Date)
    placeOfPurchase: values[6] ? String(values[6]) : "",    // G Kolonu (Place of Purchase)
    storageCondition: values[7] ? String(values[7]) : "",   // H Kolonu (Storage Condition)
    originalPackaging: values[8] ? String(values[8]) : "",  // I Kolonu (Stored in Original Packaging)
    oneTimeOccurrence: values[9] ? String(values[9]) : "",  // J Kolonu (Was it a One-Time Occurrence)
    natureOfIssue: values[10] ? String(values[10]) : "",    // K Kolonu (Nature of Damage/Issue)
    detail: values[11] ? String(values[11]) : "",           // L Kolonu (Detailed Description)
    mediaUrls: values[12] ? String(values[12]) : "",        // M Kolonu (Please Upload Videos Or Pictures)
    affectedRounds: values[13] ? String(values[13]) : "",   // N Kolonu (Number of Affected Rounds)
    totalFired: values[14] ? String(values[14]) : "",       // O Kolonu (Total Rounds Fired)
    firearmBrandModel: values[15] ? String(values[15]) : "",// P Kolonu (Firearm Brand & Model)
    firearmPurchaseDate: values[16] ? String(values[16]) : "",// Q Kolonu (Purchase Date of Firearm)
    firearmTotalRounds: values[17] ? String(values[17]) : "",// R Kolonu (Estimated Total Rounds Fired)
    lastMaintenance: values[18] ? String(values[18]) : "",  // S Kolonu (Date of Last Maintenance)
    lastService: values[19] ? String(values[19]) : "",      // T Kolonu (Date of Last Service)
    recoilSpringReplaced: values[20] ? String(values[20]) : "",// U Kolonu (When Recoil Spring Replaced)
    roundsSinceRecoilSpring: values[21] ? String(values[21]) : "",// V Kolonu (Rounds since Recoil Spring)
    firearmModified: values[22] ? String(values[22]) : "",   // W Kolonu (Has Firearm Been Modified)
    modificationDetails: values[23] ? String(values[23]) : "",// X Kolonu (If Yes, Specify Details)
    equipmentDamage: values[24] ? String(values[24]) : "",    // Y Kolonu (Equipment Damage)
    channel: "Google E-Tablo"
  };

  // Eğer Müşteri Adı ve Detay boşsa gönderme (Başlık satırı tetiklenirse engellemek için)
  if (!data.customerName || !data.detail) {
    return;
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
        contactInfo: formContactInfo,
        caliber: formCaliber,
        lotNumber: formLotNumber,
        purchaseDate: formPurchaseDate,
        placeOfPurchase: formPlaceOfPurchase,
        storageCondition: formStorageCondition,
        originalPackaging: formOriginalPackaging,
        oneTimeOccurrence: formOneTimeOccurrence,
        natureOfIssue: formNatureOfIssue,
        detail: formDetail,
        affectedRounds: formAffectedRounds,
        totalFired: formTotalFired,
        firearmBrandModel: formFirearmBrandModel,
        firearmPurchaseDate: formFirearmPurchaseDate,
        firearmTotalRounds: formFirearmTotalRounds,
        lastMaintenance: formLastMaintenance,
        lastService: formLastService,
        recoilSpringReplaced: formRecoilSpringReplaced,
        roundsSinceRecoilSpring: formRoundsSinceRecoilSpring,
        firearmModified: formFirearmModified,
        modificationDetails: formModificationDetails,
        equipmentDamage: formEquipmentDamage,
        channel: formChannel,
        department: formDepartment,
        returnStatus: formReturnStatus,
        rootCause: formRootCause,
        result: formResult,
        satisfaction: Number(formSatisfaction),
        status: formStatus,
        mediaUrls: formMediaUrls,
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
        contactInfo: formContactInfo,
        caliber: formCaliber,
        lotNumber: formLotNumber,
        purchaseDate: formPurchaseDate,
        placeOfPurchase: formPlaceOfPurchase,
        storageCondition: formStorageCondition,
        originalPackaging: formOriginalPackaging,
        oneTimeOccurrence: formOneTimeOccurrence,
        natureOfIssue: formNatureOfIssue,
        detail: formDetail,
        affectedRounds: formAffectedRounds,
        totalFired: formTotalFired,
        firearmBrandModel: formFirearmBrandModel,
        firearmPurchaseDate: formFirearmPurchaseDate,
        firearmTotalRounds: formFirearmTotalRounds,
        lastMaintenance: formLastMaintenance,
        lastService: formLastService,
        recoilSpringReplaced: formRecoilSpringReplaced,
        roundsSinceRecoilSpring: formRoundsSinceRecoilSpring,
        firearmModified: formFirearmModified,
        modificationDetails: formModificationDetails,
        equipmentDamage: formEquipmentDamage,
        channel: formChannel,
        department: formDepartment,
        returnStatus: formReturnStatus,
        rootCause: formRootCause,
        result: formResult,
        satisfaction: Number(formSatisfaction),
        status: formStatus,
        timestamp: formTimestamp,
        mediaUrls: formMediaUrls
      });

      toast({ title: 'Başarılı', description: 'Şikayet başarıyla güncellendi.' });
      setIsEditing(false);
      
      const updated = {
        ...selectedComplaint,
        customerName: formCustomerName,
        contactInfo: formContactInfo,
        caliber: formCaliber,
        lotNumber: formLotNumber,
        purchaseDate: formPurchaseDate,
        placeOfPurchase: formPlaceOfPurchase,
        storageCondition: formStorageCondition,
        originalPackaging: formOriginalPackaging,
        oneTimeOccurrence: formOneTimeOccurrence,
        natureOfIssue: formNatureOfIssue,
        detail: formDetail,
        affectedRounds: formAffectedRounds,
        totalFired: formTotalFired,
        firearmBrandModel: formFirearmBrandModel,
        firearmPurchaseDate: formFirearmPurchaseDate,
        firearmTotalRounds: formFirearmTotalRounds,
        lastMaintenance: formLastMaintenance,
        lastService: formLastService,
        recoilSpringReplaced: formRecoilSpringReplaced,
        roundsSinceRecoilSpring: formRoundsSinceRecoilSpring,
        firearmModified: formFirearmModified,
        modificationDetails: formModificationDetails,
        equipmentDamage: formEquipmentDamage,
        channel: formChannel,
        department: formDepartment,
        returnStatus: formReturnStatus,
        rootCause: formRootCause,
        result: formResult,
        satisfaction: Number(formSatisfaction),
        status: formStatus,
        timestamp: formTimestamp,
        mediaUrls: formMediaUrls
      };
      
      setSelectedComplaint(updated);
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
    setFormContactInfo(complaint.contactInfo || '');
    setFormCaliber(complaint.caliber || '');
    setFormLotNumber(complaint.lotNumber || '');
    setFormPurchaseDate(complaint.purchaseDate || '');
    setFormPlaceOfPurchase(complaint.placeOfPurchase || '');
    setFormStorageCondition(complaint.storageCondition || '');
    setFormOriginalPackaging(complaint.originalPackaging || 'Değerlendirilmedi');
    setFormOneTimeOccurrence(complaint.oneTimeOccurrence || 'Değerlendirilmedi');
    setFormNatureOfIssue(complaint.natureOfIssue || '');
    setFormDetail(complaint.detail);
    setFormAffectedRounds(complaint.affectedRounds || '');
    setFormTotalFired(complaint.totalFired || '');
    setFormFirearmBrandModel(complaint.firearmBrandModel || '');
    setFormFirearmPurchaseDate(complaint.firearmPurchaseDate || '');
    setFormFirearmTotalRounds(complaint.firearmTotalRounds || '');
    setFormLastMaintenance(complaint.lastMaintenance || '');
    setFormLastService(complaint.lastService || '');
    setFormRecoilSpringReplaced(complaint.recoilSpringReplaced || '');
    setFormRoundsSinceRecoilSpring(complaint.roundsSinceRecoilSpring || '');
    setFormFirearmModified(complaint.firearmModified || 'No');
    setFormModificationDetails(complaint.modificationDetails || '');
    setFormEquipmentDamage(complaint.equipmentDamage || 'No');
    setFormChannel(complaint.channel);
    setFormDepartment(complaint.department);
    setFormReturnStatus(complaint.returnStatus);
    setFormRootCause(complaint.rootCause || '');
    setFormResult(complaint.result || '');
    setFormSatisfaction(String(complaint.satisfaction || 0));
    setFormStatus(complaint.status);
    setFormTimestamp(complaint.timestamp);
    setFormMediaUrls(complaint.mediaUrls || '');
    setIsEditing(true);
  };

  const resetForm = () => {
    setFormCustomerName('');
    setFormContactInfo('');
    setFormCaliber('');
    setFormLotNumber('');
    setFormPurchaseDate('');
    setFormPlaceOfPurchase('');
    setFormStorageCondition('');
    setFormOriginalPackaging('Değerlendirilmedi');
    setFormOneTimeOccurrence('Değerlendirilmedi');
    setFormNatureOfIssue('');
    setFormDetail('');
    setFormAffectedRounds('');
    setFormTotalFired('');
    setFormFirearmBrandModel('');
    setFormFirearmPurchaseDate('');
    setFormFirearmTotalRounds('');
    setFormLastMaintenance('');
    setFormLastService('');
    setFormRecoilSpringReplaced('');
    setFormRoundsSinceRecoilSpring('');
    setFormFirearmModified('No');
    setFormModificationDetails('');
    setFormEquipmentDamage('No');
    setFormChannel('Google Form');
    setFormDepartment('Seçilmedi');
    setFormReturnStatus('Değerlendiriliyor');
    setFormRootCause('');
    setFormResult('');
    setFormSatisfaction('0');
    setFormStatus('Yeni');
    setFormTimestamp('');
    setFormMediaUrls('');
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
      pdf.save(`Sikayet_Analiz_Raporu_${complaint.complaintNo}.pdf`);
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
                          (c.lotNumber && c.lotNumber.toLowerCase().includes(searchQuery.toLowerCase())) ||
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
              placeholder="Şikayet no, müşteri adı, lot no veya detaylarda ara..." 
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
                  {existingDepartments.map(dept => (
                    <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                  ))}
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
                    <th className="p-3 w-[100px]">
                      <div>Complaint No</div>
                      <div className="text-[9px] italic font-normal text-slate-400">Şikayet No</div>
                    </th>
                    <th className="p-3 w-[120px]">
                      <div>Date & Customer</div>
                      <div className="text-[9px] italic font-normal text-slate-400">Tarih & Müşteri</div>
                    </th>
                    <th className="p-3 w-[120px]">
                      <div>Caliber & Lot</div>
                      <div className="text-[9px] italic font-normal text-slate-400">Kalibre & Lot</div>
                    </th>
                    <th className="p-3">
                      <div>Problem & Media</div>
                      <div className="text-[9px] italic font-normal text-slate-400">Arıza Detayı & Ekler</div>
                    </th>
                    <th className="p-3 w-[140px]">
                      <div>Responsible Dept.</div>
                      <div className="text-[9px] italic font-normal text-slate-400">Sorumlu Dep.</div>
                    </th>
                    <th className="p-3 w-[100px]">
                      <div>Return Status</div>
                      <div className="text-[9px] italic font-normal text-slate-400">İade Durumu</div>
                    </th>
                    <th className="p-3 w-[90px]">
                      <div>Status</div>
                      <div className="text-[9px] italic font-normal text-slate-400">Durum</div>
                    </th>
                    <th className="p-3 w-[70px] text-center">
                      <div>Action</div>
                      <div className="text-[9px] italic font-normal text-slate-400">İşlem</div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredComplaints.map((c) => {
                    const isExpanded = !!expandedRows[c.id];
                    return (
                      <React.Fragment key={c.id}>
                        {/* Row 1: Core Details */}
                        <tr 
                          className="hover:bg-slate-50/75 transition-colors cursor-pointer border-t"
                          onClick={(e) => {
                            // Don't toggle if clicking links or action buttons
                            const target = e.target as HTMLElement;
                            if (target.closest('a') || target.closest('button')) return;
                            setExpandedRows(prev => ({ ...prev, [c.id]: !prev[c.id] }));
                          }}
                        >
                          <td className="p-3 font-mono font-bold text-indigo-600 align-top">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] text-slate-400 font-bold">
                                {isExpanded ? '▼' : '▶'}
                              </span>
                              {c.complaintNo}
                            </div>
                          </td>
                          <td className="p-3 align-top space-y-0.5">
                            <div className="font-bold text-slate-700">{c.customerName}</div>
                            <div className="text-slate-400 text-[10px]">{formatDate(c.timestamp)}</div>
                            {c.satisfaction > 0 && (
                              <div className="flex text-amber-500 text-xs mt-1">
                                {Array.from({ length: 5 }).map((_, i) => (
                                  <span key={i}>{i < c.satisfaction ? '★' : '☆'}</span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="p-3 align-top space-y-0.5">
                            <div className="text-slate-600 font-semibold">{c.caliber || '-'}</div>
                            {c.lotNumber && (
                              <div className="text-slate-400 text-[10px] font-mono">Lot: <span className="font-bold text-slate-600">{c.lotNumber}</span></div>
                            )}
                          </td>
                          <td className="p-3 align-top space-y-1">
                            <div className="text-slate-600 font-normal line-clamp-2">{c.detail}</div>
                            {c.mediaUrls && (
                              <div className="flex flex-wrap gap-2 text-[10px] pt-1">
                                {c.mediaUrls.split(/[\s,]+/).filter(Boolean).map((link, idx) => (
                                  <a 
                                    key={idx} 
                                    href={link} 
                                    target="_blank" 
                                    rel="noopener noreferrer" 
                                    onClick={(e) => e.stopPropagation()} 
                                    className="text-indigo-600 hover:text-indigo-800 underline font-mono flex items-center gap-0.5"
                                  >
                                    🔗 Ek-{idx + 1}
                                  </a>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="p-3 align-top">
                            <span className="font-medium text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                              {c.department || 'Seçilmedi'}
                            </span>
                          </td>
                          <td className="p-3 align-top text-slate-600 font-medium">
                            {c.returnStatus || 'Değerlendiriliyor'}
                          </td>
                          <td className="p-3 align-top">
                            <span className={cn(
                              "px-2.5 py-0.5 rounded-full text-[10px] font-semibold block w-fit",
                              c.status === 'Yeni' && "bg-blue-100 text-blue-700",
                              c.status === 'İnceleniyor' && "bg-amber-100 text-amber-700",
                              c.status === 'Çözüldü' && "bg-green-100 text-green-700",
                              c.status === 'İptal Edildi' && "bg-slate-200 text-slate-600"
                            )}>
                              {c.status}
                            </span>
                          </td>
                          <td className="p-3 text-center align-top" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-center gap-1">
                              <Button variant="outline" size="sm" className="h-7 px-2 text-[10px]" onClick={() => openDetails(c)}>
                                Yönet
                              </Button>
                            </div>
                          </td>
                        </tr>

                        {/* Row 2: Expanded Google Form Details Grid */}
                        {isExpanded && (
                          <tr className="bg-slate-50/70 border-b">
                            <td colSpan={8} className="p-4">
                              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm animate-in fade-in slide-in-from-top-1 duration-200">
                                {/* Card 1: Customer & Purchase Info */}
                                <div className="space-y-2 border-r border-slate-100 pr-4">
                                  <h4 className="font-bold text-xs text-indigo-600 flex items-center gap-1">
                                    <User className="h-3.5 w-3.5" /> Müşteri & Satın Alım (Customer & Purchase)
                                  </h4>
                                  <div className="grid grid-cols-1 gap-1 text-[11px]">
                                    <div><span className="text-slate-400 font-medium">İletişim / Contact: </span><span className="text-slate-700 font-bold break-all">{c.contactInfo || '-'}</span></div>
                                    <div><span className="text-slate-400 font-medium">Kanal / Channel: </span><span className="text-slate-700 font-semibold">{c.channel}</span></div>
                                    <div><span className="text-slate-400 font-medium">Ürün Alım Tarihi / Purchase Date: </span><span className="text-slate-700 font-semibold">{c.purchaseDate || '-'}</span></div>
                                    <div><span className="text-slate-400 font-medium">Satın Alınan Yer / Place of Purchase: </span><span className="text-slate-700 font-semibold">{c.placeOfPurchase || '-'}</span></div>
                                    <div><span className="text-slate-400 font-medium">Depolama / Storage Condition: </span><span className="text-slate-700 font-semibold">{c.storageCondition || '-'}</span></div>
                                    <div><span className="text-slate-400 font-medium">Orijinal Kutu / Original Packaging: </span><span className="text-slate-700 font-semibold">{c.originalPackaging || '-'}</span></div>
                                  </div>
                                </div>

                                {/* Card 2: Technical & Firearm Info */}
                                <div className="space-y-2 border-r border-slate-100 pr-4">
                                  <h4 className="font-bold text-xs text-indigo-600 flex items-center gap-1">
                                    <Layers className="h-3.5 w-3.5" /> Silah Detayları (Firearm Specs)
                                  </h4>
                                  <div className="grid grid-cols-1 gap-1 text-[11px]">
                                    <div><span className="text-slate-400 font-medium">Silah Marka/Model / Brand & Model: </span><span className="text-slate-700 font-semibold">{c.firearmBrandModel || '-'}</span></div>
                                    <div><span className="text-slate-400 font-medium">Silah Alım Tarihi / Firearm Purchase: </span><span className="text-slate-700 font-semibold">{c.firearmPurchaseDate || '-'}</span></div>
                                    <div><span className="text-slate-400 font-medium">Toplam Atım / Total Rounds: </span><span className="text-slate-700 font-semibold">{c.firearmTotalRounds || '-'}</span></div>
                                    <div><span className="text-slate-400 font-medium">Son Bakım / Last Maintenance: </span><span className="text-slate-700 font-semibold">{c.lastMaintenance || '-'}</span></div>
                                    <div><span className="text-slate-400 font-medium">Son Servis / Last Service: </span><span className="text-slate-700 font-semibold">{c.lastService || '-'}</span></div>
                                    <div><span className="text-slate-400 font-medium">Yay Değişimi / Recoil Spring: </span><span className="text-slate-700 font-semibold">{c.recoilSpringReplaced || '-'} ({c.roundsSinceRecoilSpring || '0'} atım)</span></div>
                                    <div><span className="text-slate-400 font-medium">Modifikasyon / Modified: </span><span className="text-slate-700 font-semibold">{c.firearmModified === 'Yes' ? `Evet (${c.modificationDetails || '-'})` : 'Hayır'}</span></div>
                                  </div>
                                </div>

                                {/* Card 3: Complaint Occurrence & Issue */}
                                <div className="space-y-2 border-r border-slate-100 pr-4">
                                  <h4 className="font-bold text-xs text-indigo-600 flex items-center gap-1">
                                    <Flame className="h-3.5 w-3.5" /> Hata & Hasar (Issue & Occurrence)
                                  </h4>
                                  <div className="grid grid-cols-1 gap-1 text-[11px]">
                                    <div><span className="text-slate-400 font-medium">Hata Türü / Issue Nature: </span><span className="text-slate-700 font-semibold">{c.natureOfIssue || '-'}</span></div>
                                    <div><span className="text-slate-400 font-medium">Tek Seferlik mi / One-Time: </span><span className="text-slate-700 font-semibold">{c.oneTimeOccurrence || '-'}</span></div>
                                    <div><span className="text-slate-400 font-medium">Etkilenen Atım / Affected Rounds: </span><span className="text-slate-700 font-semibold">{c.affectedRounds || '0'} / {c.totalFired || '0'}</span></div>
                                    <div><span className="text-slate-400 font-medium">Cihaz/Silah Hasarı / Equipment Damage: </span><span className="text-slate-700 font-semibold">{c.equipmentDamage || '-'}</span></div>
                                  </div>
                                </div>

                                {/* Card 4: Analysis & Result */}
                                <div className="space-y-2">
                                  <h4 className="font-bold text-xs text-indigo-600 flex items-center gap-1">
                                    <ShieldAlert className="h-3.5 w-3.5" /> Değerlendirme (Analysis & Results)
                                  </h4>
                                  <div className="grid grid-cols-1 gap-2 text-[11px]">
                                    <div>
                                      <span className="text-indigo-700 font-bold block">[Kök Neden / Root Cause]:</span>
                                      <p className="text-slate-600 italic whitespace-pre-wrap mt-0.5">{c.rootCause || 'Analiz henüz tamamlanmadı'}</p>
                                    </div>
                                    <div>
                                      <span className="text-emerald-700 font-bold block">[Düzeltici Aksiyon / Action]:</span>
                                      <p className="text-slate-600 italic whitespace-pre-wrap mt-0.5">{c.result || 'Sonuç girilmedi'}</p>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Manual Create Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Yeni Müşteri Şikayeti Oluştur</DialogTitle>
            <DialogDescription>
              Şikayet kaydını form sorularına uygun olarak manuel oluşturun.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-4 text-xs">
            {/* Section 1: Customer & Info */}
            <div className="col-span-2 border-b pb-2">
              <h4 className="font-bold text-indigo-700 text-sm">Müşteri ve İletişim Bilgileri</h4>
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Company/Customer Name" turkish="Müşteri / Firma Adı" required />
              <Input value={formCustomerName} onChange={(e) => setFormCustomerName(e.target.value)} placeholder="Örn: X Savunma Sanayi A.Ş." />
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Contact Information" turkish="İletişim Bilgisi" required />
              <Input value={formContactInfo} onChange={(e) => setFormContactInfo(e.target.value)} placeholder="Örn: email@address.com, +90..." />
            </div>

            {/* Section 2: Ammunition Details */}
            <div className="col-span-2 border-b pb-2 pt-2">
              <h4 className="font-bold text-indigo-700 text-sm">Mühimmat Detayları</h4>
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Caliber" turkish="Kalibre" />
              <Select value={formCaliber} onValueChange={setFormCaliber}>
                <SelectTrigger>
                  <SelectValue placeholder="Kalibre Seçiniz" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="9x19 mm 124 grain FMJ">9x19 mm 124 grain FMJ</SelectItem>
                  <SelectItem value="9x19 mm 115 grain FMJ">9x19 mm 115 grain FMJ</SelectItem>
                  <SelectItem value="9x19 mm 124 grain Hollow Point">9x19 mm 124 grain Hollow Point</SelectItem>
                  <SelectItem value="9x19 mm 147 grain FMJ">9x19 mm 147 grain FMJ</SelectItem>
                  <SelectItem value="5.56x45 mm 55 grain FMJ">5.56x45 mm 55 grain FMJ</SelectItem>
                  <SelectItem value="5.56x45 mm 62 grain FMJ">5.56x45 mm 62 grain FMJ</SelectItem>
                  <SelectItem value="5.56x45 mm 62 grain FMJ SS109">5.56x45 mm 62 grain FMJ SS109</SelectItem>
                  <SelectItem value="9x18 mm 95 grain FMJ">9x18 mm 95 grain FMJ</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Lot Number" turkish="Lot Numarası" />
              <Input value={formLotNumber} onChange={(e) => setFormLotNumber(e.target.value)} placeholder="Örn: LOT-2026-03" />
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Purchase Date of the Product (Optional)" turkish="Ürün Satın Alım Tarihi (İsteğe Bağlı)" />
              <Input value={formPurchaseDate} onChange={(e) => setFormPurchaseDate(e.target.value)} placeholder="Örn: 15.04.2026" />
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Place of Purchase (Optional)" turkish="Satın Alınan Yer (İsteğe Bağlı)" />
              <Input value={formPlaceOfPurchase} onChange={(e) => setFormPlaceOfPurchase(e.target.value)} placeholder="Örn: Ankara Bölge Distribütörü" />
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Storage Condition Of Cartridges:" turkish="Mühimmat Depolama Koşulları" />
              <Input value={formStorageCondition} onChange={(e) => setFormStorageCondition(e.target.value)} placeholder="Örn: Kuru, nemsiz, oda sıcaklığı" />
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Were Cartridges Stored In Original Packaging?" turkish="Orijinal Kutuda mı Muhafaza Edildi?" />
              <Select value={formOriginalPackaging} onValueChange={setFormOriginalPackaging}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Yes">Evet (Yes)</SelectItem>
                  <SelectItem value="No">Hayır (No)</SelectItem>
                  <SelectItem value="Değerlendirilmedi">Değerlendirilmedi</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Section 3: Nature of Problem */}
            <div className="col-span-2 border-b pb-2 pt-2">
              <h4 className="font-bold text-indigo-700 text-sm">Hasar ve Arıza Detayları</h4>
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Nature Of Damage/Issue" turkish="Hata/Arıza Türü" />
              <Select value={formNatureOfIssue} onValueChange={setFormNatureOfIssue}>
                <SelectTrigger>
                  <SelectValue placeholder="Hasar Türü Seçiniz" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Feed/Ejection">Besleme / Kovan Fırlatma Hatası (Feed/Ejection)</SelectItem>
                  <SelectItem value="Failure to Fire">Ateşleme Hatası (Failure to Fire)</SelectItem>
                  <SelectItem value="Cracking/Fracture">Kovan Çatlaması / Kırılma (Cracking/Fracture)</SelectItem>
                  <SelectItem value="Diğer">Diğer (Other)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Was The Issue A One-Time Occurrence?" turkish="Hata Tek Seferlik miydi?" />
              <Select value={formOneTimeOccurrence} onValueChange={setFormOneTimeOccurrence}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Yes">Evet (Yes)</SelectItem>
                  <SelectItem value="No">Hayır (No)</SelectItem>
                  <SelectItem value="Değerlendirilmedi">Değerlendirilmedi</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Number Of Affected Rounds:" turkish="Hatalı Mühimmat Adedi" required />
              <Input value={formAffectedRounds} onChange={(e) => setFormAffectedRounds(e.target.value)} placeholder="Örn: 25" />
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Total Rounds Has Been Fired" turkish="Atılan Toplam Mühimmat Adedi" />
              <Input value={formTotalFired} onChange={(e) => setFormTotalFired(e.target.value)} placeholder="Örn: 500" />
            </div>
            <div className="space-y-1 col-span-2">
              <BilingualLabel english="Detailed Description Of the Issue" turkish="Şikayet Açıklaması / Detayı" required />
              <Textarea value={formDetail} onChange={(e) => setFormDetail(e.target.value)} rows={3} placeholder="Müşterinin problemi tarif eden açık beyanı..." />
            </div>

            {/* Section 4: Firearm Details */}
            <div className="col-span-2 border-b pb-2 pt-2">
              <h4 className="font-bold text-indigo-700 text-sm">Silah Bilgileri</h4>
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Firearm Brand & Model:" turkish="Silah Marka & Model" required />
              <Input value={formFirearmBrandModel} onChange={(e) => setFormFirearmBrandModel(e.target.value)} placeholder="Örn: Glock 19 Gen 5" />
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Puchase Date Of The Firearm" turkish="Silah Satın Alım Tarihi" />
              <Input value={formFirearmPurchaseDate} onChange={(e) => setFormFirearmPurchaseDate(e.target.value)} placeholder="Örn: 2024-05" />
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Estimated Total Rounds Fired With The Firearm" turkish="Silahla Yapılan Tahmini Atım Adedi" />
              <Input value={formFirearmTotalRounds} onChange={(e) => setFormFirearmTotalRounds(e.target.value)} placeholder="Örn: 3000" />
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Date Of Last Maintenance/Cleaning:" turkish="Son Bakım/Temizlik Tarihi" />
              <Input value={formLastMaintenance} onChange={(e) => setFormLastMaintenance(e.target.value)} placeholder="Örn: Her kullanımdan sonra" />
            </div>
            <div className="space-y-1">
              <BilingualLabel english="When Was The Recoil Spring Last Replaced?" turkish="Geri Tepme Yayı Değişim Tarihi" />
              <Input value={formRecoilSpringReplaced} onChange={(e) => setFormRecoilSpringReplaced(e.target.value)} placeholder="Örn: Değiştirilmedi" />
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Approx. Rounds Fired Since Recoil Spring Replaced?" turkish="Yayla Atılan Tahmini Atım" />
              <Input value={formRoundsSinceRecoilSpring} onChange={(e) => setFormRoundsSinceRecoilSpring(e.target.value)} placeholder="Örn: 3000" />
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Has The Firearm Been Modified?" turkish="Silah Modifiye Edildi mi?" />
              <Select value={formFirearmModified} onValueChange={setFormFirearmModified}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Yes">Evet (Yes)</SelectItem>
                  <SelectItem value="No">Hayır (No)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <BilingualLabel english="If Yes, Specify:" turkish="Modifikasyon Detayları (Varsa)" />
              <Input value={formModificationDetails} onChange={(e) => setFormModificationDetails(e.target.value)} placeholder="Örn: Namlu değişimi, tetik seti" />
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Equipment Damage?" turkish="Cihaz/Silah Hasarı Var mı?" />
              <Select value={formEquipmentDamage} onValueChange={setFormEquipmentDamage}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Yes">Evet (Yes)</SelectItem>
                  <SelectItem value="No">Hayır (No)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <BilingualLabel english="Channel" turkish="Kayıt Kanalı" />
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
            <div className="space-y-1 col-span-2">
              <BilingualLabel english="Please Upload Videos Or Pictures Of The Issue. (URLs)" turkish="Resim/Video Yükleme Linkleri" />
              <Input value={formMediaUrls} onChange={(e) => setFormMediaUrls(e.target.value)} placeholder="Örn: Google Drive veya Dosya Linki" />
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
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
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
                className="bg-white p-6 rounded-lg border border-slate-300 space-y-4 text-slate-800"
              >
                {/* Premium Dark Header */}
                <div className="bg-slate-950 text-white p-4 rounded-t-lg -mx-6 -mt-6 flex justify-between items-center border-b border-indigo-500">
                  <div className="flex items-center gap-3">
                    <img 
                      src="https://images.crunchbase.com/image/upload/c_pad,h_256,w_256,f_auto,q_auto:eco,dpr_1/54a422821e1b446994fa413bb11a79ac" 
                      alt="Medef Defence Logo" 
                      className="h-12 w-12 object-contain bg-white rounded p-0.5"
                      crossOrigin="anonymous"
                    />
                    <div>
                      <h2 className="text-sm font-black text-indigo-400 tracking-wider">
                        MEDEF DEFENCE ANALYSIS REPORT
                      </h2>
                      <p className="text-[9px] text-slate-400 font-semibold tracking-wide mt-0.5">
                        AMMUNITION & FIREARM FAILURE ANALYSIS REPORT
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-mono font-bold bg-indigo-900/50 border border-indigo-500/40 text-indigo-300 px-2 py-0.5 rounded block mb-1">
                      {selectedComplaint.complaintNo}
                    </span>
                    <span className="text-[10px] text-slate-400 block">{formatDate(selectedComplaint.timestamp)}</span>
                  </div>
                </div>

                {/* Grid 1: Customer & Purchase Info */}
                <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                  <div className="bg-slate-50 p-2 rounded border border-slate-100">
                    <span className="text-slate-400 font-bold block mb-0.5">Company/Customer Name</span>
                    <span className="font-bold text-slate-800 break-words block">{selectedComplaint.customerName}</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded border border-slate-100">
                    <span className="text-slate-400 font-bold block mb-0.5">Channel / Source</span>
                    <span className="font-bold text-slate-800">{selectedComplaint.channel === 'Google E-Tablo' ? 'Google Sheets' : selectedComplaint.channel}</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded border border-slate-100 col-span-2">
                    <span className="text-slate-400 font-bold block mb-0.5">Contact Information</span>
                    <span className="font-bold text-slate-800 break-words block whitespace-normal min-h-[30px]">{selectedComplaint.contactInfo || '-'}</span>
                  </div>
                  
                  <div className="bg-slate-50 p-2 rounded border border-slate-100">
                    <span className="text-slate-400 font-bold block mb-0.5">Purchase Date of the Product</span>
                    <span className="font-bold text-slate-800">{selectedComplaint.purchaseDate || '-'}</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded border border-slate-100">
                    <span className="text-slate-400 font-bold block mb-0.5">Place of Purchase</span>
                    <span className="font-bold text-slate-800">{selectedComplaint.placeOfPurchase || '-'}</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded border border-slate-100 col-span-2">
                    <span className="text-slate-400 font-bold block mb-0.5">Storage Condition Of Cartridges</span>
                    <span className="font-bold text-slate-800 break-words block whitespace-normal">{selectedComplaint.storageCondition || '-'}</span>
                  </div>
                </div>

                {/* Grid 2: Ammunition Technical Details */}
                <div className="border border-slate-200/80 rounded-lg p-3 space-y-2 text-[11px]">
                  <h3 className="font-bold text-indigo-700 border-b pb-1 text-xs">Ammunition and Failure Findings</h3>
                  <div className="grid grid-cols-4 gap-2.5">
                    <div>
                      <span className="text-slate-400 font-bold block">Caliber</span>
                      <span className="font-bold text-slate-800">{selectedComplaint.caliber || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold block">Lot Number</span>
                      <span className="font-bold text-slate-800 font-mono">{selectedComplaint.lotNumber || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold block">Nature Of Damage/Issue</span>
                      <span className="font-bold text-slate-800">{selectedComplaint.natureOfIssue || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold block">Affected / Fired Rounds</span>
                      <span className="font-bold text-slate-800">{selectedComplaint.affectedRounds || '0'} / {selectedComplaint.totalFired || '0'} Rounds</span>
                    </div>

                    <div>
                      <span className="text-slate-400 font-bold block">Original Packaging?</span>
                      <span className="font-bold text-slate-800">{translatePackagingOrOccurrence(selectedComplaint.originalPackaging)}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold block">One-Time Occurrence?</span>
                      <span className="font-bold text-slate-800">{translatePackagingOrOccurrence(selectedComplaint.oneTimeOccurrence)}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold block">Equipment Damage?</span>
                      <span className={cn("font-bold", selectedComplaint.equipmentDamage === 'Yes' || selectedComplaint.equipmentDamage === 'Evet' ? "text-rose-600 font-black" : "text-slate-800")}>
                        {translatePackagingOrOccurrence(selectedComplaint.equipmentDamage)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Grid 3: Firearm Specification */}
                <div className="border border-slate-200/80 rounded-lg p-3 space-y-2 text-[11px]">
                  <h3 className="font-bold text-indigo-700 border-b pb-1 text-xs">Firearm Specifications & History</h3>
                  <div className="grid grid-cols-4 gap-2.5">
                    <div>
                      <span className="text-slate-400 font-bold block">Firearm Brand & Model</span>
                      <span className="font-bold text-slate-800">{selectedComplaint.firearmBrandModel || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold block">Estimated Total Rounds Fired</span>
                      <span className="font-bold text-slate-800">{selectedComplaint.firearmTotalRounds || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold block">Date Of Last Maintenance</span>
                      <span className="font-bold text-slate-800">{selectedComplaint.lastMaintenance || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold block">Recoil Spring Replaced</span>
                      <span className="font-bold text-slate-800">{selectedComplaint.recoilSpringReplaced || '-'} ({selectedComplaint.roundsSinceRecoilSpring || '0'} rounds)</span>
                    </div>

                    <div>
                      <span className="text-slate-400 font-bold block">Has Firearm Been Modified?</span>
                      <span className="font-bold text-slate-800">
                        {selectedComplaint.firearmModified === 'Yes' || selectedComplaint.firearmModified === 'Evet' ? `Yes (${selectedComplaint.modificationDetails || '-'})` : 'No'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold block">Purchase Date Of Firearm</span>
                      <span className="font-bold text-slate-800">{selectedComplaint.firearmPurchaseDate || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold block">Date Of Last Service</span>
                      <span className="font-bold text-slate-800">{selectedComplaint.lastService || '-'}</span>
                    </div>
                  </div>
                </div>

                {/* Complaint Detail */}
                <div className="bg-slate-50 p-3 rounded border border-slate-100 text-xs">
                  <span className="text-slate-400 font-bold block mb-1">Detailed Description Of the Issue</span>
                  <p className="text-slate-700 leading-relaxed font-mono whitespace-pre-wrap">{selectedComplaint.detail}</p>
                </div>

                {/* Uploaded Media Files */}
                {selectedComplaint.mediaUrls && (
                  <div className="bg-slate-50 p-3 rounded border border-slate-100 text-xs">
                    <span className="text-slate-400 font-bold block mb-1">Uploaded Videos Or Pictures Of The Issue (URLs)</span>
                    <div className="text-indigo-600 font-medium break-all font-mono whitespace-pre-wrap">
                      {selectedComplaint.mediaUrls.split(/[\s,]+/).filter(Boolean).map((link, idx) => (
                        <a key={idx} href={link} target="_blank" rel="noopener noreferrer" className="underline hover:text-indigo-800 block mb-1 flex items-center gap-1">
                          🔗 {link}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Evaluation Fields */}
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="bg-slate-50 p-2 rounded border border-slate-100">
                    <span className="text-slate-400 font-bold block mb-0.5">Responsible Department</span>
                    <span className="font-bold text-slate-800">{translateDept(selectedComplaint.department)}</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded border border-slate-100">
                    <span className="text-slate-400 font-bold block mb-0.5">Return Status</span>
                    <span className="font-bold text-slate-800">{translateReturn(selectedComplaint.returnStatus)}</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded border border-slate-100">
                    <span className="text-slate-400 font-bold block mb-0.5">Complaint Status</span>
                    <span className="font-bold text-slate-800">{translateStatus(selectedComplaint.status)}</span>
                  </div>
                </div>

                {/* Root Cause & Actions */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2">
                  <div className="border border-slate-200 rounded p-3">
                    <span className="text-indigo-600 font-black block mb-1">ROOT CAUSE ANALYSIS</span>
                    <p className="text-slate-600 italic whitespace-pre-wrap font-sans">
                      {selectedComplaint.rootCause || "Root cause analysis has not been entered yet."}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded p-3">
                    <span className="text-indigo-600 font-black block mb-1">CORRECTIVE ACTION & RESULTS</span>
                    <p className="text-slate-600 italic whitespace-pre-wrap font-sans">
                      {selectedComplaint.result || "Corrective action/result has not been entered yet."}
                    </p>
                  </div>
                </div>

                {/* Satisfaction */}
                {selectedComplaint.satisfaction > 0 && (
                  <div className="flex items-center justify-between border-t pt-3 text-xs">
                    <span className="font-bold text-slate-600">Customer Satisfaction Score:</span>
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
                      <div className="grid grid-cols-2 gap-4 text-xs">
                        <div className="col-span-2 border-b pb-1">
                          <span className="font-bold text-slate-700">Müşteri ve Ürün Bilgilerini Güncelle</span>
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Company/Customer Name" turkish="Müşteri / Firma Adı" />
                          <Input value={formCustomerName} onChange={(e) => setFormCustomerName(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Record Timestamp" turkish="Kayıt Tarihi" />
                          <Input value={formTimestamp} onChange={(e) => setFormTimestamp(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Contact Information" turkish="İletişim Bilgileri" />
                          <Input value={formContactInfo} onChange={(e) => setFormContactInfo(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Caliber" turkish="Kalibre" />
                          <Input value={formCaliber} onChange={(e) => setFormCaliber(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Lot Number" turkish="Lot Numarası" />
                          <Input value={formLotNumber} onChange={(e) => setFormLotNumber(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Number Of Affected Rounds:" turkish="Hatalı Mühimmat Adedi" />
                          <Input value={formAffectedRounds} onChange={(e) => setFormAffectedRounds(e.target.value)} />
                        </div>
                        <div className="space-y-1 col-span-2">
                          <BilingualLabel english="Detailed Description Of the Issue" turkish="Şikayet Açıklaması / Detayı" />
                          <Textarea value={formDetail} onChange={(e) => setFormDetail(e.target.value)} rows={3} />
                        </div>
                        <div className="space-y-1 col-span-2">
                          <BilingualLabel english="Please Upload Videos Or Pictures Of The Issue. (URLs)" turkish="Resim/Video Yükleme Linkleri" />
                          <Input value={formMediaUrls} onChange={(e) => setFormMediaUrls(e.target.value)} placeholder="Dosya linkleri (örn. Google Drive)..." />
                        </div>

                        <div className="space-y-1">
                          <BilingualLabel english="Purchase Date of the Product" turkish="Ürün Satın Alma Tarihi" />
                          <Input value={formPurchaseDate} onChange={(e) => setFormPurchaseDate(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Place of Purchase" turkish="Satın Alınan Yer" />
                          <Input value={formPlaceOfPurchase} onChange={(e) => setFormPlaceOfPurchase(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Storage Condition Of Cartridges" turkish="Depolama Koşulu" />
                          <Input value={formStorageCondition} onChange={(e) => setFormStorageCondition(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Were Cartridges Stored In Original Packaging?" turkish="Orijinal Kutuda mı Depolandı?" />
                          <Select value={formOriginalPackaging} onValueChange={setFormOriginalPackaging}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Yes">Yes (Evet)</SelectItem>
                              <SelectItem value="No">No (Hayır)</SelectItem>
                              <SelectItem value="Değerlendirilmedi">Değerlendirilmedi</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Was The Issue A One-Time Occurrence?" turkish="Hata Tek Seferlik miydi?" />
                          <Select value={formOneTimeOccurrence} onValueChange={setFormOneTimeOccurrence}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Yes">Yes (Evet)</SelectItem>
                              <SelectItem value="No">No (Hayır)</SelectItem>
                              <SelectItem value="Değerlendirilmedi">Değerlendirilmedi</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Nature Of Damage/Issue" turkish="Hata/Arıza Türü" />
                          <Input value={formNatureOfIssue} onChange={(e) => setFormNatureOfIssue(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Total Rounds Has Been Fired" turkish="Atılan Toplam Mühimmat Adedi" />
                          <Input value={formTotalFired} onChange={(e) => setFormTotalFired(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Firearm Brand & Model" turkish="Silah Marka & Model" />
                          <Input value={formFirearmBrandModel} onChange={(e) => setFormFirearmBrandModel(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Purchase Date Of The Firearm" turkish="Silah Satın Alma Tarihi" />
                          <Input value={formFirearmPurchaseDate} onChange={(e) => setFormFirearmPurchaseDate(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Estimated Total Rounds Fired With The Firearm" turkish="Silah Toplam Atım Adedi" />
                          <Input value={formFirearmTotalRounds} onChange={(e) => setFormFirearmTotalRounds(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Date Of Last Maintenance/Cleaning" turkish="Son Bakım/Temizlik Tarihi" />
                          <Input value={formLastMaintenance} onChange={(e) => setFormLastMaintenance(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Date Of Last Service" turkish="Son Servis Tarihi" />
                          <Input value={formLastService} onChange={(e) => setFormLastService(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="When Was The Recoil Spring Last Replaced?" turkish="Geri Tepme Yayı Değişim Tarihi" />
                          <Input value={formRecoilSpringReplaced} onChange={(e) => setFormRecoilSpringReplaced(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Approx. Rounds Fired Since Recoil Spring Replaced?" turkish="Yay Değişiminden Sonraki Atım" />
                          <Input value={formRoundsSinceRecoilSpring} onChange={(e) => setFormRoundsSinceRecoilSpring(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Has The Firearm Been Modified?" turkish="Silah Modifiye Edildi mi?" />
                          <Select value={formFirearmModified} onValueChange={setFormFirearmModified}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Yes">Yes (Evet)</SelectItem>
                              <SelectItem value="No">No (Hayır)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="If Yes, Specify Details" turkish="Modifikasyon Detayları (Varsa)" />
                          <Input value={formModificationDetails} onChange={(e) => setFormModificationDetails(e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Equipment Damage?" turkish="Cihaz/Silah Hasarı Var mı?" />
                          <Select value={formEquipmentDamage} onValueChange={setFormEquipmentDamage}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Yes">Yes (Evet)</SelectItem>
                              <SelectItem value="No">No (Hayır)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Channel" turkish="Kayıt Kanalı" />
                          <Input value={formChannel} onChange={(e) => setFormChannel(e.target.value)} />
                        </div>

                        {/* Evaluator Actions */}
                        <div className="col-span-2 border-b pb-1 pt-2">
                          <span className="font-bold text-slate-700">İnceleme ve Kök Neden Analizi</span>
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Responsible Department" turkish="Sorumlu Departman" />
                          <Select 
                            value={existingDepartments.includes(formDepartment) ? formDepartment : 'Diğer'} 
                            onValueChange={val => {
                              if (val === 'Diğer') {
                                setFormDepartment('');
                              } else {
                                setFormDepartment(val);
                              }
                            }}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {existingDepartments.filter(d => d !== 'Diğer').map(d => (
                                <SelectItem key={d} value={d}>{d}</SelectItem>
                              ))}
                              <SelectItem value="Diğer">Diğer (Elle Yaz...)</SelectItem>
                            </SelectContent>
                          </Select>
                          {(!existingDepartments.includes(formDepartment) || formDepartment === '') && (
                            <Input 
                              className="mt-1"
                              value={formDepartment} 
                              onChange={(e) => setFormDepartment(e.target.value)} 
                              placeholder="Yeni Departman Adı Yazınız..."
                            />
                          )}
                        </div>
                        <div className="space-y-1">
                          <BilingualLabel english="Return Status" turkish="İade Durumu" />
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
                          <BilingualLabel english="Complaint Status" turkish="Şikayet Durumu" />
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
                          <BilingualLabel english="Customer Satisfaction Score" turkish="Müşteri Memnuniyeti" />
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
                          <BilingualLabel english="Root Cause Analysis" turkish="Kök Neden Analizi (Root Cause)" />
                          <Textarea 
                            value={formRootCause} 
                            onChange={(e) => setFormRootCause(e.target.value)} 
                            placeholder="Mühimmat veya silahta tespit edilen asıl hata gerekçesi..."
                            rows={3} 
                          />
                        </div>

                        <div className="space-y-1 col-span-2">
                          <BilingualLabel english="Corrective Action & Results" turkish="Düzeltici Aksiyon ve Sonuç" />
                          <Textarea 
                            value={formResult} 
                            onChange={(e) => setFormResult(e.target.value)} 
                            placeholder="Şikayetin çözümü için müşteriye uygulanan aksiyon ve teknik çalışma..."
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
              <span className="font-bold text-slate-800">Adım 1: Google E-Tabloya (Google Sheets) Gidin</span>
              <p>Google Formunuzun yanıtlarının toplandığı Google E-Tablo dosyasını açın.</p>
            </div>

            <div className="space-y-1.5">
              <span className="font-bold text-slate-800">Adım 2: Apps Script Editörünü Açın</span>
              <p>Üst menüdeki <b>Uzantılar (Extensions)</b> altından <b>Apps Script</b> seçeneğine tıklayın.</p>
            </div>

            <div className="space-y-1.5">
              <span className="font-bold text-slate-800">Adım 3: Kodu Yapıştırın</span>
              <p>Editördeki tüm varsayılan kodları silin ve aşağıdaki kodu kopyalayıp yapıştırın (Kod kolon sırasına duyarlıdır, kolonlarınızı sırasıyla A, B, C... şeklinde yerleştirin):</p>
              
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
                <li>Çalıştırılacak fonksiyon: <code className="bg-slate-100 px-1 py-0.5 rounded">onEditSheet</code></li>
                <li>Etkinlik kaynağını seçin: <code className="bg-slate-100 px-1 py-0.5 rounded">E-tablodan</code></li>
                <li>Etkinlik türünü seçin: <code className="bg-slate-100 px-1 py-0.5 rounded">Form gönderildiğinde (On form submit)</code></li>
              </ul>
              <p className="mt-1">Kaydet butonuna basın ve Google hesabınız için gerekli erişim izinlerini onaylayın.</p>
            </div>

            <div className="bg-indigo-50 border border-indigo-100 rounded-lg p-3 text-indigo-700 flex items-start gap-2">
              <CheckCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
              <span>
                <b>Harika! Entegrasyon Tamamlandı.</b> Artık müşterileriniz Google Formu doldurup yanıt e-tabloya düştüğü anda, tetikleyici çalışarak verileri kolon sırasına göre ERP'ye güvenle aktaracaktır.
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
