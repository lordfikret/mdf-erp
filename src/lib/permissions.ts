
export type Permission =
  // Dashboard
  | 'view_dashboard'
  | 'view_operator_screen'
  // Machines & Hierarchy
  | 'view_factory_view'
  | 'view_machines'
  | 'manage_hierarchy' // Add/edit/delete categories, hats, departments
  | 'manage_machines' // Add/edit/delete machines
  // Work Orders
  | 'view_work_orders'
  | 'manage_work_orders' // Create, close, reopen
  // Production Entry
  | 'enter_work_order_production' // From the work order page (not used currently)
  | 'view_production_entries' // See past entries (not used currently)
  | 'enter_direct_production' // From the uretim-girisi page
  | 'manage_production_entries' // Edit/delete production entries
  // Mold/Punch Tracking
  | 'view_mold_logs'
  | 'manage_mold_logs'
  // Kapsul Fabrikasi
  | 'view_kapsul_fabrikasi'
  | 'view_chemical_warehouse'
  | 'add_chemical_warehouse'
  | 'remove_chemical_warehouse'
  // Shipments
  | 'view_shipments'
  | 'create_shipments'
  | 'review_shipments'
  | 'manage_shipments'
  // Quarantine
  | 'view_quarantine'
  | 'manage_quarantine'
  // Quality Control
  | 'view_quality_control'
  // Maintenance
  | 'view_maintenance'
  | 'manage_malfunctions'
  // Downtime
  | 'view_downtime'
  | 'manage_downtime'
  // Reports
  | 'view_detailed_reports'
  | 'export_reports'
  // Communication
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
  { id: 'view_operator_screen', label: 'Operatör Ekranını Görüntüle' },
  { id: 'view_factory_view', label: 'Fabrika Görünümünü Görüntüle' },
  { id: 'view_machines', label: 'Makineleri Görüntüle' },
  { id: 'manage_hierarchy', label: 'Hiyerarşiyi (Kategori/Hat/Bölüm) Yönet' },
  { id: 'manage_machines', label: 'Makineleri Yönet (Ekle/Sil/Düzenle)' },
  { id: 'view_work_orders', label: 'İş Emirlerini Görüntüle' },
  { id: 'manage_work_orders', label: 'İş Emirlerini Yönet (Oluştur/Kapat)' },
  { id: 'enter_direct_production', label: 'Doğrudan Üretim Girişi Yap' },
  { id: 'manage_production_entries', label: 'Üretim Girişlerini Yönet (Düzenle/Sil)' },
  { id: 'view_mold_logs', label: 'Kalıp/Zımba Kayıtlarını Görüntüle' },
  { id: 'manage_mold_logs', label: 'Kalıp/Zımba Kayıtlarını Yönet' },
  { id: 'view_kapsul_fabrikasi', label: 'Kapsül Fabrikası Menüsünü Görüntüle' },
  { id: 'view_chemical_warehouse', label: 'Kimyasal Depoyu Görüntüle' },
  { id: 'add_chemical_warehouse', label: 'Kimyasal Depoya Giriş Yap'},
  { id: 'remove_chemical_warehouse', label: 'Kimyasal Depodan Çıkış Yap'},
  { id: 'view_shipments', label: 'Sevkiyatları Görüntüle' },
  { id: 'create_shipments', label: 'Cup/Örs Sevkiyat Oluştur' },
  { id: 'review_shipments', label: 'Cup/Örs Sevkiyatları Onayla/Reddet' },
  { id: 'manage_shipments', label: 'Genel Sevkiyatları Yönet' },
  { id: 'view_quarantine', label: 'Karantina Sayfasını Görüntüle'},
  { id: 'manage_quarantine', label: 'Karantinayı Yönet (Ekle/Çıkar)'},
  { id: 'view_quality_control', label: 'Kalite Kontrol Sayfalarını Görüntüle' },
  { id: 'view_maintenance', label: 'Arıza Yönetimini Görüntüle' },
  { id: 'manage_malfunctions', label: 'Arızaları Yönet' },
  { id: 'view_downtime', label: 'Duruş/Bakım Yönetimini Görüntüle' },
  { id: 'manage_downtime', label: 'Duruşları Yönet' },
  { id: 'view_detailed_reports', label: 'Detaylı Raporları Görüntüle' },
  { id: 'export_reports', label: 'Raporları Dışa Aktar' },
  { id: 'view_announcements', label: 'Duyuruları Görüntüle' },
  { id: 'manage_announcements', label: 'Duyuruları Yönet' },
  { id: 'view_permissions', label: 'Yetki Yönetimini Görüntüle' },
  { id: 'manage_users', label: 'Kullanıcıları Yönet' },
  { id: 'manage_roles', label: 'Rolleri ve Yetkilerini Yönet' },
  { id: 'view_settings', label: 'Kişisel Ayarları Görüntüle' },
];

export const permissionGroups: Record<string, { label: string, permissions: PermissionInfo[] }> = {
    general: {
        label: "Genel",
        permissions: [
            { id: 'view_dashboard', label: 'Gösterge Paneli' },
            { id: 'view_operator_screen', label: 'Operatör Ekranı' },
            { id: 'view_settings', label: 'Kişisel Ayarlar' },
        ]
    },
    hierarchy: {
        label: "Makineler ve Hiyerarşi",
        permissions: [
            { id: 'view_factory_view', label: 'Fabrika Görünümü' },
            { id: 'view_machines', label: 'Makineleri Görüntüle' },
            { id: 'manage_hierarchy', label: 'Hiyerarşiyi Yönet' },
            { id: 'manage_machines', label: 'Makineleri Yönet' },
        ]
    },
    production: {
        label: "Üretim ve İş Emirleri",
        permissions: [
            { id: 'view_work_orders', label: 'İş Emirlerini Görüntüle' },
            { id: 'manage_work_orders', label: 'İş Emirlerini Yönet' },
            { id: 'enter_direct_production', label: 'Doğrudan Üretim Girişi' },
            { id: 'manage_production_entries', label: 'Üretim Girişlerini Yönet (Düzenle/Sil)' },
            { id: 'view_mold_logs', label: 'Kalıp/Zımba Kayıtlarını Görüntüle' },
            { id: 'manage_mold_logs', label: 'Kalıp/Zımba Kayıtlarını Yönet' },
        ]
    },
    kapsulFabrikasi: {
        label: "Kapsül Fabrikası",
        permissions: [
            { id: 'view_kapsul_fabrikasi', label: 'Kapsül Fabrikası Menüsünü Görüntüle' },
            { id: 'view_chemical_warehouse', label: 'Kimyasal Depoyu Görüntüle' },
            { id: 'add_chemical_warehouse', label: 'Kimyasal Depoya Giriş Yap' },
            { id: 'remove_chemical_warehouse', label: 'Kimyasal Depodan Çıkış Yap' },
        ]
    },
    quality: {
        label: "Kalite ve Sevkiyat",
        permissions: [
            { id: 'view_shipments', label: 'Sevkiyatları Görüntüle' },
            { id: 'create_shipments', label: 'Cup/Örs Sevkiyat Oluştur' },
            { id: 'review_shipments', label: 'Cup/Örs Sevkiyatları Onayla/Reddet' },
            { id: 'manage_shipments', label: 'Genel Sevkiyatları Yönet' },
            { id: 'view_quarantine', label: 'Karantina Sayfasını Görüntüle'},
            { id: 'manage_quarantine', label: 'Karantinayı Yönet (Ekle/Çıkar)'},
            { id: 'view_quality_control', label: 'Kalite Kontrol Sayfalarını Görüntüle' },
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
            { id: 'view_detailed_reports', label: 'Detaylı Raporları Görüntüle' },
            { id: 'export_reports', label: 'Raporları Dışa Aktar' },
        ]
    },
    communication: {
        label: "İletişim",
        permissions: [
            { id: 'view_announcements', label: 'Duyuruları Görüntüle' },
            { id: 'manage_announcements', label: 'Duyuruları Yönet' },
        ]
    },
    admin: {
        label: "Yönetimsel",
        permissions: [
            { id: 'view_permissions', label: 'Yetki Yönetimini Görüntüle' },
            { id: 'manage_users', label: 'Kullanıcıları Yönet' },
            { id: 'manage_roles', label: 'Rolleri ve Yetkilerini Yönet' },
        ]
    }
};
