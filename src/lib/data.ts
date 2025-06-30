

export const machineList = [
  "CUP 9MM",
  "CUP 5.56",
  "ÖRS 9MM",
  "ÖRS 5.56",
  "FMJ 1",
  "FMJ 2",
  "FMJ OPTIK 1",
  "FMJ OPTIK 2",
  "KOVAN PRES 1",
  "KOVAN PRES 2",
  "TIRNAK AÇMA 1",
  "TIRNAK AÇMA 2",
  "TIRNAK AÇMA 3",
  "TIRNAK AÇMA 4",
  "TIRNAK AÇMA 5",
  "TIRNAK AÇMA 6",
  "KOVAN OPTİK 1",
  "KOVAN OPTİK 2",
  "KAPSÜL ÇAKMA 1",
  "KAPSÜL ÇAKMA 2",
  "KAPSÜL ÇAKMA 3",
  "KAPSÜL ÇAKMA 4",
  "KAPSÜL ÇAKMA 5",
  "KAPSÜL ÇAKMA 6",
  "OTOMATİK DOLUM 1",
  "OTOMATİK DOLUM 2",
  "MEKANİK DOLUM 3",
  "MEKANİK DOLUM 4",
  "MEKANİK DOLUM 5",
  "MEKANİK DOLUM 6",
  "MANUEL DOLUM 7",
  "MANUEL DOLUM 8",
  "MANUEL DOLUM 9",
  "LAKLAMA 1 - 9MM",
  "LAKLAMA 2 - 9MM",
  "OPTIK 9 MM",
  "CUP OPTIK 1",
  "CUP OPTIK 2",
  "CUP OPTIK 3",
  "CUP OPTIK 4",
  "5.56 Kapsül Çakma",
  "5.56 Otomatik Dolum 1",
];

export type User = {
  id?: string;
  name: string;
  email: string;
  avatar: string;
  fallback: string;
  role: "Admin" | "Yönetici" | "Operatör" | "Usta";
  lastLogin: string;
  assignedMachines: string[];
};

export type Machine = {
  id?: string;
  name: string;
  department: string;
  status: 'Aktif' | 'Bakımda';
  activity: string;
};

export type Department = {
    id: string;
    name: string;
    category: string;
};

export type Category = {
    id: string;
    name: string;
};

export type Malfunction = {
    id: string;
    machine: string;
    description: string;
    reporter: string;
    priority: "Yüksek" | "Orta" | "Düşük";
    status: "Açık" | "Kapalı";
    openDate: string;
    closeDate: string | null;
};

export type WorkOrder = { 
    id: string; 
    id_custom: string;
    department: string; 
    description: string; 
    target: number; 
    produced: number; 
    scrap: number; 
    status: "Devam Ediyor" | "Tamamlandı" | "Bekliyor"; 
};

export type ProductionEntry = {
    id: string;
    machine: string;
    produced: number;
    scrap: number;
    operator: string;
    timestamp: string;
    workOrderId?: string;
};

export type Message = {
  id: string;
  senderEmail: string;
  text: string;
  timestamp: string; // ISO 8601 format
};

export type Announcement = {
  id: string;
  text: string;
  authorName: string;
  authorEmail: string;
  authorRole: User['role'];
  timestamp: string;
};


// --- PERMISSIONS ---
export const ALL_PERMISSIONS = {
  // Page Views
  'view_dashboard': 'Gösterge Panelini Görüntüle',
  'view_machines': 'Makineler Sayfasını Görüntüle',
  'view_work_orders': 'İş Emirleri Sayfasını Görüntüle',
  'view_uretim_girisi': 'Üretim Girişi Sayfasını Görüntüle',
  'view_maintenance': 'Arıza Yönetimi Sayfasını Görüntüle',
  'view_reports': 'Raporlar Sayfasını Görüntüle',
  'view_messages': 'Mesajlar Sayfasını Görüntüle',
  'view_announcements': 'Duyurular Sayfasını Görüntüle',
  'view_settings': 'Ayarlar Sayfasını Görüntüle',
  'view_permissions': 'Yetkiler Sayfasını Görüntüle',
  // Actions
  'manage_machines': 'Makineleri / Bölümleri Yönet (Ekle/Sil/Düzenle)',
  'manage_work_orders': 'İş Emirlerini Yönet (Oluştur/Kapat)',
  'manage_maintenance': 'Arıza Kayıtlarını Kapat/Düzenle/Sil',
  'manage_announcements': 'Duyuruları Yönet (Yayınla/Sil)',
  'manage_users': 'Kullanıcıları Yönet (Ekle/Düzenle/Yetkilendir)',
  'manage_permissions': 'Rol Yetkilerini Yönet',
} as const;

export type PermissionKey = keyof typeof ALL_PERMISSIONS;

export type PermissionSet = {
  [key in PermissionKey]?: boolean;
};

export type RolePermission = {
  id: User['role']; // Role name is the ID
  permissions: PermissionSet;
};

