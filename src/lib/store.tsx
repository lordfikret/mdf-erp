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
} from '@/lib/data';

// Re-export types for use in components
export type Malfunction = MalfunctionType;
export type WorkOrder = WorkOrderType;
export type ProductionEntry = ProductionEntryType;
export type User = UserType;
export type Machine = {
  name: string;
  model: string;
  status: 'Aktif' | 'Bakımda';
  activity: string;
};


// Store context
type StoreState = {
  malfunctions: Malfunction[];
  workOrders: WorkOrder[];
  productionEntries: ProductionEntry[];
  machines: Machine[];
  users: User[];
  currentUser: User;
};

type StoreActions = {
  // Malfunction Actions
  addMalfunction: (newMalfunctionData: Omit<Malfunction, 'id' | 'openDate' | 'closeDate' | 'reporter' | 'status'>) => void;
  updateMalfunctionStatus: (id: string, status: 'Açık' | 'Kapalı') => void;

  // WorkOrder Actions
  addWorkOrder: (newOrderData: Omit<WorkOrder, 'produced' | 'scrap' | 'status'>) => void;
  updateWorkOrderCount: (orderId: string, producedToAdd: number, scrapToAdd: number) => void;
  updateWorkOrderStatus: (orderId: string, status: WorkOrder['status']) => void;

  // ProductionEntry Actions
  addProductionEntry: (newEntryData: Omit<ProductionEntry, 'id' | 'timestamp' | 'operator'>) => void;
  updateProductionEntry: (entryId: number, updatedData: { produced: number; scrap: number }) => void;
  
  // Machine Actions
  addMachine: (newMachineData: Omit<Machine, 'activity'>) => void;
  deleteMachine: (machineName: string) => void;
  
  // User Actions
  addUser: (newUserData: Omit<User, 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines'>) => void;
  updateUserRole: (email: string, newRole: User['role']) => void;
  updateUserMachineAuth: (email: string, assignedMachines: string[]) => void;
  updateUser: (email: string, updatedData: { name: string; role: User['role'] }) => void;
  deleteUser: (email: string) => void;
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
  const [users, setUsers] = React.useState<User[]>(userList);
  const [malfunctions, setMalfunctions] = React.useState<Malfunction[]>(dataMalfunctions);
  const [workOrders, setWorkOrders] = React.useState<WorkOrder[]>(dataWorkOrders);
  const [productionEntries, setProductionEntries] = React.useState<ProductionEntry[]>(dataProductionEntries);
  
  const getInitialMachineData = (malfunctions: Malfunction[]): Machine[] => {
      const malfunctioningMachineNames = new Set(
          malfunctions.filter(m => m.status === 'Açık').map(m => m.machine)
      );
      return machineList.map((machineName, index) => ({
          name: machineName,
          model: `Model ${String.fromCharCode(65 + (index % 15))}`,
          status: malfunctioningMachineNames.has(machineName) ? "Bakımda" : "Aktif",
          activity: `${Math.floor(Math.random() * 24) + 1} saat önce`,
      }));
  };
  
  const [machines, setMachines] = React.useState<Machine[]>(() => getInitialMachineData(malfunctions));

  // Simulating logged-in user
  const currentUser = users[0];

  // Recalculate machines when malfunctions change
  React.useEffect(() => {
    setMachines(getInitialMachineData(malfunctions));
  }, [malfunctions]);


  // --- ACTIONS ---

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

  const updateWorkOrderCount = (orderId: string, producedToAdd: number, scrapToAdd: number) => {
    setWorkOrders(prev => prev.map(order => {
      if (order.id === orderId) {
        const newProduced = order.produced + producedToAdd;
        const newScrap = order.scrap + scrapToAdd;
        const newStatus = newProduced >= order.target ? 'Tamamlandı' : (newProduced > 0 ? 'Devam Ediyor' : 'Bekliyor');
        return { ...order, produced: Math.min(newProduced, order.target), scrap: newScrap, status: newStatus };
      }
      return order;
    }));
  };
  
  const updateWorkOrderStatus = (orderId: string, status: WorkOrder['status']) => {
      setWorkOrders(prev => prev.map(order => {
        if (order.id === orderId) {
          const updatedOrder = {...order, status};
          if (status === 'Tamamlandı') {
            updatedOrder.produced = updatedOrder.target;
          }
           if (status === 'Devam Ediyor' && updatedOrder.produced >= updatedOrder.target) {
             // Don't reopen if it's already at target
           }
          return updatedOrder;
        }
        return order;
      }));
  };

  const updateWorkOrderCountByProduction = (machine: string, produced: number, scrap: number) => {
      setWorkOrders(prevOrders => {
        // Find the first "Devam Ediyor" work order for the machine
        const activeOrder = prevOrders.find(o => o.machine === machine && o.status === 'Devam Ediyor');
        if (activeOrder) {
          return prevOrders.map(order => {
            if (order.id === activeOrder.id) {
              const newProduced = order.produced + produced;
              const newScrap = order.scrap + scrap;
              const newStatus = newProduced >= order.target ? 'Tamamlandı' : 'Devam Ediyor';
              return { ...order, produced: Math.min(newProduced, order.target), scrap: newScrap, status: newStatus };
            }
            return order;
          });
        }
        return prevOrders; // Return previous state if no active order found
      });
  };

  // ProductionEntry Actions
  const addProductionEntry = (data: Omit<ProductionEntry, 'id' | 'timestamp' | 'operator'>) => {
    const newEntry: ProductionEntry = {
      ...data,
      id: Date.now(),
      timestamp: new Date().toLocaleString('tr-TR'),
      operator: currentUser.name,
    };
    setProductionEntries(prev => [newEntry, ...prev]);
    
    // THIS IS THE KEY FIX: Update work orders based on production entry
    updateWorkOrderCountByProduction(data.machine, data.produced, data.scrap);
  };

  const updateProductionEntry = (entryId: number, updatedData: { produced: number; scrap: number }) => {
    // Note: This does not reverse-calculate work order changes. That would be complex.
    // We just update the entry itself.
    setProductionEntries(prev => prev.map(entry =>
      entry.id === entryId ? { ...entry, produced: updatedData.produced, scrap: updatedData.scrap } : entry
    ));
  };

  // Machine Actions
  const addMachine = (data: Omit<Machine, 'activity'>) => {
    const newMachine: Machine = {
      ...data,
      activity: "Şimdi eklendi",
    };
    setMachines(prev => [newMachine, ...prev]);
    // Note: This doesn't add to the master `machineList`, so it's temporary.
  };

  const deleteMachine = (machineName: string) => {
    setMachines(prev => prev.filter(m => m.name !== machineName));
  };

  // User Actions
  const addUser = (data: Omit<User, 'avatar' | 'fallback' | 'lastLogin' | 'assignedMachines'>) => {
     const newUser: User = {
        ...data,
        avatar: "https://placehold.co/40x40.png",
        fallback: data.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2),
        lastLogin: "Şimdi",
        assignedMachines: [],
      };
      setUsers(prev => [...prev, newUser]);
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

  const deleteUser = (email: string) => {
    setUsers(prev => prev.filter(user => user.email !== email));
  };


  const value = {
    malfunctions,
    workOrders,
    productionEntries,
    machines,
    users,
    currentUser,
    addMalfunction,
    updateMalfunctionStatus,
    addWorkOrder,
    updateWorkOrderCount,
    updateWorkOrderStatus,
    addProductionEntry,
    updateProductionEntry,
    addMachine,
    deleteMachine,
    addUser,
    updateUserRole,
    updateUserMachineAuth,
    updateUser,
    deleteUser
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
