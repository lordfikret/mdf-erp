export const machineList = [
  "CUP 9MM",
  "CUP 5.56",
  "ÖRS 9MM",
  "ÖRS 5.56",
  "FMJ 1",
  "FMJ 2",
  "FMJ OPTIK 1",
  "FMJ OPTIK 2",
  "KOVAN PRES 1",
  "KOVAN PRES 2",
  "TIRNAK AÇMA 1",
  "TIRNAK AÇMA 2",
  "TIRNAK AÇMA 3",
  "TIRNAK AÇMA 4",
  "TIRNAK AÇMA 5",
  "TIRNAK AÇMA 6",
  "KOVAN OPTİK 1",
  "KOVAN OPTİK 2",
  "KAPSÜL ÇAKMA 1",
  "KAPSÜL ÇAKMA 2",
  "KAPSÜL ÇAKMA 3",
  "KAPSÜL ÇAKMA 4",
  "KAPSÜL ÇAKMA 5",
  "KAPSÜL ÇAKMA 6",
  "OTOMATİK DOLUM 1",
  "OTOMATİK DOLUM 2",
  "MEKANİK DOLUM 3",
  "MEKANİK DOLUM 4",
  "MEKANİK DOLUM 5",
  "MEKANİK DOLUM 6",
  "MANUEL DOLUM 7",
  "MANUEL DOLUM 8",
  "MANUEL DOLUM 9",
  "LAKLAMA 1 - 9MM",
  "LAKLAMA 2 - 9MM",
  "OPTIK 9 MM",
  "CUP OPTIK 1",
  "CUP OPTIK 2",
  "CUP OPTIK 3",
  "CUP OPTIK 4",
  "5.56 Kapsül Çakma",
  "5.56 Otomatik Dolum 1",
];

export type User = {
  id?: string;
  name: string;
  email: string;
  password_DO_NOT_USE_IN_REAL_APP: string;
  avatar: string;
  fallback: string;
  role: "Admin" | "Yönetici" | "Operatör" | "Usta";
  lastLogin: string;
  assignedMachines: string[];
};

export const userList: User[] = [
  {
    id: "admin-user",
    name: "Fikret Murge",
    email: "fikretimurge@medefence.net",
    password_DO_NOT_USE_IN_REAL_APP: "123456",
    avatar: "https://placehold.co/40x40.png",
    fallback: "FM",
    role: "Admin",
    lastLogin: "2 saat önce",
    assignedMachines: machineList,
  },
  {
    id: "usta-user",
    name: "Ali Veli",
    email: "ali.veli@example.com",
    password_DO_NOT_USE_IN_REAL_APP: "password",
    avatar: "https://placehold.co/40x40.png",
    fallback: "AV",
    role: "Usta",
    lastLogin: "5 saat önce",
    assignedMachines: ["CUP 9MM", "CUP 5.56", "ÖRS 9MM", "ÖRS 5.56"],
  },
    {
    id: "operator-user",
    name: "Ayşe Yılmaz",
    email: "ayse.yilmaz@example.com",
    password_DO_NOT_USE_IN_REAL_APP: "password",
    avatar: "https://placehold.co/40x40.png",
    fallback: "AY",
    role: "Operatör",
    lastLogin: "Dün",
    assignedMachines: ["FMJ 1", "FMJ 2", "KOVAN PRES 1"],
  },
];

export type Malfunction = {
    id: string;
    machine: string;
    description: string;
    reporter: string;
    priority: "Yüksek" | "Orta" | "Düşük";
    status: "Açık" | "Kapalı";
    openDate: string;
    closeDate: string | null;
};

export const initialMalfunctions: Malfunction[] = [
    { id: "ARZ-001", machine: "FMJ 1", description: "Makine anormal ses çıkarıyor.", reporter: "Ali Veli", priority: "Yüksek", status: "Açık", openDate: "25.05.2024 10:30:15", closeDate: null },
    { id: "ARZ-002", machine: "KAPSÜL ÇAKMA 1", description: "Sensör hatası veriyor, üretim durdu.", reporter: "Ayşe Yılmaz", priority: "Yüksek", status: "Açık", openDate: "25.05.2024 11:00:42", closeDate: null },
    { id: "ARZ-003", machine: "KOVAN PRES 1", description: "Yağ sızıntısı var, acil kontrol edilmeli.", reporter: "Admin User", priority: "Orta", status: "Kapalı", openDate: "24.05.2024 09:15:00", closeDate: "24.05.2024 13:00:05" },
    { id: "ARZ-004", machine: "TIRNAK AÇMA 3", description: "Periyodik bakım zamanı geldi.", reporter: "Ali Veli", priority: "Düşük", status: "Açık", openDate: "23.05.2024 16:45:18", closeDate: null },
    { id: "ARZ-005", machine: "ÖRS 5.56", description: "Bakım gerekiyor", reporter: "Admin User", priority: "Orta", status: "Açık", openDate: "26.05.2024 08:00:51", closeDate: null },
    { id: "ARZ-006", machine: "KAPSÜL ÇAKMA 2", description: "Acil durdurma butonu çalışmıyor", reporter: "Ayşe Yılmaz", priority: "Yüksek", status: "Açık", openDate: "26.05.2024 14:20:33", closeDate: null },
];


export type WorkOrder = { 
    id: string; 
    id_custom: string;
    machine: string; 
    description: string; 
    target: number; 
    produced: number; 
    scrap: number; 
    status: "Devam Ediyor" | "Tamamlandı" | "Bekliyor"; 
};

export const initialWorkOrders: WorkOrder[] = [
  { id: "IE-001", id_custom: "IE-001", machine: "CUP 9MM", description: "Haftalık üretim hedefi", target: 5000, produced: 2500, scrap: 50, status: "Devam Ediyor" },
  { id: "IE-002", id_custom: "IE-002", machine: "ÖRS 5.56", description: "Acil sevkiyat", target: 10000, produced: 10000, scrap: 120, status: "Tamamlandı" },
  { id: "IE-003", id_custom: "IE-003", machine: "KOVAN PRES 1", description: "Yeni ürün denemesi", target: 2000, produced: 800, scrap: 15, status: "Devam Ediyor" },
  { id: "IE-004", id_custom: "IE-004", machine: "TIRNAK AÇMA 1", description: "Stok tamamlama", target: 7500, produced: 0, scrap: 0, status: "Bekliyor" },
];


export type ProductionEntry = {
    id: string;
    machine: string;
    produced: number;
    scrap: number;
    operator: string;
    timestamp: string;
    workOrderId?: string;
};

export const initialProductionEntries: ProductionEntry[] = [
    { id: "PROD-1", machine: "FMJ 1", produced: 1500, scrap: 25, operator: "Ayşe Yılmaz", timestamp: "26.05.2024 14:30" },
    { id: "PROD-2", machine: "KOVAN PRES 1", produced: 2200, scrap: 40, operator: "Ayşe Yılmaz", timestamp: "26.05.2024 11:15" },
    { id: "PROD-3", machine: "FMJ 2", produced: 800, scrap: 10, operator: "Ayşe Yılmaz", timestamp: "25.05.2024 16:00" },
];

export type Message = {
  id: string;
  senderEmail: string;
  text: string;
  timestamp: string; // ISO 8601 format
};
