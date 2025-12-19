
'use client';

import * as React from 'react';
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
  type ReferenceSample as ReferenceSampleType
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
import { collection, doc, writeBatch, query, orderBy, onSnapshot, updateDoc, getDocs, where, limit, getDoc, QueryConstraint, runTransaction, Timestamp, increment, startAt, endAt, arrayUnion, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { parseTurkishDate, removeUndefinedFields } from './utils';
import { type Permission } from './permissions';
import { type DateRange } from 'react-day-picker';
import { addDays, format, isSunday, isSaturday, startOfDay, endOfDay } from 'date-fns';
import { tr } from 'date-fns/locale';
import _ from 'lodash';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';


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
export type CupShipment = CupShipmentType;
export type Downtime = DowntimeType;
export type Role = RoleType;
export type MetricDefinition = MetricDefinitionType;
export type MoldLog = MoldLogType;
export type CupLog = CupLogType;
export type OrsLog = OrsLogType;
export type LeadcoreLog = FmjPresLogType;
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


// Store context
type StoreState = {
  malfunctions: Malfunction[];
  downtimes: Downtime[];
  workOrders: WorkOrder[];
  productionEntries: ProductionEntry[];
  machines: Machine[];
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
  generatedLots: GeneratedLot[];
  subscriptions: Subscription[];
  mailingLists: MailingList[];
  gkkItems: GkkItem[];
  gkkSuppliers: GkkSupplier[];
  gkkProducts: GkkProduct[];
  gkkTypes: GkkType[];
  referenceSamples: ReferenceSample[];
  currentUser: User | null;
  loggedInUserEmail: string | null;
  isLoading: boolean;
  isFetchingProductionEntries: boolean;
  unreadAnnouncementsCount: number;
  pendingQcApprovalCount: number;
  pendingKfApprovalCount: number;
  pendingKkConditionalApprovalCount: number;
  pendingKfConditionalApprovalCount: number;
  dataLoaded: {
    machines: boolean;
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
  };
};

type StoreActions = {
  login: (email: string, password_DO_NOT_USE_IN_REAL_APP: string) => Promise<{ success: boolean; error?: string }>;
  loginWithId: (loginId: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  hasPermission: (permission: Permission) => boolean;
  // On-demand fetch actions
  fetchMachines: () => Promise<void>;
  fetchMalfunctions: () => Promise<void>;
  fetchDowntimes: () => Promise<void>;
  fetchWorkOrders: (dateRange?: DateRange, recordLimit?: number) => Promise<void>;
  fetchShipments: () => Promise<void>;
  fetchCupShipments: () => Promise<void>;
  fetchUsers: () => Promise<void>;
  fetchRoles: () => Promise<void>;
  fetchDepartments: () => Promise<void>;
  fetchHats: () => Promise<void>;
  fetchCategories: () => Promise<void>;
  fetchAnnouncements: () => Promise<void>;
  fetchMoldLogs: () => Promise<void>;
  fetchCupLogs: () => Promise<void>;
  fetchOrsLogs: () => Promise<void>;
  fetchLeadcoreLogs: () => Promise<void>;
  fetchFmjPresLogs: () => Promise<void>;
  fetchTirnakAcmaLogs: () => Promise<void>;
  fetchPartMappings: () => Promise<void>;
  fetchQuarantineItems: () => Promise<void>;
  fetchChemicalLogs: () => Promise<void>;
  fetchTasks: () => Promise<void>;
  fetchGeneratedLots: () => Promise<void>;
  fetchSubscriptions: () => Promise<void>;
  fetchMailingLists: () => Promise<void>;
  fetchGkkItems: () => Promise<void>;
  fetchGkkSuppliers: () => Promise<void>;
  fetchGkkProducts: () => Promise<void>;
  fetchGkkTypes: () => Promise<void>;
  fetchReferenceSamples: () => Promise<void>;
  fetchAndSetProductionEntries: (filters: {
    date: DateRange | undefined;
    selectedCategory: string;
    selectedHat: string;
    selectedDepartment: string;
    selectedMachine: string;
    selectedWorkOrder: string;
  }) => Promise<void>;
  fetchRecentProductionEntries: (filters: { category?: string; hat?: string; department?: string; machine?: string; limit?: number; }) => Promise<void>;
  fetchProductionEntriesForMachine: (machineName: string, days: number) => Promise<ProductionEntry[]>;
  recalculateAllWorkOrderTotals: () => Promise<void>;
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
  addProductionEntry: (newEntryData: Omit<ProductionEntry, 'id' | 'timestamp' | 'queryTimestamp' | 'operator' | 'department' | 'hat' | 'category'> & { entryDateString?: string }) => Promise<void>;
  updateProductionEntry: (entryId: string, updatedData: Partial<Omit<ProductionEntry, 'id' | 'operator'>>) => Promise<void>;
  deleteProductionEntry: (entryId: string) => Promise<void>;
  addMachine: (newMachineData: Omit<Machine, 'id' | 'status'>) => Promise<void>;
  updateMachine: (machineId: string, updates: Partial<Omit<Machine, 'id' | 'name'>>) => Promise<void>;
  updateMachineOrder: (machines: Machine[]) => Promise<void>;
  deleteMachine: (machineId: string) => Promise<{ success: boolean; error?: string }>;
  copyMachine: (originalMachineId: string, newMachineName: string) => Promise<{ success: boolean; error?: string }>;
  addUser: (newUserData: Omit<User, 'id' | 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines' | 'reportConfigs'> & { password_DO_NOT_USE_IN_REAL_APP: string}) => Promise<{ success: boolean; error?: string }>;
  updateUser: (uid: string, updatedData: Partial<Pick<User, 'name' | 'role' | 'avatar' | 'loginId'>>) => Promise<void>;
  updateUserReportConfig: (config: User['reportConfigs']) => Promise<void>;
  deleteUser: (uid: string) => Promise<{ success: boolean; error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
  updateUserMachineAuth: (userId: string, assignedMachines: string[]) => Promise<void>;
  addRole: (roleName: string) => Promise<{ success: boolean, error?: string }>;
  deleteRole: (roleId: string) => Promise<{ success: boolean, error?: string }>;
  updateRolePermissions: (roleId: string, permissions: Role['permissions']) => Promise<void>;
  updateRoleOrder: (roles: Role[]) => Promise<void>;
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
  addShipment: (newShipmentData: Omit<Shipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp' | 'status' | 'qcTechnicianName' | 'qcTechnicianEmail' | 'qcTimestamp' | 'qcNotes' | 'capsuleFactoryApproverName' | 'capsuleFactoryApproverEmail' | 'capsuleFactoryApprovalTimestamp'>) => Promise<void>;
  reviewShipment: (shipmentId: string, decision: Shipment['status'], notes: string) => Promise<void>;
  updateShipment: (shipmentId: string, updates: Partial<Omit<Shipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp'>>) => Promise<void>;
  deleteShipment: (shipmentId: string) => Promise<void>;
  addCupShipment: (newShipmentData: Partial<Omit<CupShipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp'>>) => Promise<void>;
  reviewCupShipment: (shipmentId: string, decision: 'Onaylandı' | 'Reddet' | 'Beklemede', notes: string) => Promise<void>;
  updateCupShipment: (shipmentId: string, updates: Partial<CupShipment>) => Promise<void>;
  deleteCupShipment: (shipmentId: string) => Promise<void>;
  revertCupShipmentStatus: (shipmentId: string) => Promise<void>;
  addMoldLog: (newLogData: Partial<Omit<MoldLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateMoldLog: (logId: string, updates: Partial<Omit<MoldLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateMoldLogSignature: (logId: string, signatureType: 'install' | 'scrap' | 'removal') => Promise<void>;
  deleteMoldLog: (logId: string) => Promise<void>;
  addCupLog: (newLogData: Partial<Omit<CupLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateCupLog: (logId: string, updates: Partial<Omit<CupLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateCupLogSignature: (logId: string, signatureType: 'install' | 'scrap' | 'removal') => Promise<void>;
  deleteCupLog: (logId: string) => Promise<void>;
  addOrsLog: (newLogData: Partial<Omit<OrsLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateOrsLog: (logId: string, updates: Partial<Omit<OrsLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateOrsLogSignature: (logId: string, signatureType: 'install' | 'scrap' | 'removal') => Promise<void>;
  deleteOrsLog: (logId: string) => Promise<void>;
  addLeadcoreLog: (newLogData: Partial<Omit<LeadcoreLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateLeadcoreLog: (logId: string, updates: Partial<Omit<LeadcoreLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateLeadcoreLogSignature: (logId: string, signatureType: 'install' | 'scrap' | 'removal') => Promise<void>;
  deleteLeadcoreLog: (logId: string) => Promise<void>;
  addFmjPresLog: (newLogData: Partial<Omit<FmjPresLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateFmjPresLog: (logId: string, updates: Partial<Omit<FmjPresLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateFmjPresLogSignature: (logId: string, signatureType: 'install' | 'scrap' | 'removal') => Promise<void>;
  deleteFmjPresLog: (logId: string) => Promise<void>;
  addTirnakAcmaLog: (newLogData: Partial<Omit<TirnakAcmaLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateTirnakAcmaLog: (logId: string, updates: Partial<Omit<TirnakAcmaLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => Promise<void>;
  updateTirnakAcmaLogSignature: (logId: string, signatureType: 'install' | 'scrap' | 'removal') => Promise<void>;
  deleteTirnakAcmaLog: (logId: string) => Promise<void>;
  addPartMapping: (newPartData: Omit<PartMapping, 'id'>) => Promise<void>;
  updatePartMapping: (partId: string, updates: Omit<PartMapping, 'id'>) => Promise<void>;
  deletePartMapping: (partId: string) => Promise<void>;
  addQuarantineItem: (newItemData: Omit<QuarantineItem, 'id' | 'entryDate' | 'status' | 'enteredBy'>) => Promise<void>;
  updateQuarantineItem: (itemId: string, updates: Partial<Omit<QuarantineItem, 'id' | 'status' | 'enteredBy'>>) => Promise<void>;
  releaseQuarantineItem: (itemId: string, quantityToRelease: number) => Promise<void>;
  deleteQuarantineItem: (itemId: string) => Promise<void>;
  addChemicalLog: (newItemData: Omit<ChemicalLog, 'id' | 'timestamp' | 'userName'>) => Promise<void>;
  updateChemicalLog: (logId: string, updates: Partial<Omit<ChemicalLog, 'id' | 'timestamp' | 'userName'>>) => Promise<void>;
  deleteChemicalLog: (logId: string) => Promise<void>;
  addTask: (newTaskData: Omit<Task, 'id' | 'createdAt' | 'creatorId' | 'creatorName' | 'assigneeNames' | 'assigneeAvatars' | 'comments'>) => Promise<void>;
  updateTaskStatus: (taskId: string, newStatus: Task['status']) => Promise<void>;
  addComment: (taskId: string, commentText: string) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  addGeneratedLot: (lotNumber: string) => Promise<void>;
  deleteGeneratedLot: (lotId: string) => Promise<void>;
  addSubscription: (subscriptionData: Omit<Subscription, 'id' | 'status'>) => Promise<void>;
  updateSubscription: (subscriptionId: string, updates: Partial<Subscription>) => Promise<void>;
  deleteSubscription: (subscriptionId: string) => Promise<void>;
  addMailingList: (data: Omit<MailingList, 'id'>) => Promise<void>;
  updateMailingList: (id: string, data: { name: string; emails: string[] }) => Promise<void>;
  deleteMailingList: (id: string) => Promise<{ success: boolean; error?: string }>;
  addGkkItem: (data: Omit<GkkItem, 'id' | 'createdAt' | 'createdBy'>) => Promise<void>;
  updateGkkItem: (id: string, data: Partial<Omit<GkkItem, 'id' | 'createdAt' | 'createdBy'>>) => Promise<void>;
  deleteGkkItem: (id: string) => Promise<void>;
  addGkkSupplier: (data: Omit<GkkSupplier, 'id'>) => Promise<void>;
  updateGkkSupplier: (id: string, data: Omit<GkkSupplier, 'id'>) => Promise<void>;
  deleteGkkSupplier: (id: string) => Promise<void>;
  addGkkProduct: (data: Omit<GkkProduct, 'id'>) => Promise<void>;
  updateGkkProduct: (id: string, data: Omit<GkkProduct, 'id'>) => Promise<void>;
  deleteGkkProduct: (id: string) => Promise<void>;
  addGkkType: (data: Omit<GkkType, 'id'>) => Promise<void>;
  updateGkkType: (id: string, data: Omit<GkkType, 'id'>) => Promise<void>;
  deleteGkkType: (id: string) => Promise<void>;
  getNextGkkLotSequence: (productName: string, year: string) => Promise<number>;
  addReferenceSample: (data: Omit<ReferenceSample, 'id' | 'createdAt' | 'createdBy' | 'date'>) => Promise<void>;
  updateReferenceSample: (id: string, data: Partial<Omit<ReferenceSample, 'id' | 'createdAt' | 'createdBy'>>) => Promise<void>;
  deleteReferenceSample: (id: string) => Promise<void>;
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


const calculateEstimatedRemainingTime = (workOrder: WorkOrder, dailyWorkHours = 16): string => {
    if (!workOrder.departmentHourlyCapacities) {
        return 'Hesaplanamıyor';
    }

    let maxHours = 0;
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
                }
            }
        }
    }
    
    if (maxHours <= 0) {
        return 'Tamamlandı';
    }

    const totalDays = Math.floor(maxHours / dailyWorkHours);
    const remainingHours = Math.round(maxHours % dailyWorkHours);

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
  const [state, setState] = React.useState<StoreState>({
    malfunctions: [],
    downtimes: [],
    workOrders: [],
    productionEntries: [],
    machines: [],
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
    generatedLots: [],
    subscriptions: [],
    mailingLists: [],
    gkkItems: [],
    gkkSuppliers: [],
    gkkProducts: [],
    gkkTypes: [],
    referenceSamples: [],
    currentUser: null,
    loggedInUserEmail: null,
    isLoading: true,
    isFetchingProductionEntries: false,
    unreadAnnouncementsCount: 0,
    pendingQcApprovalCount: 0,
    pendingKfApprovalCount: 0,
    pendingKkConditionalApprovalCount: 0,
    pendingKfConditionalApprovalCount: 0,
    dataLoaded: {
      machines: false,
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
    const unsubscribe = onAuthStateChanged(auth, async (authUser) => {
      setState(prevState => ({ ...prevState, isLoading: true }));
      try {
        if (authUser) {
          await setupInitialDataIfNeeded();
          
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
          await updateDoc(doc(db, "users", authUser.uid), { lastLogin: newLoginTime }).catch(() => {});
          
          const allRoles = await getItems<Role>('roles');
          const allUsers = await getItems<User>('users');
          
          setState(prevState => ({
            ...prevState,
            currentUser: userProfile,
            loggedInUserEmail: authUser.email,
            roles: allRoles,
            users: allUsers,
            isLoading: false,
            dataLoaded: {
              ...prevState.dataLoaded,
              users: true,
              roles: true,
            }
          }));

        } else {
          // User is logged out, reset the state completely
          setState({
            malfunctions: [],
            downtimes: [],
            workOrders: [],
            productionEntries: [],
            machines: [],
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
            generatedLots: [],
            subscriptions: [],
            mailingLists: [],
            gkkItems: [],
            gkkSuppliers: [],
            gkkProducts: [],
            gkkTypes: [],
            referenceSamples: [],
            currentUser: null,
            loggedInUserEmail: null,
            isLoading: false,
            isFetchingProductionEntries: false,
            unreadAnnouncementsCount: 0,
            pendingQcApprovalCount: 0,
            pendingKfApprovalCount: 0,
            pendingKkConditionalApprovalCount: 0,
            pendingKfConditionalApprovalCount: 0,
            dataLoaded: {
              machines: false,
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
            },
          });
        }
      } catch (error) {
        console.error("Critical error during authentication state change:", error);
        setState(prevState => ({
            ...prevState,
            currentUser: null,
            loggedInUserEmail: null,
            isLoading: false,
        }));
      }
    });

    return () => unsubscribe();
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

      // Manually set the user as logged in
      setState(prev => ({
        ...prev,
        currentUser: userProfile,
        loggedInUserEmail: userProfile.email,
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
    
    if (roles.length === 0) {
        console.warn(`Permission check for '${permission}' failed for user '${currentUser.email}' because roles are not loaded yet.`);
        return false;
    }

    const userRole = roles.find(r => r.id === currentUser.role);

    if (!userRole) {
      return false;
    }

    return userRole.permissions[permission] === true;
  }, [state.currentUser, state.roles]);

  const fetchMachines = React.useCallback(async () => {
    if (state.dataLoaded.machines) return;
    const q = query(collection(db, 'machines'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
        const loadedMachines = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Machine));
        setState(prev => {
            if (_.isEqual(prev.machines, loadedMachines)) return prev;
            const finalMachines = _recalculateMachineStatuses(loadedMachines, prev.malfunctions, prev.downtimes);
            return {
                ...prev,
                machines: finalMachines,
                dataLoaded: { ...prev.dataLoaded, machines: true },
            };
        });
      },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'machines',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
}, [state.dataLoaded.machines]);


  const fetchMalfunctions = React.useCallback(async () => {
    if (state.dataLoaded.malfunctions) return;
    const q = query(collection(db, 'malfunctions'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
        const loadedMalfunctions = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Malfunction));
        setState(prev => {
           if (_.isEqual(prev.malfunctions, loadedMalfunctions)) return prev;
            const finalMachines = _recalculateMachineStatuses(prev.machines, loadedMalfunctions, prev.downtimes);
            return {
                ...prev,
                malfunctions: loadedMalfunctions,
                machines: finalMachines,
                dataLoaded: { ...prev.dataLoaded, malfunctions: true },
            };
        });
      },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'malfunctions',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, [state.dataLoaded.malfunctions]);
  
  const fetchDowntimes = React.useCallback(async () => {
    if (state.dataLoaded.downtimes) return;
    const q = query(collection(db, 'downtimes'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
       const loadedDowntimes = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Downtime));
       setState(prev => {
          if (_.isEqual(prev.downtimes, loadedDowntimes)) return prev;
          const finalMachines = _recalculateMachineStatuses(prev.machines, prev.malfunctions, loadedDowntimes);
          return {
              ...prev,
              downtimes: loadedDowntimes,
              machines: finalMachines,
              dataLoaded: { ...prev.dataLoaded, downtimes: true },
          };
      });
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'downtimes',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, [state.dataLoaded.downtimes]);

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
    }

    const q = query(collection(db, 'workOrders'), ...constraints);
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
        const loadedWorkOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as WorkOrder));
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
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'workOrders',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, []);

  const fetchShipments = React.useCallback(async () => {
    if (state.dataLoaded.shipments) return;
    const q = query(collection(db, 'shipments'), orderBy('submissionTimestamp', 'desc'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedShipments = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shipment));
      setState(prev => ({
          ...prev,
          shipments: loadedShipments,
          dataLoaded: { ...prev.dataLoaded, shipments: true },
      }));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'shipments',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, [state.dataLoaded.shipments]);

  const fetchCupShipments = React.useCallback(async () => {
    if (state.dataLoaded.cupShipments) return;
    const q = query(collection(db, 'cupShipments'), orderBy('submissionTimestamp', 'desc'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedShipments = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CupShipment));
      const { qcCount, kkConditionalCount, kfCount, kfConditionalCount } = calculatePendingCupShipments(loadedShipments);
      setState(prev => ({
          ...prev,
          cupShipments: loadedShipments,
          pendingQcApprovalCount: qcCount,
          pendingKkConditionalApprovalCount: kkConditionalCount,
          pendingKfApprovalCount: kfCount,
          pendingKfConditionalApprovalCount: kfConditionalCount,
          dataLoaded: { ...prev.dataLoaded, cupShipments: true },
      }));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'cupShipments',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, [state.dataLoaded.cupShipments, calculatePendingCupShipments]);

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
    return () => unsubscribe();
  }, [state.dataLoaded.users]);
  
  const fetchRoles = React.useCallback(async () => {
    if (state.dataLoaded.roles) return;
    const q = query(collection(db, 'roles'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedRoles = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Role));
      setState(prev => ({ ...prev, roles: loadedRoles, dataLoaded: { ...prev.dataLoaded, roles: true }}));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'roles',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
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
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'departments',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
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
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'hats',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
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
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'categories',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, [state.dataLoaded.categories]);
  
  const fetchAnnouncements = React.useCallback(async () => {
    if (state.dataLoaded.announcements) return;
    const q = query(collection(db, 'announcements'), orderBy('timestamp', 'desc'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Announcement));
      setState(prev => ({
          ...prev,
          announcements: loaded,
          unreadAnnouncementsCount: calculateUnreadAnnouncements(loaded, prev.currentUser),
          dataLoaded: { ...prev.dataLoaded, announcements: true }
      }));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'announcements',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, [state.dataLoaded.announcements, state.currentUser, calculateUnreadAnnouncements]);

  const fetchMoldLogs = React.useCallback(async () => {
    if (state.dataLoaded.moldLogs) return;
    const q = query(collection(db, 'moldLogs'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedLogs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as MoldLog));
      setState(prev => ({
          ...prev,
          moldLogs: loadedLogs,
          dataLoaded: { ...prev.dataLoaded, moldLogs: true },
      }));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'moldLogs',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, [state.dataLoaded.moldLogs]);

  const fetchCupLogs = React.useCallback(async () => {
    if (state.dataLoaded.cupLogs) return;
    const q = query(collection(db, 'cupLogs'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedLogs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CupLog));
      setState(prev => ({
          ...prev,
          cupLogs: loadedLogs,
          dataLoaded: { ...prev.dataLoaded, cupLogs: true },
      }));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'cupLogs',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, [state.dataLoaded.cupLogs]);

  const fetchOrsLogs = React.useCallback(async () => {
    if (state.dataLoaded.orsLogs) return;
    const q = query(collection(db, 'orsLogs'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedLogs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as OrsLog));
      setState(prev => ({
          ...prev,
          orsLogs: loadedLogs,
          dataLoaded: { ...prev.dataLoaded, orsLogs: true },
      }));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'orsLogs',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, [state.dataLoaded.orsLogs]);

  const fetchLeadcoreLogs = React.useCallback(async () => {
    if (state.dataLoaded.leadcoreLogs) return;
    const q = query(collection(db, 'leadcoreLogs'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedLogs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as LeadcoreLog));
      setState(prev => ({
          ...prev,
          leadcoreLogs: loadedLogs,
          dataLoaded: { ...prev.dataLoaded, leadcoreLogs: true },
      }));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'leadcoreLogs',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, [state.dataLoaded.leadcoreLogs]);

  const fetchFmjPresLogs = React.useCallback(async () => {
    if (state.dataLoaded.fmjPresLogs) return;
    const q = query(collection(db, 'fmjPresLogs'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedLogs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FmjPresLog));
      setState(prev => ({
          ...prev,
          fmjPresLogs: loadedLogs,
          dataLoaded: { ...prev.dataLoaded, fmjPresLogs: true },
      }));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'fmjPresLogs',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, [state.dataLoaded.fmjPresLogs]);

  const fetchTirnakAcmaLogs = React.useCallback(async () => {
    if (state.dataLoaded.tirnakAcmaLogs) return;
    const q = query(collection(db, 'tirnakAcmaLogs'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedLogs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TirnakAcmaLog));
      setState(prev => ({
          ...prev,
          tirnakAcmaLogs: loadedLogs,
          dataLoaded: { ...prev.dataLoaded, tirnakAcmaLogs: true },
      }));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'tirnakAcmaLogs',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, [state.dataLoaded.tirnakAcmaLogs]);
  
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
    return () => unsubscribe();
  }, [state.dataLoaded.partMappings]);

  const fetchQuarantineItems = React.useCallback(async () => {
    if (state.dataLoaded.quarantineItems) return;
    const q = query(collection(db, 'quarantineItems'));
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
    return () => unsubscribe();
  }, [state.dataLoaded.quarantineItems]);
  
  const fetchChemicalLogs = React.useCallback(async () => {
    if (state.dataLoaded.chemicalLogs) return;
    const q = query(collection(db, 'chemicalLogs'), orderBy('timestamp', 'desc'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
      const loadedLogs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChemicalLog));
      setState(prev => ({
          ...prev,
          chemicalLogs: loadedLogs,
          dataLoaded: { ...prev.dataLoaded, chemicalLogs: true },
      }));
    },
      (error) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'chemicalLogs',
              operation: 'list',
          }));
      }
    );
    return () => unsubscribe();
  }, [state.dataLoaded.chemicalLogs]);

  const fetchTasks = React.useCallback(async () => {
    const { currentUser, dataLoaded, users } = state;
    if (!currentUser || dataLoaded.tasks) {
        return;
    }

    // Unsubscribe from existing listeners to avoid duplicates
    if ((window as any).tasksAssignedUnsubscribe) (window as any).tasksAssignedUnsubscribe();
    if ((window as any).tasksCreatedUnsubscribe) (window as any).tasksCreatedUnsubscribe();
    
    const assignedQuery = query(collection(db, "tasks"), where("assigneeIds", "array-contains", currentUser.id));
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
        
        setState(prev => ({
            ...prev,
            tasks: populatedTasks,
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
              queryConstraints: `where("assigneeIds", "array-contains", "${currentUser.id}")`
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

    // Store unsubscribe functions to be called on cleanup
    (window as any).tasksAssignedUnsubscribe = assignedUnsubscribe;
    (window as any).tasksCreatedUnsubscribe = createdUnsubscribe;
  }, [state.currentUser, state.users, state.dataLoaded.tasks]);

  const fetchGeneratedLots = React.useCallback(async () => {
    if (state.dataLoaded.generatedLots) return;
    const q = query(collection(db, 'generatedLots'), orderBy('createdAt', 'desc'));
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
    return () => unsubscribe();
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
    return () => unsubscribe();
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
    return () => unsubscribe();
  }, [state.dataLoaded.mailingLists]);

  const fetchGkkItems = React.useCallback(async () => {
    if (state.dataLoaded.gkkItems) return;
    const q = query(collection(db, 'gkkItems'), orderBy('acceptanceDate', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GkkItem));
      setState(prev => ({ ...prev, gkkItems: loaded, dataLoaded: { ...prev.dataLoaded, gkkItems: true } }));
    }, (error) => { console.error("Error fetching GKK items:", error); });
    return () => unsubscribe();
  }, [state.dataLoaded.gkkItems]);
  
  const fetchGkkSuppliers = React.useCallback(async () => {
    if (state.dataLoaded.gkkSuppliers) return;
    const q = query(collection(db, 'gkkSuppliers'), orderBy('name', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GkkSupplier));
      setState(prev => ({ ...prev, gkkSuppliers: loaded, dataLoaded: { ...prev.dataLoaded, gkkSuppliers: true } }));
    }, (error) => { console.error("Error fetching GKK suppliers:", error); });
    return () => unsubscribe();
  }, [state.dataLoaded.gkkSuppliers]);
  
  const fetchGkkProducts = React.useCallback(async () => {
    if (state.dataLoaded.gkkProducts) return;
    const q = query(collection(db, 'gkkProducts'), orderBy('name', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GkkProduct));
      setState(prev => ({ ...prev, gkkProducts: loaded, dataLoaded: { ...prev.dataLoaded, gkkProducts: true } }));
    }, (error) => { console.error("Error fetching GKK products:", error); });
    return () => unsubscribe();
  }, [state.dataLoaded.gkkProducts]);

  const fetchGkkTypes = React.useCallback(async () => {
    if (state.dataLoaded.gkkTypes) return;
    const q = query(collection(db, 'gkkTypes'), orderBy('name', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GkkType));
      setState(prev => ({ ...prev, gkkTypes: loaded, dataLoaded: { ...prev.dataLoaded, gkkTypes: true } }));
    }, (error) => { console.error("Error fetching GKK types:", error); });
    return () => unsubscribe();
  }, [state.dataLoaded.gkkTypes]);
  
  const fetchReferenceSamples = React.useCallback(async () => {
    if (state.dataLoaded.referenceSamples) return;
    const q = query(collection(db, 'referenceSamples'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ReferenceSample));
      setState(prev => ({
        ...prev,
        referenceSamples: loaded,
        dataLoaded: { ...prev.dataLoaded, referenceSamples: true },
      }));
    }, (error) => {
      console.error("Error fetching reference samples:", error);
      errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'referenceSamples', operation: 'list' }));
    });
    return () => unsubscribe();
  }, [state.dataLoaded.referenceSamples]);


  const fetchAndSetProductionEntries = React.useCallback(async (filters: {
    date: DateRange | undefined;
    selectedCategory: string;
    selectedHat: string;
    selectedDepartment: string;
    selectedMachine: string;
    selectedWorkOrder: string;
  }) => {
      setState(prev => ({ ...prev, isFetchingProductionEntries: true }));
      try {
          const { date, selectedCategory, selectedHat, selectedDepartment, selectedMachine, selectedWorkOrder } = filters;
          
          let constraints: QueryConstraint[] = [orderBy('queryTimestamp', 'desc'), limit(2000)];

          const q = query(collection(db, 'productionEntries'), ...constraints);

          const querySnapshot = await getDocs(q);
          let entries = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProductionEntry));
          
          // Apply filters client-side
          if (selectedWorkOrder !== 'all') {
              entries = entries.filter(e => e.workOrderId === selectedWorkOrder);
          } else if (selectedMachine !== 'all') {
              entries = entries.filter(e => e.machine === selectedMachine);
          } else if (selectedDepartment !== 'all') {
              entries = entries.filter(e => e.department === selectedDepartment);
          } else if (selectedHat !== 'all') {
              entries = entries.filter(e => e.hat === selectedHat);
          } else if (selectedCategory !== 'all') {
              entries = entries.filter(e => e.category === selectedCategory);
          }
          
          if (date?.from) {
              const from = startOfDay(date.from);
              const to = date.to ? endOfDay(date.to) : endOfDay(date.from);
              entries = entries.filter(e => {
                  const entryDate = parseTurkishDate(e.timestamp);
                  return !isNaN(entryDate.getTime()) && entryDate >= from && entryDate <= to;
              });
          }
          
          setState(prev => ({...prev, productionEntries: entries, isFetchingProductionEntries: false}));

      } catch (error: any) {
          console.error("Error fetching production entries:", error);
          if (error.code === 'failed-precondition') {
             errorEmitter.emit('permission-error', new FirestorePermissionError({
              path: 'productionEntries',
              operation: 'list',
              queryConstraints: 'Requires a composite index. Check console for link.'
          }));
          }
          setState(prev => ({ ...prev, productionEntries: [], isFetchingProductionEntries: false }));
      }
  }, []);
  
  const fetchRecentProductionEntries = React.useCallback(async (filters: { category?: string; hat?: string; department?: string; machine?: string; limit?: number }) => {
      if (!state.currentUser) return;
      
      const { category, hat, department, machine, limit: recordLimit = 500 } = filters;
      
      const q = query(collection(db, 'productionEntries'), orderBy('queryTimestamp', 'desc'), limit(recordLimit));
      
      try {
          const querySnapshot = await getDocs(q);
          let entries = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProductionEntry));
          
          if (machine && machine !== 'all') entries = entries.filter(e => e.machine === machine);
          else if (department && department !== 'all') entries = entries.filter(e => e.department === department);
          else if (hat && hat !== 'all') entries = entries.filter(e => e.hat === hat);
          else if (category && category !== 'all') entries = entries.filter(e => e.category === category);
          
          setState(prev => ({ ...prev, productionEntries: entries.slice(0, 10) }));
      } catch (error) {
          console.error("Error fetching recent production entries:", error);
      }
  }, [state.currentUser]);
  
  const fetchProductionEntriesForMachine = React.useCallback(async (machineName: string, days: number): Promise<ProductionEntry[]> => {
    try {
        const querySnapshot = await getDocs(query(collection(db, 'productionEntries'), where('machine', '==', machineName)));
        const machineEntries = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProductionEntry));
        
        const endDate = new Date();
        const startDate = startOfDay(addDays(endDate, -days + 1));
        
        const recentEntries = machineEntries.filter(e => {
          const entryDate = new Date(e.queryTimestamp);
          return entryDate >= startDate && entryDate <= endDate;
        });

        return recentEntries.sort((a,b) => new Date(b.queryTimestamp).getTime() - new Date(a.queryTimestamp).getTime());

    } catch (error) {
        console.error(`Error fetching production entries for machine ${machineName}:`, error);
        return [];
    }
  }, []);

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

        const currentOrder = workOrderDoc.data() as WorkOrder;
        
        const openMalfunctions = malfunctions.filter(m => m.status === 'Açık');
        const openDowntimes = downtimes.filter(d => d.status === 'Açık');
        
        const departmentHourlyCapacities = calculateDepartmentCapacities(
            currentOrder.hat, 
            machines, 
            departments, 
            openMalfunctions,
            openDowntimes
        );
        
        const updatedOrderData = { ...currentOrder, departmentHourlyCapacities };
        const estimatedRemainingTime = calculateEstimatedRemainingTime(updatedOrderData);

        const updates: Partial<WorkOrder> = {
            departmentHourlyCapacities,
            estimatedRemainingTime,
        };

        await updateDoc(workOrderDocRef, removeUndefinedFields(updates));
        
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
  }, [state, hasPermission, _recalculateAndSaveWorkOrder]);

  const updateMalfunction = React.useCallback(async (id: string, updates: Partial<Omit<Malfunction, 'id' | 'reporter' | 'openDate' | 'closeDate' | 'status'>>) => {
    if (!hasPermission('manage_malfunctions')) return;
    await updateItem('malfunctions', id, updates);
  }, [hasPermission]);

  const updateMalfunctionStatus = React.useCallback(async (id: string, status: 'Açık' | 'Kapalı') => {
    if (!hasPermission('manage_malfunctions')) return;
    const updates = { status, closeDate: status === 'Kapalı' ? new Date().toLocaleString('tr-TR') : null };
    await updateItem('malfunctions', id, updates);
  }, [hasPermission, _recalculateAndSaveWorkOrder]);

  const deleteMalfunction = React.useCallback(async (malfunctionId: string) => {
      if (!hasPermission('manage_malfunctions')) return;
      await deleteItem('malfunctions', malfunctionId);
  }, [hasPermission, _recalculateAndSaveWorkOrder]);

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
  }, [state.currentUser, hasPermission, _recalculateAndSaveWorkOrder]);

  const updateDowntime = React.useCallback(async (id: string, updates: Partial<Omit<Downtime, 'id' | 'reporter' | 'openDate' | 'closeDate' | 'status'>>) => {
    if (!hasPermission('manage_downtime')) return;
    await updateItem('downtimes', id, updates);
  }, [hasPermission]);

  const updateDowntimeStatus = React.useCallback(async (id: string, status: 'Açık' | 'Kapalı') => {
    if (!hasPermission('manage_downtime')) return;
    const updates = { status, closeDate: status === 'Kapalı' ? new Date().toLocaleString('tr-TR') : null };
    await updateItem('downtimes', id, updates);
  }, [hasPermission, _recalculateAndSaveWorkOrder]);
  
  const deleteDowntime = React.useCallback(async (downtimeId: string) => {
      if (!hasPermission('manage_downtime')) return;
      await deleteItem('downtimes', downtimeId);
  }, [hasPermission, _recalculateAndSaveWorkOrder]);
  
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
      const q = query(collection(db, 'productionEntries'), where('workOrderId', '==', orderId), limit(1));
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
          return { success: false, error: "Bu iş emrine ait üretim verileri bulunduğu için silinemaz." };
      }

      try {
          await deleteItem('workOrders', orderId);
          return { success: true };
      } catch (error: any) {
          return { success: false, error: "İş emri silinirken bir hata oluştu." };
      }
  }, [hasPermission]);
  
  const addProductionEntry = React.useCallback(async (data: Omit<ProductionEntry, 'id' | 'timestamp' | 'queryTimestamp' | 'operator' | 'department' | 'hat' | 'category'> & { entryDateString?: string }) => {
    if (!hasPermission('enter_direct_production')) return;
    const { machines, departments, hats, currentUser } = state;
    if (!currentUser || !data.workOrderId) return;
    
    const workOrderRef = doc(db, 'workOrders', data.workOrderId);
    const machine = machines.find(m => m.name === data.machine);
    if (!machine) throw new Error("Machine not found!");
    const department = departments.find(d => d.name === machine.department);
    if (!department) throw new Error("Department not found!");
    const hat = hats.find(h => h.name === department.hat);
    if (!hat) throw new Error("Hat not found!");

    try {
        await runTransaction(db, async (transaction) => {
            const workOrderDoc = await transaction.get(workOrderRef);
            if (!workOrderDoc.exists()) {
                throw new Error("Work Order does not exist!");
            }
            
            const currentWorkOrder = workOrderDoc.data() as WorkOrder;
            
            const newEntryData: Omit<ProductionEntry, 'id'> = {
                machine: data.machine,
                metrics: data.metrics,
                workOrderId: data.workOrderId,
                timestamp: data.entryDateString || format(new Date(), 'dd.MM.yyyy HH:mm:ss'),
                queryTimestamp: (data.entryDateString ? parseTurkishDate(data.entryDateString) : new Date()).toISOString(),
                operator: currentUser.name,
                department: department.name,
                hat: hat.name,
                category: hat.category,
            };
            
            const newEntryRef = doc(collection(db, 'productionEntries'));
            transaction.set(newEntryRef, newEntryData);
            
            const workOrderUpdates: Partial<WorkOrder> = {
                producedByDepartment: { ...currentWorkOrder.producedByDepartment },
                scrapByDepartment: { ...currentWorkOrder.scrapByDepartment },
                salvagedByDepartment: { ...currentWorkOrder.salvagedByDepartment },
                tertiarySalvagedByDepartment: { ...currentWorkOrder.tertiarySalvagedByDepartment },
                produced: currentWorkOrder.produced || 0,
                scrap: currentWorkOrder.scrap || 0,
            };

            let totalProductionFromEntry = 0;
            const toplamMetric = machine.metricDefinitions.find(def => def.role === 'Toplam');
            if (toplamMetric) {
                totalProductionFromEntry = Number(data.metrics[toplamMetric.name]) || 0;
            } else {
                totalProductionFromEntry = machine.metricDefinitions
                    .filter(def => ['primary', 'secondary'].includes(def.role))
                    .reduce((sum, def) => sum + (Number(data.metrics[def.name]) || 0), 0);
            }

            workOrderUpdates.producedByDepartment![department.name] = (workOrderUpdates.producedByDepartment![department.name] || 0) + totalProductionFromEntry;
            workOrderUpdates.produced! += totalProductionFromEntry;
            
            const totalScrapFromEntry = machine.metricDefinitions
                .filter(def => ['scrap', 'secondary_scrap'].includes(def.role))
                .reduce((sum, def) => sum + (Number(data.metrics[def.name]) || 0), 0);
            if (totalScrapFromEntry > 0) {
                workOrderUpdates.scrapByDepartment![department.name] = (workOrderUpdates.scrapByDepartment![department.name] || 0) + totalScrapFromEntry;
                workOrderUpdates.scrap! += totalScrapFromEntry;
            }

            const totalSalvageFromEntry = Number(data.metrics[machine.metricDefinitions.find(def => def.role === 'salvage')?.name || '']) || 0;
            if (totalSalvageFromEntry > 0) {
                workOrderUpdates.salvagedByDepartment![department.name] = (workOrderUpdates.salvagedByDepartment![department.name] || 0) + totalSalvageFromEntry;
            }

            const totalTertiarySalvageFromEntry = Number(data.metrics[machine.metricDefinitions.find(def => def.role === 'tertiary_salvage')?.name || '']) || 0;
            if (totalTertiarySalvageFromEntry > 0) {
                workOrderUpdates.tertiarySalvagedByDepartment![department.name] = (workOrderUpdates.tertiarySalvagedByDepartment![department.name] || 0) + totalTertiarySalvageFromEntry;
            }

            transaction.update(workOrderRef, removeUndefinedFields(workOrderUpdates));
        });
        
        await _recalculateAndSaveWorkOrder(data.workOrderId, machines, departments, state.malfunctions, state.downtimes);
        await fetchRecentProductionEntries({hat: hat.name});
    } catch (e) {
        console.error("Transaction failed during add production entry: ", e);
        await fetchWorkOrders();
    }
  }, [state, hasPermission, fetchWorkOrders, fetchRecentProductionEntries, _recalculateAndSaveWorkOrder]);

  const updateProductionEntry = React.useCallback(async (entryId: string, updatedData: Partial<Omit<ProductionEntry, 'id' | 'operator'>>) => {
    if (!hasPermission('manage_work_orders')) {
        console.error("Permission denied: User cannot update production entries.");
        return;
    }
    
    await updateItem('productionEntries', entryId, updatedData);
    await fetchRecentProductionEntries({});
  }, [hasPermission, fetchRecentProductionEntries]);

  const deleteProductionEntry = React.useCallback(async (entryId: string) => {
      if (!hasPermission('manage_work_orders')) return;

      const entryToDeleteDoc = await getDoc(doc(db, 'productionEntries', entryId));
      if (!entryToDeleteDoc.exists()) return;
      const entryToDelete = entryToDeleteDoc.data() as ProductionEntry;
      const workOrderId = entryToDelete.workOrderId;
      
      if (!workOrderId) {
          await deleteItem('productionEntries', entryId);
          await fetchRecentProductionEntries({});
          return;
      }

      const workOrderRef = doc(db, 'workOrders', workOrderId);
      const { machines, departments } = state;
      const machine = machines.find(m => m.name === entryToDelete.machine);
      if(!machine) return;
      const department = departments.find(d => d.name === machine.department);
      if(!department) return;

      try {
          await runTransaction(db, async (transaction) => {
                const workOrderDoc = await transaction.get(workOrderRef);
                if (!workOrderDoc.exists()) {
                    throw new Error("Work Order does not exist!");
                }
                const currentWorkOrder = workOrderDoc.data() as WorkOrder;

                transaction.delete(doc(db, 'productionEntries', entryId));
                
                const workOrderUpdates: Partial<WorkOrder> = {
                    producedByDepartment: { ...currentWorkOrder.producedByDepartment },
                    scrapByDepartment: { ...currentWorkOrder.scrapByDepartment },
                    salvagedByDepartment: { ...currentWorkOrder.salvagedByDepartment },
                    tertiarySalvagedByDepartment: { ...currentWorkOrder.tertiarySalvagedByDepartment },
                    produced: currentWorkOrder.produced || 0,
                    scrap: currentWorkOrder.scrap || 0,
                };
    
                let totalProductionFromEntry = 0;
                const toplamMetric = machine.metricDefinitions.find(def => def.role === 'Toplam');
    
                if (toplamMetric) {
                    totalProductionFromEntry = Number(entryToDelete.metrics[toplamMetric.name]) || 0;
                } else {
                    totalProductionFromEntry = machine.metricDefinitions
                        .filter(def => ['primary', 'secondary'].includes(def.role))
                        .reduce((sum, def) => sum + (Number(entryToDelete.metrics[def.name]) || 0), 0);
                }
                if (totalProductionFromEntry > 0) {
                    workOrderUpdates.producedByDepartment![department.name] = (workOrderUpdates.producedByDepartment![department.name] || 0) - totalProductionFromEntry;
                    workOrderUpdates.produced! -= totalProductionFromEntry;
                }
    
                const totalScrapFromEntry = machine.metricDefinitions
                    .filter(def => ['scrap', 'secondary_scrap'].includes(def.role))
                    .reduce((sum, def) => sum + (Number(entryToDelete.metrics[def.name]) || 0), 0);
                if (totalScrapFromEntry > 0) {
                    workOrderUpdates.scrapByDepartment![department.name] = (workOrderUpdates.scrapByDepartment![department.name] || 0) - totalScrapFromEntry;
                    workOrderUpdates.scrap! -= totalScrapFromEntry;
                }
    
                const totalSalvageFromEntry = Number(entryToDelete.metrics[machine.metricDefinitions.find(def => def.role === 'salvage')?.name || '']) || 0;
                if (totalSalvageFromEntry > 0) {
                    workOrderUpdates.salvagedByDepartment![department.name] = (workOrderUpdates.salvagedByDepartment![department.name] || 0) - totalSalvageFromEntry;
                }
    
                const totalTertiarySalvageFromEntry = Number(entryToDelete.metrics[machine.metricDefinitions.find(def => def.role === 'tertiary_salvage')?.name || '']) || 0;
                if (totalTertiarySalvageFromEntry > 0) {
                    workOrderUpdates.tertiarySalvagedByDepartment![department.name] = (workOrderUpdates.tertiarySalvagedByDepartment![department.name] || 0) - totalTertiarySalvageFromEntry;
                }
                
                transaction.update(workOrderRef, removeUndefinedFields(workOrderUpdates));
          });
          await _recalculateAndSaveWorkOrder(workOrderId, machines, departments, state.malfunctions, state.downtimes);
          await fetchRecentProductionEntries({hat: department.hat});
      } catch (e) {
          console.error("Transaction failed during delete entry: ", e);
          await fetchWorkOrders();
      }
  }, [state, hasPermission, fetchWorkOrders, fetchRecentProductionEntries, _recalculateAndSaveWorkOrder]);

  const recalculateAllWorkOrderTotals = React.useCallback(async () => {
    if (!hasPermission('recalculate_work_order_totals')) return;

    const allWorkOrders = await getItems<WorkOrder>('workOrders');
    const allProductionEntries = await getItems<ProductionEntry>('productionEntries');
    const allMachines = await getItems<Machine>('machines');

    const productionByWorkOrder = allProductionEntries.reduce((acc, entry) => {
        if (!entry.workOrderId) return acc;
        if (!acc[entry.workOrderId]) {
            acc[entry.workOrderId] = [];
        }
        acc[entry.workOrderId].push(entry);
        return acc;
    }, {} as Record<string, ProductionEntry[]>);

    const batch = writeBatch(db);

    for (const order of allWorkOrders) {
        const orderEntries = productionByWorkOrder[order.id] || [];
        const newTotals: Partial<WorkOrder> = {
            produced: 0,
            scrap: 0,
            producedByDepartment: {},
            scrapByDepartment: {},
            salvagedByDepartment: {},
            tertiarySalvagedByDepartment: {},
        };

        for (const entry of orderEntries) {
            const machine = allMachines.find(m => m.name === entry.machine);
            if (!machine) continue;

            const departmentName = machine.department;

            let totalProductionFromEntry = 0;
            const toplamMetric = machine.metricDefinitions.find(def => def.role === 'Toplam');
            if (toplamMetric) {
                totalProductionFromEntry = Number(entry.metrics[toplamMetric.name]) || 0;
            } else {
                totalProductionFromEntry = machine.metricDefinitions
                    .filter(def => ['primary', 'secondary'].includes(def.role))
                    .reduce((sum, def) => sum + (Number(entry.metrics[def.name]) || 0), 0);
            }

            newTotals.produced! += totalProductionFromEntry;
            newTotals.producedByDepartment![departmentName] = (newTotals.producedByDepartment![departmentName] || 0) + totalProductionFromEntry;

            const totalScrapFromEntry = machine.metricDefinitions
                .filter(def => ['scrap', 'secondary_scrap'].includes(def.role))
                .reduce((sum, def) => sum + (Number(entry.metrics[def.name]) || 0), 0);
            
            newTotals.scrap! += totalScrapFromEntry;
            newTotals.scrapByDepartment![departmentName] = (newTotals.scrapByDepartment![departmentName] || 0) + totalScrapFromEntry;
            
            const totalSalvageFromEntry = Number(entry.metrics[machine.metricDefinitions.find(def => def.role === 'salvage')?.name || '']) || 0;
            newTotals.salvagedByDepartment![departmentName] = (newTotals.salvagedByDepartment![departmentName] || 0) + totalSalvageFromEntry;

            const totalTertiarySalvageFromEntry = Number(entry.metrics[machine.metricDefinitions.find(def => def.role === 'tertiary_salvage')?.name || '']) || 0;
            newTotals.tertiarySalvagedByDepartment![departmentName] = (newTotals.tertiarySalvagedByDepartment![departmentName] || 0) + totalTertiarySalvageFromEntry;
        }
        
        const orderRef = doc(db, "workOrders", order.id);
        batch.update(orderRef, newTotals);
    }
    
    await batch.commit();
    await fetchWorkOrders(); // Refetch all to update the UI
    await fetchRecentProductionEntries({});
  }, [hasPermission, fetchWorkOrders, fetchRecentProductionEntries]);


  const addMachine = React.useCallback(async (data: Omit<Machine, 'id' | 'status'>) => {
    if (!hasPermission('add_machine')) return;
    const newMachineData = {
        name: data.name,
        department: data.department,
        metricDefinitions: data.metricDefinitions,
        hourlyCapacity: data.hourlyCapacity,
        imageUrl: data.imageUrl,
        status: 'Aktif' as const,
        sortOrder: data.sortOrder || 999,
    };
    await addItem<Machine>('machines', newMachineData);
  }, [hasPermission]);
  
  const updateMachine = React.useCallback(async (machineId: string, updates: Partial<Omit<Machine, 'id' | 'name'>>) => {
    if (!hasPermission('edit_machine')) return;
    await updateItem('machines', machineId, updates);
  }, [hasPermission]);

  const updateMachineOrder = React.useCallback(async (machines: Machine[]) => {
    if (!hasPermission('manage_categories')) return;
    const batch = writeBatch(db);
    machines.forEach((machine, index) => {
      const machineRef = doc(db, 'machines', machine.id);
      batch.update(machineRef, { sortOrder: index });
    });
    await batch.commit();
  }, [hasPermission]);

  const deleteMachine = React.useCallback(async (machineId: string): Promise<{ success: boolean; error?: string }> => {
      if (!hasPermission('delete_machine')) return { success: false, error: "Yetkiniz yok." };
      try {
          await deleteItem('machines', machineId);
          return { success: true };
      } catch (error: any) {
          return { success: false, error: "Makine silinirken bir hata oluştu." };
      }
  }, [hasPermission]);

  const copyMachine = React.useCallback(async (originalMachineId: string, newMachineName: string): Promise<{ success: boolean; error?: string }> => {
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
          metricDefinitions: originalMachine.metricDefinitions || [],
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
    try {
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
  }, [hasPermission]);
  
  const updateUser = React.useCallback(async (uid: string, updatedData: Partial<Pick<User, 'name' | 'role' | 'avatar' | 'loginId'>>) => {
    if (!hasPermission('edit_user')) return;

    const userToUpdate = state.users.find(u => u.id === uid);
    if (userToUpdate && userToUpdate.role === 'Admin' && updatedData.role !== 'Admin') {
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
  }, [hasPermission, state.users, state.currentUser]);
  
  const updateUserReportConfig = React.useCallback(async (config: User['reportConfigs']) => {
    const currentUser = state.currentUser;
    if (!currentUser) return;
    
    // We must replace the entire map, not merge, to handle deletions correctly.
    await updateItem('users', currentUser.id, { reportConfigs: config });

    setState(prev => ({
        ...prev,
        currentUser: {
            ...prev.currentUser!,
            reportConfigs: config,
        }
    }));
  }, [state.currentUser]);

  const deleteUser = React.useCallback(async (uid: string) => {
    if (!hasPermission('delete_user')) return { success: false, error: "Yetkiniz yok." };
    // This function should ideally call a backend function to delete the user from Firebase Auth
    // For now, we just delete the Firestore document, which prevents login.
    try {
      await deleteItem('users', uid);
      return { success: true };
    } catch (error) {
      console.error("Error deleting user profile:", error);
      return { success: false, error: "Kullanıcı silinirken bir hata oluştu." };
    }
  }, [hasPermission]);
  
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
      if (!hasPermission('assign_machine_auth')) return;
      await updateItem('users', userId, { assignedMachines });
  }, [hasPermission]);
  
  const addRole = React.useCallback(async (roleName: string) => {
      if (!hasPermission('manage_roles')) return { success: false, error: "Yetkiniz yok." };
      if (state.roles.some(r => r.id.toLowerCase() === roleName.toLowerCase())) {
          return { success: false, error: "Bu rol zaten mevcut." };
      }
      const highestSortOrder = Math.max(...state.roles.map(r => r.sortOrder), 0);
      await setDoc(doc(db, 'roles', roleName), { permissions: {}, sortOrder: highestSortOrder + 1 });
      return { success: true };
  }, [hasPermission, state.roles]);
  
  const deleteRole = React.useCallback(async (roleId: string) => {
      if (!hasPermission('manage_roles')) return { success: false, error: "Yetkiniz yok." };
      if (state.users.some(u => u.role === roleId)) {
          return { success: false, error: "Bu role atanmış kullanıcılar varken rol silinemez." };
      }
      await deleteItem('roles', roleId);
      return { success: true };
  }, [hasPermission, state.users]);

  const updateRolePermissions = React.useCallback(async (roleId: string, permissions: Role['permissions']) => {
    if (!hasPermission('manage_roles') || roleId === 'Admin') return;
    await updateItem('roles', roleId, { permissions });
  }, [hasPermission]);

  const updateRoleOrder = React.useCallback(async (roles: Role[]) => {
    if (!hasPermission('manage_roles')) return;
    const batch = writeBatch(db);
    roles.forEach((role, index) => {
      const roleRef = doc(db, 'roles', role.id);
      batch.update(roleRef, { sortOrder: index });
    });
    await batch.commit();
  }, [hasPermission]);
  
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
      const categoryToDelete = state.categories.find(c => c.id === categoryId);
      if (!categoryToDelete) return { success: false, error: "Kategori bulunamadı." };

      const hatsInCategory = state.hats.filter(h => h.category === categoryToDelete.name);
      if (hatsInCategory.some(hat => state.departments.some(dept => dept.hat === hat.name))) {
        return { success: false, error: "Bu kategoriye bağlı bölümler bulunduğu için silinemez." };
      }
      
      const batch = writeBatch(db);
      batch.delete(doc(db, 'categories', categoryId));
      hatsInCategory.forEach(hat => batch.delete(doc(db, 'hats', hat.id)));
      
      await batch.commit();

      return { success: true };
  }, [hasPermission, state.categories, state.hats, state.departments, state.machines]);

  const addHat = React.useCallback(async (data: Omit<Hat, 'id'>) => {
    if (!hasPermission('manage_hats')) return;
    await addItem<Hat>('hats', data);
  }, [hasPermission]);
  
  const updateHat = React.useCallback(async (hatId: string, updates: Partial<Hat>) => {
    if (!hasPermission('manage_hats')) return;
    const hat = state.hats.find(h => h.id === hatId);
    const newName = updates.name;
    if (hat && newName && hat.name !== newName) {
        // Name is changing, we need to update all departments under this hat
        const batch = writeBatch(db);
        const departmentsToUpdate = state.departments.filter(d => d.hat === hat.name);
        
        departmentsToUpdate.forEach(dept => {
            const deptRef = doc(db, "departments", dept.id);
            batch.update(deptRef, { hat: newName });
        });
        
        const hatRef = doc(db, "hats", hatId);
        batch.update(hatRef, updates);
        
        await batch.commit();
    } else {
       await updateItem('hats', hatId, updates);
    }
  }, [hasPermission, state.hats, state.departments]);
  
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
      const hatToDelete = state.hats.find(h => h.id === hatId);
      if (hatToDelete) {
          if (state.departments.some(d => d.hat === hatToDelete.name)) {
              return { success: false, error: "Bu hatta bağlı bölümler bulunduğu için silinemez." };
          }
           await deleteItem('hats', hatId);
           return { success: true };
      }
      return { success: false, error: "Hat bulunamadı." };
  }, [hasPermission, state.hats, state.departments, state.machines]);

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
      const departmentToDelete = state.departments.find(d => d.id === departmentId);
      if (departmentToDelete) {
          const machinesInDept = state.machines.filter(m => m.department === departmentToDelete.name);
          if (machinesInDept.length > 0) {
              return { success: false, error: "Bu bölüme bağlı makineler bulunduğu için silinemez." };
          }
      }
      await deleteItem('departments', departmentId);
      return { success: true };
  }, [hasPermission, state.departments, state.machines]);
  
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
  }, [state.currentUser, hasPermission, calculateUnreadAnnouncements]);

  const deleteAnnouncement = React.useCallback(async (announcementId: string) => {
      if (!hasPermission('manage_announcements')) return;
      await deleteItem('announcements', announcementId);
  }, [hasPermission, calculateUnreadAnnouncements, state.currentUser]);
  
  const markAnnouncementsAsRead = React.useCallback(async () => {
    const currentUser = state.currentUser;
    if (!currentUser || !currentUser.id) return;
    const newTimestamp = new Date().toISOString();
    await updateItem('users', currentUser.id, { lastReadAnnouncementsTimestamp: newTimestamp });
  }, [state.currentUser]);
  
  const addShipment = React.useCallback(async (data: Omit<Shipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp' | 'status' | 'qcTechnicianName' | 'qcTechnicianEmail' | 'qcTimestamp' | 'qcNotes' | 'capsuleFactoryApproverName' | 'capsuleFactoryApproverEmail' | 'capsuleFactoryApprovalTimestamp'>) => {
    const currentUser = state.currentUser;
    if (!currentUser) return;
    if (!hasPermission('manage_shipments')) return; // Using a more generic permission
    const newShipmentData = {
      ...data,
      operatorName: currentUser.name,
      operatorEmail: currentUser.email,
      submissionTimestamp: new Date().toISOString(),
      status: 'Hazırlanıyor' as const, // Default status
      qcTechnicianName: null,
      qcTechnicianEmail: null,
      qcTimestamp: null,
      qcNotes: null,
      capsuleFactoryApproverName: null,
      capsuleFactoryApproverEmail: null,
      capsuleFactoryApprovalTimestamp: null,
    };
    await addItem<Shipment>('shipments', newShipmentData);
  }, [state.currentUser, hasPermission]);
  
  const reviewShipment = React.useCallback(async (shipmentId: string, decision: Shipment['status'], notes: string) => {
      const currentUser = state.currentUser;
      if (!currentUser) return;
      if (!hasPermission('review_shipments')) return;
      const shipment = state.shipments.find(s => s.id === shipmentId);
      if (!shipment) return;

      let updates: Partial<Shipment> = {};
      const timestamp = new Date().toISOString();
      
      const simpleStatusChange = ['Hazırlanıyor', 'Tamamlandı', 'Sevk Edildi'].includes(decision);

      if (simpleStatusChange) {
          updates.status = decision;
          updates.qcNotes = `${shipment.qcNotes || ''}\n\nYönetici Kararı: Durum ${currentUser.name} tarafından "${decision}" olarak güncellendi. Not: "${notes}"`.trim();
      }
      else if (shipment.status === 'Onay Bekliyor') {
          updates = {
              qcNotes: notes,
              qcTechnicianName: currentUser.name,
              qcTechnicianEmail: currentUser.email,
              qcTimestamp: timestamp,
              status: decision === 'Onaylandı' ? 'Kapsül Fabrikası Onayı Bekliyor' : 'Şartlı Kabul Bekliyor'
          };
      } else if (shipment.status === 'Kapsül Fabrikası Onayı Bekliyor') {
           updates = { qcNotes: `${shipment.qcNotes || ''}\n\nKapsül Fab. Notu: ${notes}`.trim()};
          if (decision === 'Reddedildi') {
              updates.status = 'Şartlı Kabul Bekliyor';
          }
          else { 
              updates.status = 'Onaylandı';
              updates.capsuleFactoryApproverName = currentUser.name;
              updates.capsuleFactoryApproverEmail = currentUser.email;
              updates.capsuleFactoryApprovalTimestamp = timestamp;
          }
      } else if (shipment.status === 'Şartlı Kabul Bekliyor') {
          if (!(currentUser.role === 'Admin' || currentUser.role === 'Yönetici')) return;
          
          updates = {
              status: decision === 'Onaylandı' ? 'Onaylandı' : 'Reddedildi', 
              qcNotes: `${shipment.qcNotes || ''}\n\nYönetici Kararı (${decision}): ${notes}`.trim(),
          };
          if (decision === 'Onaylandı') {
               updates.capsuleFactoryApproverName = currentUser.name;
               updates.capsuleFactoryApproverEmail = currentUser.email;
               updates.capsuleFactoryApprovalTimestamp = timestamp;
          }
      } else {
          // If in a final state like 'Onaylandı', 'Reddedildi', or the simple states, allow changing to another simple state.
          if (simpleStatusChange) {
              updates.status = decision;
          } else {
              console.warn(`Cannot perform complex review action on shipment with status: ${shipment.status}`);
              return;
          }
      }

      await updateItem('shipments', shipmentId, updates);
  }, [state.currentUser, state.shipments, hasPermission]);

  const updateShipment = React.useCallback(async (shipmentId: string, updates: Partial<Omit<Shipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp'>>) => {
    if (!hasPermission('manage_shipments')) return;
    await updateItem('shipments', shipmentId, updates);
  }, [hasPermission]);

  const deleteShipment = React.useCallback(async (shipmentId: string) => {
      if (!hasPermission('manage_shipments')) return;
      await deleteItem('shipments', shipmentId);
  }, [hasPermission]);

  const addCupShipment = React.useCallback(async (data: Partial<Omit<CupShipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp'>>) => {
    const currentUser = state.currentUser;
    if (!currentUser) return;
    if (!hasPermission('create_cup_shipment')) return;
    const newShipmentData: Partial<CupShipment> = {
      ...data,
      operatorName: currentUser.name,
      operatorEmail: currentUser.email,
      submissionTimestamp: new Date().toISOString(),
      status: 'Onay Bekliyor' as const,
    };
    
    const cleanData = removeUndefinedFields(newShipmentData);

    const docRef = await addItem<CupShipment>('cupShipments', cleanData as Omit<CupShipment, 'id'>);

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
    } else {
        console.warn("Google Chat webhook URL is not defined in environment variables. Skipping notification.");
    }
  }, [state.currentUser, hasPermission]);

  const reviewCupShipment = React.useCallback(async (shipmentId: string, decision: 'Onaylandı' | 'Reddet' | 'Beklemede', notes: string) => {
    const currentUser = state.currentUser;
    if (!currentUser) return;
    const shipment = state.cupShipments.find(s => s.id === shipmentId);
    if (!shipment) return;

    let updates: Partial<CupShipment> = {};
    const timestamp = new Date().toISOString();
    
    const canReviewQc = hasPermission('review_cup_shipment_qc');
    const canReviewKf = hasPermission('review_cup_shipment_kf');
    const canReviewConditional = hasPermission('review_cup_shipment_conditional');

    switch (shipment.status) {
        case 'Onay Bekliyor':
        case 'Beklemede':
            if (!canReviewQc) return;
             updates = {
                qcNotes: notes,
                qcTechnicianName: currentUser.name,
                qcTechnicianEmail: currentUser.email,
                qcTimestamp: timestamp,
             };
             if (decision === 'Onaylandı') {
                 updates.isQcApproved = true;
                 updates.status = 'Kapsül Fabrikası Onayı Bekliyor';
             } else if (decision === 'Reddet') {
                 updates.isQcApproved = false;
                 updates.status = 'Şartlı Kabul Bekliyor (KK)';
             } else if (decision === 'Beklemede') {
                 updates.status = 'Beklemede';
                 updates.isQcApproved = null; // Reset approval state
             }
            break;

        case 'Şartlı Kabul Bekliyor (KK)':
            if (!canReviewConditional) return;
            updates = {
                kkConditionalApproverName: currentUser.name,
                kkConditionalApproverEmail: currentUser.email,
                kkConditionalApprovalTimestamp: timestamp,
                kkConditionalApprovalNotes: notes,
                isKkConditionalApproved: decision === 'Onaylandı',
                status: decision === 'Onaylandı' ? 'Kapsül Fabrikası Onayı Bekliyor' : 'Reddedildi',
            };
            break;
        
        case 'Kapsül Fabrikası Onayı Bekliyor':
             if (!canReviewKf) return;
             updates = {
                kfNotes: notes,
                capsuleFactoryApproverName: currentUser.name,
                capsuleFactoryApproverEmail: currentUser.email,
                capsuleFactoryApprovalTimestamp: timestamp,
                isKfApproved: decision === 'Onaylandı',
                status: decision === 'Onaylandı' ? 'Onaylandı' : 'Şartlı Kabul Bekliyor (KF)',
             };
             break;
        
        case 'Şartlı Kabul Bekliyor (KF)':
            if (!canReviewConditional) return;
            updates = {
                kfConditionalApproverName: currentUser.name,
                kfConditionalApproverEmail: currentUser.email,
                kfConditionalApprovalTimestamp: timestamp,
                kfConditionalApprovalNotes: notes,
                isKfConditionalApproved: decision === 'Onaylandı',
                status: decision === 'Onaylandı' ? 'Onaylandı' : 'Reddedildi',
            };
            break;
    }

    if(Object.keys(updates).length > 0) {
        await updateItem('cupShipments', shipmentId, updates);
    }
  }, [state.currentUser, state.cupShipments, hasPermission]);
  
  const updateCupShipment = React.useCallback(async (shipmentId: string, updates: Partial<CupShipment>) => {
    if (!hasPermission('manage_users')) return;
    const cleanUpdates = removeUndefinedFields(updates);
    await updateItem('cupShipments', shipmentId, cleanUpdates);
  }, [hasPermission]);

  const deleteCupShipment = React.useCallback(async (shipmentId: string) => {
      if (!hasPermission('delete_cup_shipment')) return;
      await deleteItem('cupShipments', shipmentId);
  }, [hasPermission]);
  
  const revertCupShipmentStatus = React.useCallback(async (shipmentId: string) => {
    if (!hasPermission('revert_cup_shipment_status')) return;
    const shipment = state.cupShipments.find(s => s.id === shipmentId);
    if (!shipment || shipment.status === 'Onay Bekliyor') return;
    
    let updates: Partial<CupShipment> = {};

    switch(shipment.status) {
        case 'Beklemede':
        case 'Kapsül Fabrikası Onayı Bekliyor':
            // Revert to QC pending
            updates = {
                status: 'Onay Bekliyor',
                isQcApproved: null,
                qcTechnicianName: null,
                qcTechnicianEmail: null,
                qcTimestamp: null,
                qcNotes: shipment.qcNotes ? `[GERİ ALINDI] ${shipment.qcNotes}` : null,
                isKkConditionalApproved: null,
                kkConditionalApproverName: null,
                kkConditionalApproverEmail: null,
                kkConditionalApprovalTimestamp: null,
                kkConditionalApprovalNotes: null,
            };
            break;
        case 'Şartlı Kabul Bekliyor (KK)':
            // Revert to QC pending
             updates = {
                status: 'Onay Bekliyor',
                isQcApproved: null,
                qcTechnicianName: null,
                qcTechnicianEmail: null,
                qcTimestamp: null,
                 qcNotes: shipment.qcNotes ? `[GERİ ALINDI] ${shipment.qcNotes}` : null,
            };
            break;
        case 'Şartlı Kabul Bekliyor (KF)':
            // Revert to KF pending
            updates = {
                status: 'Kapsül Fabrikası Onayı Bekliyor',
                isKfApproved: null,
                capsuleFactoryApproverName: null,
                capsuleFactoryApproverEmail: null,
                capsuleFactoryApprovalTimestamp: null,
                kfNotes: shipment.kfNotes ? `[GERİ ALINDI] ${shipment.kfNotes}` : null,
            };
            break;
        case 'Onaylandı':
        case 'Reddedildi':
            // If it came from KF conditional, revert to KF conditional
            if(shipment.kfConditionalApproverName) {
                updates = {
                    status: 'Şartlı Kabul Bekliyor (KF)',
                    isKfConditionalApproved: null,
                    kfConditionalApproverName: null,
                    kfConditionalApproverEmail: null,
                    kfConditionalApprovalTimestamp: null,
                    kfConditionalApprovalNotes: null,
                };
            }
            // If it came from KF direct, revert to KF pending
            else if (shipment.capsuleFactoryApproverName) {
                updates = {
                    status: 'Kapsül Fabrikası Onayı Bekliyor',
                    isKfApproved: null,
                    capsuleFactoryApproverName: null,
                    capsuleFactoryApproverEmail: null,
                    capsuleFactoryApprovalTimestamp: null,
                    kfNotes: shipment.kfNotes ? `[GERİ ALINDI] ${shipment.kfNotes}` : null,
                };
            }
             // If it came from KK conditional, revert to KK conditional
            else if (shipment.kkConditionalApproverName) {
                updates = {
                    status: 'Şartlı Kabul Bekliyor (KK)',
                    isKkConditionalApproved: null,
                    kkConditionalApproverName: null,
                    kkConditionalApproverEmail: null,
                    kkConditionalApprovalTimestamp: null,
                    kkConditionalApprovalNotes: null,
                };
            }
            break;
    }
    
    if (Object.keys(updates).length > 0) {
        await updateItem('cupShipments', shipmentId, updates);
    }
  }, [hasPermission, state.cupShipments]);

  // Kovan Pres Logs
  const addMoldLog = React.useCallback(async (data: Partial<Omit<MoldLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      const newLogData: Omit<MoldLog, 'id'> = {
          creatorId: currentUser.id,
          creatorName: currentUser.name,
          createdAt: new Date().toISOString(),
          ...(data as any)
      };

      const cleanData = removeUndefinedFields(newLogData);
      
      await addItem<MoldLog>('moldLogs', cleanData as Omit<MoldLog, 'id'>);
  }, [state.currentUser, hasPermission]);

  const updateMoldLog = React.useCallback(async (logId: string, updates: Partial<Omit<MoldLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    const cleanUpdates: Partial<MoldLog> = removeUndefinedFields(updates);
    await updateItem('moldLogs', logId, cleanUpdates);
  }, [hasPermission]);

  const updateMoldLogSignature = React.useCallback(async (logId: string, signatureType: 'install' | 'scrap' | 'removal') => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      
      const signature = {
          userId: currentUser.id,
          userName: currentUser.name,
          timestamp: new Date().toISOString(),
      };

      const updates: Partial<MoldLog> = {
          [`${signatureType}Signature`]: signature
      };
      
      const log = state.moldLogs.find(l => l.id === logId);
      if(log && !log[`${signatureType}Date` as keyof MoldLog]) {
        updates[`${signatureType}Date` as 'installDate' | 'scrapDate' | 'removalDate'] = new Date().toISOString();
      }

      await updateItem('moldLogs', logId, updates);
  }, [state.currentUser, state.moldLogs, hasPermission]);

  const deleteMoldLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('moldLogs', logId);
  }, [hasPermission]);

  // Cup Logs
  const addCupLog = React.useCallback(async (data: Partial<Omit<CupLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      const newLogData: Omit<CupLog, 'id'> = {
          creatorId: currentUser.id,
          creatorName: currentUser.name,
          createdAt: new Date().toISOString(),
          ...(data as any)
      };

      const cleanData = removeUndefinedFields(newLogData);
      
      await addItem<CupLog>('cupLogs', cleanData as Omit<CupLog, 'id'>);
  }, [state.currentUser, hasPermission]);

  const updateCupLog = React.useCallback(async (logId: string, updates: Partial<Omit<CupLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    const cleanUpdates: Partial<CupLog> = removeUndefinedFields(updates);
    await updateItem('cupLogs', logId, cleanUpdates);
  }, [hasPermission]);

  const updateCupLogSignature = React.useCallback(async (logId: string, signatureType: 'install' | 'scrap' | 'removal') => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      
      const signature = {
          userId: currentUser.id,
          userName: currentUser.name,
          timestamp: new Date().toISOString(),
      };

      const updates: Partial<CupLog> = {
          [`${signatureType}Signature`]: signature
      };
      
      const log = state.cupLogs.find(l => l.id === logId);
      if(log && !log[`${signatureType}Date` as keyof CupLog]) {
        updates[`${signatureType}Date` as 'installDate' | 'scrapDate' | 'removalDate'] = new Date().toISOString();
      }

      await updateItem('cupLogs', logId, updates);
  }, [state.currentUser, state.cupLogs, hasPermission]);

  const deleteCupLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('cupLogs', logId);
  }, [hasPermission]);

  // Ors Logs
  const addOrsLog = React.useCallback(async (data: Partial<Omit<OrsLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      const newLogData: Omit<OrsLog, 'id'> = {
          creatorId: currentUser.id,
          creatorName: currentUser.name,
          createdAt: new Date().toISOString(),
          ...(data as any)
      };

      const cleanData = removeUndefinedFields(newLogData);
      
      await addItem<OrsLog>('orsLogs', cleanData as Omit<OrsLog, 'id'>);
  }, [state.currentUser, hasPermission]);

  const updateOrsLog = React.useCallback(async (logId: string, updates: Partial<Omit<OrsLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    const cleanUpdates: Partial<OrsLog> = removeUndefinedFields(updates);
    await updateItem('orsLogs', logId, cleanUpdates);
  }, [hasPermission]);

  const updateOrsLogSignature = React.useCallback(async (logId: string, signatureType: 'install' | 'scrap' | 'removal') => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      
      const signature = {
          userId: currentUser.id,
          userName: currentUser.name,
          timestamp: new Date().toISOString(),
      };

      const updates: Partial<OrsLog> = {
          [`${signatureType}Signature`]: signature
      };
      
      const log = state.orsLogs.find(l => l.id === logId);
      if(log && !log[`${signatureType}Date` as keyof OrsLog]) {
        updates[`${signatureType}Date` as 'installDate' | 'scrapDate' | 'removalDate'] = new Date().toISOString();
      }

      await updateItem('orsLogs', logId, updates);
  }, [state.currentUser, state.orsLogs, hasPermission]);

  const deleteOrsLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('orsLogs', logId);
  }, [hasPermission]);

  // Leadcore Logs
  const addLeadcoreLog = React.useCallback(async (data: Partial<Omit<LeadcoreLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      const newLogData: Omit<LeadcoreLog, 'id'> = {
          creatorId: currentUser.id,
          creatorName: currentUser.name,
          createdAt: new Date().toISOString(),
          ...(data as any)
      };

      const cleanData = removeUndefinedFields(newLogData);
      
      await addItem<LeadcoreLog>('leadcoreLogs', cleanData as Omit<LeadcoreLog, 'id'>);
  }, [state.currentUser, hasPermission]);

  const updateLeadcoreLog = React.useCallback(async (logId: string, updates: Partial<Omit<LeadcoreLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    const cleanUpdates: Partial<LeadcoreLog> = removeUndefinedFields(updates);
    await updateItem('leadcoreLogs', logId, cleanUpdates);
  }, [hasPermission]);

  const updateLeadcoreLogSignature = React.useCallback(async (logId: string, signatureType: 'install' | 'scrap' | 'removal') => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      
      const signature = {
          userId: currentUser.id,
          userName: currentUser.name,
          timestamp: new Date().toISOString(),
      };

      const updates: Partial<LeadcoreLog> = {
          [`${signatureType}Signature`]: signature
      };
      
      const log = state.leadcoreLogs.find(l => l.id === logId);
      if(log && !log[`${signatureType}Date` as keyof LeadcoreLog]) {
        updates[`${signatureType}Date` as 'installDate' | 'scrapDate' | 'removalDate'] = new Date().toISOString();
      }

      await updateItem('leadcoreLogs', logId, updates);
  }, [state.currentUser, state.leadcoreLogs, hasPermission]);

  const deleteLeadcoreLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('leadcoreLogs', logId);
  }, [hasPermission]);

  // FmjPres Logs
  const addFmjPresLog = React.useCallback(async (data: Partial<Omit<FmjPresLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      const newLogData: Omit<FmjPresLog, 'id'> = {
          creatorId: currentUser.id,
          creatorName: currentUser.name,
          createdAt: new Date().toISOString(),
          ...(data as any)
      };

      const cleanData = removeUndefinedFields(newLogData);
      
      await addItem<FmjPresLog>('fmjPresLogs', cleanData as Omit<FmjPresLog, 'id'>);
  }, [state.currentUser, hasPermission]);

  const updateFmjPresLog = React.useCallback(async (logId: string, updates: Partial<Omit<FmjPresLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    const cleanUpdates: Partial<FmjPresLog> = removeUndefinedFields(updates);
    await updateItem('fmjPresLogs', logId, cleanUpdates);
  }, [hasPermission]);

  const updateFmjPresLogSignature = React.useCallback(async (logId: string, signatureType: 'install' | 'scrap' | 'removal') => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      
      const signature = {
          userId: currentUser.id,
          userName: currentUser.name,
          timestamp: new Date().toISOString(),
      };

      const updates: Partial<FmjPresLog> = {
          [`${signatureType}Signature`]: signature
      };
      
      const log = state.fmjPresLogs.find(l => l.id === logId);
      if(log && !log[`${signatureType}Date` as keyof FmjPresLog]) {
        updates[`${signatureType}Date` as 'installDate' | 'scrapDate' | 'removalDate'] = new Date().toISOString();
      }

      await updateItem('fmjPresLogs', logId, updates);
  }, [state.currentUser, state.fmjPresLogs, hasPermission]);

  const deleteFmjPresLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('fmjPresLogs', logId);
  }, [hasPermission]);

  const addTirnakAcmaLog = React.useCallback(async (data: Partial<Omit<TirnakAcmaLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      const newLogData: Omit<TirnakAcmaLog, 'id'> = {
          creatorId: currentUser.id,
          creatorName: currentUser.name,
          createdAt: new Date().toISOString(),
          ...(data as any)
      };

      const cleanData = removeUndefinedFields(newLogData);
      
      await addItem<TirnakAcmaLog>('tirnakAcmaLogs', cleanData as Omit<TirnakAcmaLog, 'id'>);
  }, [state.currentUser, hasPermission]);

  const updateTirnakAcmaLog = React.useCallback(async (logId: string, updates: Partial<Omit<TirnakAcmaLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    const cleanUpdates: Partial<TirnakAcmaLog> = removeUndefinedFields(updates);
    await updateItem('tirnakAcmaLogs', logId, cleanUpdates);
  }, [hasPermission]);

  const updateTirnakAcmaLogSignature = React.useCallback(async (logId: string, signatureType: 'install' | 'scrap' | 'removal') => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_mold_logs')) return;
      
      const signature = {
          userId: currentUser.id,
          userName: currentUser.name,
          timestamp: new Date().toISOString(),
      };

      const updates: Partial<TirnakAcmaLog> = {
          [`${signatureType}Signature`]: signature
      };
      
      const log = state.tirnakAcmaLogs.find(l => l.id === logId);
      if(log && !log[`${signatureType}Date` as keyof TirnakAcmaLog]) {
        updates[`${signatureType}Date` as 'installDate' | 'scrapDate' | 'removalDate'] = new Date().toISOString();
      }

      await updateItem('tirnakAcmaLogs', logId, updates);
  }, [state.currentUser, state.tirnakAcmaLogs, hasPermission]);

  const deleteTirnakAcmaLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('tirnakAcmaLogs', logId);
  }, [hasPermission]);

  // Part Mappings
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
  
  // Quarantine Items
  const addQuarantineItem = React.useCallback(async (data: Omit<QuarantineItem, 'id' | 'entryDate' | 'status' | 'enteredBy'>) => {
    const currentUser = state.currentUser;
    if (!currentUser || !hasPermission('manage_quarantine')) return;
    
    let finalCode = data.quarantineCode;
    if (!finalCode) {
        const today = new Date();
        const dateStr = format(today, 'yyyy-MM-dd');
        const q = query(collection(db, 'quarantineItems'), where('entryDate', '>=', `${dateStr}T00:00:00.000Z`), where('entryDate', '<=', `${dateStr}T23:59:59.999Z`));
        const todaysItems = await getDocs(q);
        const nextId = todaysItems.size + 1;
        const year = format(today, 'yy');
        const month = format(today, 'MM');
        const day = format(today, 'dd');
        finalCode = `QA${year}${month}${day}${String(nextId).padStart(2, '0')}`;
    }

    const newItemData = {
        ...data,
        quarantineCode: finalCode,
        enteredBy: currentUser.name,
        entryDate: new Date().toISOString(),
        status: 'active' as const,
    };
    await addItem<QuarantineItem>('quarantineItems', newItemData);
  }, [state.currentUser, hasPermission]);
  
  const updateQuarantineItem = React.useCallback(async (itemId: string, updates: Partial<Omit<QuarantineItem, 'id' | 'status' | 'enteredBy'>>) => {
    if (!hasPermission('manage_quarantine')) return;
    const cleanUpdates = removeUndefinedFields(updates);
    await updateItem('quarantineItems', itemId, cleanUpdates);
  }, [hasPermission]);

  const releaseQuarantineItem = React.useCallback(async (itemId: string, quantityToRelease: number) => {
      const currentUser = state.currentUser;
      if (!currentUser || !hasPermission('manage_quarantine')) return;

      const itemRef = doc(db, "quarantineItems", itemId);

      await runTransaction(db, async (transaction) => {
        const itemDoc = await transaction.get(itemRef);
        if (!itemDoc.exists()) {
          throw "Item not found!";
        }

        const item = itemDoc.data() as QuarantineItem;

        if (quantityToRelease >= item.approxQuantity) {
            // Release the whole item
            transaction.update(itemRef, {
                status: 'released' as const,
                releaseDate: new Date().toISOString(),
                releasedBy: currentUser.name,
            });
        } else {
            // Partial release: update original, create new released item
            const originalWeightPerItem = item.weightKg / item.approxQuantity;
            const releasedWeight = originalWeightPerItem * quantityToRelease;

            // Update the original (active) item
            transaction.update(itemRef, {
                approxQuantity: item.approxQuantity - quantityToRelease,
                weightKg: item.weightKg - releasedWeight,
            });

            // Create a new (released) item for the released quantity
            const newReleasedItemData: Omit<QuarantineItem, 'id'> = {
                ...item,
                approxQuantity: quantityToRelease,
                weightKg: releasedWeight,
                status: 'released',
                releaseDate: new Date().toISOString(),
                releasedBy: currentUser.name,
                reason: `${item.reason} (Kısmi Çıkarma - Orijinal Kod: ${item.quarantineCode})`,
            };
            const newDocRef = doc(collection(db, "quarantineItems"));
            transaction.set(newDocRef, newReleasedItemData);
        }
      });
      // Refetch all to get the latest state after transaction
      fetchQuarantineItems();
  }, [state.currentUser, hasPermission, fetchQuarantineItems]);

  const deleteQuarantineItem = React.useCallback(async (itemId: string) => {
      if (!hasPermission('manage_quarantine')) return;
      await deleteItem('quarantineItems', itemId);
  }, [hasPermission]);

  // Chemical Logs
  const addChemicalLog = React.useCallback(async (data: Omit<ChemicalLog, 'id' | 'timestamp' | 'userName'>) => {
    const currentUser = state.currentUser;
    if (!currentUser) return;

    // Check permission based on action type
    const requiredPermission = data.type === 'giriş' ? 'add_chemical_warehouse' : 'remove_chemical_warehouse';
    if (!hasPermission(requiredPermission)) return;

    const newLogData = {
        ...data,
        userName: currentUser.name,
        timestamp: new Date().toISOString(),
    };
    await addItem<ChemicalLog>('chemicalLogs', newLogData);
  }, [state.currentUser, hasPermission]);
  
  const updateChemicalLog = React.useCallback(async (logId: string, updates: Partial<Omit<ChemicalLog, 'id' | 'timestamp' | 'userName'>>) => {
      if (!hasPermission('manage_users')) return;
      await updateItem('chemicalLogs', logId, updates);
  }, [hasPermission]);
  
  const deleteChemicalLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_users')) return;
      await deleteItem('chemicalLogs', logId);
  }, [hasPermission]);

  // Tasks
  const addTask = React.useCallback(async (data: Omit<Task, 'id' | 'createdAt' | 'creatorId' | 'creatorName' | 'assigneeNames' | 'assigneeAvatars' | 'comments'>) => {
    const currentUser = state.currentUser;
    if (!currentUser) return;

    const assignees = state.users.filter(u => data.assigneeIds.includes(u.id));
    if (assignees.length === 0) return;

    const newTaskData: Omit<Task, 'id'> = {
        ...data,
        creatorId: currentUser.id,
        creatorName: currentUser.name,
        assigneeNames: assignees.map(u => u.name),
        assigneeAvatars: assignees.map(u => u.avatar),
        createdAt: new Date().toISOString(),
        comments: [],
    };
    await addItem<Task>('tasks', newTaskData);
    fetchTasks(); // Refetch to get the latest tasks for the user
  }, [state.currentUser, state.users, fetchTasks]);

  const updateTaskStatus = React.useCallback(async (taskId: string, newStatus: Task['status']) => {
    const updates: Partial<Task> = { status: newStatus };
    if (newStatus === 'Done') {
        updates.completedAt = new Date().toISOString();
    }
    await updateItem('tasks', taskId, updates);
  }, []);
  
  const addComment = React.useCallback(async (taskId: string, commentText: string) => {
    const currentUser = state.currentUser;
    if (!currentUser) return;

    const newComment: TaskComment = {
        id: new Date().getTime().toString(), // Simple unique ID
        text: commentText,
        authorId: currentUser.id,
        authorName: currentUser.name,
        authorAvatar: currentUser.avatar,
        timestamp: new Date().toISOString(),
    };

    await updateItem('tasks', taskId, {
        comments: arrayUnion(newComment)
    });
  }, [state.currentUser]);

  const deleteTask = React.useCallback(async (taskId: string) => {
      if (!hasPermission('manage_tasks')) return;
      await deleteItem('tasks', taskId);
      fetchTasks(); // Refetch to update the UI
  }, [hasPermission, fetchTasks]);
  
  // Generated Lots
  const addGeneratedLot = React.useCallback(async (lotNumber: string) => {
    if (!hasPermission('manage_chemical_lots') || !state.currentUser) return;
    const newLotData: Omit<GeneratedLot, 'id'> = {
        lotNumber,
        createdAt: new Date().toISOString(),
        creatorName: state.currentUser.name,
        status: 'Kullanılabilir',
    };
    await addItem<GeneratedLot>('generatedLots', newLotData);
  }, [hasPermission, state.currentUser]);
  
  const deleteGeneratedLot = React.useCallback(async (lotId: string) => {
      if (!hasPermission('manage_chemical_lots')) return;
      await deleteItem('generatedLots', lotId);
  }, [hasPermission]);

  // Mailing Lists
  const addMailingList = React.useCallback(async (data: Omit<MailingList, 'id'>) => {
    if (!hasPermission('manage_roles')) return; // Re-use a high-level permission for now
    await addItem('mailingLists', data);
  }, [hasPermission]);
  
  const updateMailingList = React.useCallback(async (id: string, data: { name: string; emails: string[] }) => {
    if (!hasPermission('manage_roles')) return;
    await updateItem('mailingLists', id, data);
  }, [hasPermission]);
  
  const deleteMailingList = React.useCallback(async (id: string): Promise<{ success: boolean; error?: string }> => {
    if (!hasPermission('manage_roles')) return { success: false, error: "Yetkiniz yok." };
    try {
      await deleteItem('mailingLists', id);
      return { success: true };
    } catch (e) {
      return { success: false, error: "Liste silinirken bir hata oluştu." };
    }
  }, [hasPermission]);

  const addSubscription = React.useCallback(async (subscriptionData: Omit<Subscription, 'id' | 'status'>) => {
    if (!hasPermission('manage_roles')) return; // Re-use a high-level permission for now
    await addItem('subscriptions', { ...subscriptionData, status: 'active' });
  }, [hasPermission]);

  const updateSubscription = React.useCallback(async (subscriptionId: string, updates: Partial<Subscription>) => {
    if (!hasPermission('manage_roles')) return;
    await updateItem('subscriptions', subscriptionId, updates);
  }, [hasPermission]);

  const deleteSubscription = React.useCallback(async (subscriptionId: string) => {
    if (!hasPermission('manage_roles')) return;
    await deleteItem('subscriptions', subscriptionId);
  }, [hasPermission]);

  const getNextGkkLotSequence = React.useCallback(async (productName: string, year: string): Promise<number> => {
    const q = query(collection(db, 'gkkItems'));
    const querySnapshot = await getDocs(q);
    return querySnapshot.size + 1;
  }, []);

  // GKK Items
  const addGkkItem = React.useCallback(async (data: Omit<GkkItem, 'id' | 'createdAt' | 'createdBy'>) => {
    const currentUser = state.currentUser;
    if (!currentUser) return;
    const newItem = {
      ...data,
      createdAt: new Date().toISOString(),
      createdBy: currentUser.name,
    };
    await addItem<GkkItem>('gkkItems', newItem);
  }, [state.currentUser]);
  
   const updateGkkItem = React.useCallback(async (id: string, data: Partial<Omit<GkkItem, 'id' | 'createdAt' | 'createdBy'>>) => {
    if (!hasPermission('manage_gkk_definitions')) return;
    await updateItem('gkkItems', id, data);
  }, [hasPermission]);

  const deleteGkkItem = React.useCallback(async (id: string) => {
    if (!hasPermission('manage_gkk_definitions')) return;
    await deleteItem('gkkItems', id);
  }, [hasPermission]);

  // GKK Definitions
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

  const updateGkkProduct = React.useCallback(async (id: string, data: Omit<GkkProduct, 'id'>) => {
    if (!hasPermission('manage_gkk_definitions')) return;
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
    if (!currentUser || !hasPermission('manage_shipments')) return;
    const newItemData = {
      ...data,
      date: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      createdBy: currentUser.name,
    };
    await addItem<ReferenceSample>('referenceSamples', newItemData);
  }, [state.currentUser, hasPermission]);
  
  const updateReferenceSample = React.useCallback(async (id: string, data: Partial<Omit<ReferenceSample, 'id' | 'createdAt' | 'createdBy'>>) => {
      if (!hasPermission('manage_shipments')) return;
      await updateItem('referenceSamples', id, data);
  }, [hasPermission]);

  const deleteReferenceSample = React.useCallback(async (id: string) => {
    if (!hasPermission('manage_shipments')) return;
    await deleteItem('referenceSamples', id);
  }, [hasPermission]);


  const contextValue = React.useMemo(() => ({
    ...state,
    login,
    loginWithId,
    logout,
    hasPermission,
    fetchMachines,
    fetchMalfunctions,
    fetchDowntimes,
    fetchWorkOrders,
    fetchShipments,
    fetchCupShipments,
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
    fetchGkkItems,
    fetchGkkSuppliers,
    fetchGkkProducts,
    fetchGkkTypes,
    fetchReferenceSamples,
    fetchAndSetProductionEntries,
    fetchRecentProductionEntries,
    fetchProductionEntriesForMachine,
    recalculateAllWorkOrderTotals,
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
    deleteUser,
    updatePassword,
    updateUserMachineAuth,
    addRole,
    deleteRole,
    updateRolePermissions,
    updateRoleOrder,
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
    addCupShipment,
    reviewCupShipment,
    updateCupShipment,
    deleteCupShipment,
    revertCupShipmentStatus,
    addMoldLog,
    updateMoldLog,
    updateMoldLogSignature,
    deleteMoldLog,
    addCupLog,
    updateCupLog,
    updateCupLogSignature,
    deleteCupLog,
    addOrsLog,
    updateOrsLog,
    updateOrsLogSignature,
    deleteOrsLog,
    addLeadcoreLog,
    updateLeadcoreLog,
    updateLeadcoreLogSignature,
    deleteLeadcoreLog,
    addFmjPresLog,
    updateFmjPresLog,
    updateFmjPresLogSignature,
    deleteFmjPresLog,
    addTirnakAcmaLog,
    updateTirnakAcmaLog,
    updateTirnakAcmaLogSignature,
    deleteTirnakAcmaLog,
    addPartMapping,
    updatePartMapping,
    deletePartMapping,
    addQuarantineItem,
    updateQuarantineItem,
    releaseQuarantineItem,
    deleteQuarantineItem,
    addChemicalLog,
    updateChemicalLog,
    deleteChemicalLog,
    addTask,
    updateTaskStatus,
    addComment,
    deleteTask,
    addGeneratedLot,
    deleteGeneratedLot,
    addSubscription,
    updateSubscription,
    deleteSubscription,
    addMailingList,
    updateMailingList,
    deleteMailingList,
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
    addReferenceSample,
    updateReferenceSample,
    deleteReferenceSample,
  }), [state, login, loginWithId, logout, hasPermission, fetchMachines, fetchMalfunctions, fetchDowntimes, fetchWorkOrders, fetchShipments, fetchCupShipments, fetchUsers, fetchRoles, fetchDepartments, fetchHats, fetchCategories, fetchAnnouncements, fetchMoldLogs, fetchCupLogs, fetchOrsLogs, fetchLeadcoreLogs, fetchFmjPresLogs, fetchTirnakAcmaLogs, fetchPartMappings, fetchQuarantineItems, fetchChemicalLogs, fetchTasks, fetchGeneratedLots, fetchSubscriptions, fetchMailingLists, fetchGkkItems, fetchGkkSuppliers, fetchGkkProducts, fetchGkkTypes, fetchReferenceSamples, fetchAndSetProductionEntries, fetchRecentProductionEntries, fetchProductionEntriesForMachine, recalculateAllWorkOrderTotals, addMalfunction, updateMalfunction, updateMalfunctionStatus, deleteMalfunction, addDowntime, updateDowntime, updateDowntimeStatus, deleteDowntime, addWorkOrder, updateWorkOrder, updateWorkOrderStatus, deleteWorkOrder, addProductionEntry, updateProductionEntry, deleteProductionEntry, addMachine, updateMachine, updateMachineOrder, deleteMachine, copyMachine, addUser, updateUser, updateUserReportConfig, deleteUser, updatePassword, updateUserMachineAuth, addRole, deleteRole, updateRolePermissions, addCategory, updateCategory, updateCategoryOrder, deleteCategory, addHat, updateHat, updateHatOrder, deleteHat, addDepartment, updateDepartment, updateDepartmentOrder, deleteDepartment, addAnnouncement, deleteAnnouncement, markAnnouncementsAsRead, addShipment, reviewShipment, updateShipment, deleteShipment, addCupShipment, reviewCupShipment, updateCupShipment, deleteCupShipment, revertCupShipmentStatus, addMoldLog, updateMoldLog, updateMoldLogSignature, deleteMoldLog, addCupLog, updateCupLog, updateCupLogSignature, deleteCupLog, addOrsLog, updateOrsLog, updateOrsLogSignature, deleteOrsLog, addLeadcoreLog, updateLeadcoreLog, updateLeadcoreLogSignature, deleteLeadcoreLog, addFmjPresLog, updateFmjPresLog, updateFmjPresLogSignature, deleteFmjPresLog, addTirnakAcmaLog, updateTirnakAcmaLog, updateTirnakAcmaLogSignature, deleteTirnakAcmaLog, addPartMapping, updatePartMapping, deletePartMapping, addQuarantineItem, updateQuarantineItem, releaseQuarantineItem, deleteQuarantineItem, addChemicalLog, updateChemicalLog, deleteChemicalLog, addTask, updateTaskStatus, addComment, deleteTask, addGeneratedLot, deleteGeneratedLot, addSubscription, updateSubscription, deleteSubscription, addMailingList, updateMailingList, deleteMailingList, addGkkItem, updateGkkItem, deleteGkkItem, addGkkSupplier, updateGkkSupplier, deleteGkkSupplier, addGkkProduct, updateGkkProduct, deleteGkkProduct, addGkkType, updateGkkType, deleteGkkType, getNextGkkLotSequence, addReferenceSample, updateReferenceSample, deleteReferenceSample]);

  return <StoreContext.Provider value={contextValue}>{children}</StoreContext.Provider>;
}
    
    
