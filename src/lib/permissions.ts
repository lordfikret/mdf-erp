

export type Permission =
  // Dashboard
  | 'view_dashboard'
  | 'view_operator_screen'
  // Machines & Hierarchy
  | 'view_factory_view'
  | 'view_machines'
  | 'manage_categories'
  | 'manage_hats'
  | 'manage_departments'
  | 'add_machine'
  | 'edit_machine'
  | 'delete_machine'
  // Work Orders
  | 'view_work_orders'
  | 'manage_work_orders' // Create, close, reopen
  // Production Entry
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
  | 'manage_chemical_lots'
  // Shipments
  | 'view_shipments'
  | 'create_cup_shipment'
  | 'review_cup_shipment_qc'
  | 'review_cup_shipment_kf'
  | 'review_cup_shipment_conditional'
  | 'revert_cup_shipment_status'
  | 'delete_cup_shipment'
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
  // Tasks
  | 'view_tasks'
  | 'manage_tasks' // Includes assigning to anyone and deleting
  // Admin
  | 'view_permissions'
  | 'view_users'
  | 'add_user'
  | 'edit_user'
  | 'delete_user'
  | 'assign_machine_auth'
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
  { id: 'view_settings', label: 'Kişisel Ayarları Görüntüle' },
  { id: 'view_factory_view', label: 'Fabrika Görünümünü Görüntüle' },
  { id: 'view_machines', label: 'Makineleri Görüntüle' },
  { id: 'manage_categories', label: 'Kategorileri Yönet (Ekle/Sil/Düzenle)'},
  { id: 'manage_hats', label: 'Hatları Yönet (Ekle/Sil/Düzenle)'},
  { id: 'manage_departments', label: 'Bölümleri Yönet (Ekle/Sil/Düzenle)'},
  { id: 'add_machine', label: 'Yeni Makine Ekle' },
  { id: 'edit_machine', label: 'Makine Düzenle' },
  { id: 'delete_machine', label: 'Makine Sil' },
  { id: 'view_work_orders', label: 'İş Emirlerini Görüntüle' },
  { id: 'manage_work_orders', label: 'İş Emirlerini Yönet (Oluştur/Kapat)' },
  { id: 'enter_direct_production', label: 'Doğrudan Üretim Girişi' },
  { id: 'manage_production_entries', label: 'Üretim Girişlerini Yönet (Düzenle/Sil)' },
  { id: 'view_mold_logs', label: 'Kalıp/Zımba Kayıtlarını Görüntüle' },
  { id: 'manage_mold_logs', label: 'Kalıp/Zımba Kayıtlarını Yönet' },
  { id: 'view_kapsul_fabrikasi', label: 'Kapsül Fabrikası Menüsünü Görüntüle' },
  { id: 'view_chemical_warehouse', label: 'Kimyasal Depoyu Görüntüle' },
  { id: 'add_chemical_warehouse', label: 'Kimyasal Depoya Giriş Yap'},
  { id: 'remove_chemical_warehouse', label: 'Kimyasal Depodan Çıkış Yap'},
  { id: 'manage_chemical_lots', label: 'Kimyasal Lotları Yönet' },
  { id: 'view_shipments', label: 'Sevkiyatları Görüntüle' },
  { id: 'create_cup_shipment', label: 'Cup/Örs Sevkiyatı Oluştur' },
  { id: 'review_cup_shipment_qc', label: 'Cup/Örs KK Onayı Ver' },
  { id: 'review_cup_shipment_kf', label: 'Cup/Örs KF Onayı Ver' },
  { id: 'review_cup_shipment_conditional', label: 'Cup/Örs Şartlı Onay Ver' },
  { id: 'revert_cup_shipment_status', label: 'Cup/Örs İşlemini Geri Al' },
  { id: 'delete_cup_shipment', label: 'Cup/Örs Sevkiyatı Sil' },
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
  { id: 'view_tasks', label: 'Görevleri Görüntüle' },
  { id: 'manage_tasks', label: 'Görevleri Yönet (Ata/Sil/Yorumla)' },
  { id: 'view_permissions', label: 'Yetkileri Görüntüle' },
  { id: 'view_users', label: 'Kullanıcıları Görüntüle' },
  { id: 'add_user', label: 'Yeni Kullanıcı Ekle' },
  { id: 'edit_user', label: 'Kullanıcı Düzenle' },
  { id: 'delete_user', label: 'Kullanıcı Sil' },
  { id: 'assign_machine_auth', label: 'Kullanıcıya Makine Yetkisi Ata' },
  { id: 'manage_roles', label: 'Rolleri ve Yetkilerini Yönet' },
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
            { id: 'manage_categories', label: 'Kategorileri Yönet'},
            { id: 'manage_hats', label: 'Hatları Yönet'},
            { id: 'manage_departments', label: 'Bölümleri Yönet'},
            { id: 'add_machine', label: 'Yeni Makine Ekle' },
            { id: 'edit_machine', label: 'Makine Düzenle' },
            { id: 'delete_machine', label: 'Makine Sil' },
        ]
    },
    production: {
        label: "Üretim ve İş Emirleri",
        permissions: [
            { id: 'view_work_orders', label: 'İş Emirlerini Görüntüle' },
            { id: 'manage_work_orders', label: 'İş Emirlerini Yönet' },
            { id: 'enter_direct_production', label: 'Doğrudan Üretim Girişi' },
            { id: 'manage_production_entries', label: 'Üretim Girişlerini Yönet' },
            { id: 'view_mold_logs', label: 'Kalıp/Zımba Kayıtlarını Görüntüle' },
            { id: 'manage_mold_logs', label: 'Kalıp/Zımba Kayıtlarını Yönet' },
        ]
    },
    tasks: {
        label: "Görev Yönetimi",
        permissions: [
            { id: 'view_tasks', label: 'Görevleri Görüntüle' },
            { id: 'manage_tasks', label: 'Görevleri Yönet (Ata/Sil/Yorumla)' },
        ]
    },
    kapsulFabrikasi: {
        label: "Kapsül Fabrikası",
        permissions: [
            { id: 'view_kapsul_fabrikasi', label: 'Kapsül Fabrikası Menüsünü Görüntüle' },
            { id: 'view_chemical_warehouse', label: 'Kimyasal Depoyu Görüntüle' },
            { id: 'add_chemical_warehouse', label: 'Kimyasal Depoya Giriş Yap' },
            { id: 'remove_chemical_warehouse', label: 'Kimyasal Depodan Çıkış Yap' },
            { id: 'manage_chemical_lots', label: 'Kimyasal Lotları Yönet' },
        ]
    },
    quality: {
        label: "Kalite ve Sevkiyat",
        permissions: [
            { id: 'view_shipments', label: 'Sevkiyatları Görüntüle' },
            { id: 'create_cup_shipment', label: 'Cup/Örs Sevkiyatı Oluştur' },
            { id: 'review_cup_shipment_qc', label: 'Cup/Örs KK Onayı Ver' },
            { id: 'review_cup_shipment_kf', label: 'Cup/Örs KF Onayı Ver' },
            { id: 'review_cup_shipment_conditional', label: 'Cup/Örs Şartlı Onay Ver' },
            { id: 'revert_cup_shipment_status', label: 'Cup/Örs İşlemini Geri Al' },
            { id: 'delete_cup_shipment', label: 'Cup/Örs Sevkiyatı Sil' },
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
            { id: 'view_permissions', label: 'Yetkileri Görüntüle' },
            { id: 'view_users', label: 'Kullanıcıları Görüntüle' },
            { id: 'add_user', label: 'Yeni Kullanıcı Ekle' },
            { id: 'edit_user', label: 'Kullanıcı Düzenle' },
            { id: 'delete_user', label: 'Kullanıcı Sil' },
            { id: 'assign_machine_auth', label: 'Kullanıcıya Makine Yetkisi Ata' },
            { id: 'manage_roles', label: 'Rolleri ve Yetkilerini Yönet' },
        ]
    }
};




