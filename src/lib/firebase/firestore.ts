
import { db } from './config';
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, query, where, writeBatch, setDoc, getDoc } from 'firebase/firestore';
import type { User, Malfunction, ProductionEntry, WorkOrder, Role, PartMapping } from '@/lib/data';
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

// Function to set up default roles and initial data if they don't exist
export async function setupInitialDataIfNeeded() {
    const batch = writeBatch(db);

    // 1. Setup Roles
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
      { id: 'CEO', permissions: managerPermissions },
      { id: 'ÜRETİM DİREKTÖRÜ', permissions: managerPermissions },
      { id: 'Yönetici', permissions: managerPermissions },
      {
        id: 'Usta',
        permissions: {
          view_dashboard: true, view_factory_view: true, view_machines: true, view_work_orders: true, manage_work_orders: true,
          enter_direct_production: true, manage_production_entries: true, view_mold_logs: true, manage_mold_logs: true,
          view_maintenance: true, manage_malfunctions: true, view_downtime: true, manage_downtime: true,
          view_detailed_reports: true, view_announcements: true, view_settings: true,
        }
      },
      {
        id: 'Operatör',
        permissions: {
          view_dashboard: true, view_factory_view: true, view_machines: true, view_work_orders: true,
          enter_direct_production: true, view_mold_logs: true, manage_mold_logs: true, view_maintenance: true,
          manage_malfunctions: true, view_downtime: true, manage_downtime: true, view_announcements: true, view_settings: true,
        }
      },
      {
        id: 'Kalite Kontrol Teknisyeni',
        permissions: { view_dashboard: true, view_shipments: true, review_shipments: true, view_announcements: true, view_settings: true, }
      }
    ];

    defaultRoles.forEach(role => {
        const docRef = doc(db, 'roles', role.id);
        batch.set(docRef, { permissions: role.permissions }, { merge: true });
    });

    // 2. Setup Part Mappings
    const partMappings: Omit<PartMapping, 'id'>[] = [
      // Örs
      { section: "Örs", partName: "9x19 Örs Zımba", partNumber: "9AZ0001B" },
      { section: "Örs", partName: "5.56x45 Örs Zımba", partNumber: "5AZ0001B" },
      { section: "Örs", partName: "Örs Kalıp", partNumber: "PAK0001B" },
      { section: "Örs", partName: "Örs Çaplama", partNumber: "PAC0001B" },
      // Cup (KAP)
      { section: "Cup", partName: "0.42 ÇAKI 9x19", partNumber: "42PC001B" },
      { section: "Cup", partName: "0.42 KALIP 9x19", partNumber: "42PK001B" },
      { section: "Cup", partName: "0.52 ÇAKI 5.56x45", partNumber: "52PC001B" },
      { section: "Cup", partName: "0.52 KALIP 5.56x45", partNumber: "52PK001B" },
      { section: "Cup", partName: "0.61 ÇAKI 5.56x45", partNumber: "61PC001B" },
      { section: "Cup", partName: "0.61 KALIP 5.56x45", partNumber: "61PK001B" },
      { section: "Cup", partName: "0.67 ÇAKI 5.56x45", partNumber: "67PC001B" },
      { section: "Cup", partName: "0.67 KALIP 5.56x45", partNumber: "67PK001B" },
      { section: "Cup", partName: "BASKI ZIMBASI", partNumber: "PBZ001B" },
      { section: "Cup", partName: "SIYIRICI TIRNAK", partNumber: "PST001B" },
      { section: "Cup", partName: "KANALLI TAKOZ", partNumber: "PKT001B" },
      { section: "Cup", partName: "İTİCİ AYAK 1 NUMARA", partNumber: "P1A001B" },
      { section: "Cup", partName: "İTİCİ AYAK 2 NUMARA", partNumber: "P2A001B" },
      { section: "Cup", partName: "İTİCİ AYAK 3 NUMARA", partNumber: "P3A001B" },
      { section: "Cup", partName: "İTİCİ AYAK 4 NUMARA", partNumber: "P4A001B" },
      { section: "Cup", partName: "İTİCİ AYAK 5 NUMARA", partNumber: "P5A001B" },
      { section: "Cup", partName: "ÇAPLAMA KALIBI", partNumber: "PFF001B" },
      { section: "Cup", partName: "TABAN DÜZLEME ZIMBA", partNumber: "PTD001B" },
      { section: "Cup", partName: "TAHDİT PİMİ", partNumber: "PTP001B" },
      // Leadcore
      { section: "Leadcore", partName: "LEAD CORE BASKI ZIMBASI", partNumber: "9LZ001B" },
      { section: "Leadcore", partName: "LEAD CORE ÇIKARICI ZIMBA", partNumber: "9LZ001C" },
      { section: "Leadcore", partName: "LEAD CORE KALIBI", partNumber: "9LZ001K" },
      // FMJ
      { section: "FMJ Pres", partName: "1. HADDE BASKI ZIMBASI", partNumber: "F9H1Z001B" },
      { section: "FMJ Pres", partName: "2. HADDE BASKI ZIMBASI", partNumber: "F9H2Z001B" },
      { section: "FMJ Pres", partName: "SİVRİLTME BASKI ZIMBASI", partNumber: "F9SVZ001B" },
      { section: "FMJ Pres", partName: "BOY KESME BASKI ZIMBASI", partNumber: "F9BKZ001B" },
      { section: "FMJ Pres", partName: "KURŞUN YERLEŞTİRME BASKI ZIMBASI", partNumber: "F9KYZ001B" },
      { section: "FMJ Pres", partName: "KIVIRMA BASKI ZIMBASI", partNumber: "F9KVZ001B" },
      { section: "FMJ Pres", partName: "TANZİM BASKI ZIMBASI", partNumber: "F9TZZ001B" },
      { section: "FMJ Pres", partName: "ÇAPLAMA BASKI ZIMBASI", partNumber: "F9CPZ001B" },
      { section: "FMJ Pres", partName: "1. HADDE KALIBI", partNumber: "F9H1K001B" },
      { section: "FMJ Pres", partName: "2. HADDE KALIBI", partNumber: "F9H2K001B" },
      { section: "FMJ Pres", partName: "SİVRİLTME KALIBI", partNumber: "F9SVK001B" },
      { section: "FMJ Pres", partName: "BOY KESME KALIBI", partNumber: "F9BKK001B" },
      { section: "FMJ Pres", partName: "KURŞUN YERLEŞTİRME KALIBI", partNumber: "F9KYK001B" },
      { section: "FMJ Pres", partName: "KIVIRMA KALIBI", partNumber: "F9KVK001B" },
      { section: "FMJ Pres", partName: "TANZİM KALIBI", partNumber: "F9TZK001B" },
      { section: "FMJ Pres", partName: "ÇAPLAMA KALIBI", partNumber: "F9CPK001B" },
      { section: "FMJ Pres", partName: "1. HADDE ÇIKARICI ZIMBASI", partNumber: "F9H1C001B" },
      { section: "FMJ Pres", partName: "2. HADDE ÇIKARICI ZIMBASI", partNumber: "F9H2C001B" },
      { section: "FMJ Pres", partName: "SİVRİLTME ÇIKARICI ZIMBASI", partNumber: "F9SVC001B" },
      { section: "FMJ Pres", partName: "BOY KESME ÇIKARICI ZIMBASI", partNumber: "F9BKC001B" },
      { section: "FMJ Pres", partName: "KURŞUN YERLEŞTİRME ÇIKARICI ZIMBASI", partNumber: "F9KYC001B" },
      { section: "FMJ Pres", partName: "KIVIRMA ÇIKARICI ZIMBASI", partNumber: "F9KVC001B" },
      { section: "FMJ Pres", partName: "TANZİM ÇIKARICI ZIMBASI", partNumber: "F9TZC001B" },
      // Kovan Pres
      { section: "Kovan Pres", partName: "1.HADDE ÜST KALIP", partNumber: "C9H1K001B" },
      { section: "Kovan Pres", partName: "BOY KESME KALIBI", partNumber: "C9BKK001B" },
      { section: "Kovan Pres", partName: "1.CEP AÇMA KALIBI", partNumber: "C9CPK001B" },
      { section: "Kovan Pres", partName: "MARKALAMA KALIBI", partNumber: "C9MKK001B" },
      { section: "Kovan Pres", partName: "ALEV DELİĞİ KALIBI", partNumber: "C9ADK001B" },
      { section: "Kovan Pres", partName: "FULL FORM KALIBI", partNumber: "C9FFK001B" },
      { section: "Kovan Pres", partName: "2.HADDE KALIBI", partNumber: "C9H2K001B" },
      { section: "Kovan Pres", partName: "1. HADDE BASKI ZIMBASI", partNumber: "C9H1Z001B" },
      { section: "Kovan Pres", partName: "2. HADDE BASKI ZIMBASI", partNumber: "C9H2Z001B" },
      { section: "Kovan Pres", partName: "BOY KESME BASKI ZIMBASI", partNumber: "C9BKZ001B" },
      { section: "Kovan Pres", partName: "FULL FORM BASKI ZIMBASI", partNumber: "C9FFZ001B" },
      { section: "Kovan Pres", partName: "MARKALAMA ZIMBASI", partNumber: "C9MKZ001B" },
      { section: "Kovan Pres", partName: "1. CEP BASKI ZIMBASI", partNumber: "C9CPZ001B" },
      { section: "Kovan Pres", partName: "ALEV DELİĞİ BASKI ZIMBASI İÇ ZIMBA (YENİ)", partNumber: "C9ADZ001B" },
      { section: "Kovan Pres", partName: "1.HADDE ÇIKARICI ZIMBASI", partNumber: "C9H1C001B" },
      { section: "Kovan Pres", partName: "2.HADDE ÇIKARICI ZIMBASI", partNumber: "C9H2C001B" },
      { section: "Kovan Pres", partName: "BOY KESME ÇIKARICI ZIMBASI", partNumber: "C9BKC001B" },
      { section: "Kovan Pres", partName: "ALEV DELİĞİ ÇIKARICI ZIMBASI", partNumber: "C9ADC001B" },
      { section: "Kovan Pres", partName: "MARKALAMA ÇIKARICI ZIMBASI", partNumber: "C9MKC001B" },
      { section: "Kovan Pres", partName: "FULL FORM ÇIKARICI ZIMBASI", partNumber: "C9FFC001B" },
      { section: "Kovan Pres", partName: "1. CEP ÇIKARICI ZIMBASI", partNumber: "C9CPC001B" },
      { section: "Kovan Pres", partName: "1. HADDE KLAVUZU", partNumber: "C9H1K001B" },
      { section: "Kovan Pres", partName: "2. HADDE KLAVUZU", partNumber: "C9H2K001B" },
    ];
    
    // Use partNumber as the document ID to prevent duplicates
    partMappings.forEach(part => {
      if (part.partNumber && !part.partNumber.includes('?')) {
        const docRef = doc(db, 'partMappings', part.partNumber);
        batch.set(docRef, part, { merge: true }); // Merge to avoid overwriting if a doc with this ID somehow exists
      }
    });
    
    // Commit the batch
    try {
        await batch.commit();
        console.log("Default roles and part mappings were successfully synchronized.");
    } catch (error) {
        console.error("Error synchronizing initial data: ", error);
    }
}
