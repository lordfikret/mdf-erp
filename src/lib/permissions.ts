
export type Permission =
  // Dashboard
  | 'view_dashboard'
  // Machines & Hierarchy
  | 'view_machines'
  | 'manage_hierarchy' // Add/edit/delete categories, hats, departments
  | 'manage_machines' // Add/edit/delete machines
  // Work Orders
  | 'view_work_orders'
  | 'manage_work_orders' // Create, close, reopen
  | 'enter_work_order_production'
  // Production Entry
  | 'view_production_entries'
  | 'enter_direct_production' // From the uretim-girisi page
  // Shipments
  | 'view_shipments'
  | 'create_shipments'
  | 'review_shipments'
  // Maintenance
  | 'view_maintenance'
  | 'manage_malfunctions'
  // Downtime
  | 'view_downtime'
  | 'manage_downtime'
  // Reports
  | 'view_reports'
  | 'export_reports'
  | 'view_detailed_reports'
  // Communication
  | 'view_messages'
  | 'send_messages'
  | 'view_announcements'
  | 'manage_announcements'
  // Admin
  | 'view_permissions'
  | 'manage_users'
  | 'manage_roles'
  // Settings
  | 'view_settings';

type PermissionInfo = {
  id: Permission;
  label: string;
};

export const allPermissions: PermissionInfo[] = [
  { id: 'view_dashboard', label: 'Gösterge Panelini Görüntüle' },
  { id: 'view_machines', label: 'Makineleri Görüntüle' },
  { id: 'manage_hierarchy', label: 'Hiyerarşiyi (Kategori/Hat/Bölüm) Yönet' },
  { id: 'manage_machines', label: 'Makineleri Yönet (Ekle/Sil/Düzenle)' },
  { id: 'view_work_orders', label: 'İş Emirlerini Görüntüle' },
  { id: 'manage_work_orders', label: 'İş Emirlerini Yönet (Oluştur/Kapat)' },
  { id: 'enter_work_order_production', label: 'İş Emrine Üretim Gir' },
  { id: 'view_production_entries', label: 'Üretim Girişlerini Görüntüle' },
  { id: 'enter_direct_production', label: 'Doğrudan Üretim Girişi Yap' },
  { id: 'view_shipments', label: 'Sevkiyatları Görüntüle' },
  { id: 'create_shipments', label: 'Sevkiyat Oluştur' },
  { id: 'review_shipments', label: 'Sevkiyatları Onayla/Reddet' },
  { id: 'view_maintenance', label: 'Arıza Yönetimini Görüntüle' },
  { id: 'manage_malfunctions', label: 'Arızaları Yönet' },
  { id: 'view_downtime', label: 'Duruş/Bakım Yönetimini Görüntüle' },
  { id: 'manage_downtime', label: 'Duruşları Yönet' },
  { id: 'view_reports', label: 'Raporları Görüntüle' },
  { id: 'export_reports', label: 'Raporları Dışa Aktar' },
  { id: 'view_detailed_reports', label: 'Detaylı Raporları Görüntüle' },
  { id: 'view_messages', label: 'Mesajları Görüntüle' },
  { id: 'send_messages', label: 'Mesaj Gönder' },
  { id: 'view_announcements', label: 'Duyuruları Görüntüle' },
  { id: 'manage_announcements', label: 'Duyuruları Yönet' },
  { id: 'view_permissions', label: 'Yetkileri Görüntüle' },
  { id: 'manage_users', label: 'Kullanıcıları Yönet' },
  { id: 'manage_roles', label: 'Rolleri Yönet' },
  { id: 'view_settings', label: 'Ayarlar Sayfasını Görüntüle' },
];

export const permissionGroups: Record<string, { label: string, permissions: PermissionInfo[] }> = {
    general: {
        label: "Genel",
        permissions: [
            { id: 'view_dashboard', label: 'Gösterge Paneli' },
            { id: 'view_settings', label: 'Kişisel Ayarlar' },
        ]
    },
    hierarchy: {
        label: "Makineler ve Hiyerarşi",
        permissions: [
            { id: 'view_machines', label: 'Makineleri Görüntüle' },
            { id: 'manage_hierarchy', label: 'Hiyerarşiyi Yönet (Kategori/Hat/Bölüm)' },
            { id: 'manage_machines', label: 'Makineleri Yönet (Ekle/Sil/Düzenle)' },
        ]
    },
    production: {
        label: "Üretim ve İş Emirleri",
        permissions: [
            { id: 'view_work_orders', label: 'İş Emirlerini Görüntüle' },
            { id: 'manage_work_orders', label: 'İş Emirlerini Yönet (Oluştur/Kapat)' },
            { id: 'enter_work_order_production', label: 'İş Emrine Üretim Gir' },
            { id: 'view_production_entries', label: 'Tüm Üretim Girişlerini Görüntüle' },
            { id: 'enter_direct_production', label: 'Doğrudan Üretim Girişi Yap' },
        ]
    },
    quality: {
        label: "Kalite ve Sevkiyat",
        permissions: [
            { id: 'view_shipments', label: 'Sevkiyatları Görüntüle' },
            { id: 'create_shipments', label: 'Sevkiyat Oluştur' },
            { id: 'review_shipments', label: 'Sevkiyatları Onayla/Reddet (K.K.)' },
        ]
    },
    maintenance: {
        label: "Bakım ve Arıza",
        permissions: [
            { id: 'view_maintenance', label: 'Arıza Yönetimini Görüntüle' },
            { id: 'manage_malfunctions', label: 'Arızaları Yönet' },
            { id: 'view_downtime', label: 'Duruş/Bakım Yönetimini Görüntüle' },
            { id: 'manage_downtime', label: 'Duruşları Yönet' },
        ]
    },
    analysis: {
        label: "Raporlama ve Analiz",
        permissions: [
            { id: 'view_reports', label: 'Raporları Görüntüle' },
            { id: 'export_reports', label: 'Raporları Dışa Aktar' },
            { id: 'view_detailed_reports', label: 'Detaylı Raporları Görüntüle' },
        ]
    },
    communication: {
        label: "İletişim",
        permissions: [
            { id: 'view_messages', label: 'Mesajları Görüntüle' },
            { id: 'send_messages', label: 'Mesaj Gönder' },
            { id: 'view_announcements', label: 'Duyuruları Görüntüle' },
            { id: 'manage_announcements', label: 'Duyuruları Yönet' },
        ]
    },
    admin: {
        label: "Yönetimsel",
        permissions: [
            { id: 'view_permissions', label: 'Yetkiler Sayfasını Görüntüle' },
            { id: 'manage_users', label: 'Kullanıcıları Yönet' },
            { id: 'manage_roles', label: 'Rolleri ve Yetkilerini Yönet' },
        ]
    }
};
