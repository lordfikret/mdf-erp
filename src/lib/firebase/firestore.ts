import { db } from './config';
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, query, where, writeBatch } from 'firebase/firestore';
import type { User, Malfunction, ProductionEntry, WorkOrder, Message, Machine } from '@/lib/data';

// Generic function to get all items from a collection
export async function getItems<T>(collectionName: string): Promise<T[]> {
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
    await updateDoc(itemRef, updates);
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

// Specific function to get a user by email
export async function getUserByEmail(email: string): Promise<User | null> {
    try {
        const usersRef = collection(db, "users");
        const q = query(usersRef, where("email", "==", email));
        const querySnapshot = await getDocs(q);
        if (querySnapshot.empty) {
            return null;
        }
        const userDoc = querySnapshot.docs[0];
        return { id: userDoc.id, ...userDoc.data() } as User;
    } catch (error) {
        console.error("Error getting user by email: ", error);
        return null;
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

// Function to initialize default data if collections are empty
export async function initializeDefaultData(initialData: { users: User[], malfunctions: Malfunction[], workOrders: WorkOrder[], machines: Machine[], productionEntries: ProductionEntry[] }) {
    const collections = {
        users: initialData.users,
        malfunctions: initialData.malfunctions,
        workOrders: initialData.workOrders,
        machines: initialData.machines,
        productionEntries: initialData.productionEntries,
    };

    const batch = writeBatch(db);

    for (const [key, value] of Object.entries(collections)) {
        const collectionRef = collection(db, key);
        const snapshot = await getDocs(query(collectionRef));
        if (snapshot.empty) {
            console.log(`Initializing ${key} collection...`);
            value.forEach((item: any) => {
                const { id, ...data } = item;
                const docRef = doc(collectionRef, id || undefined); // Use explicit ID if it exists
                batch.set(docRef, data);
            });
        }
    }

    await batch.commit();
    console.log("Default data initialization check complete.");
}
