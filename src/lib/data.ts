import { type Permission } from "./permissions";
import type { GkkReportTemplateSnapshot } from "./gkk-report-criteria";

export type Role = {
  id: string; // The role name, e.g., "Admin", "Operatör"
  permissions: Partial<Record<Permission, boolean>>;
  sortOrder: number;
  color?: string;
};

export type User = {
  id: string;
  name: string;
  email: string;
  avatar: string;
  fallback: string;
  role: string; // Role ID
  lastLogin: string;
  assignedMachines: string[];
  taskAssigneeGroups?: { id: string; name: string; memberIds: string[] }[];
  notificationPreferences?: import('./notification-preferences').NotificationPreferences;
  lastReadAnnouncementsTimestamp?: string;
  dashboardShortcuts?: string[];
  reportConfigs?: {
    [reportId: string]: {
      visibleColumns: any[];
      showMeasurementTimes?: boolean;
    };
  };
  loginId?: string; // New field for ID-based login
  customPermissions?: Partial<Record<Permission, boolean>>;
};

export type MetricDefinition = {
  id?: string;
  name: string;
  type: 'number' | 'text' | 'textarea' | 'select' | 'capsule_lot';
  role: 'primary' | 'secondary' | 'scrap' | 'secondary_scrap' | 'info' | 'Toplam' | 'salvage' | 'tertiary_salvage';
  options?: string[]; // Used for 'select' type
  optionListId?: string; // New field to link to a selectableOptionList
  required?: boolean;
  unitMultiplier?: number; // New field for unit conversion
};

export type SelectableOptionList = {
    id: string; // e.g., 'calibers', 'markings'
    name: string; // e.g., 'Kalibreler', 'Markalamalar'
    options: string[]; // e.g., ['9mm', '5.56mm']
};

export type Machine = {
  id: string;
  name: string;
  department: string;
  status: 'Aktif' | 'Bakımda';
  metricDefinitions: MetricDefinition[];
  metricSchemaRevision?: number;
  hourlyCapacity?: number;
  workingHoursPerDay?: number;
  sortOrder: number;
  imageUrl?: string;
  responsibleUserIds?: string[];
};

export type MachineLayout = {
  id: string; // matches machine id
  x: number;
  y: number;
  rotation?: number;
  /** False removes the machine only from the visual floor plan; the machine record stays intact. */
  visible?: boolean;
  zone?: string;
  width?: number;
  height?: number;
  color?: string;
};

export type FloorElement = {
  id: string;
  type: 
    | 'text' | 'square' | 'circle' | 'ellipse' | 'line' | 'personnel' | 'forklift' | 'box' | 'pallet' | 'conveyor'
    | 'computer_desk' | 'office_desk' | 'manager_office' | 'empty_room' | 'pallet_jack' | 'washing_machine' | 'empty_pallet' | 'full_table' | 'empty_table' | 'security_gate' | 'security_officer' | 'warehouse_stock'
    | 'work_order_sign' | 'shipments_sign' | 'cup_ors_shipment_sign' | 'quarantine_area' | 'industrial_shelf';
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  color: string;
  text?: string;
  fontSize?: number;
  opacity: number;
  borderRadius?: number;
  targetId?: string; // ID of a machine to move towards (for personnel/forklift)
  linkedId?: string; // ID of a WorkOrder, Shipment etc. for signboards
  animationSpeed?: number;
  /** Keeps visual elements isolated between different factory floor plans. */
  scope?: string;
};

export type Department = {
    id: string;
    name: string;
    hat: string;
    sortOrder: number;
    responsibleUserId?: string;
    responsibleUserIds?: string[];
};

export type Hat = {
    id: string;
    name: string;
    category: string;
    sortOrder: number;
    responsibleUserId?: string;
    responsibleUserIds?: string[];
};

export type Category = {
    id: string;
    name: string;
    sortOrder: number;
    responsibleUserId?: string;
    responsibleUserIds?: string[];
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

export type Downtime = {
    id: string;
    machine: string;
    description: string;
    reporter: string;
    status: "Açık" | "Kapalı";
    openDate: string;
    closeDate: string | null;
};

export type WorkOrder = { 
    id: string; 
    id_custom: string;
    hat: string; 
    description: string; 
    target: number; 
    produced: number; 
    scrap: number; 
    status: "Devam Ediyor" | "Tamamlandı" | "Bekliyor";
    producedByDepartment?: Record<string, number>;
    scrapByDepartment?: Record<string, number>;
    salvagedByDepartment?: Record<string, number>;
    tertiarySalvagedByDepartment?: Record<string, number>;
    activeDepartments?: string[];
    // New fields
    siparisNumarasi?: string;
    uretimBaslamaTarihi?: string;
    uretimBitisTarihi?: string;
    kapanisZamani?: string;
    markalama?: string;
    toplamSiparisAdedi?: number;
    terminTarihi?: string;
    closeNotes?: string;
    // For calculation
    hatHourlyCapacity?: number;
    departmentHourlyCapacities?: Record<string, number>;
    estimatedRemainingTime?: string;
    // custom fields
    urun?: string;
    grain?: string;
    ceketMalzeme?: string;
    ulke?: string;
    firmaAdi?: string;
    lak?: string;
    basinc?: string;
    hiz?: string;
    kapsulCakmaDerinligi?: string;
};

export type ProductionEntry = {
    id: string;
    machine: string;
    metrics: Record<string, string | number>;
    operator: string;
    timestamp: string; // The display timestamp
    queryTimestamp: string; // ISO string for querying
    department: string;
    hat: string;
    category: string;
    workOrderId?: string;
    metricDefinitionsSnapshot?: MetricDefinition[];
    fillingLineRecordId?: string;
    fillingLineTotals?: { production: number; scrap: number; bQuality: number };
};

export type Announcement = {
  id: string;
  text: string;
  authorName: string;
  authorEmail: string;
  authorRole: User['role'];
  timestamp: string;
};

export type ShipmentLot = {
  id: string;
  lotNumber: string;
  productName: string;
  /** Case Headstamp / FMJ Type (Markalama / Grain) */
  marking?: string;
  quantity: number;
  /** Lot bazındaki şahit numune adedi. Eski kayıtlar için isteğe bağlı bırakılmıştır. */
  witnessSampleCount?: number;
  notes?: string;
  createdAt: string;
  createdBy: string;
};

export type ShipmentPalletAllocation = {
  id: string;
  lotId: string;
  lotNumber: string;
  productName: string;
  /** Case Headstamp / FMJ Type (Markalama / Grain) */
  marking?: string;
  boxCount: number;
  quantityPerBox: number;
  totalQuantity: number;
  /** Aynı fiziksel kolide birleştirilen 2 lotun ortak grup kimliği. */
  mixedBoxGroupId?: string;
  createdAt: string;
  createdBy: string;
  lastEditRequestId?: string;
  updatedAt?: string;
  updatedBy?: string;
};

export type ShipmentPalletStatus =
  | 'Hazırlanıyor'
  | 'Üretim Tamamlandı'
  | 'Kalite Onaylandı'
  | 'Kalite Reddedildi'
  | 'Depoya Sevk Edildi'
  | 'Fabrikadan Çıkış Yapıldı';

export type ShipmentPalletApprovalForm = {
  receiver?: string;
  netWeightKg?: number | null;
  grossWeightKg?: number | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
};

export type ShipmentPallet = {
  id: string;
  code: string;
  name: string;
  qrToken: string;
  witnessSampleCount: number;
  witnessSamplesByLot?: Record<string, number>;
  witnessSamplesCollectedByLot?: Record<string, boolean>;
  notes?: string;
  approvalForm?: ShipmentPalletApprovalForm;
  allocations: ShipmentPalletAllocation[];
  createdAt: string;
  workflowStatus?: ShipmentPalletStatus;
  productionCompletedAt?: string | null;
  productionCompletedBy?: string | null;
  qualityCheckedAt?: string | null;
  qualityCheckedBy?: string | null;
  qualityNotes?: string | null;
  warehouseDispatchedAt?: string | null;
  warehouseDispatchedBy?: string | null;
  factoryExitedAt?: string | null;
  factoryExitedBy?: string | null;
};

export type ShipmentActivity = {
  id: string;
  action: 'plan_created' | 'plan_initialized' | 'lot_added' | 'lot_updated' | 'lot_removed' | 'pallet_added' | 'pallet_removed' | 'boxes_added' | 'boxes_updated' | 'boxes_removed' | 'pallet_updated' | 'pallet_workflow_updated' | 'pallet_workflow_reverted' | 'shipment_updated';
  timestamp: string;
  userName: string;
  detail: string;
};

export type ShipmentExitTarget = Pick<ShipmentPallet, 'id' | 'warehouseDispatchedAt'>;

export type Shipment = {
  id: string;
  schemaVersion?: 2;
  workOrderId?: string;
  workOrderNumber: string;
  workOrderMarking?: string;
  sku?: string;
  shipmentName?: string;
  product?: string;
  productName?: string;
  customerName: string;
  palletCount: number;
  plannedQuantity?: number;
  lots?: ShipmentLot[];
  pallets?: ShipmentPallet[];
  activityHistory?: ShipmentActivity[];
  notes?: string;
  operatorName: string;
  operatorEmail: string;
  submissionTimestamp: string;
  status: 'Onay Bekliyor' | 'Kapsül Fabrikası Onayı Bekliyor' | 'Onaylandı' | 'Reddedildi' | 'Şartlı Kabul Bekliyor' | 'Hazırlanıyor' | 'Tamamlandı' | 'Sevk Edildi';
  description?: string;
  referenceSample: 'Alındı' | 'Alınmadı';
  qualityCertificates: 'Oluşturuldu' | 'Hazırlanıyor';
  qcTechnicianName: string | null;
  qcTechnicianEmail: string | null;
  qcTimestamp: string | null;
  qcNotes: string | null;
  capsuleFactoryApproverName: string | null;
  capsuleFactoryApproverEmail: string | null;
  capsuleFactoryApprovalTimestamp: string | null;
  fileLink?: string;
};

export type CupShipmentApprovalHistoryEntry = {
  id: string;
  timestamp: string;
  userName: string;
  userEmail: string;
  action: 'Onaylandı' | 'Reddet' | 'Beklemede';
  step: 'qc' | 'kk_conditional' | 'kf' | 'kf_conditional';
  fromStatus: CupShipment['status'];
  toStatus: CupShipment['status'];
  notes?: string;
  source: 'manual' | 'qr';
};

export type CupShipment = {
  id: string;
  productName: string;
  lotNumber: string;
  stripLotNumber?: string;
  stripThickness?: number;
  quantity: number;
  operatorName: string;
  operatorEmail: string;
  operatorNotes?: string;
  submissionTimestamp: string;
  queryTimestamp?: string;
  qrToken?: string;
  qrCreatedAt?: string;
  approvalHistory?: CupShipmentApprovalHistoryEntry[];
  status: 
    | 'Onay Bekliyor' // KK onayı bekliyor
    | 'Kapsül Fabrikası Onayı Bekliyor' // KF onayı bekliyor
    | 'Şartlı Kabul Bekliyor (KK)' // KK reddetti, yönetici onayı bekliyor
    | 'Şartlı Kabul Bekliyor (KF)' // KF reddetti, yönetici onayı bekliyor
    | 'Beklemede' // KK tarafından beklemeye alındı
    | 'Onaylandı' // Son durum: Başarılı
    | 'Reddedildi'; // Son durum: Başarısız (Yönetici reddi)

  // Quality Control Stage
  isQcApproved: boolean | null;
  qcTechnicianName: string | null;
  qcTechnicianEmail: string | null;
  qcTimestamp: string | null;
  qcNotes: string | null;

  // Conditional Approval after QC rejection
  isKkConditionalApproved: boolean | null;
  kkConditionalApproverName: string | null;
  kkConditionalApproverEmail: string | null;
  kkConditionalApprovalTimestamp: string | null;
  kkConditionalApprovalNotes: string | null;
  
  // Capsule Factory Stage
  isKfApproved: boolean | null;
  capsuleFactoryApproverName: string | null;
  capsuleFactoryApproverEmail: string | null;
  capsuleFactoryApprovalTimestamp: string | null;
  kfNotes: string | null;

  // Conditional Approval after KF rejection
  isKfConditionalApproved: boolean | null;
  kfConditionalApproverName: string | null;
  kfConditionalApproverEmail: string | null;
  kfConditionalApprovalTimestamp: string | null;
  kfConditionalApprovalNotes: string | null;
};

export type PartMapping = {
  id: string;
  section: string; // e.g. 'Kovan Pres', 'Cup', 'Örs', 'Leadcore', 'Fmj Pres'
  partName: string;
  partPrefix: string;
};


export type BaseMoldLog = {
    id: string;
    machineName: string;
    station: string;
    partName: string;
    brand?: string;
    partNumber?: string;
    status?: 'Hurda' | 'İnceleme' | 'Değişim';
    installCycle: number;
    installDate?: string;
    removalCycle?: number;
    removalDate?: string;
    removalReason?: string;
    totalProductionCount: number;
    workOrderId?: string;
    creatorId: string;
    creatorName: string;
    createdAt: string; // ISO String
    caliber?: '9mm' | '5.56mm' | '7.62mm';
    technicianName?: string;
};

export type KovanPresLog = BaseMoldLog & {
  scrapCycle?: number;
  scrapDate?: string;
};

export type OrsLog = BaseMoldLog;
export type CupLog = BaseMoldLog;
export type LeadcoreLog = BaseMoldLog;
export type FmjPresLog = BaseMoldLog;
export type TirnakAcmaLog = BaseMoldLog;

export type MoldLog = KovanPresLog | OrsLog | CupLog | LeadcoreLog | FmjPresLog | TirnakAcmaLog;


export type QuarantineHistoryAction =
  | 'entry'
  | 'update'
  | 'release_requested'
  | 'release_request_removed'
  | 'release_approved'
  | 'release_rejected'
  | 'general_manager_approved'
  | 'general_manager_rejected'
  | 'deleted'
  | 'released';

export type QuarantineHistoryEntry = {
    id: string;
    action: QuarantineHistoryAction;
    timestamp: string;
    userId?: string;
    userName: string;
    note?: string;
    quantity?: number;
    releaseRequestSnapshot?: QuarantineReleaseRequest;
    deletedAt?: string | null;
    deletedBy?: string | null;
    editedAt?: string;
    editedBy?: string;
    revisions?: { action: 'edit' | 'delete' | 'restore'; timestamp: string; userId: string; userName: string; note: string; quantity: number | null }[];
};

export type QuarantineReleaseRequest = {
    status: 'pending' | 'approved' | 'rejected';
    quantity: number;
    reason: string;
    qualityControlExplanation: string;
    qualityControllerName?: string;
    qualityControllerRole?: string;
    requestedAt: string;
    requestedById: string;
    requestedByName: string;
    reviewedAt?: string;
    reviewedById?: string;
    reviewedByName?: string;
    reviewNote?: string;
    generalManagerDecision?: {
      status: 'approved' | 'rejected';
      reviewedAt: string;
      reviewedById: string;
      reviewedByName: string;
      note: string;
    };
    completedAt?: string;
    completedById?: string;
    completedByName?: string;
    removedFromApprovalsAt?: string;
};

export type QuarantineItem = {
    id: string;
    entryDate: string; // ISO string
    quarantineCode: string;
    workOrderNumber: string;
    caliber: string;
    lotNumber: string;
    productType: string;
    marking: string;
    grain: string;
    approxQuantity: number;
    weightKg: number;
    reason: string;
    enteredBy: string; // User's name
    quarantineTakenBy?: string;
    qualityControllerName?: string;
    qualityControllerRole?: string;
    qualityControlExplanation?: string;
    status: 'active' | 'released';
    releaseDate?: string; // ISO string
    releasedBy?: string; // User's name
    releaseReason?: string;
    releaseRequest?: QuarantineReleaseRequest | null;
    history?: QuarantineHistoryEntry[];
    deletedAt?: string;
    deletedBy?: string;
    deletedById?: string;
    attachments?: QuarantineAttachment[];
};

export type QuarantineAttachment = {
    id: string;
    name: string;
    url: string;
    storagePath: string;
    contentType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
    size: number;
    uploadedAt: string;
    uploadedBy: string;
    uploadedById: string;
    deletedAt?: string;
    deletedBy?: string;
    deletedById?: string;
};

export type ChemicalLog = {
  id: string;
  warehouseId: '53' | '54';
  productName: string;
  quantity: number;
  type: 'giriş' | 'çıkış';
  userName: string;
  timestamp: string; // ISO string
};

export type TaskAttachment = { id: string; name: string; url: string; storagePath: string; size: number; uploadedAt: string; uploadedBy: string; contentType?: string; description?: string };
export type TaskComment = {
  id: string;
  text: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  timestamp: string; // ISO string
  attachments?: TaskAttachment[];
  pushDispatchHash?: string;
};

export type TaskChecklistItem = {
  id: string;
  text: string;
  completed: boolean;
  createdAt: string;
  createdBy: string;
  completedAt?: string | null;
  completedBy?: string | null;
};

export type Task = {
  id: string;
  title: string;
  description?: string;
  status: 'To-do' | 'In Progress' | 'In Review' | 'Done';
  priority: 'Düşük' | 'Orta' | 'Yüksek';
  dueDate?: string; // ISO string
  assigneeIds: string[];
  ccIds?: string[];
  assigneeNames: string[];
  assigneeAvatars: (string | undefined)[];
  creatorId: string;
  creatorName: string;
  createdAt: string; // ISO string
  completedAt?: string; // ISO string
  comments: TaskComment[];
  commentCount?: number;
  commentAttachmentCount?: number;
  pollCount?: number;
  checklist?: TaskChecklistItem[];
  attachments?: TaskAttachment[];
};

export type GeneratedLot = {
  id: string;
  lotNumber: string;
  createdAt: string; // ISO String
  creatorName: string;
  status: 'Kullanılabilir' | 'Kullanıldı';
};

export type Subscription = {
  id: string;
  name: string;
  reportType: 'Üretim Raporu'; // Changed to a single type for now
  reportTimeRange: 'Günlük' | 'Haftalık' | 'Aylık';
  departments: string[]; // 'all' or a list of department names
  recipients: string[];
  frequency: string;
  status: 'active' | 'paused';
};

export type MailingList = {
    id: string;
    name: string;
    emails: string[];
};

export type GkkItem = {
    id: string;
    shipmentDate: string;
    acceptanceDate: string;
    supplier: string;
    product: string;
    productType: string;
    quantityKg?: number | null;
    quantityUnits?: number | null;
    witnessSampleQuantity?: number | null;
    packagingCount: string;
    invoiceNumber: string;
    rawMaterialLot: string;
    status: 'Onaylandı' | 'Şartlı Kabul' | 'Reddedildi';
    description?: string;
    createdAt: string;
    createdBy: string;
    reportProductId?: string;
    reportTemplateSnapshot?: GkkReportTemplateSnapshot;
    report?: any;
};

export type GkkSupplier = {
    id: string;
    code: string;
    name: string;
};

export type GkkProduct = {
    id: string;
    code: string;
    name: string;
    groupId?: string; // Optional catalogue grouping; never changes historical GKK records.
    template?: any; // Stores the quality report criteria configuration
    legacyReportTemplate?: GkkReportTemplateSnapshot;
    previousNames?: string[];
};

export type GkkType = {
    id: string;
    name: string;
};

export type ReferenceSample = {
  id: string;
  date: string; // ISO String
  workOrderNumber?: string;
  quantity?: number;
  lotNumbers: string[];
  marking: string;
  caliber: string;
  grain: string;
  lacquer: boolean;
  country: string;
  firmaAdi?: string;
  createdBy: string;
  createdAt: string; // ISO String
};

export type CapsuleInventory = {
  id: string; // e.g., 'SP_Bulk', 'SP_Separator'
  product: 'SP' | 'SR' | 'LR';
  type: 'Bulk' | 'Separatör';
  quantity: number;
  lastUpdated: string;
};

export type CapsuleInventoryLog = {
  id: string;
  inventoryId: string;
  product: string;
  type: string;
  change: number;
  reason: 'Üretim' | 'Manuel Düzeltme' | 'Çıkış';
  description?: string;
  operator: string;
  timestamp: string;
  lotNumber?: string;
};

export type AutomationFault = {
    id: string; // Firestore ID
    faultId: string; // Custom ID like 26-AA-001
    department: string;
    machineName: string;
    type: "Planlı" | "Plansız";
    procedure: string;
    responsiblePersonnel: string;
    sparePartCode?: string;
    operator: string;
    status: "Çalışıyor" | "Çalışmıyor";
    createdAt: string;
};
