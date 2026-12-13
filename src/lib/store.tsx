"use client";
import { normalizeTaskPermissions, taskPermissionDefaults } from '@/lib/task-permissions';
import { initialTaskPoll, type InitialTaskPoll } from './task-polls';
import { prepareWorkflowNotification, updateWorkflowRecord } from '@/lib/workflow-notification-client';
import { canUseNotifications, normalizeNotificationPreferences, type NotificationPreferences } from '@/lib/notification-preferences';
import type { PhotoImportMetadata } from './notebook-import';
import { mutateChemicalWarehouse } from './chemical-warehouse-client';

import * as React from 'react';
import { changeQuarantineHistory, hasFinalQuarantineApproval, isQuarantineGeneralManager, quarantineHistory, removeQuarantineReleaseFromApprovals, reviewQuarantineAsGeneralManager, type QuarantineHistoryChange } from './quarantine-history';
import { quarantineAttachmentsEditable, validateQuarantineAttachment } from './quarantine-attachments';
import type { QuarantineAttachment } from './data';
import { assertLowerRole, canManageLowerRole, assertPermissionDelegation, permissionMapsEqual } from './role-hierarchy';
import { incomingQualityLegacy, normalizeIncomingQualityPermissions } from './incoming-quality-permissions';
import { DASHBOARD_SHORTCUT_SLOTS } from './dashboard-shortcuts';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updatePassword as firebaseUpdatePassword,
} from 'firebase/auth';
import {
  type Malfunction as MalfunctionType,
  type WorkOrder as WorkOrderType,
  type ProductionEntry as ProductionEntryType,
  type User as UserType,
  type Machine as MachineType,
  type Department as DepartmentType,
  type Hat as HatType,
  type Category as CategoryType,
  type Announcement as AnnouncementType,
  type Shipment as ShipmentType,
  type ShipmentLot as ShipmentLotType,
  type ShipmentPallet as ShipmentPalletType,
  type ShipmentPalletApprovalForm as ShipmentPalletApprovalFormType,
  type ShipmentPalletStatus as ShipmentPalletStatusType,
  type ShipmentPalletAllocation as ShipmentPalletAllocationType,
  type ShipmentActivity,
  type ShipmentExitTarget,
  type CupShipment as CupShipmentType,
  type Downtime as DowntimeType,
  type Role as RoleType,
  type MetricDefinition as MetricDefinitionType,
  type KovanPresLog as MoldLogType,
  type CupLog as CupLogType,
  type OrsLog as OrsLogType,
  type LeadcoreLog as LeadcoreLogType,
  type FmjPresLog as FmjPresLogType,
  type TirnakAcmaLog as TirnakAcmaLogType,
  type PartMapping as PartMappingType,
  type QuarantineItem as QuarantineItemType,
  type QuarantineHistoryEntry,
  type QuarantineReleaseRequest,
  type ChemicalLog as ChemicalLogType,
  type Task as TaskType,
  type TaskComment,
  type GeneratedLot as GeneratedLotType,
  type Subscription as SubscriptionType,
  type MailingList as MailingListType,
  type GkkItem as GkkItemType,
  type GkkSupplier as GkkSupplierType,
  type GkkProduct as GkkProductType,
  type GkkType as GkkTypeType,
  type ReferenceSample as ReferenceSampleType,
  type CapsuleInventory as CapsuleInventoryType,
  type CapsuleInventoryLog as CapsuleInventoryLogType,
  type MachineLayout as MachineLayoutType,
  type FloorElement as FloorElementType,
  type AutomationFault as AutomationFaultType,
} from '@/lib/data';
import {
  getItems,
  addItem,
  updateItem,
  deleteItem,
  getUserProfile,
  createUserProfile,
  setupInitialDataIfNeeded,
} from '@/lib/firebase/firestore';
import { auth, db, storage } from './firebase/config';
import { collection, doc, writeBatch, query, orderBy, onSnapshot, updateDoc, getDocs, where, or, limit, getDoc, QueryConstraint, runTransaction, Timestamp, increment, startAt, endAt, arrayUnion, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { parseTurkishDate, removeUndefinedFields } from '@/lib/utils';
import { type Permission } from './permissions';
import { type DateRange } from 'react-day-picker';
import { addDays, format, isSunday, isSaturday, startOfDay, endOfDay } from 'date-fns';
import { tr } from 'date-fns/locale';
import _ from 'lodash';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { applyProductionDelta, calculateProductionEntryTotals, calculateWorkOrderProductionTotals } from '@/lib/production-calculations';
import { ensureMachineMetricContract } from '@/lib/machine-metric-contract';
import { productionInventoryDeltas } from '@/lib/production-inventory';
import { normalizePackagingQualityMetrics } from '@/lib/filling-line-metric-binding';
import { logAuditEvent } from '@/lib/audit-log';
import { withMetricIds, synchronizeMetricFields, metricSchemaSignature } from '@/lib/metric-synchronization';
import { defaultFillingLineConfiguration, fillingLineProcessConfigs, type FillingLineConfiguration } from '@/lib/filling-line';
type FillingLineWrite = { id: string; data: Record<string, unknown> };
type HistoryCollection = 'moldLogs' | 'cupLogs' | 'orsLogs' | 'leadcoreLogs' | 'fmjPresLogs' | 'tirnakAcmaLogs';
type HistoryRow = { id: string; [key: string]: any };
import { planMixedBoxAddition, planPalletBoxesChange, type MixedBoxInput, type PalletBoxesInput } from '@/lib/shipment-pallet-boxes';
import { changeTaskChecklist, initialTaskChecklist, type TaskChecklistChange } from '@/lib/task-checklist';
import { taskNotification, taskNotificationRecipients } from '@/lib/task-notifications';
import { enqueueTaskPush, taskPushCapability } from '@/lib/push-client';
import { newTaskEmailRecipients, taskMailDate } from '@/lib/task-assignment-email';
import { TASK_STATUS_LABELS } from '@/lib/task-presentation';
import { hasTaskEmailSession, sendTaskAssignmentEmail, authorizeTaskDelivery } from '@/lib/task-assignment-email-client';
import { canDiscussTask, canEditTask, canParticipateInTask } from '@/lib/task-access';
import { taskActivity } from '@/lib/task-activity';
import { validateTaskCommentFiles, type TaskCommentSubmission } from '@/lib/task-comment-files';
import { readTaskComments } from '@/lib/task-comments-data';
import { createCupShipmentBadgeReader, cupShipmentDateBounds } from '@/lib/cup-shipment-reads';
import { createScopedReader, createReadCoalescer, dateReadBounds } from '@/lib/scoped-reader';
import { gkkProductHistoryPatch, snapshotGkkReportTemplate } from './gkk-report-criteria';
import { recordBulkPalletExit, shipmentStatusFromPallets } from './shipment-planning';

const createCupShipmentQrToken = () => Array.from(
  crypto.getRandomValues(new Uint8Array(8)),
  byte => byte.toString(16).padStart(2, '0').toUpperCase()
).join('');

const createQuarantineHistoryId = () => `QH-${Date.now()}-${createCupShipmentQrToken().slice(0, 8)}`;
const createShipmentEntityId = (prefix: string) => `${prefix}-${Date.now()}-${createCupShipmentQrToken().slice(0, 8)}`;
const appendShipmentActivity = (history: ShipmentActivity[] | undefined, entry: ShipmentActivity) => [
  ...(history || []),
  entry,
].slice(-200);

const resetShipmentPalletWorkflow = (pallet: ShipmentPalletType): ShipmentPalletType => ({
  ...pallet,
  ...(pallet.witnessSamplesCollectedByLot ? {
    witnessSamplesCollectedByLot: Object.fromEntries(pallet.allocations
      .filter(item => pallet.witnessSamplesCollectedByLot?.[item.lotId] === true).map(item => [item.lotId, true])),
  } : {}),
  workflowStatus: 'Hazırlanıyor',
  productionCompletedAt: null,
  productionCompletedBy: null,
  qualityCheckedAt: null,
  qualityCheckedBy: null,
  qualityNotes: null,
  warehouseDispatchedAt: null,
  warehouseDispatchedBy: null,
  factoryExitedAt: null,
  factoryExitedBy: null,
});


// Re-export types for use in components
export type Malfunction = MalfunctionType;
export type WorkOrder = WorkOrderType;
export type ProductionEntry = ProductionEntryType;
export type User = UserType;
export type Machine = MachineType;
export type Department = DepartmentType;
export type Hat = HatType;
export type Category = CategoryType;
export type Announcement = AnnouncementType;
export type Shipment = ShipmentType;
export type ShipmentLot = ShipmentLotType;
export type ShipmentPallet = ShipmentPalletType;
export type ShipmentPalletApprovalForm = ShipmentPalletApprovalFormType;
export type ShipmentPalletAllocation = ShipmentPalletAllocationType;
export type ShipmentPalletStatus = ShipmentPalletStatusType;
export type CupShipment = CupShipmentType;
export type Downtime = DowntimeType;
export type Role = RoleType;
export type MetricDefinition = MetricDefinitionType;
export type MoldLog = MoldLogType;
export type CupLog = CupLogType;
export type OrsLog = OrsLogType;
export type LeadcoreLog = LeadcoreLogType;
export type FmjPresLog = FmjPresLogType;
export type TirnakAcmaLog = TirnakAcmaLogType;
export type PartMapping = PartMappingType;
export type QuarantineItem = QuarantineItemType;
export type ChemicalLog = ChemicalLogType;
export type Task = TaskType;
export type GeneratedLot = GeneratedLotType;
export type Subscription = SubscriptionType;
export type MailingList = MailingListType;
export type GkkItem = GkkItemType;
export type GkkSupplier = GkkSupplierType;
export type GkkProduct = GkkProductType;
export type GkkType = GkkTypeType;
export type ReferenceSample = ReferenceSampleType;
export type CapsuleInventory = CapsuleInventoryType;
export type CapsuleInventoryLog = CapsuleInventoryLogType;
export type MachineLayout = MachineLayoutType;
export type FloorElement = FloorElementType;
export type AutomationFault = AutomationFaultType;



// Store context
type StoreState = {
  malfunctions: Malfunction[];
  downtimes: Downtime[];
  workOrders: WorkOrder[];
  productionEntries: ProductionEntry[];
  machines: Machine[];
  machineLayouts: MachineLayout[];
  floorElements: FloorElement[];
  users: User[];
  roles: Role[];
  departments: Department[];
  hats: Hat[];
  categories: Category[];
  announcements: Announcement[];
  shipments: Shipment[];
  cupShipments: CupShipment[];
  moldLogs: MoldLog[];
  cupLogs: CupLog[];
  orsLogs: OrsLog[];
  leadcoreLogs: FmjPresLog[];
  fmjPresLogs: FmjPresLog[];
  tirnakAcmaLogs: TirnakAcmaLog[];
  partMappings: PartMapping[];
  quarantineItems: QuarantineItem[];
  chemicalLogs: ChemicalLog[];
  tasks: Task[];
  taskTodoCount: number;
  taskInProgressCount: number;
  taskInReviewCount: number;
  generatedLots: GeneratedLot[];
  subscriptions: Subscription[];
  mailingLists: MailingList[];
  gkkItems: GkkItem[];
  gkkSuppliers: GkkSupplier[];
  gkkProducts: GkkProduct[];
  gkkTypes: GkkType[];
  referenceSamples: ReferenceSample[];
  capsuleInventory: CapsuleInventory[];
  capsuleInventoryLogs: CapsuleInventoryLog[];
  automationFaults: AutomationFault[];
  currentUser: User | null;
  loggedInUserEmail: string | null;
  isLoading: boolean;
  isFetchingProductionEntries: boolean;
  isFetchingShipments: boolean;
  isFetchingCupShipments: boolean;
  cupShipmentLoadError: string | null;
  historyReadErrors: Partial<Record<HistoryCollection, string>>;
  unreadAnnouncementsCount: number;
  pendingQcApprovalCount: number;
  pendingKfApprovalCount: number;
  pendingKkConditionalApprovalCount: number;
  pendingKfConditionalApprovalCount: number;
  dataLoaded: {
    machines: boolean;

    machineLayouts: boolean;
    floorElements: boolean;
    malfunctions: boolean;
    downtimes: boolean;
    workOrders: boolean;
    shipments: boolean;
    cupShipments: boolean;
    users: boolean;
    roles: boolean;
    departments: boolean;
    hats: boolean;
    categories: boolean;
    announcements: boolean;
    moldLogs: boolean;
    cupLogs: boolean;
    orsLogs: boolean;
    leadcoreLogs: boolean;
    fmjPresLogs: boolean;
    tirnakAcmaLogs: boolean;
    partMappings: boolean;
    quarantineItems: boolean;
    chemicalLogs: boolean;
    tasks: boolean;
    generatedLots: boolean;
    subscriptions: boolean;
    mailingLists: boolean;
    gkkItems: boolean;
    gkkSuppliers: boolean;
    gkkProducts: boolean;
    gkkTypes: boolean;
    referenceSamples: boolean;
    capsuleInventory: boolean;
    capsuleInventoryLogs: boolean;
    automationFaults: boolean;
  };
};

type StoreActions = {
  login: (email: string, password_DO_NOT_USE_IN_REAL_APP: string) => Promise<{ success: boolean; error?: string }>;
  loginWithId: (loginId: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  hasPermission: (permission: Permission) => boolean;
  // On-demand fetch actions
  fetchMachines: () => Promise<void>;
  fetchMachineLayouts: () => Promise<void>;
  fetchFloorElements: () => Promise<void>;
  fetchMalfunctions: () => Promise<any>;
  fetchDowntimes: () => Promise<any>;
  fetchWorkOrders: (dateRange?: DateRange, recordLimit?: number) => Promise<void>;
  fetchShipments: () => Promise<any>;
  fetchCupShipments: () => Promise<() => void>;
  fetchAndSetMalfunctions: (dateRange: DateRange | undefined, machineName?: string) => Promise<any>;
  fetchAndSetDowntimes: (dateRange: DateRange | undefined, machineName?: string) => Promise<any>;
  fetchAndSetShipments: (dateRange?: DateRange, recordLimit?: number, scope?: 'all' | 'active' | 'completed') => Promise<any>;
  fetchAndSetCupShipments: (dateRange: DateRange | undefined) => Promise<any>;
  fetchUsers: () => Promise<void>;
  fetchRoles: () => Promise<void>;
  fetchDepartments: () => Promise<void>;
  fetchHats: () => Promise<void>;
  fetchCategories: () => Promise<void>;
  fetchAnnouncements: () => Promise<void>;

  fetchMoldLogs: (date?: DateRange) => Promise<() => void>;
  fetchCupLogs: (date?: DateRange) => Promise<() => void>;
  fetchOrsLogs: (date?: DateRange) => Promise<() => void>;
  fetchLeadcoreLogs: (date?: DateRange) => Promise<() => void>;
  fetchFmjPresLogs: (date?: DateRange) => Promise<() => void>;
  fetchTirnakAcmaLogs: (date?: DateRange) => Promise<() => void>;
  fetchPartMappings: () => Promise<void>;
  fetchQuarantineItems: () => Promise<void>;
  fetchChemicalLogs: () => Promise<void>;
  fetchTasks: () => Promise<void>;
  fetchGeneratedLots: () => Promise<void>;
  fetchSubscriptions: () => Promise<void>;
  fetchMailingLists: () => Promise<void>;
  fetchAutomationFaults: () => Promise<void>;
  fetchAndSetProductionEntries: (filters: {
    date: DateRange | undefined;
    selectedCategory: string;
    selectedHat: string;
    selectedDepartment: string;
    selectedMachine: string;
    selectedWorkOrder: string;
  }) => Promise<ProductionEntry[] | undefined>;
  fetchRecentProductionEntries: (filters?: { category?: string; hat?: string; department?: string; machine?: string; limit?: number; days?: number; }) => Promise<void>;
  fetchProductionEntriesForMachine: (machineName: string, days: number) => Promise<ProductionEntry[]>;
  recalculateAllWorkOrderTotals: () => Promise<void>;
  updateMachineLayout: (layouts: MachineLayout[]) => Promise<void>;
  addFloorElement: (element: Omit<FloorElement, 'id'>) => Promise<void>;
  updateFloorElement: (id: string, updates: Partial<FloorElement>) => Promise<void>;
  deleteFloorElement: (id: string) => Promise<void>;
  addMalfunction: (newMalfunctionData: Omit<Malfunction, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => Promise<void>;
  updateMalfunction: (id: string, updates: Partial<Omit<Malfunction, 'id' | 'reporter' | 'openDate' | 'closeDate' | 'status'>>) => Promise<void>;
  updateMalfunctionStatus: (id: string, status: 'Açık' | 'Kapalı') => Promise<void>;
  deleteMalfunction: (malfunctionId: string) => Promise<void>;
  addDowntime: (newDowntimeData: Omit<Downtime, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => Promise<void>;
  updateDowntime: (id: string, updates: Partial<Omit<Downtime, 'id' | 'reporter' | 'openDate' | 'closeDate' | 'status'>>) => Promise<void>;
  updateDowntimeStatus: (id: string, status: 'Açık' | 'Kapalı') => Promise<void>;
  deleteDowntime: (downtimeId: string) => Promise<void>;
  addWorkOrder: (newOrderData: Partial<WorkOrder>) => Promise<void>;
  updateWorkOrder: (orderId: string, updates: Partial<WorkOrder>) => Promise<void>;
  updateWorkOrderStatus: (orderId: string, status: WorkOrder['status'], closeNotes?: string) => Promise<void>;
  deleteWorkOrder: (orderId: string) => Promise<{ success: boolean; error?: string }>;
  addProductionEntry: (newEntryData: Omit<ProductionEntry, 'id' | 'timestamp' | 'queryTimestamp' | 'operator' | 'department' | 'hat' | 'category'> & { entryDateString?: string; entryQueryTimestamp?: string; submissionId?: string; fillingLineRecord?: FillingLineWrite; photoImport?:PhotoImportMetadata }) => Promise<void>;
  updateProductionEntry: (entryId: string, updatedData: Partial<Omit<ProductionEntry, 'id' | 'operator'>>, fillingLineRecord?: FillingLineWrite) => Promise<void>;
  deleteProductionEntry: (entryId: string) => Promise<void>;
  addMachine: (newMachineData: Omit<Machine, 'id' | 'status'>) => Promise<void>;
  updateMachine: (machineId: string, updates: Partial<Omit<Machine, 'id' | 'name'>>) => Promise<void>;
  updateMachineOrder: (machines: Machine[]) => Promise<void>;
  deleteMachine: (machineId: string) => Promise<{ success: boolean; error?: string }>;
  copyMachine: (originalMachineId: string, newMachineName: string) => Promise<{ success: boolean; error?: string }>;
  addUser: (newUserData: Omit<User, 'id' | 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines' | 'reportConfigs'> & { password_DO_NOT_USE_IN_REAL_APP: string}) => Promise<{ success: boolean; error?: string }>;
  updateUser: (uid: string, updatedData: Partial<Pick<User, 'name' | 'role' | 'avatar' | 'loginId'>>) => Promise<void>;
  updateUserReportConfig: (config: User['reportConfigs']) => Promise<void>;
  saveDashboardShortcuts: (slots: string[]) => Promise<void>;
  deleteUser: (uid: string) => Promise<{ success: boolean; error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
  updateUserMachineAuth: (userId: string, assignedMachines: string[]) => Promise<void>;
  updateUserCustomPermissions: (userId: string, customPermissions: Partial<Record<Permission, boolean>>) => Promise<void>;
  addRole: (roleName: string) => Promise<{ success: boolean, error?: string }>;
  deleteRole: (roleId: string) => Promise<{ success: boolean, error?: string }>;
  updateRolePermissions: (roleId: string, permissions: Role['permissions']) => Promise<void>;
  updateRoleOrder: (roles: Role[]) => Promise<void>;
  updateRoleColor: (roleId: string, color: string) => Promise<void>;
  addCategory: (newCategoryData: Omit<Category, 'id'>) => Promise<void>;
  updateCategory: (categoryId: string, updates: Partial<Category>) => Promise<void>;
  updateCategoryOrder: (categories: Category[]) => Promise<void>;
  deleteCategory: (categoryId: string) => Promise<{ success: boolean; error?: string }>;
  addHat: (newHatData: Omit<Hat, 'id'>) => Promise<void>;
  updateHat: (hatId: string, updates: Partial<Hat>) => Promise<void>;
  updateHatOrder: (hats: Hat[]) => Promise<void>;
  deleteHat: (hatId: string) => Promise<{ success: boolean; error?: string }>;
  addDepartment: (newDepartmentData: Omit<Department, 'id'>) => Promise<void>;
  updateDepartment: (departmentId: string, updates: Partial<Department>) => Promise<void>;
  updateDepartmentOrder: (departments: Department[]) => Promise<void>;
  deleteDepartment: (departmentId: string) => Promise<{ success: boolean; error?: string }>;
  addAnnouncement: (text: string) => Promise<void>;
  deleteAnnouncement: (announcementId: string) => Promise<void>;
  markAnnouncementsAsRead: () => void;
  addShipment: (newShipmentData: Omit<Shipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp' | 'status' | 'qcTechnicianName' | 'qcTechnicianEmail' | 'qcTimestamp' | 'qcNotes' | 'capsuleFactoryApproverName' | 'capsuleFactoryApproverEmail' | 'capsuleFactoryApprovalTimestamp'>) => Promise<string>;
  reviewShipment: (shipmentId: string, decision: Shipment['status'], notes: string) => Promise<void>;
  updateShipment: (shipmentId: string, updates: Partial<Omit<Shipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp'>>) => Promise<void>;
  deleteShipment: (shipmentId: string) => Promise<void>;
  initializeShipmentPalletPlan: (shipmentId: string) => Promise<void>;
  addShipmentLot: (shipmentId: string, data: Pick<ShipmentLot, 'lotNumber' | 'productName' | 'quantity' | 'witnessSampleCount' | 'notes'>) => Promise<void>;
  updateShipmentLot: (shipmentId: string, lotId: string, data: Pick<ShipmentLot, 'lotNumber' | 'productName' | 'quantity' | 'witnessSampleCount' | 'notes'>) => Promise<void>;
  deleteShipmentLot: (shipmentId: string, lotId: string) => Promise<void>;
  addShipmentPallet: (shipmentId: string) => Promise<void>;
  deleteShipmentPallet: (shipmentId: string, palletId: string) => Promise<void>;
  updateShipmentPallet: (shipmentId: string, palletId: string, updates: Partial<Pick<ShipmentPallet, 'witnessSampleCount' | 'witnessSamplesByLot' | 'witnessSamplesCollectedByLot' | 'notes' | 'approvalForm'>>) => Promise<void>;
  updateShipmentPalletStatus: (shipmentId: string, palletId: string | readonly ShipmentExitTarget[], status: ShipmentPalletStatus, notes?: string) => Promise<void>;
  revertShipmentPalletStatus: (shipmentId: string, palletId: string, reason: string) => Promise<void>;
  allocateShipmentBoxes: (shipmentId: string, palletId: string, lotId: string, boxCount: number, quantityPerBox: number) => Promise<void>;
  saveShipmentPalletBoxes: (shipmentId: string, palletId: string, input: PalletBoxesInput) => Promise<void>;
  saveShipmentMixedBox: (shipmentId: string, palletId: string, input: MixedBoxInput) => Promise<void>;
  removeShipmentBoxes: (shipmentId: string, palletId: string, lotId: string, boxCount: number) => Promise<void>;
  transferShipmentBoxes: (shipmentId: string, fromPalletId: string, toPalletId: string, lotId: string, boxCount: number) => Promise<void>;
  addCupShipment: (newShipmentData: Partial<Omit<CupShipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp'>>) => Promise<void>;
  addAutomationFault: (newFaultData: Omit<AutomationFault, 'id' | 'faultId' | 'createdAt'>) => Promise<void>;
  updateAutomationFault: (id: string, updates: Partial<AutomationFault>) => Promise<void>;
  deleteAutomationFault: (id: string) => Promise<void>;
  reviewCupShipment: (shipmentId: string, decision: 'Onaylandı' | 'Reddet' | 'Beklemede', notes: string, source?: 'manual' | 'qr', expectedStatus?: CupShipment['status']) => Promise<void>;
  ensureCupShipmentQr: (shipmentId: string) => Promise<string>;
  updateCupShipment: (shipmentId: string, updates: Partial<CupShipment>) => Promise<void>;
  deleteCupShipment: (shipmentId: string) => Promise<void>;
  revertCupShipmentStatus: (shipmentId: string) => Promise<void>;
  addMoldLog: (newLogData: Partial<Omit<MoldLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateMoldLog: (logId: string, updates: Partial<Omit<MoldLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  deleteMoldLog: (logId: string) => Promise<void>;
  addCupLog: (newLogData: Partial<Omit<CupLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateCupLog: (logId: string, updates: Partial<Omit<CupLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  deleteCupLog: (logId: string) => Promise<void>;
  addOrsLog: (newLogData: Partial<Omit<OrsLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateOrsLog: (logId: string, updates: Partial<Omit<OrsLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  deleteOrsLog: (logId: string) => Promise<void>;
  addLeadcoreLog: (newLogData: Partial<Omit<LeadcoreLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateLeadcoreLog: (logId: string, updates: Partial<Omit<LeadcoreLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  deleteLeadcoreLog: (logId: string) => Promise<void>;
  addFmjPresLog: (newLogData: Partial<Omit<FmjPresLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateFmjPresLog: (logId: string, updates: Partial<Omit<FmjPresLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  deleteFmjPresLog: (logId: string) => Promise<void>;
  addTirnakAcmaLog: (newLogData: Partial<Omit<TirnakAcmaLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateTirnakAcmaLog: (logId: string, updates: Partial<Omit<TirnakAcmaLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  deleteTirnakAcmaLog: (logId: string) => Promise<void>;
  addPartMapping: (newPartData: Omit<PartMapping, 'id'>) => Promise<void>;
  updatePartMapping: (partId: string, updates: Omit<PartMapping, 'id'>) => Promise<void>;
  deletePartMapping: (partId: string) => Promise<void>;
  addQuarantineItem: (newItemData: Omit<QuarantineItem, 'id' | 'entryDate' | 'status' | 'enteredBy'>) => Promise<void>;
  updateQuarantineItem: (itemId: string, updates: Partial<Omit<QuarantineItem, 'id' | 'status' | 'enteredBy'>>) => Promise<void>;
  requestQuarantineRelease: (itemId: string, request: Pick<QuarantineReleaseRequest, 'quantity' | 'reason' | 'qualityControlExplanation' | 'qualityControllerName' | 'qualityControllerRole'>) => Promise<void>;
  reviewQuarantineRelease: (itemId: string, decision: 'approved' | 'rejected', note?: string) => Promise<void>;
  reviewQuarantineGeneralManager: (itemId: string, expectedRequestDate: string, decision: 'approved' | 'rejected', note: string) => Promise<void>;
  completeQuarantineRelease: (itemId: string) => Promise<void>;
  removeQuarantineReleaseApproval: (itemId: string, expectedVersion: string) => Promise<void>;
  deleteQuarantineItem: (itemId: string) => Promise<void>;
  manageQuarantineHistory: (itemId: string, entryId: string, change: QuarantineHistoryChange) => Promise<QuarantineHistoryEntry[]>;
  addQuarantineAttachment: (itemId: string, attachment: QuarantineAttachment) => Promise<void>;
  removeQuarantineAttachment: (itemId: string, attachmentId: string) => Promise<void>;
  addChemicalLog: (newItemData: Omit<ChemicalLog, 'id' | 'timestamp' | 'userName'>, operationId?: string) => Promise<void>;
  updateChemicalLog: (logId: string, updates: Partial<Omit<ChemicalLog, 'id' | 'timestamp' | 'userName'>>, expected?: ChemicalLog, operationId?: string) => Promise<void>;
  deleteChemicalLog: (logId: string, expected?: ChemicalLog, operationId?: string) => Promise<void>;
  addTask: (newTaskData: Omit<Task, 'id' | 'createdAt' | 'creatorId' | 'creatorName' | 'assigneeNames' | 'assigneeAvatars' | 'comments'> & { initialPoll?: InitialTaskPoll }) => Promise<void>;
  updateTaskStatus: (taskId: string, newStatus: Task['status']) => Promise<void>;
  saveTaskAssigneeGroups: (groups: NonNullable<User['taskAssigneeGroups']>) => Promise<void>;
  saveNotificationPreferences: (preferences: NotificationPreferences) => Promise<void>;
  updateTask: (taskId: string, data: Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'dueDate' | 'assigneeIds'> & { attachments?: Task['attachments'] }) => Promise<void>;
  addComment: (taskId: string, commentText: string, submission?: TaskCommentSubmission) => Promise<void>;
  updateTaskChecklist: (taskId: string, change: TaskChecklistChange) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  addGeneratedLot: (lotNumber: string) => Promise<void>;
  deleteGeneratedLot: (lotId: string) => Promise<void>;
  addSubscription: (subscriptionData: Omit<Subscription, 'id' | 'status'>) => Promise<void>;
  updateSubscription: (subscriptionId: string, updates: Partial<Subscription>) => Promise<void>;
  deleteSubscription: (subscriptionId: string) => Promise<void>;
  addMailingList: (data: Omit<MailingList, 'id'>) => Promise<void>;
  updateMailingList: (id: string, data: { name: string; emails: string[] }) => Promise<void>;
  deleteMailingList: (id: string) => Promise<{ success: boolean; error?: string }>;
  fetchGkkItems: () => Promise<void>;
  fetchGkkSuppliers: () => Promise<void>;
  fetchGkkProducts: () => Promise<void>;
  fetchGkkTypes: () => Promise<void>;
  addGkkItem: (data: Omit<GkkItem, 'id' | 'createdAt' | 'createdBy'>) => Promise<void>;
  updateGkkItem: (id: string, data: Partial<Omit<GkkItem, 'id' | 'createdAt' | 'createdBy'>>) => Promise<void>;
  deleteGkkItem: (id: string) => Promise<void>;
  addGkkSupplier: (data: Omit<GkkSupplier, 'id'>) => Promise<void>;
  updateGkkSupplier: (id: string, data: Omit<GkkSupplier, 'id'>) => Promise<void>;
  deleteGkkSupplier: (id: string) => Promise<void>;
  addGkkProduct: (data: Omit<GkkProduct, 'id'>) => Promise<void>;
  updateGkkProduct: (id: string, data: Partial<Omit<GkkProduct, 'id'>>) => Promise<void>;
  deleteGkkProduct: (id: string) => Promise<void>;
  addGkkType: (data: Omit<GkkType, 'id'>) => Promise<void>;
  updateGkkType: (id: string, data: Omit<GkkType, 'id'>) => Promise<void>;
  deleteGkkType: (id: string) => Promise<void>;
  getNextGkkLotSequence: (productName: string, year: string) => Promise<number>;
  fetchReferenceSamples: () => Promise<void>;
  addReferenceSample: (data: Omit<ReferenceSample, 'id' | 'createdAt' | 'createdBy' | 'date'>) => Promise<void>;
  updateReferenceSample: (id: string, data: Partial<Omit<ReferenceSample, 'id' | 'createdAt' | 'createdBy'>>) => Promise<void>;
  deleteReferenceSample: (id: string) => Promise<void>;
  fetchCapsuleInventory: () => Promise<void>;
  fetchCapsuleInventoryLogs: () => Promise<void>;
  updateCapsuleInventory: (id: string, quantity: number) => Promise<void>;
  withdrawFromCapsuleInventory: (id: string, quantity: number, description: string) => Promise<void>;
};

const StoreContext = React.createContext<(StoreState & StoreActions) | null>(null);

export function useStore() {
  const context = React.useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
}

const _recalculateMachineStatuses = (machines: Machine[], malfunctions: Malfunction[], downtimes: Downtime[]): Machine[] => {
    const malfunctioningMachineNames = new Set(
        malfunctions.filter(m => m.status === 'Açık').map(m => m.machine)
    );
    const downtimeMachineNames = new Set(
        downtimes.filter(d => d.status === 'Açık').map(d => d.machine)
    );

    return machines.map(m => {
        const isDown = malfunctioningMachineNames.has(m.name) || downtimeMachineNames.has(m.name);
        return {
            ...m,
            status: isDown ? "Bakımda" : "Aktif",
        };
    });
};

const calculateDepartmentCapacities = (
    hatName: string,
    allMachines: Machine[],
    allDepartments: Department[],
    openMalfunctions: Malfunction[],
    openDowntimes: Downtime[]
): Record<string, number> => {
    const capacities: Record<string, number> = {};
    const deptsInHat = allDepartments.filter(d => d.hat === hatName);
    const openMalfunctionMachineNames = new Set(openMalfunctions.map(m => m.machine));
    const openDowntimeMachineNames = new Set(openDowntimes.map(d => d.machine));

    deptsInHat.forEach(dept => {
        const machinesInDept = allMachines.filter(m => m.department === dept.name);
        
        // Filter for machines that are NOT in malfunctions AND NOT in downtimes
        const activeMachinesInDept = machinesInDept.filter(m => 
            !openMalfunctionMachineNames.has(m.name) && !openDowntimeMachineNames.has(m.name)
        );

        if (machinesInDept.length > 0 && activeMachinesInDept.length === 0) {
            capacities[dept.name] = -1; // All machines are down
        } else {
            // Calculate capacity based ONLY on active machines
            const deptCapacity = activeMachinesInDept.reduce((sum, m) => sum + (m.hourlyCapacity || 0), 0);
            capacities[dept.name] = deptCapacity;
        }
    });

    return capacities;
};


const calculateEstimatedRemainingTime = (workOrder: WorkOrder, machines: Machine[]): string => {
    if (!workOrder.departmentHourlyCapacities) {
        return 'Hesaplanamıyor';
    }

    let maxHours = 0;
    let selectedDeptHours = 16;
    const depts = (workOrder.activeDepartments || Object.keys(workOrder.departmentHourlyCapacities));

    if (depts.length === 0) {
        return 'Hesaplanamıyor';
    }

    for (const deptName of depts) {
        const produced = (workOrder.producedByDepartment?.[deptName] || 0) + (workOrder.salvagedByDepartment?.[deptName] || 0) + (workOrder.tertiarySalvagedByDepartment?.[deptName] || 0);
        
        if (produced < workOrder.target) {
            const capacity = workOrder.departmentHourlyCapacities[deptName];
            if (capacity === -1) {
                return 'Makineler arızalı';
            }
            if (capacity > 0) {
                const remaining = workOrder.target - produced;
                const hours = remaining / capacity;
                if (hours > maxHours) {
                    maxHours = hours;
                    const deptMachines = machines.filter(m => m.department === deptName);
                    selectedDeptHours = deptMachines.find(m => m.workingHoursPerDay)?.workingHoursPerDay || 16;
                }
            }
        }
    }
    
    if (maxHours <= 0) {
        return 'Tamamlandı';
    }

    const totalDays = Math.floor(maxHours / selectedDeptHours);
    const remainingHours = Math.round(maxHours % selectedDeptHours);

    let result = '';
    if (totalDays > 0) {
        result += `${totalDays} gün `;
    }
    if (remainingHours > 0) {
        result += `${remainingHours} saat`;
    }
    
    return result.trim() || 'Hesaplanıyor...';
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const historyReadersRef = React.useRef(new Map<HistoryCollection, ReturnType<typeof createScopedReader<ReturnType<typeof dateReadBounds>, HistoryRow[]>>>());
  const workOrderReaderRef = React.useRef<ReturnType<typeof createScopedReader<QueryConstraint[], WorkOrder[]>> | null>(null);
  const productionReadsRef = React.useRef(createReadCoalescer<ProductionEntry[]>());
  const productionReadVersionRef = React.useRef(0);
  const cupBadgeReaderRef = React.useRef<ReturnType<typeof createCupShipmentBadgeReader> | null>(null);
  const cupListRequestRef = React.useRef<{ version: number; unsubscribe?: () => void }>({ version: 0 });
  const lastFiltersRef = React.useRef<{ category?: string; hat?: string; department?: string; machine?: string; limit?: number; days?: number }>({});
  const [state, setState] = React.useState<StoreState>({
    malfunctions: [],
    downtimes: [],
    workOrders: [],
    productionEntries: [],
    machines: [],

    machineLayouts: [],
    floorElements: [],
    users: [],
    roles: [],
    departments: [],
    hats: [],
    categories: [],
    announcements: [],
    shipments: [],
    cupShipments: [],
    moldLogs: [],
    cupLogs: [],
    orsLogs: [],
    leadcoreLogs: [],
    fmjPresLogs: [],
    tirnakAcmaLogs: [],
    partMappings: [],
    quarantineItems: [],
    chemicalLogs: [],
    tasks: [],
    taskTodoCount: 0,
    taskInProgressCount: 0,
    taskInReviewCount: 0,
    generatedLots: [],
    subscriptions: [],
    mailingLists: [],
    gkkItems: [],
    gkkSuppliers: [],
    gkkProducts: [],
    gkkTypes: [],
    referenceSamples: [],
    capsuleInventory: [],
    capsuleInventoryLogs: [],
    automationFaults: [],
    currentUser: null,
    loggedInUserEmail: null,
    isLoading: true,
    isFetchingProductionEntries: false,
    isFetchingShipments: false,
    isFetchingCupShipments: false,
    cupShipmentLoadError: null,
    historyReadErrors: {},
    unreadAnnouncementsCount: 0,
    pendingQcApprovalCount: 0,
    pendingKfApprovalCount: 0,
    pendingKkConditionalApprovalCount: 0,
    pendingKfConditionalApprovalCount: 0,
    dataLoaded: {
      machines: false,

      machineLayouts: false,
      floorElements: false,
      malfunctions: false,
      downtimes: false,
      workOrders: false,
      shipments: false,
      cupShipments: false,
      users: false,
      roles: false,
      departments: false,
      hats: false,
      categories: false,
      announcements: false,
      moldLogs: false,
      cupLogs: false,
      orsLogs: false,
      leadcoreLogs: false,
      fmjPresLogs: false,
      tirnakAcmaLogs: false,
      partMappings: false,
      quarantineItems: false,
      chemicalLogs: false,
      tasks: false,
      generatedLots: false,
      subscriptions: false,
      mailingLists: false,
      gkkItems: false,
      gkkSuppliers: false,
      gkkProducts: false,
      gkkTypes: false,
      referenceSamples: false,
      capsuleInventory: false,
      capsuleInventoryLogs: false,
      automationFaults: false,
    },
  });
  
  const calculateUnreadAnnouncements = React.useCallback((announcementsToCount: Announcement[], user: User | null) => {
    if (!user) return 0;
    const lastReadTimestamp = user.lastReadAnnouncementsTimestamp ? new Date(user.lastReadAnnouncementsTimestamp).getTime() : 0;
    return announcementsToCount.filter(a => new Date(a.timestamp).getTime() > lastReadTimestamp).length;
  }, []);

  const calculatePendingCupShipments = React.useCallback((shipmentsToCount: CupShipment[]) => {
      const qcCount = shipmentsToCount.filter(s => s.status === 'Onay Bekliyor' || s.status === 'Beklemede').length;
      const kkConditionalCount = shipmentsToCount.filter(s => s.status === 'Şartlı Kabul Bekliyor (KK)').length;
      const kfCount = shipmentsToCount.filter(s => s.status === 'Kapsül Fabrikası Onayı Bekliyor').length;
      const kfConditionalCount = shipmentsToCount.filter(s => s.status === 'Şartlı Kabul Bekliyor (KF)').length;
      
      return { qcCount, kkConditionalCount, kfCount, kfConditionalCount };
  }, []);

  React.useEffect(() => {
    const timeoutId = setTimeout(() => {
      setState(prevState => {
        if (prevState.isLoading) {
          console.warn("Auth state change/initial data loading timed out. Forcing isLoading to false.");
          return { ...prevState, isLoading: false };
        }
        return prevState;
      });
    }, 15000); // 15 second fail-safe

    const unsubscribe = onAuthStateChanged(auth, async (authUser) => {
      setState(prevState => ({ ...prevState, isLoading: true }));
      try {
        if (authUser) {
          // Trigger initial data setup in the background, don't block login
          setupInitialDataIfNeeded().catch(err => console.error("Initial data setup failed:", err));
          
          const userProfile = await getUserProfile(authUser.uid);

          if (!userProfile) {
             console.warn(`User with UID ${authUser.uid} exists in Firebase Auth but not in Firestore. They will not be able to log in.`);
             await signOut(auth);
             setState(prevState => ({ ...prevState, currentUser: null, loggedInUserEmail: null, isLoading: false }));
             return;
          }

          const ADMIN_EMAIL = 'fikret.imurge@medefence.net';
          if (userProfile.email === ADMIN_EMAIL && userProfile.role !== 'Admin') {
              await updateDoc(doc(db, 'users', authUser.uid), { role: 'Admin' });
              userProfile.role = 'Admin';
          }
          
          const newLoginTime = new Date().toLocaleString('tr-TR');
          userProfile.lastLogin = newLoginTime;
          void updateDoc(doc(db, "users", authUser.uid), { lastLogin: newLoginTime }).catch(() => {});

          // Login only needs the current user's role. The full users/roles
          // collections are loaded by the layout after the first paint.
          let currentRole: Role | null = null;
          if (userProfile.role !== 'Admin') {
            const roleSnapshot = await getDoc(doc(db, 'roles', userProfile.role));
            if (roleSnapshot.exists()) {
              const roleData = roleSnapshot.data();
              const sortOrder = Number(roleData.sortOrder);
              currentRole = {
                id: roleSnapshot.id,
                ...roleData,
                sortOrder: Number.isFinite(sortOrder) ? sortOrder : 999,
              } as Role;
            }
          }
          
          setState(prevState => ({
            ...prevState,
            currentUser: userProfile,
            loggedInUserEmail: authUser.email,
            roles: currentRole ? [currentRole] : [],
            users: [],
            isLoading: false,
            dataLoaded: {
              ...prevState.dataLoaded,
              // Keep these collections eligible for their realtime listeners.
              // The initial snapshot is useful for first render, but marking
              // them loaded here prevented the permissions page from ever
              // subscribing to later role/user changes.
              users: false,
              roles: false,
            }
          }));

        } else {
          // User is logged out, reset the state completely
          setState(prev => ({
            ...prev,
            currentUser: null,
            loggedInUserEmail: null,
            isLoading: false,
          }));
        }
      } catch (error) {
        console.error("Critical error during authentication state change:", error);
      } finally {
        clearTimeout(timeoutId);
        setState(prevState => ({
            ...prevState,
            isLoading: false,
        }));
      }
    });

    return () => {
      unsubscribe();
      clearTimeout(timeoutId);
    };

    
  }, [calculatePendingCupShipments]);

  const login = React.useCallback(async (email: string, password_DO_NOT_USE_IN_REAL_APP: string) => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password_DO_NOT_USE_IN_REAL_APP);
      return { success: true };
    } catch (error: any) {
        console.error("Firebase login error:", error.code);
        let message = "Giriş sırasında bir hata oluştu.";
        if (error.code === 'auth/invalid-credential' || error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password') {
            message = "Geçersiz e-posta veya şifre.";
        }
        return { success: false, error: message };
    }
  }, []);
  
  const loginWithId = React.useCallback(async (loginId: string) => {
    try {
      const q = query(collection(db, "users"), where("loginId", "==", loginId.trim()), limit(1));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        return { success: false, error: "Bu ID'ye sahip kullanıcı bulunamadı." };
      }

      const userDoc = querySnapshot.docs[0];
      const userProfile = { id: userDoc.id, ...userDoc.data() } as User;

      let currentRole: Role | null = null;
      if (userProfile.role !== 'Admin') {
        const roleSnapshot = await getDoc(doc(db, 'roles', userProfile.role));
        if (roleSnapshot.exists()) {
          currentRole = { id: roleSnapshot.id, ...roleSnapshot.data() } as Role;
        }
      }

      // Manually set the user as logged in
      setState(prev => ({
        ...prev,
        currentUser: userProfile,
        loggedInUserEmail: userProfile.email,
        roles: currentRole ? [currentRole] : [],
        isLoading: false,
      }));

      // Update last login time asynchronously
      const newLoginTime = new Date().toLocaleString('tr-TR');
      await updateDoc(doc(db, "users", userProfile.id), { lastLogin: newLoginTime });

      return { success: true };

    } catch (error: any) {
        console.error("ID login error:", error);
        if (error.code === 'permission-denied') {
             return { success: false, error: "Veritabanı erişim yetkiniz bulunmuyor. Lütfen yöneticinize başvurun." };
        }
        return { success: false, error: "ID ile giriş sırasında bir hata oluştu." };
    }
  }, []);

  const logout = React.useCallback(async () => {
    // This handles both Firebase Auth and manual (ID) login sessions
    if (auth.currentUser) {
        await signOut(auth);
    } else {
        setState(prev => ({
            ...prev,
            currentUser: null,
            loggedInUserEmail: null,
        }));
    }
  }, []);

  const hasPermission = React.useCallback((permission: Permission) => {
    const { currentUser, roles } = state;
    if (!currentUser) return false;
    
    if (currentUser.role === 'Admin') {
        return true;
    }
    if (permission in taskPermissionDefaults) {
      const role = roles.find(item => item.id === currentUser.role);
      return normalizeTaskPermissions({ ...role?.permissions, ...currentUser.customPermissions })[permission] === true;
    }
    // 1. Check for personal user custom permissions override first
    if (currentUser.customPermissions && currentUser.customPermissions[permission] !== undefined) {
        return currentUser.customPermissions[permission] === true;
    }
    
    if (roles.length === 0) {
        return false;
    }

    const userRole = roles.find(r => r.id === currentUser.role);

    if (!userRole) {
      return false;
    }

    if (permission in incomingQualityLegacy) return normalizeIncomingQualityPermissions({ ...(userRole.permissions || {}), ...(currentUser.customPermissions || {}) })[permission] === true;
    return (userRole.permissions || {})[permission] === true;
  }, [state.currentUser, state.roles]);

  // Sevkiyatın eski tek parça yetkisi mevcut rollerde korunur. Yeni ayrıntılı
  // bir izin açıkça tanımlanmışsa, o izin legacy yetkinin önüne geçer.
  const hasShipmentPermission = React.useCallback((permission: Permission) => {
    if (hasPermission(permission)) return true;
    const currentUser = state.currentUser;
    if (!currentUser) return false;
    if (currentUser.customPermissions?.[permission] !== undefined) return false;
    const role = state.roles.find(item => item.id === currentUser.role);
    if (role?.permissions && Object.prototype.hasOwnProperty.call(role.permissions, permission)) return false;
    return hasPermission('manage_shipments');
  }, [hasPermission, state.currentUser, state.roles]);

  const fetchMachines = React.useCallback(async () => {
    if (state.dataLoaded.machines) return;
    const q = query(collection(db, 'machines'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
        const loadedMachines = snapshot.docs.map(doc => withMetricIds(ensureMachineMetricContract({ id: doc.id, ...doc.data() } as Machine)));
        setState(prev => {
            if (_.isEqual(prev.machines, loadedMachines)) {
                if (prev.dataLoaded.machines) return prev;
                return {
                    ...prev,
                    dataLoaded: { ...prev.dataLoaded, machines: true },
                };
            }
            const finalMachines = _recalculateMachineStatuses(loadedMachines, prev.malfunctions, prev.downtimes);
            return {
                ...prev,
                machines: finalMachines,
                dataLoaded: { ...prev.dataLoaded, machines: true },
            };
        });
      },
      (error) => {
          console.error("Firestore Error (machines):", error);
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'machines',
              operation: 'list',
          }));
          setState(prev => ({ ...prev, dataLoaded: { ...prev.dataLoaded, machines: true } }));
      }
    );
    // No return here to match Promise<void> interface
  }, [state.dataLoaded.machines]);

  const fetchMachineLayouts = React.useCallback(async () => {
    if (state.dataLoaded.machineLayouts) return;
    const q = query(collection(db, 'machineLayouts'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loadedLayouts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as MachineLayout));
      setState(prev => ({
        ...prev,
        machineLayouts: loadedLayouts,
        dataLoaded: { ...prev.dataLoaded, machineLayouts: true },
      }));
    });
  }, [state.dataLoaded.machineLayouts]);

  const fetchFloorElements = React.useCallback(async () => {
    if (state.dataLoaded.floorElements) return;
    const q = query(collection(db, 'floorElements'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FloorElement));
      setState(prev => ({
        ...prev,
        floorElements: loaded,
        dataLoaded: { ...prev.dataLoaded, floorElements: true },
      }));
    });
    
  }, [state.dataLoaded.floorElements]);

  const addFloorElement = React.useCallback(async (element: Omit<FloorElement, 'id'>) => {
    await addItem('floorElements', element);
  }, []);

  const updateFloorElement = React.useCallback(async (id: string, updates: Partial<FloorElement>) => {
    await updateItem('floorElements', id, updates);
  }, []);

  const deleteFloorElement = React.useCallback(async (id: string) => {
    await deleteItem('floorElements', id);
  }, []);

  const updateMachineLayout = React.useCallback(async (layouts: MachineLayout[]) => {
    const batch = writeBatch(db);
    layouts.forEach(layout => {
      const layoutRef = doc(db, 'machineLayouts', layout.id);
      batch.set(layoutRef, layout);
    });
    await batch.commit();
  }, []);


  const fetchMalfunctions = React.useCallback(async () => {
    if (state.dataLoaded.malfunctions) return;
    // Performant global fetch: Only fetch 'Açık' malfunctions for machine status tracking
    const q = query(collection(db, 'malfunctions'), where('status', '==', 'Açık'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
        const loadedMalfunctions = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Malfunction));
        setState(prev => {
            // Merge with existing malfunctions if any (from on-demand history fetches)
            // But for global state, we primarily care about active ones
            const otherMalfunctions = prev.malfunctions.filter(m => m.status !== 'Açık');
            const allMalfunctions = [...loadedMalfunctions, ...otherMalfunctions];
            const uniqueMalfunctions = Array.from(new Map(allMalfunctions.map(m => [m.id, m])).values());

            if (_.isEqual(prev.malfunctions, uniqueMalfunctions)) {
                if (prev.dataLoaded.malfunctions) return prev;
                return {
                    ...prev,
                    dataLoaded: { ...prev.dataLoaded, malfunctions: true },
                };
            }
            
            const finalMachines = _recalculateMachineStatuses(prev.machines, uniqueMalfunctions, prev.downtimes);
            return {
                ...prev,
                malfunctions: uniqueMalfunctions,
                machines: finalMachines,
                dataLoaded: { ...prev.dataLoaded, malfunctions: true },
            };
        });
      },
      (error) => {
          console.error("Firestore Error (malfunctions):", error);
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'malfunctions',
              operation: 'list',
          }));
          setState(prev => ({ ...prev, dataLoaded: { ...prev.dataLoaded, malfunctions: true } }));
      }
    );
    
    return unsubscribe;
  }, [state.dataLoaded.malfunctions]);

  const fetchAndSetMalfunctions = React.useCallback(async (dateRange?: DateRange, machine?: string) => {
    setState(prev => ({ ...prev, isFetchingMalfunctions: true }));
    try {
        let constraints: QueryConstraint[] = [orderBy('openDate', 'desc')];
        
        // Note: Firestore doesn't support complex string date filtering well without specific indexing.
        // We'll fetch the last 100 items by default or filter by machine if provided.
        if (machine && machine !== 'all') {
            constraints.push(where('machine', '==', machine));
        }

        // Limitation: Since our dates are strings "DD.MM.YYYY", we can't easily query range on server.
        // We'll fetch a reasonable limit and filter client-side, or use a better strategy.
        // For now, let's fetch more items if a date range is requested.
        constraints.push(limit(dateRange ? 1000 : 300));

        const q = query(collection(db, 'malfunctions'), ...constraints);
        const unsubscribe = onSnapshot(q, 
          (snapshot) => {
            const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Malfunction));
            setState(prev => {
                const combined = [...prev.malfunctions, ...loaded];
                const unique = Array.from(new Map(combined.map(m => [m.id, m])).values());
                return {
                    ...prev,
                    malfunctions: unique,
                    isFetchingMalfunctions: false,
                    dataLoaded: { ...prev.dataLoaded, malfunctions: true }
                };
            });
          },
          (error) => {
              console.error("Firestore Error (fetchAndSetMalfunctions):", error);
              setState(prev => ({ 
                ...prev, 
                isFetchingMalfunctions: false,
                dataLoaded: { ...prev.dataLoaded, malfunctions: true }
              }));
          }
        );
        return unsubscribe;
    } catch (error) {
        console.error("Error setting up malfunctions snapshot:", error);
        setState(prev => ({ ...prev, isFetchingMalfunctions: false, dataLoaded: { ...prev.dataLoaded, malfunctions: true } }));
    }
  }, []);
  
  const fetchDowntimes = React.useCallback(async () => {
    if (state.dataLoaded.downtimes) return;
    // Performant global fetch: Only fetch 'Açık' downtimes
    const q = query(collection(db, 'downtimes'), where('status', '==', 'Açık'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
       const loadedDowntimes = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Downtime));
       setState(prev => {
          const otherDowntimes = prev.downtimes.filter(d => d.status !== 'Açık');
          const allDowntimes = [...loadedDowntimes, ...otherDowntimes];
          const uniqueDowntimes = Array.from(new Map(allDowntimes.map(d => [d.id, d])).values());

          if (_.isEqual(prev.downtimes, uniqueDowntimes)) {
              if (prev.dataLoaded.downtimes) return prev;
              return {
                  ...prev,
                  dataLoaded: { ...prev.dataLoaded, downtimes: true },
              };
          }
          const finalMachines = _recalculateMachineStatuses(prev.machines, prev.malfunctions, uniqueDowntimes);
          return {
              ...prev,
              downtimes: uniqueDowntimes,
              machines: finalMachines,
              dataLoaded: { ...prev.dataLoaded, downtimes: true },
          };
      });
    },
      (error) => {
          console.error("Firestore Error (downtimes):", error);
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'downtimes',
              operation: 'list',
          }));
          setState(prev => ({ ...prev, dataLoaded: { ...prev.dataLoaded, downtimes: true } }));
      }
    );
    
    return unsubscribe;
  }, [state.dataLoaded.downtimes]);

  const fetchAndSetDowntimes = React.useCallback(async (dateRange?: DateRange, machine?: string) => {
    setState(prev => ({ ...prev, isFetchingDowntimes: true }));
    try {
        let constraints: QueryConstraint[] = [orderBy('startTime', 'desc')];
        if (machine && machine !== 'all') {
            constraints.push(where('machine', '==', machine));
        }
        constraints.push(limit(dateRange ? 1000 : 300));

        const q = query(collection(db, 'downtimes'), ...constraints);
        const unsubscribe = onSnapshot(q, 
          (snapshot) => {
            const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Downtime));
            setState(prev => {
                const combined = [...prev.downtimes, ...loaded];
                const unique = Array.from(new Map(combined.map(d => [d.id, d])).values());
                return {
                    ...prev,
                    downtimes: unique,
                    isFetchingDowntimes: false,
                    dataLoaded: { ...prev.dataLoaded, downtimes: true }
                };
            });
          },
          (error) => {
              console.error("Firestore Error (fetchAndSetDowntimes):", error);
              setState(prev => ({ 
                ...prev, 
                isFetchingDowntimes: false,
                dataLoaded: { ...prev.dataLoaded, downtimes: true }
              }));
          }
        );
        return unsubscribe;
    } catch (error) {
        console.error("Error setting up downtimes snapshot:", error);
        setState(prev => ({ ...prev, isFetchingDowntimes: false, dataLoaded: { ...prev.dataLoaded, downtimes: true } }));
    }
  }, []);

  const fetchWorkOrders = React.useCallback(async (dateRange?: DateRange, recordLimit?: number) => {
    let constraints: QueryConstraint[] = [];

    if (dateRange?.from) {
        const fromDate = format(dateRange.from, 'd MMM yyyy', { locale: tr });
        constraints.push(where('uretimBaslamaTarihi', '>=', fromDate));

        if(dateRange.to) {
             const toDate = format(dateRange.to, 'd MMMM yyyy', { locale: tr });
             constraints.push(where('uretimBaslamaTarihi', '<=', toDate));
        }
    } else {
       constraints.push(orderBy('id_custom', 'desc'));
    }

    if (recordLimit) {
        constraints.push(limit(recordLimit));
    } else if (!dateRange) {
        constraints.push(limit(300)); // Default limit to prevent loading all historical work orders
    }

    if (!workOrderReaderRef.current) {
      workOrderReaderRef.current = createScopedReader(
        (scope: QueryConstraint[], receive: (rows: WorkOrder[]) => void, fail) => onSnapshot(query(collection(db, 'workOrders'), ...scope), snapshot => receive(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as WorkOrder))), fail),
        loadedWorkOrders => {
        setState(prev => ({
            ...prev,
            workOrders: loadedWorkOrders.sort((a, b) => {
                if (a.status === 'Tamamlandı' && b.status !== 'Tamamlandı') return 1;
                if (a.status !== 'Tamamlandı' && b.status === 'Tamamlandı') return -1;
                return parseInt(b.id_custom) - parseInt(a.id_custom);
            }),
            dataLoaded: { ...prev.dataLoaded, workOrders: true },
        }));
        },
        error => {
          console.error("Firestore Error (workOrders):", error);
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'workOrders',
              operation: 'list',
          }));
          setState(prev => ({ ...prev, dataLoaded: { ...prev.dataLoaded, workOrders: true } }));
        },
      );
    }
    // Same request reuses the existing live scope. Switching filters replaces
    // the old listener; no production history or recalculation is involved.
    workOrderReaderRef.current.ensure(JSON.stringify({ from: dateRange?.from?.toISOString(), to: dateRange?.to?.toISOString(), limit: recordLimit || (dateRange ? null : 300) }), constraints);
  }, []);

  const fetchShipments = React.useCallback(async () => {
    if (state.dataLoaded.shipments) return;
    // Performant global fetch: Only fetch 'Hazırlanıyor' classic shipments for Dashboard
    const q = query(
        collection(db, 'shipments'), 
        where('status', '==', 'Hazırlanıyor')
    );
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedShipments = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shipment));
      setState(prev => {
          const otherShipments = prev.shipments.filter(s => s.status !== 'Hazırlanıyor');
          const allShipments = [...loadedShipments, ...otherShipments];
          const uniqueShipments = Array.from(new Map(allShipments.map(s => [s.id, s])).values());
          return {
              ...prev,
              shipments: uniqueShipments,
              dataLoaded: { ...prev.dataLoaded, shipments: true },
          };
      });
    },
      (error) => {
          console.error("Firestore Error (shipments):", error);
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'shipments',
              operation: 'list',
          }));
          setState(prev => ({ ...prev, dataLoaded: { ...prev.dataLoaded, shipments: true } }));
      }
    );
    
    return unsubscribe;
  }, [state.dataLoaded.shipments]);

  const fetchAndSetShipments = React.useCallback(async (dateRange?: DateRange, recordLimit?: number, scope: 'all' | 'active' | 'completed' = 'all') => {
    setState(prev => ({ ...prev, isFetchingShipments: true }));
    try {
        const constraints: QueryConstraint[] = [];
        if (scope === 'active') {
          // Tamamlanan kayıtlar ilk sayfa açılışında okunmaz. Böylece veri miktarı
          // zamanla büyüse bile günlük çalışma alanı yalnızca açık planları dinler.
          constraints.push(where('status', 'not-in', ['Sevk Edildi', 'Tamamlandı']));
          constraints.push(limit(recordLimit ?? 300));
        } else {
          if (dateRange?.from) {
            const from = startOfDay(dateRange.from).toISOString();
            const to = endOfDay(dateRange.to || dateRange.from).toISOString();
            constraints.push(where('submissionTimestamp', '>=', from));
            constraints.push(where('submissionTimestamp', '<=', to));
          }
          constraints.push(orderBy('submissionTimestamp', 'desc'));
          constraints.push(limit(recordLimit ?? (dateRange ? 300 : 300)));
        }

        const q = query(collection(db, 'shipments'), ...constraints);
        const unsubscribe = onSnapshot(q, 
          (snapshot) => {
            let loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shipment));
            if (scope === 'completed') loaded = loaded.filter(item => ['Sevk Edildi', 'Tamamlandı'].includes(item.status));
            if (scope === 'active') loaded = loaded.filter(item => !['Sevk Edildi', 'Tamamlandı'].includes(item.status));
            loaded.sort((a, b) => b.submissionTimestamp.localeCompare(a.submissionTimestamp));
            setState(prev => {
                return {
                    ...prev,
                    shipments: loaded,
                    isFetchingShipments: false,
                    dataLoaded: { ...prev.dataLoaded, shipments: true }
                };
            });
          },
          (error) => {
              console.error("Firestore Error (fetchAndSetShipments):", error);
              setState(prev => ({ 
                ...prev, 
                isFetchingShipments: false,
                dataLoaded: { ...prev.dataLoaded, shipments: true }
              }));
          }
        );
        return unsubscribe;
    } catch (error) {
        console.error("Error setting up classic shipments snapshot:", error);
        setState(prev => ({ ...prev, isFetchingShipments: false, dataLoaded: { ...prev.dataLoaded, shipments: true } }));
    }
  }, []);

  const fetchCupShipments = React.useCallback(async () => {
    if (!cupBadgeReaderRef.current) {
      cupBadgeReaderRef.current = createCupShipmentBadgeReader(
        (from, receive, fail) => onSnapshot(query(collection(db, 'cupShipments'), where('submissionTimestamp', '>=', from)), snapshot => {
          receive(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as CupShipment)));
        }, fail),
        ({ qcCount, kkConditionalCount, kfCount, kfConditionalCount }) => setState(prev => {
          if (prev.pendingQcApprovalCount === qcCount && prev.pendingKkConditionalApprovalCount === kkConditionalCount && prev.pendingKfApprovalCount === kfCount && prev.pendingKfConditionalApprovalCount === kfConditionalCount) return prev;
          return { ...prev, pendingQcApprovalCount: qcCount, pendingKkConditionalApprovalCount: kkConditionalCount, pendingKfApprovalCount: kfCount, pendingKfConditionalApprovalCount: kfConditionalCount };
        }),
        error => console.error('Cup/Örs rozetleri yüklenemedi:', error),
      );
    }
    return cupBadgeReaderRef.current.acquire();
  }, []);

  const fetchAndSetCupShipments = React.useCallback(async (dateRange: DateRange | undefined) => {
      // One list scope at a time. Older date requests must not overwrite the
      // newest date, including callbacks already queued before unsubscribe.
      const version = ++cupListRequestRef.current.version;
      cupListRequestRef.current.unsubscribe?.();
      cupListRequestRef.current.unsubscribe = undefined;
      const current = () => cupListRequestRef.current.version === version;
      setState(prev => ({ ...prev, isFetchingCupShipments: true, cupShipmentLoadError: null }));
      try {
          const bounds = cupShipmentDateBounds(dateRange);
          if (!bounds) {
            setState(prev => ({ ...prev, cupShipments: [], isFetchingCupShipments: false, dataLoaded: { ...prev.dataLoaded, cupShipments: true } }));
            return () => {};
          }
          // Use the same timestamp as the visible date filter. Old documents
          // without queryTimestamp remain visible. No hidden 1,000-row cutoff.
          const scopedQuery = query(collection(db, 'cupShipments'), where('submissionTimestamp', '>=', bounds.from), where('submissionTimestamp', '<=', bounds.to), orderBy('submissionTimestamp', 'desc'));
          const unsubscribe = onSnapshot(scopedQuery, snapshot => {
            if (!current()) return;
            const loaded = snapshot.docs.map(item => ({ id: item.id, ...item.data() } as CupShipment));
            setState(prev => current() ? { ...prev, cupShipments: loaded, isFetchingCupShipments: false, cupShipmentLoadError: null, dataLoaded: { ...prev.dataLoaded, cupShipments: true } } : prev);
          }, error => {
            if (!current()) return;
            console.error('Cup/Örs tarih aralığı yüklenemedi:', error);
            setState(prev => current() ? { ...prev, isFetchingCupShipments: false, cupShipmentLoadError: 'Sevkiyat kayıtları güncellenemedi. Tarihi yeniden seçerek tekrar deneyin.', dataLoaded: { ...prev.dataLoaded, cupShipments: true } } : prev);
          });
          cupListRequestRef.current.unsubscribe = unsubscribe;
          return () => {
            unsubscribe();
            if (current()) { cupListRequestRef.current.version++; cupListRequestRef.current.unsubscribe = undefined; }
          };
      } catch (error) {
          console.error("Error setting up cup shipments snapshot:", error);
          setState(prev => current() ? { ...prev, isFetchingCupShipments: false, cupShipmentLoadError: 'Sevkiyat tarih aralığı yüklenemedi. Tarihleri kontrol edip tekrar deneyin.', dataLoaded: { ...prev.dataLoaded, cupShipments: true } } : prev);
      }
  }, []);

  React.useEffect(() => () => {
    cupBadgeReaderRef.current?.dispose();
    cupListRequestRef.current.version++;
    cupListRequestRef.current.unsubscribe?.();
    historyReadersRef.current.forEach(reader => reader.dispose());
    workOrderReaderRef.current?.dispose();
    productionReadVersionRef.current++;
  }, []);

  const fetchUsers = React.useCallback(async () => {
    if (state.dataLoaded.users) return;
    const q = query(collection(db, 'users'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedUsers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as User));
      setState(prev => ({ ...prev, users: loadedUsers, dataLoaded: { ...prev.dataLoaded, users: true }}));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'users',
              operation: 'list',
          }));
      }
    );
    
  }, [state.dataLoaded.users]);
  
  const fetchRoles = React.useCallback(async () => {
    if (state.dataLoaded.roles) return;
    const q = query(collection(db, 'roles'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedRoles = snapshot.docs.map(doc => {
        const data = doc.data();
        const sortOrderNum = data.sortOrder !== undefined ? Number(data.sortOrder) : 999;
        return {
          id: doc.id,
          ...data,
          sortOrder: isNaN(sortOrderNum) ? 999 : sortOrderNum,
        } as Role;
      });
      // Safe client-side sorting with deterministic fallback
      loadedRoles.sort((a, b) => {
        const orderA = typeof a.sortOrder === 'number' ? a.sortOrder : 999;
        const orderB = typeof b.sortOrder === 'number' ? b.sortOrder : 999;
        if (orderA !== orderB) return orderA - orderB;
        return a.id.localeCompare(b.id);
      });

      setState(prev => ({ ...prev, roles: loadedRoles, dataLoaded: { ...prev.dataLoaded, roles: true }}));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'roles',
              operation: 'list',
          }));
      }
    );
    
  }, [state.dataLoaded.roles]);
  
  const fetchDepartments = React.useCallback(async () => {
    if (state.dataLoaded.departments) return;
    const q = query(collection(db, 'departments'), orderBy('sortOrder'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Department));
      setState(prev => ({ ...prev, departments: loaded, dataLoaded: { ...prev.dataLoaded, departments: true }}));
    },
      (error) => {
          console.error("Firestore Error (departments):", error);
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'departments',
              operation: 'list',
          }));
          setState(prev => ({ ...prev, dataLoaded: { ...prev.dataLoaded, departments: true } }));
      }
    );
    
  }, [state.dataLoaded.departments]);
  
  const fetchHats = React.useCallback(async () => {
    if (state.dataLoaded.hats) return;
    const q = query(collection(db, 'hats'), orderBy('sortOrder'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Hat));
      setState(prev => ({ ...prev, hats: loaded, dataLoaded: { ...prev.dataLoaded, hats: true }}));
    },
      (error) => {
          console.error("Firestore Error (hats):", error);
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'hats',
              operation: 'list',
          }));
          setState(prev => ({ ...prev, dataLoaded: { ...prev.dataLoaded, hats: true } }));
      }
    );
    
  }, [state.dataLoaded.hats]);
  
  const fetchCategories = React.useCallback(async () => {
    if (state.dataLoaded.categories) return;
    const q = query(collection(db, 'categories'), orderBy('sortOrder'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category));
      setState(prev => ({ ...prev, categories: loaded, dataLoaded: { ...prev.dataLoaded, categories: true }}));
    },
      (error) => {
          console.error("Firestore Error (categories):", error);
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'categories',
              operation: 'list',
          }));
          setState(prev => ({ ...prev, dataLoaded: { ...prev.dataLoaded, categories: true } }));
      }
    );
    
  }, [state.dataLoaded.categories]);
  
  const fetchAnnouncements = React.useCallback(async () => {
    if (state.dataLoaded.announcements) return;
    const q = query(collection(db, 'announcements'), orderBy('timestamp', 'desc'), limit(50));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Announcement));
      setState(prev => ({ ...prev, announcements: loaded, unreadAnnouncementsCount: calculateUnreadAnnouncements(loaded, prev.currentUser), dataLoaded: { ...prev.dataLoaded, announcements: true }}));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'announcements',
              operation: 'list',
          }));
      }
    );
    
  }, [state.dataLoaded.announcements, calculateUnreadAnnouncements]);


  const fetchHistoryLogs = React.useCallback(async (name: HistoryCollection, date?: DateRange) => {
    let reader = historyReadersRef.current.get(name);
    if (!reader) {
      reader = createScopedReader(
        (bounds: ReturnType<typeof dateReadBounds>, receive: (rows: HistoryRow[]) => void, fail) => {
          setState(prev => ({ ...prev, dataLoaded: { ...prev.dataLoaded, [name]: false }, historyReadErrors: { ...prev.historyReadErrors, [name]: undefined } }));
          if (!bounds) { receive([]); return () => {}; }
          const scopedQuery = query(collection(db, name), where('createdAt', '>=', bounds.from), where('createdAt', '<=', bounds.to), orderBy('createdAt', 'desc'));
          return onSnapshot(scopedQuery, snapshot => receive(snapshot.docs.map(item => ({ id: item.id, ...item.data() }))), fail);
        },
        rows => setState(prev => ({ ...prev, [name]: rows, dataLoaded: { ...prev.dataLoaded, [name]: true }, historyReadErrors: { ...prev.historyReadErrors, [name]: undefined } })),
        error => {
          console.error('Kalıp/zımba geçmişi yüklenemedi:', name, error);
          // Preserve previous rows on failure; never turn an error into an empty history.
          setState(prev => ({ ...prev, dataLoaded: { ...prev.dataLoaded, [name]: true }, historyReadErrors: { ...prev.historyReadErrors, [name]: 'Kayıtlar güncellenemedi. Tarihi yeniden seçerek tekrar deneyin.' } }));
        },
      );
      historyReadersRef.current.set(name, reader);
    }
    const bounds = dateReadBounds(date);
    return reader.acquire(JSON.stringify(bounds), bounds);
  }, []);

  const fetchMoldLogs = React.useCallback((date?: DateRange) => fetchHistoryLogs('moldLogs', date), [fetchHistoryLogs]);
  const fetchCupLogs = React.useCallback((date?: DateRange) => fetchHistoryLogs('cupLogs', date), [fetchHistoryLogs]);
  const fetchOrsLogs = React.useCallback((date?: DateRange) => fetchHistoryLogs('orsLogs', date), [fetchHistoryLogs]);
  const fetchLeadcoreLogs = React.useCallback((date?: DateRange) => fetchHistoryLogs('leadcoreLogs', date), [fetchHistoryLogs]);
  const fetchFmjPresLogs = React.useCallback((date?: DateRange) => fetchHistoryLogs('fmjPresLogs', date), [fetchHistoryLogs]);
  const fetchTirnakAcmaLogs = React.useCallback((date?: DateRange) => fetchHistoryLogs('tirnakAcmaLogs', date), [fetchHistoryLogs]);
  
  const fetchPartMappings = React.useCallback(async () => {
    if (state.dataLoaded.partMappings) return;
    const q = query(collection(db, 'partMappings'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedPartMappings = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PartMapping));
      setState(prev => ({
          ...prev,
          partMappings: loadedPartMappings,
          dataLoaded: { ...prev.dataLoaded, partMappings: true },
      }));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'partMappings',
              operation: 'list',
          }));
      }
    );
    
  }, [state.dataLoaded.partMappings]);

  const fetchQuarantineItems = React.useCallback(async () => {
    if (state.dataLoaded.quarantineItems) return;
    const q = query(collection(db, 'quarantineItems'), orderBy('entryDate', 'desc'), limit(300));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedItems = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as QuarantineItem));
      setState(prev => ({
          ...prev,
          quarantineItems: loadedItems,
          dataLoaded: { ...prev.dataLoaded, quarantineItems: true },
      }));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'quarantineItems',
              operation: 'list',
          }));
      }
    );
    
  }, [state.dataLoaded.quarantineItems]);
  
  const fetchChemicalLogs = React.useCallback(async () => {
    if (state.dataLoaded.chemicalLogs) return;
    // Compatibility accessor only. The warehouse page owns its scoped listeners.
    const q = query(collection(db, 'chemicalLogs'), orderBy('timestamp', 'desc'), limit(20));
    try {
      const snapshot = await getDocs(q);
      const loadedLogs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChemicalLog));
      setState(prev => ({
          ...prev,
          chemicalLogs: loadedLogs,
          dataLoaded: { ...prev.dataLoaded, chemicalLogs: true },
      }));
    } catch (error) {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'chemicalLogs',
              operation: 'list',
          }));
      }
    
  }, [state.dataLoaded.chemicalLogs]);

  const fetchTasks = React.useCallback(async () => {
    const { currentUser, dataLoaded } = state;
    if (!currentUser || !hasPermission('view_tasks')) {
      if ((window as any).tasksAssignedUnsubscribe) (window as any).tasksAssignedUnsubscribe();
      if ((window as any).tasksCreatedUnsubscribe) (window as any).tasksCreatedUnsubscribe();
      setState(prev => ({ ...prev, tasks: [], taskTodoCount: 0, taskInProgressCount: 0, taskInReviewCount: 0, dataLoaded: { ...prev.dataLoaded, tasks: true } }));
      return;
    }

    // Unsubscribe from existing listeners to avoid duplicates
    if ((window as any).tasksAssignedUnsubscribe) (window as any).tasksAssignedUnsubscribe();
    if ((window as any).tasksCreatedUnsubscribe) (window as any).tasksCreatedUnsubscribe();
    
    const assignedQuery = query(collection(db, "tasks"), or(
      where("assigneeIds", "array-contains", currentUser.id),
      where("ccIds", "array-contains", currentUser.id),
    ));
    const createdQuery = query(collection(db, "tasks"), where("creatorId", "==", currentUser.id));

    let assignedTasks: Task[] = [];
    let createdTasks: Task[] = [];

    const updateUserTasks = () => {
        const combinedTasks = [...assignedTasks, ...createdTasks];
        const uniqueTasks = Array.from(new Map(combinedTasks.map(task => [task.id, task])).values());
        
        const userMap = new Map(state.users.map(u => [u.id, u]));
        const populatedTasks = uniqueTasks.map(task => {
            const assignees = (task.assigneeIds || []).map(id => userMap.get(id)).filter(Boolean) as User[];
            return {
                ...task,
                assigneeNames: assignees.map(u => u.name),
                assigneeAvatars: assignees.map(u => u.avatar),
            };
        }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        
        // Calculate counts based on status for assigned tasks only
        const todo = populatedTasks.filter(t => t.assigneeIds.includes(currentUser.id) && t.status === 'To-do').length;
        const inProgress = populatedTasks.filter(t => t.assigneeIds.includes(currentUser.id) && t.status === 'In Progress').length;
        const inReview = populatedTasks.filter(t => t.assigneeIds.includes(currentUser.id) && t.status === 'In Review').length;

        setState(prev => ({
            ...prev,
            tasks: populatedTasks,
            taskTodoCount: todo,
            taskInProgressCount: inProgress,
            taskInReviewCount: inReview,
            dataLoaded: { ...prev.dataLoaded, tasks: true },
        }));
    };

    const assignedUnsubscribe = onSnapshot(assignedQuery, 
      (snapshot) => {
        assignedTasks = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Task));
        updateUserTasks();
    }, 
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'tasks',
              operation: 'list',
              queryConstraints: 'assigneeIds or ccIds contains current user'
          }));
      }
    );

    const createdUnsubscribe = onSnapshot(createdQuery, 
      (snapshot) => {
        createdTasks = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Task));
        updateUserTasks();
    }, 
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'tasks',
              operation: 'list',
              queryConstraints: `where("creatorId", "==", "${currentUser.id}")`
          }));
      }
    );

    (window as any).tasksAssignedUnsubscribe = assignedUnsubscribe;
    (window as any).tasksCreatedUnsubscribe = createdUnsubscribe;
  }, [state.currentUser, state.users, hasPermission]);

  React.useEffect(() => {
    if (hasPermission('view_tasks')) return;
    if ((window as any).tasksAssignedUnsubscribe) (window as any).tasksAssignedUnsubscribe();
    if ((window as any).tasksCreatedUnsubscribe) (window as any).tasksCreatedUnsubscribe();
    setState(previous => previous.tasks.length || previous.taskTodoCount || previous.taskInProgressCount || previous.taskInReviewCount
      ? { ...previous, tasks: [], taskTodoCount: 0, taskInProgressCount: 0, taskInReviewCount: 0 }
      : previous);
  }, [hasPermission]);

  const fetchGeneratedLots = React.useCallback(async () => {
    if (state.dataLoaded.generatedLots) return;
    const q = query(collection(db, 'generatedLots'), orderBy('createdAt', 'desc'), limit(200));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
        const loadedLots = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GeneratedLot));
        setState(prev => ({
            ...prev,
            generatedLots: loadedLots,
            dataLoaded: { ...prev.dataLoaded, generatedLots: true },
        }));
      },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'generatedLots',
              operation: 'list',
          }));
      }
    );
    
  }, [state.dataLoaded.generatedLots]);

  const fetchSubscriptions = React.useCallback(async () => {
    if (state.dataLoaded.subscriptions) return;
    const q = query(collection(db, 'subscriptions'), orderBy('name', 'asc'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
        const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Subscription));
        setState(prev => ({
            ...prev,
            subscriptions: loaded,
            dataLoaded: { ...prev.dataLoaded, subscriptions: true },
        }));
      },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'subscriptions',
              operation: 'list',
          }));
      }
    );
    
  }, [state.dataLoaded.subscriptions]);

  const fetchMailingLists = React.useCallback(async () => {
    if (state.dataLoaded.mailingLists) return;
    const q = query(collection(db, 'mailingLists'), orderBy('name', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as MailingList));
      setState(prev => ({
        ...prev,
        mailingLists: loaded,
        dataLoaded: { ...prev.dataLoaded, mailingLists: true },
      }));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'mailingLists',
              operation: 'list',
          }));
      }
    );
    
  }, [state.dataLoaded.mailingLists]);

  const fetchAutomationFaults = React.useCallback(async () => {
    try {
      const data = await getItems('automationFaults');
      setState(prev => ({ 
        ...prev, 
        automationFaults: data as AutomationFault[], 
        dataLoaded: { ...prev.dataLoaded, automationFaults: true } 
      }));
    } catch (error) {
      console.error("Error fetching automation faults:", error);
    }
  }, []);

  const generateAutomationFaultId = React.useCallback(async () => {
    const year = new Date().getFullYear().toString().slice(-2);
    const automationFaultsRef = collection(db, 'automationFaults');
    const q = query(
      automationFaultsRef,
      where('faultId', '>=', `${year}-`),
      where('faultId', '<=', `${year}-\uf8ff`),
      orderBy('faultId', 'desc'),
      limit(1)
    );
    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) {
      return `${year}-AA-001`;
    }

    const lastId = querySnapshot.docs[0].data().faultId;
    const parts = lastId.split('-');
    if (parts.length !== 3) return `${year}-AA-001`; 

    const lastLetters = parts[1];
    const lastNumberStr = parts[2];
    
    let nextNumber = parseInt(lastNumberStr) + 1;
    let nextLetters = lastLetters;

    if (nextNumber > 999) {
      nextNumber = 1;
      let char1 = lastLetters[0];
      let char2 = lastLetters[1];
      
      let charCode2 = char2.charCodeAt(0) + 1;
      if (charCode2 > 90) { 
        charCode2 = 65; 
        let charCode1 = char1.charCodeAt(0) + 1;
        if (charCode1 > 90) charCode1 = 65; 
        char1 = String.fromCharCode(charCode1);
      }
      char2 = String.fromCharCode(charCode2);
      nextLetters = char1 + char2;
    }

    const nextNumberStr = nextNumber.toString().padStart(3, '0');
    return `${year}-${nextLetters}-${nextNumberStr}`;
  }, []);

  const addAutomationFault = React.useCallback(async (data: Omit<AutomationFault, 'id' | 'faultId' | 'createdAt'>) => {
    if (!hasPermission('manage_automation_faults')) throw new Error("Otomasyon arızalarını yönetme yetkiniz yok.");
    try {
      const faultId = await generateAutomationFaultId();
      const createdAt = new Date().toISOString();
      await addItem('automationFaults', {
        ...data,
        faultId,
        createdAt
      });
      await fetchAutomationFaults();
    } catch (error) {
      console.error("Error adding automation fault:", error);
      throw error;
    }
  }, [fetchAutomationFaults, generateAutomationFaultId, hasPermission]);

  const updateAutomationFault = React.useCallback(async (id: string, updates: Partial<AutomationFault>) => {
    if (!hasPermission('manage_automation_faults')) throw new Error("Otomasyon arızalarını yönetme yetkiniz yok.");
    try {
      await updateItem('automationFaults', id, updates);
      await fetchAutomationFaults();
    } catch (error) {
      console.error("Error updating automation fault:", error);
      throw error;
    }
  }, [fetchAutomationFaults, hasPermission]);

  const deleteAutomationFault = React.useCallback(async (id: string) => {
    if (!hasPermission('manage_automation_faults')) throw new Error("Otomasyon arızalarını yönetme yetkiniz yok.");
    try {
      await deleteItem('automationFaults', id);
      await fetchAutomationFaults();
    } catch (error) {
      console.error("Error deleting automation fault:", error);
      throw error;
    }
  }, [fetchAutomationFaults, hasPermission]);

  const fetchAndSetProductionEntries = React.useCallback(async (filters: {
    date: DateRange | undefined;
    selectedCategory: string;
    selectedHat: string;
    selectedDepartment: string;
    selectedMachine: string;
    selectedWorkOrder: string;
  }) => {
      const version = ++productionReadVersionRef.current;
      const current = () => productionReadVersionRef.current === version;
      setState(prev => ({ ...prev, isFetchingProductionEntries: true }));
      try {
          const { date, selectedCategory, selectedHat, selectedDepartment, selectedMachine, selectedWorkOrder } = filters;
          
          const bounds = dateReadBounds(date);
          // No scope means no query, never a full-collection download.
          if (selectedWorkOrder === 'all' && !bounds) {
            setState(prev => current() ? { ...prev, productionEntries: [], isFetchingProductionEntries: false } : prev);
            return [];
          }
          const key = JSON.stringify(selectedWorkOrder !== 'all' ? { order: selectedWorkOrder } : { bounds });
          let entries = [...await productionReadsRef.current(key, async () => {
            if (selectedWorkOrder !== 'all') {
              const order = await getDoc(doc(db, 'workOrders', selectedWorkOrder));
              const keys = Array.from(new Set([selectedWorkOrder, order.exists() ? order.data().id_custom : undefined].filter(Boolean))) as string[];
              // OR preserves all old/new identity aliases, but Firestore returns
              // an overlapping document once instead of reading it in four queries.
              const aliases = keys.flatMap(value => [where('workOrderId', '==', value), where('workOrderCustomId', '==', value)]);
              const snapshot = await getDocs(query(collection(db, 'productionEntries'), or(...aliases)));
              return snapshot.docs.map(item => ({ id: item.id, ...item.data() } as ProductionEntry));
            }
            const snapshot = await getDocs(query(collection(db, 'productionEntries'), where('queryTimestamp', '>=', bounds!.from), where('queryTimestamp', '<=', bounds!.to), orderBy('queryTimestamp', 'desc')));
            return snapshot.docs.map(item => ({ id: item.id, ...item.data() } as ProductionEntry));
          })];

          // When an order is selected, the query intentionally skips the date
          // constraint so the caller can request the complete order history.
          if (selectedWorkOrder !== 'all' && date?.from) {
              const from = startOfDay(date.from).getTime();
              const to = (date.to ? endOfDay(date.to) : endOfDay(date.from)).getTime();
              entries = entries.filter(entry => {
                  const entryDate = entry.queryTimestamp
                      ? new Date(entry.queryTimestamp)
                      : parseTurkishDate(entry.timestamp);
                  const time = entryDate?.getTime() ?? NaN;
                  return Number.isFinite(time) && time >= from && time <= to;
              });
          }
          
          // Client-side filtering for other criteria
          if (selectedWorkOrder === 'all' && selectedMachine !== 'all') {
              entries = entries.filter(e => e.machine === selectedMachine);
          } else if (selectedWorkOrder === 'all' && selectedDepartment !== 'all') {
              entries = entries.filter(e => e.department === selectedDepartment);
          } else if (selectedWorkOrder === 'all' && selectedHat !== 'all') {
              entries = entries.filter(e => e.hat === selectedHat);
          } else if (selectedWorkOrder === 'all' && selectedCategory !== 'all') {
              entries = entries.filter(e => e.category === selectedCategory);
          }

          // Client-side sorting as a fallback
          entries.sort((a, b) => {
              const dateA = a.queryTimestamp || parseTurkishDate(a.timestamp)?.toISOString() || '';
              const dateB = b.queryTimestamp || parseTurkishDate(b.timestamp)?.toISOString() || '';
              return dateB.localeCompare(dateA);
          });
          
          setState(prev => current() ? { ...prev, productionEntries: entries, isFetchingProductionEntries: false } : prev);
          return entries;

      } catch (error: any) {
          console.error("Error fetching production entries:", error);
          setState(prev => current() ? { ...prev, isFetchingProductionEntries: false } : prev);
      }
  }, []);
  
  const fetchRecentProductionEntries = React.useCallback(async (filters?: { category?: string; hat?: string; department?: string; machine?: string; limit?: number; days?: number }) => {
      if (!state.currentUser) return;
      
      const activeFilters = filters !== undefined ? filters : lastFiltersRef.current;
      lastFiltersRef.current = activeFilters;
      
      const { category, hat, department, machine, limit: recordLimit = 15 } = activeFilters;
      const hasFilter = [category, hat, department, machine].some(value => value && value !== 'all');
      const readLimit = !hasFilter && Number.isInteger(recordLimit) && recordLimit > 0 ? Math.min(50, recordLimit) : 50;
      
      // Query globally using only queryTimestamp orderBy to avoid requiring composite indexes
      const q = query(
          collection(db, 'productionEntries'),
          orderBy('queryTimestamp', 'desc'),
          limit(readLimit)
      );
      
      try {
          const querySnapshot = await getDocs(q);
          let entries = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProductionEntry));
          
          // Apply filters client-side
          if (machine && machine !== 'all') {
              entries = entries.filter(e => e.machine === machine);
          } else if (department && department !== 'all') {
              entries = entries.filter(e => e.department === department);
          } else if (hat && hat !== 'all') {
              entries = entries.filter(e => e.hat === hat);
          } else if (category && category !== 'all') {
              entries = entries.filter(e => e.category === category);
          }
          
          // Limit to the requested size (e.g. 15)
          entries = entries.slice(0, recordLimit);
          
          setState(prev => ({ ...prev, productionEntries: entries }));
      } catch (error) {
          console.error("Error fetching recent production entries:", error);
      }
  }, [state.currentUser]);
  
  const fetchProductionEntriesForMachine = React.useCallback(async (machineName: string, days: number): Promise<ProductionEntry[]> => {
    try {
        const endDate = new Date();
        const startDate = startOfDay(addDays(endDate, -days + 1));
        
        const q = query(
          collection(db, 'productionEntries'), 
          where('machine', '==', machineName),
          where('queryTimestamp', '>=', startDate.toISOString()),
          where('queryTimestamp', '<=', endDate.toISOString()),
          orderBy('queryTimestamp', 'desc')
        );

        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProductionEntry));
    } catch (error) {
        console.error(`Error fetching production entries for machine ${machineName}:`, error);
        return [];
    }
  }, []);

  const fetchGkkItems = React.useCallback(async () => {
    if (state.dataLoaded.gkkItems) return;
    const q = query(collection(db, 'gkkItems'), orderBy('acceptanceDate', 'desc'), limit(200));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GkkItem));
      setState(prev => ({ ...prev, gkkItems: loaded, dataLoaded: { ...prev.dataLoaded, gkkItems: true } }));
    });
    
  }, [state.dataLoaded.gkkItems]);
  
  const fetchGkkSuppliers = React.useCallback(async () => {
    if (state.dataLoaded.gkkSuppliers) return;
    const q = query(collection(db, 'gkkSuppliers'), orderBy('name', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GkkSupplier));
      setState(prev => ({ ...prev, gkkSuppliers: loaded, dataLoaded: { ...prev.dataLoaded, gkkSuppliers: true } }));
    });
    
  }, [state.dataLoaded.gkkSuppliers]);
  
  const fetchGkkProducts = React.useCallback(async () => {
    if (state.dataLoaded.gkkProducts) return;
    const q = query(collection(db, 'gkkProducts'), orderBy('name', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GkkProduct));
      setState(prev => ({ ...prev, gkkProducts: loaded, dataLoaded: { ...prev.dataLoaded, gkkProducts: true } }));
    });
    
  }, [state.dataLoaded.gkkProducts]);

  const fetchGkkTypes = React.useCallback(async () => {
    if (state.dataLoaded.gkkTypes) return;
    const q = query(collection(db, 'gkkTypes'), orderBy('name', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GkkType));
      setState(prev => ({ ...prev, gkkTypes: loaded, dataLoaded: { ...prev.dataLoaded, gkkTypes: true } }));
    });
    
  }, [state.dataLoaded.gkkTypes]);
  
  const fetchReferenceSamples = React.useCallback(async () => {
    if (state.dataLoaded.referenceSamples) return;
    const q = query(collection(db, 'referenceSamples'), orderBy('createdAt', 'desc'), limit(300));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ReferenceSample));
      setState(prev => ({
        ...prev,
        referenceSamples: loaded,
        dataLoaded: { ...prev.dataLoaded, referenceSamples: true },
      }));
    });
    
  }, [state.dataLoaded.referenceSamples]);

  const fetchCapsuleInventory = React.useCallback(async () => {
    if (state.dataLoaded.capsuleInventory) return;
    const q = query(collection(db, 'capsuleInventory'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CapsuleInventory));
      setState(prev => ({ ...prev, capsuleInventory: loaded, dataLoaded: { ...prev.dataLoaded, capsuleInventory: true } }));
    });
    
  }, [state.dataLoaded.capsuleInventory]);

  const fetchCapsuleInventoryLogs = React.useCallback(async () => {
    if (state.dataLoaded.capsuleInventoryLogs) return;
    const q = query(collection(db, 'capsuleInventoryLogs'), orderBy('timestamp', 'desc'), limit(100));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CapsuleInventoryLog));
      setState(prev => ({ ...prev, capsuleInventoryLogs: loaded, dataLoaded: { ...prev.dataLoaded, capsuleInventoryLogs: true } }));
    });
    
  }, [state.dataLoaded.capsuleInventoryLogs]);



  const _recalculateAndSaveWorkOrder = React.useCallback(async (
    orderId: string, 
    machines: Machine[], 
    departments: Department[], 
    malfunctions: Malfunction[],
    downtimes: Downtime[]
  ) => {
    const workOrderDocRef = doc(db, 'workOrders', orderId);

    try {
        const workOrderDoc = await getDoc(workOrderDocRef);
        if (!workOrderDoc.exists()) {
            console.error(`Work order with ID ${orderId} not found for recalculation.`);
            return;
        }

        const currentOrder = { ...workOrderDoc.data(), id: orderId } as WorkOrder;
        const workOrderKeys = Array.from(new Set([
            orderId,
            currentOrder.id_custom,
        ].filter(Boolean))) as string[];
        const aliases = workOrderKeys.flatMap(key => [where('workOrderId', '==', key), where('workOrderCustomId', '==', key)]);
        const snapshot = await getDocs(query(collection(db, 'productionEntries'), or(...aliases)));
        const productionTotals = calculateWorkOrderProductionTotals(
            currentOrder,
            snapshot.docs.map(entryDoc => ({ id: entryDoc.id, ...entryDoc.data() } as ProductionEntry)),
            machines,
        );
        
        const openMalfunctions = malfunctions.filter(m => m.status === 'Açık');
        const openDowntimes = downtimes.filter(d => d.status === 'Açık');
        
        const departmentHourlyCapacities = calculateDepartmentCapacities(
            currentOrder.hat, 
            machines, 
            departments, 
            openMalfunctions,
            openDowntimes
        );
        
        const updatedOrderData = { ...currentOrder, ...productionTotals, departmentHourlyCapacities };
        const estimatedRemainingTime = calculateEstimatedRemainingTime(updatedOrderData, machines);

        const updates: Partial<WorkOrder> = {
            ...productionTotals,
            departmentHourlyCapacities,
            estimatedRemainingTime,
        };

        const applied = await runTransaction(db, async transaction => {
            const latest = await transaction.get(workOrderDocRef);
            if (!latest.exists() || (latest.data().productionRevision || 0) !== ((currentOrder as WorkOrder & { productionRevision?: number }).productionRevision || 0)) return false;
            const patch = removeUndefinedFields(updates);
            if (Object.entries(patch).every(([field, value]) => _.isEqual(latest.data()[field], value))) return false;
            transaction.update(workOrderDocRef, patch);
            return true;
        });
        if (!applied) return; // Unchanged totals, or a concurrent writer owns the newer revision.
        
        setState(prev => ({
            ...prev,
            workOrders: prev.workOrders.map(wo => 
                wo.id === orderId ? { ...wo, ...updates } as WorkOrder : wo
            ),
        }));

    } catch (error) {
        console.error(`Error recalculating work order ${orderId}:`, error);
    }
  }, []);

  const addMalfunction = React.useCallback(async (data: Omit<Malfunction, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('manage_malfunctions')) return;
    const newMalfunctionData = {
      ...data,
      openDate: new Date().toLocaleString('tr-TR'),
      reporter: currentUser.name,
      status: 'Açık' as 'Açık',
      closeDate: null,
    };
    await addItem<Malfunction>('malfunctions', newMalfunctionData);
  }, [state, hasPermission]);

  const updateMalfunction = React.useCallback(async (id: string, updates: Partial<Omit<Malfunction, 'id' | 'reporter' | 'openDate' | 'closeDate' | 'status'>>) => {
    if (!hasPermission('manage_malfunctions')) return;
    await updateItem('malfunctions', id, updates);
  }, [hasPermission]);

  const updateMalfunctionStatus = React.useCallback(async (id: string, status: 'Açık' | 'Kapalı') => {
    if (!hasPermission('manage_malfunctions')) return;
    const updates = { status, closeDate: status === 'Kapalı' ? new Date().toLocaleString('tr-TR') : null };
    await updateItem('malfunctions', id, updates);
  }, [hasPermission]);

  const deleteMalfunction = React.useCallback(async (malfunctionId: string) => {
      if (!hasPermission('manage_malfunctions')) return;
      await deleteItem('malfunctions', malfunctionId);
  }, [hasPermission]);

  const addDowntime = React.useCallback(async (data: Omit<Downtime, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('manage_downtime')) return;
    const newDowntimeData = {
      ...data,
      openDate: new Date().toLocaleString('tr-TR'),
      reporter: currentUser.name,
      status: 'Açık' as 'Açık',
      closeDate: null,
    };
    await addItem<Downtime>('downtimes', newDowntimeData);
  }, [state.currentUser, hasPermission]);

  const updateDowntime = React.useCallback(async (id: string, updates: Partial<Omit<Downtime, 'id' | 'reporter' | 'openDate' | 'closeDate' | 'status'>>) => {
    if (!hasPermission('manage_downtime')) return;
    await updateItem('downtimes', id, updates);
  }, [hasPermission]);

  const updateDowntimeStatus = React.useCallback(async (id: string, status: 'Açık' | 'Kapalı') => {
    if (!hasPermission('manage_downtime')) return;
    const updates = { status, closeDate: status === 'Kapalı' ? new Date().toLocaleString('tr-TR') : null };
    await updateItem('downtimes', id, updates);
  }, [hasPermission]);
  
  const deleteDowntime = React.useCallback(async (downtimeId: string) => {
      if (!hasPermission('manage_downtime')) return;
      await deleteItem('downtimes', downtimeId);
  }, [hasPermission]);
  
  const addWorkOrder = React.useCallback(async (data: Partial<WorkOrder>) => {
      if (!hasPermission('manage_work_orders') || !data.hat) return;
    
      const newOrderData: Omit<WorkOrder, 'id'> = {
          ...(data as Omit<WorkOrder, 'id'>),
          produced: 0,
          scrap: 0,
          status: 'Devam Ediyor' as 'Devam Ediyor',
          producedByDepartment: {},
          scrapByDepartment: {},
          salvagedByDepartment: {},
          tertiarySalvagedByDepartment: {},
      };
      
      const cleanData = removeUndefinedFields(newOrderData);
      const newOrder = await addItem<WorkOrder>('workOrders', cleanData as Omit<WorkOrder, 'id'>);
      await _recalculateAndSaveWorkOrder(newOrder.id, state.machines, state.departments, state.malfunctions, state.downtimes);
  }, [hasPermission, state.machines, state.departments, state.malfunctions, state.downtimes, _recalculateAndSaveWorkOrder]);
  
  const updateWorkOrder = React.useCallback(async (orderId: string, updates: Partial<WorkOrder>) => {
      if (!hasPermission('manage_work_orders')) return;
      
      const cleanUpdates = removeUndefinedFields(updates);
      await updateItem('workOrders', orderId, cleanUpdates);
      await _recalculateAndSaveWorkOrder(orderId, state.machines, state.departments, state.malfunctions, state.downtimes);
  }, [hasPermission, state.machines, state.departments, state.malfunctions, state.downtimes, _recalculateAndSaveWorkOrder]);

  const updateWorkOrderStatus = React.useCallback(async (orderId: string, status: WorkOrder['status'], closeNotes?: string) => {
      if (!hasPermission('manage_work_orders') || !orderId) return;
      
      const updates: Partial<WorkOrder> = { status };
      if (status === 'Tamamlandı') {
        updates.closeNotes = closeNotes;
        updates.kapanisZamani = new Date().toISOString();
      } else if (status === 'Devam Ediyor') {
        updates.closeNotes = "";
        updates.kapanisZamani = "";
      }
      
      await updateItem('workOrders', orderId, removeUndefinedFields(updates));
      await _recalculateAndSaveWorkOrder(orderId, state.machines, state.departments, state.malfunctions, state.downtimes);
  }, [hasPermission, state.machines, state.departments, state.malfunctions, state.downtimes, _recalculateAndSaveWorkOrder]);

  const deleteWorkOrder = React.useCallback(async (orderId: string): Promise<{ success: boolean; error?: string }> => {
      if (!hasPermission('manage_work_orders')) return { success: false, error: "Yetkiniz yok." };
      try {
          const orderRef = doc(db, 'workOrders', orderId);
          const order = await getDoc(orderRef);
          if (!order.exists()) return { success: false, error: 'İş emri bulunamadı.' };
          const keys = [...new Set([orderId, order.data().id_custom].filter(Boolean))] as string[];
          const checks = keys.flatMap(key => [
              query(collection(db, 'productionEntries'), where('workOrderId', '==', key), limit(1)),
              query(collection(db, 'productionEntries'), where('workOrderCustomId', '==', key), limit(1)),
              query(collection(db, 'fillingLineRecords'), where('workOrderId', '==', key), limit(1)),
          ]);
          const results = await Promise.all(checks.map(check => getDocs(check)));
          if (results.some(result => !result.empty)) return { success: false, error: 'Bu iş emrine ait üretim veya dolum verileri bulunduğu için silinemez.' };
          await runTransaction(db, async transaction => {
              const latest = await transaction.get(orderRef);
              if (!latest.exists() || (latest.data().productionRevision || 0) !== (order.data().productionRevision || 0)) throw new Error('İş emri kontrol sırasında değişti. Yenileyip tekrar deneyin.');
              transaction.delete(orderRef);
          });
          setState(previous => ({ ...previous, workOrders: previous.workOrders.filter(order => order.id !== orderId) }));
          void logAuditEvent({
            action: 'delete',
            module: 'work_orders',
            entityId: orderId,
            entityLabel: order.data().id_custom || orderId,
            summary: `İş emri silindi (${order.data().id_custom || orderId})`,
            actor: state.currentUser,
          });
          return { success: true };
      } catch (error: any) {
          return { success: false, error: error instanceof Error ? error.message : 'İş emri silinirken bir hata oluştu.' };
      }
  }, [hasPermission]);
  
  const addProductionEntry = React.useCallback(async (data: Omit<ProductionEntry, 'id' | 'timestamp' | 'queryTimestamp' | 'operator' | 'department' | 'hat' | 'category'> & { entryDateString?: string; entryQueryTimestamp?: string; submissionId?: string; fillingLineRecord?: FillingLineWrite; photoImport?:PhotoImportMetadata }) => {
    if (!hasPermission('enter_direct_production') && !hasPermission('manage_filling_line_records')) throw new Error('Üretim girişi yetkiniz yok.');
    if(data.photoImport&&(!hasPermission('import_production_photos')||!data.fillingLineRecord||!data.submissionId||!Array.isArray(data.photoImport.keys)||data.photoImport.keys.length!==2||data.photoImport.keys.some(key=>!/^[a-f0-9]{64}$/.test(key))||!/^[a-f0-9]{64}$/.test(data.photoImport.sourceHash)||!Number.isInteger(data.photoImport.rowIndex)||data.photoImport.rowIndex<0||!data.photoImport.operator.trim()||data.photoImport.operator.length>300))throw new Error('Fotoğraf aktarım bilgisi veya yetkisi geçersiz.');
    const { machines, departments, hats, currentUser } = state;
    if (!currentUser || !data.workOrderId) throw new Error('Kullanıcı ve iş emri gereklidir.');
    const workOrderId = data.workOrderId;
    if (data.fillingLineRecord && (!hasPermission('manage_filling_line_records') || data.submissionId !== `filling-line-${data.fillingLineRecord.id}`)) throw new Error('Geçersiz dolum kaydı bağlantısı.');
    
    const workOrderRef = doc(db, 'workOrders', data.workOrderId);
    const machine = machines.find(m => m.name === data.machine);
    if (!machine) throw new Error("Machine not found!");
    data = { ...data, metrics: normalizePackagingQualityMetrics(machine, data.metrics) };
    if (data.metricDefinitionsSnapshot && metricSchemaSignature(data.metricDefinitionsSnapshot) !== metricSchemaSignature(machine.metricDefinitions)) throw new Error('Makine metrikleri değişti. Formu yenileyip tekrar kontrol edin.');
    const department = departments.find(d => d.name === machine.department);
    if (!department) throw new Error("Department not found!");
    const hat = hats.find(h => h.name === department.hat);
    if (!hat) throw new Error("Hat not found!");

    const quantityRoles = new Set(['primary', 'secondary', 'Toplam', 'scrap', 'secondary_scrap', 'salvage', 'tertiary_salvage']);
    let hasQuantityValue = false;
    for (const definition of machine.metricDefinitions || []) {
        const rawValue = data.metrics[definition.name];
        const isEmpty = rawValue === undefined || rawValue === null || String(rawValue).trim() === '';
        if (definition.required && isEmpty) {
            throw new Error(`Zorunlu alan boş: ${definition.name}`);
        }
        if (definition.type !== 'number' || isEmpty) continue;

        const numericValue = typeof rawValue === 'number' ? rawValue : Number(rawValue);
        if (!Number.isSafeInteger(numericValue)) {
            throw new Error(`Geçersiz sayısal değer: ${definition.name}`);
        }
        if (quantityRoles.has(definition.role) && numericValue < 0) {
            throw new Error(`Negatif adet girilemez: ${definition.name}`);
        }
        if (quantityRoles.has(definition.role) && numericValue > 0) {
            hasQuantityValue = true;
        }
    }
    if ((machine.metricDefinitions || []).some(definition => quantityRoles.has(definition.role)) && !hasQuantityValue) {
        throw new Error("En az bir üretim, hurda veya kurtarma adedi girilmelidir.");
    }

    const entryDateString = data.entryDateString || format(new Date(), 'dd.MM.yyyy HH:mm:ss');
    const parsedQueryTimestamp = data.entryQueryTimestamp ? new Date(data.entryQueryTimestamp) : (parseTurkishDate(entryDateString) || new Date());
    if (Number.isNaN(parsedQueryTimestamp.getTime())) {
        throw new Error("Geçersiz giriş tarihi.");
    }

    const newEntryRef = data.submissionId
        ? doc(db, 'productionEntries', data.submissionId)
        : doc(collection(db, 'productionEntries'));
    try {
        await runTransaction(db, async (transaction) => {
            const existingEntryDoc = data.submissionId ? await transaction.get(newEntryRef) : null;
            const fillingRef = data.fillingLineRecord ? doc(db, 'fillingLineRecords', data.fillingLineRecord.id) : null;
            const fillingDoc = fillingRef ? await transaction.get(fillingRef) : null;
            const importRefs=data.photoImport?data.photoImport.keys.map(key=>doc(db,'productionImportSources',key)):[];
            const importDocs=await Promise.all(importRefs.map(ref=>transaction.get(ref)));
            if(importDocs.some(snapshot=>snapshot.exists()&&snapshot.data().productionEntryId!==data.submissionId))throw new Error('Bu fotoğraf satırı veya aynı tarih/vardiya/lot/takip kaydı daha önce aktarılmış. Mevcut kaydı düzenleyin.');
            if(importDocs.some(snapshot=>snapshot.exists())&&!existingEntryDoc?.exists())throw new Error('Bu aktarımın önceki kaydı silinmiş veya eksik. Otomatik tekrar eklenmedi.');
            if (existingEntryDoc?.exists()) {
                const existing = existingEntryDoc.data();
                const metricSignature = (metrics: Record<string, string | number>) => JSON.stringify(Object.entries(metrics).sort(([left], [right]) => left.localeCompare(right)));
                if (existing.machine !== data.machine || existing.workOrderId !== data.workOrderId || metricSignature(existing.metrics || {}) !== metricSignature(data.metrics)) throw new Error('Bu kayıt kimliği farklı üretim verileriyle kullanılmış. Yenileyip tekrar deneyin.');
                if (fillingRef && !fillingDoc?.exists()) throw new Error('Üretim kaydı mevcut, dolum bağlantısı eksik. Kaydı kontrol edin.');
                return;
            }

            const workOrderDoc = await transaction.get(workOrderRef);
            if (!workOrderDoc.exists()) {
                throw new Error("Work Order does not exist!");
            }
            
            const currentWorkOrder = workOrderDoc.data() as WorkOrder;
            if(data.photoImport&&currentWorkOrder.status!=='Devam Ediyor')throw new Error('Fotoğraf aktarımı için iş emri aktif olmalı.');
            if(data.photoImport){
              if(!/^[a-zA-Z0-9_-]{1,100}$/.test(data.photoImport.processType))throw new Error('Geçersiz fotoğraf tablosu.');
              const photoConfig=await transaction.get(doc(db,'fillingLineConfigurations',data.photoImport.processType));
              if(!photoConfig.exists()||(photoConfig.data().updatedAt||'')!==data.photoImport.configUpdatedAt||photoConfig.data().departmentName!==machine.department)throw new Error('Tablo yapılandırması değişti. Yenileyip fotoğraf önizlemesini kontrol edin.');
            }
            const machineSnapshot = await transaction.get(doc(db, 'machines', machine.id));
            if (!machineSnapshot.exists() || metricSchemaSignature(withMetricIds(ensureMachineMetricContract(machineSnapshot.data() as Machine)).metricDefinitions) !== metricSchemaSignature(withMetricIds(ensureMachineMetricContract(machine)).metricDefinitions)) throw new Error('Makine metrikleri kayıt sırasında değişti. Formu yenileyin.');
            const inventoryKalibre = data.metrics['Kalibre'];
            const inventoryPaketTipi = data.metrics['Paket Tipi'];
            const inventoryId = machine.name.includes('Paketleme') && inventoryKalibre && inventoryPaketTipi
                ? `${inventoryKalibre}_${inventoryPaketTipi === 'Separatör' ? 'Separatör' : 'Bulk'}` : null;
            const inventorySnapshot = inventoryId ? await transaction.get(doc(db, 'capsuleInventory', inventoryId)) : null;
            
            const newEntryData: Omit<ProductionEntry, 'id'> = {
                machine: data.machine,
                metrics: data.metrics,
                workOrderId: data.workOrderId,
                timestamp: entryDateString,
                queryTimestamp: parsedQueryTimestamp.toISOString(),
                operator: data.photoImport?.operator || currentUser.name,
                department: department.name,
                hat: hat.name,
                category: hat.category,
                metricDefinitionsSnapshot: machine.metricDefinitions,
                ...(data.fillingLineTotals ? { fillingLineTotals: data.fillingLineTotals } : {}),
                ...(data.fillingLineRecord ? { fillingLineRecordId: data.fillingLineRecord.id } : {}),
                ...(data.photoImport?{sourceTranscription:{fileName:data.photoImport.fileName,sha256:data.photoImport.sourceHash,rowIndex:data.photoImport.rowIndex,timeBasis:'shift-start-not-actual-entry-time',importedAt:new Date().toISOString(),importedBy:currentUser.email,importedByName:currentUser.name}}:{}),
            };
            
            transaction.set(newEntryRef, newEntryData);
            importRefs.forEach(ref=>transaction.set(ref,{productionEntryId:data.submissionId,fillingLineRecordId:data.fillingLineRecord!.id,sourceHash:data.photoImport!.sourceHash,rowIndex:data.photoImport!.rowIndex,importedAt:new Date().toISOString(),importedBy:currentUser.email}));
            if (fillingRef && data.fillingLineRecord) transaction.set(fillingRef, removeUndefinedFields(data.fillingLineRecord.data));
            transaction.update(workOrderRef, { productionRevision: increment(1) });
            
            const entryTotals = calculateProductionEntryTotals(machine, newEntryData);
            const totalProductionFromEntry = entryTotals.production;

            transaction.update(workOrderRef, applyProductionDelta(currentWorkOrder, department.name, entryTotals, 1));

            // AUTOMATIC CAPSULE INVENTORY UPDATE
            if (machine.name.includes('Paketleme')) {
                const kalibre = data.metrics['Kalibre'] as string;
                const paketTipi = data.metrics['Paket Tipi'] as string;
                const adet = Number(data.metrics['Paketlenen Adet']) || Number(data.metrics['Üretim Adedi']) || totalProductionFromEntry;
                const lotNo = (data.metrics['Kapsül Lot'] || data.metrics['Lot No']) as string;

                if (kalibre && paketTipi && adet > 0) {
                    const typeKey = paketTipi === 'Separatör' ? 'Separatör' : 'Bulk';
                    const inventoryId = `${kalibre}_${typeKey}`;
                    const inventoryRef = doc(db, 'capsuleInventory', inventoryId);
                    
                    const inventoryDoc = inventorySnapshot!;
                    if (inventoryDoc.exists()) {
                        transaction.update(inventoryRef, {
                            quantity: increment(adet),
                            lastUpdated: new Date().toISOString()
                        });
                    } else {
                        transaction.set(inventoryRef, {
                            product: kalibre as any,
                            type: typeKey as any,
                            quantity: adet,
                            lastUpdated: new Date().toISOString()
                        });
                    }

                    const logRef = doc(collection(db, 'capsuleInventoryLogs'));
                    transaction.set(logRef, {
                        inventoryId,
                        product: kalibre,
                        type: typeKey,
                        change: adet,
                        reason: 'Üretim',
                        description: `${machine.name} üzerinden üretim girişi. İş Emri: ${currentWorkOrder.id_custom}`,
                        operator: currentUser.name,
                        timestamp: new Date().toISOString(),
                        lotNumber: lotNo
                    });
                }
            }
        });
        
        await _recalculateAndSaveWorkOrder(workOrderId, machines, departments, state.malfunctions, state.downtimes);
        await fetchRecentProductionEntries().catch(error => console.error('Kayıt kaydedildi; liste yenilenemedi.', error));
    } catch (e) {
        console.error("Transaction failed during add production entry: ", e);
        await fetchWorkOrders();
        throw e;
    }
  }, [state, hasPermission, fetchWorkOrders, fetchRecentProductionEntries, _recalculateAndSaveWorkOrder]);

  const updateProductionEntry = React.useCallback(async (entryId: string, updatedData: Partial<Omit<ProductionEntry, 'id' | 'operator'>>, fillingLineRecord?: FillingLineWrite) => {
    if (!hasPermission('manage_production_entries') && !hasPermission('manage_filling_line_records')) throw new Error("Üretim girişlerini düzenleme yetkiniz yok.");
    const entryDoc = await getDoc(doc(db, 'productionEntries', entryId));
    if (!entryDoc.exists()) throw new Error('Bağlı üretim kaydı bulunamadı; güncelleme yapılmadı.');

    const currentEntry = { id: entryDoc.id, ...entryDoc.data() } as ProductionEntry;
    const linkedId = currentEntry.fillingLineRecordId || (entryId.startsWith('filling-line-') ? entryId.slice('filling-line-'.length) : undefined);
    if (linkedId && !fillingLineRecord) throw new Error('Bu kayıt Dolum Hattı Verileri sayfasından düzenlenmelidir.');
    if (fillingLineRecord && (!hasPermission('manage_filling_line_records') || fillingLineRecord.id !== linkedId)) throw new Error('Dolum bağlantısı geçersiz.');
    const machine = state.machines.find(machine => machine.name === (updatedData.machine || currentEntry.machine));
    const definitions = updatedData.metricDefinitionsSnapshot || currentEntry.metricDefinitionsSnapshot || machine?.metricDefinitions || [];
    const metricMachine = machine ? { ...machine, metricDefinitions: definitions } : undefined;
    const metrics = metricMachine ? normalizePackagingQualityMetrics(metricMachine, updatedData.metrics || currentEntry.metrics) : updatedData.metrics || currentEntry.metrics;
    for (const definition of definitions) {
      const value = metrics[definition.name];
      if (definition.required && (value === undefined || String(value).trim() === '')) throw new Error(`Zorunlu alan boş: ${definition.name}`);
      if (definition.type === 'number' && value !== undefined && String(value).trim() !== '' && (!Number.isSafeInteger(Number(value)) || Number(value) < 0)) throw new Error(`Geçersiz adet: ${definition.name}`);
    }
    const timestamp = updatedData.timestamp || currentEntry.timestamp;
    const parsedTimestamp = timestamp ? parseTurkishDate(timestamp) : null;
    if (updatedData.timestamp !== undefined && !parsedTimestamp) throw new Error('Geçersiz giriş tarihi.');
    const synchronizedData = {
      ...updatedData,
      ...(updatedData.metrics ? { metrics, metricDefinitionsSnapshot: definitions } : {}),
      ...(updatedData.timestamp !== undefined && parsedTimestamp ? { queryTimestamp: parsedTimestamp.toISOString() } : {}),
    };

    await runTransaction(db, async transaction => {
      const target = doc(db, 'productionEntries', entryId);
      const latest = await transaction.get(target);
      if (!latest.exists() || JSON.stringify(latest.data()) !== JSON.stringify(entryDoc.data())) throw new Error('Kayıt başka bir işlemde değiştirildi. Yenileyip tekrar deneyin.');
      const orderIds = [...new Set([currentEntry.workOrderId, updatedData.workOrderId].filter(Boolean))] as string[];
      const orderRefs = orderIds.map(id => doc(db, 'workOrders', id));
      const orders = await Promise.all(orderRefs.map(ref => transaction.get(ref)));
      if (orders.some(order => !order.exists())) throw new Error('İş emri bulunamadı.');
      const nextEntry = { ...currentEntry, ...synchronizedData };
      const oldMachine = state.machines.find(machine => machine.name === currentEntry.machine);
      const oldTotals = calculateProductionEntryTotals(oldMachine, currentEntry);
      const newTotals = calculateProductionEntryTotals(machine, nextEntry);
      const stockChanges = productionInventoryDeltas(currentEntry, nextEntry, oldMachine, machine);
      const stockRefs = stockChanges.map(change => doc(db, 'capsuleInventory', change.inventoryId));
      const stocks = await Promise.all(stockRefs.map(ref => transaction.get(ref)));
      transaction.update(target, removeUndefinedFields(synchronizedData));
      if (fillingLineRecord) transaction.update(doc(db, 'fillingLineRecords', fillingLineRecord.id), removeUndefinedFields(fillingLineRecord.data));
      orderRefs.forEach((ref, index) => {
        let order = orders[index].data() as WorkOrder;
        if (orderIds[index] === currentEntry.workOrderId) order = { ...order, ...applyProductionDelta(order, currentEntry.department, oldTotals, -1) };
        if (orderIds[index] === nextEntry.workOrderId) order = { ...order, ...applyProductionDelta(order, nextEntry.department, newTotals, 1) };
        const { produced, scrap, producedByDepartment, scrapByDepartment, salvagedByDepartment, tertiarySalvagedByDepartment } = order;
        transaction.update(ref, removeUndefinedFields({ produced, scrap, producedByDepartment, scrapByDepartment, salvagedByDepartment, tertiarySalvagedByDepartment, productionRevision: increment(1) }));
      });
      stockChanges.forEach((change, index) => {
        if (stocks[index].exists()) transaction.update(stockRefs[index], { quantity: increment(change.quantity), lastUpdated: new Date().toISOString() });
        else transaction.set(stockRefs[index], { product: change.product, type: change.type, quantity: change.quantity, lastUpdated: new Date().toISOString() });
        transaction.set(doc(collection(db, 'capsuleInventoryLogs')), { inventoryId: change.inventoryId, product: change.product, type: change.type, change: change.quantity, reason: 'Manuel Düzeltme', description: `Üretim kaydı düzenlendi: ${entryId}`, operator: state.currentUser?.name || 'Sistem', timestamp: new Date().toISOString(), lotNumber: String(nextEntry.metrics['Kapsül Lot'] || nextEntry.metrics['Lot No'] || '') });
      });
    });

    const workOrderId = updatedData.workOrderId || currentEntry.workOrderId;
    if (workOrderId) {
      await _recalculateAndSaveWorkOrder(
        workOrderId,
        state.machines,
        state.departments,
        state.malfunctions,
        state.downtimes,
      );
    }
    if (currentEntry.workOrderId && currentEntry.workOrderId !== workOrderId) await _recalculateAndSaveWorkOrder(currentEntry.workOrderId, state.machines, state.departments, state.malfunctions, state.downtimes);
    await fetchRecentProductionEntries().catch(error => console.error('Kayıt güncellendi; liste yenilenemedi.', error));
  }, [state, hasPermission, fetchRecentProductionEntries, _recalculateAndSaveWorkOrder]);

  const deleteProductionEntry = React.useCallback(async (entryId: string) => {
      const fillingOnlyDelete = !hasPermission('manage_production_entries') && !hasPermission('manage_filling_line_records');
      if (fillingOnlyDelete && (!entryId.startsWith('filling-line-') || !hasPermission('delete_filling_line_records'))) throw new Error("Üretim girişlerini silme yetkiniz yok.");

      const entryToDeleteDoc = await getDoc(doc(db, 'productionEntries', entryId));
      if (!entryToDeleteDoc.exists()) return;
      const entryToDelete = entryToDeleteDoc.data() as ProductionEntry;
      const linkedId = entryToDelete.fillingLineRecordId || (entryId.startsWith('filling-line-') ? entryId.slice('filling-line-'.length) : undefined);
      const fillingRef = linkedId ? doc(db, 'fillingLineRecords', linkedId) : null;
      const workOrderId = entryToDelete.workOrderId;
      
      if (!workOrderId) {
          const batch = writeBatch(db);
          batch.delete(doc(db, 'productionEntries', entryId));
          if (fillingRef) batch.delete(fillingRef);
          await batch.commit();
          await fetchRecentProductionEntries();
          return;
      }

      const workOrderRef = doc(db, 'workOrders', workOrderId);
      const { machines, departments } = state;
      const machine = machines.find(m => m.name === entryToDelete.machine);
      if(!machine) throw new Error('Makine bilgileri yüklenemedi. Yenileyip tekrar deneyin.');
      const department = departments.find(d => d.name === machine.department) || { name: entryToDelete.department };

      try {
          await runTransaction(db, async (transaction) => {
                const latestEntry = await transaction.get(doc(db, 'productionEntries', entryId));
                if (!latestEntry.exists()) return;
                // Firestore map key order may differ across reads. Compare values,
                // including nested metrics/links, without weakening conflict protection.
                if (!_.isEqual(latestEntry.data(), entryToDeleteDoc.data())) throw new Error('Kayıt değişti. Yenileyip tekrar deneyin.');
                const workOrderDoc = await transaction.get(workOrderRef);
                if (!workOrderDoc.exists()) {
                    throw new Error("Work Order does not exist!");
                }
                const currentWorkOrder = workOrderDoc.data() as WorkOrder;

                transaction.delete(doc(db, 'productionEntries', entryId));
                if (fillingRef) transaction.delete(fillingRef);
                transaction.update(workOrderRef, { productionRevision: increment(1) });
                
                const entryTotals = calculateProductionEntryTotals(machine, entryToDelete);
                const totalProductionFromEntry = entryTotals.production;

                transaction.update(workOrderRef, applyProductionDelta(currentWorkOrder, entryToDelete.department || department.name, entryTotals, -1));

                // REVERSE CAPSULE INVENTORY UPDATE
                if (machine.name.includes('Paketleme')) {
                    const kalibre = entryToDelete.metrics['Kalibre'] as string;
                    const paketTipi = entryToDelete.metrics['Paket Tipi'] as string;
                    const adet = totalProductionFromEntry;
                    const lotNo = (entryToDelete.metrics['Kapsül Lot'] || entryToDelete.metrics['Lot No']) as string;

                    if (kalibre && paketTipi && adet > 0) {
                        const typeKey = paketTipi === 'Separatör' ? 'Separatör' : 'Bulk';
                        const inventoryId = `${kalibre}_${typeKey}`;
                        const inventoryRef = doc(db, 'capsuleInventory', inventoryId);
                        
                        transaction.update(inventoryRef, {
                            quantity: increment(-adet),
                            lastUpdated: new Date().toISOString()
                        });

                        const logRef = doc(collection(db, 'capsuleInventoryLogs'));
                        transaction.set(logRef, {
                            inventoryId,
                            product: kalibre,
                            type: typeKey,
                            change: -adet,
                            reason: 'Manuel Düzeltme',
                            description: `Üretim girişi silindi (ID: ${entryId}). Makine: ${machine.name}`,
                            operator: state.currentUser?.name || 'Sistem',
                            timestamp: new Date().toISOString(),
                            lotNumber: lotNo
                        });
                    }
                }
          });
          await _recalculateAndSaveWorkOrder(workOrderId, machines, departments, state.malfunctions, state.downtimes);
          await fetchRecentProductionEntries().catch(error => console.error('Kayıt silindi; liste yenilenemedi.', error));
      } catch (e) {
          console.error("Transaction failed during delete entry: ", e);
          await fetchWorkOrders().catch(() => undefined);
          throw e;
      }
  }, [state, hasPermission, fetchWorkOrders, fetchRecentProductionEntries, _recalculateAndSaveWorkOrder]);

  const recalculateAllWorkOrderTotals = React.useCallback(async () => {
    if (!hasPermission('recalculate_work_order_totals')) return;

    const allWorkOrders = await getItems<WorkOrder>('workOrders');
    const allProductionEntries = await getItems<ProductionEntry>('productionEntries');
    const allMachines = await getItems<Machine>('machines');

    for (const order of allWorkOrders) {
        const newTotals = calculateWorkOrderProductionTotals(order, allProductionEntries, allMachines);
        
        const orderRef = doc(db, "workOrders", order.id);
        await runTransaction(db, async transaction => {
            const latest = await transaction.get(orderRef);
            if (!latest.exists()) return;
            if ((latest.data().productionRevision || 0) !== ((order as WorkOrder & { productionRevision?: number }).productionRevision || 0)) throw new Error('Üretim kayıtları hesaplama sırasında değişti. Yeniden hesaplamayı tekrar başlatın.');
            if (Object.entries(newTotals).every(([field, value]) => _.isEqual(latest.data()[field], value))) return;
            transaction.update(orderRef, newTotals);
        });
    }
    
    // The existing work-order listener receives changes without resetting its date filter.
  }, [hasPermission]);


  const addMachine = React.useCallback(async (data: Omit<Machine, 'id' | 'status'>) => {
    if (!hasPermission('add_machine')) return;
    const newMachineData = {
        name: data.name,
        department: data.department,
        metricDefinitions: withMetricIds(ensureMachineMetricContract(data)).metricDefinitions,
        hourlyCapacity: data.hourlyCapacity,
        imageUrl: data.imageUrl,
        status: 'Aktif' as const,
        sortOrder: data.sortOrder || 999,
    };
    await addItem<Machine>('machines', newMachineData);
  }, [hasPermission]);
  
  const updateMachine = React.useCallback(async (machineId: string, updates: Partial<Omit<Machine, 'id' | 'name'>>) => {
    if (!hasPermission('edit_machine')) throw new Error('Makine düzenleme yetkiniz yok.');
    const machine = state.machines.find(machine => machine.id === machineId);
    if (!machine) throw new Error('Makine bilgisi yüklenmedi. Yenileyip tekrar deneyin.');
    if (!updates.metricDefinitions && !updates.department) { await updateItem('machines', machineId, updates); return; }
    const configurations = await getDocs(collection(db, 'fillingLineConfigurations'));
    const candidates = new Map(configurations.docs.map(item => [item.id, { ref: item.ref, config: item.data() as FillingLineConfiguration }]));
    Object.keys(fillingLineProcessConfigs).forEach(id => { if (!candidates.has(id)) candidates.set(id, { ref: doc(db, 'fillingLineConfigurations', id), config: defaultFillingLineConfiguration(id) }); });
    const linked = [...candidates.values()].filter(item => [machine.department, updates.department].filter(Boolean).includes(item.config.departmentName) || item.config.productionMachineName === machine.name);
    const peerIds = state.machines.filter(peer => peer.id !== machineId && [machine.department, updates.department].filter(Boolean).includes(peer.department)).map(peer => peer.id);
    await runTransaction(db, async transaction => {
      const target = doc(db, 'machines', machineId);
      const [latest, configDocs, peerDocs] = await Promise.all([
        transaction.get(target), Promise.all(linked.map(item => transaction.get(item.ref))), Promise.all(peerIds.map(id => transaction.get(doc(db, 'machines', id)))),
      ]);
      if (!latest.exists()) throw new Error('Makine bulunamadı.');
      const current = withMetricIds({ ...latest.data(), id: machineId } as Machine);
      if (updates.metricSchemaRevision !== undefined && updates.metricSchemaRevision !== (current.metricSchemaRevision || 0)) throw new Error('Metrikler başka bir kullanıcı tarafından değiştirildi. Yenileyip tekrar deneyin.');
      const after = withMetricIds(ensureMachineMetricContract({ ...current, ...updates }));
      if (new Set(after.metricDefinitions.map(metric => metric.id)).size !== after.metricDefinitions.length || new Set(after.metricDefinitions.map(metric => metric.name.trim().toLocaleLowerCase('tr-TR'))).size !== after.metricDefinitions.length) throw new Error('Metrik adları ve kimlikleri benzersiz olmalıdır.');
      const configChanges = configDocs.map((item, index) => {
        const config = item.exists() ? item.data() as FillingLineConfiguration : linked[index].config;
        if (after.department !== current.department && config.departmentName === current.department) throw new Error('Makine bağlı dolum tablosundan ayrılıyor. Önce tablo bölüm bağlantısını düzenleyin.');
        const peers = peerDocs.filter(item => item.exists() && item.data().department === config.departmentName).map(item => withMetricIds({ ...item.data(), id: item.id } as Machine));
        return { ref: linked[index].ref, exists: item.exists(), config, fields: synchronizeMetricFields(config.fields, current, after, peers), legacyFields: config.legacyFields || config.fields };
      });
      transaction.update(target, removeUndefinedFields({ ...updates, metricDefinitions: after.metricDefinitions, metricSchemaRevision: (current.metricSchemaRevision || 0) + 1 }));
      configChanges.forEach(change => {
        const data = removeUndefinedFields({ ...change.config, fields: change.fields, legacyFields: change.legacyFields, updatedAt: new Date().toISOString() });
        if (change.exists) transaction.update(change.ref, data); else transaction.set(change.ref, data);
      });
    });
  }, [hasPermission, state.machines]);

  const updateMachineOrder = React.useCallback(async (machines: Machine[]) => {
    if (!hasPermission('manage_categories')) return;
    const batch = writeBatch(db);
    machines.forEach((machine, index) => {
      const machineRef = doc(db, 'machines', machine.id);
      batch.update(machineRef, { sortOrder: index });
    });
    await batch.commit();
  }, [hasPermission]);

  const deleteMachine = React.useCallback(async (machineId: string) => {
      if (!hasPermission('delete_machine')) return { success: false, error: "Yetkiniz yok." };
      try {
          await deleteItem('machines', machineId);
          return { success: true };
      } catch (error: any) {
          return { success: false, error: "Makine silinirken bir hata oluştu." };
      }
  }, [hasPermission]);

  const copyMachine = React.useCallback(async (originalMachineId: string, newMachineName: string) => {
      if (!hasPermission('add_machine')) return { success: false, error: "Yetkiniz yok." };
      if (state.machines.some(m => m.name.toLowerCase() === newMachineName.toLowerCase())) {
          return { success: false, error: "Bu makine adı zaten mevcut." };
      }

      const originalMachine = state.machines.find(m => m.id === originalMachineId);
      if (!originalMachine) {
          return { success: false, error: "Kopyalanacak orijinal makine bulunamadı." };
      }

      const newMachineData: Omit<Machine, 'id'> = {
          name: newMachineName,
          department: originalMachine.department,
          metricDefinitions: withMetricIds(ensureMachineMetricContract({ ...originalMachine, name: newMachineName })).metricDefinitions || [],
          hourlyCapacity: originalMachine.hourlyCapacity,
          imageUrl: originalMachine.imageUrl,
          status: 'Aktif',
          sortOrder: (originalMachine.sortOrder || 998) + 1,
      };

      try {
          await addItem<Machine>('machines', newMachineData);
          return { success: true };
      } catch (error: any) {
          console.error("Error copying machine:", error);
          return { success: false, error: "Makine kopyalanırken bir hata oluştu." };
      }
  }, [hasPermission, state.machines]);

  const addUser = React.useCallback(async (data: Omit<User, 'id' | 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines' | 'reportConfigs'> & { password_DO_NOT_USE_IN_REAL_APP: string}) => {
    if (!hasPermission('add_user')) return { success: false, error: "Yetkiniz yok." };
    const { email, password_DO_NOT_USE_IN_REAL_APP, name, role, loginId } = data;
    if (!canManageLowerRole(state.currentUser, role, state.roles)) return { success: false, error: "Yalnızca alt rollere kullanıcı ekleyebilirsiniz." };
    try {
        if (state.currentUser?.role !== 'Admin') assertPermissionDelegation({}, normalizeIncomingQualityPermissions(state.roles.find(item => item.id === role)?.permissions || {}), hasPermission);
        const emailTrimmed = email.trim();
        const userCredential = await createUserWithEmailAndPassword(auth, emailTrimmed, password_DO_NOT_USE_IN_REAL_APP);
        const newUserProfileData: Omit<User, 'id'> = {
            name,
            email: emailTrimmed,
            role,
            avatar: "https://placehold.co/40x40.png",
            fallback: name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2),
            lastLogin: new Date().toLocaleString('tr-TR'),
            assignedMachines: [],
            reportConfigs: {},
            loginId: loginId || undefined,
        };
        await createUserProfile(userCredential.user.uid, newUserProfileData);
        return { success: true };
    } catch (error: any) {
        let message = "Kullanıcı oluşturulurken bir hata oluştu.";
        if (error.code === 'auth/email-already-in-use') {
            message = "Bu e-posta adresi zaten kullanımda.";
        } else if (error.code === 'auth/weak-password') {
            message = "Şifre en az 6 karakter olmalıdır.";
        } else if (error.code === 'auth/invalid-email') {
            message = "Geçersiz e-posta adresi.";
        }
        return { success: false, error: message };
    }
  }, [hasPermission, state.currentUser, state.roles]);
  
  const updateUser = React.useCallback(async (uid: string, updatedData: Partial<Pick<User, 'name' | 'role' | 'avatar' | 'loginId'>>) => {
    if (!hasPermission('edit_user')) return;

    const userToUpdate = state.users.find(u => u.id === uid);
    if (!userToUpdate) throw new Error("Kullanıcı bulunamadı.");
    if (state.currentUser?.role !== 'Admin') {
      if (uid !== state.currentUser?.id) assertLowerRole(state.currentUser, userToUpdate.role, state.roles);
      if (updatedData.role && updatedData.role !== userToUpdate.role) {
        if (uid === state.currentUser?.id) throw new Error('Kendi rolünüzü değiştiremezsiniz.');
        assertLowerRole(state.currentUser, updatedData.role, state.roles);
        const before = normalizeIncomingQualityPermissions({ ...(state.roles.find(item => item.id === userToUpdate.role)?.permissions || {}), ...(userToUpdate.customPermissions || {}) });
        const after = normalizeIncomingQualityPermissions({ ...(state.roles.find(item => item.id === updatedData.role)?.permissions || {}), ...(userToUpdate.customPermissions || {}) });
        assertPermissionDelegation(before, after, hasPermission);
      }
    }
    if (updatedData.role && userToUpdate && updatedData.role !== userToUpdate.role && !hasPermission('manage_roles')) {
        throw new Error("Kullanıcının rolünü değiştirmek için rol yönetme yetkisi gerekir.");
    }
    if (updatedData.role && userToUpdate.role === 'Admin' && updatedData.role !== 'Admin') {
        console.error("SECURITY: Attempted to change the role of an Admin user, which is not allowed.");
        return;
    }

    const updates: Partial<User> = { ...updatedData };
    if (updatedData.name) {
       updates.fallback = updatedData.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2);
    }
    if (updatedData.role === 'Admin') {
        updates.assignedMachines = [];
    }
    
    await updateItem('users', uid, updates);
    if(state.currentUser?.id === uid) {
      setState(prev => ({ ...prev, currentUser: { ...prev.currentUser!, ...updates } as User }));
    }
  }, [hasPermission, state.users, state.currentUser, state.roles]);
  
  const updateUserReportConfig = React.useCallback(async (config: User['reportConfigs']) => {
    const currentUser = state.currentUser;
    if (!currentUser) return;
    const mergedConfig = { ...(currentUser.reportConfigs || {}), ...(config || {}) };
    await updateItem('users', currentUser.id, { reportConfigs: mergedConfig });
    setState(prev => ({ ...prev, currentUser: { ...prev.currentUser!, reportConfigs: mergedConfig }}));
  }, [state.currentUser]);

  const deleteUser = React.useCallback(async (uid: string) => {
    if (!hasPermission('delete_user')) return { success: false, error: "Yetkiniz yok." };
    if (uid === state.currentUser?.id || !canManageLowerRole(state.currentUser, state.users.find(item => item.id === uid)?.role, state.roles)) return { success: false, error: "Yalnızca alt rollerdeki kullanıcıları silebilirsiniz." };
    try {
      const deletedUser = state.users.find(item => item.id === uid);
      await deleteItem('users', uid);
      void logAuditEvent({
        action: 'delete',
        module: 'permissions',
        entityId: uid,
        entityLabel: deletedUser?.name || uid,
        summary: `Kullanıcı silindi (${deletedUser?.name || uid})`,
        actor: state.currentUser,
      });
      return { success: true };
    } catch (error) {
      console.error("Error deleting user profile:", error);
      return { success: false, error: "Kullanıcı silinirken bir hata oluştu." };
    }
  }, [hasPermission, state.currentUser, state.users, state.roles]);
  
  const updatePassword = React.useCallback(async (newPassword: string) => {
    const user = auth.currentUser;
    if (!user) return { success: false, error: "Önce giriş yapmalısınız." };
    try {
        await firebaseUpdatePassword(user, newPassword);
        return { success: true };
    } catch (error: any) {
        console.error("Firebase password update error:", error.code);
        let message = "Şifre güncellenirken bir hata oluştu.";
        if (error.code === 'auth/weak-password') {
            message = "Şifre en az 6 karakter olmalıdır.";
        } else if (error.code === 'auth/requires-recent-login') {
            message = "Bu hassas bir işlemdir. Lütfen tekrar giriş yapıp deneyin.";
        }
        return { success: false, error: message };
    }
  }, []);

  const updateUserMachineAuth = React.useCallback(async (userId: string, assignedMachines: string[]) => {
      if (!hasPermission('assign_machine_auth')) throw new Error('Makine yetkisi verme izniniz yok.');
      assertLowerRole(state.currentUser, state.users.find(item => item.id === userId)?.role, state.roles);
      await updateItem('users', userId, { assignedMachines });
  }, [hasPermission, state.currentUser, state.users, state.roles]);

  const updateUserCustomPermissions = React.useCallback(async (userId: string, customPermissions: Partial<Record<Permission, boolean>>) => {
      if (!hasPermission('manage_roles')) throw new Error('Yetki yönetme izniniz yok.');
      const target = state.users.find(item => item.id === userId);
      assertLowerRole(state.currentUser, target?.role, state.roles);
      if (state.currentUser?.role !== 'Admin') {
        const rolePermissions = state.roles.find(item => item.id === target?.role)?.permissions || {};
        assertPermissionDelegation(normalizeIncomingQualityPermissions({ ...rolePermissions, ...(target?.customPermissions || {}) }),
          normalizeIncomingQualityPermissions({ ...rolePermissions, ...customPermissions }), hasPermission);
      }
      await updateItem('users', userId, { customPermissions });
      void logAuditEvent({
        action: 'permission',
        module: 'permissions',
        entityId: userId,
        entityLabel: target?.name || userId,
        summary: `Kullanıcı özel yetkileri güncellendi (${target?.name || userId})`,
        actor: state.currentUser,
      });
      setState(prev => ({
          ...prev,
          users: prev.users.map(u => u.id === userId ? { ...u, customPermissions } : u),
          currentUser: prev.currentUser?.id === userId ? { ...prev.currentUser, customPermissions } : prev.currentUser
      }));
  }, [hasPermission, state.currentUser, state.users, state.roles]);
  
  const addRole = React.useCallback(async (roleName: string) => {
      if (!hasPermission('manage_roles')) return { success: false, error: "Yetkiniz yok." };
      if (state.roles.some(r => r.id.toLowerCase() === roleName.toLowerCase())) {
          return { success: false, error: "Bu rol zaten mevcut." };
      }
      const highestSortOrder = Math.max(...state.roles.map(r => Number(r.sortOrder)).filter(Number.isFinite), 0);
      if (!canManageLowerRole(state.currentUser, roleName, [...state.roles, { id: roleName, sortOrder: highestSortOrder + 1, permissions: {} }])) return { success: false, error: "Rol sıralamanız belirlenemedi." };
      await setDoc(doc(db, 'roles', roleName), { permissions: {}, sortOrder: highestSortOrder + 1 });
      return { success: true };
  }, [hasPermission, state.roles, state.currentUser]);
  
  const deleteRole = React.useCallback(async (roleId: string) => {
      if (!hasPermission('manage_roles')) return { success: false, error: "Yetkiniz yok." };
      if (roleId === 'Admin' || !canManageLowerRole(state.currentUser, roleId, state.roles)) return { success: false, error: "Yalnızca alt rolleri silebilirsiniz." };
      if (state.users.some(u => u.role === roleId)) {
          return { success: false, error: "Bu role atanmış kullanıcılar varken rol silinemez." };
      }
      await deleteItem('roles', roleId);
      return { success: true };
  }, [hasPermission, state.users, state.roles, state.currentUser]);

  const updateRolePermissions = React.useCallback(async (roleId: string, permissions: Role['permissions']) => {
    if (!hasPermission('manage_roles') || roleId === 'Admin') throw new Error('Bu rolün yetkilerini değiştiremezsiniz.');
    assertLowerRole(state.currentUser, roleId, state.roles);
    if (state.currentUser?.role !== 'Admin') assertPermissionDelegation(normalizeIncomingQualityPermissions(state.roles.find(item => item.id === roleId)?.permissions || {}), normalizeIncomingQualityPermissions(permissions), hasPermission);
    await updateItem('roles', roleId, { permissions });
    void logAuditEvent({
      action: 'permission',
      module: 'permissions',
      entityId: roleId,
      entityLabel: roleId,
      summary: `Rol yetkileri güncellendi (${roleId})`,
      actor: state.currentUser,
    });
  }, [hasPermission, state.currentUser, state.roles]);

  const updateRoleOrder = React.useCallback(async (roles: Role[]) => {
    if (!hasPermission('manage_roles')) throw new Error('Rol yönetme izniniz yok.');
    if (roles.length !== state.roles.length || new Set(roles.map(role => role.id)).size !== roles.length || roles.some(role => !state.roles.some(item => item.id === role.id))) throw new Error('Rol listesi değişti; sayfayı yenileyin.');
    if (state.currentUser?.role !== 'Admin') {
      const expected = [...state.roles].sort((a,b) => Number(a.sortOrder) - Number(b.sortOrder) || a.id.localeCompare(b.id));
      if (roles.some((role, index) => role.id !== expected[index].id)) throw new Error('Rol sıralamasını yalnızca Admin değiştirebilir.');
      const batch = writeBatch(db);
      const changed = roles.filter(role => !permissionMapsEqual(state.roles.find(item => item.id === role.id)!.permissions || {}, role.permissions || {}));
      for (const role of changed) {
        assertLowerRole(state.currentUser, role.id, state.roles);
        assertPermissionDelegation(normalizeIncomingQualityPermissions(state.roles.find(item => item.id === role.id)!.permissions || {}), normalizeIncomingQualityPermissions(role.permissions || {}), hasPermission);
        batch.update(doc(db, 'roles', role.id), { permissions: role.permissions || {} });
      }
      if (changed.length) await batch.commit();
      setState(previous => ({ ...previous, roles: previous.roles.map(role => {
        const updated = changed.find(item => item.id === role.id);
        return updated ? { ...role, permissions: updated.permissions } : role;
      }) }));
      return;
    }
    const batch = writeBatch(db);
    const updatedRoles = roles.map((role, index) => {
      const roleRef = doc(db, 'roles', role.id);
      // Permission and order changes are committed in one batch. This prevents
      // a realtime snapshot from restoring an older permission set after a reorder.
      const roleUpdates = role.id === 'Admin'
        ? { sortOrder: index }
        : { sortOrder: index, permissions: role.permissions || {} };
      batch.update(roleRef, roleUpdates);
      return { ...role, sortOrder: index };
    });
    await batch.commit();
    // Immediately update local state so the new order persists without waiting for onSnapshot
    setState(prev => ({ ...prev, roles: updatedRoles }));
  }, [hasPermission, state.currentUser, state.roles]);

  const updateRoleColor = React.useCallback(async (roleId: string, color: string) => {
    if (!hasPermission('manage_roles')) throw new Error('Rol yönetme izniniz yok.');
    assertLowerRole(state.currentUser, roleId, state.roles);
    const roleRef = doc(db, 'roles', roleId);
    await updateDoc(roleRef, { color });
  }, [hasPermission, state.currentUser, state.roles]);
  
  const addCategory = React.useCallback(async (data: Omit<Category, 'id'>) => {
    if (!hasPermission('manage_categories')) return;
    await addItem<Category>('categories', data);
  }, [hasPermission]);
  
  const updateCategory = React.useCallback(async (categoryId: string, updates: Partial<Category>) => {
    if (!hasPermission('manage_categories')) return;
    await updateItem('categories', categoryId, updates);
  }, [hasPermission]);

  const updateCategoryOrder = React.useCallback(async (categories: Category[]) => {
    if (!hasPermission('manage_categories')) return;
    const batch = writeBatch(db);
    categories.forEach((cat, index) => {
      const catRef = doc(db, 'categories', cat.id);
      batch.update(catRef, { sortOrder: index });
    });
    await batch.commit();
  }, [hasPermission]);

  const deleteCategory = React.useCallback(async (categoryId: string) => {
      if (!hasPermission('manage_categories')) return { success: false, error: "Yetkiniz yok." };
      await deleteItem('categories', categoryId);
      return { success: true };
  }, [hasPermission]);

  const addHat = React.useCallback(async (data: Omit<Hat, 'id'>) => {
    if (!hasPermission('manage_hats')) return;
    await addItem<Hat>('hats', data);
  }, [hasPermission]);
  
  const updateHat = React.useCallback(async (hatId: string, updates: Partial<Hat>) => {
    if (!hasPermission('manage_hats')) return;
    await updateItem('hats', hatId, updates);
  }, [hasPermission]);
  
  const updateHatOrder = React.useCallback(async (hats: Hat[]) => {
    if (!hasPermission('manage_hats')) return;
    const batch = writeBatch(db);
    hats.forEach((hat, index) => {
        const hatRef = doc(db, 'hats', hat.id);
        batch.update(hatRef, { sortOrder: index });
    });
    await batch.commit();
  }, [hasPermission]);

  const deleteHat = React.useCallback(async (hatId: string) => {
      if (!hasPermission('manage_hats')) return { success: false, error: "Yetkiniz yok." };
      await deleteItem('hats', hatId);
      return { success: true };
  }, [hasPermission]);

  const addDepartment = React.useCallback(async (data: Omit<Department, 'id'>) => {
    if (!hasPermission('manage_departments')) return;
    await addItem<Department>('departments', data);
  }, [hasPermission]);
  
  const updateDepartment = React.useCallback(async (departmentId: string, updates: Partial<Department>) => {
    if (!hasPermission('manage_departments')) return;
    await updateItem('departments', departmentId, updates);
  }, [hasPermission]);

  const updateDepartmentOrder = React.useCallback(async (departments: Department[]) => {
    if (!hasPermission('manage_departments')) return;
    const batch = writeBatch(db);
    departments.forEach((dept, index) => {
      const deptRef = doc(db, 'departments', dept.id);
      batch.update(deptRef, { sortOrder: index });
    });
    await batch.commit();
  }, [hasPermission]);

  const deleteDepartment = React.useCallback(async (departmentId: string) => {
      if (!hasPermission('manage_departments')) return { success: false, error: "Yetkiniz yok." };
      await deleteItem('departments', departmentId);
      return { success: true };
  }, [hasPermission]);
  
  const addAnnouncement = React.useCallback(async (text: string) => {
    const currentUser = state.currentUser;
    if (!currentUser) return;
    if (!hasPermission('manage_announcements')) return;
    const newAnnouncementData = {
        text,
        authorName: currentUser.name,
        authorEmail: currentUser.email,
        authorRole: currentUser.role,
        timestamp: new Date().toISOString(),
    };
    await addItem<Announcement>('announcements', newAnnouncementData);
  }, [state.currentUser, hasPermission]);

  const deleteAnnouncement = React.useCallback(async (announcementId: string) => {
      if (!hasPermission('manage_announcements')) return;
      await deleteItem('announcements', announcementId);
  }, [hasPermission]);
  
  const markAnnouncementsAsRead = React.useCallback(async () => {
    const currentUser = state.currentUser;
    if (!currentUser || !currentUser.id) return;
    const newTimestamp = new Date().toISOString();
    await updateItem('users', currentUser.id, { lastReadAnnouncementsTimestamp: newTimestamp });
  }, [state.currentUser]);
  
  const addShipment = React.useCallback(async (data: Omit<Shipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp' | 'status' | 'qcTechnicianName' | 'qcTechnicianEmail' | 'qcTimestamp' | 'qcNotes' | 'capsuleFactoryApproverName' | 'capsuleFactoryApproverEmail' | 'capsuleFactoryApprovalTimestamp'>) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('create_shipments')) throw new Error('Sevkiyat planı oluşturma yetkiniz bulunmuyor.');
    const now = new Date().toISOString();
    const providedPallets = Array.isArray(data.pallets) && data.pallets.length > 0 ? data.pallets : null;
    const requestedPalletCount = providedPallets ? providedPallets.length : Math.max(1, Math.floor(data.palletCount || 1));
    const pallets: ShipmentPallet[] = providedPallets
      ? providedPallets.map((pallet, index) => ({
          ...pallet,
          id: pallet.id || createShipmentEntityId('PAL'),
          code: pallet.code || `PLT-${data.workOrderNumber}-${String(index + 1).padStart(2, '0')}`,
          name: pallet.name || `Palet ${index + 1}`,
          qrToken: pallet.qrToken || createCupShipmentQrToken(),
          witnessSampleCount: pallet.witnessSampleCount ?? 0,
          allocations: (pallet.allocations || []).map(alloc => ({
            ...alloc,
            id: alloc.id || createShipmentEntityId('BOX'),
            createdAt: alloc.createdAt || now,
            createdBy: alloc.createdBy || currentUser.name,
          })),
          createdAt: pallet.createdAt || now,
          workflowStatus: pallet.workflowStatus || 'Hazırlanıyor',
        }))
      : Array.from({ length: requestedPalletCount }, (_, index) => ({
          id: createShipmentEntityId('PAL'),
          code: `PLT-${data.workOrderNumber}-${String(index + 1).padStart(2, '0')}`,
          name: `Palet ${index + 1}`,
          qrToken: createCupShipmentQrToken(),
          witnessSampleCount: 0,
          allocations: [],
          createdAt: now,
          workflowStatus: 'Hazırlanıyor',
        }));
    const normalizedLots: ShipmentLot[] = (data.lots || []).map(lot => ({
      ...lot,
      id: lot.id || createShipmentEntityId('LOT'),
      createdAt: lot.createdAt || now,
      createdBy: lot.createdBy || currentUser.name,
    }));
    const initialActivity: ShipmentActivity = {
      id: createShipmentEntityId('SHA'),
      action: 'plan_created',
      timestamp: now,
      userName: currentUser.name,
      detail: providedPallets
        ? `Excel’den ${requestedPalletCount} paletli ve ${normalizedLots.length} lotlu sevkiyat planı yüklendi.`
        : `${requestedPalletCount} paletli sevkiyat planı oluşturuldu.`,
    };
    const newShipmentData = {
      ...data,
      schemaVersion: 2 as const,
      productName: data.productName || data.product || '',
      palletCount: requestedPalletCount,
      lots: normalizedLots,
      pallets,
      activityHistory: [initialActivity],
      operatorName: currentUser.name,
      operatorEmail: currentUser.email,
      submissionTimestamp: now,
      status: 'Hazırlanıyor' as const,
      qcTechnicianName: null,
      qcTechnicianEmail: null,
      qcTimestamp: null,
      qcNotes: null,
      capsuleFactoryApproverName: null,
      capsuleFactoryApproverEmail: null,
      capsuleFactoryApprovalTimestamp: null,
    };
    const createdShipment = await addItem<Shipment>('shipments', newShipmentData);
    return createdShipment.id;
  }, [state.currentUser, hasShipmentPermission]);
  
  const reviewShipment = React.useCallback(async (shipmentId: string, decision: Shipment['status'], notes: string) => {
      const currentUser = state.currentUser;
      if (!currentUser) return;
    if (!hasPermission('review_shipments')) return;
      const updates = {
          status: decision,
          qcNotes: notes,
          qcTechnicianName: currentUser.name,
          qcTechnicianEmail: currentUser.email,
          qcTimestamp: new Date().toISOString(),
      };
      await updateItem('shipments', shipmentId, updates);
  }, [state.currentUser, hasPermission]);

  const updateShipment = React.useCallback(async (shipmentId: string, updates: Partial<Omit<Shipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp'>>) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('edit_shipments')) throw new Error('Sevkiyat bilgilerini düzenleme yetkiniz bulunmuyor.');
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const nextWorkOrderNumber = updates.workOrderNumber?.trim() || shipment.workOrderNumber;
      const workOrderChanged = nextWorkOrderNumber !== shipment.workOrderNumber;
      const pallets = workOrderChanged ? (shipment.pallets || []).map((pallet, index) => {
        const parsedSequence = Number(pallet.code.split('-').pop());
        const sequence = Number.isFinite(parsedSequence) ? parsedSequence : index + 1;
        return { ...pallet, code: `PLT-${nextWorkOrderNumber}-${String(sequence).padStart(2, '0')}` };
      }) : shipment.pallets;
      const now = new Date().toISOString();
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'), action: 'shipment_updated', timestamp: now,
        userName: currentUser.name, detail: workOrderChanged ? `İş emri ${shipment.workOrderNumber} → ${nextWorkOrderNumber} olarak güncellendi.` : 'Sevkiyat bilgileri güncellendi.',
      };
      transaction.update(shipmentRef, removeUndefinedFields({
        ...updates,
        workOrderNumber: nextWorkOrderNumber,
        pallets,
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      }));
    });
  }, [state.currentUser, hasShipmentPermission]);

  const deleteShipment = React.useCallback(async (shipmentId: string) => {
      if (!hasShipmentPermission('delete_shipments')) return;
      const target = state.shipments.find(s => s.id === shipmentId);
      await deleteItem('shipments', shipmentId);
      void logAuditEvent({
        action: 'delete',
        module: 'shipments',
        entityId: shipmentId,
        entityLabel: target?.shipmentName || target?.workOrderNumber || shipmentId,
        summary: `Sevkiyat silindi (${target?.shipmentName || target?.productName || shipmentId})`,
        actor: state.currentUser,
      });
  }, [hasShipmentPermission, state.shipments, state.currentUser]);

  const initializeShipmentPalletPlan = React.useCallback(async (shipmentId: string) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('edit_shipments')) throw new Error('Sevkiyat planını başlatma yetkiniz bulunmuyor.');
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      if (shipment.schemaVersion === 2 && shipment.pallets?.length) return;
      const now = new Date().toISOString();
      const count = Math.max(1, Math.floor(shipment.palletCount || 1));
      const pallets: ShipmentPallet[] = Array.from({ length: count }, (_, index) => ({
        id: createShipmentEntityId('PAL'),
        code: `PLT-${shipment.workOrderNumber}-${String(index + 1).padStart(2, '0')}`,
        name: `Palet ${index + 1}`,
        qrToken: createCupShipmentQrToken(),
        witnessSampleCount: 0,
        allocations: [],
        createdAt: now,
        workflowStatus: 'Hazırlanıyor',
      }));
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'), action: 'plan_initialized', timestamp: now,
        userName: currentUser.name, detail: `Eski sevkiyat kaydı ${count} paletli plana dönüştürüldü.`,
      };
      transaction.update(shipmentRef, {
        schemaVersion: 2,
        productName: shipment.productName || shipment.product || '',
        lots: shipment.lots || [],
        pallets,
        palletCount: pallets.length,
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
    });
  }, [state.currentUser, hasShipmentPermission]);

  const addShipmentLot = React.useCallback(async (shipmentId: string, data: Pick<ShipmentLot, 'lotNumber' | 'productName' | 'quantity' | 'witnessSampleCount' | 'notes'>) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('edit_shipments')) throw new Error('Lot ekleme yetkiniz bulunmuyor.');
    const lotNumber = data.lotNumber.trim();
    const productName = data.productName.trim();
    if (!lotNumber || !productName) throw new Error('Lot numarası ve ürün adı zorunludur.');
    if (!Number.isFinite(data.quantity) || data.quantity <= 0) throw new Error('Lot miktarı sıfırdan büyük olmalıdır.');
    if (!Number.isFinite(data.witnessSampleCount || 0) || (data.witnessSampleCount || 0) < 0) throw new Error('Şahit numune adedi sıfır veya daha büyük olmalıdır.');
    if ((data.witnessSampleCount || 0) > data.quantity) throw new Error('Şahit numune adedi lot toplamından fazla olamaz.');
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const lots = shipment.lots || [];
      if (lots.some(lot => lot.lotNumber.toLocaleLowerCase('tr-TR') === lotNumber.toLocaleLowerCase('tr-TR'))) {
        throw new Error('Bu lot sevkiyat planında zaten bulunuyor.');
      }
      const now = new Date().toISOString();
      const lot: ShipmentLot = removeUndefinedFields({
        id: createShipmentEntityId('LOT'), lotNumber, productName,
        quantity: Math.floor(data.quantity), witnessSampleCount: Math.floor(data.witnessSampleCount || 0), notes: data.notes?.trim(), createdAt: now, createdBy: currentUser.name,
      }) as ShipmentLot;
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'), action: 'lot_added', timestamp: now,
        userName: currentUser.name, detail: `${lotNumber} lotu ${lot.quantity.toLocaleString('tr-TR')} adet ve ${(lot.witnessSampleCount || 0).toLocaleString('tr-TR')} şahit numune olarak eklendi.`,
      };
      transaction.update(shipmentRef, {
        lots: [...lots, lot],
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
    });
  }, [state.currentUser, hasShipmentPermission]);

  const updateShipmentLot = React.useCallback(async (shipmentId: string, lotId: string, data: Pick<ShipmentLot, 'lotNumber' | 'productName' | 'quantity' | 'witnessSampleCount' | 'notes'>) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('edit_shipments')) throw new Error('Lot düzenleme yetkiniz bulunmuyor.');
    const lotNumber = data.lotNumber.trim();
    const productName = data.productName.trim();
    const quantity = Math.floor(data.quantity);
    if (!lotNumber || !productName) throw new Error('Lot numarası ve ürün adı zorunludur.');
    if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Lot miktarı sıfırdan büyük olmalıdır.');
    if (!Number.isFinite(data.witnessSampleCount || 0) || (data.witnessSampleCount || 0) < 0) throw new Error('Şahit numune adedi sıfır veya daha büyük olmalıdır.');
    if ((data.witnessSampleCount || 0) > quantity) throw new Error('Şahit numune adedi lot toplamından fazla olamaz.');
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const lots = shipment.lots || [];
      const currentLot = lots.find(item => item.id === lotId);
      if (!currentLot) throw new Error('Lot kaydı bulunamadı.');
      if (lots.some(lot => lot.id !== lotId && lot.lotNumber.toLocaleLowerCase('tr-TR') === lotNumber.toLocaleLowerCase('tr-TR'))) {
        throw new Error('Bu lot numarası sevkiyat planında zaten bulunuyor.');
      }
      const allocatedQuantity = (shipment.pallets || [])
        .flatMap(pallet => pallet.allocations)
        .filter(allocation => allocation.lotId === lotId)
        .reduce((sum, allocation) => sum + allocation.totalQuantity, 0);
      if (quantity < allocatedQuantity) {
        throw new Error(`Lot miktarı paletlere dağıtılmış ${allocatedQuantity.toLocaleString('tr-TR')} adetten az olamaz.`);
      }
      const updatedLot = removeUndefinedFields({
        ...currentLot,
        lotNumber,
        productName,
        quantity,
        witnessSampleCount: Math.floor(data.witnessSampleCount || 0),
        notes: data.notes?.trim(),
      }) as ShipmentLot;
      const affectedPallets = (shipment.pallets || []).map(pallet => {
        if (!pallet.allocations.some(allocation => allocation.lotId === lotId)) return pallet;
        const updated = {
          ...pallet,
          allocations: pallet.allocations.map(allocation => allocation.lotId === lotId
            ? { ...allocation, lotNumber, productName }
            : allocation),
        };
        return resetShipmentPalletWorkflow(updated);
      });
      const now = new Date().toISOString();
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'), action: 'lot_updated', timestamp: now,
        userName: currentUser.name, detail: `${currentLot.lotNumber} lotu güncellendi. Bu lotu içeren paletlerin işlem onayları sıfırlandı.`,
      };
      transaction.update(shipmentRef, {
        lots: lots.map(item => item.id === lotId ? updatedLot : item),
        pallets: affectedPallets,
        status: 'Hazırlanıyor',
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
    });
  }, [state.currentUser, hasShipmentPermission]);

  const deleteShipmentLot = React.useCallback(async (shipmentId: string, lotId: string) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('delete_shipments')) throw new Error('Lot kaldırma yetkiniz bulunmuyor.');
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const lot = shipment.lots?.find(item => item.id === lotId);
      if (!lot) throw new Error('Lot kaydı bulunamadı.');
      const allocated = (shipment.pallets || []).some(pallet => pallet.allocations.some(allocation => allocation.lotId === lotId));
      if (allocated) throw new Error('Paletlere dağıtılmış bir lot kaldırılamaz. Önce kolileri paletten çıkarın.');
      const now = new Date().toISOString();
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'), action: 'lot_removed', timestamp: now,
        userName: currentUser.name, detail: `${lot.lotNumber} lotu plandan kaldırıldı.`,
      };
      transaction.update(shipmentRef, {
        lots: (shipment.lots || []).filter(item => item.id !== lotId),
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
    });
  }, [state.currentUser, hasShipmentPermission]);

  const addShipmentPallet = React.useCallback(async (shipmentId: string) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('edit_shipments')) throw new Error('Palet ekleme yetkiniz bulunmuyor.');
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const pallets = shipment.pallets || [];
      const sequence = pallets.reduce((maximum, pallet) => {
        const value = Number(pallet.code.split('-').pop());
        return Number.isFinite(value) ? Math.max(maximum, value) : maximum;
      }, 0) + 1;
      const now = new Date().toISOString();
      const pallet: ShipmentPallet = {
        id: createShipmentEntityId('PAL'), code: `PLT-${shipment.workOrderNumber}-${String(sequence).padStart(2, '0')}`,
        name: `Palet ${sequence}`, qrToken: createCupShipmentQrToken(), witnessSampleCount: 0,
        allocations: [], createdAt: now, workflowStatus: 'Hazırlanıyor',
      };
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'), action: 'pallet_added', timestamp: now,
        userName: currentUser.name, detail: `${pallet.name} eklendi.`,
      };
      transaction.update(shipmentRef, {
        schemaVersion: 2,
        pallets: [...pallets, pallet],
        palletCount: pallets.length + 1,
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
    });
  }, [state.currentUser, hasShipmentPermission]);

  const deleteShipmentPallet = React.useCallback(async (shipmentId: string, palletId: string) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('delete_shipments')) throw new Error('Palet kaldırma yetkiniz bulunmuyor.');
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const pallet = shipment.pallets?.find(item => item.id === palletId);
      if (!pallet) throw new Error('Palet bulunamadı.');
      const pallets = (shipment.pallets || []).filter(item => item.id !== palletId);
      const now = new Date().toISOString();
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'), action: 'pallet_removed', timestamp: now,
        userName: currentUser.name, detail: `${pallet.name}, üzerindeki ${pallet.allocations.reduce((sum, item) => sum + item.boxCount, 0)} koliyle birlikte kaldırıldı; lot miktarları tekrar dağıtıma açıldı.`,
      };
      transaction.update(shipmentRef, {
        pallets,
        palletCount: pallets.length,
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
    });
  }, [state.currentUser, hasShipmentPermission]);

  const updateShipmentPallet = React.useCallback(async (shipmentId: string, palletId: string, updates: Partial<Pick<ShipmentPallet, 'witnessSampleCount' | 'witnessSamplesByLot' | 'witnessSamplesCollectedByLot' | 'notes' | 'approvalForm'>>) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('edit_shipments')) throw new Error('Palet bilgilerini düzenleme yetkiniz bulunmuyor.');
    if (updates.witnessSampleCount !== undefined && (!Number.isFinite(updates.witnessSampleCount) || updates.witnessSampleCount < 0)) throw new Error('Şahit numune sayısı geçerli değil.');
    if (updates.approvalForm?.netWeightKg != null && (!Number.isFinite(updates.approvalForm.netWeightKg) || updates.approvalForm.netWeightKg < 0)) throw new Error('Net ağırlık geçerli değil.');
    if (updates.approvalForm?.grossWeightKg != null && (!Number.isFinite(updates.approvalForm.grossWeightKg) || updates.approvalForm.grossWeightKg < 0)) throw new Error('Brüt ağırlık geçerli değil.');
    if (updates.approvalForm?.netWeightKg != null && updates.approvalForm?.grossWeightKg != null && updates.approvalForm.grossWeightKg < updates.approvalForm.netWeightKg) throw new Error('Brüt ağırlık net ağırlıktan küçük olamaz.');
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const pallets = shipment.pallets || [];
      const pallet = pallets.find(item => item.id === palletId);
      if (!pallet) throw new Error('Palet bulunamadı.');
      const sampleChanges = Object.entries(updates.witnessSamplesByLot || {});
      const palletLotIds = new Set(pallet.allocations.map(item => item.lotId));
      if (sampleChanges.some(([lotId, count]) => !palletLotIds.has(lotId) || !Number.isSafeInteger(count) || count < 0)) {
        throw new Error('Şahit numune adedi geçersiz veya lot artık bu palette değil.');
      }
      const collectionChanges = Object.entries(updates.witnessSamplesCollectedByLot || {});
      if (collectionChanges.some(([lotId, checked]) => !palletLotIds.has(lotId) || typeof checked !== 'boolean')) {
        throw new Error('Şahit numune durumu geçersiz veya lot artık bu palette değil.');
      }
      const changedChecks = collectionChanges.filter(([lotId, checked]) => (pallet.witnessSamplesCollectedByLot?.[lotId] === true) !== checked);
      if (collectionChanges.length && !changedChecks.length && Object.keys(updates).length === 1) return;
      const collected = new Set(Object.keys(pallet.witnessSamplesCollectedByLot || {}).filter(lotId => palletLotIds.has(lotId) && pallet.witnessSamplesCollectedByLot?.[lotId] === true));
      for (const [lotId, checked] of changedChecks) {
        if (checked) collected.add(lotId); else collected.delete(lotId);
      }
      const now = new Date().toISOString();
      const updatedPallet: ShipmentPallet = removeUndefinedFields({
        ...pallet,
        ...(updates.witnessSampleCount !== undefined ? { witnessSampleCount: Math.floor(updates.witnessSampleCount) } : {}),
        ...(sampleChanges.length ? { witnessSamplesByLot: { ...pallet.witnessSamplesByLot, ...Object.fromEntries(sampleChanges) } } : {}),
        ...(changedChecks.length ? { witnessSamplesCollectedByLot: Object.fromEntries([...collected].map(lotId => [lotId, true])) } : {}),
        ...(updates.notes !== undefined ? { notes: updates.notes.trim() } : {}),
        ...(updates.approvalForm !== undefined ? {
          approvalForm: {
            receiver: updates.approvalForm.receiver?.trim() || '',
            netWeightKg: updates.approvalForm.netWeightKg ?? null,
            grossWeightKg: updates.approvalForm.grossWeightKg ?? null,
            updatedAt: now,
            updatedBy: currentUser.name,
          },
        } : {}),
      }) as ShipmentPallet;
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'), action: 'pallet_updated', timestamp: now,
        userName: currentUser.name, detail: changedChecks.length
          ? `${pallet.name} · ${changedChecks.map(([lotId, checked]) => `${pallet.allocations.find(item => item.lotId === lotId)?.lotNumber || lotId}: ${checked ? 'şahit numune alındı' : 'şahit numune işareti kaldırıldı'}`).join(' · ')}`
          : `${pallet.name} bilgileri güncellendi.`,
      };
      transaction.update(shipmentRef, {
        pallets: pallets.map(item => item.id === palletId ? updatedPallet : item),
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
    });
  }, [state.currentUser, hasShipmentPermission]);

  const updateShipmentPalletStatus = React.useCallback(async (shipmentId: string, palletId: string | readonly ShipmentExitTarget[], status: ShipmentPalletStatus, notes?: string) => {
    const currentUser = state.currentUser;
    if (!currentUser) throw new Error('Oturum bilgisi bulunamadı.');
    if (typeof palletId !== 'string' && status !== 'Fabrikadan Çıkış Yapıldı') throw new Error('Toplu kayıt yalnızca fabrika çıkışı için kullanılabilir.');
    const isQualityAction = status === 'Kalite Onaylandı' || status === 'Kalite Reddedildi';
    const requiredPermission: Permission = status === 'Üretim Tamamlandı'
      ? 'complete_shipment_production'
      : status === 'Depoya Sevk Edildi'
        ? 'dispatch_shipments_to_warehouse'
        : status === 'Fabrikadan Çıkış Yapıldı'
          ? 'complete_shipments_exit'
          : 'edit_shipments';
    if (isQualityAction ? !hasPermission('review_shipments') : !hasShipmentPermission(requiredPermission)) {
      throw new Error(isQualityAction ? 'Kalite kontrol işlemi için yetkiniz bulunmuyor.' : 'Bu palet durumunu değiştirme yetkiniz bulunmuyor.');
    }
    const qualityNotes = notes?.trim() || '';
    if (status === 'Kalite Reddedildi' && !qualityNotes) throw new Error('Kalite reddi için açıklama zorunludur.');
    const notice = status === 'Üretim Tamamlandı' || status === 'Depoya Sevk Edildi'
      ? await prepareWorkflowNotification(currentUser, 'shipment', shipmentId) : null;
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const pallets = shipment.pallets || [];
      if (typeof palletId !== 'string') {
        const now = new Date().toISOString();
        const updated = recordBulkPalletExit(pallets, palletId, now, currentUser.name);
        const selectedIds = new Set(palletId.map(target => target.id));
        const activities: ShipmentActivity[] = updated.filter(item => selectedIds.has(item.id)).map(item => ({
          id: createShipmentEntityId('SHA'), action: 'pallet_workflow_updated', timestamp: now,
          userName: currentUser.name, detail: `${item.name}: Fabrikadan Çıkış Yapıldı (toplu kayıt)`,
        }));
        transaction.update(shipmentRef, {
          pallets: updated, status: shipmentStatusFromPallets(updated),
          activityHistory: [...(shipment.activityHistory || []), ...activities].slice(-200),
        });
        return;
      }
      const pallet = pallets.find(item => item.id === palletId);
      if (!pallet) throw new Error('Palet bulunamadı.');
      const currentStatus = pallet.workflowStatus || 'Hazırlanıyor';
      if (status === 'Üretim Tamamlandı') {
        if (!pallet.allocations.length) throw new Error('İçeriği boş bir palet üretim tamamlandı olarak işaretlenemez.');
        if (!['Hazırlanıyor', 'Kalite Reddedildi'].includes(currentStatus)) throw new Error('Bu palet üretim tamamlama aşamasında değil.');
      }
      if (isQualityAction && currentStatus !== 'Üretim Tamamlandı') throw new Error('Kalite kontrolünden önce üretim tamamlanmalıdır.');
      if (status === 'Depoya Sevk Edildi' && currentStatus !== 'Kalite Onaylandı') throw new Error('Depoya sevkten önce kalite kontrol onayı gereklidir.');
      if (status === 'Fabrikadan Çıkış Yapıldı' && currentStatus !== 'Depoya Sevk Edildi') throw new Error('Fabrika çıkışından önce palet depoya sevk edilmelidir.');

      const now = new Date().toISOString();
      let updatedPallet: ShipmentPallet = { ...pallet, workflowStatus: status };
      if (status === 'Üretim Tamamlandı') {
        updatedPallet = {
          ...resetShipmentPalletWorkflow(pallet), workflowStatus: status,
          productionCompletedAt: now, productionCompletedBy: currentUser.name,
        };
      } else if (isQualityAction) {
        updatedPallet = {
          ...pallet, workflowStatus: status, qualityCheckedAt: now,
          qualityCheckedBy: currentUser.name, qualityNotes: qualityNotes || null,
          warehouseDispatchedAt: null, warehouseDispatchedBy: null,
          factoryExitedAt: null, factoryExitedBy: null,
        };
      } else if (status === 'Depoya Sevk Edildi') {
        updatedPallet = { ...pallet, workflowStatus: status, warehouseDispatchedAt: now, warehouseDispatchedBy: currentUser.name };
      } else if (status === 'Fabrikadan Çıkış Yapıldı') {
        updatedPallet = { ...pallet, workflowStatus: status, factoryExitedAt: now, factoryExitedBy: currentUser.name };
      }
      const updatedPallets = pallets.map(item => item.id === palletId ? updatedPallet : item);
      const shipmentStatus = shipmentStatusFromPallets(updatedPallets);
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'), action: 'pallet_workflow_updated', timestamp: now,
        userName: currentUser.name, detail: `${pallet.name}: ${status}${qualityNotes ? ` — ${qualityNotes}` : ''}`,
      };
      transaction.update(shipmentRef, {
        pallets: updatedPallets,
        status: shipmentStatus,
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
      notice?.write(transaction, shipment, { ...shipment, pallets: updatedPallets, status: shipmentStatus });
    });
    notice?.dispatch();
  }, [state.currentUser, hasPermission, hasShipmentPermission]);

  const revertShipmentPalletStatus = React.useCallback(async (shipmentId: string, palletId: string, reason: string) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('revert_shipment_workflow')) throw new Error('Sevkiyat işlemini geri alma yetkiniz bulunmuyor.');
    const normalizedReason = reason.trim();
    if (!normalizedReason) throw new Error('Geri alma nedeni zorunludur.');

    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const pallets = shipment.pallets || [];
      const pallet = pallets.find(item => item.id === palletId);
      if (!pallet) throw new Error('Palet bulunamadı.');

      const currentStatus = pallet.workflowStatus || 'Hazırlanıyor';
      let previousStatus: ShipmentPalletStatus;
      let revertedPallet: ShipmentPallet;

      if (currentStatus === 'Fabrikadan Çıkış Yapıldı') {
        previousStatus = 'Depoya Sevk Edildi';
        revertedPallet = { ...pallet, workflowStatus: previousStatus, factoryExitedAt: null, factoryExitedBy: null };
      } else if (currentStatus === 'Depoya Sevk Edildi') {
        previousStatus = 'Kalite Onaylandı';
        revertedPallet = { ...pallet, workflowStatus: previousStatus, warehouseDispatchedAt: null, warehouseDispatchedBy: null, factoryExitedAt: null, factoryExitedBy: null };
      } else if (currentStatus === 'Kalite Onaylandı' || currentStatus === 'Kalite Reddedildi') {
        previousStatus = 'Üretim Tamamlandı';
        revertedPallet = { ...pallet, workflowStatus: previousStatus, qualityCheckedAt: null, qualityCheckedBy: null, qualityNotes: null, warehouseDispatchedAt: null, warehouseDispatchedBy: null, factoryExitedAt: null, factoryExitedBy: null };
      } else if (currentStatus === 'Üretim Tamamlandı') {
        previousStatus = 'Hazırlanıyor';
        revertedPallet = { ...pallet, workflowStatus: previousStatus, productionCompletedAt: null, productionCompletedBy: null, qualityCheckedAt: null, qualityCheckedBy: null, qualityNotes: null, warehouseDispatchedAt: null, warehouseDispatchedBy: null, factoryExitedAt: null, factoryExitedBy: null };
      } else {
        throw new Error('Hazırlanıyor durumundaki palet için geri alınacak bir işlem bulunmuyor.');
      }

      const updatedPallets = pallets.map(item => item.id === palletId ? revertedPallet : item);
      const allExited = updatedPallets.length > 0 && updatedPallets.every(item => item.workflowStatus === 'Fabrikadan Çıkış Yapıldı');
      const anyRejected = updatedPallets.some(item => item.workflowStatus === 'Kalite Reddedildi');
      const allQualityApproved = updatedPallets.length > 0 && updatedPallets.every(item => ['Kalite Onaylandı', 'Depoya Sevk Edildi', 'Fabrikadan Çıkış Yapıldı'].includes(item.workflowStatus || 'Hazırlanıyor'));
      const shipmentStatus: Shipment['status'] = allExited ? 'Sevk Edildi' : anyRejected ? 'Reddedildi' : allQualityApproved ? 'Onaylandı' : 'Hazırlanıyor';
      const now = new Date().toISOString();
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'), action: 'pallet_workflow_reverted', timestamp: now,
        userName: currentUser.name,
        detail: `${pallet.name}: ${currentStatus} → ${previousStatus}. Geri alma nedeni: ${normalizedReason}`,
      };

      transaction.update(shipmentRef, {
        pallets: updatedPallets,
        status: shipmentStatus,
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
    });
  }, [state.currentUser, hasShipmentPermission]);

  const allocateShipmentBoxes = React.useCallback(async (shipmentId: string, palletId: string, lotId: string, boxCount: number, quantityPerBox: number) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('edit_shipments')) throw new Error('Koli dağıtma yetkiniz bulunmuyor.');
    if (![boxCount, quantityPerBox, boxCount * quantityPerBox].every(value => Number.isSafeInteger(value) && value > 0)) throw new Error('Koli sayısı ve koli başı adet pozitif tam sayı olmalıdır.');
    const normalizedBoxCount = boxCount;
    const normalizedQuantityPerBox = quantityPerBox;
    if (normalizedBoxCount <= 0 || normalizedQuantityPerBox <= 0) throw new Error('Koli sayısı ve koli başı adet sıfırdan büyük olmalıdır.');
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const lot = shipment.lots?.find(item => item.id === lotId);
      if (!lot) throw new Error('Lot bulunamadı.');
      const pallets = shipment.pallets || [];
      const pallet = pallets.find(item => item.id === palletId);
      if (!pallet) throw new Error('Palet bulunamadı.');
      const allocatedQuantity = pallets.flatMap(item => item.allocations).filter(item => item.lotId === lotId).reduce((sum, item) => sum + item.totalQuantity, 0);
      const requestedQuantity = normalizedBoxCount * normalizedQuantityPerBox;
      if (requestedQuantity > lot.quantity - allocatedQuantity) throw new Error('Dağıtılmak istenen adet lotun kalan miktarından büyük.');
      const now = new Date().toISOString();
      const allocation: ShipmentPalletAllocation = {
        id: createShipmentEntityId('BOX'), lotId, lotNumber: lot.lotNumber, productName: lot.productName,
        boxCount: normalizedBoxCount, quantityPerBox: normalizedQuantityPerBox, totalQuantity: requestedQuantity,
        createdAt: now, createdBy: currentUser.name,
      };
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'), action: 'boxes_added', timestamp: now,
        userName: currentUser.name, detail: `${lot.lotNumber} lotundan ${normalizedBoxCount} koli / ${requestedQuantity.toLocaleString('tr-TR')} adet ${pallet.name} üzerine yerleştirildi.`,
      };
      transaction.update(shipmentRef, {
        pallets: pallets.map(item => item.id === palletId ? resetShipmentPalletWorkflow({ ...item, allocations: [...item.allocations, allocation] }) : item),
        status: 'Hazırlanıyor',
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
    });
  }, [state.currentUser, hasShipmentPermission]);

  const saveShipmentPalletBoxes = React.useCallback(async (shipmentId: string, palletId: string, input: PalletBoxesInput) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('edit_shipments')) throw new Error('Palet içeriğini düzenleme yetkiniz bulunmuyor.');
    const newLotId = createShipmentEntityId('LOT');
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const now = new Date().toISOString();
      const change = planPalletBoxesChange(shipment, palletId, input, { newLotId, now, userName: currentUser.name });
      if (!change) return;
      const { old, allocation } = change;
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'), action: old ? 'boxes_updated' : 'boxes_added', timestamp: now, userName: currentUser.name,
        detail: old
          ? `${change.pallet.name}: ${old.lotNumber} / ${old.boxCount} koli / ${old.totalQuantity} adet → ${allocation.lotNumber} / ${allocation.boxCount} koli / ${allocation.totalQuantity} adet. Palet onayları sıfırlandı.`
          : `${change.pallet.name} üzerine ${allocation.lotNumber} lotundan ${allocation.boxCount} koli / ${allocation.totalQuantity} adet doğrudan eklendi.`,
      };
      transaction.update(shipmentRef, {
        lots: change.lots,
        pallets: (shipment.pallets || []).map(item => item.id === palletId ? resetShipmentPalletWorkflow(change.pallet) : item),
        status: 'Hazırlanıyor',
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
    });
  }, [state.currentUser, hasShipmentPermission]);

  const saveShipmentMixedBox = React.useCallback(async (shipmentId: string, palletId: string, input: MixedBoxInput) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('edit_shipments')) throw new Error('Palet içeriğini düzenleme yetkiniz bulunmuyor.');
    const lotIds = input.items.map(() => createShipmentEntityId('LOT'));
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const now = new Date().toISOString();
      const change = planMixedBoxAddition(shipment, palletId, input, { createLotId: index => lotIds[index] || createShipmentEntityId('LOT'), now, userName: currentUser.name });
      if (!change) return;
      const totalQty = change.allocations.reduce((sum, item) => sum + item.totalQuantity, 0);
      const summary = change.allocations.map(item => `${item.lotNumber} (${item.totalQuantity.toLocaleString('tr-TR')} adet)`).join(' + ');
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'),
        action: 'boxes_added',
        timestamp: now,
        userName: currentUser.name,
        detail: `${change.pallet.name} üzerine 1 karışık koli eklendi: ${summary} = ${totalQty.toLocaleString('tr-TR')} adet.`,
      };
      transaction.update(shipmentRef, {
        lots: change.lots,
        pallets: (shipment.pallets || []).map(item => item.id === palletId ? resetShipmentPalletWorkflow(change.pallet) : item),
        status: 'Hazırlanıyor',
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
    });
  }, [state.currentUser, hasShipmentPermission]);

  const removeShipmentBoxes = React.useCallback(async (shipmentId: string, palletId: string, lotId: string, boxCount: number) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('edit_shipments')) throw new Error('Koli çıkarma yetkiniz bulunmuyor.');
    const requestedCount = Number(boxCount.toFixed(4));
    if (!Number.isFinite(requestedCount) || requestedCount <= 0) throw new Error('Çıkarılacak koli sayısı sıfırdan büyük olmalıdır.');
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const pallets = shipment.pallets || [];
      const pallet = pallets.find(item => item.id === palletId);
      if (!pallet) throw new Error('Palet bulunamadı.');
      const availableCount = Number(pallet.allocations.filter(item => item.lotId === lotId).reduce((sum, item) => sum + item.boxCount, 0).toFixed(4));
      if (requestedCount > availableCount + 0.0001) throw new Error('Çıkarılacak koli sayısı paletteki koli sayısından büyük.');
      let remaining = requestedCount;
      let removedQuantity = 0;
      const allocations = [...pallet.allocations];
      for (let index = allocations.length - 1; index >= 0 && remaining > 0.0001; index -= 1) {
        const allocation = allocations[index];
        if (allocation.lotId !== lotId) continue;
        const removeCount = Math.min(remaining, allocation.boxCount);
        remaining = Number((remaining - removeCount).toFixed(4));
        if (Math.abs(removeCount - allocation.boxCount) < 0.0001) {
          removedQuantity += allocation.totalQuantity;
          allocations.splice(index, 1);
        } else {
          const removedFromAllocation = Math.round(removeCount * allocation.quantityPerBox);
          removedQuantity += removedFromAllocation;
          const nextBoxCount = Number((allocation.boxCount - removeCount).toFixed(4));
          allocations[index] = {
            ...allocation,
            boxCount: nextBoxCount,
            totalQuantity: Math.max(0, allocation.totalQuantity - removedFromAllocation),
          };
        }
      }
      const lot = shipment.lots?.find(item => item.id === lotId);
      const now = new Date().toISOString();
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'), action: 'boxes_removed', timestamp: now,
        userName: currentUser.name, detail: `${lot?.lotNumber || 'Lot'} için ${requestedCount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli / ${removedQuantity.toLocaleString('tr-TR')} adet ${pallet.name} üzerinden çıkarıldı.`,
      };
      transaction.update(shipmentRef, {
        pallets: pallets.map(item => item.id === palletId ? resetShipmentPalletWorkflow({ ...item, allocations }) : item),
        status: 'Hazırlanıyor',
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
    });
  }, [state.currentUser, hasShipmentPermission]);

  const transferShipmentBoxes = React.useCallback(async (shipmentId: string, fromPalletId: string, toPalletId: string, lotId: string, boxCount: number) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasShipmentPermission('edit_shipments')) throw new Error('Koli taşıma yetkiniz bulunmuyor.');
    if (fromPalletId === toPalletId) throw new Error('Kaynak ve hedef palet aynı olamaz.');
    const requestedCount = Number(boxCount.toFixed(4));
    if (!Number.isFinite(requestedCount) || requestedCount <= 0) throw new Error('Taşınacak koli sayısı sıfırdan büyük olmalıdır.');
    await runTransaction(db, async transaction => {
      const shipmentRef = doc(db, 'shipments', shipmentId);
      const snapshot = await transaction.get(shipmentRef);
      if (!snapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const shipment = snapshot.data() as Shipment;
      const pallets = shipment.pallets || [];
      const fromPallet = pallets.find(item => item.id === fromPalletId);
      const toPallet = pallets.find(item => item.id === toPalletId);
      if (!fromPallet || !toPallet) throw new Error('Kaynak veya hedef palet bulunamadı.');
      const availableCount = Number(fromPallet.allocations.filter(item => item.lotId === lotId).reduce((sum, item) => sum + item.boxCount, 0).toFixed(4));
      if (requestedCount > availableCount + 0.0001) throw new Error('Taşınacak koli sayısı kaynak paletteki koli sayısından büyük.');

      let remaining = requestedCount;
      let movedQuantity = 0;
      let sampleAllocation: ShipmentPalletAllocation | null = null;
      const nextFromAllocations = [...fromPallet.allocations];
      const addedToTarget: ShipmentPalletAllocation[] = [];
      const now = new Date().toISOString();

      for (let index = nextFromAllocations.length - 1; index >= 0 && remaining > 0.0001; index -= 1) {
        const allocation = nextFromAllocations[index];
        if (allocation.lotId !== lotId) continue;
        sampleAllocation = allocation;
        const moveCount = Math.min(remaining, allocation.boxCount);
        remaining = Number((remaining - moveCount).toFixed(4));
        let moveQty: number;
        if (Math.abs(moveCount - allocation.boxCount) < 0.0001) {
          moveQty = allocation.totalQuantity;
          nextFromAllocations.splice(index, 1);
        } else {
          moveQty = Math.round(moveCount * allocation.quantityPerBox);
          const nextBoxCount = Number((allocation.boxCount - moveCount).toFixed(4));
          nextFromAllocations[index] = {
            ...allocation,
            boxCount: nextBoxCount,
            totalQuantity: Math.max(0, allocation.totalQuantity - moveQty),
          };
        }
        movedQuantity += moveQty;
        addedToTarget.push({
          id: createShipmentEntityId('BOX'),
          lotId: allocation.lotId,
          lotNumber: allocation.lotNumber,
          productName: allocation.productName,
          boxCount: moveCount,
          quantityPerBox: moveCount < 1 ? moveQty : allocation.quantityPerBox,
          totalQuantity: moveQty,
          createdAt: now,
          createdBy: currentUser.name,
        });
      }

      const lot = shipment.lots?.find(item => item.id === lotId);
      const lotLabel = lot?.lotNumber || sampleAllocation?.lotNumber || 'Lot';
      const activity: ShipmentActivity = {
        id: createShipmentEntityId('SHA'),
        action: 'boxes_updated',
        timestamp: now,
        userName: currentUser.name,
        detail: `${lotLabel} için ${requestedCount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli / ${movedQuantity.toLocaleString('tr-TR')} adet ${fromPallet.name} → ${toPallet.name} üzerine taşındı.`,
      };

      const nextPallets = pallets.map(item => {
        if (item.id === fromPalletId) return resetShipmentPalletWorkflow({ ...item, allocations: nextFromAllocations });
        if (item.id === toPalletId) return resetShipmentPalletWorkflow({ ...item, allocations: [...item.allocations, ...addedToTarget] });
        return item;
      });

      transaction.update(shipmentRef, {
        pallets: nextPallets,
        status: 'Hazırlanıyor',
        activityHistory: appendShipmentActivity(shipment.activityHistory, activity),
      });
    });
  }, [state.currentUser, hasShipmentPermission]);

  const addCupShipment = React.useCallback(async (data: Partial<Omit<CupShipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp'>>) => {
    const currentUser = state.currentUser;
    if (!currentUser) return;
    if (!hasPermission('create_cup_shipment')) return;
    const newShipmentData: Partial<CupShipment> = {
      ...data,
      operatorName: currentUser.name,
      operatorEmail: currentUser.email,
      submissionTimestamp: new Date().toISOString(),
      queryTimestamp: new Date().toISOString(),
      qrToken: createCupShipmentQrToken(),
      qrCreatedAt: new Date().toISOString(),
      status: 'Onay Bekliyor' as const,
    };
    
    const cleanData = removeUndefinedFields(newShipmentData);
    const newRef = doc(collection(db, 'cupShipments'));
    const notification = await prepareWorkflowNotification(currentUser, 'cup', newRef.id);
    const batch = writeBatch(db);
    batch.set(newRef, cleanData); notification.write(batch, null, cleanData);
    await batch.commit(); notification.dispatch();
    void logAuditEvent({
      action: 'create',
      module: 'shipments',
      entityId: newRef.id,
      entityLabel: data.lotNumber || data.productName,
      summary: `Cup/Örs sevkiyatı oluşturuldu (${data.productName}${data.lotNumber ? ` · Lot: ${data.lotNumber}` : ''})`,
      actor: currentUser,
    });

    // Send notification to Google Chat
    const webhookUrl = "https://chat.googleapis.com/v1/spaces/AAQAaxDwdQA/messages?key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI&token=PUF3os2Hjh7Ewr80hPHB0jKZHHIVFdLLTggqh-nIEWQ";
    if (webhookUrl) {
        const payload = {
            "text": `*Yeni Cup/Örs Sevkiyatı Oluşturuldu*\n\n*Ürün:* ${data.productName}\n*Lot No:* ${data.lotNumber}\n*Miktar:* ${data.quantity} kg\n*Operatör:* ${currentUser.name}\n\nKalite kontrol onayı bekleniyor.`
        };
        try {
            await fetch(webhookUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json; charset=UTF-8' },
                body: JSON.stringify(payload),
            });
        } catch (error) {
            console.error("Failed to send Google Chat notification:", error);
        }
    }
  }, [state.currentUser, hasPermission]);

  const reviewCupShipment = React.useCallback(async (
    shipmentId: string,
    decision: 'Onaylandı' | 'Reddet' | 'Beklemede',
    notes: string,
    source: 'manual' | 'qr' = 'manual',
    expectedStatus?: CupShipment['status']
  ) => {
    const currentUser = state.currentUser;
    if (!currentUser) throw new Error('İşlem yapabilmek için oturum açmalısınız.');
    if (decision === 'Reddet' && !notes.trim()) {
      throw new Error('Reddetme nedeni zorunludur.');
    }
    
    const canReviewQc = hasPermission('review_cup_shipment_qc');
    const canReviewKf = hasPermission('review_cup_shipment_kf');
    const canReviewConditional = hasPermission('review_cup_shipment_conditional');

    const shipmentRef = doc(db, 'cupShipments', shipmentId);
    const notification = await prepareWorkflowNotification(currentUser, 'cup', shipmentId);
    await runTransaction(db, async (transaction) => {
      const shipmentSnapshot = await transaction.get(shipmentRef);
      if (!shipmentSnapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');

      const shipment = { id: shipmentSnapshot.id, ...shipmentSnapshot.data() } as CupShipment;
      if (expectedStatus && shipment.status !== expectedStatus) {
        throw new Error(`Kayıt başka bir kullanıcı tarafından güncellendi. Güncel durum: ${shipment.status}`);
      }
      const timestamp = new Date().toISOString();
      let step: 'qc' | 'kk_conditional' | 'kf' | 'kf_conditional';
      let updates: Partial<CupShipment> = {};

      switch (shipment.status) {
        case 'Onay Bekliyor':
        case 'Beklemede':
          if (!canReviewQc) throw new Error('Kalite kontrol onay yetkiniz bulunmuyor.');
          step = 'qc';
          updates = {
            qcNotes: notes.trim(),
            qcTechnicianName: currentUser.name,
            qcTechnicianEmail: currentUser.email,
            qcTimestamp: timestamp,
            isQcApproved: decision === 'Onaylandı' ? true : decision === 'Reddet' ? false : null,
            status: decision === 'Onaylandı'
              ? 'Kapsül Fabrikası Onayı Bekliyor'
              : decision === 'Reddet'
                ? 'Şartlı Kabul Bekliyor (KK)'
                : 'Beklemede',
          };
          break;
        case 'Şartlı Kabul Bekliyor (KK)':
          if (!canReviewConditional) throw new Error('Şartlı kabul yetkiniz bulunmuyor.');
          if (decision === 'Beklemede') throw new Error('Bu aşamada beklemeye alma işlemi yapılamaz.');
          step = 'kk_conditional';
          updates = {
            kkConditionalApproverName: currentUser.name,
            kkConditionalApproverEmail: currentUser.email,
            kkConditionalApprovalTimestamp: timestamp,
            kkConditionalApprovalNotes: notes.trim(),
            isKkConditionalApproved: decision === 'Onaylandı',
            status: decision === 'Onaylandı' ? 'Kapsül Fabrikası Onayı Bekliyor' : 'Reddedildi',
          };
          break;
        case 'Kapsül Fabrikası Onayı Bekliyor':
          if (!canReviewKf) throw new Error('Kapsül fabrikası onay yetkiniz bulunmuyor.');
          if (decision === 'Beklemede') throw new Error('Bu aşamada beklemeye alma işlemi yapılamaz.');
          step = 'kf';
          updates = {
            kfNotes: notes.trim(),
            capsuleFactoryApproverName: currentUser.name,
            capsuleFactoryApproverEmail: currentUser.email,
            capsuleFactoryApprovalTimestamp: timestamp,
            isKfApproved: decision === 'Onaylandı',
            status: decision === 'Onaylandı' ? 'Onaylandı' : 'Şartlı Kabul Bekliyor (KF)',
          };
          break;
        case 'Şartlı Kabul Bekliyor (KF)':
          if (!canReviewConditional) throw new Error('Şartlı kabul yetkiniz bulunmuyor.');
          if (decision === 'Beklemede') throw new Error('Bu aşamada beklemeye alma işlemi yapılamaz.');
          step = 'kf_conditional';
          updates = {
            kfConditionalApproverName: currentUser.name,
            kfConditionalApproverEmail: currentUser.email,
            kfConditionalApprovalTimestamp: timestamp,
            kfConditionalApprovalNotes: notes.trim(),
            isKfConditionalApproved: decision === 'Onaylandı',
            status: decision === 'Onaylandı' ? 'Onaylandı' : 'Reddedildi',
          };
          break;
        default:
          throw new Error(`Bu kayıt zaten sonuçlandırılmış veya durumu değişmiştir: ${shipment.status}`);
      }

      const nextStatus = updates.status as CupShipment['status'];
      notification.write(transaction, shipment, { ...shipment, ...updates });
      transaction.update(shipmentRef, {
        ...updates,
        approvalHistory: arrayUnion({
          id: crypto.randomUUID(),
          timestamp,
          userName: currentUser.name,
          userEmail: currentUser.email,
          action: decision,
          step,
          fromStatus: shipment.status,
          toStatus: nextStatus,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
          source,
        }),
      });
    });
    notification.dispatch();
  }, [state.currentUser, hasPermission]);

  const ensureCupShipmentQr = React.useCallback(async (shipmentId: string) => {
    const currentUser = state.currentUser;
    if (!currentUser) throw new Error('QR kod oluşturmak için oturum açmalısınız.');

    const canUseCupShipmentQr = [
      'create_cup_shipment',
      'edit_cup_shipment',
      'review_cup_shipment_qc',
      'review_cup_shipment_kf',
      'review_cup_shipment_conditional',
      'revert_cup_shipment_status',
      'override_cup_shipment_status',
    ].some(permission => hasPermission(permission as Permission));
    if (!canUseCupShipmentQr) throw new Error('QR kod oluşturma yetkiniz bulunmuyor.');

    const shipmentRef = doc(db, 'cupShipments', shipmentId);
    return runTransaction(db, async (transaction) => {
      const shipmentSnapshot = await transaction.get(shipmentRef);
      if (!shipmentSnapshot.exists()) throw new Error('Sevkiyat kaydı bulunamadı.');
      const existingToken = shipmentSnapshot.data().qrToken as string | undefined;
      if (existingToken) return existingToken;

      const qrToken = createCupShipmentQrToken();
      transaction.update(shipmentRef, {
        qrToken,
        qrCreatedAt: new Date().toISOString(),
      });
      return qrToken;
    });
  }, [state.currentUser, hasPermission]);
  
  const updateCupShipment = React.useCallback(async (shipmentId: string, updates: Partial<CupShipment>) => {
    if (!hasPermission('edit_cup_shipment')) return;
    if ('status' in updates) await updateWorkflowRecord(state.currentUser!, 'cup', shipmentId, updates);
    else await updateItem('cupShipments', shipmentId, updates);
  }, [hasPermission, state.currentUser]);

  const deleteCupShipment = React.useCallback(async (shipmentId: string) => {
      if (!hasPermission('delete_cup_shipment')) return;
      await deleteItem('cupShipments', shipmentId);
  }, [hasPermission]);
  
  const revertCupShipmentStatus = React.useCallback(async (shipmentId: string) => {
    if (!hasPermission('revert_cup_shipment_status') && !hasPermission('override_cup_shipment_status')) return;
    const shipment = state.cupShipments.find(s => s.id === shipmentId);
    if (!shipment) return;
    
    let updates: Partial<CupShipment> = {};

    switch (shipment.status) {
      case 'Beklemede':
      case 'Şartlı Kabul Bekliyor (KK)':
        // Geri QC kontrolüne çek, o aşamadaki verileri sil
        updates = {
          status: 'Onay Bekliyor',
          isQcApproved: null,
          qcTechnicianName: null,
          qcTechnicianEmail: null,
          qcTimestamp: null,
          qcNotes: null
        };
        break;

      case 'Kapsül Fabrikası Onayı Bekliyor':
        // Eğer yönetici şartlı onayından geldiyse yönetici aşamasına, direkt onaydan geldiyse QC aşamasına çek
        if (shipment.isKkConditionalApproved === true) {
          updates = {
            status: 'Şartlı Kabul Bekliyor (KK)',
            isKkConditionalApproved: null,
            kkConditionalApproverName: null,
            kkConditionalApproverEmail: null,
            kkConditionalApprovalTimestamp: null,
            kkConditionalApprovalNotes: null
          };
        } else {
          updates = {
            status: 'Onay Bekliyor',
            isQcApproved: null,
            qcTechnicianName: null,
            qcTechnicianEmail: null,
            qcTimestamp: null,
            qcNotes: null
          };
        }
        break;

      case 'Şartlı Kabul Bekliyor (KF)':
        // KF reddi geri al, KF onay bekliyor durumuna dön
        updates = {
          status: 'Kapsül Fabrikası Onayı Bekliyor',
          isKfApproved: null,
          capsuleFactoryApproverName: null,
          capsuleFactoryApproverEmail: null,
          capsuleFactoryApprovalTimestamp: null,
          kfNotes: null
        };
        break;

      case 'Onaylandı':
        // KF yöneticisinden mi yoksa direkt KF onayından mı geldi?
        if (shipment.isKfConditionalApproved === true) {
          updates = {
            status: 'Şartlı Kabul Bekliyor (KF)',
            isKfConditionalApproved: null,
            kfConditionalApproverName: null,
            kfConditionalApproverEmail: null,
            kfConditionalApprovalTimestamp: null,
            kfConditionalApprovalNotes: null
          };
        } else {
          updates = {
            status: 'Kapsül Fabrikası Onayı Bekliyor',
            isKfApproved: null,
            capsuleFactoryApproverName: null,
            capsuleFactoryApproverEmail: null,
            capsuleFactoryApprovalTimestamp: null,
            kfNotes: null
          };
        }
        break;

      case 'Reddedildi':
        // Hangi aşamada reddedildiyse o şartlı kabul aşamasına dön
        if (shipment.isKfConditionalApproved === false) {
          updates = {
            status: 'Şartlı Kabul Bekliyor (KF)',
            isKfConditionalApproved: null,
            kfConditionalApproverName: null,
            kfConditionalApproverEmail: null,
            kfConditionalApprovalTimestamp: null,
            kfConditionalApprovalNotes: null
          };
        } else if (shipment.isKkConditionalApproved === false) {
          updates = {
            status: 'Şartlı Kabul Bekliyor (KK)',
            isKkConditionalApproved: null,
            kkConditionalApproverName: null,
            kkConditionalApproverEmail: null,
            kkConditionalApprovalTimestamp: null,
            kkConditionalApprovalNotes: null
          };
        }
        break;
    }

    if (Object.keys(updates).length > 0) {
        await updateWorkflowRecord(state.currentUser!, 'cup', shipmentId, updates);
    }
  }, [hasPermission, state.cupShipments, state.currentUser]);

  // Mold Logs
  const addMoldLog = React.useCallback(async (data: Partial<Omit<MoldLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      const newLogData = {
          creatorId: currentUser.id,
          creatorName: currentUser.name,
          createdAt: new Date().toISOString(),
          ...(data as any)
      };
      await addItem<MoldLog>('moldLogs', newLogData);
  }, [state.currentUser, hasPermission]);

  const updateMoldLog = React.useCallback(async (logId: string, updates: Partial<Omit<MoldLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    await updateItem('moldLogs', logId, updates);
  }, [hasPermission]);

  const deleteMoldLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('moldLogs', logId);
  }, [hasPermission]);

  const addCupLog = React.useCallback(async (data: Partial<Omit<CupLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      const newLogData = {
          creatorId: currentUser.id,
          creatorName: currentUser.name,
          createdAt: new Date().toISOString(),
          ...(data as any)
      };
      await addItem<CupLog>('cupLogs', newLogData);
  }, [state.currentUser, hasPermission]);

  const updateCupLog = React.useCallback(async (logId: string, updates: Partial<Omit<CupLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    await updateItem('cupLogs', logId, updates);
  }, [hasPermission]);

  const deleteCupLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('cupLogs', logId);
  }, [hasPermission]);

  const addOrsLog = React.useCallback(async (data: Partial<Omit<OrsLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      const newLogData = {
          creatorId: currentUser.id,
          creatorName: currentUser.name,
          createdAt: new Date().toISOString(),
          ...(data as any)
      };
      await addItem<OrsLog>('orsLogs', newLogData);
  }, [state.currentUser, hasPermission]);

  const updateOrsLog = React.useCallback(async (logId: string, updates: Partial<Omit<OrsLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    await updateItem('orsLogs', logId, updates);
  }, [hasPermission]);

  const deleteOrsLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('orsLogs', logId);
  }, [hasPermission]);

  const addLeadcoreLog = React.useCallback(async (data: Partial<Omit<LeadcoreLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      const newLogData = {
          creatorId: currentUser.id,
          creatorName: currentUser.name,
          createdAt: new Date().toISOString(),
          ...(data as any)
      };
      await addItem<LeadcoreLog>('leadcoreLogs', newLogData);
  }, [state.currentUser, hasPermission]);

  const updateLeadcoreLog = React.useCallback(async (logId: string, updates: Partial<Omit<LeadcoreLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    await updateItem('leadcoreLogs', logId, updates);
  }, [hasPermission]);

  const deleteLeadcoreLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('leadcoreLogs', logId);
  }, [hasPermission]);

  const addFmjPresLog = React.useCallback(async (data: Partial<Omit<FmjPresLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      const newLogData = {
          creatorId: currentUser.id,
          creatorName: currentUser.name,
          createdAt: new Date().toISOString(),
          ...(data as any)
      };
      await addItem<FmjPresLog>('fmjPresLogs', newLogData);
  }, [state.currentUser, hasPermission]);

  const updateFmjPresLog = React.useCallback(async (logId: string, updates: Partial<Omit<FmjPresLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    await updateItem('fmjPresLogs', logId, updates);
  }, [hasPermission]);

  const deleteFmjPresLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('fmjPresLogs', logId);
  }, [hasPermission]);

  const addTirnakAcmaLog = React.useCallback(async (data: Partial<Omit<TirnakAcmaLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      const newLogData = {
          creatorId: currentUser.id,
          creatorName: currentUser.name,
          createdAt: new Date().toISOString(),
          ...(data as any)
      };
      await addItem<TirnakAcmaLog>('tirnakAcmaLogs', newLogData);
  }, [state.currentUser, hasPermission]);

  const updateTirnakAcmaLog = React.useCallback(async (logId: string, updates: Partial<Omit<TirnakAcmaLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    await updateItem('tirnakAcmaLogs', logId, updates);
  }, [hasPermission]);

  const deleteTirnakAcmaLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('tirnakAcmaLogs', logId);
  }, [hasPermission]);

  const addPartMapping = React.useCallback(async (data: Omit<PartMapping, 'id'>) => {
      if (!hasPermission('manage_mold_logs')) return;
      await addItem<PartMapping>('partMappings', data);
  }, [hasPermission]);

  const updatePartMapping = React.useCallback(async (partId: string, updates: Omit<PartMapping, 'id'>) => {
      if (!hasPermission('manage_mold_logs')) return;
      await updateItem('partMappings', partId, updates);
  }, [hasPermission]);

  const deletePartMapping = React.useCallback(async (partId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('partMappings', partId);
  }, [hasPermission]);
  
  const addQuarantineItem = React.useCallback(async (data: Omit<QuarantineItem, 'id' | 'entryDate' | 'status' | 'enteredBy'>) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('manage_quarantine')) throw new Error('Karantina kaydı oluşturma yetkiniz bulunmuyor.');
    const manualCode = data.quarantineCode?.trim().toLocaleUpperCase('tr-TR') || '';
    if (manualCode.length > 80) throw new Error('Karantina kodu en fazla 80 karakter olabilir.');
    if (manualCode) {
      const duplicateSnapshot = await getDocs(query(
        collection(db, 'quarantineItems'),
        where('quarantineCode', '==', manualCode),
        limit(1)
      ));
      if (!duplicateSnapshot.empty) throw new Error(`${manualCode} karantina kodu daha önce kullanılmış.`);
    }
    const currentDate = new Date();
    const now = currentDate.toISOString();
    const datePart = `${currentDate.getFullYear() % 10}${String(currentDate.getMonth() + 1).padStart(2, '0')}${String(currentDate.getDate()).padStart(2, '0')}`;
    const historyEntry: QuarantineHistoryEntry = {
      id: createQuarantineHistoryId(),
      action: 'entry',
      timestamp: now,
      userId: currentUser.id,
      userName: currentUser.name,
      note: data.reason,
      quantity: data.approxQuantity,
    };
    const { quarantineCode: _ignoredCode, ...safeData } = data;
    void _ignoredCode;
    const newItemRef = doc(collection(db, 'quarantineItems'));
    const notification = await prepareWorkflowNotification(currentUser, 'quarantine', newItemRef.id);
    await runTransaction(db, async (transaction) => {
      // Sayaç aynı koleksiyonda tutulur; entryDate alanı olmadığı için ürün sorgularına dahil olmaz.
      const counterRef = doc(db, 'quarantineItems', `_counter_${datePart}`);
      const counterSnapshot = await transaction.get(counterRef);
      const storedSequence = (counterSnapshot.data()?.lastSequence as number | undefined) || 0;
      const existingSequence = state.quarantineItems.reduce((maximum, item) => {
        const match = item.quarantineCode?.match(new RegExp(`^QA${datePart}(\\d+)$`, 'i'));
        return match ? Math.max(maximum, Number(match[1]) || 0) : maximum;
      }, 0);
      const nextSequence = Math.max(storedSequence, existingSequence) + 1;
      const quarantineCode = manualCode || `QA${datePart}${String(nextSequence).padStart(2, '0')}`;
      const manualSequenceMatch = manualCode.match(new RegExp(`^QA${datePart}(\\d+)$`, 'i'));
      const manualSequence = manualSequenceMatch ? Number(manualSequenceMatch[1]) || 0 : 0;
      const lastSequence = manualCode
        ? Math.max(storedSequence, existingSequence, manualSequence)
        : nextSequence;
      const reservationRef = doc(db, 'quarantineItems', `_code_${encodeURIComponent(quarantineCode)}`);
      const reservationSnapshot = await transaction.get(reservationRef);
      if (reservationSnapshot.exists()) throw new Error(`${quarantineCode} karantina kodu daha önce kullanılmış.`);

      transaction.set(counterRef, {
        recordType: 'quarantineCounter',
        datePart,
        lastSequence,
        updatedAt: now,
      }, { merge: true });
      transaction.set(reservationRef, {
        recordType: 'quarantineCodeReservation',
        quarantineCode,
        itemId: newItemRef.id,
        reservedAt: now,
        reservedBy: currentUser.name,
      });
      const newItem = {
        ...safeData,
        quarantineCode,
        quarantineTakenBy: data.quarantineTakenBy?.trim() || currentUser.name,
        enteredBy: currentUser.name,
        entryDate: now,
        status: 'active' as const,
        releaseRequest: null,
        history: [historyEntry],
      };
      transaction.set(newItemRef, newItem);
      notification.write(transaction, null, newItem);
    });
    notification.dispatch();
  }, [state.currentUser, state.quarantineItems, hasPermission]);
  
  const updateQuarantineItem = React.useCallback(async (itemId: string, updates: Partial<Omit<QuarantineItem, 'id' | 'status' | 'enteredBy'>>) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('manage_quarantine')) throw new Error('Karantina kaydını düzenleme yetkiniz bulunmuyor.');
    if (updates.entryDate !== undefined && (typeof updates.entryDate !== 'string' || !Number.isFinite(Date.parse(updates.entryDate)))) throw new Error('Geçerli bir kayıt tarihi seçin.');
    const requestedCode = typeof updates.quarantineCode === 'string'
      ? updates.quarantineCode.trim().toLocaleUpperCase('tr-TR')
      : undefined;
    if (requestedCode !== undefined && !requestedCode) throw new Error('Mevcut kaydın karantina kodu boş bırakılamaz.');
    if (requestedCode && requestedCode.length > 80) throw new Error('Karantina kodu en fazla 80 karakter olabilir.');
    if (requestedCode) {
      const duplicateSnapshot = await getDocs(query(
        collection(db, 'quarantineItems'),
        where('quarantineCode', '==', requestedCode),
        // At most two matches belong to this item: the item and its code reservation.
        // Read one more so those cannot hide a genuine conflicting item.
        limit(3)
      ));
      if (duplicateSnapshot.docs.some(existing => {
        if (existing.id === itemId) return false;
        const data = existing.data();
        return !(data.recordType === 'quarantineCodeReservation' && data.itemId === itemId);
      })) {
        throw new Error(`${requestedCode} karantina kodu başka bir kayıtta kullanılıyor.`);
      }
    }
    await runTransaction(db, async (transaction) => {
      const itemRef = doc(db, 'quarantineItems', itemId);
      const itemSnapshot = await transaction.get(itemRef);
      if (!itemSnapshot.exists()) throw new Error('Karantina kaydı bulunamadı.');
      const item = itemSnapshot.data() as QuarantineItem;
      const codeChanged = !!requestedCode && requestedCode !== item.quarantineCode;
      if (item.deletedAt) throw new Error('Silinmiş karantina kaydı düzenlenemez.');
      const reservationRef = codeChanged
        ? doc(db, 'quarantineItems', `_code_${encodeURIComponent(requestedCode)}`)
        : null;
      const reservationSnapshot = reservationRef ? await transaction.get(reservationRef) : null;
      if (reservationSnapshot?.exists() && reservationSnapshot.data().itemId !== itemId) {
        throw new Error(`${requestedCode} karantina kodu daha önce kullanılmış.`);
      }
      if (item.status !== 'active') throw new Error('Tamamlanmış karantina kayıtları düzenlenemez.');
      if (item.releaseRequest?.status === 'pending' || item.releaseRequest?.status === 'approved') {
        throw new Error('Bekleyen veya onaylanmış çıkış talebi bulunan kayıt değiştirilemez.');
      }
      const historyEntry: QuarantineHistoryEntry = {
        id: createQuarantineHistoryId(),
        action: 'update',
        timestamp: new Date().toISOString(),
        userId: currentUser.id,
        userName: currentUser.name,
        note: updates.entryDate && updates.entryDate !== item.entryDate
          ? `Kayıt tarihi değiştirildi: ${item.entryDate} → ${updates.entryDate}`
          : 'Karantina kaydı güncellendi.',
      };
      transaction.update(itemRef, {
        ...removeUndefinedFields(updates),
        ...(requestedCode ? { quarantineCode: requestedCode } : {}),
        history: arrayUnion(historyEntry),
      });
      if (reservationRef && requestedCode) {
        transaction.set(reservationRef, {
          recordType: 'quarantineCodeReservation',
          quarantineCode: requestedCode,
          itemId,
          reservedAt: new Date().toISOString(),
          reservedBy: currentUser.name,
        });
      }
    });
  }, [state.currentUser, hasPermission]);

  const addQuarantineAttachment = React.useCallback(async (itemId: string, attachment: QuarantineAttachment) => {
    const actor = state.currentUser;
    if (!actor || !hasPermission('manage_quarantine')) throw new Error('Karantina dosyası yükleme yetkiniz bulunmuyor.');
    validateQuarantineAttachment(itemId, attachment, storage.app.options.storageBucket || '');
    await runTransaction(db, async transaction => {
      const itemRef = doc(db, 'quarantineItems', itemId);
      const snapshot = await transaction.get(itemRef);
      if (!snapshot.exists()) throw new Error('Karantina kaydı bulunamadı.');
      const item = snapshot.data() as QuarantineItem;
      if (!quarantineAttachmentsEditable(item)) throw new Error('Silinen, tamamlanan veya çıkış onayına gönderilen ürünün ekleri değiştirilemez.');
      if (item.attachments?.some(file => file.id === attachment.id)) return;
      const now = new Date().toISOString();
      const saved: QuarantineAttachment = { id: attachment.id, name: attachment.name.trim().slice(0, 200), url: attachment.url, storagePath: attachment.storagePath, contentType: attachment.contentType, size: attachment.size, uploadedAt: now, uploadedBy: actor.name, uploadedById: actor.id };
      transaction.update(itemRef, {
        attachments: arrayUnion(saved),
        history: [...quarantineHistory({ ...item, id: itemId }), { id: createQuarantineHistoryId(), action: 'update', timestamp: now, userId: actor.id, userName: actor.name, note: `Rapor / görsel eklendi: ${saved.name}` }],
      });
    });
  }, [state.currentUser, hasPermission]);

  const removeQuarantineAttachment = React.useCallback(async (itemId: string, attachmentId: string) => {
    const actor = state.currentUser;
    if (!actor || !hasPermission('manage_quarantine')) throw new Error('Karantina dosyası silme yetkiniz bulunmuyor.');
    await runTransaction(db, async transaction => {
      const itemRef = doc(db, 'quarantineItems', itemId);
      const snapshot = await transaction.get(itemRef);
      if (!snapshot.exists()) throw new Error('Karantina kaydı bulunamadı.');
      const item = snapshot.data() as QuarantineItem;
      if (!quarantineAttachmentsEditable(item)) throw new Error('Silinen, tamamlanan veya çıkış onayına gönderilen ürünün ekleri değiştirilemez.');
      const attachment = item.attachments?.find(file => file.id === attachmentId);
      if (!attachment) throw new Error('Dosya bulunamadı.');
      if (attachment.deletedAt) return;
      const now = new Date().toISOString();
      // Keep the stored file and metadata recoverable; never delete an approval's evidence.
      transaction.update(itemRef, {
        attachments: item.attachments!.map(file => file.id === attachmentId ? { ...file, deletedAt: now, deletedBy: actor.name, deletedById: actor.id } : file),
        history: [...quarantineHistory({ ...item, id: itemId }), { id: createQuarantineHistoryId(), action: 'update', timestamp: now, userId: actor.id, userName: actor.name, note: `Rapor / görsel eklerden kaldırıldı: ${attachment.name}` }],
      });
    });
  }, [state.currentUser, hasPermission]);

  const manageQuarantineHistory = React.useCallback(async (itemId: string, entryId: string, change: QuarantineHistoryChange) => {
    const actor = state.currentUser;
    if (!actor || actor.role !== 'Admin') throw new Error('İşlem geçmişini yalnızca Admin düzenleyebilir veya silebilir.');
    return runTransaction(db, async transaction => {
      const itemRef = doc(db, 'quarantineItems', itemId);
      const snapshot = await transaction.get(itemRef);
      if (!snapshot.exists()) throw new Error('Karantina kaydı bulunamadı.');
      const item = { ...snapshot.data(), id: itemId } as QuarantineItem;
      const history = changeQuarantineHistory(item, entryId, change, actor, new Date().toISOString());
      transaction.update(itemRef, { history });
      return history;
    });
  }, [state.currentUser]);

  const requestQuarantineRelease = React.useCallback(async (
    itemId: string,
    request: Pick<QuarantineReleaseRequest, 'quantity' | 'reason' | 'qualityControlExplanation' | 'qualityControllerName' | 'qualityControllerRole'>
  ) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('manage_quarantine')) throw new Error('Karantina çıkış talebi oluşturma yetkiniz bulunmuyor.');
    if (!Number.isFinite(request.quantity) || request.quantity <= 0) throw new Error('Çıkış miktarı sıfırdan büyük olmalıdır.');
    if (!request.reason.trim()) throw new Error('Çıkış sebebi zorunludur.');
    if (!request.qualityControlExplanation.trim()) throw new Error('Kalite kontrol açıklaması zorunludur.');

    const notification = await prepareWorkflowNotification(currentUser, 'quarantine', itemId);
    await runTransaction(db, async (transaction) => {
      const itemRef = doc(db, 'quarantineItems', itemId);
      const itemSnapshot = await transaction.get(itemRef);
      if (!itemSnapshot.exists()) throw new Error('Karantina kaydı bulunamadı.');
      const item = itemSnapshot.data() as QuarantineItem;
      if (item.deletedAt) throw new Error('Silinmiş karantina kaydı için çıkış talebi oluşturulamaz.');
      if (item.status !== 'active') throw new Error('Bu ürün daha önce karantinadan çıkarılmış.');
      if (request.quantity > item.approxQuantity) throw new Error('Çıkış miktarı karantinadaki miktardan büyük olamaz.');
      if (item.releaseRequest?.status === 'pending') throw new Error('Bu ürün için zaten bekleyen bir çıkış talebi var.');
      if (item.releaseRequest?.status === 'approved') throw new Error('Bu ürün için onaylanan veya Genel Müdür kararı bekleyen bir talep var.');

      const now = new Date().toISOString();
      const releaseRequest: QuarantineReleaseRequest = removeUndefinedFields({
        status: 'pending',
        quantity: request.quantity,
        reason: request.reason.trim(),
        qualityControlExplanation: request.qualityControlExplanation.trim(),
        qualityControllerName: request.qualityControllerName?.trim(),
        qualityControllerRole: request.qualityControllerRole?.trim(),
        requestedAt: now,
        requestedById: currentUser.id,
        requestedByName: currentUser.name,
      }) as QuarantineReleaseRequest;
      const historyEntry: QuarantineHistoryEntry = {
        id: createQuarantineHistoryId(),
        action: 'release_requested',
        timestamp: now,
        userId: currentUser.id,
        userName: currentUser.name,
        note: releaseRequest.reason,
        quantity: releaseRequest.quantity,
      };
      notification.write(transaction, item, { ...item, releaseRequest });
      transaction.update(itemRef, {
        releaseRequest,
        qualityControllerName: releaseRequest.qualityControllerName || item.qualityControllerName || '',
        qualityControllerRole: releaseRequest.qualityControllerRole || item.qualityControllerRole || '',
        qualityControlExplanation: releaseRequest.qualityControlExplanation,
        history: arrayUnion(historyEntry),
      });
    });
    notification.dispatch();
  }, [state.currentUser, hasPermission]);

  const reviewQuarantineRelease = React.useCallback(async (itemId: string, decision: 'approved' | 'rejected', note?: string) => {
    const currentUser = state.currentUser;
    const normalizedRole = currentUser?.role?.toLocaleLowerCase('tr-TR') || '';
    const isProductionDirector = normalizedRole.includes('üretim direktör');
    if (!currentUser || (!hasPermission('approve_quarantine_release') && !isProductionDirector)) {
      throw new Error('Karantina çıkışını yalnızca üretim direktörü veya yetkilendirilmiş kullanıcı onaylayabilir.');
    }
    if (decision === 'rejected' && !note?.trim()) throw new Error('Red gerekçesi zorunludur.');

    const notification = await prepareWorkflowNotification(currentUser, 'quarantine', itemId);
    await runTransaction(db, async (transaction) => {
      const itemRef = doc(db, 'quarantineItems', itemId);
      const itemSnapshot = await transaction.get(itemRef);
      if (!itemSnapshot.exists()) throw new Error('Karantina kaydı bulunamadı.');
      const item = itemSnapshot.data() as QuarantineItem;
      if (item.status !== 'active' || item.releaseRequest?.status !== 'pending') throw new Error('İncelenebilecek bekleyen bir çıkış talebi bulunmuyor.');

      const now = new Date().toISOString();
      const reviewedRequest: QuarantineReleaseRequest = removeUndefinedFields({
        ...item.releaseRequest,
        status: decision,
        reviewedAt: now,
        reviewedById: currentUser.id,
        reviewedByName: currentUser.name,
        reviewNote: note?.trim(),
      }) as QuarantineReleaseRequest;
      const historyEntry: QuarantineHistoryEntry = removeUndefinedFields({
        id: createQuarantineHistoryId(),
        action: decision === 'approved' ? 'release_approved' : 'release_rejected',
        timestamp: now,
        userId: currentUser.id,
        userName: currentUser.name,
        note: note?.trim() || (decision === 'approved' ? 'Üretim direktörü çıkış talebini onayladı.' : undefined),
        quantity: item.releaseRequest.quantity,
      }) as QuarantineHistoryEntry;
      notification.write(transaction, item, { ...item, releaseRequest: reviewedRequest });
      transaction.update(itemRef, {
        releaseRequest: reviewedRequest,
        history: arrayUnion(historyEntry),
      });
    });
    notification.dispatch();
  }, [state.currentUser, hasPermission]);

  const removeQuarantineReleaseApproval = React.useCallback(async (itemId: string, expectedVersion: string) => {
    const actor = state.currentUser;
    if (!actor || actor.role !== 'Admin') throw new Error('Talepleri yalnızca Admin kaldırabilir.');
    await runTransaction(db, async transaction => {
      const itemRef = doc(db, 'quarantineItems', itemId);
      const snapshot = await transaction.get(itemRef);
      if (!snapshot.exists()) throw new Error('Karantina kaydı bulunamadı.');
      const item = { ...snapshot.data(), id: itemId } as QuarantineItem;
      const patch = removeQuarantineReleaseFromApprovals(item, expectedVersion, actor, new Date().toISOString(), createQuarantineHistoryId());
      transaction.update(itemRef, patch);
    });
  }, [state.currentUser]);

  const reviewQuarantineGeneralManager = React.useCallback(async (itemId: string, expectedRequestDate: string, decision: 'approved' | 'rejected', note: string) => {
    const currentUser = state.currentUser;
    const allowed = Boolean(currentUser && (currentUser.role === 'Admin' || hasPermission('approve_quarantine_gm') || (hasPermission('view_quarantine') && isQuarantineGeneralManager(currentUser.role))));
    if (!currentUser || !allowed) {
      throw new Error('Bu kararı verme yetkiniz bulunmuyor.');
    }
    const notification = await prepareWorkflowNotification(currentUser, 'quarantine', itemId);
    await runTransaction(db, async transaction => {
      const itemRef = doc(db, 'quarantineItems', itemId);
      const snapshot = await transaction.get(itemRef);
      if (!snapshot.exists()) throw new Error('Karantina kaydı bulunamadı.');
      const item = { ...snapshot.data(), id: itemId } as QuarantineItem;
      const now = new Date().toISOString();
      const result = reviewQuarantineAsGeneralManager(item, expectedRequestDate, decision, note, { ...currentUser, hasGmPermission: hasPermission('approve_quarantine_gm') }, now, createQuarantineHistoryId());

      if (decision === 'rejected') {
        notification.write(transaction, item, { ...item, releaseRequest: result.releaseRequest });
        transaction.update(itemRef, { releaseRequest: result.releaseRequest, history: arrayUnion(result.entry) });
        return;
      }

      const releaseRequest = result.releaseRequest;
      if (releaseRequest.quantity <= 0 || releaseRequest.quantity > item.approxQuantity) {
        throw new Error('Onaylanan çıkış miktarı güncel karantina miktarıyla uyuşmuyor.');
      }

      const completedRequest: QuarantineReleaseRequest = {
        ...releaseRequest,
        completedAt: now,
        completedById: currentUser.id,
        completedByName: currentUser.name,
      };
      const releaseHistoryEntry: QuarantineHistoryEntry = {
        id: createQuarantineHistoryId(),
        action: 'released',
        timestamp: now,
        userId: currentUser.id,
        userName: currentUser.name,
        note: [releaseRequest.reason, note.trim()].filter(Boolean).join(' · '),
        quantity: releaseRequest.quantity,
      };
      const releaseFields = {
        releaseDate: now,
        releasedBy: currentUser.name,
        releaseReason: releaseRequest.reason,
        qualityControlExplanation: releaseRequest.qualityControlExplanation,
        qualityControllerName: releaseRequest.qualityControllerName || item.qualityControllerName || '',
        qualityControllerRole: releaseRequest.qualityControllerRole || item.qualityControllerRole || '',
      };

      notification?.write(transaction, item, { ...item, status: 'released', releaseRequest: completedRequest });

      if (releaseRequest.quantity === item.approxQuantity) {
        transaction.update(itemRef, {
          status: 'released',
          releaseRequest: completedRequest,
          ...releaseFields,
          history: arrayUnion(result.entry, releaseHistoryEntry),
        });
        return;
      }

      const releasedRatio = releaseRequest.quantity / item.approxQuantity;
      const releasedWeight = Math.round((item.weightKg * releasedRatio) * 1000) / 1000;
      const remainingWeight = Math.max(0, Math.round((item.weightKg - releasedWeight) * 1000) / 1000);
      transaction.update(itemRef, {
        approxQuantity: item.approxQuantity - releaseRequest.quantity,
        weightKg: remainingWeight,
        releaseRequest: null,
        history: arrayUnion(result.entry, releaseHistoryEntry),
      });

      const releasedItemRef = doc(collection(db, 'quarantineItems'));
      transaction.set(releasedItemRef, {
        ...item,
        approxQuantity: releaseRequest.quantity,
        weightKg: releasedWeight,
        status: 'released',
        releaseRequest: completedRequest,
        ...releaseFields,
        history: [...(item.history || []), result.entry, releaseHistoryEntry],
      });
    });
    notification?.dispatch();
  }, [state.currentUser, hasPermission]);

  const completeQuarantineRelease = React.useCallback(async (itemId: string) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('manage_quarantine')) throw new Error('Karantina çıkışını tamamlama yetkiniz bulunmuyor.');

    const notification = await prepareWorkflowNotification(currentUser, 'quarantine', itemId);
    await runTransaction(db, async (transaction) => {
      const itemRef = doc(db, 'quarantineItems', itemId);
      const itemSnapshot = await transaction.get(itemRef);
      if (!itemSnapshot.exists()) throw new Error('Karantina kaydı bulunamadı.');
      const item = itemSnapshot.data() as QuarantineItem;
      const releaseRequest = item.releaseRequest;
      if (item.status !== 'active' || item.deletedAt || !releaseRequest || !hasFinalQuarantineApproval(releaseRequest)) {
        throw new Error('Çıkış için Üretim Direktörü ve Genel Müdür onayı gereklidir.');
      }
      if (releaseRequest.quantity <= 0 || releaseRequest.quantity > item.approxQuantity) {
        throw new Error('Onaylanan çıkış miktarı güncel karantina miktarıyla uyuşmuyor.');
      }

      const now = new Date().toISOString();
      const completedRequest: QuarantineReleaseRequest = {
        ...releaseRequest,
        completedAt: now,
        completedById: currentUser.id,
        completedByName: currentUser.name,
      };
      const historyEntry: QuarantineHistoryEntry = {
        id: createQuarantineHistoryId(),
        action: 'released',
        timestamp: now,
        userId: currentUser.id,
        userName: currentUser.name,
        note: releaseRequest.reason,
        quantity: releaseRequest.quantity,
      };
      const releaseFields = {
        releaseDate: now,
        releasedBy: currentUser.name,
        releaseReason: releaseRequest.reason,
        qualityControlExplanation: releaseRequest.qualityControlExplanation,
        qualityControllerName: releaseRequest.qualityControllerName || item.qualityControllerName || '',
        qualityControllerRole: releaseRequest.qualityControllerRole || item.qualityControllerRole || '',
      };

      notification.write(transaction, item, { ...item, status: 'released', releaseRequest: completedRequest });
      if (releaseRequest.quantity === item.approxQuantity) {
        transaction.update(itemRef, {
          status: 'released',
          releaseRequest: completedRequest,
          ...releaseFields,
          history: arrayUnion(historyEntry),
        });
        return;
      }

      const releasedRatio = releaseRequest.quantity / item.approxQuantity;
      const releasedWeight = Math.round((item.weightKg * releasedRatio) * 1000) / 1000;
      const remainingWeight = Math.max(0, Math.round((item.weightKg - releasedWeight) * 1000) / 1000);
      transaction.update(itemRef, {
        approxQuantity: item.approxQuantity - releaseRequest.quantity,
        weightKg: remainingWeight,
        releaseRequest: null,
        history: arrayUnion(historyEntry),
      });

      const releasedItemRef = doc(collection(db, 'quarantineItems'));
      transaction.set(releasedItemRef, {
        ...item,
        approxQuantity: releaseRequest.quantity,
        weightKg: releasedWeight,
        status: 'released',
        releaseRequest: completedRequest,
        ...releaseFields,
        history: [...(item.history || []), historyEntry],
      });
    });
    notification.dispatch();
  }, [state.currentUser, hasPermission]);

  const deleteQuarantineItem = React.useCallback(async (itemId: string) => {
    const actor = state.currentUser;
    if (!actor || actor.role !== 'Admin') throw new Error('Karantina ürününü yalnızca Admin silebilir.');
    await runTransaction(db, async transaction => {
      const itemRef = doc(db, 'quarantineItems', itemId);
      const snapshot = await transaction.get(itemRef);
      if (!snapshot.exists()) throw new Error('Karantina kaydı bulunamadı.');
      const item = { ...snapshot.data(), id: itemId } as QuarantineItem;
      if (item.deletedAt) return;
      if (item.status !== 'active') throw new Error('Yalnızca aktif karantina ürünü silinebilir.');
      if (item.releaseRequest?.status === 'pending' || item.releaseRequest?.status === 'approved') throw new Error('Bekleyen veya onaylanmış çıkış talebi olan ürün silinemez.');
      const now = new Date().toISOString();
      transaction.update(itemRef, {
        deletedAt: now, deletedBy: actor.name, deletedById: actor.id,
        history: [...quarantineHistory(item), { id: createQuarantineHistoryId(), action: 'deleted', timestamp: now, userId: actor.id, userName: actor.name, note: 'Ürün Admin tarafından aktif karantina listesinden silindi. Geçmişi ve kodu korunmuştur.', quantity: item.approxQuantity }],
      });
    });
  }, [state.currentUser]);

  const addChemicalLog = React.useCallback(async (data: Omit<ChemicalLog, 'id' | 'timestamp' | 'userName'>, operationId?: string) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission(data.type === 'giriş' ? 'add_chemical_warehouse' : 'remove_chemical_warehouse')) throw new Error('Depo işlemi yetkiniz yok.');
    await mutateChemicalWarehouse({ kind: 'create', data, operationId: operationId || doc(collection(db, 'chemicalOperations')).id }, currentUser);
  }, [state.currentUser, hasPermission]);
  
  const updateChemicalLog = React.useCallback(async (logId: string, updates: Partial<Omit<ChemicalLog, 'id' | 'timestamp' | 'userName'>>, expected?: ChemicalLog, operationId?: string) => {
      if (!state.currentUser || !hasPermission('manage_users')) throw new Error('Depo hareketi düzenleme yetkiniz yok.');
      if (!expected) { const snap = await getDoc(doc(db, 'chemicalLogs', logId)); if (!snap.exists()) throw new Error('Depo hareketi bulunamadı.'); expected = { ...snap.data(), id: snap.id } as ChemicalLog; }
      await mutateChemicalWarehouse({ kind: 'update', logId, expected, data: { ...expected, ...updates }, operationId: operationId || doc(collection(db, 'chemicalOperations')).id }, state.currentUser);
  }, [hasPermission, state.currentUser]);
  
  const deleteChemicalLog = React.useCallback(async (logId: string, expected?: ChemicalLog, operationId?: string) => {
      if (!state.currentUser || !hasPermission('manage_users')) throw new Error('Depo hareketi silme yetkiniz yok.');
      if (!expected) { const snap = await getDoc(doc(db, 'chemicalLogs', logId)); if (!snap.exists()) throw new Error('Depo hareketi bulunamadı.'); expected = { ...snap.data(), id: snap.id } as ChemicalLog; }
      await mutateChemicalWarehouse({ kind: 'delete', logId, expected, operationId: operationId || doc(collection(db, 'chemicalOperations')).id }, state.currentUser);
  }, [hasPermission, state.currentUser]);

  const addTask = React.useCallback(async (data: Omit<Task, 'id' | 'createdAt' | 'creatorId' | 'creatorName' | 'assigneeNames' | 'assigneeAvatars' | 'comments'> & { initialPoll?: InitialTaskPoll }) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('create_tasks')) throw new Error('Görev oluşturma yetkiniz yok.');
    const poll = data.initialPoll === undefined ? null : initialTaskPoll(data.initialPoll, hasPermission('manage_task_polls'));
    const { initialPoll: _initialPoll, ...taskFields } = data;
    if (data.attachments?.length && !hasPermission('manage_task_attachments')) throw new Error('Dosya ekleme yetkiniz yok.');
    if (data.checklist?.length && !hasPermission('manage_task_checklist')) throw new Error('Yapılacaklar listesi oluşturma yetkiniz yok.');
    const checklist = initialTaskChecklist(data.checklist, currentUser, new Date().toISOString());
    if (!data.title.trim()) throw new Error('Görev başlığı gerekli.');
    const assignees = state.users.filter(u => data.assigneeIds.includes(u.id));
    const knownUsers = new Set(state.users.map(user => user.id));
    const ccIds = [...new Set(data.ccIds || [])].filter(id => id !== currentUser.id && !data.assigneeIds.includes(id) && knownUsers.has(id));
    if (ccIds.length > 100) throw new Error('Bilgi alanına en fazla 100 kişi eklenebilir.');
    const newTaskData = {
      ...taskFields,
      ccIds,
      pollCount: poll ? 1 : 0,
      ...(checklist.length ? { checklist } : {}),
      title: data.title.trim(),
      description: data.description?.trim() || '',
      creatorId: currentUser.id,
      creatorName: currentUser.name,
      assigneeNames: assignees.map(u => u.name),
      assigneeAvatars: assignees.map(u => u.avatar),
      createdAt: new Date().toISOString(),
      comments: []
    };
    const ref = doc(collection(db, 'tasks'));
    const capability = await taskPushCapability().catch(() => null);
    const task = { ...newTaskData, id: ref.id } as Task;
    const assigneeRecipients = taskNotificationRecipients(task).filter(id => assignees.some(user => user.id === id));
    const recipients = [...new Set([...assigneeRecipients, ...ccIds])].filter(id => id && id !== currentUser.id);
    if (recipients.length > 100) throw new Error('Bir görevde en fazla 100 bildirim alıcısı olabilir.');
    const deliveryJobId = `${ref.id}--assignment`;
    const emailAssignment = recipients.length && hasTaskEmailSession(currentUser) ? doc(collection(ref, 'emailAssignments')) : null;
    const mailPermit = emailAssignment ? await authorizeTaskDelivery(currentUser,{taskId:ref.id,kind:'assignment',sourceId:ref.id,assignmentId:emailAssignment.id,recipientIds:recipients}) : null;
    const batch = writeBatch(db);
    batch.set(ref, removeUndefinedFields({ ...newTaskData, ...(recipients.length ? { deliveryJobId } : {}), ...(capability ? { pushDispatchHash: capability.hash } : {}) }));
    if (poll) {
      batch.set(doc(ref, 'polls', 'initial'), { ...poll, closed: false, revision: 1, createdBy: currentUser.id, createdAt: newTaskData.createdAt });
      batch.set(doc(collection(ref, 'activity')), { ...taskActivity(currentUser, 'Anket eklendi', poll.question), details: [poll.question, ...poll.options.map((option, index) => `${index + 1}. ${option.text}`)].join('\n') });
    }
    batch.set(doc(collection(ref, 'activity')), taskActivity(currentUser, 'Görev oluşturuldu', `${newTaskData.title}${data.attachments?.length ? ` · ${data.attachments.length} dosya` : ''}`));
    recipients.forEach(id => {
      const isCc = !data.assigneeIds.includes(id) && ccIds.includes(id);
      batch.set(doc(db, 'users', id, 'taskNotifications', ref.id), isCc
        ? { ...taskNotification(task, id), kind: 'task_cc', title: 'Bilgi (CC) · Yeni görev' }
        : taskNotification(task, id));
    });
    if (emailAssignment) batch.set(emailAssignment, { actorId: currentUser.id, recipientIds: recipients, assignedAt: Date.now(), deliveryJobId });
    if (recipients.length) batch.set(doc(db, process.env.NODE_ENV === 'development' ? 'taskDeliveryOutboxLocal' : 'taskDeliveryOutbox', deliveryJobId), { version: 1, taskId: ref.id, kind: 'assignment', sourceId: ref.id, actorId: currentUser.id, recipientIds: recipients, assignmentId: emailAssignment?.id || '', mailRequested: !!emailAssignment, mailPermit, createdAt: Date.now(), nextAttemptAt: Date.now(), attempts: 0, state: 'pending' });
    await batch.commit();
    if (capability && recipients.length) void enqueueTaskPush({ ownerId: currentUser.id, taskId: ref.id, secret: capability.secret });
    if (emailAssignment) void sendTaskAssignmentEmail(currentUser, ref.id, emailAssignment.id);
  }, [hasPermission, state.currentUser, state.users]);

  const updateTaskStatus = React.useCallback(async (taskId: string, newStatus: Task['status']) => {
    const actor = state.currentUser;
    if (!actor || !hasPermission('update_task_status')) throw new Error('Durum değiştirme yetkiniz yok.');
    if (!['To-do', 'In Progress', 'In Review', 'Done'].includes(newStatus)) throw new Error('Görev durumu geçersiz.');
    await runTransaction(db, async transaction => {
      const target = doc(db, 'tasks', taskId), snapshot = await transaction.get(target);
      if (!snapshot.exists()) throw new Error('Görev bulunamadı.');
      const task = snapshot.data() as Task;
      if (!canParticipateInTask(task, actor.id)) throw new Error('Bu görevin durumunu değiştiremezsiniz.');
      if (task.status === newStatus) return;
      transaction.update(target, { status: newStatus, completedAt: newStatus === 'Done' ? new Date().toISOString() : null });
      transaction.set(doc(collection(target, 'activity')), taskActivity(actor, 'Durum değiştirildi', `${task.status} → ${newStatus}`));
    });
  }, [state.currentUser, hasPermission]);

  const updateTask = React.useCallback(async (taskId: string, data: Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'dueDate' | 'assigneeIds'> & { attachments?: Task['attachments'] }) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('edit_own_tasks')) throw new Error('Görev düzenleme yetkiniz yok.');
    if (!data.title.trim()) throw new Error('Görev başlığı gerekli.');
    const assignees = state.users.filter(user => data.assigneeIds.includes(user.id));
    const canUpdateAttachments = data.attachments !== undefined && hasPermission('manage_task_attachments');
    const patch = {
      title: data.title.trim(), description: data.description?.trim() || '',
      status: data.status, priority: data.priority, dueDate: data.dueDate || null,
      assigneeIds: data.assigneeIds, assigneeNames: assignees.map(user => user.name),
      assigneeAvatars: assignees.map(user => user.avatar || ''),
      ...(canUpdateAttachments ? { attachments: data.attachments } : {}),
      ...(data.status !== 'Done' ? { completedAt: null } : state.tasks.find(task => task.id === taskId)?.status !== 'Done' ? { completedAt: new Date().toISOString() } : {}),
    };
    const ref = doc(db, 'tasks', taskId);
    const emailAssignment = doc(collection(ref, 'emailAssignments'));
    const capability = await taskPushCapability().catch(() => null);
    const permittedRecipients = [...new Set(assignees.map(user=>user.id))].filter(id=>id!==currentUser.id);
    const mailPermit = permittedRecipients.length&&hasTaskEmailSession(currentUser)?await authorizeTaskDelivery(currentUser,{taskId,kind:'update',sourceId:emailAssignment.id,assignmentId:emailAssignment.id,recipientIds:permittedRecipients}):null;
    let updateEventCreated = false;
    const hasNewRecipients = await runTransaction(db, async transaction => {
      const existing = await transaction.get(ref);
      if (!existing.exists()) throw new Error('Görev bulunamadı.');
      if (!canEditTask(existing.data() as Task, currentUser.id, true)) throw new Error('Görevi yalnız oluşturan kişi düzenleyebilir.');
      if (existing.data().status !== data.status && !hasPermission('update_task_status')) throw new Error('Durum değiştirme yetkiniz yok.');
      const previousIds = existing.data().assigneeIds;
      const recipientIds = newTaskEmailRecipients(Array.isArray(previousIds) ? previousIds : [], assignees.map(user => user.id), currentUser.id);
      if (recipientIds.length > 100) throw new Error('Bir görev en fazla 100 kişiye atanabilir.');
      const labels: Record<string, string> = { title: 'Başlık', description: 'Açıklama', status: 'Durum', priority: 'Öncelik', dueDate: 'Son tarih', assigneeIds: 'Atanan kişiler' };
      const describe = (key: string, value: unknown) => (key === 'dueDate' && typeof value === 'string' ? taskMailDate(value) : key === 'status' ? TASK_STATUS_LABELS[value as Task['status']] || String(value) : Array.isArray(value) ? value.map(id => state.users.find(user => user.id === id)?.name || id).join(', ') : String(value ?? '—')).slice(0, key === 'description' ? 300 : 150);
      const changed = Object.entries(labels).filter(([key]) => key === 'dueDate' ? taskMailDate(existing.data()[key]) !== taskMailDate((patch as any)[key]) : !_.isEqual(existing.data()[key] ?? null, (patch as any)[key] ?? null)).map(([key, label]) => `${label}: ${describe(key, existing.data()[key])} → ${describe(key, (patch as any)[key])}`);
      if (canUpdateAttachments && !_.isEqual(existing.data().attachments ?? [], data.attachments ?? [])) {
        changed.push('Dosyalar güncellendi');
      }
      if (!changed.length) { updateEventCreated = false; return false; }
      transaction.update(ref, removeUndefinedFields(patch));
      if (changed.length) transaction.set(doc(collection(ref, 'activity')), taskActivity(currentUser, 'Görev düzenlendi', changed.join('\n')));
      const updateRecipients = [...new Set(assignees.map(user => user.id))].filter(id => id !== currentUser.id);
      if (updateRecipients.length > 100) throw new Error('Bir görev en fazla 100 kişiye atanabilir.');
      updateEventCreated = updateRecipients.length > 0;
      if (updateEventCreated) {
        const deliveryJobId = `${taskId}--update--${emailAssignment.id}`;
        transaction.set(emailAssignment, { actorId: currentUser.id, recipientIds: updateRecipients, assignedAt: Date.now(), kind: 'update', changes: changed, deliveryJobId, ...(capability ? { pushDispatchHash: capability.hash } : {}) });
        transaction.set(doc(db, process.env.NODE_ENV === 'development' ? 'taskDeliveryOutboxLocal' : 'taskDeliveryOutbox', deliveryJobId), { version: 1, taskId, kind: 'update', sourceId: emailAssignment.id, actorId: currentUser.id, recipientIds: updateRecipients, assignmentId: emailAssignment.id, mailRequested: hasTaskEmailSession(currentUser), mailPermit, createdAt: Date.now(), nextAttemptAt: Date.now(), attempts: 0, state: 'pending' });
        const savedTask = { ...existing.data(), ...patch, id: taskId } as Task;
        updateRecipients.forEach(id => transaction.set(doc(db, 'users', id, 'taskNotifications', taskId + '--update--' + emailAssignment.id), { ...taskNotification(savedTask, id), id: taskId + '--update--' + emailAssignment.id, kind: 'assignment', title: 'Görev güncellendi', body: `${currentUser.name}: ${changed.join(' · ')}`.slice(0, 240), createdAt: new Date().toISOString() }));
      }
      return updateEventCreated && hasTaskEmailSession(currentUser);
    });
    if (updateEventCreated && capability) void enqueueTaskPush({ ownerId: currentUser.id, taskId, secret: capability.secret, updateId: emailAssignment.id });
    if (hasNewRecipients) void sendTaskAssignmentEmail(currentUser, taskId, emailAssignment.id);
  }, [hasPermission, state.currentUser, state.users, state.tasks]);

  const saveNotificationPreferences = React.useCallback(async (preferences: NotificationPreferences) => {
    const user = state.currentUser;
    if (!user || !canUseNotifications(hasPermission)) throw new Error('Bildirim ayarlarını değiştirme yetkiniz yok.');
    const normalized = normalizeNotificationPreferences(preferences);
    await updateItem('users', user.id, { notificationPreferences: normalized });
    setState(previous => ({ ...previous,
      currentUser: previous.currentUser?.id === user.id ? { ...previous.currentUser, notificationPreferences: normalized } : previous.currentUser,
      users: previous.users.map(item => item.id === user.id ? { ...item, notificationPreferences: normalized } : item),
    }));
  }, [state.currentUser, hasPermission]);

  const saveDashboardShortcuts = React.useCallback(async (dashboardShortcuts: string[]) => {
    const userId = state.currentUser?.id;
    if (!userId) throw new Error('Oturumunuz bulunamadı.');
    const routes = dashboardShortcuts.filter(Boolean);
    if (dashboardShortcuts.length !== DASHBOARD_SHORTCUT_SLOTS ||
        routes.some(href => !/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]+$/.test(href)) ||
        new Set(routes).size !== routes.length) throw new Error('Kısayol seçimi geçerli değil.');
    await updateItem('users', userId, { dashboardShortcuts });
    setState(previous => ({ ...previous,
      currentUser: previous.currentUser?.id === userId ? { ...previous.currentUser, dashboardShortcuts } : previous.currentUser,
      users: previous.users.map(item => item.id === userId ? { ...item, dashboardShortcuts } : item),
    }));
  }, [state.currentUser?.id]);

  const saveTaskAssigneeGroups = React.useCallback(async (groups: NonNullable<User['taskAssigneeGroups']>) => {
    const user = state.currentUser;
    if (!user || !hasPermission('manage_task_groups')) throw new Error('Grup yönetme yetkiniz yok.');
    if (groups.length > 30) throw new Error('En fazla 30 grup kaydedilebilir.');
    await updateItem('users', user.id, { taskAssigneeGroups: groups });
    setState(previous => ({
      ...previous,
      currentUser: previous.currentUser?.id === user.id ? { ...previous.currentUser, taskAssigneeGroups: groups } : previous.currentUser,
      users: previous.users.map(item => item.id === user.id ? { ...item, taskAssigneeGroups: groups } : item),
    }));
  }, [hasPermission, state.currentUser]);
  
  const addComment = React.useCallback(async (taskId: string, commentText: string, submission?: TaskCommentSubmission) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('view_tasks') || !hasPermission('comment_tasks')) throw new Error('Yorum yazma yetkiniz yok.');
    if (typeof commentText !== 'string' || commentText.length > 5000) throw new Error('Yorum en fazla 5000 karakter olabilir.');
    const commentId = submission?.id || crypto.randomUUID();
    if (!/^[\w-]{1,128}$/.test(commentId)) throw new Error('Yorum kimliği geçersiz.');
    const files = validateTaskCommentFiles(submission?.attachments || [], taskId, commentId);
    if (files.length && (!hasPermission('attach_task_comment_files') || !hasPermission('view_task_attachments'))) throw new Error('Yoruma dosya ekleme yetkiniz yok.');
    if (!commentText.trim() && !files.length) throw new Error('Yorum yazın veya dosya ekleyin.');
    const capability = await taskPushCapability().catch(() => null);
    const deliveryJobId = `${taskId}--comment--${commentId}`;
    const newComment = {
      id: commentId, text: commentText.trim(), authorId: currentUser.id, authorName: currentUser.name,
      authorAvatar: currentUser.avatar, timestamp: new Date().toISOString(),
      ...(files.length ? { attachments: files } : {}),
      ...(capability ? { pushDispatchHash: capability.hash } : {}),
      deliveryJobId,
    };
    const commentRef = doc(db, 'tasks', taskId, 'comments', commentId);
    const emailAssignment = doc(collection(db, 'tasks', taskId, 'emailAssignments'));
    let mailPermit = null;
    if(hasTaskEmailSession(currentUser)) {
      const before=await getDoc(doc(db,'tasks',taskId));if(!before.exists())throw new Error('Görev bulunamadı.');
      const recipients=[...new Set<string>([before.data().creatorId,...(before.data().assigneeIds||[]),...(before.data().ccIds||[])])].filter(id=>id&&id!==currentUser.id);
      if(recipients.length)mailPermit=await authorizeTaskDelivery(currentUser,{taskId,kind:'comment',sourceId:commentId,assignmentId:emailAssignment.id,recipientIds:recipients});
    }
    const result = await runTransaction(db, async transaction => {
      const target = doc(db, 'tasks', taskId), snapshot = await transaction.get(target);
      if (!snapshot.exists()) throw new Error('Görev bulunamadı.');
      const task = { ...snapshot.data(), id: taskId } as Task;
      if (!canDiscussTask(task, currentUser.id)) throw new Error('Bu göreve yorum yazma yetkiniz yok.');
      const existing = await transaction.get(commentRef);
      const existingComment = existing.exists() ? existing.data() : readTaskComments(task.comments).find(comment => comment.id === commentId);
      if (existingComment) {
        if (existingComment.authorId === currentUser.id && existingComment.text === newComment.text && _.isEqual(existingComment.attachments || [], files)) return { created: false, sendEmail: false };
        throw new Error('Bu yorum daha önce kaydedildi. Görevi yenileyip kontrol edin; aynı kimlikle farklı içerik gönderilemez.');
      }
      transaction.set(commentRef, removeUndefinedFields(newComment));
      transaction.update(target, { commentCount: (Number(task.commentCount) || 0) + 1, commentAttachmentCount: (Number(task.commentAttachmentCount) || 0) + files.length });
      transaction.set(doc(collection(target, 'activity')), taskActivity(currentUser, 'Yorum eklendi', [commentText.trim(), files.length ? files.length + ' dosya eklendi.' : ''].filter(Boolean).join(' · ')));
      const recipients = [...new Set([task.creatorId, ...task.assigneeIds, ...(task.ccIds || [])])].filter(id => id && id !== currentUser.id);
      if (recipients.length > 100) throw new Error('Çok fazla bildirim alıcısı.');
      const sendEmail = recipients.length > 0 && hasTaskEmailSession(currentUser);
      if(sendEmail&&(!mailPermit||JSON.stringify(mailPermit.recipients.map(person=>person.id).sort())!==JSON.stringify([...recipients].sort())))throw new Error('Görevin atanan kişileri değişti. Yorumu yeniden gönderin.');
      if (sendEmail) transaction.set(emailAssignment, { actorId: currentUser.id, recipientIds: recipients, assignedAt: Date.now(), kind: 'comment', commentId, deliveryJobId });
      if (recipients.length) transaction.set(doc(db, process.env.NODE_ENV === 'development' ? 'taskDeliveryOutboxLocal' : 'taskDeliveryOutbox', deliveryJobId), { version: 1, taskId, kind: 'comment', sourceId: commentId, actorId: currentUser.id, recipientIds: recipients, assignmentId: sendEmail ? emailAssignment.id : '', mailRequested: sendEmail, mailPermit, createdAt: Date.now(), nextAttemptAt: Date.now(), attempts: 0, state: 'pending' });
      recipients.forEach(id => {
        const isCc = task.creatorId !== id && !task.assigneeIds.includes(id) && Boolean(task.ccIds?.includes(id));
        transaction.set(doc(db, 'users', id, 'taskNotifications', taskId + '--' + commentId), {
          ...taskNotification(task, id),
          id: taskId + '--' + commentId,
          kind: isCc ? 'task_cc' : 'comment',
          title: isCc ? 'Bilgi (CC) · Göreve yorum eklendi' : 'Göreve yorum eklendi',
          body: (currentUser.name + ': ' + task.title).slice(0, 240),
          createdAt: newComment.timestamp,
        });
      });
      return { created: true, sendEmail };
    });
    if (result.created && capability) void enqueueTaskPush({ ownerId: currentUser.id, taskId, secret: capability.secret, commentId });
    if (result.sendEmail) void sendTaskAssignmentEmail(currentUser, taskId, emailAssignment.id);
  }, [state.currentUser, hasPermission]);

  const updateTaskChecklist = React.useCallback(async (taskId: string, change: TaskChecklistChange) => {
    const actor = state.currentUser;
    if (!actor) throw new Error('Oturum gerekli.');
    const canManage = hasPermission('manage_task_checklist');
    if (!hasPermission(change.action === 'set' ? 'check_task_checklist' : 'manage_task_checklist')) throw new Error('Yapılacaklar yetkiniz yok.');
    await runTransaction(db, async transaction => {
      const target = doc(db, 'tasks', taskId);
      const snapshot = await transaction.get(target);
      if (!snapshot.exists()) throw new Error('Görev bulunamadı.');
      const task = snapshot.data() as Task;
      const checklist = changeTaskChecklist(task, change, { id: actor.id, name: actor.name, canManage }, new Date().toISOString());
      if (checklist !== task.checklist) transaction.update(target, { checklist });
      if (checklist !== task.checklist) transaction.set(doc(collection(target, 'activity')), taskActivity(actor, 'Yapılacaklar güncellendi', change.action === 'set' ? `${task.checklist?.find(item => item.id === change.id)?.text || 'Madde'} · ${change.completed ? 'Tamamlandı' : 'Bekliyor'}` : change.action === 'remove' ? 'Madde kaldırıldı.' : change.text));
    });
  }, [state.currentUser, hasPermission]);

  const deleteTask = React.useCallback(async (taskId: string) => {
      const actor = state.currentUser;
      if (!actor || !hasPermission('delete_own_tasks')) throw new Error('Görev silme yetkiniz yok.');
      await runTransaction(db, async transaction => {
        const target = doc(db, 'tasks', taskId), snapshot = await transaction.get(target);
        if (!snapshot.exists()) throw new Error('Görev bulunamadı.');
        if (!canEditTask(snapshot.data() as Task, actor.id, true)) throw new Error('Görevi yalnız oluşturan kişi silebilir.');
        transaction.set(doc(collection(target, 'activity')), taskActivity(actor, 'Görev silindi', snapshot.data().title));
        transaction.delete(target);
      });
  }, [hasPermission, state.currentUser]);
  
  const addGeneratedLot = React.useCallback(async (lotNumber: string) => {
    if (!hasPermission('manage_chemical_lots') || !state.currentUser) return;
    await addItem<GeneratedLot>('generatedLots', { lotNumber, createdAt: new Date().toISOString(), creatorName: state.currentUser.name, status: 'Kullanılabilir' });
  }, [hasPermission, state.currentUser]);
  
  const deleteGeneratedLot = React.useCallback(async (lotId: string) => {
      if (!hasPermission('manage_chemical_lots')) return;
      await deleteItem('generatedLots', lotId);
  }, [hasPermission]);

  const addSubscription = React.useCallback(async (data: Omit<Subscription, 'id' | 'status'>) => {
    if (!hasPermission('manage_roles')) return;
    await addItem('subscriptions', { ...data, status: 'active' });
  }, [hasPermission]);

  const updateSubscription = React.useCallback(async (id: string, updates: Partial<Subscription>) => {
    if (!hasPermission('manage_roles')) return;
    await updateItem('subscriptions', id, updates);
  }, [hasPermission]);

  const deleteSubscription = React.useCallback(async (id: string) => {
    if (!hasPermission('manage_roles')) return;
    await deleteItem('subscriptions', id);
  }, [hasPermission]);

  const addMailingList = React.useCallback(async (data: Omit<MailingList, 'id'>) => {
    if (!hasPermission('manage_roles')) return;
    await addItem('mailingLists', data);
  }, [hasPermission]);
  
  const updateMailingList = React.useCallback(async (id: string, data: { name: string; emails: string[] }) => {
    if (!hasPermission('manage_roles')) return;
    await updateItem('mailingLists', id, data);
  }, [hasPermission]);
  
  const deleteMailingList = React.useCallback(async (id: string) => {
    if (!hasPermission('manage_roles')) return { success: false, error: "Yetkiniz yok." };
    await deleteItem('mailingLists', id);
    return { success: true };
  }, [hasPermission]);

  const getNextGkkLotSequence = React.useCallback(async (productName: string, year: string): Promise<number> => {
    if (!hasPermission('create_gkk_item')) throw new Error('GKK kaydı oluşturma yetkiniz yok.');
    const q = query(collection(db, 'gkkItems'), where('product', '==', productName));
    const snapshot = await getDocs(q);
    const itemsThisYear = snapshot.docs.map(doc => doc.data() as GkkItem).filter(item => item.rawMaterialLot && item.rawMaterialLot.startsWith(year.substring(2)));
    if (itemsThisYear.length === 0) return 1;
    const latestSequence = itemsThisYear.reduce((maxSeq, item) => {
        const seq = parseInt(item.rawMaterialLot.substring(2, 5), 10);
        return !isNaN(seq) && seq > maxSeq ? seq : maxSeq;
    }, 0);
    return latestSequence + 1;
  }, [hasPermission]);

  const addGkkItem = React.useCallback(async (data: Omit<GkkItem, 'id' | 'createdAt' | 'createdBy'>) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('create_gkk_item')) throw new Error('GKK kaydı oluşturma yetkiniz yok.');
    const ref = doc(collection(db, 'gkkItems'));
    const selectedProduct = state.gkkProducts.find(product => product.name === data.product);
    const item = {
      ...data,
      reportProductId: selectedProduct?.id,
      reportTemplateSnapshot: snapshotGkkReportTemplate(selectedProduct?.template),
      createdAt: new Date().toISOString(),
      createdBy: currentUser.name,
    };
    const notification = await prepareWorkflowNotification(currentUser, 'gkk', ref.id);
    const batch = writeBatch(db); batch.set(ref, removeUndefinedFields(item)); notification.write(batch, null, item);
    await batch.commit(); notification.dispatch();
    void logAuditEvent({
      action: 'create',
      module: 'gkk',
      entityId: ref.id,
      entityLabel: data.rawMaterialLot || data.product,
      summary: `GKK kaydı oluşturuldu (${data.product}${data.rawMaterialLot ? ` · Lot: ${data.rawMaterialLot}` : ''})`,
      actor: currentUser,
    });
  }, [state.currentUser, state.gkkProducts, hasPermission]);
  
   const updateGkkItem = React.useCallback(async (id: string, data: Partial<Omit<GkkItem, 'id' | 'createdAt' | 'createdBy'>>) => {
    if ('report' in data && !hasPermission('edit_gkk_reports')) throw new Error('GKK raporu düzenleme yetkiniz yok.');
    if (Object.keys(data).some(key => key !== 'report') && !hasPermission('edit_gkk_item')) throw new Error('GKK kaydı düzenleme yetkiniz yok.');
    if ('status' in data && state.currentUser) await updateWorkflowRecord(state.currentUser, 'gkk', id, data);
    else await updateItem('gkkItems', id, data);
  }, [hasPermission, state.currentUser]);

  const deleteGkkItem = React.useCallback(async (id: string) => {
    if (!hasPermission('delete_gkk_item')) throw new Error('GKK kaydı silme yetkiniz yok.');
    const target = state.gkkItems.find(item => item.id === id);
    await deleteItem('gkkItems', id);
    void logAuditEvent({
      action: 'delete',
      module: 'gkk',
      entityId: id,
      entityLabel: target?.rawMaterialLot || target?.product || id,
      summary: `GKK kaydı silindi (${target?.product || id}${target?.rawMaterialLot ? ` · Lot: ${target.rawMaterialLot}` : ''})`,
      actor: state.currentUser,
    });
  }, [hasPermission, state.gkkItems, state.currentUser]);

  const addGkkSupplier = React.useCallback(async (data: Omit<GkkSupplier, 'id'>) => {
    if (!hasPermission('manage_gkk_definitions')) return;
    await addItem('gkkSuppliers', data);
  }, [hasPermission]);

  const updateGkkSupplier = React.useCallback(async (id: string, data: Omit<GkkSupplier, 'id'>) => {
    if (!hasPermission('manage_gkk_definitions')) return;
    await updateItem('gkkSuppliers', id, data);
  }, [hasPermission]);

  const deleteGkkSupplier = React.useCallback(async (id: string) => {
    if (!hasPermission('manage_gkk_definitions')) return;
    await deleteItem('gkkSuppliers', id);
  }, [hasPermission]);

  const addGkkProduct = React.useCallback(async (data: Omit<GkkProduct, 'id'>) => {
    if (!hasPermission('manage_gkk_definitions')) return;
    await addItem('gkkProducts', data);
  }, [hasPermission]);

  const updateGkkProduct = React.useCallback(async (id: string, data: Partial<Omit<GkkProduct, 'id'>>) => {
    if ('template' in data && !hasPermission('manage_gkk_report_templates')) throw new Error('GKK şablon düzenleme yetkiniz yok.');
    if (Object.keys(data).some(key => key !== 'template') && !hasPermission('manage_gkk_definitions')) throw new Error('GKK ürün düzenleme yetkiniz yok.');
    if ('name' in data || 'template' in data) {
      const target = doc(db, 'gkkProducts', id);
      await runTransaction(db, async transaction => {
        const document = await transaction.get(target);
        if (!document.exists()) throw new Error('GKK ürünü bulunamadı.');
        const product = { ...document.data(), id } as GkkProduct;
        transaction.update(target, removeUndefinedFields({ ...data, ...gkkProductHistoryPatch(product, data) }));
      });
      return;
    }
    await updateItem('gkkProducts', id, data);
  }, [hasPermission]);

  const deleteGkkProduct = React.useCallback(async (id: string) => {
    if (!hasPermission('manage_gkk_definitions')) return;
    await deleteItem('gkkProducts', id);
  }, [hasPermission]);
  
  const addGkkType = React.useCallback(async (data: Omit<GkkType, 'id'>) => {
      if (!hasPermission('manage_gkk_definitions')) return;
      await addItem('gkkTypes', data);
  }, [hasPermission]);
  
  const updateGkkType = React.useCallback(async (id: string, data: Omit<GkkType, 'id'>) => {
      if (!hasPermission('manage_gkk_definitions')) return;
      await updateItem('gkkTypes', id, data);
  }, [hasPermission]);
  
  const deleteGkkType = React.useCallback(async (id: string) => {
      if (!hasPermission('manage_gkk_definitions')) return;
      await deleteItem('gkkTypes', id);
  }, [hasPermission]);

  const addReferenceSample = React.useCallback(async (data: Omit<ReferenceSample, 'id' | 'createdAt' | 'createdBy' | 'date'>) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('create_reference_sample')) throw new Error('Şahit numune oluşturma yetkiniz yok.');
    await addItem<ReferenceSample>('referenceSamples', { ...data, date: new Date().toISOString(), createdAt: new Date().toISOString(), createdBy: currentUser.name });
  }, [state.currentUser, hasPermission]);
  
  const updateReferenceSample = React.useCallback(async (id: string, data: Partial<Omit<ReferenceSample, 'id' | 'createdAt' | 'createdBy'>>) => {
      if (!hasPermission('edit_reference_sample')) throw new Error('Şahit numune düzenleme yetkiniz yok.');
      await updateItem('referenceSamples', id, data);
  }, [hasPermission]);

  const deleteReferenceSample = React.useCallback(async (id: string) => {
    if (!hasPermission('delete_reference_sample')) throw new Error('Şahit numune silme yetkiniz yok.');
    await deleteItem('referenceSamples', id);
  }, [hasPermission]);

  const updateCapsuleInventory = React.useCallback(async (id: string, quantity: number) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('manage_capsule_inventory')) return;
    
    await runTransaction(db, async (transaction) => {
        const inventoryRef = doc(db, 'capsuleInventory', id);
        const invDoc = await transaction.get(inventoryRef);
        if (!invDoc.exists()) throw "Inventory not found!";
        
        const oldQuantity = invDoc.data().quantity || 0;
        const change = quantity - oldQuantity;
        
        transaction.update(inventoryRef, { quantity, lastUpdated: new Date().toISOString() });
        
        const logRef = doc(collection(db, 'capsuleInventoryLogs'));
        transaction.set(logRef, {
            inventoryId: id,
            product: invDoc.data().product,
            type: invDoc.data().type,
            change,
            reason: 'Manuel Düzeltme',
            operator: currentUser.name,
            timestamp: new Date().toISOString()
        });
    });
  }, [state.currentUser, hasPermission]);

  const withdrawFromCapsuleInventory = React.useCallback(async (id: string, quantity: number, description: string) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('manage_capsule_inventory')) return;
    
    await runTransaction(db, async (transaction) => {
        const inventoryRef = doc(db, 'capsuleInventory', id);
        const invDoc = await transaction.get(inventoryRef);
        if (!invDoc.exists()) throw "Inventory not found!";
        
        const currentQuantity = invDoc.data().quantity || 0;
        if (currentQuantity < quantity) throw "Yetersiz stok!";
        
        transaction.update(inventoryRef, { quantity: increment(-quantity), lastUpdated: new Date().toISOString() });
        
        const logRef = doc(collection(db, 'capsuleInventoryLogs'));
        transaction.set(logRef, {
            inventoryId: id,
            product: invDoc.data().product,
            type: invDoc.data().type,
            change: -quantity,
            reason: 'Çıkış',
            description,
            operator: currentUser.name,
            timestamp: new Date().toISOString()
        });
    });
  }, [state.currentUser, hasPermission]);


  const contextValue = React.useMemo(() => ({
    ...state,
    login,
    loginWithId,
    logout,
    hasPermission,
    fetchMachines,
    fetchMachineLayouts,
    fetchFloorElements,
    fetchMalfunctions,
    fetchDowntimes,
    fetchWorkOrders,
    fetchShipments,
    fetchCupShipments,
    fetchAndSetMalfunctions,
    fetchAndSetDowntimes,
    fetchAndSetShipments,
    fetchAndSetCupShipments,
    fetchUsers,
    fetchRoles,
    fetchDepartments,
    fetchHats,
    fetchCategories,
    fetchAnnouncements,
    fetchMoldLogs,
    fetchCupLogs,
    fetchOrsLogs,
    fetchLeadcoreLogs,
    fetchFmjPresLogs,
    fetchTirnakAcmaLogs,
    fetchPartMappings,
    fetchQuarantineItems,
    fetchChemicalLogs,
    fetchTasks,
    fetchGeneratedLots,
    fetchSubscriptions,
    fetchMailingLists,
    fetchAutomationFaults,

    fetchAndSetProductionEntries,
    fetchRecentProductionEntries,
    fetchProductionEntriesForMachine,
    recalculateAllWorkOrderTotals,
    updateMachineLayout,
    addFloorElement,
    updateFloorElement,
    deleteFloorElement,
    addMalfunction,
    updateMalfunction,
    updateMalfunctionStatus,
    deleteMalfunction,
    addDowntime,
    updateDowntime,
    updateDowntimeStatus,
    deleteDowntime,
    addWorkOrder,
    updateWorkOrder,
    updateWorkOrderStatus,
    deleteWorkOrder,
    addProductionEntry,
    updateProductionEntry,
    deleteProductionEntry,
    addMachine,
    updateMachine,
    updateMachineOrder,
    deleteMachine,
    copyMachine,
    addUser,
    updateUser,
    updateUserReportConfig,
    saveDashboardShortcuts,
    deleteUser,
    updatePassword,
    updateUserMachineAuth,
    updateUserCustomPermissions,
    addRole,
    deleteRole,
    updateRolePermissions,
    updateRoleOrder,
    updateRoleColor,
    addCategory,
    updateCategory,
    updateCategoryOrder,
    deleteCategory,
    addHat,
    updateHat,
    updateHatOrder,
    deleteHat,
    addDepartment,
    updateDepartment,
    updateDepartmentOrder,
    deleteDepartment,
    addAnnouncement,
    deleteAnnouncement,
    markAnnouncementsAsRead,
    addShipment,
    reviewShipment,
    updateShipment,
    deleteShipment,
    initializeShipmentPalletPlan,
    addShipmentLot,
    updateShipmentLot,
    deleteShipmentLot,
    addShipmentPallet,
    deleteShipmentPallet,
    updateShipmentPallet,
    updateShipmentPalletStatus,
    revertShipmentPalletStatus,
    allocateShipmentBoxes,
    saveShipmentPalletBoxes,
    saveShipmentMixedBox,
    removeShipmentBoxes,
    transferShipmentBoxes,
    addCupShipment,
    addAutomationFault,
    updateAutomationFault,
    deleteAutomationFault,
    reviewCupShipment,
    ensureCupShipmentQr,
    updateCupShipment,
    deleteCupShipment,
    revertCupShipmentStatus,
    addMoldLog,
    updateMoldLog,
    deleteMoldLog,
    addCupLog,
    updateCupLog,
    deleteCupLog,
    addOrsLog,
    updateOrsLog,
    deleteOrsLog,
    addLeadcoreLog,
    updateLeadcoreLog,
    deleteLeadcoreLog,
    addFmjPresLog,
    updateFmjPresLog,
    deleteFmjPresLog,
    addTirnakAcmaLog,
    updateTirnakAcmaLog,
    deleteTirnakAcmaLog,
    addPartMapping,
    updatePartMapping,
    deletePartMapping,
    addQuarantineItem,
    updateQuarantineItem,
    requestQuarantineRelease,
    reviewQuarantineRelease,
    reviewQuarantineGeneralManager,
    completeQuarantineRelease,
    removeQuarantineReleaseApproval,
    deleteQuarantineItem,
    manageQuarantineHistory,
    addQuarantineAttachment,
    removeQuarantineAttachment,
    addChemicalLog,
    updateChemicalLog,
    deleteChemicalLog,
    addTask,
    updateTaskStatus,
    updateTask,
    saveTaskAssigneeGroups,
    saveNotificationPreferences,
    addComment,
    updateTaskChecklist,
    deleteTask,
    addGeneratedLot,
    deleteGeneratedLot,
    addSubscription,
    updateSubscription,
    deleteSubscription,
    addMailingList,
    updateMailingList,
    deleteMailingList,
    fetchGkkItems,
    fetchGkkSuppliers,
    fetchGkkProducts,
    fetchGkkTypes,
    addGkkItem,
    updateGkkItem,
    deleteGkkItem,
    addGkkSupplier,
    updateGkkSupplier,
    deleteGkkSupplier,
    addGkkProduct,
    updateGkkProduct,
    deleteGkkProduct,
    addGkkType,
    updateGkkType,
    deleteGkkType,
    getNextGkkLotSequence,
    fetchReferenceSamples,
    addReferenceSample,
    updateReferenceSample,
    deleteReferenceSample,
    fetchCapsuleInventory,
    fetchCapsuleInventoryLogs,
    updateCapsuleInventory,
    withdrawFromCapsuleInventory,
  }), [state, login, loginWithId, logout, hasPermission, fetchMachines, fetchMachineLayouts, fetchFloorElements, fetchMalfunctions, fetchDowntimes, fetchWorkOrders, fetchShipments, fetchCupShipments, fetchAndSetMalfunctions, fetchAndSetDowntimes, fetchAndSetShipments, fetchAndSetCupShipments, fetchUsers, fetchRoles, fetchDepartments, fetchHats, fetchCategories, fetchAnnouncements, fetchMoldLogs, fetchCupLogs, fetchOrsLogs, fetchLeadcoreLogs, fetchFmjPresLogs, fetchTirnakAcmaLogs, fetchPartMappings, fetchQuarantineItems, fetchChemicalLogs, fetchTasks, fetchGeneratedLots, fetchSubscriptions, fetchMailingLists, fetchAndSetProductionEntries, fetchRecentProductionEntries, fetchProductionEntriesForMachine, recalculateAllWorkOrderTotals, updateMachineLayout, addFloorElement, updateFloorElement, deleteFloorElement, addMalfunction, updateMalfunction, updateMalfunctionStatus, deleteMalfunction, addDowntime, updateDowntime, updateDowntimeStatus, deleteDowntime, addWorkOrder, updateWorkOrder, updateWorkOrderStatus, deleteWorkOrder, addProductionEntry, updateProductionEntry, deleteProductionEntry, addMachine, updateMachine, updateMachineOrder, deleteMachine, copyMachine, addUser, updateUser, updateUserReportConfig, saveDashboardShortcuts, deleteUser, updatePassword, updateUserMachineAuth, addRole, deleteRole, updateRolePermissions, updateRoleOrder, updateRoleColor, addCategory, updateCategory, updateCategoryOrder, deleteCategory, addHat, updateHat, updateHatOrder, deleteHat, addDepartment, updateDepartment, updateDepartmentOrder, deleteDepartment, addAnnouncement, deleteAnnouncement, markAnnouncementsAsRead, addShipment, reviewShipment, updateShipment, deleteShipment, initializeShipmentPalletPlan, addShipmentLot, updateShipmentLot, deleteShipmentLot, addShipmentPallet, deleteShipmentPallet, updateShipmentPallet, updateShipmentPalletStatus, revertShipmentPalletStatus, allocateShipmentBoxes, saveShipmentPalletBoxes, saveShipmentMixedBox, removeShipmentBoxes, transferShipmentBoxes, addCupShipment, reviewCupShipment, ensureCupShipmentQr, updateCupShipment, deleteCupShipment, revertCupShipmentStatus, addMoldLog, updateMoldLog, deleteMoldLog, addCupLog, updateCupLog, deleteCupLog, addOrsLog, updateOrsLog, deleteOrsLog, addLeadcoreLog, updateLeadcoreLog, deleteLeadcoreLog, addFmjPresLog, updateFmjPresLog, deleteFmjPresLog, addTirnakAcmaLog, updateTirnakAcmaLog, deleteTirnakAcmaLog, addPartMapping, updatePartMapping, deletePartMapping, addQuarantineItem, updateQuarantineItem, requestQuarantineRelease, reviewQuarantineRelease, reviewQuarantineGeneralManager, completeQuarantineRelease, removeQuarantineReleaseApproval, deleteQuarantineItem, manageQuarantineHistory, addQuarantineAttachment, removeQuarantineAttachment, addChemicalLog, updateChemicalLog, deleteChemicalLog, addTask, updateTaskStatus, updateTask, saveTaskAssigneeGroups, addComment, updateTaskChecklist, deleteTask, saveNotificationPreferences, addGeneratedLot, deleteGeneratedLot, addSubscription, updateSubscription, deleteSubscription, addMailingList, updateMailingList, deleteMailingList, fetchGkkItems, fetchGkkSuppliers, fetchGkkProducts, fetchGkkTypes, addGkkItem, updateGkkItem, deleteGkkItem, addGkkSupplier, updateGkkSupplier, deleteGkkSupplier, addGkkProduct, updateGkkProduct, deleteGkkProduct, addGkkType, updateGkkType, deleteGkkType, getNextGkkLotSequence, fetchReferenceSamples, addReferenceSample, updateReferenceSample, deleteReferenceSample, fetchCapsuleInventory, fetchCapsuleInventoryLogs, updateCapsuleInventory, withdrawFromCapsuleInventory]);

  return <StoreContext.Provider value={contextValue}>{children}</StoreContext.Provider>;
}
