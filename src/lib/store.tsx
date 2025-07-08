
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
  type Message as MessageType,
  type Machine as MachineType,
  type Department as DepartmentType,
  type Hat as HatType,
  type Category as CategoryType,
  type Announcement as AnnouncementType,
  type Shipment as ShipmentType,
  type Downtime as DowntimeType,
  type Role as RoleType,
  type MetricDefinition,
} from '@/lib/data';
import {
  getItems,
  addItem,
  updateItem,
  deleteItem,
  getUserProfile,
  createUserProfile,
  setupDefaultRolesIfNeeded,
} from '@/lib/firebase/firestore';
import { auth, db } from './firebase/config';
import { collection, doc, writeBatch, query, orderBy, onSnapshot, updateDoc, getDocs, where, limit, getDoc } from 'firebase/firestore';
import { parseTurkishDate } from './utils';
import { type Permission } from './permissions';
import { type DateRange } from 'react-day-picker';


// Re-export types for use in components
export type Malfunction = MalfunctionType;
export type WorkOrder = WorkOrderType;
export type ProductionEntry = ProductionEntryType;
export type User = UserType;
export type Message = MessageType;
export type Machine = MachineType;
export type Department = DepartmentType;
export type Hat = HatType;
export type Category = CategoryType;
export type Announcement = AnnouncementType;
export type Shipment = ShipmentType;
export type Downtime = DowntimeType;
export type Role = RoleType;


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
  messages: Record<string, Message[]>;
  currentUser: User | null;
  loggedInUserEmail: string | null;
  isLoading: boolean;
  isFetchingProductionEntries: boolean;
  unreadAnnouncementsCount: number;
  unreadMessagesCount: number;
  dataLoaded: {
    machines: boolean;
    malfunctions: boolean;
    downtimes: boolean;
    workOrders: boolean;
    shipments: boolean;
    users: boolean;
    roles: boolean;
    departments: boolean;
    hats: boolean;
    categories: boolean;
    announcements: boolean;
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
  fetchWorkOrders: () => Promise<void>;
  fetchShipments: () => Promise<void>;
  fetchUsers: () => Promise<void>;
  fetchRoles: () => Promise<void>;
  fetchDepartments: () => Promise<void>;
  fetchHats: () => Promise<void>;
  fetchCategories: () => Promise<void>;
  fetchAnnouncements: () => Promise<void>;
  fetchAndSetProductionEntries: (filters: {
    date: DateRange | undefined;
    selectedCategory: string;
    selectedHat: string;
    selectedDepartment: string;
  }) => Promise<void>;
  fetchRecentProductionEntries: () => Promise<void>;
  addMalfunction: (newMalfunctionData: Omit<Malfunction, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => Promise<void>;
  updateMalfunction: (id: string, updates: Partial<Omit<Malfunction, 'id' | 'reporter' | 'openDate' | 'closeDate' | 'status'>>) => Promise<void>;
  updateMalfunctionStatus: (id: string, status: 'Açık' | 'Kapalı') => Promise<void>;
  deleteMalfunction: (malfunctionId: string) => Promise<void>;
  addDowntime: (newDowntimeData: Omit<Downtime, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => Promise<void>;
  updateDowntimeStatus: (id: string, status: 'Açık' | 'Kapalı') => Promise<void>;
  deleteDowntime: (downtimeId: string) => Promise<void>;
  addWorkOrder: (newOrderData: Omit<WorkOrder, 'id' | 'produced' | 'scrap' | 'status' | 'producedByDepartment' | 'scrapByDepartment'>) => Promise<void>;
  updateWorkOrderStatus: (orderId: string, status: WorkOrder['status']) => Promise<void>;
  deleteWorkOrder: (orderId: string) => Promise<{ success: boolean; error?: string }>;
  addProductionEntry: (newEntryData: Omit<ProductionEntry, 'id' | 'timestamp' | 'queryTimestamp' | 'operator' | 'department' | 'hat' | 'category'>) => Promise<void>;
  updateProductionEntry: (entryId: string, updatedData: Partial<Omit<ProductionEntry, 'id' | 'operator'>>) => Promise<void>;
  deleteProductionEntry: (entryId: string) => Promise<void>;
  addMachine: (newMachineData: Omit<Machine, 'id' | 'status'>) => Promise<void>;
  updateMachine: (machineId: string, updates: Partial<Omit<Machine, 'id' | 'name'>>) => Promise<void>;
  deleteMachine: (machineId: string) => Promise<{ success: boolean; error?: string }>;
  copyMachine: (originalMachineId: string, newMachineName: string) => Promise<{ success: boolean; error?: string }>;
  addUser: (newUserData: Omit<User, 'id' | 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines'> & { password_DO_NOT_USE_IN_REAL_APP: string}) => Promise<{ success: boolean; error?: string }>;
  updateUser: (uid: string, updatedData: { name: string; role: User['role'] }) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
  updateUserMachineAuth: (userId: string, assignedMachines: string[]) => Promise<void>;
  updateRolePermissions: (roleId: string, permissions: Role['permissions']) => Promise<void>;
  addCategory: (newCategoryData: Omit<Category, 'id'>) => Promise<void>;
  deleteCategory: (categoryId: string) => Promise<{ success: boolean; error?: string }>;
  addHat: (newHatData: Omit<Hat, 'id'>) => Promise<void>;
  deleteHat: (hatId: string) => Promise<{ success: boolean; error?: string }>;
  addDepartment: (newDepartmentData: Omit<Department, 'id'>) => Promise<void>;
  deleteDepartment: (departmentId: string) => Promise<{ success: boolean; error?: string }>;
  addAnnouncement: (text: string) => Promise<void>;
  deleteAnnouncement: (announcementId: string) => Promise<void>;
  sendMessage: (receiverEmail: string, text: string) => Promise<void>;
  listenForMessages: (conversationId: string) => void;
  cleanupListener: (conversationId: string) => void;
  markAnnouncementsAsRead: () => void;
  markConversationAsRead: (conversationId: string) => void;
  addShipment: (newShipmentData: Omit<Shipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp' | 'status' | 'qcTechnicianName' | 'qcTechnicianEmail' | 'qcTimestamp' | 'qcNotes' | 'capsuleFactoryApproverName' | 'capsuleFactoryApproverEmail' | 'capsuleFactoryApprovalTimestamp'>) => Promise<void>;
  reviewShipment: (shipmentId: string, decision: 'Onaylandı' | 'Reddedildi', notes: string) => Promise<void>;
  deleteShipment: (shipmentId: string) => Promise<void>;
};

const StoreContext = React.createContext<(StoreState & StoreActions) | null>(null);

export function useStore() {
  const context = React.useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
}

const getConversationId = (email1: string, email2:string) => {
    return [email1, email2].sort().join('--');
};

const recalculateMachineStatuses = (machines: Machine[], malfunctions: Malfunction[]): Machine[] => {
    const malfunctioningMachineNames = new Set(
        malfunctions.filter(m => m.status === 'Açık').map(m => m.machine)
    );
    return machines.map(m => ({
        ...m,
        status: malfunctioningMachineNames.has(m.name) ? "Bakımda" : "Aktif",
    }));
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
    messages: {},
    currentUser: null,
    loggedInUserEmail: null,
    isLoading: true,
    isFetchingProductionEntries: false,
    unreadAnnouncementsCount: 0,
    unreadMessagesCount: 0,
    dataLoaded: {
        machines: false,
        malfunctions: false,
        downtimes: false,
        workOrders: false,
        shipments: false,
        users: false,
        roles: false,
        departments: false,
        hats: false,
        categories: false,
        announcements: false,
    },
  });
  
  const messageListenersRef = React.useRef<Record<string, () => void>>({});

  const calculateUnreadAnnouncements = React.useCallback((announcementsToCount: Announcement[], user: User | null) => {
    if (!user) return 0;
    const lastReadTimestamp = user.lastReadAnnouncementsTimestamp ? new Date(user.lastReadAnnouncementsTimestamp).getTime() : 0;
    return announcementsToCount.filter(a => new Date(a.timestamp).getTime() > lastReadTimestamp).length;
  }, []);

  const calculateUnreadMessages = React.useCallback((allMessages: Record<string, Message[]>, user: User | null, allUsers: User[]) => {
      if (!user) return 0;
      let count = 0;
      const otherUsers = allUsers.filter(u => u.email !== user.email);
      for (const otherUser of otherUsers) {
          const convId = getConversationId(user.email, otherUser.email);
          const conversation = allMessages[convId];
          if (conversation && conversation.length > 0) {
              const lastMessage = conversation[conversation.length - 1];
              const lastReadTimestamp = user.lastReadMessages?.[convId] ? new Date(user.lastReadMessages[convId]).getTime() : 0;
              if (lastMessage && lastMessage.senderEmail !== user.email && lastMessage.timestamp && new Date(lastMessage.timestamp).getTime() > lastReadTimestamp) {
                  count++;
              }
          }
      }
      return count;
  }, []);

  React.useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (authUser) => {
      try {
        setState(prevState => ({ ...prevState, isLoading: true }));
        if (authUser) {
          
          await setupDefaultRolesIfNeeded();
          
          const newLoginTime = new Date().toLocaleString('tr-TR');
          await updateDoc(doc(db, "users", authUser.uid), { lastLogin: newLoginTime });

          // Fetch foundational data (user profile, roles)
          const [userProfile, allRoles, allUsers] = await Promise.all([
            getUserProfile(authUser.uid),
            getItems<Role>('roles'),
            getItems<User>('users'),
          ]);

          let finalUserProfile = userProfile;
          
          if (!finalUserProfile) {
              const isFirstUserEver = allUsers.length === 0;
              const email = authUser.email!;
              const nameParts = email.split('@')[0].split('.');
              const name = nameParts.map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
              
              const newUserProfileData: Omit<User, 'id'> = {
                  name: name,
                  email: email,
                  role: isFirstUserEver ? 'Admin' : 'Operatör',
                  avatar: "https://placehold.co/40x40.png",
                  fallback: name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2),
                  lastLogin: newLoginTime,
                  assignedMachines: [],
              };
              
              await createUserProfile(authUser.uid, newUserProfileData);
              finalUserProfile = await getUserProfile(authUser.uid);
          } else {
             finalUserProfile.lastLogin = newLoginTime;
          }
          
          setState(prevState => ({
            ...prevState,
            currentUser: finalUserProfile,
            loggedInUserEmail: authUser.email,
            roles: allRoles,
            users: allUsers,
            dataLoaded: {
              ...prevState.dataLoaded,
              users: true,
              roles: true,
            }
          }));

        } else {
          setState(prevState => ({
            ...prevState,
            currentUser: null,
            loggedInUserEmail: null,
            // Reset all data on logout to ensure fresh data on next login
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
            unreadAnnouncementsCount: 0,
            unreadMessagesCount: 0,
            messages: {},
            dataLoaded: {
              machines: false,
              malfunctions: false,
              downtimes: false,
              workOrders: false,
              shipments: false,
              users: false,
              roles: false,
              departments: false,
              hats: false,
              categories: false,
              announcements: false,
            },
          }));
        }
      } catch (error) {
        console.error("Critical error during authentication state change:", error);
        setState(prevState => ({
            ...prevState,
            currentUser: null,
            loggedInUserEmail: null,
        }));
      } finally {
        setState(prevState => ({ ...prevState, isLoading: false }));
      }
    });

    return () => unsubscribe();
  }, []);

  const actions = React.useMemo(() => {
    const login = async (email: string, password_DO_NOT_USE_IN_REAL_APP: string) => {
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
    };
  
    const logout = async () => {
      await signOut(auth);
    };

    const hasPermission = (permission: Permission) => {
      const { currentUser, roles } = state;
      if (!currentUser) return false;
      if (currentUser.role === 'Admin') return true;

      const userRole = roles.find(r => r.id === currentUser.role);
      if (!userRole) return false;

      return userRole.permissions[permission] === true;
    };

    const fetchMachines = async () => {
        if (state.dataLoaded.machines) return;
        const loadedMachines = await getItems<Machine>('machines');
        setState(prev => {
            const finalMachines = recalculateMachineStatuses(loadedMachines, prev.malfunctions);
            return {
                ...prev,
                machines: finalMachines,
                dataLoaded: { ...prev.dataLoaded, machines: true },
            };
        });
    };

    const fetchMalfunctions = async () => {
        if (state.dataLoaded.malfunctions) return;
        const loadedMalfunctions = await getItems<Malfunction>('malfunctions');
        setState(prev => {
            const updatedMalfunctions = loadedMalfunctions.sort((a,b) => parseTurkishDate(b.openDate).getTime() - parseTurkishDate(a.openDate).getTime());
            const finalMachines = recalculateMachineStatuses(prev.machines, updatedMalfunctions);
            return {
                ...prev,
                malfunctions: updatedMalfunctions,
                machines: finalMachines,
                dataLoaded: { ...prev.dataLoaded, malfunctions: true },
            };
        });
    };
    
    const fetchDowntimes = async () => {
        if (state.dataLoaded.downtimes) return;
        const loadedDowntimes = await getItems<Downtime>('downtimes');
        setState(prev => ({
            ...prev,
            downtimes: loadedDowntimes.sort((a,b) => parseTurkishDate(b.openDate).getTime() - parseTurkishDate(a.openDate).getTime()),
            dataLoaded: { ...prev.dataLoaded, downtimes: true },
        }));
    };

    const fetchWorkOrders = async () => {
        if (state.dataLoaded.workOrders) return;
        const loadedWorkOrders = await getItems<WorkOrder>('workOrders');
        setState(prev => ({
            ...prev,
            workOrders: loadedWorkOrders.sort((a, b) => {
                if (a.status === 'Tamamlandı' && b.status !== 'Tamamlandı') return 1;
                if (a.status !== 'Tamamlandı' && b.status === 'Tamamlandı') return -1;
                return 0; // or sort by another field like date if needed
            }),
            dataLoaded: { ...prev.dataLoaded, workOrders: true },
        }));
    };

    const fetchShipments = async () => {
        if (state.dataLoaded.shipments) return;
        const loadedShipments = await getItems<Shipment>('shipments');
        setState(prev => ({
            ...prev,
            shipments: loadedShipments.sort((a, b) => new Date(b.submissionTimestamp).getTime() - new Date(a.submissionTimestamp).getTime()),
            dataLoaded: { ...prev.dataLoaded, shipments: true },
        }));
    };

    const fetchUsers = async () => {
        if (state.dataLoaded.users) return;
        const loadedUsers = await getItems<User>('users');
        setState(prev => ({ ...prev, users: loadedUsers, dataLoaded: { ...prev.dataLoaded, users: true }}));
    };
    
    const fetchRoles = async () => {
        if (state.dataLoaded.roles) return;
        const loadedRoles = await getItems<Role>('roles');
        setState(prev => ({ ...prev, roles: loadedRoles, dataLoaded: { ...prev.dataLoaded, roles: true }}));
    };
    
    const fetchDepartments = async () => {
        if (state.dataLoaded.departments) return;
        const loaded = await getItems<Department>('departments');
        setState(prev => ({ ...prev, departments: loaded.sort((a, b) => a.name.localeCompare(b.name)), dataLoaded: { ...prev.dataLoaded, departments: true }}));
    };
    
    const fetchHats = async () => {
        if (state.dataLoaded.hats) return;
        const loaded = await getItems<Hat>('hats');
        setState(prev => ({ ...prev, hats: loaded.sort((a, b) => a.name.localeCompare(b.name)), dataLoaded: { ...prev.dataLoaded, hats: true }}));
    };
    
    const fetchCategories = async () => {
        if (state.dataLoaded.categories) return;
        const loaded = await getItems<Category>('categories');
        setState(prev => ({ ...prev, categories: loaded.sort((a, b) => a.name.localeCompare(b.name)), dataLoaded: { ...prev.dataLoaded, categories: true }}));
    };
    
    const fetchAnnouncements = async () => {
        if (state.dataLoaded.announcements) return;
        const loaded = await getItems<Announcement>('announcements');
        const sorted = loaded.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        setState(prev => ({
            ...prev,
            announcements: sorted,
            unreadAnnouncementsCount: calculateUnreadAnnouncements(sorted, prev.currentUser),
            dataLoaded: { ...prev.dataLoaded, announcements: true }
        }));
    };

    const fetchAndSetProductionEntries = async (filters: {
      date: DateRange | undefined;
      selectedCategory: string;
      selectedHat: string;
      selectedDepartment: string;
    }) => {
        setState(prev => ({ ...prev, isFetchingProductionEntries: true }));
        try {
            const { date, selectedCategory, selectedHat, selectedDepartment } = filters;
            if (!date?.from) {
                setState(prev => ({ ...prev, productionEntries: [], isFetchingProductionEntries: false }));
                return;
            }

            const from = new Date(date.from);
            from.setHours(0, 0, 0, 0);
            const to = date.to ? new Date(date.to) : new Date(date.from);
            to.setHours(23, 59, 59, 999);

            let q = query(
              collection(db, 'productionEntries'),
              where('queryTimestamp', '>=', from.toISOString()),
              where('queryTimestamp', '<=', to.toISOString())
            );
            
            const querySnapshot = await getDocs(q);
            let entries = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProductionEntry));
            
            if (selectedDepartment !== 'all') {
                entries = entries.filter(e => e.department === selectedDepartment);
            } else if (selectedHat !== 'all') {
                entries = entries.filter(e => e.hat === selectedHat);
            } else if (selectedCategory !== 'all') {
                entries = entries.filter(e => e.category === selectedCategory);
            }
            
            entries.sort((a, b) => new Date(b.queryTimestamp).getTime() - new Date(a.queryTimestamp).getTime());

            setState(prev => ({
                ...prev,
                productionEntries: entries,
                isFetchingProductionEntries: false
            }));

        } catch (error: any) {
            console.error("Error fetching production entries:", error);
            setState(prev => ({ ...prev, productionEntries: [], isFetchingProductionEntries: false }));
        }
    };
    
    const fetchRecentProductionEntries = async () => {
        try {
            const q = query(collection(db, 'productionEntries'), orderBy('queryTimestamp', 'desc'), limit(10));
            const querySnapshot = await getDocs(q);
            const entries = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProductionEntry));
            setState(prev => ({ ...prev, productionEntries: entries }));
        } catch (error) {
            console.error("Error fetching recent production entries:", error);
            setState(prev => ({ ...prev, productionEntries: [] }));
        }
    };
    
    const addMalfunction = async (data: Omit<Malfunction, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => {
      if (!hasPermission('manage_malfunctions')) return;
      const currentUser = state.currentUser;
      if (!currentUser) throw new Error("User not logged in");
      const newMalfunctionData = {
        ...data,
        openDate: new Date().toLocaleString('tr-TR'),
        reporter: currentUser.name,
        status: 'Açık' as 'Açık',
        closeDate: null,
      };
      const newMalfunction = await addItem<Malfunction>('malfunctions', newMalfunctionData);
      setState(prev => {
        const updatedMalfunctions = [newMalfunction, ...prev.malfunctions].sort((a,b) => parseTurkishDate(b.openDate).getTime() - parseTurkishDate(a.openDate).getTime());
        const updatedMachines = recalculateMachineStatuses(prev.machines, updatedMalfunctions);
        return {
          ...prev,
          malfunctions: updatedMalfunctions,
          machines: updatedMachines,
        };
      });
    };
  
    const updateMalfunction = async (id: string, updates: Partial<Omit<Malfunction, 'id' | 'reporter' | 'openDate' | 'closeDate' | 'status'>>) => {
      if (!hasPermission('manage_malfunctions')) return;
      await updateItem('malfunctions', id, updates);
      setState(prev => ({ ...prev, malfunctions: prev.malfunctions.map(m => m.id === id ? { ...m, ...updates } as Malfunction : m) }));
    };
  
    const updateMalfunctionStatus = async (id: string, status: 'Açık' | 'Kapalı') => {
      if (!hasPermission('manage_malfunctions')) return;
      const updates = { status, closeDate: status === 'Kapalı' ? new Date().toLocaleString('tr-TR') : null };
      await updateItem('malfunctions', id, updates);
      setState(prev => {
          const updatedMalfunctions = prev.malfunctions.map(m => m.id === id ? { ...m, ...updates } : m);
          const updatedMachines = recalculateMachineStatuses(prev.machines, updatedMalfunctions);
          return {
              ...prev,
              malfunctions: updatedMalfunctions,
              machines: updatedMachines,
          };
      });
    };
  
    const deleteMalfunction = async (malfunctionId: string) => {
        if (!hasPermission('manage_malfunctions')) return;
        await deleteItem('malfunctions', malfunctionId);
        setState(prev => {
          const updatedMalfunctions = prev.malfunctions.filter(m => m.id !== malfunctionId);
          const updatedMachines = recalculateMachineStatuses(prev.machines, updatedMalfunctions);
          return {
            ...prev,
            malfunctions: updatedMalfunctions,
            machines: updatedMachines,
          };
        });
    };

    const addDowntime = async (data: Omit<Downtime, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => {
      if (!hasPermission('manage_downtime')) return;
      const currentUser = state.currentUser;
      if (!currentUser) throw new Error("User not logged in");
      const newDowntimeData = {
        ...data,
        openDate: new Date().toLocaleString('tr-TR'),
        reporter: currentUser.name,
        status: 'Açık' as 'Açık',
        closeDate: null,
      };
      const newDowntime = await addItem<Downtime>('downtimes', newDowntimeData);
      setState(prev => ({
        ...prev,
        downtimes: [newDowntime, ...prev.downtimes].sort((a,b) => parseTurkishDate(b.openDate).getTime() - parseTurkishDate(a.openDate).getTime()),
      }));
    };

    const updateDowntimeStatus = async (id: string, status: 'Açık' | 'Kapalı') => {
      if (!hasPermission('manage_downtime')) return;
      const updates = { status, closeDate: status === 'Kapalı' ? new Date().toLocaleString('tr-TR') : null };
      await updateItem('downtimes', id, updates);
      setState(prev => ({
          ...prev,
          downtimes: prev.downtimes.map(d => d.id === id ? { ...d, ...updates } : d),
      }));
    };
  
    const deleteDowntime = async (downtimeId: string) => {
        if (!hasPermission('manage_downtime')) return;
        await deleteItem('downtimes', downtimeId);
        setState(prev => ({
          ...prev,
          downtimes: prev.downtimes.filter(d => d.id !== downtimeId),
        }));
    };
    
    const addWorkOrder = async (data: Omit<WorkOrder, 'id' | 'produced' | 'scrap' | 'status' | 'producedByDepartment' | 'scrapByDepartment'>) => {
      if (!hasPermission('manage_work_orders')) return;
      const newOrderData = {
        ...data,
        produced: 0,
        scrap: 0,
        status: 'Bekliyor' as 'Bekliyor',
        producedByDepartment: {},
        scrapByDepartment: {},
      };
      const newOrder = await addItem<WorkOrder>('workOrders', newOrderData);
      setState(prev => ({ ...prev, workOrders: [newOrder, ...prev.workOrders] }));
    };
  
    const updateWorkOrderStatus = async (orderId: string, status: WorkOrder['status']) => {
        if (!hasPermission('manage_work_orders') || !orderId) return;
        
        const updates: Partial<WorkOrder> = { status };
        
        await updateItem('workOrders', orderId, updates);
        setState(prev => ({ ...prev, workOrders: prev.workOrders.map(o => o.id === orderId ? { ...o, ...updates } as WorkOrder : o) }));
    };

    const deleteWorkOrder = async (orderId: string): Promise<{ success: boolean; error?: string }> => {
        if (!hasPermission('manage_work_orders')) return { success: false, error: "Yetkiniz yok." };
        const q = query(collection(db, 'productionEntries'), where('workOrderId', '==', orderId), limit(1));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
            return { success: false, error: "Bu iş emrine ait üretim verileri bulunduğu için silinemez." };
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
    };

    const processProductionData = (
      machine: Machine,
      metrics: Record<string, string | number>
    ) => {
      let producedToAdd = 0;
      let scrapToAdd = 0;

      for (const def of machine.metricDefinitions) {
        const value = Number(metrics[def.name]) || 0;
        if (def.role === 'primary' || def.role === 'secondary' || def.role === 'Toplam') {
          producedToAdd += value;
        } else if (def.role === 'scrap' || def.role === 'secondary_scrap') {
          scrapToAdd += value;
        }
      }
      return { producedToAdd, scrapToAdd };
    };
    
    const addProductionEntry = async (data: Omit<ProductionEntry, 'id' | 'timestamp' | 'queryTimestamp' | 'operator' | 'department' | 'hat' | 'category'>) => {
        const currentUser = state.currentUser;
        if (!currentUser) throw new Error("User not logged in");
        if (!hasPermission('enter_direct_production')) return;
        
        const machine = state.machines.find(m => m.name === data.machine);
        if (!machine) { console.error("Machine not found"); return; }
        const department = state.departments.find(d => d.name === machine.department);
        if (!department) { console.error("Department not found"); return; }
        const hat = state.hats.find(h => h.name === department.hat);
        if (!hat) { console.error("Hat not found"); return; }

        const now = new Date();
        const finalEntryData: Omit<ProductionEntry, 'id'> = {
            ...data,
            timestamp: now.toLocaleString('tr-TR'),
            queryTimestamp: now.toISOString(),
            operator: currentUser.name,
            department: department.name,
            hat: hat.name,
            category: hat.category,
        };

        const batch = writeBatch(db);
        const newEntryRef = doc(collection(db, 'productionEntries'));
        batch.set(newEntryRef, finalEntryData);

        const workOrderToUpdate = state.workOrders.find(o => o.id === data.workOrderId);
        if (workOrderToUpdate) {
            const { producedToAdd, scrapToAdd } = processProductionData(machine, data.metrics);

            if (producedToAdd > 0 || scrapToAdd > 0) {
              const departmentName = department.name;
              const newProduced = workOrderToUpdate.produced + producedToAdd;
              const newScrap = workOrderToUpdate.scrap + scrapToAdd;

              const newProducedByDept = {
                  ...(workOrderToUpdate.producedByDepartment || {}),
                  [departmentName]: (workOrderToUpdate.producedByDepartment?.[departmentName] || 0) + producedToAdd,
              };
              const newScrapByDept = {
                  ...(workOrderToUpdate.scrapByDepartment || {}),
                  [departmentName]: (workOrderToUpdate.scrapByDepartment?.[departmentName] || 0) + scrapToAdd,
              };
              
              const deptsInHat = state.departments.filter(d => d.hat === workOrderToUpdate.hat).length;
              const totalTarget = workOrderToUpdate.target * (deptsInHat > 0 ? deptsInHat : 1);
              
              let newStatus = workOrderToUpdate.status;
              if (newStatus === 'Bekliyor') newStatus = 'Devam Ediyor';
              if (newStatus !== 'Tamamlandı' && totalTarget > 0 && newProduced >= totalTarget) {
                  newStatus = 'Tamamlandı';
              }

              const workOrderUpdates = {
                  produced: newProduced,
                  scrap: newScrap,
                  status: newStatus,
                  producedByDepartment: newProducedByDept,
                  scrapByDepartment: newScrapByDept,
              };
              
              const workOrderRef = doc(db, 'workOrders', workOrderToUpdate.id);
              batch.update(workOrderRef, workOrderUpdates);

              setState(prev => ({
                  ...prev,
                  workOrders: prev.workOrders.map(order => 
                      order.id === workOrderToUpdate.id ? { ...order, ...workOrderUpdates } : order
                  )
              }));
            }
        }
        await batch.commit();
        await fetchRecentProductionEntries();
    };
  
    const updateProductionEntry = async (entryId: string, updatedData: Partial<Omit<ProductionEntry, 'id' | 'operator'>>) => {
        if (!hasPermission('manage_work_orders')) return;
        let entryToUpdate = state.productionEntries.find(e => e.id === entryId);
        if (!entryToUpdate) {
          const docSnap = await getDoc(doc(db, "productionEntries", entryId));
          if (!docSnap.exists()) return;
          entryToUpdate = { id: docSnap.id, ...docSnap.data() } as ProductionEntry;
        }
    
        const machine = state.machines.find(m => m.name === entryToUpdate!.machine);
        if (!machine) {
          console.error("Cannot update entry, machine not found.");
          return;
        }
        
        const { producedToAdd: oldProduced, scrapToAdd: oldScrap } = processProductionData(machine, entryToUpdate.metrics);
        const { producedToAdd: newProduced, scrapToAdd: newScrap } = processProductionData(machine, updatedData.metrics || {});
        
        const producedDiff = newProduced - oldProduced;
        const scrapDiff = newScrap - oldScrap;
  
        const finalUpdates: Partial<ProductionEntry> = { ...updatedData };
        if(updatedData.timestamp && updatedData.timestamp !== entryToUpdate.timestamp) {
            finalUpdates.queryTimestamp = parseTurkishDate(updatedData.timestamp).toISOString();
        }

        const batch = writeBatch(db);
        const entryRef = doc(db, "productionEntries", entryId);
        batch.update(entryRef, finalUpdates as any);
    
        let updatedWorkOrderInState: WorkOrder | null = null;
    
        if ((producedDiff !== 0 || scrapDiff !== 0) && entryToUpdate.workOrderId) {
            const workOrderToUpdate = state.workOrders.find(o => o.id === entryToUpdate!.workOrderId);

            if (workOrderToUpdate) {
                const departmentName = entryToUpdate.department;
                const workOrderRef = doc(db, "workOrders", workOrderToUpdate.id);
                const finalProduced = workOrderToUpdate.produced + producedDiff;
                const finalScrap = workOrderToUpdate.scrap + scrapDiff;

                const finalProducedByDept = {
                    ...(workOrderToUpdate.producedByDepartment || {}),
                    [departmentName]: (workOrderToUpdate.producedByDepartment?.[departmentName] || 0) + producedDiff,
                };
                const finalScrapByDept = {
                    ...(workOrderToUpdate.scrapByDepartment || {}),
                    [departmentName]: (workOrderToUpdate.scrapByDepartment?.[departmentName] || 0) + scrapDiff,
                };
    
                const deptsInHat = state.departments.filter(d => d.hat === workOrderToUpdate.hat).length;
                const totalTarget = workOrderToUpdate.target * (deptsInHat > 0 ? deptsInHat : 1);
                
                let newStatus = workOrderToUpdate.status;
                if (newStatus !== 'Tamamlandı' && totalTarget > 0 && finalProduced >= totalTarget) {
                    newStatus = 'Tamamlandı';
                } else if (newStatus === 'Tamamlandı' && finalProduced < totalTarget) {
                    newStatus = 'Devam Ediyor';
                }
    
                const workOrderUpdates = {
                    produced: finalProduced,
                    scrap: finalScrap,
                    status: newStatus,
                    producedByDepartment: finalProducedByDept,
                    scrapByDepartment: finalScrapByDept,
                };
                batch.update(workOrderRef, workOrderUpdates);
                updatedWorkOrderInState = { ...workOrderToUpdate, ...workOrderUpdates };
            }
        }
    
        await batch.commit();
        await fetchRecentProductionEntries();
        
        const finalUpdatedWorkOrder = updatedWorkOrderInState;
        if(finalUpdatedWorkOrder) {
          setState(prev => ({
            ...prev,
            workOrders: prev.workOrders.map(wo => wo.id === finalUpdatedWorkOrder!.id ? finalUpdatedWorkOrder : wo)
          }));
        }
    };

    const deleteProductionEntry = async (entryId: string) => {
      if (!hasPermission('manage_work_orders')) return;
      let entryToDelete = state.productionEntries.find(e => e.id === entryId);
        if (!entryToDelete) {
          const docSnap = await getDoc(doc(db, "productionEntries", entryId));
          if (!docSnap.exists()) return;
          entryToDelete = { id: docSnap.id, ...docSnap.data() } as ProductionEntry;
        }
  
      const machine = state.machines.find(m => m.name === entryToDelete!.machine);
      if (!machine) {
          await deleteItem('productionEntries', entryId);
          await fetchRecentProductionEntries();
          return;
      }

      const { producedToAdd: producedToSubtract, scrapToAdd: scrapToSubtract } = processProductionData(machine, entryToDelete.metrics);
  
      const batch = writeBatch(db);
      const entryRef = doc(db, "productionEntries", entryId);
      batch.delete(entryRef);
  
      let updatedWorkOrderInState: WorkOrder | null = null;
      
      if (entryToDelete.workOrderId && (producedToSubtract > 0 || scrapToSubtract > 0)) {
        const workOrderToUpdate = state.workOrders.find(o => o.id === entryToDelete!.workOrderId);

        if (workOrderToUpdate) {
            const departmentName = entryToDelete.department;
            const workOrderRef = doc(db, "workOrders", workOrderToUpdate.id);
            const newProduced = Math.max(0, workOrderToUpdate.produced - producedToSubtract);
            const newScrap = Math.max(0, workOrderToUpdate.scrap - scrapToSubtract);

            const newProducedByDept = {
                ...(workOrderToUpdate.producedByDepartment || {}),
                [departmentName]: Math.max(0, (workOrderToUpdate.producedByDepartment?.[departmentName] || 0) - producedToSubtract),
            };
            const newScrapByDept = {
                ...(workOrderToUpdate.scrapByDepartment || {}),
                [departmentName]: Math.max(0, (workOrderToUpdate.scrapByDepartment?.[departmentName] || 0) - scrapToSubtract),
            };
            
            const deptsInHat = state.departments.filter(d => d.hat === workOrderToUpdate.hat).length;
            const totalTarget = workOrderToUpdate.target * (deptsInHat > 0 ? deptsInHat : 1);
    
            let newStatus = workOrderToUpdate.status;
            if (newStatus === 'Tamamlandı' && newProduced < totalTarget) {
                newStatus = 'Devam Ediyor';
            }
    
            const workOrderUpdates = {
                produced: newProduced,
                scrap: newScrap,
                status: newStatus,
                producedByDepartment: newProducedByDept,
                scrapByDepartment: newScrapByDept,
            };
            batch.update(workOrderRef, workOrderUpdates);
            updatedWorkOrderInState = { ...workOrderToUpdate, ...workOrderUpdates };
        }
      }
  
      await batch.commit();
      
      const finalUpdatedWorkOrder = updatedWorkOrderInState;
      await fetchRecentProductionEntries();
      if(finalUpdatedWorkOrder) {
        setState(prev => ({
          ...prev,
          workOrders: prev.workOrders.map(wo => wo.id === finalUpdatedWorkOrder!.id ? finalUpdatedWorkOrder : wo)
        }));
      }
    };
  
    const addMachine = async (data: Omit<Machine, 'id' | 'status'>) => {
      if (!hasPermission('manage_machines')) return;
      const newMachineData = {
        name: data.name,
        department: data.department,
        metricDefinitions: data.metricDefinitions,
        hourlyCapacity: data.hourlyCapacity,
        status: 'Aktif' as const,
      };
      const newMachineFromDb = await addItem<Machine>('machines', newMachineData);
      
      const machineToAdd: Machine = {
        id: newMachineFromDb.id,
        ...newMachineData,
      };
  
      setState(prev => ({ ...prev, machines: [machineToAdd, ...prev.machines]}));
    };
    
    const updateMachine = async (machineId: string, updates: Partial<Omit<Machine, 'id' | 'name'>>) => {
      if (!hasPermission('manage_machines')) return;
      await updateItem('machines', machineId, updates);
      setState(prev => ({ ...prev, machines: prev.machines.map(m => m.id === machineId ? { ...m, ...updates } as Machine : m) }));
    };
  
    const deleteMachine = async (machineId: string): Promise<{ success: boolean; error?: string }> => {
        if (!hasPermission('manage_machines')) return { success: false, error: "Yetkiniz yok." };
        try {
            await deleteItem('machines', machineId);
            setState(prev => ({ ...prev, machines: prev.machines.filter(m => m.id !== machineId) }));
            return { success: true };
        } catch (error: any) {
            return { success: false, error: "Makine silinirken bir hata oluştu." };
        }
    };

    const copyMachine = async (originalMachineId: string, newMachineName: string): Promise<{ success: boolean; error?: string }> => {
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
            status: 'Aktif',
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
    };
  
    const addUser = async (data: Omit<User, 'id' | 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines'> & { password_DO_NOT_USE_IN_REAL_APP: string}) => {
      if (!hasPermission('manage_users')) return { success: false, error: "Yetkiniz yok." };
      const { email, password_DO_NOT_USE_IN_REAL_APP, name, role } = data;
      try {
          const emailTrimmed = email.trim();
          const userCredential = await createUserWithEmailAndPassword(auth, emailTrimmed, password_DO_NOT_USE_IN_REAL_APP);
          const newUserProfile: Omit<User, 'id'> = {
              name,
              email: emailTrimmed,
              role,
              avatar: "https://placehold.co/40x40.png",
              fallback: name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2),
              lastLogin: new Date().toLocaleString('tr-TR'),
              assignedMachines: [],
          };
          await createUserProfile(userCredential.user.uid, newUserProfile);
          
          const userToAdd: User = { id: userCredential.user.uid, ...newUserProfile };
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
    };
    
    const updateUser = async (uid: string, updatedData: { name: string; role: User['role'] }) => {
      if (!hasPermission('manage_users')) return;
      const updates: Partial<User> = {
        ...updatedData,
        fallback: updatedData.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2),
      };
  
      if (updatedData.role === 'Admin') {
          updates.assignedMachines = [];
      }
      
      await updateItem('users', uid, updates);
      setState(prev => ({
          ...prev,
          users: prev.users.map(u => u.id === uid ? { ...u, ...updates } as User : u),
          ...(prev.currentUser?.id === uid && { currentUser: { ...prev.currentUser, ...updates} as User })
      }));
    };
    
    const updatePassword = async (newPassword: string) => {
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
    };
  
    const updateUserMachineAuth = async (userId: string, assignedMachines: string[]) => {
        if (!hasPermission('manage_users')) return;
        await updateItem('users', userId, { assignedMachines });
        setState(prev => ({ ...prev, users: prev.users.map(u => u.id === userId ? { ...u, assignedMachines } : u) }));
    };

    const updateRolePermissions = async (roleId: string, permissions: Role['permissions']) => {
      if (!hasPermission('manage_roles') || roleId === 'Admin') return;
      await updateItem('roles', roleId, { permissions });
      setState(prev => ({
        ...prev,
        roles: prev.roles.map(r => r.id === roleId ? { ...r, permissions } : r)
      }));
    };
    
    const addCategory = async (data: Omit<Category, 'id'>) => {
      if (!hasPermission('manage_hierarchy')) return;
      const newCategory = await addItem<Category>('categories', data);
      setState(prev => ({ ...prev, categories: [...prev.categories, newCategory].sort((a, b) => a.name.localeCompare(b.name)) }));
    };
  
    const deleteCategory = async (categoryId: string) => {
        if (!hasPermission('manage_hierarchy')) return { success: false, error: "Yetkiniz yok." };
        const categoryToDelete = state.categories.find(c => c.id === categoryId);
        if (!categoryToDelete) return { success: false, error: "Kategori bulunamadı." };

        const hatsInCategory = state.hats.filter(h => h.category === categoryToDelete.name);
        if (hatsInCategory.length > 0) {
            const departmentsInHats = state.departments.filter(d => hatsInCategory.some(h => h.name === d.hat));
            if (departmentsInHats.length > 0) {
                const machinesInDepartments = state.machines.filter(m => departmentsInHats.some(d => d.name === m.department));
                if (machinesInDepartments.length > 0) {
                    return { success: false, error: "Bu kategoriye bağlı makineler bulunduğu için silinemez." };
                }
            }
            // If we are here, it means there are hats but no departments under them.
            // We can proceed to delete the category and its empty hats.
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
    };

    const addHat = async (data: Omit<Hat, 'id'>) => {
      if (!hasPermission('manage_hierarchy')) return;
      const newHat = await addItem<Hat>('hats', data);
      setState(prev => ({ ...prev, hats: [...prev.hats, newHat].sort((a,b) => a.name.localeCompare(b.name)) }));
    };
  
    const deleteHat = async (hatId: string) => {
        if (!hasPermission('manage_hierarchy')) return { success: false, error: "Yetkiniz yok." };
        const hatToDelete = state.hats.find(h => h.id === hatId);
        if (hatToDelete) {
            const deptsInHat = state.departments.filter(d => d.hat === hatToDelete.name);
            if (deptsInHat.length > 0) {
                const machinesInDepts = state.machines.filter(m => deptsInHat.some(d => d.name === m.department));
                if (machinesInDepts.length > 0) {
                    return { success: false, error: "Bu hatta bağlı makineler bulunduğu için silinemez." };
                }
            }
             const batch = writeBatch(db);
             batch.delete(doc(db, 'hats', hatId));
             deptsInHat.forEach(dept => batch.delete(doc(db, 'departments', dept.id)));
             await batch.commit();

             setState(prev => ({
                ...prev,
                hats: prev.hats.filter(h => h.id !== hatId),
                departments: prev.departments.filter(d => d.hat !== hatToDelete.name)
             }));
             return { success: true };
        }
        return { success: false, error: "Hat bulunamadı." };
    };
  
    const addDepartment = async (data: Omit<Department, 'id'>) => {
      if (!hasPermission('manage_hierarchy')) return;
      const newDepartment = await addItem<Department>('departments', data);
      setState(prev => ({ ...prev, departments: [...prev.departments, newDepartment].sort((a,b) => a.name.localeCompare(b.name)) }));
    };
  
    const deleteDepartment = async (departmentId: string) => {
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
    };
    
    const addAnnouncement = async (text: string) => {
      if (!hasPermission('manage_announcements')) return;
      const currentUser = state.currentUser;
      if (!currentUser) throw new Error("User not logged in");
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
    };
  
    const deleteAnnouncement = async (announcementId: string) => {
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
    };
    
    const listenForMessages = (conversationId: string) => {
      if (messageListenersRef.current[conversationId]) {
        return;
      }
      const messagesRef = collection(db, `conversations/${conversationId}/messages`);
      const q = query(messagesRef, orderBy("timestamp", "asc"));
      
      const unsubscribe = onSnapshot(q, (querySnapshot) => {
        const loadedMessages = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Message));
        setState(prev => ({
          ...prev,
          messages: { ...prev.messages, [conversationId]: loadedMessages }
        }));
      }, (error) => {
        console.error(`Error listening to conversation ${conversationId}:`, error);
      });
      
      messageListenersRef.current[conversationId] = unsubscribe;
    };
    
    const cleanupListener = (conversationId: string) => {
        if (messageListenersRef.current[conversationId]) {
          messageListenersRef.current[conversationId]();
          delete messageListenersRef.current[conversationId];
        }
    };
  
    const sendMessage = async (receiverEmail: string, text: string) => {
      if (!hasPermission('send_messages')) return;
      const currentUser = state.currentUser;
      if (!currentUser) return;
      const conversationId = getConversationId(currentUser.email, receiverEmail);
      const newMessageData = {
          senderEmail: currentUser.email,
          text,
          timestamp: new Date().toISOString(),
      };
      await addItem( `conversations/${conversationId}/messages`, newMessageData);
    };
    
    const markAnnouncementsAsRead = async () => {
      const currentUser = state.currentUser;
      if (!currentUser || !currentUser.id) return;
      const newTimestamp = new Date().toISOString();
      await updateItem('users', currentUser.id, { lastReadAnnouncementsTimestamp: newTimestamp });
      setState(prev => ({
        ...prev,
        currentUser: prev.currentUser ? { ...prev.currentUser, lastReadAnnouncementsTimestamp: newTimestamp } : null,
        unreadAnnouncementsCount: 0
      }));
    };
  
    const markConversationAsRead = async (conversationId: string) => {
      const currentUser = state.currentUser;
      if (!currentUser || !currentUser.id) return;
  
      const newTimestamp = new Date().toISOString();
      
      const updatedLastReadMessages = {
        ...(currentUser.lastReadMessages || {}),
        [conversationId]: newTimestamp,
      };
      
      await updateItem('users', currentUser.id, { lastReadMessages: updatedLastReadMessages });
      setState(prev => ({
        ...prev,
        currentUser: prev.currentUser ? { ...prev.currentUser, lastReadMessages: updatedLastReadMessages } : null,
      }));
    };
    
    const addShipment = async (data: Omit<Shipment, 'id' | 'operatorName' | 'operatorEmail' | 'submissionTimestamp' | 'status' | 'qcTechnicianName' | 'qcTechnicianEmail' | 'qcTimestamp' | 'qcNotes' | 'capsuleFactoryApproverName' | 'capsuleFactoryApproverEmail' | 'capsuleFactoryApprovalTimestamp'>) => {
      if (!hasPermission('create_shipments')) return;
      const currentUser = state.currentUser;
      if (!currentUser) throw new Error("User not logged in");
      const newShipmentData = {
        ...data,
        operatorName: currentUser.name,
        operatorEmail: currentUser.email,
        submissionTimestamp: new Date().toISOString(),
        status: 'Onay Bekliyor' as const,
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
    };
    
    const reviewShipment = async (shipmentId: string, decision: 'Onaylandı' | 'Reddedildi', notes: string) => {
        const currentUser = state.currentUser;
        if (!currentUser || !hasPermission('review_shipments')) return;
        const shipment = state.shipments.find(s => s.id === shipmentId);
        if (!shipment) return;

        let updates: Partial<Shipment> = {};
        const timestamp = new Date().toISOString();

        if (shipment.status === 'Onay Bekliyor') {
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
            } else { 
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
            return;
        }

        await updateItem('shipments', shipmentId, updates);
        setState(prev => ({
            ...prev,
            shipments: prev.shipments.map(s => s.id === shipmentId ? { ...s, ...updates } as Shipment : s)
        }));
    };

    const deleteShipment = async (shipmentId: string) => {
        if (!hasPermission('manage_users')) return; // Assuming only admins/managers can delete
        await deleteItem('shipments', shipmentId);
        setState(prev => ({
            ...prev,
            shipments: prev.shipments.filter(s => s.id !== shipmentId),
        }));
    };

    return {
      login,
      logout,
      hasPermission,
      fetchMachines,
      fetchMalfunctions,
      fetchDowntimes,
      fetchWorkOrders,
      fetchShipments,
      fetchUsers,
      fetchRoles,
      fetchDepartments,
      fetchHats,
      fetchCategories,
      fetchAnnouncements,
      fetchAndSetProductionEntries,
      fetchRecentProductionEntries,
      addMalfunction,
      updateMalfunction,
      updateMalfunctionStatus,
      deleteMalfunction,
      addDowntime,
      updateDowntimeStatus,
      deleteDowntime,
      addWorkOrder,
      updateWorkOrderStatus,
      deleteWorkOrder,
      addProductionEntry,
      updateProductionEntry,
      deleteProductionEntry,
      addMachine,
      updateMachine,
      deleteMachine,
      copyMachine,
      addUser,
      updateUser,
      updatePassword,
      updateUserMachineAuth,
      updateRolePermissions,
      addCategory,
      deleteCategory,
      addHat,
      deleteHat,
      addDepartment,
      deleteDepartment,
      addAnnouncement,
      deleteAnnouncement,
      sendMessage,
      listenForMessages,
      cleanupListener,
      markAnnouncementsAsRead,
      markConversationAsRead,
      addShipment,
      reviewShipment,
      deleteShipment,
    };
  }, [state, calculateUnreadAnnouncements]);


  React.useEffect(() => {
    setState(prevState => ({
        ...prevState,
        unreadMessagesCount: calculateUnreadMessages(prevState.messages, prevState.currentUser, prevState.users)
    }));
  }, [state.messages, state.currentUser, state.users, calculateUnreadMessages]);

  React.useEffect(() => {
    return () => {
      Object.values(messageListenersRef.current).forEach(unsub => unsub());
      messageListenersRef.current = {};
    };
  }, [state.loggedInUserEmail]);

  const contextValue = React.useMemo(() => ({
      ...state,
      ...actions
  }), [state, actions]);

  return <StoreContext.Provider value={contextValue}>{children}</StoreContext.Provider>;
}
