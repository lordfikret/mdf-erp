
import { db } from './config';
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, query, where, writeBatch, setDoc, getDoc } from 'firebase/firestore';
import type { User, Malfunction, ProductionEntry, WorkOrder, Message, Role } from '@/lib/data';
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


// Specific function to get messages for a conversation
export async function getMessages(conversationId: string): Promise<Message[]> {
    try {
        const messagesRef = collection(db, `conversations/${conversationId}/messages`);
        const q = query(messagesRef);
        const querySnapshot = await getDocs(q);
        const messages = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Message));
        return messages.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    } catch (error) {
        console.error("Error getting messages: ", error);
        return [];
    }
}

// Specific function to add a message to a conversation
export async function addMessage(conversationId: string, message: Omit<Message, 'id'>): Promise<Message> {
    try {
        const messagesRef = collection(db, `conversations/${conversationId}/messages`);
        const docRef = await addDoc(messagesRef, message);
        return { id: docRef.id, ...message } as Message;
    } catch (error) {
        console.error("Error adding message: ", error);
        throw error;
    }
}

// Function to set up default roles if they don't exist
export async function setupDefaultRolesIfNeeded() {
  const rolesRef = collection(db, 'roles');
  const snapshot = await getDocs(rolesRef);

  if (snapshot.empty) {
    console.log("No roles found, creating default roles...");
    const batch = writeBatch(db);

    const defaultRoles: Role[] = [
      {
        id: 'Admin',
        permissions: allPermissions.reduce((acc, p) => ({ ...acc, [p.id]: true }), {})
      },
      {
        id: 'Yönetici',
        permissions: {
          view_dashboard: true,
          view_machines: true,
          manage_hierarchy: true,
          manage_machines: true,
          view_work_orders: true,
          manage_work_orders: true,
          enter_work_order_production: true,
          view_production_entries: true,
          enter_direct_production: true,
          view_shipments: true,
          create_shipments: true,
          review_shipments: true,
          view_maintenance: true,
          manage_malfunctions: true,
          view_downtime: true,
          manage_downtime: true,
          view_reports: true,
          export_reports: true,
          view_detailed_reports: true,
          view_messages: true,
          send_messages: true,
          view_announcements: true,
          manage_announcements: true,
          view_permissions: true,
          manage_users: true,
          view_settings: true,
        }
      },
      {
        id: 'Usta',
        permissions: {
          view_dashboard: true,
          view_machines: true,
          view_work_orders: true,
          manage_work_orders: true,
          enter_work_order_production: true,
          view_production_entries: true,
          enter_direct_production: true,
          view_maintenance: true,
          manage_malfunctions: true,
          view_downtime: true,
          manage_downtime: true,
          view_reports: true,
          view_detailed_reports: true,
          view_messages: true,
          send_messages: true,
          view_announcements: true,
          view_settings: true,
        }
      },
      {
        id: 'Operatör',
        permissions: {
          view_dashboard: true,
          view_machines: true,
          view_work_orders: true,
          enter_work_order_production: true,
          view_production_entries: true,
          enter_direct_production: true,
          view_maintenance: true,
          manage_malfunctions: true,
          view_downtime: true,
          manage_downtime: true,
          view_messages: true,
          send_messages: true,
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
          view_messages: true,
          send_messages: true,
          view_announcements: true,
          view_settings: true,
        }
      }
    ];

    defaultRoles.forEach(role => {
      const docRef = doc(db, 'roles', role.id);
      batch.set(docRef, role);
    });

    await batch.commit();
    console.log("Default roles created successfully.");
  }
}
