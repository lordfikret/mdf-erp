'use client';

import * as React from 'react';
import {
  machineList,
  userList,
  initialMalfunctions as dataMalfunctions,
  initialWorkOrders as dataWorkOrders,
  initialProductionEntries as dataProductionEntries,
  initialMessages as dataMessages,
  type Malfunction as MalfunctionType,
  type WorkOrder as WorkOrderType,
  type ProductionEntry as ProductionEntryType,
  type User as UserType,
  type Message as MessageType,
} from '@/lib/data';

// Re-export types for use in components
export type Malfunction = MalfunctionType;
export type WorkOrder = WorkOrderType;
export type ProductionEntry = ProductionEntryType;
export type User = UserType;
export type Message = MessageType;

export type Machine = {
  name: string;
  model: string;
  status: 'Aktif' | 'Bakımda';
  activity: string;
};

// Helper to get item from localStorage
const getStoredItem = <T,>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') {
    return fallback;
  }
  try {
    const item = window.localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch (error) {
    console.warn(`Error reading localStorage key “${key}”:`, error);
    return fallback;
  }
};

// Helper to set item in localStorage
const setStoredItem = <T,>(key: string, value: T) => {
  if (typeof window === 'undefined') {
      return;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`Error setting localStorage key “${key}”:`, error);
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
  currentUser: User;
  loggedInUserEmail: string | null;
};

type StoreActions = {
  // Login Actions
  login: (email: string, password_DO_NOT_USE_IN_REAL_APP: string) => boolean;
  logout: () => void;

  // Malfunction Actions
  addMalfunction: (newMalfunctionData: Omit<Malfunction, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => void;
  updateMalfunctionStatus: (id: string, status: 'Açık' | 'Kapalı') => void;

  // WorkOrder Actions
  addWorkOrder: (newOrderData: Omit<WorkOrder, 'produced' | 'scrap' | 'status'>) => void;
  updateWorkOrderStatus: (orderId: string, status: WorkOrder['status']) => void;

  // ProductionEntry Actions
  addProductionEntry: (newEntryData: Omit<ProductionEntry, 'id' | 'timestamp' | 'operator'> & { workOrderId?: string }) => void;
  updateProductionEntry: (entryId: number, updatedData: { produced: number; scrap: number }) => void;
  
  // Machine Actions
  addMachine: (newMachineData: Omit<Machine, 'activity' | 'status'>) => void;
  deleteMachine: (machineName: string) => void;
  
  // User Actions
  addUser: (newUserData: Omit<User, 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines'>) => boolean;
  updateUserRole: (email: string, newRole: User['role']) => void;
  updateUserMachineAuth: (email: string, assignedMachines: string[]) => void;
  updateUser: (email: string, updatedData: { name: string; role: User['role'] }) => void;
  updatePassword: (email: string, newPassword: string) => void;
  deleteUser: (email: string) => void;

  // Message Actions
  sendMessage: (receiverEmail: string, text: string) => void;
};

const StoreContext = React.createContext<(StoreState & StoreActions) | null>(null);

export function useStore() {
  const context = React.useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
}

// The provider component
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [users, setUsers] = React.useState<User[]>(() => getStoredItem('users', userList));
  const [malfunctions, setMalfunctions] = React.useState<Malfunction[]>(() => getStoredItem('malfunctions', dataMalfunctions));
  const [workOrders, setWorkOrders] = React.useState<WorkOrder[]>(() => getStoredItem('workOrders', dataWorkOrders));
  const [productionEntries, setProductionEntries] = React.useState<ProductionEntry[]>(() => getStoredItem('productionEntries', dataProductionEntries));
  const [messages, setMessages] = React.useState<Record<string, Message[]>>(() => getStoredItem('messages', dataMessages));
  const [loggedInUserEmail, setLoggedInUserEmail] = React.useState<string | null>(() => getStoredItem('loggedInUserEmail', null));
  
  const getInitialMachineData = (): Machine[] => {
      const initialMalfunctions = getStoredItem('malfunctions', dataMalfunctions);
      const malfunctioningMachineNames = new Set(
          initialMalfunctions.filter(m => m.status === 'Açık').map(m => m.machine)
      );
      return machineList.map((machineName, index) => ({
          name: machineName,
          model: `Model ${String.fromCharCode(65 + (index % 15))}`,
          status: malfunctioningMachineNames.has(machineName) ? "Bakımda" : "Aktif",
          activity: `${Math.floor(Math.random() * 24) + 1} saat önce`,
      }));
  };
  
  const [machines, setMachines] = React.useState<Machine[]>(() => getStoredItem('machines', getInitialMachineData()));

  // Persist state to localStorage
  React.useEffect(() => { setStoredItem('users', users); }, [users]);
  React.useEffect(() => { setStoredItem('malfunctions', malfunctions); }, [malfunctions]);
  React.useEffect(() => { setStoredItem('workOrders', workOrders); }, [workOrders]);
  React.useEffect(() => { setStoredItem('productionEntries', productionEntries); }, [productionEntries]);
  React.useEffect(() => { setStoredItem('machines', machines); }, [machines]);
  React.useEffect(() => { setStoredItem('messages', messages); }, [messages]);
  React.useEffect(() => { setStoredItem('loggedInUserEmail', loggedInUserEmail); }, [loggedInUserEmail]);


  // Derive current user from loggedInUserEmail, fallback to the first user (admin)
  const currentUser = React.useMemo(() => {
      return users.find(u => u.email === loggedInUserEmail) || users[0];
  }, [users, loggedInUserEmail]);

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

  // --- ACTIONS ---
  
  // Login Actions
  const login = (email: string, password_DO_NOT_USE_IN_REAL_APP: string): boolean => {
      const user = users.find(u => u.email === email && u.password_DO_NOT_USE_IN_REAL_APP === password_DO_NOT_USE_IN_REAL_APP);
      if (user) {
          setLoggedInUserEmail(email);
          return true;
      }
      return false;
  };

  const logout = () => {
      setLoggedInUserEmail(null);
  };


  // Malfunction Actions
  const addMalfunction = (data: Omit<Malfunction, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => {
    const newMalfunction: Malfunction = {
      ...data,
      id: `ARZ-${String(malfunctions.length + 1).padStart(3, '0')}`,
      openDate: new Date().toLocaleString('tr-TR'),
      reporter: currentUser.name,
      status: 'Açık',
      closeDate: null,
    };
    setMalfunctions(prev => [newMalfunction, ...prev]);
  };

  const updateMalfunctionStatus = (id: string, status: 'Açık' | 'Kapalı') => {
    setMalfunctions(prev => prev.map(m => {
        if (m.id === id) {
            return { 
                ...m, 
                status, 
                closeDate: status === 'Kapalı' ? new Date().toLocaleString('tr-TR') : null 
            };
        }
        return m;
    }));
  };

  // WorkOrder Actions
  const addWorkOrder = (data: Omit<WorkOrder, 'produced' | 'scrap' | 'status'>) => {
    const newOrder: WorkOrder = {
      ...data,
      produced: 0,
      scrap: 0,
      status: 'Bekliyor',
    };
    setWorkOrders(prev => [newOrder, ...prev]);
  };
  
  const updateWorkOrderStatus = (orderId: string, status: WorkOrder['status']) => {
      setWorkOrders(prev => prev.map(order => {
        if (order.id === orderId) {
          const updatedOrder = {...order, status};
          if (status === 'Tamamlandı' && updatedOrder.produced < updatedOrder.target) {
            updatedOrder.produced = updatedOrder.target;
          }
           if (status === 'Devam Ediyor' && updatedOrder.produced >= updatedOrder.target) {
             // Don't reopen if it's already at target, just set it back slightly
             updatedOrder.produced = updatedOrder.target - 1;
           }
          return updatedOrder;
        }
        return order;
      }));
  };

  // ProductionEntry Actions
  const addProductionEntry = (data: Omit<ProductionEntry, 'id' | 'timestamp' | 'operator'> & { workOrderId?: string }) => {
    const newEntry: ProductionEntry = {
      machine: data.machine,
      produced: data.produced,
      scrap: data.scrap,
      id: Date.now(),
      timestamp: new Date().toLocaleString('tr-TR'),
      operator: currentUser.name,
    };
    setProductionEntries(prev => [newEntry, ...prev]);

    // Now, update the work order
    setWorkOrders(prevOrders => {
        let orderToUpdateId: string | undefined = data.workOrderId;

        // If no specific workOrderId is provided, find the first active one for the machine
        if (!orderToUpdateId) {
            const activeOrder = prevOrders.find(o => o.machine === data.machine && (o.status === 'Devam Ediyor' || o.status === 'Bekliyor'));
            if (activeOrder) {
                orderToUpdateId = activeOrder.id;
            }
        }

        if (orderToUpdateId) {
            return prevOrders.map(order => {
                if (order.id === orderToUpdateId) {
                    const newProduced = order.produced + data.produced;
                    const newScrap = order.scrap + data.scrap;
                    const newStatus = newProduced >= order.target ? 'Tamamlandı' : 'Devam Ediyor';
                    return { ...order, produced: Math.min(newProduced, order.target), scrap: newScrap, status: newStatus };
                }
                return order;
            });
        }
        
        return prevOrders;
    });
  };

  const updateProductionEntry = (entryId: number, updatedData: { produced: number; scrap: number }) => {
    setProductionEntries(prev => prev.map(entry =>
      entry.id === entryId ? { ...entry, produced: updatedData.produced, scrap: updatedData.scrap } : entry
    ));
  };

  // Machine Actions
  const addMachine = (data: Omit<Machine, 'activity' | 'status'>) => {
    const newMachine: Machine = {
      ...data,
      status: "Aktif",
      activity: "Şimdi eklendi",
    };
    setMachines(prev => [newMachine, ...prev]);
  };

  const deleteMachine = (machineName: string) => {
    setMachines(prev => prev.filter(m => m.name !== machineName));
  };

  // User Actions
  const addUser = (data: Omit<User, 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines'>) => {
     if (users.some(user => user.email === data.email)) {
        return false; // User already exists
     }
     const newUser: User = {
        ...data,
        avatar: "https://placehold.co/40x40.png",
        fallback: data.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2),
        lastLogin: "Şimdi",
        assignedMachines: [],
      };
      setUsers(prev => [...prev, newUser]);
      return true;
  };

  const updateUserRole = (email: string, newRole: User['role']) => {
    setUsers(users.map(user => user.email === email ? { ...user, role: newRole } : user));
  };
  
  const updateUserMachineAuth = (email: string, assignedMachines: string[]) => {
    setUsers(users.map(user => user.email === email ? { ...user, assignedMachines } : user));
  };

  const updateUser = (email: string, updatedData: { name: string; role: User['role'] }) => {
    setUsers(prev => prev.map(user => 
        user.email === email 
        ? { ...user, name: updatedData.name, role: updatedData.role, fallback: updatedData.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2) } 
        : user
    ));
  };
  
  const updatePassword = (email: string, newPassword: string) => {
    setUsers(prev => prev.map(user => 
        user.email === email 
        ? { ...user, password_DO_NOT_USE_IN_REAL_APP: newPassword } 
        : user
    ));
  };

  const deleteUser = (email: string) => {
    setUsers(prev => prev.filter(user => user.email !== email));
  };

  // Message Actions
  const sendMessage = (receiverEmail: string, text: string) => {
    if (!currentUser) return;
    const conversationId = getConversationId(currentUser.email, receiverEmail);
    const newMessage: Message = {
        id: Date.now().toString(),
        senderEmail: currentUser.email,
        text,
        timestamp: new Date().toISOString(),
    };

    setMessages(prev => {
        const existingConversation = prev[conversationId] || [];
        return {
            ...prev,
            [conversationId]: [...existingConversation, newMessage],
        };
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
    updateUserRole,
    updateUserMachineAuth,
    updateUser,
    updatePassword,
    deleteUser,
    sendMessage
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
