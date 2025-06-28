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
  name: string;
  email: string;
  avatar: string;
  fallback: string;
  role: "Admin" | "Yönetici" | "Operatör";
  lastLogin: string;
  assignedMachines: string[];
};

export const userList: User[] = [
  {
    name: "Admin User",
    email: "admin@example.com",
    avatar: "https://placehold.co/40x40.png",
    fallback: "AU",
    role: "Admin",
    lastLogin: "2 saat önce",
    assignedMachines: machineList,
  },
  {
    name: "Ali Veli",
    email: "ali.veli@example.com",
    avatar: "https://placehold.co/40x40.png",
    fallback: "AV",
    role: "Yönetici",
    lastLogin: "5 saat önce",
    assignedMachines: ["CUP 9MM", "CUP 5.56", "ÖRS 9MM", "ÖRS 5.56"],
  },
    {
    name: "Ayşe Yılmaz",
    email: "ayse.yilmaz@example.com",
    avatar: "https://placehold.co/40x40.png",
    fallback: "AY",
    role: "Operatör",
    lastLogin: "Dün",
    assignedMachines: ["FMJ 1", "FMJ 2", "KOVAN PRES 1"],
  },
];
