'use client';

import * as React from 'react';
import {
  machineList,
  userList,
  initialMalfunctions as dataMalfunctions,
  initialWorkOrders as dataWorkOrders,
  initialProductionEntries as dataProductionEntries,
  type Malfunction as MalfunctionType,
  type WorkOrder as WorkOrderType,
  type ProductionEntry as ProductionEntryType,
  type User as UserType,
  type Message as MessageType,
} from '@/lib/data';
import {
  getItems,
  addItem,
  updateItem,
  deleteItem,
  getUserByEmail,
  getMessages,
  addMessage,
  initializeDefaultData,
} from '@/lib/firebase/firestore';


// Re-export types for use in components
export type Malfunction = MalfunctionType;
export type WorkOrder = WorkOrderType;
export type ProductionEntry = ProductionEntryType;
export type User = UserType;
export type Message = MessageType;

export type Machine = {
  id?: string;
  name: string;
  model: string;
  status: 'Aktif' | 'Bakımda';
  activity: string;
};

// Helper to get item from localStorage (for login state only)
const getStoredLogin = (): string | null => {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('loggedInUserEmail');
};

const setStoredLogin = (email: string | null) => {
  if (typeof window === 'undefined') return;
  if (email) {
    window.localStorage.setItem('loggedInUserEmail', email);
  } else {
    window.localStorage.removeItem('loggedInUserEmail');
  }
};

// Store context
type StoreState = {
  malfunctions: Malfunction[];
  workOrders: WorkOrder[];
  productionEntries: ProductionEntry[];
  machines: Machine[];
  users: User[];
  messages: Record<string, Message[]>;
  currentUser: User | null;
  loggedInUserEmail: string | null;
  isLoading: boolean;
};

type StoreActions = {
  login: (email: string, password_DO_NOT_USE_IN_REAL_APP: string) => Promise<boolean>;
  logout: () => void;
  addMalfunction: (newMalfunctionData: Omit<Malfunction, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => Promise<void>;
  updateMalfunctionStatus: (id: string, status: 'Açık' | 'Kapalı') => Promise<void>;
  addWorkOrder: (newOrderData: Omit<WorkOrder, 'id' | 'produced' | 'scrap' | 'status'>) => Promise<void>;
  updateWorkOrderStatus: (orderId: string, status: WorkOrder['status']) => Promise<void>;
  addProductionEntry: (newEntryData: Omit<ProductionEntry, 'id' | 'timestamp' | 'operator'> & { workOrderId?: string }) => Promise<void>;
  updateProductionEntry: (entryId: string, updatedData: { produced: number; scrap: number }) => Promise<void>;
  addMachine: (newMachineData: Omit<Machine, 'id' | 'activity' | 'status'>) => Promise<void>;
  deleteMachine: (machineId: string) => Promise<void>;
  addUser: (newUserData: Omit<User, 'id' | 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines'>) => Promise<boolean>;
  updateUser: (email: string, updatedData: { name: string; role: User['role'] }) => Promise<void>;
  updatePassword: (email: string, newPassword: string) => Promise<void>;
  updateUserMachineAuth: (userId: string, assignedMachines: string[]) => Promise<void>;
  deleteUser: (userId: string) => Promise<void>;
  sendMessage: (receiverEmail: string, text: string) => Promise<void>;
  fetchMessages: (conversationId: string) => Promise<void>;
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
  const [messages, setMessages] = React.useState<Record<string, Message[]>>({});
  const [loggedInUserEmail, setLoggedInUserEmail] = React.useState<string | null>(getStoredLogin());
  const [currentUser, setCurrentUser] = React.useState<User | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      try {
        // Initialize default data if collections are empty
        const initialMachineData = machineList.map((machineName, index) => ({
          name: machineName,
          model: `Model ${String.fromCharCode(65 + (index % 15))}`,
          status: "Aktif",
          activity: `${Math.floor(Math.random() * 24) + 1} saat önce`,
        }));
        await initializeDefaultData({
            users: userList,
            malfunctions: dataMalfunctions,
            workOrders: dataWorkOrders,
            productionEntries: dataProductionEntries,
            machines: initialMachineData as any,
        });

        const [
          loadedUsers,
          loadedMalfunctions,
          loadedWorkOrders,
          loadedProductionEntries,
          loadedMachines,
        ] = await Promise.all([
          getItems<User>('users'),
          getItems<Malfunction>('malfunctions'),
          getItems<WorkOrder>('workOrders'),
          getItems<ProductionEntry>('productionEntries'),
          getItems<Machine>('machines'),
        ]);

        setUsers(loadedUsers);
        setMalfunctions(loadedMalfunctions);
        setWorkOrders(loadedWorkOrders);
        setProductionEntries(loadedProductionEntries);
        setMachines(loadedMachines);

        if (loggedInUserEmail) {
            const user = loadedUsers.find(u => u.email === loggedInUserEmail);
            setCurrentUser(user || null);
        }
      } catch (error) {
        console.error("Failed to load initial data:", error);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, [loggedInUserEmail]);
  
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

  const getConversationId = (email1: string, email2: string) => {
    return [email1, email2].sort().join('--');
  };
  
  // ACTIONS
  const login = async (email: string, password_DO_NOT_USE_IN_REAL_APP: string): Promise<boolean> => {
    const user = await getUserByEmail(email);
    if (user && user.password_DO_NOT_USE_IN_REAL_APP === password_DO_NOT_USE_IN_REAL_APP) {
      setLoggedInUserEmail(email);
      setCurrentUser(user);
      setStoredLogin(email);
      return true;
    }
    return false;
  };

  const logout = () => {
    setLoggedInUserEmail(null);
    setCurrentUser(null);
    setStoredLogin(null);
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

  const updateMalfunctionStatus = async (id: string, status: 'Açık' | 'Kapalı') => {
    const updates = { status, closeDate: status === 'Kapalı' ? new Date().toLocaleString('tr-TR') : null };
    await updateItem('malfunctions', id, updates);
    setMalfunctions(prev => prev.map(m => m.id === id ? { ...m, ...updates } : m));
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

  const addProductionEntry = async (data: Omit<ProductionEntry, 'id' | 'timestamp' | 'operator'> & { workOrderId?: string }) => {
    if (!currentUser) throw new Error("User not logged in");
    const newEntryData = {
        machine: data.machine,
        produced: data.produced,
        scrap: data.scrap,
        workOrderId: data.workOrderId,
        timestamp: new Date().toLocaleString('tr-TR'),
        operator: currentUser.name,
    };
    const newEntry = await addItem<ProductionEntry>('productionEntries', newEntryData);
    setProductionEntries(prev => [newEntry, ...prev]);

    let orderToUpdateId = data.workOrderId;
    if (!orderToUpdateId) {
        const activeOrder = workOrders.find(o => o.machine === data.machine && (o.status === 'Devam Ediyor' || o.status === 'Bekliyor'));
        if (activeOrder) orderToUpdateId = activeOrder.id;
    }

    if (orderToUpdateId) {
        const order = workOrders.find(o => o.id === orderToUpdateId);
        if (order) {
            const newProduced = order.produced + data.produced;
            const newStatus = newProduced >= order.target ? 'Tamamlandı' : 'Devam Ediyor';
            const updates = {
                produced: Math.min(newProduced, order.target),
                scrap: order.scrap + data.scrap,
                status: newStatus as WorkOrder['status'],
            };
            await updateItem('workOrders', order.id, updates);
            setWorkOrders(prev => prev.map(o => o.id === order.id ? { ...o, ...updates } as WorkOrder : o));
        }
    }
  };

  const updateProductionEntry = async (entryId: string, updatedData: { produced: number; scrap: number }) => {
      await updateItem('productionEntries', entryId, updatedData);
      setProductionEntries(prev => prev.map(entry => entry.id === entryId ? { ...entry, ...updatedData } : entry));
  };

  const addMachine = async (data: Omit<Machine, 'id' | 'activity' | 'status'>) => {
    const newMachineData = {
      ...data,
      status: 'Aktif' as 'Aktif',
      activity: "Şimdi eklendi",
    };
    const newMachine = await addItem<Machine>('machines', newMachineData);
    setMachines(prev => [newMachine, ...prev]);
  };
  
  const deleteMachine = async (machineId: string) => {
      await deleteItem('machines', machineId);
      setMachines(prev => prev.filter(m => m.id !== machineId));
  };

  const addUser = async (data: Omit<User, 'id' | 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines'>): Promise<boolean> => {
    const existingUser = await getUserByEmail(data.email);
    if (existingUser) return false;

    const newUserPayload = {
        ...data,
        avatar: "https://placehold.co/40x40.png",
        fallback: data.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2),
        lastLogin: "Şimdi",
        assignedMachines: [],
    };
    const newUser = await addItem<User>('users', newUserPayload);
    setUsers(prev => [...prev, newUser]);
    return true;
  };
  
  const updateUser = async (email: string, updatedData: { name: string; role: User['role'] }) => {
    const user = users.find(u => u.email === email);
    if (!user || !user.id) return;

    const updates = {
      ...updatedData,
      fallback: updatedData.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2),
    };
    
    await updateItem('users', user.id, updates);
    setUsers(prev => prev.map(u => u.id === user.id ? { ...u, ...updates } : u));
  };
  
  const updatePassword = async (email: string, newPassword: string) => {
    const user = users.find(u => u.email === email);
    if (!user || !user.id) return;
    await updateItem('users', user.id, { password_DO_NOT_USE_IN_REAL_APP: newPassword });
    setUsers(prev => prev.map(u => u.id === user.id ? { ...u, password_DO_NOT_USE_IN_REAL_APP: newPassword } : u));
  };

  const updateUserMachineAuth = async (userId: string, assignedMachines: string[]) => {
      await updateItem('users', userId, { assignedMachines });
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, assignedMachines } : u));
  };

  const deleteUser = async (userId: string) => {
      await deleteItem('users', userId);
      setUsers(prev => prev.filter(u => u.id !== userId));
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

  const value = {
    malfunctions,
    workOrders,
    productionEntries,
    machines,
    users,
    messages,
    currentUser,
    loggedInUserEmail,
    isLoading,
    login,
    logout,
    addMalfunction,
    updateMalfunctionStatus,
    addWorkOrder,
    updateWorkOrderStatus,
    addProductionEntry,
    updateProductionEntry,
    addMachine,
    deleteMachine,
    addUser,
    updateUser,
    updatePassword,
    updateUserMachineAuth,
    deleteUser,
    sendMessage,
    fetchMessages,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
