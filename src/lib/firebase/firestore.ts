
import { db } from './config';
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, query, where, writeBatch, setDoc, getDoc } from 'firebase/firestore';
import type { User, Malfunction, ProductionEntry, WorkOrder, Role } from '@/lib/data';
import { allPermissions, permissionGroups } from '../permissions';

// Generic function to get all items from a collection
export async function getItems<T extends {id: string}>(collectionName: string): Promise<T[]> {
  try {
    const querySnapshot = await getDocs(collection(db, collectionName));
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as T));
  } catch (error) {
    console.error(`Error getting documents from ${collectionName}: `, error);
    return [];
  }
}

// Generic function to add an item to a collection
export async function addItem<T>(collectionName: string, item: Omit<T, 'id'>): Promise<T> {
  try {
    const docRef = await addDoc(collection(db, collectionName), item);
    return { id: docRef.id, ...item } as T;
  } catch (error) {
    console.error(`Error adding document to ${collectionName}: `, error);
    throw error;
  }
}

// Generic function to update an item in a collection
export async function updateItem<T>(collectionName: string, itemId: string, updates: Partial<T>): Promise<void> {
  try {
    const itemRef = doc(db, collectionName, itemId);
    await updateDoc(itemRef, updates as any);
  } catch (error) {
    console.error(`Error updating document in ${collectionName}: `, error);
    throw error;
  }
}

// Generic function to delete an item from a collection
export async function deleteItem(collectionName: string, itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, itemId));
  } catch (error) {
    console.error(`Error deleting document from ${collectionName}: `, error);
    throw error;
  }
}

// Specific function to get a user profile by UID
export async function getUserProfile(uid: string): Promise<User | null> {
    try {
        const userRef = doc(db, "users", uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
            return { id: userSnap.id, ...userSnap.data() } as User;
        }
        return null;
    } catch (error) {
        console.error("Error getting user profile: ", error);
        return null;
    }
}

// Specific function to create a user profile
export async function createUserProfile(uid: string, data: Omit<User, 'id'>): Promise<void> {
    try {
        const userRef = doc(db, "users", uid);
        await setDoc(userRef, data);
    } catch (error) {
        console.error("Error creating user profile: ", error);
        throw error;
    }
}

// Function to set up default roles if they don't exist
export async function setupDefaultRolesIfNeeded() {
    const managerPermissions = {
        view_dashboard: true,
        view_factory_view: true,
        view_machines: true,
        manage_hierarchy: true,
        manage_machines: true,
        view_work_orders: true,
        manage_work_orders: true,
        enter_direct_production: true,
        manage_production_entries: true,
        view_mold_logs: true,
        manage_mold_logs: true,
        view_shipments: true,
        create_shipments: true,
        review_shipments: true,
        view_maintenance: true,
        manage_malfunctions: true,
        view_downtime: true,
        manage_downtime: true,
        export_reports: true,
        view_detailed_reports: true,
        view_announcements: true,
        manage_announcements: true,
        view_permissions: true,
        manage_users: true,
        manage_roles: true,
        view_settings: true,
    };

    const defaultRoles: Role[] = [
      {
        id: 'Admin',
        permissions: allPermissions.reduce((acc, p) => ({ ...acc, [p.id]: true }), {})
      },
      {
        id: 'CEO',
        permissions: managerPermissions
      },
      {
        id: 'ÜRETİM DİREKTÖRÜ',
        permissions: managerPermissions
      },
      {
        id: 'Yönetici',
        permissions: managerPermissions
      },
      {
        id: 'Usta',
        permissions: {
          view_dashboard: true,
          view_factory_view: true,
          view_machines: true,
          view_work_orders: true,
          manage_work_orders: true,
          enter_direct_production: true,
          manage_production_entries: true,
          view_mold_logs: true,
          manage_mold_logs: true,
          view_maintenance: true,
          manage_malfunctions: true,
          view_downtime: true,
          manage_downtime: true,
          view_detailed_reports: true,
          view_announcements: true,
          view_settings: true,
        }
      },
      {
        id: 'Operatör',
        permissions: {
          view_dashboard: true,
          view_factory_view: true,
          view_machines: true,
          view_work_orders: true,
          enter_direct_production: true,
          view_mold_logs: true,
          manage_mold_logs: true,
          view_maintenance: true,
          manage_malfunctions: true,
          view_downtime: true,
          manage_downtime: true,
          view_announcements: true,
          view_settings: true,
        }
      },
      {
        id: 'Kalite Kontrol Teknisyeni',
        permissions: {
          view_dashboard: true,
          view_shipments: true,
          review_shipments: true,
          view_announcements: true,
          view_settings: true,
        }
      }
    ];

    const batch = writeBatch(db);

    // Atomically update all default roles using their definitions from the code.
    // { merge: true } ensures that we only update the fields defined in our `role` object (i.e., `permissions`)
    // and won't delete any other fields that might exist on the document in Firestore.
    // It will also create the role if it doesn't exist. This is the safest way to keep roles in sync.
    defaultRoles.forEach(role => {
        const docRef = doc(db, 'roles', role.id);
        batch.set(docRef, { permissions: role.permissions }, { merge: true });
    });

    try {
        await batch.commit();
        console.log("Default roles were successfully synchronized with the database.");
    } catch (error) {
        console.error("Error synchronizing default roles: ", error);
    }
}
