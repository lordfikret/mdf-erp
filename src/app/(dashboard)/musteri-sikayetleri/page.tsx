"use client";

import * as React from 'react';
import { 
  collection, 
  updateDoc, 
  deleteDoc, 
  doc, 
  query, 
  orderBy, 
  onSnapshot,
  getDocs,
  limit,
  runTransaction
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { useToast } from '@/hooks/use-toast';
import { useStore } from '@/lib/store';
import { 
  Plus, 
  Search, 
  MessageSquareWarning, 
  User, 
  Layers, 
  CheckCircle, 
  Trash2, 
  Edit, 
  FileDown, 
  Settings, 
  Copy, 
  Check, 
  MessageCircle,
  HelpCircle,
  AlertTriangle,
  Flame,
  ShieldAlert,
  Building2,
  Inbox,
  FileSpreadsheet,
  ExternalLink,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Target,
  Activity,
  Paperclip,
  ArrowUpRight,
  Loader2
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
import * as XLSX from 'xlsx';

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
  sikayetiAlan?: string;
  oncelik?: 'Yüksek' | 'Orta' | 'Düşük';
  musteriTalebi?: string;
  incelemeTarihi?: string;
  duzelticiFaaliyetler?: string;
  duzelticiFaaliyetTarihi?: string;
  faaliyetEtkinligi?: string;
  musteriBildirimTarihi?: string;
  musteriGeriBildirimi?: string;
  kapanisTarihi?: string;
  cozumDetaylari?: string;
  sonuclar?: string;
  kapanisOnayi?: string;
  izlemeIyilestirme?: string;
  yapilanIyilestirmeler?: string;
  surekliIyilestirmePlani?: string;
  hazirlayan?: string;
  onaylayan?: string;
  revizyonNo?: string;
  yayinTarihi?: string;
  updatedAt?: string;
  updatedBy?: string;
}

const GOOGLE_FORM_EDIT_URL = 'https://docs.google.com/forms/d/1_-qShZ3jYcZgfbsvNfAn509nLJ865hZ0OdsW0bwQ70c/edit?ts=6a203055';
const PAGE_SIZE = 15;

const STATUS_STYLES: Record<CustomerComplaint['status'], string> = {
  'Yeni': 'border-blue-200 bg-blue-50 text-blue-700',
  'İnceleniyor': 'border-amber-200 bg-amber-50 text-amber-700',
  'Çözüldü': 'border-emerald-200 bg-emerald-50 text-emerald-700',
  'İptal Edildi': 'border-slate-200 bg-slate-100 text-slate-600',
};

const PRIORITY_STYLES: Record<'Yüksek' | 'Orta' | 'Düşük', string> = {
  'Yüksek': 'border-rose-200 bg-rose-50 text-rose-700',
  'Orta': 'border-amber-200 bg-amber-50 text-amber-700',
  'Düşük': 'border-slate-200 bg-slate-50 text-slate-600',
};

const getChannelLabel = (channel?: string) => {
  if (!channel) return 'Belirtilmedi';
  return channel.toLocaleLowerCase('tr-TR').includes('google') ? 'Google Forms' : channel;
};

const parseComplaintDate = (dateStr?: string): Date | null => {
  if (!dateStr) return null;

  const nativeDate = new Date(dateStr);
  if (!Number.isNaN(nativeDate.getTime())) return nativeDate;

  const match = dateStr.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!match) return null;

  const [, day, month, year, hour = '0', minute = '0', second = '0'] = match;
  const parsed = new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const getComplaintAgeDays = (complaint: CustomerComplaint) => {
  const date = parseComplaintDate(complaint.timestamp || complaint.createdAt);
  if (!date) return 0;
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / 86_400_000));
};

const getCaseProgress = (complaint: CustomerComplaint) => {
  if (complaint.status === 'Çözüldü') return 100;
  if (complaint.status === 'İptal Edildi') return 100;
  if (complaint.duzelticiFaaliyetler || complaint.result) return 75;
  if (complaint.rootCause || complaint.incelemeTarihi) return 55;
  if (complaint.department && complaint.department !== 'Seçilmedi') return 35;
  return 15;
};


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
    const d = parseComplaintDate(dateStr);
    if (!d) return dateStr;
    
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
  const [priorityFilter, setPriorityFilter] = React.useState<string>('all');
  const [channelFilter, setChannelFilter] = React.useState<string>('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [sortMode, setSortMode] = React.useState<'newest' | 'oldest' | 'priority'>('newest');
  const [currentPage, setCurrentPage] = React.useState(1);
  const [isSaving, setIsSaving] = React.useState(false);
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

  const existingChannels = React.useMemo(() => {
    return Array.from(new Set(complaints.map(c => getChannelLabel(c.channel)))).sort((a, b) => a.localeCompare(b, 'tr'));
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
  const [formSikayetiAlan, setFormSikayetiAlan] = React.useState('');
  const [formOncelik, setFormOncelik] = React.useState<'Yüksek' | 'Orta' | 'Düşük'>('Orta');
  const [formMusteriTalebi, setFormMusteriTalebi] = React.useState('');
  const [formIncelemeTarihi, setFormIncelemeTarihi] = React.useState('');
  const [formDuzelticiFaaliyetler, setFormDuzelticiFaaliyetler] = React.useState('');
  const [formDuzelticiFaaliyetTarihi, setFormDuzelticiFaaliyetTarihi] = React.useState('');
  const [formFaaliyetEtkinligi, setFormFaaliyetEtkinligi] = React.useState('');
  const [formMusteriBildirimTarihi, setFormMusteriBildirimTarihi] = React.useState('');
  const [formMusteriGeriBildirimi, setFormMusteriGeriBildirimi] = React.useState('');
  const [formKapanisTarihi, setFormKapanisTarihi] = React.useState('');
  const [formCozumDetaylari, setFormCozumDetaylari] = React.useState('');
  const [formSonuclar, setFormSonuclar] = React.useState('');
  const [formKapanisOnayi, setFormKapanisOnayi] = React.useState('');
  const [formIzlemeIyilestirme, setFormIzlemeIyilestirme] = React.useState('');
  const [formYapilanIyilestirmeler, setFormYapilanIyilestirmeler] = React.useState('');
  const [formSurekliIyilestirmePlani, setFormSurekliIyilestirmePlani] = React.useState('');
  const [formHazirlayan, setFormHazirlayan] = React.useState('Yönetim Sistemleri');
  const [formOnaylayan, setFormOnaylayan] = React.useState('Genel Müdür');
  const [formRevizyonNo, setFormRevizyonNo] = React.useState('0');
  const [formYayinTarihi, setFormYayinTarihi] = React.useState('04.03.2025');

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

  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, departmentFilter, priorityFilter, channelFilter, dateFrom, dateTo, sortMode]);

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
  
  if (!e || !e.range) {
    throw new Error("Bu fonksiyon yalnızca E-Tablo form gönderimi tetikleyicisiyle çalıştırılmalıdır.");
  }

  var range = e.range;
  var sheet = range.getSheet();
  var row = range.getRow();
  
  // Sadece yeni eklenen satırın tüm verilerini çek
  var numColumns = sheet.getLastColumn();
  var values = e.values || sheet.getRange(row, 1, 1, numColumns).getValues()[0];
  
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
    totalFired: values[13] ? String(values[13]) : "",       // N Kolonu (Total Rounds Fired)
    affectedRounds: values[14] ? String(values[14]) : "",   // O Kolonu (Number of Affected Rounds)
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
    payload: JSON.stringify(data),
    muteHttpExceptions: true
  };

  var response = UrlFetchApp.fetch(url, options);
  var responseCode = response.getResponseCode();
  if (responseCode < 200 || responseCode >= 300) {
    throw new Error("ERP aktarımı başarısız: HTTP " + responseCode + " - " + response.getContentText());
  }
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

    setIsSaving(true);
    try {
      const complaintsCol = collection(db, 'customerComplaints');
      const q = query(complaintsCol, orderBy('complaintNoSeq', 'desc'), limit(1));
      const querySnapshot = await getDocs(q);
      const lastKnownSequence = querySnapshot.empty
        ? 0
        : Number(querySnapshot.docs[0].data().complaintNoSeq || 0);
      const nowStr = new Date().toLocaleString('tr-TR');
      const createdAt = new Date().toISOString();
      const complaintRef = doc(complaintsCol);
      const counterRef = doc(db, 'systemCounters', 'customerComplaints');

      await runTransaction(db, async transaction => {
        const counterSnapshot = await transaction.get(counterRef);
        const counterSequence = counterSnapshot.exists()
          ? Number(counterSnapshot.data().lastSequence || 0)
          : 0;
        const nextSeq = Math.max(counterSequence, lastKnownSequence) + 1;
        const complaintNo = `MS-${String(nextSeq).padStart(4, '0')}`;

        transaction.set(counterRef, { lastSequence: nextSeq, updatedAt: createdAt }, { merge: true });
        transaction.set(complaintRef, {
          complaintNo,
          complaintNoSeq: nextSeq,
          timestamp: formTimestamp || nowStr,
          customerName: formCustomerName.trim(),
          contactInfo: formContactInfo.trim(),
          caliber: formCaliber,
          lotNumber: formLotNumber.trim(),
          purchaseDate: formPurchaseDate,
          placeOfPurchase: formPlaceOfPurchase,
          storageCondition: formStorageCondition,
          originalPackaging: formOriginalPackaging,
          oneTimeOccurrence: formOneTimeOccurrence,
          natureOfIssue: formNatureOfIssue,
          detail: formDetail.trim(),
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
          sikayetiAlan: formSikayetiAlan,
          oncelik: formOncelik,
          musteriTalebi: formMusteriTalebi,
          incelemeTarihi: formIncelemeTarihi,
          duzelticiFaaliyetler: formDuzelticiFaaliyetler,
          duzelticiFaaliyetTarihi: formDuzelticiFaaliyetTarihi,
          faaliyetEtkinligi: formFaaliyetEtkinligi,
          musteriBildirimTarihi: formMusteriBildirimTarihi,
          musteriGeriBildirimi: formMusteriGeriBildirimi,
          kapanisTarihi: formKapanisTarihi,
          cozumDetaylari: formCozumDetaylari,
          sonuclar: formSonuclar,
          kapanisOnayi: formKapanisOnayi,
          izlemeIyilestirme: formIzlemeIyilestirme,
          yapilanIyilestirmeler: formYapilanIyilestirmeler,
          surekliIyilestirmePlani: formSurekliIyilestirmePlani,
          hazirlayan: formHazirlayan,
          onaylayan: formOnaylayan,
          revizyonNo: formRevizyonNo,
          yayinTarihi: formYayinTarihi,
          createdAt,
          createdBy: currentUser?.name || 'Sistem'
        });
      });

      toast({ title: 'Başarılı', description: 'Şikayet başarıyla oluşturuldu.' });
      setIsCreateOpen(false);
      resetForm();
    } catch (e: any) {
      toast({ title: 'Hata', description: 'Şikayet eklenirken bir hata oluştu: ' + e.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!selectedComplaint) return;

    setIsSaving(true);
    try {
      const complaintRef = doc(db, 'customerComplaints', selectedComplaint.id);
      const updatedAt = new Date().toISOString();
      const updatedBy = currentUser?.name || 'Sistem';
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
        mediaUrls: formMediaUrls,
        sikayetiAlan: formSikayetiAlan,
        oncelik: formOncelik,
        musteriTalebi: formMusteriTalebi,
        incelemeTarihi: formIncelemeTarihi,
        duzelticiFaaliyetler: formDuzelticiFaaliyetler,
        duzelticiFaaliyetTarihi: formDuzelticiFaaliyetTarihi,
        faaliyetEtkinligi: formFaaliyetEtkinligi,
        musteriBildirimTarihi: formMusteriBildirimTarihi,
        musteriGeriBildirimi: formMusteriGeriBildirimi,
        kapanisTarihi: formKapanisTarihi,
        cozumDetaylari: formCozumDetaylari,
        sonuclar: formSonuclar,
        kapanisOnayi: formKapanisOnayi,
        izlemeIyilestirme: formIzlemeIyilestirme,
        yapilanIyilestirmeler: formYapilanIyilestirmeler,
        surekliIyilestirmePlani: formSurekliIyilestirmePlani,
        hazirlayan: formHazirlayan,
        onaylayan: formOnaylayan,
        revizyonNo: formRevizyonNo,
        yayinTarihi: formYayinTarihi,
        updatedAt,
        updatedBy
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
        mediaUrls: formMediaUrls,
        sikayetiAlan: formSikayetiAlan,
        oncelik: formOncelik,
        musteriTalebi: formMusteriTalebi,
        incelemeTarihi: formIncelemeTarihi,
        duzelticiFaaliyetler: formDuzelticiFaaliyetler,
        duzelticiFaaliyetTarihi: formDuzelticiFaaliyetTarihi,
        faaliyetEtkinligi: formFaaliyetEtkinligi,
        musteriBildirimTarihi: formMusteriBildirimTarihi,
        musteriGeriBildirimi: formMusteriGeriBildirimi,
        kapanisTarihi: formKapanisTarihi,
        cozumDetaylari: formCozumDetaylari,
        sonuclar: formSonuclar,
        kapanisOnayi: formKapanisOnayi,
        izlemeIyilestirme: formIzlemeIyilestirme,
        yapilanIyilestirmeler: formYapilanIyilestirmeler,
        surekliIyilestirmePlani: formSurekliIyilestirmePlani,
        hazirlayan: formHazirlayan,
        onaylayan: formOnaylayan,
        revizyonNo: formRevizyonNo,
        yayinTarihi: formYayinTarihi,
        updatedAt,
        updatedBy
      };
      
      setSelectedComplaint(updated);
    } catch (e: any) {
      toast({ title: 'Hata', description: 'Güncelleme yapılamadı: ' + e.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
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
    setFormSikayetiAlan(complaint.sikayetiAlan || '');
    setFormOncelik(complaint.oncelik || 'Orta');
    setFormMusteriTalebi(complaint.musteriTalebi || '');
    setFormIncelemeTarihi(complaint.incelemeTarihi || '');
    setFormDuzelticiFaaliyetler(complaint.duzelticiFaaliyetler || '');
    setFormDuzelticiFaaliyetTarihi(complaint.duzelticiFaaliyetTarihi || '');
    setFormFaaliyetEtkinligi(complaint.faaliyetEtkinligi || '');
    setFormMusteriBildirimTarihi(complaint.musteriBildirimTarihi || '');
    setFormMusteriGeriBildirimi(complaint.musteriGeriBildirimi || '');
    setFormKapanisTarihi(complaint.kapanisTarihi || '');
    setFormCozumDetaylari(complaint.cozumDetaylari || '');
    setFormSonuclar(complaint.sonuclar || '');
    setFormKapanisOnayi(complaint.kapanisOnayi || '');
    setFormIzlemeIyilestirme(complaint.izlemeIyilestirme || '');
    setFormYapilanIyilestirmeler(complaint.yapilanIyilestirmeler || '');
    setFormSurekliIyilestirmePlani(complaint.surekliIyilestirmePlani || '');
    setFormHazirlayan(complaint.hazirlayan || 'Yönetim Sistemleri');
    setFormOnaylayan(complaint.onaylayan || 'Genel Müdür');
    setFormRevizyonNo(complaint.revizyonNo || '0');
    setFormYayinTarihi(complaint.yayinTarihi || '04.03.2025');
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
    setFormSikayetiAlan('');
    setFormOncelik('Orta');
    setFormMusteriTalebi('');
    setFormIncelemeTarihi('');
    setFormDuzelticiFaaliyetler('');
    setFormDuzelticiFaaliyetTarihi('');
    setFormFaaliyetEtkinligi('');
    setFormMusteriBildirimTarihi('');
    setFormMusteriGeriBildirimi('');
    setFormKapanisTarihi('');
    setFormCozumDetaylari('');
    setFormSonuclar('');
    setFormKapanisOnayi('');
    setFormIzlemeIyilestirme('');
    setFormYapilanIyilestirmeler('');
    setFormSurekliIyilestirmePlani('');
    setFormHazirlayan('Yönetim Sistemleri');
    setFormOnaylayan('Genel Müdür');
    setFormRevizyonNo('0');
    setFormYayinTarihi('04.03.2025');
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

  const handleDownloadFeedbackFormPdf = async (complaint: CustomerComplaint) => {
    toast({ title: 'PDF Hazırlanıyor', description: 'Geri bildirim formu oluşturuluyor...' });
    try {
      const tempDiv = document.createElement('div');
      tempDiv.style.position = 'absolute';
      tempDiv.style.left = '-9999px';
      tempDiv.style.top = '-9999px';
      tempDiv.style.width = '800px';
      tempDiv.className = 'bg-white p-8 font-sans text-slate-800 space-y-6';

      tempDiv.innerHTML = `
        <div class="border-b-2 border-indigo-600 pb-4 flex justify-between items-center">
          <div style="display: flex; align-items: center; gap: 12px;">
            <img src="/MusteriSikayet/logo-medefence-light.png" style="height: 40px; object-fit: contain;" />
            <div>
              <h2 class="text-xl font-bold text-slate-900" style="margin: 0;">MÜŞTERİ GERİ BİLDİRİM FORMU</h2>
              <p class="text-xs text-slate-500" style="margin: 0;">Customer Feedback Form</p>
            </div>
          </div>
          <div class="text-right">
            <span class="text-sm font-mono font-bold bg-indigo-50 text-indigo-700 px-3 py-1 rounded border border-indigo-150">
              ${complaint.complaintNo}
            </span>
            <p class="text-[10px] text-slate-400 mt-1">${formatDate(complaint.timestamp)}</p>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-4 text-xs">
          <div class="space-y-1">
            <span class="font-bold text-slate-500 block">Müşteri / Firma Adı:</span>
            <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.customerName}</span>
          </div>
          <div class="space-y-1">
            <span class="font-bold text-slate-500 block">İletişim Bilgileri:</span>
            <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.contactInfo || '-'}</span>
          </div>
          <div class="space-y-1">
            <span class="font-bold text-slate-500 block">Kalibre:</span>
            <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.caliber || '-'}</span>
          </div>
          <div class="space-y-1">
            <span class="font-bold text-slate-500 block">Lot Numarası:</span>
            <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.lotNumber || '-'}</span>
          </div>
          <div class="space-y-1">
            <span class="font-bold text-slate-500 block">Satın Alma Tarihi:</span>
            <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.purchaseDate || '-'}</span>
          </div>
          <div class="space-y-1">
            <span class="font-bold text-slate-500 block">Satın Alınan Yer:</span>
            <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.placeOfPurchase || '-'}</span>
          </div>
        </div>

        <div class="space-y-2 text-xs">
          <h3 class="font-bold text-slate-900 border-b pb-1">Sorun Detayları</h3>
          <div class="grid grid-cols-2 gap-4">
            <div class="space-y-1">
              <span class="font-bold text-slate-500 block">Depolama Koşulu:</span>
              <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.storageCondition || '-'}</span>
            </div>
            <div class="space-y-1">
              <span class="font-bold text-slate-500 block">Orijinal Ambalajında mı?</span>
              <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.originalPackaging || '-'}</span>
            </div>
            <div class="space-y-1">
              <span class="font-bold text-slate-500 block">Hata Tek Seferlik mi?</span>
              <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.oneTimeOccurrence || '-'}</span>
            </div>
            <div class="space-y-1">
              <span class="font-bold text-slate-500 block">Hatalı Adet / Atılan Toplam:</span>
              <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.affectedRounds || '-'} / ${complaint.totalFired || '-'}</span>
            </div>
          </div>
          <div class="space-y-1 mt-2">
            <span class="font-bold text-slate-500 block">Hata/Arıza Türü:</span>
            <span class="text-slate-800 block p-2 bg-slate-50 rounded border font-medium">${complaint.natureOfIssue || '-'}</span>
          </div>
          <div class="space-y-1 mt-2">
            <span class="font-bold text-slate-500 block">Açıklama:</span>
            <span class="text-slate-800 block p-2 bg-slate-50 rounded border whitespace-pre-wrap">${complaint.detail}</span>
          </div>
        </div>

        ${complaint.firearmBrandModel ? `
        <div class="space-y-2 text-xs">
          <h3 class="font-bold text-slate-900 border-b pb-1">Silah Bilgileri (Firearm Details)</h3>
          <div class="grid grid-cols-2 gap-4">
            <div><span class="font-bold text-slate-500 block">Marka/Model:</span> <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.firearmBrandModel}</span></div>
            <div><span class="font-bold text-slate-500 block">Toplam Atım:</span> <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.firearmTotalRounds || '-'}</span></div>
            <div><span class="font-bold text-slate-500 block">Son Bakım:</span> <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.lastMaintenance || '-'}</span></div>
            <div><span class="font-bold text-slate-500 block">Geri Tepme Yayı Durumu:</span> <span class="text-slate-800 block p-2 bg-slate-50 rounded border">${complaint.recoilSpringReplaced || '-'} (${complaint.roundsSinceRecoilSpring || '-'} atım)</span></div>
          </div>
        </div>
        ` : ''}
      `;

      document.body.appendChild(tempDiv);
      const canvas = await html2canvas(tempDiv, { scale: 2 });
      const imgData = canvas.toDataURL('image/jpeg', 0.85);

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: 'a4'
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const ratio = canvas.width / canvas.height;
      let finalImgWidth = pdfWidth - 40;
      let finalImgHeight = finalImgWidth / ratio;

      if (finalImgHeight > pdfHeight - 40) {
        finalImgHeight = pdfHeight - 40;
        finalImgWidth = finalImgHeight * ratio;
      }

      pdf.addImage(imgData, 'JPEG', 20, 20, finalImgWidth, finalImgHeight, undefined, 'FAST');
      pdf.save(`Feedback_Form_${complaint.complaintNo}.pdf`);
      document.body.removeChild(tempDiv);
      toast({ title: 'Başarılı', description: 'Feedback Form PDF olarak indirildi.' });
    } catch (err) {
      console.error(err);
      toast({ title: 'Hata', description: 'Feedback Form PDF oluşturulamadı.', variant: 'destructive' });
    }
  };

  const handleDownloadFR06Pdf = async (complaint: CustomerComplaint) => {
    toast({ title: 'PDF Hazırlanıyor', description: 'FR-06 Müşteri Şikayet Formu oluşturuluyor...' });
    try {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: 'a4'
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();

      // PAGE 1
      const tempDiv1 = document.createElement('div');
      tempDiv1.style.position = 'absolute';
      tempDiv1.style.left = '-9999px';
      tempDiv1.style.top = '-9999px';
      tempDiv1.style.width = '700px';
      tempDiv1.style.minHeight = '980px';
      tempDiv1.style.position = 'relative';
      tempDiv1.style.background = 'white';
      tempDiv1.className = 'p-6 font-sans text-slate-800 space-y-4';

      tempDiv1.innerHTML = `
        <!-- Header -->
        <table style="width: 100%; border-collapse: collapse; border: 1.5px solid black; font-size: 10px;">
          <tr>
            <td style="width: 25%; border: 1.5px solid black; text-align: center; padding: 4px; vertical-align: middle;">
              <img src="/MusteriSikayet/logo-medefence-light.png" style="height: 35px; object-fit: contain; margin: 0 auto; display: block;" />
            </td>
            <td style="width: 50%; border: 1.5px solid black; text-align: center; padding: 8px; vertical-align: middle;">
              <div style="font-size: 12px; font-weight: bold; letter-spacing: 1px;">MÜŞTERİ ŞİKAYET FORMU</div>
              <div style="font-size: 9px; font-weight: normal; color: gray; margin-top: 1px;">CUSTOMER COMPLAINT FORM</div>
            </td>
            <td style="width: 25%; border: 1.5px solid black; text-align: left; padding: 6px; font-size: 8px; line-height: 1.3;">
              <div><b>Doküman Kodu:</b> FR-06</div>
              <div><b>Yayın Tarihi:</b> ${complaint.yayinTarihi || '04.03.2025'}</div>
              <div><b>Sayfa No:</b> 1/2</div>
            </td>
          </tr>
        </table>

        <!-- 1. Müşteri ve Şikayet Kaydı -->
        <div>
          <h3 class="font-bold text-xs mb-1 underline">1. Müşteri ve Şikayet Kaydı</h3>
          <table style="width: 100%; border-collapse: collapse; border: 1px solid black; font-size: 9px;">
            <tr>
              <td style="border: 1px solid black; padding: 5px; width: 18%; font-weight: bold; background-color: #f8f9fa;">Şikayet No:</td>
              <td style="border: 1px solid black; padding: 5px; width: 32%; font-weight: 600; color: #4f46e5;">${complaint.complaintNo}</td>
              <td style="border: 1px solid black; padding: 5px; width: 18%; font-weight: bold; background-color: #f8f9fa;">Ürün:</td>
              <td style="border: 1px solid black; padding: 5px; width: 32%;">${complaint.caliber || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Şikayet Tarihi:</td>
              <td style="border: 1px solid black; padding: 5px;">${formatDate(complaint.timestamp)}</td>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Parti Numarası:</td>
              <td style="border: 1px solid black; padding: 5px;">${complaint.lotNumber || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Müşteri Adı:</td>
              <td style="border: 1px solid black; padding: 5px; font-weight: 600;">${complaint.customerName}</td>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Şikayet Adedi:</td>
              <td style="border: 1px solid black; padding: 5px;">${complaint.affectedRounds || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Şikayet Bildirim Kanalı:</td>
              <td style="border: 1px solid black; padding: 5px;">${complaint.channel || '-'}</td>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Şikayet Detayları:</td>
              <td style="border: 1px solid black; padding: 5px;">Atılan: ${complaint.totalFired || '-'} / Hatalı: ${complaint.affectedRounds || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Şikayeti Alan:</td>
              <td style="border: 1px solid black; padding: 5px;">${complaint.sikayetiAlan || '-'}</td>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Şikayet İlgili Departman:</td>
              <td style="border: 1px solid black; padding: 5px;">${complaint.department || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Müşteri Talebi:</td>
              <td style="border: 1px solid black; padding: 5px;">${complaint.musteriTalebi || '-'}</td>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Öncelik:</td>
              <td style="border: 1px solid black; padding: 5px;">${complaint.oncelik || 'Orta'}</td>
            </tr>
          </table>
        </div>

        <!-- 2. Şikayetin Değerlendirilmesi -->
        <div>
          <h3 class="font-bold text-xs mb-1 underline">2. Şikayetin Değerlendirilmesi</h3>
          <table style="width: 100%; border-collapse: collapse; border: 1px solid black; font-size: 9px;">
            <tr>
              <td style="border: 1px solid black; padding: 5px; width: 30%; font-weight: bold; background-color: #f8f9fa;">İnceleme Tarihi:</td>
              <td style="border: 1px solid black; padding: 5px; width: 70%;">${complaint.incelemeTarihi || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa; vertical-align: top;">Kök Neden Analizi:</td>
              <td style="border: 1px solid black; padding: 5px; min-height: 45px; vertical-align: top;">${complaint.rootCause || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa; vertical-align: top;">Düzeltici Faaliyetler:</td>
              <td style="border: 1px solid black; padding: 5px; min-height: 45px; vertical-align: top;">${complaint.duzelticiFaaliyetler || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Sorumlu Kişi / Departman:</td>
              <td style="border: 1px solid black; padding: 5px;">${complaint.department || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Düzeltici Faaliyet Uygulama Tarihi:</td>
              <td style="border: 1px solid black; padding: 5px;">${complaint.duzelticiFaaliyetTarihi || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Faaliyet Etkinliği:</td>
              <td style="border: 1px solid black; padding: 5px;">${complaint.faaliyetEtkinligi || '-'}</td>
            </tr>
          </table>
        </div>

        <!-- 3. Müşteri ile İletişim ve Çözüm -->
        <div>
          <h3 class="font-bold text-xs mb-1 underline">3. Müşteri ile İletişim ve Çözüm</h3>
          <table style="width: 100%; border-collapse: collapse; border: 1px solid black; font-size: 9px;">
            <tr>
              <td style="border: 1px solid black; padding: 5px; width: 30%; font-weight: bold; background-color: #f8f9fa;">Müşteri Bildirim Tarihi:</td>
              <td style="border: 1px solid black; padding: 5px; width: 70%;">${complaint.musteriBildirimTarihi || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Müşteri Geri Bildirimi:</td>
              <td style="border: 1px solid black; padding: 5px;">${complaint.musteriGeriBildirimi || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">Şikayet Kapanış Tarihi:</td>
              <td style="border: 1px solid black; padding: 5px;">${complaint.kapanisTarihi || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa;">İade Durumu:</td>
              <td style="border: 1px solid black; padding: 5px;">${complaint.returnStatus || 'Değerlendiriliyor'}</td>
            </tr>
          </table>
        </div>

        <!-- 4. Kapanış Raporu -->
        <div>
          <h3 class="font-bold text-xs mb-1 underline">4. Kapanış Raporu</h3>
          <table style="width: 100%; border-collapse: collapse; border: 1px solid black; font-size: 9px;">
            <tr>
              <td style="border: 1px solid black; padding: 5px; width: 30%; font-weight: bold; background-color: #f8f9fa; vertical-align: top;">Çözüm Detayları:</td>
              <td style="border: 1px solid black; padding: 5px; width: 70%; min-height: 35px; vertical-align: top;">${complaint.cozumDetaylari || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 5px; font-weight: bold; background-color: #f8f9fa; vertical-align: top;">Sonuçlar:</td>
              <td style="border: 1px solid black; padding: 5px; min-height: 25px; vertical-align: top;">${complaint.sonuclar || '-'}</td>
            </tr>
          </table>
        </div>

        <!-- Footer (Alt Bilgi - Absolute positioned) -->
        <table style="width: 652px; border-collapse: collapse; border: 1px solid black; font-size: 8px; text-align: center; position: absolute; bottom: 20px; left: 24px; right: 24px;">
          <tr style="background-color: #f8f9fa;">
            <td style="border: 1px solid black; padding: 4px; font-weight: bold; width: 25%;">Hazırlayan</td>
            <td style="border: 1px solid black; padding: 4px; font-weight: bold; width: 25%;">Onaylayan</td>
            <td style="border: 1px solid black; padding: 4px; font-weight: bold; width: 25%;">Revizyon No</td>
            <td style="border: 1px solid black; padding: 4px; font-weight: bold; width: 25%;">Yayın Tarihi</td>
          </tr>
          <tr>
            <td style="border: 1px solid black; padding: 4px;">${complaint.hazirlayan || 'Yönetim Sistemleri'}</td>
            <td style="border: 1px solid black; padding: 4px;">${complaint.onaylayan || 'Genel Müdür'}</td>
            <td style="border: 1px solid black; padding: 4px;">${complaint.revizyonNo || '0'}</td>
            <td style="border: 1px solid black; padding: 4px;">${complaint.yayinTarihi || '04.03.2025'}</td>
          </tr>
        </table>
      `;

      document.body.appendChild(tempDiv1);
      const canvas1 = await html2canvas(tempDiv1, { scale: 2 });
      const imgData1 = canvas1.toDataURL('image/jpeg', 0.85);

      const ratio1 = canvas1.width / canvas1.height;
      let finalImgWidth1 = pdfWidth - 40;
      let finalImgHeight1 = finalImgWidth1 / ratio1;
      if (finalImgHeight1 > pdfHeight - 40) {
        finalImgHeight1 = pdfHeight - 40;
        finalImgWidth1 = finalImgHeight1 * ratio1;
      }
      pdf.addImage(imgData1, 'JPEG', 20, 20, finalImgWidth1, finalImgHeight1, undefined, 'FAST');
      document.body.removeChild(tempDiv1);

      // PAGE 2
      pdf.addPage();
      const tempDiv2 = document.createElement('div');
      tempDiv2.style.position = 'absolute';
      tempDiv2.style.left = '-9999px';
      tempDiv2.style.top = '-9999px';
      tempDiv2.style.width = '700px';
      tempDiv2.style.minHeight = '980px';
      tempDiv2.style.position = 'relative';
      tempDiv2.style.background = 'white';
      tempDiv2.className = 'p-6 font-sans text-slate-800 space-y-6';

      tempDiv2.innerHTML = `
        <!-- Header -->
        <table style="width: 100%; border-collapse: collapse; border: 1.5px solid black; font-size: 10px;">
          <tr>
            <td style="width: 25%; border: 1.5px solid black; text-align: center; padding: 4px; vertical-align: middle;">
              <img src="/MusteriSikayet/logo-medefence-light.png" style="height: 35px; object-fit: contain; margin: 0 auto; display: block;" />
            </td>
            <td style="width: 50%; border: 1.5px solid black; text-align: center; padding: 8px; vertical-align: middle;">
              <div style="font-size: 12px; font-weight: bold; letter-spacing: 1px;">MÜŞTERİ ŞİKAYET FORMU</div>
              <div style="font-size: 9px; font-weight: normal; color: gray; margin-top: 1px;">CUSTOMER COMPLAINT FORM</div>
            </td>
            <td style="width: 25%; border: 1.5px solid black; text-align: left; padding: 6px; font-size: 8px; line-height: 1.3;">
              <div><b>Doküman Kodu:</b> FR-06</div>
              <div><b>Yayın Tarihi:</b> ${complaint.yayinTarihi || '04.03.2025'}</div>
              <div><b>Sayfa No:</b> 2/2</div>
            </td>
          </tr>
        </table>

        <!-- Memnuniyet ve Kapanış -->
        <table style="width: 100%; border-collapse: collapse; border: 1px solid black; font-size: 9px; margin-top: 10px;">
          <tr>
            <td style="border: 1px solid black; padding: 8px; width: 30%; font-weight: bold; background-color: #f8f9fa;">Müşteri Memnuniyet Puanı (1-5):</td>
            <td style="border: 1px solid black; padding: 8px; width: 70%; font-weight: 600;">${complaint.satisfaction ? `${complaint.satisfaction} / 5` : 'Ölçülmedi'}</td>
          </tr>
          <tr>
            <td style="border: 1px solid black; padding: 8px; font-weight: bold; background-color: #f8f9fa;">Şikayet Kapanış Onayı:</td>
            <td style="border: 1px solid black; padding: 8px;">${complaint.kapanisOnayi || '-'}</td>
          </tr>
        </table>

        <!-- 5. İzleme ve Sürekli İyileştirme -->
        <div>
          <h3 class="font-bold text-xs mb-1 underline">5. İzleme ve Sürekli İyileştirme</h3>
          <table style="width: 100%; border-collapse: collapse; border: 1px solid black; font-size: 9px;">
            <tr>
              <td style="border: 1px solid black; padding: 8px; width: 30%; font-weight: bold; background-color: #f8f9fa; vertical-align: top;">İzleme ve İyileştirme:</td>
              <td style="border: 1px solid black; padding: 8px; width: 70%; min-height: 80px; vertical-align: top;">${complaint.izlemeIyilestirme || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 8px; font-weight: bold; background-color: #f8f9fa; vertical-align: top;">Yapılan İyileştirme Faaliyetleri:</td>
              <td style="border: 1px solid black; padding: 8px; min-height: 80px; vertical-align: top;">${complaint.yapilanIyilestirmeler || '-'}</td>
            </tr>
            <tr>
              <td style="border: 1px solid black; padding: 8px; font-weight: bold; background-color: #f8f9fa; vertical-align: top;">Sürekli İyileştirme Planı:</td>
              <td style="border: 1px solid black; padding: 8px; min-height: 80px; vertical-align: top;">${complaint.surekliIyilestirmePlani || '-'}</td>
            </tr>
          </table>
        </div>

        <!-- Footer (Alt Bilgi - Absolute positioned) -->
        <table style="width: 652px; border-collapse: collapse; border: 1px solid black; font-size: 8px; text-align: center; position: absolute; bottom: 20px; left: 24px; right: 24px;">
          <tr style="background-color: #f8f9fa;">
            <td style="border: 1px solid black; padding: 4px; font-weight: bold; width: 25%;">Hazırlayan</td>
            <td style="border: 1px solid black; padding: 4px; font-weight: bold; width: 25%;">Onaylayan</td>
            <td style="border: 1px solid black; padding: 4px; font-weight: bold; width: 25%;">Revizyon No</td>
            <td style="border: 1px solid black; padding: 4px; font-weight: bold; width: 25%;">Yayın Tarihi</td>
          </tr>
          <tr>
            <td style="border: 1px solid black; padding: 4px;">${complaint.hazirlayan || 'Yönetim Sistemleri'}</td>
            <td style="border: 1px solid black; padding: 4px;">${complaint.onaylayan || 'Genel Müdür'}</td>
            <td style="border: 1px solid black; padding: 4px;">${complaint.revizyonNo || '0'}</td>
            <td style="border: 1px solid black; padding: 4px;">${complaint.yayinTarihi || '04.03.2025'}</td>
          </tr>
        </table>
      `;

      document.body.appendChild(tempDiv2);
      const canvas2 = await html2canvas(tempDiv2, { scale: 2 });
      const imgData2 = canvas2.toDataURL('image/jpeg', 0.85);

      const ratio2 = canvas2.width / canvas2.height;
      let finalImgWidth2 = pdfWidth - 40;
      let finalImgHeight2 = finalImgWidth2 / ratio2;
      if (finalImgHeight2 > pdfHeight - 40) {
        finalImgHeight2 = pdfHeight - 40;
        finalImgWidth2 = finalImgHeight2 * ratio2;
      }
      pdf.addImage(imgData2, 'JPEG', 20, 20, finalImgWidth2, finalImgHeight2, undefined, 'FAST');
      document.body.removeChild(tempDiv2);

      pdf.save(`FR-06_Musteri_Sikayet_Formu_${complaint.complaintNo}.pdf`);
      toast({ title: 'Başarılı', description: 'FR-06 Formu PDF olarak indirildi.' });
    } catch (err) {
      console.error(err);
      toast({ title: 'Hata', description: 'FR-06 PDF oluşturulamadı.', variant: 'destructive' });
    }
  };

  // Metrics
  const totalCount = complaints.length;
  const newCount = complaints.filter(c => c.status === 'Yeni').length;
  const investigatingCount = complaints.filter(c => c.status === 'İnceleniyor').length;
  const solvedCount = complaints.filter(c => c.status === 'Çözüldü').length;
  const highPriorityOpenCount = complaints.filter(c => c.oncelik === 'Yüksek' && c.status !== 'Çözüldü' && c.status !== 'İptal Edildi').length;
  const agedOpenCount = complaints.filter(c => c.status !== 'Çözüldü' && c.status !== 'İptal Edildi' && getComplaintAgeDays(c) >= 7).length;
  const resolutionRate = totalCount > 0 ? Math.round((solvedCount / totalCount) * 100) : 0;
  
  // Filters
  const normalizedSearch = searchQuery.trim().toLocaleLowerCase('tr-TR');
  const filteredComplaints = complaints.filter(c => {
    const searchableText = [
      c.customerName,
      c.complaintNo,
      c.lotNumber,
      c.caliber,
      c.natureOfIssue,
      c.detail,
      c.contactInfo,
      c.firearmBrandModel,
    ].filter(Boolean).join(' ').toLocaleLowerCase('tr-TR');
    const matchesSearch = !normalizedSearch || searchableText.includes(normalizedSearch);
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    const matchesDept = departmentFilter === 'all' || c.department === departmentFilter;
    const matchesPriority = priorityFilter === 'all' || (c.oncelik || 'Orta') === priorityFilter;
    const matchesChannel = channelFilter === 'all' || getChannelLabel(c.channel) === channelFilter;
    const complaintDate = parseComplaintDate(c.timestamp || c.createdAt);
    const from = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null;
    const to = dateTo ? new Date(`${dateTo}T23:59:59`) : null;
    const matchesDate = (!from || (complaintDate && complaintDate >= from)) && (!to || (complaintDate && complaintDate <= to));

    return matchesSearch && matchesStatus && matchesDept && matchesPriority && matchesChannel && matchesDate;
  }).sort((a, b) => {
    if (sortMode === 'priority') {
      const priorityWeight = { 'Yüksek': 3, 'Orta': 2, 'Düşük': 1 };
      const priorityDifference = priorityWeight[b.oncelik || 'Orta'] - priorityWeight[a.oncelik || 'Orta'];
      if (priorityDifference !== 0) return priorityDifference;
    }
    const aDate = parseComplaintDate(a.timestamp || a.createdAt)?.getTime() || a.complaintNoSeq || 0;
    const bDate = parseComplaintDate(b.timestamp || b.createdAt)?.getTime() || b.complaintNoSeq || 0;
    return sortMode === 'oldest' ? aDate - bDate : bDate - aDate;
  });

  const totalPages = Math.max(1, Math.ceil(filteredComplaints.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedComplaints = filteredComplaints.slice((safeCurrentPage - 1) * PAGE_SIZE, safeCurrentPage * PAGE_SIZE);
  const hasActiveFilters = Boolean(searchQuery || statusFilter !== 'all' || departmentFilter !== 'all' || priorityFilter !== 'all' || channelFilter !== 'all' || dateFrom || dateTo);

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setDepartmentFilter('all');
    setPriorityFilter('all');
    setChannelFilter('all');
    setDateFrom('');
    setDateTo('');
    setSortMode('newest');
  };

  const handleExportExcel = () => {
    if (filteredComplaints.length === 0) {
      toast({ title: 'Kayıt bulunamadı', description: 'Dışa aktarılacak şikâyet kaydı yok.' });
      return;
    }

    const rows = filteredComplaints.map(c => ({
      'Şikâyet No': c.complaintNo,
      'Kayıt Tarihi': formatDate(c.timestamp),
      'Müşteri / Firma': c.customerName,
      'İletişim': c.contactInfo || '',
      'Kalibre': c.caliber || '',
      'Lot No': c.lotNumber || '',
      'Hata Türü': c.natureOfIssue || '',
      'Şikâyet Detayı': c.detail,
      'Toplam Atım': c.totalFired || '',
      'Etkilenen Adet': c.affectedRounds || '',
      'Silah Marka / Model': c.firearmBrandModel || '',
      'Kanal': getChannelLabel(c.channel),
      'Sorumlu Bölüm': c.department || 'Seçilmedi',
      'Öncelik': c.oncelik || 'Orta',
      'İade Durumu': c.returnStatus || 'Değerlendiriliyor',
      'Vaka Durumu': c.status,
      'Kök Neden': c.rootCause || '',
      'Düzeltici Faaliyet': c.duzelticiFaaliyetler || c.result || '',
      'Kapanış Tarihi': c.kapanisTarihi || '',
      'Memnuniyet': c.satisfaction > 0 ? `${c.satisfaction}/5` : '',
    }));
    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet['!cols'] = Object.keys(rows[0]).map(key => ({ wch: Math.min(60, Math.max(14, key.length + 4)) }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Müşteri Şikâyetleri');
    XLSX.writeFile(workbook, `Musteri_Sikayetleri_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast({ title: 'Excel hazır', description: `${filteredComplaints.length} kayıt dışa aktarıldı.` });
  };

  return (
    <div className="flex flex-col gap-5 p-4 lg:p-6 bg-slate-50/60 min-h-full">
      {/* Enterprise Header */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 px-5 py-5 text-white shadow-xl shadow-slate-900/10 lg:px-7">
        <div className="absolute -right-12 -top-20 h-56 w-56 rounded-full bg-blue-500/15 blur-3xl" />
        <div className="absolute bottom-0 right-52 h-24 w-24 rounded-full bg-cyan-400/10 blur-2xl" />
        <div className="relative flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-start gap-4">
            <div className="rounded-xl border border-white/10 bg-white/10 p-3 shadow-inner">
              <MessageSquareWarning className="h-7 w-7 text-sky-300" />
            </div>
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <Badge className="border-sky-400/20 bg-sky-400/10 text-[10px] font-bold uppercase tracking-[0.18em] text-sky-200 hover:bg-sky-400/10">Müşteri 360</Badge>
                <span className="text-xs text-slate-400">Kalite ve vaka yönetimi</span>
              </div>
              <h1 className="text-2xl font-black tracking-tight lg:text-3xl">Müşteri Şikâyetleri</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-400">Form yanıtından kapanış onayına kadar tüm müşteri vakalarını tek merkezden yönetin.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="h-10 border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white">
              <a href={GOOGLE_FORM_EDIT_URL} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" /> Google Form
              </a>
            </Button>
            <Button variant="outline" onClick={() => setIsHelpOpen(true)} className="h-10 border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white">
              <Settings className="mr-2 h-4 w-4" /> Entegrasyon
            </Button>
            <Button variant="outline" onClick={handleExportExcel} className="h-10 border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white">
              <FileSpreadsheet className="mr-2 h-4 w-4" /> Excel
            </Button>
            {canManage && (
              <Button onClick={() => { resetForm(); setIsCreateOpen(true); }} className="h-10 bg-sky-500 font-bold text-slate-950 hover:bg-sky-400">
                <Plus className="mr-2 h-4 w-4" /> Yeni Şikâyet
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card className="border-slate-200 shadow-sm">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Toplam Vaka</p>
              <h3 className="mt-1 text-2xl font-black text-slate-900">{totalCount}</h3>
            </div>
            <div className="rounded-xl bg-slate-100 p-2.5 text-slate-700"><Inbox className="h-5 w-5" /></div>
          </CardContent>
        </Card>
        
        <Card className="border-blue-100 shadow-sm">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Yeni</p>
              <h3 className="mt-1 text-2xl font-black text-blue-700">{newCount}</h3>
            </div>
            <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600"><MessageCircle className="h-5 w-5" /></div>
          </CardContent>
        </Card>

        <Card className="border-amber-100 shadow-sm">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">İnceleniyor</p>
              <h3 className="mt-1 text-2xl font-black text-amber-600">{investigatingCount}</h3>
            </div>
            <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600"><Activity className="h-5 w-5" /></div>
          </CardContent>
        </Card>

        <Card className="border-emerald-100 shadow-sm">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Çözüm Oranı</p>
              <h3 className="mt-1 text-2xl font-black text-emerald-600">%{resolutionRate}</h3>
            </div>
            <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600"><Target className="h-5 w-5" /></div>
          </CardContent>
        </Card>

        <Card className={cn("col-span-2 shadow-sm lg:col-span-1", highPriorityOpenCount > 0 ? "border-rose-200 bg-rose-50/30" : "border-slate-200")}>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Kritik Açık</p>
              <h3 className={cn("mt-1 text-2xl font-black", highPriorityOpenCount > 0 ? "text-rose-600" : "text-slate-900")}>{highPriorityOpenCount}</h3>
            </div>
            <div className={cn("rounded-xl p-2.5", highPriorityOpenCount > 0 ? "bg-rose-100 text-rose-600" : "bg-slate-100 text-slate-500")}><ShieldAlert className="h-5 w-5" /></div>
          </CardContent>
        </Card>
      </div>

      {/* Filters Card */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="border-b border-slate-100 px-4 py-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-slate-500" />
              <div>
                <CardTitle className="text-sm font-bold text-slate-800">Vaka Görünümü</CardTitle>
                <CardDescription className="text-xs">Arama ve filtreler Excel çıktısına da uygulanır.</CardDescription>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button onClick={() => setStatusFilter('all')} className={cn("rounded-full border px-3 py-1.5 font-semibold transition-colors", statusFilter === 'all' ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50")}>Tümü <span className="ml-1 opacity-70">{totalCount}</span></button>
              <button onClick={() => setStatusFilter('Yeni')} className={cn("rounded-full border px-3 py-1.5 font-semibold transition-colors", statusFilter === 'Yeni' ? "border-blue-600 bg-blue-600 text-white" : "border-blue-100 bg-blue-50 text-blue-700 hover:bg-blue-100")}>Yeni <span className="ml-1 opacity-70">{newCount}</span></button>
              <button onClick={() => setStatusFilter('İnceleniyor')} className={cn("rounded-full border px-3 py-1.5 font-semibold transition-colors", statusFilter === 'İnceleniyor' ? "border-amber-600 bg-amber-600 text-white" : "border-amber-100 bg-amber-50 text-amber-700 hover:bg-amber-100")}>İnceleniyor <span className="ml-1 opacity-70">{investigatingCount}</span></button>
              <button onClick={() => setStatusFilter('Çözüldü')} className={cn("rounded-full border px-3 py-1.5 font-semibold transition-colors", statusFilter === 'Çözüldü' ? "border-emerald-600 bg-emerald-600 text-white" : "border-emerald-100 bg-emerald-50 text-emerald-700 hover:bg-emerald-100")}>Çözüldü <span className="ml-1 opacity-70">{solvedCount}</span></button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 p-4">
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(280px,1.6fr)_repeat(4,minmax(140px,0.7fr))]">
            <div className="flex h-10 items-center rounded-lg border border-slate-200 bg-white px-3 shadow-sm focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
              <Search className="mr-2 h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="search"
                placeholder="Şikâyet no, müşteri, lot, kalibre, silah veya detay ara..."
                className="h-full w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
              <SelectTrigger className="h-10 text-xs"><SelectValue placeholder="Sorumlu bölüm" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Bölümler</SelectItem>
                {existingDepartments.map(dept => <SelectItem key={dept} value={dept}>{dept}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={priorityFilter} onValueChange={setPriorityFilter}>
              <SelectTrigger className="h-10 text-xs"><SelectValue placeholder="Öncelik" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Öncelikler</SelectItem>
                <SelectItem value="Yüksek">Yüksek</SelectItem>
                <SelectItem value="Orta">Orta</SelectItem>
                <SelectItem value="Düşük">Düşük</SelectItem>
              </SelectContent>
            </Select>
            <Select value={channelFilter} onValueChange={setChannelFilter}>
              <SelectTrigger className="h-10 text-xs"><SelectValue placeholder="Kanal" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Kanallar</SelectItem>
                {existingChannels.map(channel => <SelectItem key={channel} value={channel}>{channel}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={sortMode} onValueChange={(value: 'newest' | 'oldest' | 'priority') => setSortMode(value)}>
              <SelectTrigger className="h-10 text-xs"><SelectValue placeholder="Sıralama" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">En yeni kayıt</SelectItem>
                <SelectItem value="oldest">En eski kayıt</SelectItem>
                <SelectItem value="priority">Önceliğe göre</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <Label className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Başlangıç</Label>
                <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="h-9 w-[150px] text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Bitiş</Label>
                <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="h-9 w-[150px] text-xs" />
              </div>
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={resetFilters} className="h-9 text-xs text-slate-600"><RotateCcw className="mr-1.5 h-3.5 w-3.5" />Filtreleri temizle</Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              {highPriorityOpenCount > 0 && <span className="rounded-md bg-rose-50 px-2 py-1 font-semibold text-rose-700">{highPriorityOpenCount} yüksek öncelikli açık vaka</span>}
              {agedOpenCount > 0 && <span className="rounded-md bg-amber-50 px-2 py-1 font-semibold text-amber-700">{agedOpenCount} vaka 7+ gündür açık</span>}
              <span className="font-semibold text-slate-700">{filteredComplaints.length} kayıt gösteriliyor</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main List */}
      <Card className="min-h-[420px] flex-grow overflow-hidden border-slate-200 shadow-sm">
        <CardHeader className="border-b border-slate-200 bg-white px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-extrabold text-slate-900">Şikâyet Vaka Listesi</CardTitle>
              <CardDescription className="mt-0.5 text-xs">Bir satıra tıklayarak form yanıtının hızlı özetini açın; Yönet ile tüm vaka dosyasına ulaşın.</CardDescription>
            </div>
            <Badge variant="outline" className="shrink-0 border-slate-200 bg-slate-50 text-slate-700">{filteredComplaints.length} kayıt</Badge>
          </div>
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
              <table className="w-full min-w-[1120px] border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b bg-slate-50 text-slate-500">
                    <th className="p-3 w-[100px]">
                      <div className="font-bold uppercase tracking-wide">Vaka</div>
                      <div className="text-[9px] font-normal text-slate-400">Numara & kayıt</div>
                    </th>
                    <th className="p-3 w-[120px]">
                      <div className="font-bold uppercase tracking-wide">Müşteri</div>
                      <div className="text-[9px] font-normal text-slate-400">Firma & iletişim</div>
                    </th>
                    <th className="p-3 w-[120px]">
                      <div className="font-bold uppercase tracking-wide">Ürün</div>
                      <div className="text-[9px] font-normal text-slate-400">Kalibre & lot</div>
                    </th>
                    <th className="p-3">
                      <div className="font-bold uppercase tracking-wide">Şikâyet</div>
                      <div className="text-[9px] font-normal text-slate-400">Hata türü & detay</div>
                    </th>
                    <th className="p-3 w-[140px]">
                      <div className="font-bold uppercase tracking-wide">Sorumluluk</div>
                      <div className="text-[9px] font-normal text-slate-400">Bölüm & kayıt sahibi</div>
                    </th>
                    <th className="p-3 w-[100px]">
                      <div className="font-bold uppercase tracking-wide">Öncelik</div>
                      <div className="text-[9px] font-normal text-slate-400">Risk seviyesi</div>
                    </th>
                    <th className="p-3 w-[90px]">
                      <div className="font-bold uppercase tracking-wide">Durum</div>
                      <div className="text-[9px] font-normal text-slate-400">İlerleme</div>
                    </th>
                    <th className="p-3 w-[70px] text-center">
                      <div className="font-bold uppercase tracking-wide">İşlem</div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedComplaints.map((c) => {
                    const isExpanded = !!expandedRows[c.id];
                    return (
                      <React.Fragment key={c.id}>
                        {/* Row 1: Core Details */}
                        <tr 
                          className="cursor-pointer border-t border-slate-100 transition-colors hover:bg-blue-50/40"
                          onClick={(e) => {
                            // Don't toggle if clicking links or action buttons
                            const target = e.target as HTMLElement;
                            if (target.closest('a') || target.closest('button')) return;
                            setExpandedRows(prev => ({ ...prev, [c.id]: !prev[c.id] }));
                          }}
                        >
                          <td className="p-3 align-top">
                            <div className="flex items-center gap-1.5 font-mono font-black text-blue-700">
                              <span className="text-[10px] text-slate-400 font-bold">
                                {isExpanded ? '▼' : '▶'}
                              </span>
                              {c.complaintNo}
                            </div>
                            <div className="mt-1 pl-4 text-[10px] font-medium text-slate-400">{formatDate(c.timestamp)}</div>
                          </td>
                          <td className="p-3 align-top space-y-0.5">
                            <div className="font-bold text-slate-800">{c.customerName}</div>
                            <div className="max-w-[180px] truncate text-[10px] text-slate-400">{c.contactInfo || 'İletişim bilgisi yok'}</div>
                            {c.satisfaction > 0 && (
                              <div className="flex text-amber-500 text-xs mt-1">
                                {Array.from({ length: 5 }).map((_, i) => (
                                  <span key={i}>{i < c.satisfaction ? '★' : '☆'}</span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="p-3 align-top space-y-0.5">
                            <div className="font-semibold text-slate-700">{c.caliber || '-'}</div>
                            {c.lotNumber && (
                              <div className="text-slate-400 text-[10px] font-mono">Lot: <span className="font-bold text-slate-600">{c.lotNumber}</span></div>
                            )}
                          </td>
                          <td className="p-3 align-top space-y-1">
                            <div className="font-semibold text-slate-700">{c.natureOfIssue || 'Hata türü belirtilmedi'}</div>
                            <div className="line-clamp-2 max-w-[330px] font-normal leading-relaxed text-slate-500">{c.detail}</div>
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
                                    <Paperclip className="h-3 w-3" /> Ek-{idx + 1}
                                  </a>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="p-3 align-top">
                            <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-slate-700">
                              {c.department || 'Seçilmedi'}
                            </span>
                            <div className="mt-1.5 text-[10px] text-slate-400">{c.sikayetiAlan || 'Sahip atanmamış'}</div>
                          </td>
                          <td className="p-3 align-top">
                            <span className={cn("inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold", PRIORITY_STYLES[c.oncelik || 'Orta'])}>
                              {c.oncelik || 'Orta'}
                            </span>
                            <div className="mt-1.5 text-[10px] text-slate-400">
                              {c.status === 'Çözüldü' || c.status === 'İptal Edildi' ? 'Kapanmış vaka' : `${getComplaintAgeDays(c)} gündür açık`}
                            </div>
                          </td>
                          <td className="p-3 align-top">
                            <span className={cn("block w-fit rounded-full border px-2.5 py-1 text-[10px] font-bold", STATUS_STYLES[c.status])}>
                              {c.status}
                            </span>
                            <div className="mt-2 h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                              <div className={cn("h-full rounded-full", c.status === 'Çözüldü' ? "bg-emerald-500" : c.status === 'İptal Edildi' ? "bg-slate-400" : "bg-blue-500")} style={{ width: `${getCaseProgress(c)}%` }} />
                            </div>
                          </td>
                          <td className="p-3 text-center align-top" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-center gap-1">
                              <Button variant="outline" size="sm" className="h-8 gap-1 border-slate-200 px-2.5 text-[10px] font-bold text-slate-700 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700" onClick={() => openDetails(c)}>
                                Yönet <ArrowUpRight className="h-3 w-3" />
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
          {!loading && filteredComplaints.length > 0 && (
            <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-slate-500">
                <span className="font-bold text-slate-700">{(safeCurrentPage - 1) * PAGE_SIZE + 1}-{Math.min(safeCurrentPage * PAGE_SIZE, filteredComplaints.length)}</span> / {filteredComplaints.length} kayıt
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="h-8 text-xs" disabled={safeCurrentPage <= 1} onClick={() => setCurrentPage(page => Math.max(1, page - 1))}>
                  <ChevronLeft className="mr-1 h-3.5 w-3.5" /> Önceki
                </Button>
                <span className="min-w-[72px] text-center text-xs font-bold text-slate-700">{safeCurrentPage} / {totalPages}</span>
                <Button variant="outline" size="sm" className="h-8 text-xs" disabled={safeCurrentPage >= totalPages} onClick={() => setCurrentPage(page => Math.min(totalPages, page + 1))}>
                  Sonraki <ChevronRight className="ml-1 h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Manual Create Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto border-slate-200 p-0">
          <DialogHeader>
            <div className="border-b border-slate-200 bg-slate-950 px-6 py-5 text-white">
            <DialogTitle className="flex items-center gap-2 text-xl"><Plus className="h-5 w-5 text-sky-300" />Yeni Müşteri Şikâyeti</DialogTitle>
            <DialogDescription className="mt-1 text-slate-400">
              Şikayet kaydını form sorularına uygun olarak manuel oluşturun.
            </DialogDescription>
            </div>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 px-6 py-5 text-xs">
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
          <DialogFooter className="sticky bottom-0 border-t border-slate-200 bg-white/95 px-6 py-4 backdrop-blur">
            <Button variant="outline" onClick={() => setIsCreateOpen(false)}>İptal</Button>
            <Button onClick={handleCreate} disabled={isSaving} className="bg-blue-600 font-bold hover:bg-blue-700">
              {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
              {isSaving ? 'Kaydediliyor...' : 'Vaka Oluştur'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail / Action Dialog */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-h-[94vh] max-w-6xl overflow-y-auto border-slate-200 p-0">
          <DialogHeader className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950 px-6 py-4 text-white shadow-sm">
            <DialogTitle className="flex flex-col gap-3 pr-7 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-sky-400/10 p-2 text-sky-300"><Building2 className="h-5 w-5" /></div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300">Müşteri vaka dosyası</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-lg font-black">
                    <span>{selectedComplaint?.complaintNo || 'Şikâyet Detayı'}</span>
                    {selectedComplaint && <span className="text-sm font-medium text-slate-400">{selectedComplaint.customerName}</span>}
                  </div>
                </div>
              </div>
              {selectedComplaint && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => handleDownloadPdf(selectedComplaint)} className="h-8 gap-1 border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white">
                    <FileDown className="h-3.5 w-3.5" /> Analiz Raporu (PDF)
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
            <div className="space-y-6 px-6 py-5">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 lg:grid-cols-5 lg:divide-y-0">
                  <div className="p-3.5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Durum</div>
                    <Badge className={cn("mt-1 border text-[10px] shadow-none hover:bg-opacity-100", STATUS_STYLES[selectedComplaint.status])}>{selectedComplaint.status}</Badge>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Öncelik</div>
                    <Badge className={cn("mt-1 border text-[10px] shadow-none hover:bg-opacity-100", PRIORITY_STYLES[selectedComplaint.oncelik || 'Orta'])}>{selectedComplaint.oncelik || 'Orta'}</Badge>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Sorumlu</div>
                    <div className="mt-1 text-sm font-bold text-slate-800">{selectedComplaint.department || 'Seçilmedi'}</div>
                    <div className="text-[10px] text-slate-400">{selectedComplaint.sikayetiAlan || 'Kişi atanmamış'}</div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Kanal</div>
                    <div className="mt-1 text-sm font-bold text-slate-800">{getChannelLabel(selectedComplaint.channel)}</div>
                    <div className="text-[10px] text-slate-400">{formatDate(selectedComplaint.timestamp)}</div>
                  </div>
                  <div className="col-span-2 p-3.5 lg:col-span-1">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Vaka yaşı / Memnuniyet</div>
                    <div className="mt-1 text-sm font-bold text-slate-800">{getComplaintAgeDays(selectedComplaint)} gün · {selectedComplaint.satisfaction > 0 ? `${selectedComplaint.satisfaction}/5` : 'Ölçülmedi'}</div>
                  </div>
                </div>
                <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3">
                  <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    <span>Vaka yaşam döngüsü</span><span>%{getCaseProgress(selectedComplaint)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {['Kayıt', 'Atama', 'İnceleme', 'Aksiyon', 'Kapanış'].map((stage, index) => {
                      const threshold = [15, 35, 55, 75, 100][index];
                      const active = getCaseProgress(selectedComplaint) >= threshold;
                      return (
                        <div key={stage} className="min-w-0 flex-1">
                          <div className={cn("h-1.5 rounded-full", active ? "bg-blue-500" : "bg-slate-200")} />
                          <div className={cn("mt-1 truncate text-[9px] font-semibold", active ? "text-blue-700" : "text-slate-400")}>{stage}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Kolay ve Anlaşılır Yönetim Butonları Paneli */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Vaka İşlemleri</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  {canManage && <Button
                    onClick={() => {
                      startEdit(selectedComplaint);
                      setIsEditing(true);
                      setTimeout(() => {
                        const customerFormEl = document.getElementById("customer-form-edit-section");
                        if (customerFormEl) {
                          customerFormEl.scrollIntoView({ behavior: 'smooth' });
                        }
                      }, 100);
                    }}
                    className="h-10 bg-blue-600 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
                  >
                    <Edit className="mr-1.5 h-4 w-4" /> Vaka Bilgilerini Düzenle
                  </Button>}

                  <Button
                    variant="outline"
                    onClick={() => handleDownloadFeedbackFormPdf(selectedComplaint)}
                    className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 font-medium text-xs py-2 h-10 shadow-sm"
                  >
                    <FileDown className="mr-1.5 h-4 w-4" /> Feedback Form PDF
                  </Button>

                  {canManage && <Button
                    onClick={() => {
                      startEdit(selectedComplaint);
                      setIsEditing(true);
                      setTimeout(() => {
                        const fr06El = document.getElementById("fr06-edit-section");
                        if (fr06El) {
                          fr06El.scrollIntoView({ behavior: 'smooth' });
                        }
                      }, 100);
                    }}
                    className="bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs py-2 h-10 shadow-sm"
                  >
                    <Settings className="mr-1.5 h-4 w-4" /> FR-06 Formunu Düzenle
                  </Button>}

                  <Button
                    variant="outline"
                    onClick={() => handleDownloadFR06Pdf(selectedComplaint)}
                    className="border-rose-200 text-rose-700 hover:bg-rose-50 font-medium text-xs py-2 h-10 shadow-sm"
                  >
                    <FileDown className="mr-1.5 h-4 w-4" /> FR-06 PDF İndir
                  </Button>
                </div>
              </div>

              {/* PDF Preview Area */}
              <div 
                id={`complaint-report-pdf-${selectedComplaint.id}`}
                className="bg-white p-6 rounded-lg border border-slate-300 space-y-4 text-slate-800"
              >
                {/* Premium Dark Header */}
                <div className="bg-slate-950 text-white p-4 rounded-t-lg -mx-6 -mt-6 flex justify-between items-center border-b border-indigo-500">
                  <div className="flex items-center gap-3">
                    <img 
                      src="/MusteriSikayet/logo-medefence-light.png" 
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
                    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-md space-y-6 animate-in fade-in duration-200">
                      
                      {/* BÖLÜM: Google Form Gelen Bilgileri Düzenleme */}
                      <div id="customer-form-edit-section" className="space-y-4 scroll-mt-6 border-b pb-6">
                        <div className="flex items-center gap-2 border-b pb-2">
                          <span className="text-lg">📝</span>
                          <h3 className="font-bold text-sm text-slate-800">Müşteri Formu Bilgileri (Google Form Alanları)</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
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
                          <div className="space-y-1 col-span-2">
                            <BilingualLabel english="Detailed Description Of the Issue" turkish="Şikayet Açıklaması / Detayı" />
                            <Textarea value={formDetail} onChange={(e) => setFormDetail(e.target.value)} rows={3} />
                          </div>
                          <div className="space-y-1 col-span-2">
                            <BilingualLabel english="Please Upload Videos Or Pictures Of The Issue. (URLs)" turkish="Resim/Video Yükleme Linkleri" />
                            <Input value={formMediaUrls} onChange={(e) => setFormMediaUrls(e.target.value)} placeholder="Dosya linkleri (örn. Google Drive)..." />
                          </div>
                        </div>
                      </div>

                      {/* BÖLÜM: FR-06 Müşteri Şikayet Formu Düzenleme */}
                      <div id="fr06-edit-section" className="space-y-4 scroll-mt-6 border-b pb-6">
                        <div className="flex items-center gap-2 border-b pb-2">
                          <span className="text-lg">📋</span>
                          <h3 className="font-bold text-sm text-slate-800">FR-06 Müşteri Şikayet Formu Düzenleme (Bölüm 1 - 5)</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          {/* FR-06 BÖLÜM 1 */}
                          <div className="col-span-2 bg-slate-50 p-2 rounded font-bold text-slate-700">FR-06 Bölüm 1 — Şikayet Kaydı</div>
                          <div className="space-y-1">
                            <BilingualLabel english="Complaint Received By" turkish="Şikayeti Alan" />
                            <Input value={formSikayetiAlan} onChange={(e) => setFormSikayetiAlan(e.target.value)} placeholder="Şikayeti alan kişi" />
                          </div>
                          <div className="space-y-1">
                            <BilingualLabel english="Priority" turkish="Öncelik" />
                            <Select value={formOncelik} onValueChange={(val: any) => setFormOncelik(val)}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Yüksek">Yüksek (High)</SelectItem>
                                <SelectItem value="Orta">Orta (Medium)</SelectItem>
                                <SelectItem value="Düşük">Düşük (Low)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1 col-span-2">
                            <BilingualLabel english="Customer Request" turkish="Müşteri Talebi" />
                            <Textarea 
                              value={formMusteriTalebi} 
                              onChange={(e) => setFormMusteriTalebi(e.target.value)} 
                              placeholder="Müşterinin talebi (iade/değişim/geri ödeme vb.)..."
                              rows={2} 
                            />
                          </div>

                          {/* FR-06 BÖLÜM 2 */}
                          <div className="col-span-2 bg-slate-50 p-2 rounded font-bold text-slate-700">FR-06 Bölüm 2 — Şikayetin Değerlendirilmesi</div>
                          <div className="space-y-1">
                            <BilingualLabel english="Evaluation Date" turkish="İnceleme Tarihi" />
                            <Input value={formIncelemeTarihi} onChange={(e) => setFormIncelemeTarihi(e.target.value)} placeholder="Örn: GG.AA.YYYY" />
                          </div>
                          <div className="space-y-1">
                            <BilingualLabel english="Responsible Person / Department" turkish="Sorumlu Kişi / Departman" />
                            <Input value={formDepartment} onChange={(e) => setFormDepartment(e.target.value)} placeholder="Sorumlu departman veya yetkili" />
                          </div>
                          <div className="space-y-1 col-span-2">
                            <BilingualLabel english="Root Cause Analysis" turkish="Kök Neden Analizi" />
                            <Textarea 
                              value={formRootCause} 
                              onChange={(e) => setFormRootCause(e.target.value)} 
                              placeholder="Kök neden analizi detayları..."
                              rows={2} 
                            />
                          </div>
                          <div className="space-y-1 col-span-2">
                            <BilingualLabel english="Corrective Actions" turkish="Düzeltici Faaliyetler" />
                            <Textarea 
                              value={formDuzelticiFaaliyetler} 
                              onChange={(e) => setFormDuzelticiFaaliyetler(e.target.value)} 
                              placeholder="Planlanan veya uygulanan düzeltici aksiyonlar..."
                              rows={2} 
                            />
                          </div>
                          <div className="space-y-1">
                            <BilingualLabel english="Action Implementation Date" turkish="Düzeltici Faaliyet Uygulama Tarihi" />
                            <Input value={formDuzelticiFaaliyetTarihi} onChange={(e) => setFormDuzelticiFaaliyetTarihi(e.target.value)} placeholder="Uygulama tarihi" />
                          </div>
                          <div className="space-y-1">
                            <BilingualLabel english="Activity Effectiveness" turkish="Faaliyet Etkinliği" />
                            <Input value={formFaaliyetEtkinligi} onChange={(e) => setFormFaaliyetEtkinligi(e.target.value)} placeholder="Faaliyet etkinliği değerlendirmesi" />
                          </div>

                          {/* FR-06 BÖLÜM 3 */}
                          <div className="col-span-2 bg-slate-50 p-2 rounded font-bold text-slate-700">FR-06 Bölüm 3 — Müşteri ile İletişim ve Çözüm</div>
                          <div className="space-y-1">
                            <BilingualLabel english="Customer Notification Date" turkish="Müşteri Bildirim Tarihi" />
                            <Input value={formMusteriBildirimTarihi} onChange={(e) => setFormMusteriBildirimTarihi(e.target.value)} placeholder="Müşteriye bildirim yapılan tarih" />
                          </div>
                          <div className="space-y-1">
                            <BilingualLabel english="Customer Feedback" turkish="Müşteri Geri Bildirimi" />
                            <Input value={formMusteriGeriBildirimi} onChange={(e) => setFormMusteriGeriBildirimi(e.target.value)} placeholder="Müşterinin geri bildirimi/aksiyona cevabı" />
                          </div>
                          <div className="space-y-1">
                            <BilingualLabel english="Complaint Closure Date" turkish="Şikayet Kapanış Tarihi" />
                            <Input value={formKapanisTarihi} onChange={(e) => setFormKapanisTarihi(e.target.value)} placeholder="Kapanış tarihi" />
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

                          {/* FR-06 BÖLÜM 4 */}
                          <div className="col-span-2 bg-slate-50 p-2 rounded font-bold text-slate-700">FR-06 Bölüm 4 — Kapanış Raporu</div>
                          <div className="space-y-1 col-span-2">
                            <BilingualLabel english="Resolution Details" turkish="Çözüm Detayları" />
                            <Textarea 
                              value={formCozumDetaylari} 
                              onChange={(e) => setFormCozumDetaylari(e.target.value)} 
                              placeholder="Uygulanan çözümün teknik detayları..."
                              rows={2} 
                            />
                          </div>
                          <div className="space-y-1 col-span-2">
                            <BilingualLabel english="Results" turkish="Sonuçlar" />
                            <Textarea 
                              value={formSonuclar} 
                              onChange={(e) => setFormSonuclar(e.target.value)} 
                              placeholder="Elde edilen nihai sonuçlar..."
                              rows={2} 
                            />
                          </div>
                          <div className="space-y-1">
                            <BilingualLabel english="Customer Satisfaction (1-5)" turkish="Müşteri Memnuniyeti" />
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
                           <div className="space-y-1">
                            <BilingualLabel english="Complaint Closure Approval" turkish="Şikayet Kapanış Onayı" />
                            <Input value={formKapanisOnayi} onChange={(e) => setFormKapanisOnayi(e.target.value)} placeholder="Onaylayan kişi / unvan" />
                          </div>

                          {/* FR-06 DÖKÜMAN BİLGİLERİ */}
                          <div className="col-span-2 bg-slate-50 p-2 rounded font-bold text-slate-700">FR-06 Belge Alt Bilgi Bilgileri</div>
                          <div className="space-y-1">
                            <BilingualLabel english="Prepared By" turkish="Hazırlayan" />
                            <Input value={formHazirlayan} onChange={(e) => setFormHazirlayan(e.target.value)} placeholder="Örn: Yönetim Sistemleri" />
                          </div>
                          <div className="space-y-1">
                            <BilingualLabel english="Approved By" turkish="Onaylayan" />
                            <Input value={formOnaylayan} onChange={(e) => setFormOnaylayan(e.target.value)} placeholder="Örn: Genel Müdür" />
                          </div>
                          <div className="space-y-1">
                            <BilingualLabel english="Revision No" turkish="Revizyon No" />
                            <Input value={formRevizyonNo} onChange={(e) => setFormRevizyonNo(e.target.value)} placeholder="Örn: 0" />
                          </div>
                          <div className="space-y-1">
                            <BilingualLabel english="Release Date" turkish="Yayın Tarihi" />
                            <Input value={formYayinTarihi} onChange={(e) => setFormYayinTarihi(e.target.value)} placeholder="Örn: 04.03.2025" />
                          </div>

                          {/* FR-06 BÖLÜM 5 */}
                          <div className="col-span-2 bg-slate-50 p-2 rounded font-bold text-slate-700">FR-06 Bölüm 5 — İzleme ve Sürekli İyileştirme</div>
                          <div className="space-y-1 col-span-2">
                            <BilingualLabel english="Monitoring & Improvement" turkish="İzleme ve İyileştirme" />
                            <Textarea 
                              value={formIzlemeIyilestirme} 
                              onChange={(e) => setFormIzlemeIyilestirme(e.target.value)} 
                              placeholder="Sonraki süreçte izleme faaliyetleri..."
                              rows={2} 
                            />
                          </div>
                          <div className="space-y-1 col-span-2">
                            <BilingualLabel english="Implemented Improvement Activities" turkish="Yapılan İyileştirme Faaliyetleri" />
                            <Textarea 
                              value={formYapilanIyilestirmeler} 
                              onChange={(e) => setFormYapilanIyilestirmeler(e.target.value)} 
                              placeholder="Uzun vadeli kalıcı iyileştirmeler..."
                              rows={2} 
                            />
                          </div>
                          <div className="space-y-1 col-span-2">
                            <BilingualLabel english="Continuous Improvement Plan" turkish="Sürekli İyileştirme Planı" />
                            <Textarea 
                              value={formSurekliIyilestirmePlani} 
                              onChange={(e) => setFormSurekliIyilestirmePlani(e.target.value)} 
                              placeholder="Geleceğe dönük planlanan aksiyonlar..."
                              rows={2} 
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 border-t pt-3">
                        <Button variant="outline" size="sm" onClick={() => setIsEditing(false)}>İptal</Button>
                        <Button size="sm" onClick={handleUpdate} disabled={isSaving} className="bg-blue-600 font-bold text-white hover:bg-blue-700">
                          {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          {isSaving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
                        </Button>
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
