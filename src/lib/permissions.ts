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
  | 'recalculate_work_order_totals' // New permission
  // Production Entry
  | 'enter_direct_production' // From the uretim-girisi page
  | 'manage_production_entries' // Edit/delete production entries
  | 'view_filling_line_records'
  | 'manage_filling_line_records'
  | 'delete_filling_line_records'
  | 'manage_filling_line_settings'
  | 'import_production_photos'
  // Mold/Punch Tracking
  | 'view_mold_logs'
  | 'manage_mold_logs'
  // Kapsul Fabrikasi
  | 'view_kapsul_fabrikasi'
  | 'view_chemical_warehouse'
  | 'add_chemical_warehouse'
  | 'remove_chemical_warehouse'
  | 'manage_chemical_personnel'
  | 'manage_chemical_lots'
  | 'manage_capsule_inventory'
  // Shipments
  | 'view_shipments' // Generic shipment view permission
  | 'view_unlimited_shipment_history' // Permission to bypass date limit in Cup/Ors page
  | 'create_cup_shipment'
  | 'edit_cup_shipment'
  | 'review_cup_shipment_qc'
  | 'review_cup_shipment_kf'
  | 'review_cup_shipment_conditional'
  | 'revert_cup_shipment_status'
  | 'override_cup_shipment_status'
  | 'delete_cup_shipment'
  | 'view_general_shipments'
  | 'manage_shipments' // Manages the old shipment page
  | 'review_shipments'
  | 'create_shipments'
  | 'edit_shipments'
  | 'delete_shipments'
  | 'complete_shipment_production'
  | 'dispatch_shipments_to_warehouse'
  | 'complete_shipments_exit'
  | 'revert_shipment_workflow'
  | 'view_witness_pallet_storage'
  | 'manage_witness_pallet_storage'
  | 'view_witness_qr_scanner'
  // Quarantine
  | 'view_quarantine'
  | 'manage_quarantine'
  | 'view_armory'
  | 'view_armory_sensitive'
  | 'record_armory_custody'
  | 'manage_armory_inventory'
  | 'manage_armory_qr'
  | 'approve_quarantine_release'
  | 'approve_quarantine_gm'
  // Quality Control
  | 'view_quality_control'
  | 'manage_gkk_definitions' // New permission to manage suppliers, products, types
  | 'view_quality_data'
  | 'view_quality_weekly_report'
  | 'view_gkk_tracking'
  | 'create_gkk_item'
  | 'edit_gkk_item'
  | 'delete_gkk_item'
  | 'edit_gkk_reports'
  | 'view_gkk_reports'
  | 'manage_gkk_report_templates'
  | 'view_reference_samples'
  | 'create_reference_sample'
  | 'edit_reference_sample'
  | 'delete_reference_sample'
  | 'manage_qc_storage'
  | 'create_qc_storage_forms'
  | 'qc_close_form'
  | 'qc_create_folder'
  | 'qc_delete_folder'
  | 'qc_delete_form'
  | 'qc_define_template'
  // Dynamic Quality Control Records
  | 'view_qc_records'
  | 'view_qc_statistics'
  | 'view_qc_reports'
  | 'add_qc_record'
  | 'delete_qc_record'
  | 'use_qc_autofill'
  | 'view_qc_measurement_times'
  // Maintenance
  | 'view_maintenance'
  | 'manage_malfunctions'
  | 'view_downtime'
  | 'manage_downtime'
  // Automation Faults
  | 'view_automation_faults'
  | 'manage_automation_faults'
  // Reports
  | 'view_detailed_reports'
  | 'view_lot_traceability'
  | 'email_capsule_report'
  | 'manage_report_ai_prompt'
  | 'export_reports'
  // Communication
  | 'view_announcements'
  | 'manage_announcements'
  | 'view_issue_tickets'
  | 'create_issue_ticket'
  | 'manage_issue_tickets'
  | 'view_document_assistant'
  | 'view_production_assistant'
  | 'ask_production_assistant'
  | 'export_production_assistant'
  | 'ask_document_assistant'
  | 'upload_document_assistant'
  | 'delete_document_assistant'
  | 'manage_document_assistant'
  // Tasks
  | 'view_tasks'
  | 'manage_tasks' // Eski roller için uyumluluk
  | 'create_tasks'
  | 'edit_own_tasks'
  | 'delete_own_tasks'
  | 'update_task_status'
  | 'comment_tasks'
  | 'attach_task_comment_files'
  | 'manage_task_checklist'
  | 'check_task_checklist'
  | 'manage_task_attachments'
  | 'view_task_attachments'
  | 'view_task_history'
  | 'view_task_calendar'
  | 'manage_task_groups'
  | 'manage_task_polls'
  | 'vote_task_polls'
  // Yoklama
  | 'view_attendance'
  | 'manage_attendance'
  | 'manage_attendance_personnel'
  | 'purge_attendance_personnel'
  // Mesailer
  | 'view_overtime'
  | 'view_overtime_reports'
  | 'view_own_overtime'
  | 'create_overtime'
  | 'edit_overtime'
  | 'delete_overtime'
  | 'delete_approved_overtime'
  | 'approve_overtime'
  | 'manage_overtime_personnel'
  | 'purge_overtime_personnel'
  | 'export_overtime'
  | 'manage_overtime_email'
  | 'send_overtime_email'
  // Admin
  | 'view_permissions'
  | 'view_audit_log'
  | 'view_registration_requests'
  | 'manage_registration_requests'
  | 'delete_registration_requests'
  | 'view_users'
  | 'add_user'
  | 'edit_user'
  | 'delete_user'
  | 'assign_machine_auth'
  | 'manage_roles'
  | 'manage_users'
  // Settings
  | 'view_settings'
  // Customer Complaints
  | 'view_customer_complaints'
  | 'manage_customer_complaints';

type PermissionInfo = {
  id: Permission;
  label: string;
};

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
            { id: 'recalculate_work_order_totals', label: 'İş Emri Toplamlarını Yeniden Hesapla' },
            { id: 'enter_direct_production', label: 'Doğrudan Üretim Girişi' },
            { id: 'manage_production_entries', label: 'Üretim Girişlerini Yönet' },
            { id: 'view_filling_line_records', label: 'Dolum Hattı Kayıtlarını Görüntüle' },
            { id: 'manage_filling_line_records', label: 'Dolum Hattı Verisi Ekle ve Düzenle' },
            { id: 'delete_filling_line_records', label: 'Dolum Hattı Verisi Sil' },
            { id: 'manage_filling_line_settings', label: 'Dolum Hattı Tablo ve Makine Yapılandırmasını Yönet' },
        ]
    },
    mold: {
        label: "Kalıp/Zımba Takip",
        permissions: [
             { id: 'view_mold_logs', label: 'Kalıp/Zımba Kayıtlarını Görüntüle' },
             { id: 'manage_mold_logs', label: 'Kalıp/Zımba Kayıtlarını Yönet' },
        ]
    },
    tasks: {
        label: "Görevlerim",
        permissions: [
            { id: 'view_tasks', label: 'Görevleri Görüntüle' },
            { id: 'manage_tasks', label: 'Eski Görev Yönetimi Yetkisi (Uyumluluk)' },
            { id: 'create_tasks', label: 'Görev Oluştur ve Kişilere Ata' },
            { id: 'edit_own_tasks', label: 'Kendi Oluşturduğu Görevi Düzenle' },
            { id: 'delete_own_tasks', label: 'Kendi Oluşturduğu Görevi Sil' },
            { id: 'update_task_status', label: 'Kendi / Atandığı Görevin Durumunu Değiştir' },
            { id: 'comment_tasks', label: 'Kendi / Atandığı Göreve Yorum Yaz' },
            { id: 'attach_task_comment_files', label: 'Yorumlara PDF ve Görsel Ekle' },
            { id: 'manage_task_checklist', label: 'Kendi Görevinin Yapılacak Maddelerini Düzenle' },
            { id: 'check_task_checklist', label: 'Kendi / Atandığı Görevin Maddelerini İşaretle' },
            { id: 'manage_task_attachments', label: 'Kendi Görevine Dosya Ekle / Sil' },
            { id: 'view_task_attachments', label: 'Görev Dosyalarını Görüntüle' },
            { id: 'view_task_history', label: 'İşlem Geçmişini Görüntüle' },
            { id: 'view_task_calendar', label: 'Takvimim Sayfasını Görüntüle' },
            { id: 'manage_task_groups', label: 'Kişisel Atama Gruplarını Yönet' },
            { id: 'manage_task_polls', label: 'Kendi Görevinin Anketlerini Ekle / Aç / Kapat / Kaldır' },
            { id: 'vote_task_polls', label: 'Görev Anketlerinde Oy Kullan' },
        ]
    },
    attendance: {
        label: 'Yoklama',
        permissions: [
            { id: 'view_attendance', label: 'Yoklama Listesini Görüntüle' },
            { id: 'manage_attendance', label: 'Yoklama Girişi Yap ve Düzenle' },
            { id: 'manage_attendance_personnel', label: 'Yalnız Yoklama Personel Listesini Yönet (Ekle / Çıkar / Geri Al)' },
            { id: 'purge_attendance_personnel', label: 'Geçmişi Olmayan Çıkarılmış Yoklama Personelini Kalıcı Sil' },
        ],
    },
    overtime: {
        label: "Mesailer",
        permissions: [
            { id: 'view_overtime', label: 'Mesai Taleplerini Görüntüle' },
            { id: 'view_overtime_reports', label: 'Onaylanan Mesaileri ve Raporları Görüntüle' },
            { id: 'view_own_overtime', label: 'Yalnızca Mesailerimi Görüntüle' },
            { id: 'create_overtime', label: 'Mesai Talebi Oluştur' },
            { id: 'edit_overtime', label: 'Onaylanmamış Mesai Taleplerini Düzenle' },
            { id: 'delete_overtime', label: 'Onaylanmamış Mesai Talebini Sil' },
            { id: 'delete_approved_overtime', label: 'Onaylanmış Mesai Talebini Sil (Özel Yetki)' },
            { id: 'approve_overtime', label: 'Mesai Onayla / Reddet (Üretim Direktörü ve Yetkililer)' },
            { id: 'manage_overtime_personnel', label: 'Hesapsız Mesai Personeli Ekle / Düzenle' },
            { id: 'purge_overtime_personnel', label: 'Geçmişi Olmayan Silinmiş Mesai Personelini Kalıcı Sil' },
            { id: 'export_overtime', label: 'Mesai PDF İndir ve Yazdır' },
            { id: 'manage_overtime_email', label: 'Mesai Otomatik E-posta ve Alıcı / CC Ayarlarını Yönet' },
            { id: 'send_overtime_email', label: 'Onaylı Mesai Raporunu E-postayla Gönder' },
        ]
    },
    registration: {
        label: 'Kayıt Talepleri',
        permissions: [
            { id: 'view_registration_requests', label: 'Kayıt Taleplerini Görüntüle' },
            { id: 'manage_registration_requests', label: 'Kayıt Taleplerini Kabul Et / Reddet (Hesap Açmaz)' },
            { id: 'delete_registration_requests', label: 'Kayıt Taleplerini Sil (Kullanıcı Hesabını Silmez)' },
        ]
    },
    kapsulFabrikasi: {
        label: "Kapsül Fabrikası",
        permissions: [
            { id: 'view_kapsul_fabrikasi', label: 'Kapsül Fabrikası Menüsünü Görüntüle' },
            { id: 'view_chemical_warehouse', label: 'Kimyasal Depoyu Görüntüle' },
            { id: 'add_chemical_warehouse', label: 'Kimyasal Depoya Giriş Yap' },
            { id: 'remove_chemical_warehouse', label: 'Kimyasal Depodan Çıkış Yap' },
            { id: 'manage_chemical_personnel', label: 'Kimyasal Depo Sorumlu Personellerini Değiştir' },
            { id: 'manage_chemical_lots', label: 'Kimyasal Lotları Yönet' },
            { id: 'manage_capsule_inventory', label: 'Üretim Depoyu Yönet' },
        ]
    },
    quality: {
        label: "Kalite ve Sevkiyat",
        permissions: [
            { id: 'view_shipments', label: 'Sevkiyatları Görüntüle' },
            { id: 'view_unlimited_shipment_history', label: 'Cup/Örs Sınırsız Sevkiyat Tarihi Seçme Yetkisi' },
            { id: 'create_cup_shipment', label: 'Cup/Örs Sevkiyatı Oluştur' },
            { id: 'edit_cup_shipment', label: 'Cup/Örs Sevkiyatı Düzenle' },
            { id: 'review_cup_shipment_qc', label: 'Cup/Örs KK Onayı Ver' },
            { id: 'review_cup_shipment_kf', label: 'Cup/Örs KF Onayı Ver' },
            { id: 'review_cup_shipment_conditional', label: 'Cup/Örs Şartlı Onay Ver' },
            { id: 'revert_cup_shipment_status', label: 'Cup/Örs İşlemini Geri Al' },
            { id: 'override_cup_shipment_status', label: 'Cup/Örs Ürün Onay Değiştirme Yetkisi' },
            { id: 'delete_cup_shipment', label: 'Cup/Örs Sevkiyatı Sil' },
            { id: 'view_general_shipments', label: 'Genel Sevkiyatlar Sayfasını Görüntüle' },
            { id: 'manage_shipments', label: 'Genel Sevkiyatları Yönet (Eski Genel Yetki)' },
            { id: 'create_shipments', label: 'Sevkiyat Planı Oluştur' },
            { id: 'edit_shipments', label: 'Sevkiyat, Lot ve Palet Bilgilerini Düzenle' },
            { id: 'delete_shipments', label: 'Sevkiyat, Lot ve Palet Sil' },
            { id: 'complete_shipment_production', label: 'Palet Üretimini Tamamla' },
            { id: 'review_shipments', label: 'Sevkiyat Kalite Kontrolü Yap' },
            { id: 'dispatch_shipments_to_warehouse', label: 'Paleti Depoya Sevk Et' },
            { id: 'complete_shipments_exit', label: 'Fabrika Çıkışını Tamamla' },
            { id: 'revert_shipment_workflow', label: 'Palet Sevkiyat İşlemini Geri Al' },
            { id: 'view_witness_pallet_storage', label: 'Şahit Numune Deposunu Görüntüle' },
            { id: 'manage_witness_pallet_storage', label: 'Şahit Numune Deposunu Yönet (Yerleştir / Taşı / Çıkış / Ayar)' },
            { id: 'view_witness_qr_scanner', label: 'Şahit Numune QR Tara (El Terminali) Kullan' },
            { id: 'view_quarantine', label: 'Karantina Sayfasını Görüntüle'},
            { id: 'manage_quarantine', label: 'Karantinayı Yönet (Ekle/Çıkış Talebi)'},
            { id: 'approve_quarantine_release', label: 'Karantina Çıkışını Onayla (Üretim Direktörü)'},
            { id: 'approve_quarantine_gm', label: 'Karantina Çıkışını Onayla (Genel Müdür)'},
        ]
    },
    ...(process.env.NODE_ENV === 'development' ? {
        armory: {
            label: 'Silahlık (yerel deneme)',
            permissions: [
                { id: 'view_armory' as const, label: 'Silahlık ve İşlem Geçmişini Görüntüle' },
                { id: 'view_armory_sensitive' as const, label: 'Seri Numarası ve Dolap Bilgisini Görüntüle' },
                { id: 'record_armory_custody' as const, label: 'Teslim ve İade Kaydı Gir' },
                { id: 'manage_armory_inventory' as const, label: 'Envanter, Bakım ve Arıza Kayıtlarını Yönet' },
                { id: 'manage_armory_qr' as const, label: 'QR Oluştur ve Yenile' },
            ],
        },
    } : {}),
    incomingQuality: {
        label: "Kalite Kontrol (GKK ve Şahit Numune)",
        permissions: [
            { id: 'view_quality_data', label: 'Kalite Verileri Sayfasını Görüntüle' },
            { id: 'view_quality_weekly_report', label: 'Kalite Haftalık Raporu Görüntüle ve Yazdır' },
            { id: 'view_gkk_tracking', label: 'GKK Takip Sayfasını Görüntüle ve Etiket Yazdır' },
            { id: 'create_gkk_item', label: 'GKK Kaydı Oluştur' },
            { id: 'edit_gkk_item', label: 'GKK Kaydını Düzenle' },
            { id: 'delete_gkk_item', label: 'GKK Kaydını Sil' },
            { id: 'edit_gkk_reports', label: 'GKK Kontrol Raporunu Doldur / Düzenle' },
            { id: 'view_gkk_reports', label: 'GKK Rapor Şablonlarını Görüntüle' },
            { id: 'manage_gkk_report_templates', label: 'GKK Rapor Şablonlarını Düzenle' },
            { id: 'view_reference_samples', label: 'Şahit Numune Sayfasını Görüntüle ve Etiket Yazdır' },
            { id: 'create_reference_sample', label: 'Şahit Numune Oluştur' },
            { id: 'edit_reference_sample', label: 'Şahit Numuneyi Düzenle' },
            { id: 'delete_reference_sample', label: 'Şahit Numuneyi Sil' },
            { id: 'manage_gkk_definitions', label: 'GKK Tanımlamalarını Görüntüle / Yönet' },
        ]
    },
    qcForms: {
        label: "Üretim Kontrol Formları (E-Tablo)",
        permissions: [
            { id: 'view_quality_control', label: 'Üretim Kontrol Formları Sayfasını Görüntüle' },
            { id: 'manage_qc_storage', label: 'Form Depolama Yönetimi (Ayarlar & Klasörler)' },
            { id: 'create_qc_storage_forms', label: 'Yeni Form (E-Tablo) Doldurma Başlat' },
            { id: 'qc_close_form', label: 'Form Kapatma Yetkisi (Kilitli/Biten Yapma)' },
            { id: 'qc_create_folder', label: 'Yeni Klasör Oluşturma Yetkisi' },
            { id: 'qc_delete_folder', label: 'Klasör Silme Yetkisi' },
            { id: 'qc_delete_form', label: 'Form/Kayıt Silme Yetkisi' },
            { id: 'qc_define_template', label: 'Yeni Form Şablonu Tanımlama Yetkisi' },
        ]
    },
    qualityControl: {
        label: "Kalite Kontrol Formları (Dinamik)",
        permissions: [
            { id: 'view_qc_records', label: 'Kalite Kontrol Verileri Sayfasını Görüntüle' },
            { id: 'view_qc_statistics', label: 'Kalite Kontrol İstatistiklerini Görüntüle' },
            { id: 'view_qc_reports', label: 'Kalite Raporlarını Görüntüle ve Yazdır' },
            { id: 'add_qc_record', label: 'Yeni Ölçüm Verisi Girişi Yap' },
            { id: 'use_qc_autofill', label: 'Ölçüm Değerlerini Otomatik Doldur' },
            { id: 'view_qc_measurement_times', label: 'Kalite Form Kayıtlarında Ölçüm Giriş Saatlerini Gör' },
            { id: 'delete_qc_record', label: 'Ölçüm Kayıtlarını Sil' },
        ]
    },
    maintenance: {
        label: "Bakım ve Arıza",
        permissions: [
            { id: 'view_maintenance', label: 'Arıza Yönetimini Görüntüle' },
            { id: 'manage_malfunctions', label: 'Arızaları Yönet' },
            { id: 'view_downtime', label: 'Duruş/Bakım Yönetimini Görüntüle' },
            { id: 'manage_downtime', label: 'Duruşları Yönet' },
            { id: 'view_automation_faults', label: 'Otomasyon Arıza Yönetimini Görüntüle' },
            { id: 'manage_automation_faults', label: 'Otomasyon Arızalarını Yönet' },
        ]
    },
    analysis: {
        label: "Raporlama ve Analiz",
        permissions: [
            { id: 'view_detailed_reports', label: 'Detaylı Raporları Görüntüle' },
            { id: 'view_lot_traceability', label: 'Lot 360° İzlenebilirlik Ekranını Görüntüle' },
            { id: 'email_capsule_report', label: 'Kapsül Raporu E-posta Adreslerini Yönet ve Gönder' },
            { id: 'manage_report_ai_prompt', label: 'Detaylı Raporlar Yapay Zekâ Promptunu Düzenle' },
            { id: 'export_reports', label: 'Raporları Dışa Aktar' },
        ]
    },
    productionAssistant: {
        label: 'ERP Asistanı',
        permissions: [
            { id: 'view_production_assistant', label: 'ERP Asistanını Görüntüle' },
            { id: 'ask_production_assistant', label: 'ERP Asistanına Soru Sor ve Rapor Oluştur' },
            { id: 'export_production_assistant', label: 'ERP Asistanı Raporunu Excel Olarak İndir' },
            { id: 'import_production_photos', label: 'Defter Fotoğraflarını Oku ve Onaylı Üretim Aktarımı Yap' },
        ],
    },
    communication: {
        label: "İletişim",
        permissions: [
            { id: 'view_announcements', label: 'Duyuruları Görüntüle' },
            { id: 'manage_announcements', label: 'Duyuruları Yönet' },
            { id: 'view_issue_tickets', label: 'Sorun Bildirimlerini Görüntüle' },
            { id: 'create_issue_ticket', label: 'Yeni Sorun Bildirimi Oluştur' },
            { id: 'manage_issue_tickets', label: 'Sorun Bildirimlerini Yönet ve Sonuçlandır' },
            { id: 'view_document_assistant', label: 'Doküman Asistanını Görüntüle' },
            { id: 'ask_document_assistant', label: 'Dokümanlara Soru Sor' },
            { id: 'upload_document_assistant', label: 'Doküman Yükle, Klasör Oluştur ve Dosya Taşı' },
            { id: 'delete_document_assistant', label: 'Doküman Sil' },
        ]
    },
    admin: {
        label: "Yönetimsel",
        permissions: [
            { id: 'view_permissions', label: 'Yetkileri Görüntüle' },
            { id: 'view_audit_log', label: 'İşlem Geçmişi (Audit Log) Görüntüle' },
            { id: 'view_users', label: 'Kullanıcıları Görüntüle' },
            { id: 'add_user', label: 'Yeni Kullanıcı Ekle' },
            { id: 'edit_user', label: 'Kullanıcı Düzenle' },
            { id: 'delete_user', label: 'Kullanıcı Sil' },
            { id: 'assign_machine_auth', label: 'Kullanıcıya Makine Yetkisi Ata' },
            { id: 'manage_roles', label: 'Rolleri ve Yetkilerini Yönet' },
            { id: 'manage_users', label: 'Kullanıcıları Yönet' },
        ]
    },
    complaints: {
        label: "Müşteri Şikayetleri",
        permissions: [
            { id: 'view_customer_complaints', label: 'Müşteri Şikayetlerini Görüntüle' },
            { id: 'manage_customer_complaints', label: 'Müşteri Şikayetlerini Yönet' },
        ]
    }
};

export const allPermissions: PermissionInfo[] = Object.values(permissionGroups).flatMap(group => group.permissions);
