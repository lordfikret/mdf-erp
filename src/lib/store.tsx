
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
  type PartMapping as PartMappingType,
  type QuarantineItem as QuarantineItemType,
  type ChemicalLog as ChemicalLogType,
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
import { collection, doc, writeBatch, query, orderBy, onSnapshot, updateDoc, getDocs, where, limit, getDoc, QueryConstraint, runTransaction, Timestamp, increment, startAt, endAt } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { parseTurkishDate, removeUndefinedFields } from './utils';
import { type Permission } from './permissions';
import { type DateRange } from 'react-day-picker';
import { addDays, format, isSunday, isSaturday, startOfDay, endOfDay } from 'date-fns';
import { tr } from 'date-fns/locale';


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
export type LeadcoreLog = LeadcoreLogType;
export type FmjPresLog = FmjPresLogType;
export type PartMapping = PartMappingType;
export type QuarantineItem = QuarantineItemType;
export type ChemicalLog = ChemicalLogType;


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
  partMappings: PartMapping[];
  quarantineItems: QuarantineItem[];
  chemicalLogs: ChemicalLog[];
  currentUser: User | null;
  loggedInUserEmail: string | null;
  isLoading: boolean;
  isFetchingProductionEntries: boolean;
  unreadAnnouncementsCount: number;
  pendingCupShipmentsCount: number;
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
    partMappings: boolean;
    quarantineItems: boolean;
    chemicalLogs: boolean;
  };
};

type StoreActions = {
  login: (email: string, password_DO_NOT_USE_IN_REAL_APP: string) => Promise<{ success: boolean; error?: string }>;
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
  fetchPartMappings: () => Promise<void>;
  fetchQuarantineItems: () => Promise<void>;
  fetchChemicalLogs: () => Promise<void>;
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
  updateDowntimeStatus: (id: string, status: 'Açık' | 'Kapalı') => Promise<void>;
  deleteDowntime: (downtimeId: string) => Promise<void>;
  addWorkOrder: (newOrderData: Partial<WorkOrder>) => Promise<void>;
  updateWorkOrder: (orderId: string, updates: Partial<WorkOrder>) => Promise<void>;
  updateWorkOrderStatus: (orderId: string, status: WorkOrder['status'], closeNotes?: string) => Promise<void>;
  deleteWorkOrder: (orderId: string) => Promise<{ success: boolean; error?: string }>;
  addProductionEntry: (newEntryData: Omit<ProductionEntry, 'id' | 'timestamp' | 'queryTimestamp' | 'operator' | 'department' | 'hat' | 'category'>) => Promise<void>;
  updateProductionEntry: (entryId: string, updatedData: Partial<Omit<ProductionEntry, 'id' | 'operator'>>) => Promise<void>;
  deleteProductionEntry: (entryId: string) => Promise<void>;
  addMachine: (newMachineData: Omit<Machine, 'id' | 'status'>) => Promise<void>;
  updateMachine: (machineId: string, updates: Partial<Omit<Machine, 'id' | 'name'>>) => Promise<void>;
  updateMachineOrder: (machines: Machine[]) => Promise<void>;
  deleteMachine: (machineId: string) => Promise<{ success: boolean; error?: string }>;
  copyMachine: (originalMachineId: string, newMachineName: string) => Promise<{ success: boolean; error?: string }>;
  addUser: (newUserData: Omit<User, 'id' | 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines'> & { password_DO_NOT_USE_IN_REAL_APP: string}) => Promise<{ success: boolean; error?: string }>;
  updateUser: (uid: string, updatedData: Partial<Pick<User, 'name' | 'role' | 'avatar'>>) => Promise<void>;
  deleteUser: (uid: string) => Promise<{ success: boolean; error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
  updateUserMachineAuth: (userId: string, assignedMachines: string[]) => Promise<void>;
  updateRolePermissions: (roleId: string, permissions: Role['permissions']) => Promise<void>;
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
  reviewCupShipment: (shipmentId: string, decision: 'Onaylandı' | 'Reddet', notes: string) => Promise<void>;
  updateCupShipment: (shipmentId: string, updates: Partial<CupShipment>) => Promise<void>;
  deleteCupShipment: (shipmentId: string) => Promise<void>;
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
};

const StoreContext = React.createContext<(StoreState & StoreActions) | null>(null);

export function useStore() {
  const context = React.useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
}

const recalculateMachineStatuses = (machines: Machine[], malfunctions: Malfunction[], downtimes: Downtime[]): Machine[] => {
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
    const depts = Object.keys(workOrder.departmentHourlyCapacities);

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
    partMappings: [],
    quarantineItems: [],
    chemicalLogs: [],
    currentUser: null,
    loggedInUserEmail: null,
    isLoading: true,
    isFetchingProductionEntries: false,
    unreadAnnouncementsCount: 0,
    pendingCupShipmentsCount: 0,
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
        partMappings: false,
        quarantineItems: false,
        chemicalLogs: false,
    },
  });
  
  const calculateUnreadAnnouncements = React.useCallback((announcementsToCount: Announcement[], user: User | null) => {
    if (!user) return 0;
    const lastReadTimestamp = user.lastReadAnnouncementsTimestamp ? new Date(user.lastReadAnnouncementsTimestamp).getTime() : 0;
    return announcementsToCount.filter(a => new Date(a.timestamp).getTime() > lastReadTimestamp).length;
  }, []);

  const calculatePendingCupShipments = React.useCallback((shipmentsToCount: CupShipment[]) => {
      const pendingStatuses: CupShipment['status'][] = ['Onay Bekliyor', 'Kapsül Fabrikası Onayı Bekliyor', 'Şartlı Kabul Bekliyor (KK)', 'Şartlı Kabul Bekliyor (KF)'];
      return shipmentsToCount.filter(s => pendingStatuses.includes(s.status)).length;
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
            partMappings: [],
            quarantineItems: [],
            chemicalLogs: [],
            currentUser: null,
            loggedInUserEmail: null,
            isLoading: false,
            isFetchingProductionEntries: false,
            unreadAnnouncementsCount: 0,
            pendingCupShipmentsCount: 0,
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
              partMappings: false,
              quarantineItems: false,
              chemicalLogs: false,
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

  const logout = React.useCallback(async () => {
    await signOut(auth);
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
      const loadedMachines = await getItems<Machine>('machines');
      setState(prev => {
          const finalMachines = recalculateMachineStatuses(loadedMachines, prev.malfunctions, prev.downtimes);
          return {
              ...prev,
              machines: finalMachines,
              dataLoaded: { ...prev.dataLoaded, machines: true },
          };
      });
  }, [state.dataLoaded.machines, state.malfunctions, state.downtimes]);

  const fetchMalfunctions = React.useCallback(async () => {
    if (state.dataLoaded.malfunctions) return;
      const loadedMalfunctions = await getItems<Malfunction>('malfunctions');
      const sortedMalfunctions = loadedMalfunctions.sort((a,b) => parseTurkishDate(b.openDate).getTime() - parseTurkishDate(a.openDate).getTime());
      setState(prev => {
          const finalMachines = recalculateMachineStatuses(prev.machines, sortedMalfunctions, prev.downtimes);
          return {
              ...prev,
              malfunctions: sortedMalfunctions,
              machines: finalMachines,
              dataLoaded: { ...prev.dataLoaded, malfunctions: true },
          };
      });
  }, [state.dataLoaded.malfunctions, state.machines, state.downtimes]);
  
  const fetchDowntimes = React.useCallback(async () => {
    if (state.dataLoaded.downtimes) return;
      const loadedDowntimes = await getItems<Downtime>('downtimes');
       const sortedDowntimes = loadedDowntimes.sort((a,b) => parseTurkishDate(b.openDate).getTime() - parseTurkishDate(a.openDate).getTime());
       setState(prev => {
          const finalMachines = recalculateMachineStatuses(prev.machines, prev.malfunctions, sortedDowntimes);
          return {
              ...prev,
              downtimes: sortedDowntimes,
              machines: finalMachines,
              dataLoaded: { ...prev.dataLoaded, downtimes: true },
          };
      });
  }, [state.dataLoaded.downtimes, state.machines, state.malfunctions]);

  const fetchWorkOrders = React.useCallback(async (dateRange?: DateRange, recordLimit?: number) => {
    let constraints: QueryConstraint[] = [];

    if (dateRange?.from) {
        const fromDate = format(dateRange.from, 'd MMM yyyy', { locale: tr });
        constraints.push(where('uretimBaslamaTarihi', '>=', fromDate));

        if(dateRange.to) {
             const toDate = format(dateRange.to, 'd MMM yyyy', { locale: tr });
             constraints.push(where('uretimBaslamaTarihi', '<=', toDate));
        }
    } else {
       constraints.push(orderBy('id_custom', 'desc'));
    }

    if (recordLimit) {
        constraints.push(limit(recordLimit));
    }

    const q = query(collection(db, 'workOrders'), ...constraints);
    const querySnapshot = await getDocs(q);
    const loadedWorkOrders = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as WorkOrder));
    
    setState(prev => ({
        ...prev,
        workOrders: loadedWorkOrders.sort((a, b) => {
            if (a.status === 'Tamamlandı' && b.status !== 'Tamamlandı') return 1;
            if (a.status !== 'Tamamlandı' && b.status === 'Tamamlandı') return -1;
            return parseInt(b.id_custom) - parseInt(a.id_custom);
        }),
        dataLoaded: { ...prev.dataLoaded, workOrders: true },
    }));
  }, []);

  const fetchShipments = React.useCallback(async () => {
    if (state.dataLoaded.shipments) return;
      const loadedShipments = await getItems<Shipment>('shipments');
      setState(prev => ({
          ...prev,
          shipments: loadedShipments.sort((a, b) => new Date(b.submissionTimestamp).getTime() - new Date(a.submissionTimestamp).getTime()),
          dataLoaded: { ...prev.dataLoaded, shipments: true },
      }));
  }, [state.dataLoaded.shipments]);

  const fetchCupShipments = React.useCallback(async () => {
    if (state.dataLoaded.cupShipments) return;
      const loadedShipments = await getItems<CupShipment>('cupShipments');
      setState(prev => ({
          ...prev,
          cupShipments: loadedShipments.sort((a, b) => new Date(b.submissionTimestamp).getTime() - new Date(a.submissionTimestamp).getTime()),
          pendingCupShipmentsCount: calculatePendingCupShipments(loadedShipments),
          dataLoaded: { ...prev.dataLoaded, cupShipments: true },
      }));
  }, [state.dataLoaded.cupShipments, calculatePendingCupShipments]);

  const fetchUsers = React.useCallback(async () => {
    if (state.dataLoaded.users) return;
      const loadedUsers = await getItems<User>('users');
      setState(prev => ({ ...prev, users: loadedUsers, dataLoaded: { ...prev.dataLoaded, users: true }}));
  }, [state.dataLoaded.users]);
  
  const fetchRoles = React.useCallback(async () => {
    if (state.dataLoaded.roles) return;
      const loadedRoles = await getItems<Role>('roles');
      setState(prev => ({ ...prev, roles: loadedRoles, dataLoaded: { ...prev.dataLoaded, roles: true }}));
  }, [state.dataLoaded.roles]);
  
  const fetchDepartments = React.useCallback(async () => {
    if (state.dataLoaded.departments) return;
      const loaded = await getItems<Department>('departments');
      setState(prev => ({ ...prev, departments: loaded, dataLoaded: { ...prev.dataLoaded, departments: true }}));
  }, [state.dataLoaded.departments]);
  
  const fetchHats = React.useCallback(async () => {
    if (state.dataLoaded.hats) return;
      const loaded = await getItems<Hat>('hats');
      setState(prev => ({ ...prev, hats: loaded.sort((a, b) => a.sortOrder - b.sortOrder), dataLoaded: { ...prev.dataLoaded, hats: true }}));
  }, [state.dataLoaded.hats]);
  
  const fetchCategories = React.useCallback(async () => {
    if (state.dataLoaded.categories) return;
      const loaded = await getItems<Category>('categories');
      setState(prev => ({ ...prev, categories: loaded.sort((a, b) => a.sortOrder - b.sortOrder), dataLoaded: { ...prev.dataLoaded, categories: true }}));
  }, [state.dataLoaded.categories]);
  
  const fetchAnnouncements = React.useCallback(async () => {
    if (state.dataLoaded.announcements) return;
      const loaded = await getItems<Announcement>('announcements');
      const sorted = loaded.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      setState(prev => ({
          ...prev,
          announcements: sorted,
          unreadAnnouncementsCount: calculateUnreadAnnouncements(sorted, prev.currentUser),
          dataLoaded: { ...prev.dataLoaded, announcements: true }
      }));
  }, [state.dataLoaded.announcements, calculateUnreadAnnouncements, state.currentUser]);

  const fetchMoldLogs = React.useCallback(async () => {
    if (state.dataLoaded.moldLogs) return;
      const loadedLogs = await getItems<MoldLog>('moldLogs');
      setState(prev => ({
          ...prev,
          moldLogs: loadedLogs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
          dataLoaded: { ...prev.dataLoaded, moldLogs: true },
      }));
  }, [state.dataLoaded.moldLogs]);

  const fetchCupLogs = React.useCallback(async () => {
    if (state.dataLoaded.cupLogs) return;
      const loadedLogs = await getItems<CupLog>('cupLogs');
      setState(prev => ({
          ...prev,
          cupLogs: loadedLogs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
          dataLoaded: { ...prev.dataLoaded, cupLogs: true },
      }));
  }, [state.dataLoaded.cupLogs]);

  const fetchOrsLogs = React.useCallback(async () => {
    if (state.dataLoaded.orsLogs) return;
      const loadedLogs = await getItems<OrsLog>('orsLogs');
      setState(prev => ({
          ...prev,
          orsLogs: loadedLogs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
          dataLoaded: { ...prev.dataLoaded, orsLogs: true },
      }));
  }, [state.dataLoaded.orsLogs]);

  const fetchLeadcoreLogs = React.useCallback(async () => {
    if (state.dataLoaded.leadcoreLogs) return;
      const loadedLogs = await getItems<LeadcoreLog>('leadcoreLogs');
      setState(prev => ({
          ...prev,
          leadcoreLogs: loadedLogs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
          dataLoaded: { ...prev.dataLoaded, leadcoreLogs: true },
      }));
  }, [state.dataLoaded.leadcoreLogs]);

  const fetchFmjPresLogs = React.useCallback(async () => {
    if (state.dataLoaded.fmjPresLogs) return;
      const loadedLogs = await getItems<FmjPresLog>('fmjPresLogs');
      setState(prev => ({
          ...prev,
          fmjPresLogs: loadedLogs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
          dataLoaded: { ...prev.dataLoaded, fmjPresLogs: true },
      }));
  }, [state.dataLoaded.fmjPresLogs]);
  
  const fetchPartMappings = React.useCallback(async () => {
    if (state.dataLoaded.partMappings) return;
      const loadedPartMappings = await getItems<PartMapping>('partMappings');
      setState(prev => ({
          ...prev,
          partMappings: loadedPartMappings,
          dataLoaded: { ...prev.dataLoaded, partMappings: true },
      }));
  }, [state.dataLoaded.partMappings]);

  const fetchQuarantineItems = React.useCallback(async () => {
    if (state.dataLoaded.quarantineItems) return;
      const loadedItems = await getItems<QuarantineItem>('quarantineItems');
      setState(prev => ({
          ...prev,
          quarantineItems: loadedItems,
          dataLoaded: { ...prev.dataLoaded, quarantineItems: true },
      }));
  }, [state.dataLoaded.quarantineItems]);
  
  const fetchChemicalLogs = React.useCallback(async () => {
    if (state.dataLoaded.chemicalLogs) return;
      const loadedLogs = await getItems<ChemicalLog>('chemicalLogs');
      setState(prev => ({
          ...prev,
          chemicalLogs: loadedLogs,
          dataLoaded: { ...prev.dataLoaded, chemicalLogs: true },
      }));
  }, [state.dataLoaded.chemicalLogs]);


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
          const q = query(collection(db, 'productionEntries'), orderBy('queryTimestamp', 'desc'), limit(2000));
          const querySnapshot = await getDocs(q);
          let entries = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProductionEntry));
          
          const { date, selectedCategory, selectedHat, selectedDepartment, selectedMachine, selectedWorkOrder } = filters;
          if (date?.from) {
              const from = new Date(date.from);
              from.setHours(0, 0, 0, 0);
              const to = date.to ? new Date(date.to) : new Date(date.from);
              to.setHours(23, 59, 59, 999);
              entries = entries.filter(e => {
                  const entryDate = new Date(e.queryTimestamp);
                  return entryDate >= from && entryDate <= to;
              });
          }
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
           setState(prev => ({...prev, productionEntries: entries, isFetchingProductionEntries: false}));

      } catch (error: any) {
          console.error("Error fetching production entries:", error);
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
    const newMalfunction = await addItem<Malfunction>('malfunctions', newMalfunctionData);
    
    const updatedMalfunctions = [newMalfunction, ...state.malfunctions].sort((a,b) => parseTurkishDate(b.openDate).getTime() - parseTurkishDate(a.openDate).getTime());
    const updatedMachines = recalculateMachineStatuses(state.machines, updatedMalfunctions, state.downtimes);
    
    const machine = state.machines.find(m => m.name === data.machine);
    const department = machine ? state.departments.find(d => d.name === machine.department) : undefined;
    const hat = department ? state.hats.find(h => h.name === department.hat) : undefined;
    
    setState(prev => ({
      ...prev,
      malfunctions: updatedMalfunctions,
      machines: updatedMachines,
    }));
    
    if (hat) {
        const affectedWorkOrders = state.workOrders.filter(wo => wo.hat === hat.name && wo.status === 'Devam Ediyor');
        for (const wo of affectedWorkOrders) {
          await _recalculateAndSaveWorkOrder(wo.id, updatedMachines, state.departments, updatedMalfunctions, state.downtimes);
        }
    }
  }, [state, hasPermission, _recalculateAndSaveWorkOrder]);

  const updateMalfunction = React.useCallback(async (id: string, updates: Partial<Omit<Malfunction, 'id' | 'reporter' | 'openDate' | 'closeDate' | 'status'>>) => {
    if (!hasPermission('manage_malfunctions')) return;
    await updateItem('malfunctions', id, updates);
    setState(prev => ({ ...prev, malfunctions: prev.malfunctions.map(m => m.id === id ? { ...m, ...updates } as Malfunction : m) }));
  }, [hasPermission]);

  const updateMalfunctionStatus = React.useCallback(async (id: string, status: 'Açık' | 'Kapalı') => {
    if (!hasPermission('manage_malfunctions')) return;
    const updates = { status, closeDate: status === 'Kapalı' ? new Date().toLocaleString('tr-TR') : null };
    await updateItem('malfunctions', id, updates);
    const mal = state.malfunctions.find(m => m.id === id);
    if (!mal) return;

    const updatedMalfunctions = state.malfunctions.map(m => m.id === id ? { ...m, ...updates } : m);
    const updatedMachines = recalculateMachineStatuses(state.machines, updatedMalfunctions, state.downtimes);

    const machine = state.machines.find(m => m.name === mal.machine);
    const department = machine ? state.departments.find(d => d.name === machine.department) : undefined;
    const hat = department ? state.hats.find(h => h.name === department.hat) : undefined;
    
    setState(prev => ({
        ...prev,
        malfunctions: updatedMalfunctions,
        machines: updatedMachines,
    }));

    if (hat) {
        const affectedWorkOrders = state.workOrders.filter(wo => wo.hat === hat.name && wo.status === 'Devam Ediyor');
        for (const wo of affectedWorkOrders) {
            await _recalculateAndSaveWorkOrder(wo.id, updatedMachines, state.departments, updatedMalfunctions, state.downtimes);
        }
    }
  }, [state, hasPermission, _recalculateAndSaveWorkOrder]);

  const deleteMalfunction = React.useCallback(async (malfunctionId: string) => {
      if (!hasPermission('manage_malfunctions')) return;
      const mal = state.malfunctions.find(m => m.id === malfunctionId);
      if (!mal) return;
      await deleteItem('malfunctions', malfunctionId);

      const updatedMalfunctions = state.malfunctions.filter(m => m.id !== malfunctionId);
      const updatedMachines = recalculateMachineStatuses(state.machines, updatedMalfunctions, state.downtimes);
      
      const machine = state.machines.find(m => m.name === mal.machine);
      const department = machine ? state.departments.find(d => d.name === machine.department) : undefined;
      const hat = department ? state.hats.find(h => h.name === department.hat) : undefined;
      
      setState(prev => ({
        ...prev,
        malfunctions: updatedMalfunctions,
        machines: updatedMachines,
      }));
      
      if (hat) {
        const affectedWorkOrders = state.workOrders.filter(wo => wo.hat === hat.name && wo.status === 'Devam Ediyor');
        for (const wo of affectedWorkOrders) {
            await _recalculateAndSaveWorkOrder(wo.id, updatedMachines, state.departments, updatedMalfunctions, state.downtimes);
        }
      }
  }, [state, hasPermission, _recalculateAndSaveWorkOrder]);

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
    const newDowntime = await addItem<Downtime>('downtimes', newDowntimeData);
    
    const updatedDowntimes = [newDowntime, ...state.downtimes].sort((a,b) => parseTurkishDate(b.openDate).getTime() - parseTurkishDate(a.openDate).getTime());
    const updatedMachines = recalculateMachineStatuses(state.machines, state.malfunctions, updatedDowntimes);
    
    const machine = state.machines.find(m => m.name === data.machine);
    const department = machine ? state.departments.find(d => d.name === machine.department) : undefined;
    const hat = department ? state.hats.find(h => h.name === department.hat) : undefined;
    
    setState(prev => ({
      ...prev,
      downtimes: updatedDowntimes,
      machines: updatedMachines,
    }));
    
    if(hat) {
        const affectedWorkOrders = state.workOrders.filter(wo => wo.hat === hat.name && wo.status === 'Devam Ediyor');
        for (const wo of affectedWorkOrders) {
            await _recalculateAndSaveWorkOrder(wo.id, updatedMachines, state.departments, state.malfunctions, updatedDowntimes);
        }
    }
  }, [state, hasPermission, _recalculateAndSaveWorkOrder]);

  const updateDowntimeStatus = React.useCallback(async (id: string, status: 'Açık' | 'Kapalı') => {
    if (!hasPermission('manage_downtime')) return;
    const updates = { status, closeDate: status === 'Kapalı' ? new Date().toLocaleString('tr-TR') : null };
    await updateItem('downtimes', id, updates);
    
    const downtime = state.downtimes.find(d => d.id === id);
    if (!downtime) return;
    
    const updatedDowntimes = state.downtimes.map(d => d.id === id ? { ...d, ...updates } : d);
    const updatedMachines = recalculateMachineStatuses(state.machines, state.malfunctions, updatedDowntimes);
    
    const machine = state.machines.find(m => m.name === downtime.machine);
    const department = machine ? state.departments.find(d => d.name === machine.department) : undefined;
    const hat = department ? state.hats.find(h => h.name === department.hat) : undefined;

    setState(prev => ({
        ...prev,
        downtimes: updatedDowntimes,
        machines: updatedMachines,
    }));
    
    if(hat) {
        const affectedWorkOrders = state.workOrders.filter(wo => wo.hat === hat.name && wo.status === 'Devam Ediyor');
        for (const wo of affectedWorkOrders) {
            await _recalculateAndSaveWorkOrder(wo.id, updatedMachines, state.departments, state.malfunctions, updatedDowntimes);
        }
    }
  }, [hasPermission, state, _recalculateAndSaveWorkOrder]);

  const deleteDowntime = React.useCallback(async (downtimeId: string) => {
      if (!hasPermission('manage_downtime')) return;
      const downtime = state.downtimes.find(d => d.id === downtimeId);
      if(!downtime) return;
      
      await deleteItem('downtimes', downtimeId);
      
      const updatedDowntimes = state.downtimes.filter(d => d.id !== downtimeId);
      const updatedMachines = recalculateMachineStatuses(state.machines, state.malfunctions, updatedDowntimes);

      const machine = state.machines.find(m => m.name === downtime.machine);
      const department = machine ? state.departments.find(d => d.name === machine.department) : undefined;
      const hat = department ? state.hats.find(h => h.name === department.hat) : undefined;

      setState(prev => ({
        ...prev,
        downtimes: updatedDowntimes,
        machines: updatedMachines,
      }));
      
      if(hat) {
        const affectedWorkOrders = state.workOrders.filter(wo => wo.hat === hat.name && wo.status === 'Devam Ediyor');
        for (const wo of affectedWorkOrders) {
            await _recalculateAndSaveWorkOrder(wo.id, updatedMachines, state.departments, state.malfunctions, updatedDowntimes);
        }
      }
  }, [hasPermission, state, _recalculateAndSaveWorkOrder]);
  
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
      const updatedDoc = await getDoc(doc(db, 'workOrders', orderId));
      if (updatedDoc.exists()) {
        const updatedWorkOrder = { id: updatedDoc.id, ...updatedDoc.data() } as WorkOrder;
         setState(prev => ({
          ...prev,
          workOrders: prev.workOrders.map(wo => wo.id === orderId ? updatedWorkOrder : wo)
        }));
        await _recalculateAndSaveWorkOrder(orderId, state.machines, state.departments, state.malfunctions, state.downtimes);
      }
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
          setState(prev => ({
              ...prev,
              workOrders: prev.workOrders.filter(wo => wo.id !== orderId),
          }));
          return { success: true };
      } catch (error: any) {
          console.error("Error deleting work order:", error);
          return { success: false, error: "İş emri silinirken bir hata oluştu." };
      }
  }, [hasPermission]);
  
  const addProductionEntry = React.useCallback(async (data: Omit<ProductionEntry, 'id' | 'timestamp' | 'queryTimestamp' | 'operator' | 'department' | 'hat' | 'category'>) => {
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
            
            const now = new Date();
            const newEntryData: Omit<ProductionEntry, 'id'> = {
                ...data,
                timestamp: now.toLocaleString('tr-TR'),
                queryTimestamp: now.toISOString(),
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
  }, [state, hasPermission, fetchWorkOrders, _recalculateAndSaveWorkOrder, fetchRecentProductionEntries]);

  const updateProductionEntry = React.useCallback(async (entryId: string, updatedData: Partial<Omit<ProductionEntry, 'id' | 'operator'>>) => {
    if (!hasPermission('manage_work_orders')) {
        console.error("Permission denied: User cannot update production entries.");
        return;
    }
    
    await updateItem('productionEntries', entryId, updatedData);
    
    setState(prev => ({
        ...prev,
        productionEntries: prev.productionEntries.map(entry =>
            entry.id === entryId ? { ...entry, ...updatedData } as ProductionEntry : entry
        )
    }));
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
    if (!hasPermission('manage_users')) return; // Admin-only function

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
    if (!hasPermission('manage_machines')) return;
    const newMachineData: Omit<Machine, 'id'> = {
        name: data.name,
        department: data.department,
        metricDefinitions: data.metricDefinitions,
        hourlyCapacity: data.hourlyCapacity,
        imageUrl: data.imageUrl,
        status: 'Aktif' as const,
        sortOrder: data.sortOrder || 999,
    };
    const newMachineFromDb = await addItem<Machine>('machines', newMachineData);
    setState(prev => ({ ...prev, machines: [...prev.machines, newMachineFromDb]}));
  }, [hasPermission]);
  
  const updateMachine = React.useCallback(async (machineId: string, updates: Partial<Omit<Machine, 'id' | 'name'>>) => {
    if (!hasPermission('manage_machines')) return;
    const cleanUpdates = removeUndefinedFields(updates);
    await updateItem('machines', machineId, cleanUpdates);
    const machineDoc = await getDoc(doc(db, 'machines', machineId));
    if (machineDoc.exists()){
      const updatedMachine = { id: machineDoc.id, ...machineDoc.data() } as Machine;
      setState(prev => ({ ...prev, machines: prev.machines.map(m => m.id === machineId ? updatedMachine : m) }));
    }
  }, [hasPermission]);

  const updateMachineOrder = React.useCallback(async (machines: Machine[]) => {
    if (!hasPermission('manage_hierarchy')) return;
    const batch = writeBatch(db);
    machines.forEach((machine, index) => {
      const machineRef = doc(db, 'machines', machine.id);
      batch.update(machineRef, { sortOrder: index });
    });
    await batch.commit();
    setState(prev => {
        const updatedMachines = prev.machines.map(m => {
            const foundIndex = machines.findIndex(updated => updated.id === m.id);
            return foundIndex !== -1 ? { ...m, sortOrder: foundIndex } : m;
        });
        return { ...prev, machines: updatedMachines };
    });
  }, [hasPermission]);

  const deleteMachine = React.useCallback(async (machineId: string): Promise<{ success: boolean; error?: string }> => {
      if (!hasPermission('manage_machines')) return { success: false, error: "Yetkiniz yok." };
      try {
          await deleteItem('machines', machineId);
          setState(prev => ({ ...prev, machines: prev.machines.filter(m => m.id !== machineId) }));
          return { success: true };
      } catch (error: any) {
          return { success: false, error: "Makine silinirken bir hata oluştu." };
      }
  }, [hasPermission]);

  const copyMachine = React.useCallback(async (originalMachineId: string, newMachineName: string): Promise<{ success: boolean; error?: string }> => {
      if (!hasPermission('manage_machines')) return { success: false, error: "Yetkiniz yok." };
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
          const newMachineWithId = await addItem<Machine>('machines', newMachineData);
          
          setState(prev => ({
              ...prev,
              machines: [newMachineWithId, ...prev.machines]
          }));
          
          return { success: true };
      } catch (error: any) {
          console.error("Error copying machine:", error);
          return { success: false, error: "Makine kopyalanırken bir hata oluştu." };
      }
  }, [hasPermission, state.machines]);

  const addUser = React.useCallback(async (data: Omit<User, 'id' | 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines'> & { password_DO_NOT_USE_IN_REAL_APP: string}) => {
    if (!hasPermission('manage_users')) return { success: false, error: "Yetkiniz yok." };
    const { email, password_DO_NOT_USE_IN_REAL_APP, name, role } = data;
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
        };
        await createUserProfile(userCredential.user.uid, newUserProfileData);
        
        const userToAdd: User = { id: userCredential.user.uid, ...newUserProfileData };
        setState(prev => ({ ...prev, users: [...prev.users, userToAdd]}));
        
        return { success: true };
    } catch (error: any) {
        console.error("Firebase user creation error:", error.code);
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
  
  const updateUser = React.useCallback(async (uid: string, updatedData: Partial<Pick<User, 'name' | 'role' | 'avatar'>>) => {
    if (!hasPermission('manage_users')) return;

    const userToUpdate = state.users.find(u => u.id === uid);
    if (userToUpdate && userToUpdate.role === 'Admin' && updatedData.role !== 'Admin') {
        console.error("SECURITY: Attempted to change the role of an Admin user, which is not allowed.");
        return;
    }

    const updates: Partial<User> = {
      ...updatedData,
    };
    if (updatedData.name) {
       updates.fallback = updatedData.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2);
    }
    if (updatedData.role === 'Admin') {
        updates.assignedMachines = [];
    }
    
    await updateItem('users', uid, updates);
    setState(prev => ({
        ...prev,
        users: prev.users.map(u => u.id === uid ? { ...u, ...updates } as User : u),
        ...(prev.currentUser?.id === uid && { currentUser: { ...prev.currentUser, ...updates} as User })
    }));
  }, [hasPermission, state.users]);
  
  const deleteUser = React.useCallback(async (uid: string) => {
    if (!hasPermission('manage_users')) return { success: false, error: "Yetkiniz yok." };
    // This function should ideally call a backend function to delete the user from Firebase Auth
    // For now, we just delete the Firestore document, which prevents login.
    try {
      await deleteItem('users', uid);
      setState(prev => ({
        ...prev,
        users: prev.users.filter(u => u.id !== uid)
      }));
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
      if (!hasPermission('manage_users')) return;
      await updateItem('users', userId, { assignedMachines });
      setState(prev => ({ ...prev, users: prev.users.map(u => u.id === userId ? { ...u, assignedMachines } : u) }));
  }, [hasPermission]);

  const updateRolePermissions = React.useCallback(async (roleId: string, permissions: Role['permissions']) => {
    if (!hasPermission('manage_roles') || roleId === 'Admin') return;
    await updateItem('roles', roleId, { permissions });
    setState(prev => ({
      ...prev,
      roles: prev.roles.map(r => r.id === roleId ? { ...r, permissions } : r)
    }));
  }, [hasPermission]);
  
  const addCategory = React.useCallback(async (data: Omit<Category, 'id'>) => {
    if (!hasPermission('manage_hierarchy')) return;
    const newCategory = await addItem<Category>('categories', data);
    setState(prev => ({ ...prev, categories: [...prev.categories, newCategory].sort((a, b) => a.sortOrder - b.sortOrder) }));
  }, [hasPermission]);
  
  const updateCategory = React.useCallback(async (categoryId: string, updates: Partial<Category>) => {
    if (!hasPermission('manage_hierarchy')) return;
    await updateItem('categories', categoryId, updates);
    setState(prev => ({
      ...prev,
      categories: prev.categories.map(c => c.id === categoryId ? { ...c, ...updates } as Category : c)
    }));
  }, [hasPermission]);

  const updateCategoryOrder = React.useCallback(async (categories: Category[]) => {
    if (!hasPermission('manage_hierarchy')) return;
    const batch = writeBatch(db);
    categories.forEach((cat, index) => {
      const catRef = doc(db, 'categories', cat.id);
      batch.update(catRef, { sortOrder: index });
    });
    await batch.commit();
    setState(prev => ({...prev, categories: categories.map((c, i) => ({...c, sortOrder: i})) }));
  }, [hasPermission]);

  const deleteCategory = React.useCallback(async (categoryId: string) => {
      if (!hasPermission('manage_hierarchy')) return { success: false, error: "Yetkiniz yok." };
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

      setState(prev => ({ 
          ...prev, 
          categories: prev.categories.filter(c => c.id !== categoryId),
          hats: prev.hats.filter(h => h.category !== categoryToDelete.name),
      }));
      return { success: true };
  }, [hasPermission, state.categories, state.hats, state.departments, state.machines]);

  const addHat = React.useCallback(async (data: Omit<Hat, 'id'>) => {
    if (!hasPermission('manage_hierarchy')) return;
    const newHat = await addItem<Hat>('hats', data);
    setState(prev => ({ ...prev, hats: [...prev.hats, newHat].sort((a,b) => a.sortOrder - b.sortOrder) }));
  }, [hasPermission]);
  
  const updateHat = React.useCallback(async (hatId: string, updates: Partial<Hat>) => {
    if (!hasPermission('manage_hierarchy')) return;
    await updateItem('hats', hatId, updates);
    setState(prev => ({
      ...prev,
      hats: prev.hats.map(h => h.id === hatId ? { ...h, ...updates } as Hat : h)
    }));
  }, [hasPermission]);
  
  const updateHatOrder = React.useCallback(async (hats: Hat[]) => {
    if (!hasPermission('manage_hierarchy')) return;
    const batch = writeBatch(db);
    hats.forEach((hat, index) => {
        const hatRef = doc(db, 'hats', hat.id);
        batch.update(hatRef, { sortOrder: index });
    });
    await batch.commit();
    setState(prev => {
        const updatedHats = prev.hats.map(h => {
            const foundIndex = hats.findIndex(updated => updated.id === h.id);
            return foundIndex !== -1 ? { ...h, sortOrder: foundIndex } : h;
        });
        return { ...prev, hats: updatedHats };
    });
  }, [hasPermission]);

  const deleteHat = React.useCallback(async (hatId: string) => {
      if (!hasPermission('manage_hierarchy')) return { success: false, error: "Yetkiniz yok." };
      const hatToDelete = state.hats.find(h => h.id === hatId);
      if (hatToDelete) {
          if (state.departments.some(d => d.hat === hatToDelete.name)) {
              return { success: false, error: "Bu hatta bağlı bölümler bulunduğu için silinemez." };
          }
           await deleteItem('hats', hatId);
           setState(prev => ({
              ...prev,
              hats: prev.hats.filter(h => h.id !== hatId)
           }));
           return { success: true };
      }
      return { success: false, error: "Hat bulunamadı." };
  }, [hasPermission, state.hats, state.departments, state.machines]);

  const addDepartment = React.useCallback(async (data: Omit<Department, 'id'>) => {
    if (!hasPermission('manage_hierarchy')) return;
    const newDepartment = await addItem<Department>('departments', data);
    setState(prev => ({ ...prev, departments: [...prev.departments, newDepartment]}));
  }, [hasPermission]);
  
  const updateDepartment = React.useCallback(async (departmentId: string, updates: Partial<Department>) => {
    if (!hasPermission('manage_hierarchy')) return;
    await updateItem('departments', departmentId, updates);
    setState(prev => ({
      ...prev,
      departments: prev.departments.map(d => d.id === departmentId ? { ...d, ...updates } as Department : d)
    }));
  }, [hasPermission]);

  const updateDepartmentOrder = React.useCallback(async (departments: Department[]) => {
    if (!hasPermission('manage_hierarchy')) return;
    const batch = writeBatch(db);
    departments.forEach((dept, index) => {
      const deptRef = doc(db, 'departments', dept.id);
      batch.update(deptRef, { sortOrder: index });
    });
    await batch.commit();
    
    setState(prev => {
      const updatedDepartments = prev.departments.map(d => {
          const found = departments.find(updated => updated.id === d.id);
          const newSortOrder = departments.findIndex(updated => updated.id === d.id);
          return found ? { ...d, sortOrder: newSortOrder } : d;
      });
      return { ...prev, departments: updatedDepartments };
    });
  }, [hasPermission]);

  const deleteDepartment = React.useCallback(async (departmentId: string) => {
      if (!hasPermission('manage_hierarchy')) return { success: false, error: "Yetkiniz yok." };
      const departmentToDelete = state.departments.find(d => d.id === departmentId);
      if (departmentToDelete) {
          const machinesInDept = state.machines.filter(m => m.department === departmentToDelete.name);
          if (machinesInDept.length > 0) {
              return { success: false, error: "Bu bölüme bağlı makineler bulunduğu için silinemez." };
          }
      }
      await deleteItem('departments', departmentId);
      setState(prev => ({ ...prev, departments: prev.departments.filter(d => d.id !== departmentId) }));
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
    const newAnnouncement = await addItem<Announcement>('announcements', newAnnouncementData);
    setState(prev => {
      const newAnnouncements = [newAnnouncement, ...prev.announcements];
      return {
        ...prev,
        announcements: newAnnouncements,
        unreadAnnouncementsCount: calculateUnreadAnnouncements(newAnnouncements, prev.currentUser)
      }
    });
  }, [state.currentUser, hasPermission, calculateUnreadAnnouncements]);

  const deleteAnnouncement = React.useCallback(async (announcementId: string) => {
      if (!hasPermission('manage_announcements')) return;
      await deleteItem('announcements', announcementId);
      setState(prev => {
        const newAnnouncements = prev.announcements.filter(a => a.id !== announcementId);
        return {
          ...prev,
          announcements: newAnnouncements,
          unreadAnnouncementsCount: calculateUnreadAnnouncements(newAnnouncements, prev.currentUser)
        }
      });
  }, [hasPermission, calculateUnreadAnnouncements, state.currentUser]);
  
  const markAnnouncementsAsRead = React.useCallback(async () => {
    const currentUser = state.currentUser;
    if (!currentUser || !currentUser.id) return;
    const newTimestamp = new Date().toISOString();
    await updateItem('users', currentUser.id, { lastReadAnnouncementsTimestamp: newTimestamp });
    setState(prev => ({
      ...prev,
      currentUser: prev.currentUser ? { ...prev.currentUser, lastReadAnnouncementsTimestamp: newTimestamp } : null,
      unreadAnnouncementsCount: 0
    }));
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
    const newShipment = await addItem<Shipment>('shipments', newShipmentData);
    setState(prev => ({
        ...prev,
        shipments: [newShipment, ...prev.shipments].sort((a,b) => new Date(b.submissionTimestamp).getTime() - new Date(a.submissionTimestamp).getTime())
    }));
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
          updates.qcNotes = `${shipment.qcNotes || ''}\n\nSistem Notu: Durum ${currentUser.name} tarafından "${decision}" olarak güncellendi. Not: "${notes}"`.trim();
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
      setState(prev => ({
          ...prev,
          shipments: prev.shipments.map(s => s.id === shipmentId ? { ...s, ...updates } as Shipment : s)
      }));
  }, [state.currentUser, state.shipments, hasPermission]);

  const updateShipment = React.useCallback(async (shipmentId: string, updates: Partial<Omit<Shipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp'>>) => {
    if (!hasPermission('manage_shipments')) return;
    await updateItem('shipments', shipmentId, updates);
    setState(prev => ({
        ...prev,
        shipments: prev.shipments.map(s => s.id === shipmentId ? { ...s, ...updates } as Shipment : s)
    }));
  }, [hasPermission]);

  const deleteShipment = React.useCallback(async (shipmentId: string) => {
      if (!hasPermission('manage_shipments')) return;
      await deleteItem('shipments', shipmentId);
      setState(prev => ({
          ...prev,
          shipments: prev.shipments.filter(s => s.id !== shipmentId),
      }));
  }, [hasPermission]);

  const addCupShipment = React.useCallback(async (data: Partial<Omit<CupShipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp'>>) => {
    const currentUser = state.currentUser;
    if (!currentUser) return;
    if (!hasPermission('create_shipments')) return;
    const newShipmentData: Partial<CupShipment> = {
      ...data,
      operatorName: currentUser.name,
      operatorEmail: currentUser.email,
      submissionTimestamp: new Date().toISOString(),
      status: 'Onay Bekliyor' as const,
    };
    
    const cleanData = removeUndefinedFields(newShipmentData);

    const newShipment = await addItem<CupShipment>('cupShipments', cleanData as Omit<CupShipment, 'id'>);
    setState(prev => ({
        ...prev,
        cupShipments: [newShipment, ...prev.cupShipments].sort((a,b) => new Date(b.submissionTimestamp).getTime() - new Date(a.submissionTimestamp).getTime()),
        pendingCupShipmentsCount: calculatePendingCupShipments([newShipment, ...prev.cupShipments])
    }));
  }, [state.currentUser, hasPermission, calculatePendingCupShipments]);

  const reviewCupShipment = React.useCallback(async (shipmentId: string, decision: 'Onaylandı' | 'Reddet', notes: string) => {
    const currentUser = state.currentUser;
    if (!currentUser) return;
    const shipment = state.cupShipments.find(s => s.id === shipmentId);
    if (!shipment) return;

    let updates: Partial<CupShipment> = {};
    const timestamp = new Date().toISOString();
    
    const canReviewQc = hasPermission('review_shipments');
    const isAdminOrManager = hasPermission('manage_users');

    switch (shipment.status) {
        case 'Onay Bekliyor':
            if (!canReviewQc) return;
            updates = {
                qcNotes: notes,
                qcTechnicianName: currentUser.name,
                qcTechnicianEmail: currentUser.email,
                qcTimestamp: timestamp,
                isQcApproved: decision === 'Onaylandı',
                status: decision === 'Onaylandı' ? 'Kapsül Fabrikası Onayı Bekliyor' : 'Şartlı Kabul Bekliyor (KK)',
            };
            break;

        case 'Şartlı Kabul Bekliyor (KK)':
            if (!isAdminOrManager) return;
            updates = {
                kkConditionalApproverName: currentUser.name,
                kkConditionalApproverEmail: currentUser.email,
                kkConditionalApprovalTimestamp: timestamp,
                kkConditionalApprovalNotes: notes,
                isKkConditionalApproved: decision === 'Onaylandı',
                status: decision === 'Onaylandı' ? 'Kapsül Fabrikası Onayı Bekliyor' : 'Reddedildi (Şartlı)',
            };
            break;
        
        case 'Kapsül Fabrikası Onayı Bekliyor':
             if (!canReviewQc) return;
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
            if (!isAdminOrManager) return;
            updates = {
                kfConditionalApproverName: currentUser.name,
                kfConditionalApproverEmail: currentUser.email,
                kfConditionalApprovalTimestamp: timestamp,
                kfConditionalApprovalNotes: notes,
                isKfConditionalApproved: decision === 'Onaylandı',
                status: decision === 'Onaylandı' ? 'Onaylandı' : 'Reddedildi (Şartlı)',
            };
            break;
    }

    if(Object.keys(updates).length > 0) {
        await updateItem('cupShipments', shipmentId, updates);
        const updatedShipments = state.cupShipments.map(s => s.id === shipmentId ? { ...s, ...updates } as CupShipment : s);
        setState(prev => ({
            ...prev,
            cupShipments: updatedShipments,
            pendingCupShipmentsCount: calculatePendingCupShipments(updatedShipments)
        }));
    }
  }, [state.currentUser, state.cupShipments, hasPermission, calculatePendingCupShipments]);
  
  const updateCupShipment = React.useCallback(async (shipmentId: string, updates: Partial<CupShipment>) => {
    if (!hasPermission('manage_users')) return;
    const cleanUpdates = removeUndefinedFields(updates);
    await updateItem('cupShipments', shipmentId, cleanUpdates);
    const updatedShipments = state.cupShipments.map(s => s.id === shipmentId ? { ...s, ...cleanUpdates } : s);
    setState(prev => ({ ...prev, cupShipments: updatedShipments }));
  }, [hasPermission, state.cupShipments]);

  const deleteCupShipment = React.useCallback(async (shipmentId: string) => {
      if (!hasPermission('manage_users')) return;
      await deleteItem('cupShipments', shipmentId);
      const updatedShipments = state.cupShipments.filter(s => s.id !== shipmentId);
      setState(prev => ({
          ...prev,
          cupShipments: updatedShipments,
          pendingCupShipmentsCount: calculatePendingCupShipments(updatedShipments)
      }));
  }, [hasPermission, state.cupShipments, calculatePendingCupShipments]);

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
      
      const newLog = await addItem<MoldLog>('moldLogs', cleanData as Omit<MoldLog, 'id'>);
      setState(prev => ({
          ...prev,
          moldLogs: [newLog, ...prev.moldLogs].sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
      }));
  }, [state.currentUser, hasPermission]);

  const updateMoldLog = React.useCallback(async (logId: string, updates: Partial<Omit<MoldLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    const cleanUpdates: Partial<MoldLog> = removeUndefinedFields(updates);
    await updateItem('moldLogs', logId, cleanUpdates);
    setState(prev => ({
        ...prev,
        moldLogs: prev.moldLogs.map(log => log.id === logId ? { ...log, ...cleanUpdates } : log)
    }));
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
      setState(prev => ({
          ...prev,
          moldLogs: prev.moldLogs.map(log => log.id === logId ? { ...log, ...updates } : log)
      }));
  }, [state.currentUser, state.moldLogs, hasPermission]);

  const deleteMoldLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('moldLogs', logId);
      setState(prev => ({
          ...prev,
          moldLogs: prev.moldLogs.filter(log => log.id !== logId),
      }));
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
      
      const newLog = await addItem<CupLog>('cupLogs', cleanData as Omit<CupLog, 'id'>);
      setState(prev => ({
          ...prev,
          cupLogs: [newLog, ...prev.cupLogs].sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
      }));
  }, [state.currentUser, hasPermission]);

  const updateCupLog = React.useCallback(async (logId: string, updates: Partial<Omit<CupLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    const cleanUpdates: Partial<CupLog> = removeUndefinedFields(updates);
    await updateItem('cupLogs', logId, cleanUpdates);
    setState(prev => ({
        ...prev,
        cupLogs: prev.cupLogs.map(log => log.id === logId ? { ...log, ...cleanUpdates } : log)
    }));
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
      setState(prev => ({
          ...prev,
          cupLogs: prev.cupLogs.map(log => log.id === logId ? { ...log, ...updates } : log)
      }));
  }, [state.currentUser, state.cupLogs, hasPermission]);

  const deleteCupLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('cupLogs', logId);
      setState(prev => ({
          ...prev,
          cupLogs: prev.cupLogs.filter(log => log.id !== logId),
      }));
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
      
      const newLog = await addItem<OrsLog>('orsLogs', cleanData as Omit<OrsLog, 'id'>);
      setState(prev => ({
          ...prev,
          orsLogs: [newLog, ...prev.orsLogs].sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
      }));
  }, [state.currentUser, hasPermission]);

  const updateOrsLog = React.useCallback(async (logId: string, updates: Partial<Omit<OrsLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    const cleanUpdates: Partial<OrsLog> = removeUndefinedFields(updates);
    await updateItem('orsLogs', logId, cleanUpdates);
    setState(prev => ({
        ...prev,
        orsLogs: prev.orsLogs.map(log => log.id === logId ? { ...log, ...cleanUpdates } : log)
    }));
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
      setState(prev => ({
          ...prev,
          orsLogs: prev.orsLogs.map(log => log.id === logId ? { ...log, ...updates } : log)
      }));
  }, [state.currentUser, state.orsLogs, hasPermission]);

  const deleteOrsLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('orsLogs', logId);
      setState(prev => ({
          ...prev,
          orsLogs: prev.orsLogs.filter(log => log.id !== logId),
      }));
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
      
      const newLog = await addItem<LeadcoreLog>('leadcoreLogs', cleanData as Omit<LeadcoreLog, 'id'>);
      setState(prev => ({
          ...prev,
          leadcoreLogs: [newLog, ...prev.leadcoreLogs].sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
      }));
  }, [state.currentUser, hasPermission]);

  const updateLeadcoreLog = React.useCallback(async (logId: string, updates: Partial<Omit<LeadcoreLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    const cleanUpdates: Partial<LeadcoreLog> = removeUndefinedFields(updates);
    await updateItem('leadcoreLogs', logId, cleanUpdates);
    setState(prev => ({
        ...prev,
        leadcoreLogs: prev.leadcoreLogs.map(log => log.id === logId ? { ...log, ...cleanUpdates } : log)
    }));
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
      setState(prev => ({
          ...prev,
          leadcoreLogs: prev.leadcoreLogs.map(log => log.id === logId ? { ...log, ...updates } : log)
      }));
  }, [state.currentUser, state.leadcoreLogs, hasPermission]);

  const deleteLeadcoreLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('leadcoreLogs', logId);
      setState(prev => ({
          ...prev,
          leadcoreLogs: prev.leadcoreLogs.filter(log => log.id !== logId),
      }));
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
      
      const newLog = await addItem<FmjPresLog>('fmjPresLogs', cleanData as Omit<FmjPresLog, 'id'>);
      setState(prev => ({
          ...prev,
          fmjPresLogs: [newLog, ...prev.fmjPresLogs].sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
      }));
  }, [state.currentUser, hasPermission]);

  const updateFmjPresLog = React.useCallback(async (logId: string, updates: Partial<Omit<FmjPresLog, 'id' | 'creatorId' | 'creatorName' | 'createdAt'>>) => {
    if (!hasPermission('manage_mold_logs')) return;
    const cleanUpdates: Partial<FmjPresLog> = removeUndefinedFields(updates);
    await updateItem('fmjPresLogs', logId, cleanUpdates);
    setState(prev => ({
        ...prev,
        fmjPresLogs: prev.fmjPresLogs.map(log => log.id === logId ? { ...log, ...cleanUpdates } : log)
    }));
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
      setState(prev => ({
          ...prev,
          fmjPresLogs: prev.fmjPresLogs.map(log => log.id === logId ? { ...log, ...updates } : log)
      }));
  }, [state.currentUser, state.fmjPresLogs, hasPermission]);

  const deleteFmjPresLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('fmjPresLogs', logId);
      setState(prev => ({
          ...prev,
          fmjPresLogs: prev.fmjPresLogs.filter(log => log.id !== logId),
      }));
  }, [hasPermission]);

  // Part Mappings
  const addPartMapping = React.useCallback(async (data: Omit<PartMapping, 'id'>) => {
      if (!hasPermission('manage_mold_logs')) return;
      const newPart = await addItem<PartMapping>('partMappings', data);
      setState(prev => ({ ...prev, partMappings: [...prev.partMappings, newPart] }));
  }, [hasPermission]);

  const updatePartMapping = React.useCallback(async (partId: string, updates: Omit<PartMapping, 'id'>) => {
      if (!hasPermission('manage_mold_logs')) return;
      await updateItem('partMappings', partId, updates);
      setState(prev => ({
          ...prev,
          partMappings: prev.partMappings.map(p => p.id === partId ? { id: partId, ...updates } : p)
      }));
  }, [hasPermission]);

  const deletePartMapping = React.useCallback(async (partId: string) => {
      if (!hasPermission('manage_mold_logs')) return;
      await deleteItem('partMappings', partId);
      setState(prev => ({
          ...prev,
          partMappings: prev.partMappings.filter(p => p.id !== partId)
      }));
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
    const newItem = await addItem<QuarantineItem>('quarantineItems', newItemData);
    setState(prev => ({
        ...prev,
        quarantineItems: [...prev.quarantineItems, newItem]
    }));
  }, [state.currentUser, hasPermission]);
  
  const updateQuarantineItem = React.useCallback(async (itemId: string, updates: Partial<Omit<QuarantineItem, 'id' | 'status' | 'enteredBy'>>) => {
    if (!hasPermission('manage_quarantine')) return;
    const cleanUpdates = removeUndefinedFields(updates);
    await updateItem('quarantineItems', itemId, cleanUpdates);
    setState(prev => ({
        ...prev,
        quarantineItems: prev.quarantineItems.map(item => item.id === itemId ? { ...item, ...cleanUpdates } as QuarantineItem : item)
    }));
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
      setState(prev => ({
          ...prev,
          quarantineItems: prev.quarantineItems.filter(item => item.id !== itemId)
      }));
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
    const newLog = await addItem<ChemicalLog>('chemicalLogs', newLogData);
    setState(prev => ({
        ...prev,
        chemicalLogs: [newLog, ...prev.chemicalLogs].sort((a,b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    }));
  }, [state.currentUser, hasPermission]);
  
  const updateChemicalLog = React.useCallback(async (logId: string, updates: Partial<Omit<ChemicalLog, 'id' | 'timestamp' | 'userName'>>) => {
      if (!hasPermission('manage_users')) return;
      await updateItem('chemicalLogs', logId, updates);
      setState(prev => ({
          ...prev,
          chemicalLogs: prev.chemicalLogs.map(log => log.id === logId ? { ...log, ...updates } as ChemicalLog : log)
      }));
  }, [hasPermission]);
  
  const deleteChemicalLog = React.useCallback(async (logId: string) => {
      if (!hasPermission('manage_users')) return;
      await deleteItem('chemicalLogs', logId);
      setState(prev => ({
          ...prev,
          chemicalLogs: prev.chemicalLogs.filter(log => log.id !== logId)
      }));
  }, [hasPermission]);


  const contextValue = React.useMemo(() => ({
    ...state,
    login,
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
    fetchPartMappings,
    fetchQuarantineItems,
    fetchChemicalLogs,
    fetchAndSetProductionEntries,
    fetchRecentProductionEntries,
    fetchProductionEntriesForMachine,
    recalculateAllWorkOrderTotals,
    addMalfunction,
    updateMalfunction,
    updateMalfunctionStatus,
    deleteMalfunction,
    addDowntime,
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
    deleteUser,
    updatePassword,
    updateUserMachineAuth,
    updateRolePermissions,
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
  }), [state, login, logout, hasPermission, fetchMachines, fetchMalfunctions, fetchDowntimes, fetchWorkOrders, fetchShipments, fetchCupShipments, fetchUsers, fetchRoles, fetchDepartments, fetchHats, fetchCategories, fetchAnnouncements, fetchMoldLogs, fetchCupLogs, fetchOrsLogs, fetchLeadcoreLogs, fetchFmjPresLogs, fetchPartMappings, fetchQuarantineItems, fetchChemicalLogs, fetchAndSetProductionEntries, fetchRecentProductionEntries, fetchProductionEntriesForMachine, recalculateAllWorkOrderTotals, addMalfunction, updateMalfunction, updateMalfunctionStatus, deleteMalfunction, addDowntime, updateDowntimeStatus, deleteDowntime, addWorkOrder, updateWorkOrder, updateWorkOrderStatus, deleteWorkOrder, addProductionEntry, updateProductionEntry, deleteProductionEntry, addMachine, updateMachine, updateMachineOrder, deleteMachine, copyMachine, addUser, updateUser, deleteUser, updatePassword, updateUserMachineAuth, updateRolePermissions, addCategory, updateCategory, updateCategoryOrder, deleteCategory, addHat, updateHat, updateHatOrder, deleteHat, addDepartment, updateDepartment, updateDepartmentOrder, deleteDepartment, addAnnouncement, deleteAnnouncement, markAnnouncementsAsRead, addShipment, reviewShipment, updateShipment, deleteShipment, addCupShipment, reviewCupShipment, updateCupShipment, deleteCupShipment, addMoldLog, updateMoldLog, updateMoldLogSignature, deleteMoldLog, addCupLog, updateCupLog, updateCupLogSignature, deleteCupLog, addOrsLog, updateOrsLog, updateOrsLogSignature, deleteOrsLog, addLeadcoreLog, updateLeadcoreLog, updateLeadcoreLogSignature, deleteLeadcoreLog, addFmjPresLog, updateFmjPresLog, updateFmjPresLogSignature, deleteFmjPresLog, addPartMapping, updatePartMapping, deletePartMapping, addQuarantineItem, updateQuarantineItem, releaseQuarantineItem, deleteQuarantineItem, addChemicalLog, updateChemicalLog, deleteChemicalLog]);

  return <StoreContext.Provider value={contextValue}>{children}</StoreContext.Provider>;
}

    