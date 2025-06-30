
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
  type Category as CategoryType,
  type Announcement as AnnouncementType,
  type RolePermission as RolePermissionType,
  type PermissionSet as PermissionSetType,
  type PermissionKey as PermissionKeyType,
  ALL_PERMISSIONS,
} from '@/lib/data';
import {
  getItems,
  addItem,
  updateItem,
  deleteItem,
  getUserProfile,
  createUserProfile,
  getMessages,
  addMessage,
} from '@/lib/firebase/firestore';
import { auth, db } from './firebase/config';
import { collection, doc, getDoc, writeBatch, setDoc } from 'firebase/firestore';

// Re-export types for use in components
export type Malfunction = MalfunctionType;
export type WorkOrder = WorkOrderType;
export type ProductionEntry = ProductionEntryType;
export type User = UserType;
export type Message = MessageType;
export type Machine = MachineType;
export type Department = DepartmentType;
export type Category = CategoryType;
export type Announcement = AnnouncementType;
export type RolePermission = RolePermissionType;
export type PermissionSet = PermissionSetType;
export type PermissionKey = PermissionKeyType;


const ROLES: User['role'][] = ['Admin', 'Yönetici', 'Usta', 'Operatör'];

const DEFAULT_PERMISSIONS: Record<User['role'], PermissionSet> = {
    Admin: Object.keys(ALL_PERMISSIONS).reduce((acc, key) => ({ ...acc, [key]: true }), {}),
    Yönetici: {
        ...Object.keys(ALL_PERMISSIONS).reduce((acc, key) => ({ ...acc, [key]: true }), {}),
        manage_permissions: false, // Yöneticiler yetki yönetemez
    },
    Usta: {
        view_dashboard: true,
        view_machines: true,
        view_work_orders: true,
        view_uretim_girisi: true,
        view_maintenance: true,
        view_reports: true,
        view_messages: true,
        view_announcements: true,
        view_settings: true,
        view_permissions: true,
        manage_machines: true,
        manage_work_orders: true,
        manage_maintenance: true,
    },
    Operatör: {
        view_dashboard: true,
        view_machines: true,
        view_work_orders: true,
        view_uretim_girisi: true,
        view_maintenance: true,
        view_messages: true,
        view_announcements: true,
        view_settings: true,
        view_permissions: true,
    },
};

// Store context
type StoreState = {
  malfunctions: Malfunction[];
  workOrders: WorkOrder[];
  productionEntries: ProductionEntry[];
  machines: Machine[];
  users: User[];
  departments: Department[];
  categories: Category[];
  announcements: Announcement[];
  messages: Record<string, Message[]>;
  rolePermissions: RolePermission[];
  currentUser: User | null;
  currentUserPermissions: PermissionSet | null;
  loggedInUserEmail: string | null;
  isLoading: boolean;
};

type StoreActions = {
  login: (email: string, password_DO_NOT_USE_IN_REAL_APP: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  addMalfunction: (newMalfunctionData: Omit<Malfunction, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => Promise<void>;
  updateMalfunction: (id: string, updates: Partial<Omit<Malfunction, 'id' | 'reporter' | 'openDate' | 'closeDate' | 'status'>>) => Promise<void>;
  updateMalfunctionStatus: (id: string, status: 'Açık' | 'Kapalı') => Promise<void>;
  deleteMalfunction: (malfunctionId: string) => Promise<void>;
  addWorkOrder: (newOrderData: Omit<WorkOrder, 'id' | 'produced' | 'scrap' | 'status'>) => Promise<void>;
  updateWorkOrderStatus: (orderId: string, status: WorkOrder['status']) => Promise<void>;
  addProductionEntry: (newEntryData: Omit<ProductionEntry, 'id' | 'timestamp' | 'operator'>) => Promise<void>;
  updateProductionEntry: (entryId: string, updatedData: Partial<Omit<ProductionEntry, 'id' | 'operator'>>) => Promise<void>;
  addMachine: (newMachineData: Omit<Machine, 'id' | 'activity' | 'status'>) => Promise<void>;
  updateMachine: (machineId: string, updates: Partial<Omit<Machine, 'id'>>) => Promise<void>;
  deleteMachine: (machineId: string) => Promise<void>;
  addUser: (newUserData: Omit<User, 'id' | 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines'> & { password_DO_NOT_USE_IN_REAL_APP: string}) => Promise<{ success: boolean; error?: string }>;
  updateUser: (uid: string, updatedData: { name: string; role: User['role'] }) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
  updateUserMachineAuth: (userId: string, assignedMachines: string[]) => Promise<void>;
  addCategory: (newCategoryData: Omit<Category, 'id'>) => Promise<void>;
  deleteCategory: (category: CategoryType) => Promise<{ success: boolean; error?: string }>;
  addDepartment: (newDepartmentData: Omit<Department, 'id'>) => Promise<void>;
  updateDepartment: (departmentId: string, updates: Partial<Omit<Department, 'id'>>) => Promise<void>;
  deleteDepartment: (departmentId: string) => Promise<{ success: boolean; error?: string }>;
  addAnnouncement: (text: string) => Promise<void>;
  deleteAnnouncement: (announcementId: string) => Promise<void>;
  sendMessage: (receiverEmail: string, text: string) => Promise<void>;
  fetchMessages: (conversationId: string) => Promise<void>;
  updateRolePermissions: (role: User['role'], permissions: PermissionSet) => Promise<void>;
};

const StoreContext = React.createContext<(StoreState & StoreActions) | null>(null);

export function useStore() {
  const context = React.useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [malfunctions, setMalfunctions] = React.useState<Malfunction[]>([]);
  const [workOrders, setWorkOrders] = React.useState<WorkOrder[]>([]);
  const [productionEntries, setProductionEntries] = React.useState<ProductionEntry[]>([]);
  const [machines, setMachines] = React.useState<Machine[]>([]);
  const [users, setUsers] = React.useState<User[]>([]);
  const [departments, setDepartments] = React.useState<Department[]>([]);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [announcements, setAnnouncements] = React.useState<Announcement[]>([]);
  const [messages, setMessages] = React.useState<Record<string, Message[]>>({});
  const [rolePermissions, setRolePermissions] = React.useState<RolePermission[]>([]);
  const [currentUser, setCurrentUser] = React.useState<User | null>(null);
  const [currentUserPermissions, setCurrentUserPermissions] = React.useState<PermissionSet | null>(null);
  const [loggedInUserEmail, setLoggedInUserEmail] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (authUser) => {
      try {
        setIsLoading(true);
        if (authUser) {
          let userProfile = await getUserProfile(authUser.uid);
          
          if (!userProfile) {
              const allUsersInDb = await getItems<User>('users');
              const isFirstUserEver = allUsersInDb.length === 0;
              const email = authUser.email!;
              const nameParts = email.split('@')[0].split('.');
              const name = nameParts.map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
              
              const newUserProfileData: Omit<User, 'id'> = {
                  name: name,
                  email: email,
                  role: isFirstUserEver ? 'Admin' : 'Operatör',
                  avatar: "https://placehold.co/40x40.png",
                  fallback: name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2),
                  lastLogin: new Date().toISOString(),
                  assignedMachines: [],
              };
              
              await createUserProfile(authUser.uid, newUserProfileData);
              userProfile = await getUserProfile(authUser.uid);
          }
          
          setCurrentUser(userProfile);
          setLoggedInUserEmail(authUser.email);
          
          const [
            loadedMalfunctions,
            loadedWorkOrders,
            loadedProductionEntries,
            loadedMachines,
            loadedUsers,
            loadedDepartments,
            loadedCategories,
            loadedAnnouncements,
            loadedPermissions,
          ] = await Promise.all([
            getItems<Malfunction>('malfunctions'),
            getItems<WorkOrder>('workOrders'),
            getItems<ProductionEntry>('productionEntries'),
            getItems<Machine>('machines'),
            getItems<User>('users'),
            getItems<Department>('departments'),
            getItems<Category>('categories'),
            getItems<Announcement>('announcements'),
            getItems<RolePermission>('rolePermissions'),
          ]);

          if (loadedPermissions.length === 0 && loadedUsers.length > 0) {
            console.log("Initializing default role permissions...");
            const batch = writeBatch(db);
            const defaultPermissionsToSave = ROLES.map(role => {
                const docRef = doc(db, 'rolePermissions', role);
                const permissions = DEFAULT_PERMISSIONS[role];
                const newPermDoc = { id: role, permissions };
                batch.set(docRef, newPermDoc);
                return newPermDoc;
            });
            await batch.commit();
            setRolePermissions(defaultPermissionsToSave);
          } else {
            setRolePermissions(loadedPermissions);
          }


          const sortedProductionEntries = loadedProductionEntries.sort((a, b) => {
              return b.timestamp.localeCompare(a.timestamp);
          });

          setMalfunctions(loadedMalfunctions.sort((a,b) => new Date(b.openDate).getTime() - new Date(a.openDate).getTime()));
          setWorkOrders(loadedWorkOrders);
          setProductionEntries(sortedProductionEntries);
          setMachines(loadedMachines);
          setUsers(loadedUsers);
          setDepartments(loadedDepartments.sort((a, b) => a.name.localeCompare(b.name)));
          setCategories(loadedCategories.sort((a, b) => a.name.localeCompare(b.name)));
          setAnnouncements(loadedAnnouncements.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()));

        } else {
          setCurrentUser(null);
          setLoggedInUserEmail(null);
          // Clear data on logout
          setMalfunctions([]);
          setWorkOrders([]);
          setProductionEntries([]);
          setMachines([]);
          setUsers([]);
          setDepartments([]);
          setCategories([]);
          setAnnouncements([]);
          setRolePermissions([]);
        }
      } catch (error) {
        console.error("Critical error during initial data load:", error);
        // Reset to a clean, logged-out state on any critical failure
        setCurrentUser(null);
        setLoggedInUserEmail(null);
        setMalfunctions([]);
        setWorkOrders([]);
        setProductionEntries([]);
        setMachines([]);
        setUsers([]);
        setDepartments([]);
        setCategories([]);
        setAnnouncements([]);
        setRolePermissions([]);
      } finally {
        setIsLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);
  
    // Recalculate machine status when malfunctions change
  React.useEffect(() => {
    const malfunctioningMachineNames = new Set(
        malfunctions.filter(m => m.status === 'Açık').map(m => m.machine)
    );
    setMachines(prevMachines => prevMachines.map(m => ({
        ...m,
        status: malfunctioningMachineNames.has(m.name) ? "Bakımda" : "Aktif",
    })));
  }, [malfunctions]);

  // Set current user's permissions when user or roles change
  React.useEffect(() => {
      if (currentUser && rolePermissions.length > 0) {
          const permissions = rolePermissions.find(p => p.id === currentUser.role);
          setCurrentUserPermissions(permissions ? permissions.permissions : null);
      } else {
          setCurrentUserPermissions(null);
      }
  }, [currentUser, rolePermissions]);

  const getConversationId = (email1: string, email2:string) => {
    return [email1, email2].sort().join('--');
  };
  
  // ACTIONS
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
  
  const addMalfunction = async (data: Omit<Malfunction, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => {
    if (!currentUser) throw new Error("User not logged in");
    const newMalfunctionData = {
      ...data,
      openDate: new Date().toLocaleString('tr-TR'),
      reporter: currentUser.name,
      status: 'Açık' as 'Açık',
      closeDate: null,
    };
    const newMalfunction = await addItem<Malfunction>('malfunctions', newMalfunctionData);
    setMalfunctions(prev => [newMalfunction, ...prev]);
  };

  const updateMalfunction = async (id: string, updates: Partial<Omit<Malfunction, 'id' | 'reporter' | 'openDate' | 'closeDate' | 'status'>>) => {
    await updateItem('malfunctions', id, updates);
    setMalfunctions(prev => prev.map(m => m.id === id ? { ...m, ...updates } as Malfunction : m));
  };

  const updateMalfunctionStatus = async (id: string, status: 'Açık' | 'Kapalı') => {
    const updates = { status, closeDate: status === 'Kapalı' ? new Date().toLocaleString('tr-TR') : null };
    await updateItem('malfunctions', id, updates);
    setMalfunctions(prev => prev.map(m => m.id === id ? { ...m, ...updates } : m));
  };

  const deleteMalfunction = async (malfunctionId: string) => {
      await deleteItem('malfunctions', malfunctionId);
      setMalfunctions(prev => prev.filter(m => m.id !== malfunctionId));
  };
  
  const addWorkOrder = async (data: Omit<WorkOrder, 'id' | 'produced' | 'scrap' | 'status'>) => {
    const newOrderData = {
      ...data,
      produced: 0,
      scrap: 0,
      status: 'Bekliyor' as 'Bekliyor',
    };
    const newOrder = await addItem<WorkOrder>('workOrders', newOrderData);
    setWorkOrders(prev => [newOrder, ...prev]);
  };

  const updateWorkOrderStatus = async (orderId: string, status: WorkOrder['status']) => {
      const order = workOrders.find(o => o.id === orderId);
      if (!order) return;
      
      const updates: Partial<WorkOrder> = { status };
      if (status === 'Tamamlandı' && order.produced < order.target) {
        updates.produced = order.target;
      }
      if (status === 'Devam Ediyor' && order.produced >= order.target) {
        updates.produced = order.target > 0 ? order.target - 1 : 0;
      }
      
      await updateItem('workOrders', orderId, updates);
      setWorkOrders(prev => prev.map(o => o.id === orderId ? { ...o, ...updates } as WorkOrder : o));
  };
  
 const addProductionEntry = async (data: Omit<ProductionEntry, 'id' | 'timestamp' | 'operator'>) => {
    if (!currentUser) throw new Error("User not logged in");
    
    // This function will now find the relevant work order and update it atomically.
    setWorkOrders(currentWorkOrders => {
        // Find the machine to identify the department
        const machine = machines.find(m => m.name === data.machine);
        if (!machine) {
            console.error("Machine not found for production entry:", data.machine);
            return currentWorkOrders; // Return original state if machine not found
        }
        
        // Find the active work order for the machine's department
        const activeWorkOrder = [...currentWorkOrders]
            .filter(o => o.department === machine.department && (o.status === 'Devam Ediyor' || o.status === 'Bekliyor'))
            .sort((a, b) => a.status === 'Devam Ediyor' ? -1 : 1) // Prioritize 'Devam Ediyor'
            [0];

        // Create the final production entry object with timestamp, operator, and optional workOrderId
        const finalEntryData = {
            ...data,
            timestamp: new Date().toLocaleString('tr-TR'),
            operator: currentUser.name,
            workOrderId: activeWorkOrder?.id,
        };

        // If a relevant work order is found, update it
        if (activeWorkOrder) {
            const newProduced = activeWorkOrder.produced + data.produced;
            const newScrap = activeWorkOrder.scrap + data.scrap;
            
            let newStatus = activeWorkOrder.status;
            // If order was pending, start it
            if (newStatus === 'Bekliyor' && (data.produced > 0 || data.scrap > 0)) {
                newStatus = 'Devam Ediyor';
            }
            // If target is met, complete it
            if (newStatus !== 'Tamamlandı' && activeWorkOrder.target > 0 && newProduced >= activeWorkOrder.target) {
                newStatus = 'Tamamlandı';
            }

            const workOrderUpdates = {
                produced: newProduced,
                scrap: newScrap,
                status: newStatus,
            };

            // Use a batch write for atomicity
            const batch = writeBatch(db);

            // 1. Update the work order
            const workOrderRef = doc(db, "workOrders", activeWorkOrder.id);
            batch.update(workOrderRef, workOrderUpdates);
            
            // 2. Create the new production entry
            const newEntryRef = doc(collection(db, "productionEntries"));
            batch.set(newEntryRef, finalEntryData);
            
            // Commit the batch
            batch.commit().then(() => {
                // Update local state after successful commit
                const newEntryForState: ProductionEntry = { ...finalEntryData, id: newEntryRef.id };
                setProductionEntries(prev => [newEntryForState, ...prev].sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
            });

            // Return the optimistic new state for work orders
            return currentWorkOrders.map(order => 
                order.id === activeWorkOrder.id ? { ...order, ...workOrderUpdates } : order
            );

        } else {
            // If no work order, just add the production entry
            addItem<ProductionEntry>('productionEntries', finalEntryData).then(newEntry => {
                setProductionEntries(prev => [newEntry, ...prev].sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
            });
            // No change to work orders state
            return currentWorkOrders;
        }
    });
};


  const updateProductionEntry = async (entryId: string, updatedData: Partial<Omit<ProductionEntry, 'id' | 'operator'>>) => {
      const entryToUpdate = productionEntries.find(e => e.id === entryId);
      if (!entryToUpdate) return;
      
      const producedDiff = (updatedData.produced ?? entryToUpdate.produced) - entryToUpdate.produced;
      const scrapDiff = (updatedData.scrap ?? entryToUpdate.scrap) - entryToUpdate.scrap;
      
      const batch = writeBatch(db);
      const entryRef = doc(db, "productionEntries", entryId);
      batch.update(entryRef, updatedData);

      if (entryToUpdate.workOrderId) {
        const workOrderRef = doc(db, "workOrders", entryToUpdate.workOrderId);
        const workOrderSnap = await getDoc(workOrderRef);
        if (workOrderSnap.exists()) {
            const workOrder = workOrderSnap.data() as WorkOrder;
            const newProduced = (workOrder.produced || 0) + producedDiff;
            const newScrap = (workOrder.scrap || 0) + scrapDiff;

            let newStatus = workOrder.status;
            if (workOrder.target > 0 && newProduced >= workOrder.target) {
                newStatus = 'Tamamlandı';
            } else if (workOrder.status === 'Tamamlandı' && newProduced < workOrder.target) {
                newStatus = 'Devam Ediyor';
            }

            const workOrderUpdates = {
                produced: newProduced,
                scrap: newScrap,
                status: newStatus
            };
            batch.update(workOrderRef, workOrderUpdates);

            setWorkOrders(prev => {
                const newWorkOrdersState = prev.map(wo => wo.id === entryToUpdate.workOrderId ? { ...wo, ...workOrderUpdates } as WorkOrder : wo);
                return newWorkOrdersState;
            });
        }
      }

      await batch.commit();
      
      setProductionEntries(prev => prev.map(entry => entry.id === entryId ? { ...entry, ...updatedData } : entry)
        .sort((a,b) => b.timestamp.localeCompare(a.timestamp))
      );
  };

  const addMachine = async (data: Omit<Machine, 'id' | 'activity' | 'status'>) => {
    const newMachineData = {
      name: data.name,
      department: data.department,
      status: 'Aktif' as const,
      activity: 'Şimdi eklendi',
    };
    const newMachineFromDb = await addItem<Machine>('machines', newMachineData);
    
    const machineToAdd: Machine = {
      id: newMachineFromDb.id,
      ...newMachineData,
    };

    setMachines(prev => [machineToAdd, ...prev]);
  };
  
  const updateMachine = async (machineId: string, updates: Partial<Omit<Machine, 'id'>>) => {
    await updateItem('machines', machineId, updates);
    setMachines(prev => prev.map(m => m.id === machineId ? { ...m, ...updates } as Machine : m));
  };

  const deleteMachine = async (machineId: string) => {
      await deleteItem('machines', machineId);
      setMachines(prev => prev.filter(m => m.id !== machineId));
  };

  const addUser = async (data: Omit<User, 'id' | 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines'> & { password_DO_NOT_USE_IN_REAL_APP: string}) => {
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
            lastLogin: new Date().toISOString(),
            assignedMachines: [],
        };
        await createUserProfile(userCredential.user.uid, newUserProfile);
        const allUsers = await getItems<User>('users');
        setUsers(allUsers);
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
    const updates: Partial<User> = {
      ...updatedData,
      fallback: updatedData.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2),
    };

    if (updatedData.role === 'Admin' || updatedData.role === 'Yönetici') {
        updates.assignedMachines = [];
    }
    
    await updateItem('users', uid, updates);
    setUsers(prev => prev.map(u => u.id === uid ? { ...u, ...updates } as User : u));
    if (currentUser?.id === uid) {
      setCurrentUser(prev => prev ? {...prev, ...updates} as User : null);
    }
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
      await updateItem('users', userId, { assignedMachines });
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, assignedMachines } : u));
  };
  
  const addCategory = async (data: Omit<Category, 'id'>) => {
    const newCategory = await addItem<Category>('categories', data);
    setCategories(prev => [...prev, newCategory].sort((a, b) => a.name.localeCompare(b.name)));
  };

  const deleteCategory = async (category: CategoryType) => {
    const categoryId = category.id;
    const deptsInCat = departments.filter(d => d.category === category.name);
    const machinesInCat = machines.filter(m => deptsInCat.some(d => d.name === m.department));

    if (machinesInCat.length > 0) {
        return { success: false, error: "Bu başlık altında makineler bulunduğu için silinemez. Lütfen önce makineleri silin veya başka bölümlere taşıyın." };
    }
    
    const batch = writeBatch(db);
    
    deptsInCat.forEach(dept => {
        const deptRef = doc(db, 'departments', dept.id);
        batch.delete(deptRef);
    });

    const catRef = doc(db, 'categories', categoryId);
    batch.delete(catRef);

    await batch.commit();

    setDepartments(prev => prev.filter(d => d.category !== category.name));
    setCategories(prev => prev.filter(c => c.id !== categoryId));
    
    return { success: true };
  };

  const addDepartment = async (data: Omit<Department, 'id'>) => {
    const newDepartment = await addItem<Department>('departments', data);
    setDepartments(prev => [...prev, newDepartment].sort((a,b) => a.name.localeCompare(b.name)));
  };

  const updateDepartment = async (departmentId: string, updates: Partial<Omit<Department, 'id'>>) => {
    await updateItem('departments', departmentId, updates);
    setDepartments(prev => prev.map(d => d.id === departmentId ? { ...d, ...updates } as Department : d).sort((a,b) => a.name.localeCompare(b.name)));
  };

  const deleteDepartment = async (departmentId: string): Promise<{ success: boolean; error?: string }> => {
    const departmentToDelete = departments.find(d => d.id === departmentId);
    if (departmentToDelete) {
        const machinesInDept = machines.filter(m => m.department === departmentToDelete.name);
        if (machinesInDept.length > 0) {
            return { success: false, error: "Bu bölüm silinemez çünkü içinde atanmış makineler var." };
        }
    }
    
    await deleteItem('departments', departmentId);
    setDepartments(prev => prev.filter(d => d.id !== departmentId));
    return { success: true };
  };
  
  const addAnnouncement = async (text: string) => {
    if (!currentUser) throw new Error("User not logged in");
    const newAnnouncementData = {
        text,
        authorName: currentUser.name,
        authorEmail: currentUser.email,
        authorRole: currentUser.role,
        timestamp: new Date().toISOString(),
    };
    const newAnnouncement = await addItem<Announcement>('announcements', newAnnouncementData);
    setAnnouncements(prev => [newAnnouncement, ...prev]);
  };

  const deleteAnnouncement = async (announcementId: string) => {
      await deleteItem('announcements', announcementId);
      setAnnouncements(prev => prev.filter(a => a.id !== announcementId));
  };

  const fetchMessages = async (conversationId: string) => {
    const loadedMessages = await getMessages(conversationId);
    setMessages(prev => ({
        ...prev,
        [conversationId]: loadedMessages
    }));
  };

  const sendMessage = async (receiverEmail: string, text: string) => {
    if (!currentUser) return;
    const conversationId = getConversationId(currentUser.email, receiverEmail);
    const newMessageData = {
        senderEmail: currentUser.email,
        text,
        timestamp: new Date().toISOString(),
    };
    const newMessage = await addMessage(conversationId, newMessageData);
    setMessages(prev => {
        const existing = prev[conversationId] || [];
        return { ...prev, [conversationId]: [...existing, newMessage] };
    });
  };

  const updateRolePermissions = async (role: User['role'], permissions: PermissionSet) => {
    const docRef = doc(db, "rolePermissions", role);
    await setDoc(docRef, { id: role, permissions });
    setRolePermissions(prev => prev.map(p => p.id === role ? { ...p, permissions } : p));
  };

  const value = {
    malfunctions,
    workOrders,
    productionEntries,
    machines,
    users,
    departments,
    categories,
    announcements,
    messages,
    rolePermissions,
    currentUser,
    currentUserPermissions,
    loggedInUserEmail,
    isLoading,
    login,
    logout,
    addMalfunction,
    updateMalfunction,
    updateMalfunctionStatus,
    deleteMalfunction,
    addWorkOrder,
    updateWorkOrderStatus,
    addProductionEntry,
    updateProductionEntry,
    addMachine,
    updateMachine,
    deleteMachine,
    addUser,
    updateUser,
    updatePassword,
    updateUserMachineAuth,
    addCategory,
    deleteCategory,
    addDepartment,
    updateDepartment,
    deleteDepartment,
    addAnnouncement,
    deleteAnnouncement,
    sendMessage,
    fetchMessages,
    updateRolePermissions,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
