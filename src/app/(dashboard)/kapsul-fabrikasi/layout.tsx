"use client"

import * as React from "react"
import { useStore, type User as UserType } from "@/lib/store"
import { db } from "@/lib/firebase/config"
import { doc, getDoc, setDoc } from "firebase/firestore"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export default function KapsulFabrikasiLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { users, currentUser, fetchUsers, hasPermission } = useStore();

  const canManagePersonnel = hasPermission('manage_chemical_personnel') || hasPermission('manage_users');

  React.useEffect(() => {
    if (fetchUsers) {
      fetchUsers();
    }
  }, [fetchUsers]);

  // 1. Personel State
  const [person1Id, setPerson1Id] = React.useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("kapsul_sorumlu_personel_1");
      if (saved) return saved;
    }
    return currentUser?.id || "";
  });

  // 2. Personel State
  const [person2Id, setPerson2Id] = React.useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("kapsul_sorumlu_personel_2");
      if (saved) return saved;
    }
    return "";
  });

  // Veritabanından (Firestore) Herkes İçin Ortak Sorumlu Personelleri Yükleme
  React.useEffect(() => {
    async function loadGlobalPersonnel() {
      try {
        const docRef = doc(db, "settings", "kapsul_personnel");
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data();
          if (data.person1Id) {
            setPerson1Id(data.person1Id);
            if (typeof window !== "undefined") {
              localStorage.setItem("kapsul_sorumlu_personel_1", data.person1Id);
            }
          }
          if (data.person2Id) {
            setPerson2Id(data.person2Id);
            if (typeof window !== "undefined") {
              localStorage.setItem("kapsul_sorumlu_personel_2", data.person2Id);
            }
          }
        }
      } catch (err) {
        console.error("Ortak sorumlu personel bilgisi yüklenemedi:", err);
      }
    }
    loadGlobalPersonnel();
  }, []);

  const handleSelectPerson1 = async (userId: string) => {
    if (!canManagePersonnel) return;
    setPerson1Id(userId);
    if (typeof window !== "undefined") {
      localStorage.setItem("kapsul_sorumlu_personel_1", userId);
    }
    try {
      const docRef = doc(db, "settings", "kapsul_personnel");
      await setDoc(docRef, { person1Id: userId }, { merge: true });
    } catch (e) {
      console.error("Veritabanına 1. personel kaydedilemedi:", e);
    }
  };

  const handleSelectPerson2 = async (userId: string) => {
    if (!canManagePersonnel) return;
    setPerson2Id(userId);
    if (typeof window !== "undefined") {
      localStorage.setItem("kapsul_sorumlu_personel_2", userId);
    }
    try {
      const docRef = doc(db, "settings", "kapsul_personnel");
      await setDoc(docRef, { person2Id: userId }, { merge: true });
    } catch (e) {
      console.error("Veritabanına 2. personel kaydedilemedi:", e);
    }
  };

  // 1. Personel Objesi
  const person1 = React.useMemo(() => {
    if (!person1Id && currentUser) return currentUser;
    const found = users.find((u) => u.id === person1Id);
    if (found) return found;
    return currentUser || (users[0] ?? null);
  }, [person1Id, users, currentUser]);

  // 2. Personel Objesi
  const person2 = React.useMemo(() => {
    if (!person2Id) {
      const other = users.find((u) => u.id !== person1?.id);
      return other || null;
    }
    return users.find((u) => u.id === person2Id) || null;
  }, [person2Id, users, person1]);

  const getInitials = (name?: string) => {
    if (!name) return "P";
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Sade & Kurumsal ERP Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Kapsül Fabrikası</h1>
          <p className="text-xs text-slate-500 font-normal">
            Kapsül fabrikası yönetimi ve depo verileri takibi.
          </p>
        </div>

        {/* Sağ Taraf: Yan Yana 2 Adet Personel Kartı (Firestore Ortak Veritabanı Senkronlu) */}
        <div className="flex flex-wrap items-center gap-3">
          {/* 1. PERSONEL KARTI */}
          <div className="flex items-center gap-3 bg-slate-50 p-2.5 rounded-lg border border-slate-200/80 shadow-sm min-w-[180px]">
            <Avatar className="h-9 w-9 rounded-md border border-slate-200 bg-slate-800 text-white shrink-0">
              <AvatarImage src={(person1 as any)?.photoURL || (person1 as any)?.avatar} alt={person1?.name} />
              <AvatarFallback className="bg-slate-900 text-white font-semibold text-xs rounded-md">
                {getInitials(person1?.name)}
              </AvatarFallback>
            </Avatar>

            <div className="flex flex-col justify-center">
              <Select value={person1?.id || person1Id} onValueChange={handleSelectPerson1} disabled={!canManagePersonnel}>
                <SelectTrigger className="h-5 p-0 border-0 bg-transparent text-xs font-bold text-slate-900 focus:ring-0 shadow-none gap-1 disabled:opacity-100">
                  <SelectValue placeholder="Personel Seçin">
                    <span className="truncate max-w-[130px] font-bold text-slate-900">
                      {person1?.name || "Personel Seçin"}
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent align="end" className="text-xs">
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id} className="text-xs">
                      {u.name} <span className="text-slate-400 text-[10px]">({u.role})</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-[10px] text-slate-500 font-medium truncate max-w-[130px]">
                {person1?.role || "Depo Sorumlusu"}
              </span>
            </div>
          </div>

          {/* 2. PERSONEL KARTI */}
          <div className="flex items-center gap-3 bg-slate-50 p-2.5 rounded-lg border border-slate-200/80 shadow-sm min-w-[180px]">
            <Avatar className="h-9 w-9 rounded-md border border-slate-200 bg-slate-700 text-white shrink-0">
              <AvatarImage src={(person2 as any)?.photoURL || (person2 as any)?.avatar} alt={person2?.name} />
              <AvatarFallback className="bg-slate-700 text-white font-semibold text-xs rounded-md">
                {getInitials(person2?.name)}
              </AvatarFallback>
            </Avatar>

            <div className="flex flex-col justify-center">
              <Select value={person2?.id || person2Id} onValueChange={handleSelectPerson2} disabled={!canManagePersonnel}>
                <SelectTrigger className="h-5 p-0 border-0 bg-transparent text-xs font-bold text-slate-900 focus:ring-0 shadow-none gap-1 disabled:opacity-100">
                  <SelectValue placeholder="Personel Seçin">
                    <span className="truncate max-w-[130px] font-bold text-slate-900">
                      {person2?.name || "Personel Seçilmedi"}
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent align="end" className="text-xs">
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id} className="text-xs">
                      {u.name} <span className="text-slate-400 text-[10px]">({u.role})</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-[10px] text-slate-500 font-medium truncate max-w-[130px]">
                {person2?.role || "Yedek / Vardiya Sorumlusu"}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div>{children}</div>
    </div>
  )
}
