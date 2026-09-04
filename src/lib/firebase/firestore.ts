
import { db } from './config';
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, query, where, writeBatch, setDoc, getDoc } from 'firebase/firestore';
import type { User, Malfunction, ProductionEntry, WorkOrder, Role, PartMapping } from '@/lib/data';
import { allPermissions, permissionGroups } from '../permissions';
import { removeUndefinedFields } from '../utils';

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
    const cleanItem = removeUndefinedFields(item as object);
    const docRef = await addDoc(collection(db, collectionName), cleanItem);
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
    const cleanUpdates = removeUndefinedFields(updates as object);
    await updateDoc(itemRef, cleanUpdates as any);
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
        const cleanData = removeUndefinedFields(data);
        await setDoc(userRef, cleanData);
    } catch (error) {
        console.error("Error creating user profile: ", error);
        throw error;
    }
}

// Function to set up default roles and initial data if they don't exist
export async function setupInitialDataIfNeeded() {
    const batch = writeBatch(db);

    // 1. Setup Roles
    const basePermissions = {
      view_dashboard: true,
      view_operator_screen: true,
      view_factory_view: true,
      view_machines: true,
      view_work_orders: true,
      enter_direct_production: true,
      view_kapsul_fabrikasi: true,
      view_chemical_warehouse: true,
      view_mold_logs: true,
      view_shipments: true,
      view_quarantine: true,
      view_maintenance: true,
      view_downtime: true,
      view_automation_faults: true,
      view_detailed_reports: true,
      export_reports: true,
      view_announcements: true,
      view_issue_tickets: true,
      create_issue_ticket: true,
      view_settings: true,
      view_quality_control: true,
    };
    
    const managementPermissions = {
      ...basePermissions,
      manage_categories: true,
      manage_hats: true,
      manage_departments: true,
      add_machine: true,
      edit_machine: true,
      delete_machine: true,
      manage_work_orders: true,
      manage_production_entries: true,
      manage_mold_logs: true,
      add_chemical_warehouse: true,
      remove_chemical_warehouse: true,
      review_shipments: true,
      manage_shipments: true,
      view_general_shipments: true,
      create_shipments: true,
      edit_shipments: true,
      delete_shipments: true,
      complete_shipment_production: true,
      dispatch_shipments_to_warehouse: true,
      complete_shipments_exit: true,
      manage_quarantine: true,
      manage_malfunctions: true,
      manage_downtime: true,
      manage_automation_faults: true,
      manage_announcements: true,
      manage_issue_tickets: true,
    };

    const defaultRoles: Omit<Role, 'id'>[] = [
      {
        permissions: allPermissions.reduce((acc, p) => ({ ...acc, [p.id]: true }), {}),
        sortOrder: 0,
      },
      { 
        permissions: { ...managementPermissions, view_users: true, add_user: true, edit_user: true, delete_user: true, assign_machine_auth: true, manage_roles: true, view_permissions: true },
        sortOrder: 1,
      },
      { 
        permissions: { ...managementPermissions, view_users: true, add_user: true, edit_user: true, delete_user: true, assign_machine_auth: true, manage_roles: true, view_permissions: true },
        sortOrder: 2,
      },
      { 
        permissions: { ...managementPermissions, view_users: true, add_user: true, edit_user: true, assign_machine_auth: true },
        sortOrder: 3,
      },
      { 
        permissions: {
          view_dashboard: true,
          view_operator_screen: true,
          view_factory_view: true,
          view_machines: true,
          manage_categories: true,
          manage_hats: true,
          manage_departments: true,
          add_machine: true,
          edit_machine: true,
          delete_machine: true,
          view_work_orders: true,
          manage_work_orders: true,
          enter_direct_production: true,
          manage_production_entries: true,
          view_kapsul_fabrikasi: true,
          view_chemical_warehouse: true,
          view_mold_logs: true,
          manage_mold_logs: true,
          view_maintenance: true,
          manage_malfunctions: true,
          view_downtime: true,
          manage_downtime: true,
          view_detailed_reports: true,
          export_reports: true,
          view_announcements: true,
          view_settings: true,
          view_quality_control: true,
        },
        sortOrder: 4,
      },
      {
        permissions: {
          view_dashboard: true,
          view_operator_screen: true,
          view_factory_view: true,
          view_machines: true,
          view_work_orders: true,
          enter_direct_production: true,
          manage_production_entries: true,
          view_mold_logs: true,
          manage_mold_logs: true,
          view_maintenance: true,
          manage_malfunctions: true,
          view_downtime: true,
          manage_downtime: true,
          view_announcements: true,
          view_settings: true,
        },
        sortOrder: 5,
      },
      {
        permissions: {
          view_dashboard: true,
          view_operator_screen: true,
          view_work_orders: true,
          enter_direct_production: true,
          view_mold_logs: true,
          manage_mold_logs: true,
          view_maintenance: true,
          view_downtime: true,
          view_announcements: true,
          view_settings: true,
        },
        sortOrder: 8,
      },
      {
        permissions: { 
            view_dashboard: true,
            view_shipments: true, 
            manage_shipments: true,
            review_shipments: true, 
            view_quarantine: true,
            manage_quarantine: true,
            view_announcements: true, 
            view_settings: true,
            view_quality_control: true,
        },
        sortOrder: 6,
      },
      {
        permissions: {
          view_dashboard: true,
          view_kapsul_fabrikasi: true,
          view_chemical_warehouse: true,
          add_chemical_warehouse: true,
          remove_chemical_warehouse: true,
          view_settings: true,
          view_announcements: true,
        },
        sortOrder: 7,
      }
    ];

    const roleNames = ['Admin', 'CEO', 'ÜRETİM DİREKTÖRÜ', 'Yönetici', 'Mühendis', 'Usta', 'Operatör', 'Kalite Kontrol Teknisyeni', 'Kimyasal Üretim Kalite'];

    for (let i = 0; i < roleNames.length; i++) {
        const roleName = roleNames[i];
        const docRef = doc(db, 'roles', roleName);
        const docSnap = await getDoc(docRef);
        if (!docSnap.exists()) {
            batch.set(docRef, {
                ...defaultRoles[i],
                permissions: {
                    ...defaultRoles[i].permissions,
                    view_issue_tickets: true,
                    create_issue_ticket: true,
                    manage_issue_tickets: i <= 3,
                },
            });
        } else {
            const existingPermissions = (docSnap.data().permissions || {}) as Record<string, boolean>;
            const ticketPermissions = {
                view_issue_tickets: existingPermissions.view_issue_tickets ?? true,
                create_issue_ticket: existingPermissions.create_issue_ticket ?? true,
                manage_issue_tickets: existingPermissions.manage_issue_tickets ?? i <= 3,
            };
            const needsTicketPermissionMigration = Object.keys(ticketPermissions).some(
                permission => existingPermissions[permission] === undefined,
            );
            if (needsTicketPermissionMigration) {
                batch.set(docRef, {
                    permissions: {
                        ...existingPermissions,
                        ...ticketPermissions,
                    },
                }, { merge: true });
            }
        }
    }

    const partMappings: Omit<PartMapping, 'id'>[] = [
      // Örs
      { section: "Örs", partName: "9x19 Örs Zımba", partPrefix: "9AZ0" },
      { section: "Örs", partName: "5.56x45 Örs Zımba", partPrefix: "5AZ0" },
      { section: "Örs", partName: "Örs Kalıp", partPrefix: "PAK0" },
      { section: "Örs", partName: "Örs Çaplama", partPrefix: "PAC0" },
      // Cup (KAP)
      { section: "Cup", partName: "0.42 ÇAKI 9x19", partPrefix: "42PC" },
      { section: "Cup", partName: "0.42 KALIP 9x19", partPrefix: "42PK" },
      { section: "Cup", partName: "0.52 ÇAKI 5.56x45", partPrefix: "52PC" },
      { section: "Cup", partName: "0.52 KALIP 5.56x45", partPrefix: "52PK" },
      { section: "Cup", partName: "0.61 ÇAKI 5.56x45", partPrefix: "61PC" },
      { section: "Cup", partName: "0.61 KALIP 5.56x45", partPrefix: "61PK" },
      { section: "Cup", partName: "0.67 ÇAKI 5.56x45", partPrefix: "67PC" },
      { section: "Cup", partName: "0.67 KALIP 5.56x45", partPrefix: "67PK" },
      { section: "Cup", partName: "BASKI ZIMBASI", partPrefix: "PBZ0" },
      { section: "Cup", partName: "SIYIRICI TIRNAK", partPrefix: "PST0" },
      { section: "Cup", partName: "KANALLI TAKOZ", partPrefix: "PKT0" },
      { section: "Cup", partName: "İTİCİ AYAK 1 NUMARA", partPrefix: "P1A0" },
      { section: "Cup", partName: "İTİCİ AYAK 2 NUMARA", partPrefix: "P2A0" },
      { section: "Cup", partName: "İTİCİ AYAK 3 NUMARA", partPrefix: "P3A0" },
      { section: "Cup", partName: "İTİCİ AYAK 4 NUMARA", partPrefix: "P4A0" },
      { section: "Cup", partName: "İTİCİ AYAK 5 NUMARA", partPrefix: "P5A0" },
      { section: "Cup", partName: "ÇAPLAMA KALIBI", partPrefix: "PFF0" },
      { section: "Cup", partName: "TABAN DÜZLEME ZIMBA", partPrefix: "PTD0" },
      { section: "Cup", partName: "TAHDİT PİMİ", partPrefix: "PTP0" },
      // Leadcore
      { section: "Leadcore", partName: "LEAD CORE BASKI ZIMBASI", partPrefix: "9LZ0" },
      { section: "Leadcore", partName: "LEAD CORE ÇIKARICI ZIMBA", partPrefix: "9LZ0" },
      { section: "Leadcore", partName: "LEAD CORE KALIBI", partPrefix: "9LZ0" },
      // FMJ
      { section: "FMJ Pres", partName: "1. HADDE BASKI ZIMBASI", partPrefix: "F9H1" },
      { section: "FMJ Pres", partName: "2. HADDE BASKI ZIMBASI", partPrefix: "F9H2" },
      { section: "FMJ Pres", partName: "SİVRİLTME BASKI ZIMBASI", partPrefix: "F9SV" },
      { section: "FMJ Pres", partName: "BOY KESME BASKI ZIMBASI", partPrefix: "F9BK" },
      { section: "FMJ Pres", partName: "KURŞUN YERLEŞTİRME BASKI ZIMBASI", partPrefix: "F9KY" },
      { section: "FMJ Pres", partName: "KIVIRMA BASKI ZIMBASI", partPrefix: "F9KV" },
      { section: "FMJ Pres", partName: "TANZİM BASKI ZIMBASI", partPrefix: "F9TZ" },
      { section: "FMJ Pres", partName: "ÇAPLAMA BASKI ZIMBASI", partPrefix: "F9CP" },
      { section: "FMJ Pres", partName: "1. HADDE KALIBI", partPrefix: "F9H1" },
      { section: "FMJ Pres", partName: "2. HADDE KALIBI", partPrefix: "F9H2" },
      { section: "FMJ Pres", partName: "SİVRİLTME KALIBI", partPrefix: "F9SV" },
      { section: "FMJ Pres", partName: "BOY KESME KALIBI", partPrefix: "F9BK" },
      { section: "FMJ Pres", partName: "KURŞUN YERLEŞTİRME KALIBI", partPrefix: "F9KY" },
      { section: "FMJ Pres", partName: "KIVIRMA KALIBI", partPrefix: "F9KV" },
      { section: "FMJ Pres", partName: "TANZİM KALIBI", partPrefix: "F9TZ" },
      { section: "FMJ Pres", partName: "ÇAPLAMA KALIBI", partPrefix: "F9CP" },
      { section: "FMJ Pres", partName: "1. HADDE ÇIKARICI ZIMBASI", partPrefix: "F9H1" },
      { section: "FMJ Pres", partName: "2. HADDE ÇIKARICI ZIMBASI", partPrefix: "F9H2" },
      { section: "FMJ Pres", partName: "SİVRİLTME ÇIKARICI ZIMBASI", partPrefix: "F9SV" },
      { section: "FMJ Pres", partName: "BOY KESME ÇIKARICI ZIMBASI", partPrefix: "F9BK" },
      { section: "FMJ Pres", partName: "KURŞUN YERLEŞTİRME ÇIKARICI ZIMBASI", partPrefix: "F9KY" },
      { section: "FMJ Pres", partName: "KIVIRMA ÇIKARICI ZIMBASI", partPrefix: "F9KV" },
      { section: "FMJ Pres", partName: "TANZİM ÇIKARICI ZIMBASI", partPrefix: "F9TZ" },
      // Kovan Pres
      { section: "Kovan Pres", partName: "1.HADDE ÜST KALIP", partPrefix: "C9H1" },
      { section: "Kovan Pres", partName: "BOY KESME KALIBI", partPrefix: "C9BK" },
      { section: "Kovan Pres", partName: "1.CEP AÇMA KALIBI", partPrefix: "C9CP" },
      { section: "Kovan Pres", partName: "MARKALAMA KALIBI", partPrefix: "C9MK" },
      { section: "Kovan Pres", partName: "ALEV DELİĞİ KALIBI", partPrefix: "C9AD" },
      { section: "Kovan Pres", partName: "FULL FORM KALIBI", partPrefix: "C9FF" },
      { section: "Kovan Pres", partName: "2.HADDE KALIBI", partPrefix: "C9H2" },
      { section: "Kovan Pres", partName: "1. HADDE BASKI ZIMBASI", partPrefix: "C9H1" },
      { section: "Kovan Pres", partName: "2. HADDE BASKI ZIMBASI", partPrefix: "C9H2" },
      { section: "Kovan Pres", partName: "BOY KESME BASKI ZIMBASI", partPrefix: "C9BK" },
      { section: "Kovan Pres", partName: "FULL FORM BASKI ZIMBASI", partPrefix: "C9FF" },
      { section: "Kovan Pres", partName: "MARKALAMA ZIMBASI", partPrefix: "C9MK" },
      { section: "Kovan Pres", partName: "1. CEP BASKI ZIMBASI", partPrefix: "C9CP" },
      { section: "Kovan Pres", partName: "ALEV DELİĞİ BASKI ZIMBASI İÇ ZIMBA (YENİ)", partPrefix: "C9AD" },
      { section: "Kovan Pres", partName: "1.HADDE ÇIKARICI ZIMBASI", partPrefix: "C9H1" },
      { section: "Kovan Pres", partName: "2.HADDE ÇIKARICI ZIMBASI", partPrefix: "C9H2" },
      { section: "Kovan Pres", partName: "BOY KESME ÇIKARICI ZIMBASI", partPrefix: "C9BK" },
      { section: "Kovan Pres", partName: "ALEV DELİĞİ ÇIKARICI ZIMBASI", partPrefix: "C9AD" },
      { section: "Kovan Pres", partName: "MARKALAMA ÇIKARICI ZIMBASI", partPrefix: "C9MK" },
      { section: "Kovan Pres", partName: "FULL FORM ÇIKARICI ZIMBASI", partPrefix: "C9FF" },
      { section: "Kovan Pres", partName: "1. CEP ÇIKARICI ZIMBASI", partPrefix: "C9CP" },
    ];
    
    // Generate a unique ID for each mapping to be used as the document ID
    partMappings.forEach(part => {
      const uniqueId = `${part.section}-${part.partName}-${part.partPrefix}`.replace(/[^a-zA-Z0-9-]/g, '');
      const docRef = doc(db, 'partMappings', uniqueId);
      batch.set(docRef, part, { merge: true });
    });
    
    // Commit the batch
    try {
        await batch.commit();
        console.log("Default roles and part mappings were successfully synchronized.");
    } catch (error) {
        console.error("Error synchronizing initial data: ", error);
    }
}
