"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Factory,
  Gauge,
  GripVertical,
  Layers,
  LayoutList,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  PlusCircle,
  Search,
  Settings2,
  ShieldAlert,
  Trash2,
  Users,
  Wrench,
  X,
} from "lucide-react";

import {
  useStore,
  type Machine,
  type Department,
  type Category,
  type Hat,
  type MetricDefinition,
  type User,
} from "@/lib/store";
import { isBQualityMetric } from "@/lib/machine-metric-contract";
import { logAuditEvent } from "@/lib/audit-log";
import { useToast } from "@/hooks/use-toast";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";

const UNASSIGNED_VALUE = "__unassigned__";

const norm = (v: unknown) => String(v ?? "").trim().toLocaleLowerCase("tr");

function SafeImagePreview({ url, size = 80 }: { url: string; size?: number }) {
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    setFailed(false);
  }, [url]);

  if (!url.trim() || failed) {
    return url.trim() ? (
      <span className="text-xs text-amber-600">Görsel yüklenemedi — geçerli bir URL girin.</span>
    ) : null;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt="Makine görseli"
      width={size}
      height={size}
      onError={() => setFailed(true)}
      className="rounded-md border object-cover bg-muted/40"
      style={{ width: size, height: size }}
    />
  );
}

const MetricDefinitionsEditor = ({
  definitions,
  setDefinitions,
}: {
  definitions: MetricDefinition[];
  setDefinitions: React.Dispatch<React.SetStateAction<MetricDefinition[]>>;
}) => {
  const handleAddDefinition = () => {
    setDefinitions(prev => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: "",
        type: "number",
        role: "info",
        options: [],
        required: false,
        unitMultiplier: 1,
      },
    ]);
  };

  const handleRemoveDefinition = (index: number) => {
    setDefinitions(prev => prev.filter((_, i) => i !== index));
  };

  const handleDefinitionChange = <K extends keyof MetricDefinition>(
    index: number,
    field: K,
    value: MetricDefinition[K]
  ) => {
    setDefinitions(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleMoveDefinition = (index: number, direction: "up" | "down") => {
    setDefinitions(prev => {
      const next = [...prev];
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= next.length) return prev;
      [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
      return next;
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="text-sm font-semibold">
          Metrik Tanımları ({definitions.length})
        </Label>
        <Button type="button" variant="outline" size="sm" onClick={handleAddDefinition}>
          <Plus className="h-3.5 w-3.5 mr-1" />
          Metrik Ekle
        </Button>
      </div>
      <div className="p-3 border rounded-lg space-y-2.5 bg-muted/30 max-h-64 overflow-y-auto">
        {definitions.length === 0 && (
          <p className="text-xs text-center text-muted-foreground py-5">
            Henüz metrik tanımlanmadı. Yukarıdan en az 1 metrik ekleyin.
          </p>
        )}
        {definitions.map((def, index) => (
          <div
            key={def.id || index}
            className="flex items-start gap-2 p-2.5 border rounded-md bg-background shadow-xs"
          >
            <div className="flex flex-col items-center pt-0.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-5 w-5"
                onClick={() => handleMoveDefinition(index, "up")}
                disabled={index === 0}
              >
                <ArrowUp className="h-3 w-3" />
              </Button>
              <GripVertical className="h-4 w-4 text-muted-foreground" />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-5 w-5"
                onClick={() => handleMoveDefinition(index, "down")}
                disabled={index === definitions.length - 1}
              >
                <ArrowDown className="h-3 w-3" />
              </Button>
            </div>
            <div className="flex-grow space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={def.name}
                  onChange={e => handleDefinitionChange(index, "name", e.target.value)}
                  placeholder="Metrik Adı (örn: Üretilen Adet)"
                  className="flex-1 min-w-[160px] h-8 text-sm"
                />
                {isBQualityMetric(def.name) && def.name !== "B Kalite" && (
                  <Badge variant="secondary">B Kalite</Badge>
                )}
                <Select
                  value={def.type}
                  onValueChange={v =>
                    handleDefinitionChange(index, "type", v as MetricDefinition["type"])
                  }
                >
                  <SelectTrigger className="w-[115px] h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="number">Sayı</SelectItem>
                    <SelectItem value="text">Metin</SelectItem>
                    <SelectItem value="textarea">Açıklama</SelectItem>
                    <SelectItem value="select">Seçenek</SelectItem>
                    <SelectItem value="capsule_lot">Kapsül Lot</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={def.role}
                  onValueChange={v =>
                    handleDefinitionChange(index, "role", v as MetricDefinition["role"])
                  }
                >
                  <SelectTrigger className="w-[165px] h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="primary">Birincil Üretim</SelectItem>
                    <SelectItem value="secondary">İkincil Üretim</SelectItem>
                    <SelectItem value="Toplam">Toplam (Paketleme)</SelectItem>
                    <SelectItem value="scrap">Hurda</SelectItem>
                    <SelectItem value="secondary_scrap">İkinci Seçim Hurda</SelectItem>
                    <SelectItem value="salvage">Kurtarılan (2. Seçim)</SelectItem>
                    <SelectItem value="tertiary_salvage">Kurtarılan (3. Seçim)</SelectItem>
                    <SelectItem value="info">Bilgi</SelectItem>
                  </SelectContent>
                </Select>
                <div className="flex items-center space-x-1.5">
                  <Checkbox
                    id={`required-${def.id || index}`}
                    checked={!!def.required}
                    onCheckedChange={checked =>
                      handleDefinitionChange(index, "required", !!checked)
                    }
                  />
                  <Label
                    htmlFor={`required-${def.id || index}`}
                    className="text-xs font-normal cursor-pointer"
                  >
                    Zorunlu
                  </Label>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                  onClick={() => handleRemoveDefinition(index)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {def.type === "select" && (
                  <div>
                    <Label className="text-[11px] text-muted-foreground">
                      Seçenekler (virgülle ayırın)
                    </Label>
                    <Input
                      value={(def.options || []).join(", ")}
                      onChange={e =>
                        handleDefinitionChange(
                          index,
                          "options",
                          e.target.value
                            .split(",")
                            .map(s => s.trim())
                            .filter(Boolean)
                        )
                      }
                      placeholder="örn: 9mm, 5.56mm, 7.62mm"
                      className="mt-0.5 h-7 text-xs"
                    />
                  </div>
                )}
                {def.type === "number" && (
                  <div>
                    <Label className="text-[11px] text-muted-foreground">
                      Birim Çarpanı
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      value={def.unitMultiplier ?? ""}
                      onChange={e =>
                        handleDefinitionChange(
                          index,
                          "unitMultiplier",
                          e.target.value ? Math.max(1, parseInt(e.target.value, 10)) : undefined
                        )
                      }
                      placeholder="örn: 1000 (1 tepsi = 1000 adet)"
                      className="mt-0.5 h-7 text-xs"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground leading-relaxed">
        Üretim toplamında <strong>Toplam</strong> alanı varsa o, yoksa{" "}
        <strong>Birincil Üretim</strong> alanları kullanılır. Birim Çarpanı doğrudan üretim
        girişindeki sayıyı bu değerle çarparak kaydeder.
      </p>
    </div>
  );
};

function OperatorPickerDropdown({
  machine,
  users,
  disabled,
  onChange,
}: {
  machine: Machine;
  users: User[];
  disabled: boolean;
  onChange: (userIds: string[]) => void;
}) {
  const [search, setSearch] = React.useState("");
  const assignedIds = machine.responsibleUserIds || [];
  const assignedNames = React.useMemo(
    () =>
      assignedIds
        .map(id => users.find(u => u.id === id)?.name)
        .filter((n): n is string => Boolean(n)),
    [assignedIds, users]
  );

  const filteredUsers = React.useMemo(() => {
    const q = norm(search);
    const sorted = [...users].sort((a, b) => a.name.localeCompare(b.name, "tr"));
    if (!q) return sorted;
    return sorted.filter(u => norm(u.name).includes(q) || norm(u.role).includes(q));
  }, [users, search]);

  return (
    <DropdownMenu onOpenChange={open => !open && setSearch("")}>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <Button
          variant="outline"
          size="sm"
          className="h-8 max-w-[230px] justify-start text-xs font-normal"
          title={assignedNames.join(", ") || "Operatör atanmamış"}
        >
          <Users className="mr-1.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          {assignedNames.length === 0 ? (
            <span className="text-muted-foreground">Atanmamış</span>
          ) : assignedNames.length === 1 ? (
            <span className="truncate">{assignedNames[0]}</span>
          ) : (
            <span className="truncate">
              {assignedNames[0]}{" "}
              <span className="text-muted-foreground">+{assignedNames.length - 1}</span>
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64" align="start">
        <DropdownMenuLabel className="text-xs">
          Sorumlu Operatörler ({assignedIds.length})
        </DropdownMenuLabel>
        <div className="px-2 pb-2">
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.stopPropagation()}
            placeholder="Personel ara..."
            className="h-7 text-xs"
          />
        </div>
        <DropdownMenuSeparator />
        <ScrollArea className="h-52">
          {filteredUsers.length === 0 ? (
            <div className="py-4 text-center text-xs text-muted-foreground">
              Personel bulunamadı
            </div>
          ) : (
            filteredUsers.map(user => (
              <DropdownMenuCheckboxItem
                key={user.id}
                checked={assignedIds.includes(user.id)}
                onSelect={e => e.preventDefault()}
                onCheckedChange={checked => {
                  const nextIds = checked
                    ? [...assignedIds, user.id]
                    : assignedIds.filter(id => id !== user.id);
                  onChange(nextIds);
                }}
              >
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-medium truncate">{user.name}</span>
                  <span className="text-[10px] text-muted-foreground">{user.role}</span>
                </div>
              </DropdownMenuCheckboxItem>
            ))
          )}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type PendingDelete =
  | { type: "category"; id: string; name: string }
  | { type: "hat"; id: string; name: string }
  | { type: "department"; id: string; name: string }
  | { type: "machine"; id: string; name: string };

export default function MachinesPage() {
  const router = useRouter();
  const store = useStore();
  const { toast } = useToast();

  React.useEffect(() => {
    void store.fetchMachines();
    void store.fetchDepartments();
    void store.fetchHats();
    void store.fetchCategories();
    void store.fetchUsers();
  }, [
    store.fetchMachines,
    store.fetchDepartments,
    store.fetchHats,
    store.fetchCategories,
    store.fetchUsers,
  ]);

  // Gerçek yetki kontrolleri (Admin her zaman yetkili)
  const isAdmin = store.currentUser?.role === "Admin";
  const canView = isAdmin || store.hasPermission("view_machines");
  const canManageCategories = isAdmin || store.hasPermission("manage_categories");
  const canManageHats = isAdmin || store.hasPermission("manage_hats");
  const canManageDepartments = isAdmin || store.hasPermission("manage_departments");
  const canAddMachine = isAdmin || store.hasPermission("add_machine");
  const canEditMachine = isAdmin || store.hasPermission("edit_machine");
  const canDeleteMachine = isAdmin || store.hasPermission("delete_machine");

  // Filtre & Görünüm State
  const [viewMode, setViewMode] = React.useState<"hierarchy" | "table">("hierarchy");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<"all" | "Aktif" | "Bakımda">("all");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [expandedCategories, setExpandedCategories] = React.useState<string[]>([]);
  const [expandedHats, setExpandedHats] = React.useState<string[]>([]);
  const [expandedDepts, setExpandedDepts] = React.useState<string[]>([]);
  const initializedExpandRef = React.useRef(false);

  // Sıralama state (mutasyon olmadan)
  const [orderedCategories, setOrderedCategories] = React.useState<Category[]>([]);
  const [orderedHats, setOrderedHats] = React.useState<Record<string, Hat[]>>({});
  const [orderedDepartments, setOrderedDepartments] = React.useState<Record<string, Department[]>>(
    {}
  );
  const [orderedMachines, setOrderedMachines] = React.useState<Record<string, Machine[]>>({});

  const [hasCategoryOrderChanged, setHasCategoryOrderChanged] = React.useState(false);
  const [hasHatOrderChanged, setHasHatOrderChanged] = React.useState<Record<string, boolean>>({});
  const [hasDepartmentOrderChanged, setHasDepartmentOrderChanged] = React.useState<
    Record<string, boolean>
  >({});
  const [hasMachineOrderChanged, setHasMachineOrderChanged] = React.useState<
    Record<string, boolean>
  >({});
  const [savingOrderKey, setSavingOrderKey] = React.useState<string | null>(null);

  // Store verisi değiştikçe güvenli kopyalarla senkronize et (boş diziler dahil!)
  React.useEffect(() => {
    const sortedCats = [...store.categories].sort((a, b) => a.sortOrder - b.sortOrder);
    setOrderedCategories(sortedCats);

    const groupedHats: Record<string, Hat[]> = {};
    for (const cat of sortedCats) {
      groupedHats[cat.name] = store.hats
        .filter(h => h.category === cat.name)
        .sort((a, b) => a.sortOrder - b.sortOrder);
    }
    setOrderedHats(groupedHats);

    const groupedDepts: Record<string, Department[]> = {};
    for (const hat of store.hats) {
      groupedDepts[hat.name] = store.departments
        .filter(d => d.hat === hat.name)
        .sort((a, b) => a.sortOrder - b.sortOrder);
    }
    setOrderedDepartments(groupedDepts);

    const groupedMachines: Record<string, Machine[]> = {};
    for (const dept of store.departments) {
      groupedMachines[dept.name] = store.machines
        .filter(m => m.department === dept.name)
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    }
    setOrderedMachines(groupedMachines);

    if (!initializedExpandRef.current && sortedCats.length > 0) {
      initializedExpandRef.current = true;
      setExpandedCategories(sortedCats.map(c => c.name));
      setExpandedHats(store.hats.map(h => h.name));
      setExpandedDepts(store.departments.map(d => d.name));
    }
  }, [store.categories, store.hats, store.departments, store.machines]);

  const sortedUsers = React.useMemo(
    () => [...store.users].sort((a, b) => a.name.localeCompare(b.name, "tr")),
    [store.users]
  );

  // Hiyerarşi lookup haritası (düz tablo ve arama için)
  const deptToHierarchy = React.useMemo(() => {
    const map = new Map<string, { hat: string; category: string }>();
    for (const dept of store.departments) {
      const hatObj = store.hats.find(h => h.name === dept.hat);
      map.set(dept.name, {
        hat: dept.hat,
        category: hatObj?.category || "Diğer",
      });
    }
    return map;
  }, [store.departments, store.hats]);

  const matchesMachineFilter = React.useCallback(
    (machine: Machine) => {
      if (statusFilter !== "all" && machine.status !== statusFilter) return false;
      const meta = deptToHierarchy.get(machine.department);
      if (categoryFilter !== "all" && meta?.category !== categoryFilter) return false;
      const q = norm(searchQuery);
      if (!q) return true;
      const opNames = (machine.responsibleUserIds || [])
        .map(id => store.users.find(u => u.id === id)?.name || "")
        .join(" ");
      const haystack = [
        machine.name,
        machine.department,
        meta?.hat,
        meta?.category,
        machine.status,
        opNames,
      ]
        .filter(Boolean)
        .join(" ");
      return norm(haystack).includes(q);
    },
    [statusFilter, categoryFilter, searchQuery, deptToHierarchy, store.users]
  );

  const isFiltering =
    searchQuery.trim().length > 0 || statusFilter !== "all" || categoryFilter !== "all";

  const flatFilteredMachines = React.useMemo(
    () =>
      store.machines
        .filter(matchesMachineFilter)
        .sort((a, b) => a.name.localeCompare(b.name, "tr")),
    [store.machines, matchesMachineFilter]
  );

  // Özet KPI istatistikleri
  const stats = React.useMemo(() => {
    const total = store.machines.length;
    const active = store.machines.filter(m => m.status === "Aktif").length;
    const maintenance = store.machines.filter(m => m.status === "Bakımda").length;
    const unassigned = store.machines.filter(
      m => !m.responsibleUserIds || m.responsibleUserIds.length === 0
    ).length;
    const totalHourlyCapacity = store.machines.reduce(
      (sum, m) => sum + (Number(m.hourlyCapacity) || 0),
      0
    );
    return { total, active, maintenance, unassigned, totalHourlyCapacity };
  }, [store.machines]);

  const expandAll = () => {
    setExpandedCategories(orderedCategories.map(c => c.name));
    setExpandedHats(store.hats.map(h => h.name));
    setExpandedDepts(store.departments.map(d => d.name));
  };

  const collapseAll = () => {
    setExpandedCategories([]);
    setExpandedHats([]);
    setExpandedDepts([]);
  };

  // Sıralama yardımcıları
  const handleMoveItem = <T,>(
    list: T[],
    setList: (newList: T[]) => void,
    index: number,
    direction: "up" | "down",
    setChanged: (val: boolean) => void
  ) => {
    const newList = [...list];
    const newIndex = direction === "up" ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= newList.length) return;
    [newList[index], newList[newIndex]] = [newList[newIndex], newList[index]];
    setList(newList);
    setChanged(true);
  };

  const handleMoveGroupedItem = <T,>(
    groupedList: Record<string, T[]>,
    setGroupedList: (newGroupedList: Record<string, T[]>) => void,
    groupKey: string,
    index: number,
    direction: "up" | "down",
    setChanged: (key: string, val: boolean) => void
  ) => {
    const list = groupedList[groupKey] || [];
    const newList = [...list];
    const newIndex = direction === "up" ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= newList.length) return;
    [newList[index], newList[newIndex]] = [newList[newIndex], newList[index]];
    setGroupedList({ ...groupedList, [groupKey]: newList });
    setChanged(groupKey, true);
  };

  const handleSaveOrder = async (
    type: "category" | "hat" | "department" | "machine",
    key?: string
  ) => {
    const lockId = `${type}:${key || "root"}`;
    setSavingOrderKey(lockId);
    try {
      let toastMessage = "";
      switch (type) {
        case "category":
          await store.updateCategoryOrder(orderedCategories);
          setHasCategoryOrderChanged(false);
          toastMessage = "Kategori sıralaması güncellendi.";
          break;
        case "hat":
          if (key) {
            await store.updateHatOrder(orderedHats[key] || []);
            setHasHatOrderChanged(prev => ({ ...prev, [key]: false }));
            toastMessage = `"${key}" kategorisindeki hatların sıralaması güncellendi.`;
          }
          break;
        case "department":
          if (key) {
            await store.updateDepartmentOrder(orderedDepartments[key] || []);
            setHasDepartmentOrderChanged(prev => ({ ...prev, [key]: false }));
            toastMessage = `"${key}" hattındaki bölümlerin sıralaması güncellendi.`;
          }
          break;
        case "machine":
          if (key) {
            await store.updateMachineOrder(orderedMachines[key] || []);
            setHasMachineOrderChanged(prev => ({ ...prev, [key]: false }));
            toastMessage = `"${key}" bölümündeki makinelerin sıralaması güncellendi.`;
          }
          break;
      }
      toast({ title: "Başarılı", description: toastMessage });
    } catch (error) {
      toast({
        title: "Sıralama kaydedilemedi",
        description: error instanceof Error ? error.message : "Bir hata oluştu.",
        variant: "destructive",
      });
    } finally {
      setSavingOrderKey(null);
    }
  };

  const handleResponsibilityChange = async (
    type: "category" | "hat" | "department",
    id: string,
    rawUserId: string
  ) => {
    const userId = rawUserId === UNASSIGNED_VALUE ? "" : rawUserId;
    let itemName = "";
    try {
      switch (type) {
        case "category":
          await store.updateCategory(id, { responsibleUserId: userId });
          itemName = store.categories.find(c => c.id === id)?.name || "";
          break;
        case "hat":
          await store.updateHat(id, { responsibleUserId: userId });
          itemName = store.hats.find(h => h.id === id)?.name || "";
          break;
        case "department":
          await store.updateDepartment(id, { responsibleUserId: userId });
          itemName = store.departments.find(d => d.id === id)?.name || "";
          break;
      }
      toast({
        title: "Atama Güncellendi",
        description: `"${itemName}" için sorumlu personel ${userId ? "atandı" : "kaldırıldı"}.`,
      });
    } catch {
      toast({
        title: "Hata",
        description: "Sorumlu personel güncellenirken bir hata oluştu.",
        variant: "destructive",
      });
    }
  };

  const handleMachineResponsibilityChange = async (machineId: string, userIds: string[]) => {
    try {
      await store.updateMachine(machineId, { responsibleUserIds: userIds });
      const machineName = store.machines.find(m => m.id === machineId)?.name || "";
      toast({
        title: "Atama Güncellendi",
        description: `"${machineName}" için sorumlu operatörler güncellendi.`,
      });
    } catch {
      toast({
        title: "Hata",
        description: "Sorumlu operatörler güncellenirken bir hata oluştu.",
        variant: "destructive",
      });
    }
  };

  const handleMachineStatusChange = async (machine: Machine, nextStatus: Machine["status"]) => {
    if (!canEditMachine || machine.status === nextStatus) return;
    try {
      await store.updateMachine(machine.id, { status: nextStatus });
      void logAuditEvent({
        action: "status",
        module: "system",
        entityId: machine.id,
        entityLabel: machine.name,
        summary: `Makine durumu değiştirildi (${machine.name}: ${machine.status} → ${nextStatus})`,
        actor: store.currentUser,
      });
      toast({
        title: "Durum Güncellendi",
        description: `"${machine.name}" durumu "${nextStatus}" olarak kaydedildi.`,
      });
    } catch (error) {
      toast({
        title: "Durum değiştirilemedi",
        description: error instanceof Error ? error.message : "Bir hata oluştu.",
        variant: "destructive",
      });
    }
  };

  // Onaylı Silme Dialog State
  const [pendingDelete, setPendingDelete] = React.useState<PendingDelete | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      let result: { success: boolean; error?: string } | undefined;
      switch (pendingDelete.type) {
        case "category":
          result = await store.deleteCategory(pendingDelete.id);
          break;
        case "hat":
          result = await store.deleteHat(pendingDelete.id);
          break;
        case "department":
          result = await store.deleteDepartment(pendingDelete.id);
          break;
        case "machine":
          result = await store.deleteMachine(pendingDelete.id);
          break;
      }
      if (result?.success) {
        void logAuditEvent({
          action: "delete",
          module: "system",
          entityId: pendingDelete.id,
          entityLabel: pendingDelete.name,
          summary: `${
            pendingDelete.type === "category"
              ? "Kategori"
              : pendingDelete.type === "hat"
                ? "Hat"
                : pendingDelete.type === "department"
                  ? "Bölüm"
                  : "Makine"
          } silindi (${pendingDelete.name})`,
          actor: store.currentUser,
        });
        toast({ title: "Silindi", description: `"${pendingDelete.name}" başarıyla silindi.` });
        setPendingDelete(null);
      } else if (result) {
        toast({ title: "Silinemedi", description: result.error, variant: "destructive" });
      }
    } catch (error) {
      toast({
        title: "Silme hatası",
        description: error instanceof Error ? error.message : "Bir hata oluştu.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Yeni Makine Dialog State
  const [isAddMachineDialogOpen, setAddMachineDialogOpen] = React.useState(false);
  const [isAddingMachine, setIsAddingMachine] = React.useState(false);
  const [newMachineName, setNewMachineName] = React.useState("");
  const [newMachineCategory, setNewMachineCategory] = React.useState("");
  const [newMachineHat, setNewMachineHat] = React.useState("");
  const [newMachineDepartment, setNewMachineDepartment] = React.useState("");
  const [newMachineMetricDefs, setNewMachineMetricDefs] = React.useState<MetricDefinition[]>([]);
  const [newMachineHourlyCapacity, setNewMachineHourlyCapacity] = React.useState("");
  const [newMachineWorkingHours, setNewMachineWorkingHours] = React.useState("16");
  const [newMachineImageUrl, setNewMachineImageUrl] = React.useState("");

  const openAddMachineForContext = (categoryName = "", hatName = "", deptName = "") => {
    setNewMachineName("");
    setNewMachineCategory(categoryName);
    setNewMachineHat(hatName);
    setNewMachineDepartment(deptName);
    setNewMachineMetricDefs([]);
    setNewMachineHourlyCapacity("");
    setNewMachineWorkingHours("16");
    setNewMachineImageUrl("");
    setAddMachineDialogOpen(true);
  };

  // Makine Düzenle Dialog State
  const [isEditMachineDialogOpen, setEditMachineDialogOpen] = React.useState(false);
  const [editingMachine, setEditingMachine] = React.useState<Machine | null>(null);
  const [editedMachineName, setEditedMachineName] = React.useState("");
  const [editedMachineCategory, setEditedMachineCategory] = React.useState("");
  const [editedMachineHat, setEditedMachineHat] = React.useState("");
  const [editedMachineDepartment, setEditedMachineDepartment] = React.useState("");
  const [editedMachineMetricDefs, setEditedMachineMetricDefs] = React.useState<MetricDefinition[]>(
    []
  );
  const [isSavingMachine, setIsSavingMachine] = React.useState(false);
  const machineSaveLock = React.useRef(false);
  const [editedMachineHourlyCapacity, setEditedMachineHourlyCapacity] = React.useState("");
  const [editedMachineWorkingHours, setEditedMachineWorkingHours] = React.useState("16");
  const [editedMachineImageUrl, setEditedMachineImageUrl] = React.useState("");

  // Kopyala Dialog State
  const [isCopyDialogOpen, setCopyDialogOpen] = React.useState(false);
  const [machineToCopy, setMachineToCopy] = React.useState<Machine | null>(null);
  const [newCopiedMachineName, setNewCopiedMachineName] = React.useState("");
  const [isCopying, setIsCopying] = React.useState(false);

  // Kategori / Hat / Bölüm Dialog State
  const [isAddCategoryDialogOpen, setAddCategoryDialogOpen] = React.useState(false);
  const [newCategoryName, setNewCategoryName] = React.useState("");

  const [isAddHatDialogOpen, setAddHatDialogOpen] = React.useState(false);
  const [newHatName, setNewHatName] = React.useState("");
  const [newHatCategory, setNewHatCategoryForNewHat] = React.useState("");

  const [isAddDepartmentDialogOpen, setAddDepartmentDialogOpen] = React.useState(false);
  const [newDepartmentName, setNewDepartmentName] = React.useState("");
  const [newDepartmentCategoryForNewDept, setNewDepartmentCategoryForNewDept] =
    React.useState("");
  const [newDepartmentHat, setNewDepartmentHatForNewDept] = React.useState("");

  const hatsForNewMachine = React.useMemo(() => {
    if (!newMachineCategory) return [];
    return store.hats
      .filter(h => h.category === newMachineCategory)
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));
  }, [store.hats, newMachineCategory]);

  const departmentsForNewMachine = React.useMemo(() => {
    if (!newMachineHat) return [];
    return store.departments
      .filter(d => d.hat === newMachineHat)
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));
  }, [store.departments, newMachineHat]);

  const hatsForEditedMachine = React.useMemo(() => {
    if (!editedMachineCategory) return [];
    return store.hats
      .filter(h => h.category === editedMachineCategory)
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));
  }, [store.hats, editedMachineCategory]);

  const departmentsForEditedMachine = React.useMemo(() => {
    if (!editedMachineHat) return [];
    return store.departments
      .filter(d => d.hat === editedMachineHat)
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));
  }, [store.departments, editedMachineHat]);

  const hatsForNewDepartment = React.useMemo(() => {
    if (!newDepartmentCategoryForNewDept) return [];
    return store.hats
      .filter(h => h.category === newDepartmentCategoryForNewDept)
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));
  }, [store.hats, newDepartmentCategoryForNewDept]);

  const handleSaveNewMachine = async () => {
    const trimmedName = newMachineName.trim();
    if (!trimmedName || !newMachineDepartment || newMachineMetricDefs.length === 0) {
      toast({
        title: "Eksik Bilgi",
        description: "Lütfen makine adı, bölüm ve en az bir metrik tanımı girin.",
        variant: "destructive",
      });
      return;
    }
    if (store.machines.some(m => norm(m.name) === norm(trimmedName))) {
      toast({
        title: "Aynı İsimde Makine Var",
        description: `"${trimmedName}" adında bir makine zaten kayıtlı.`,
        variant: "destructive",
      });
      return;
    }
    if (newMachineMetricDefs.some(def => !def.name.trim())) {
      toast({
        title: "Eksik Metrik Adı",
        description: "Lütfen tüm metrik tanımlarına bir ad verin.",
        variant: "destructive",
      });
      return;
    }

    setIsAddingMachine(true);
    try {
      await store.addMachine({
        name: trimmedName,
        department: newMachineDepartment,
        metricDefinitions: newMachineMetricDefs.map(d => ({ ...d, name: d.name.trim() })),
        hourlyCapacity: newMachineHourlyCapacity
          ? parseInt(newMachineHourlyCapacity, 10)
          : undefined,
        workingHoursPerDay: newMachineWorkingHours
          ? Math.min(24, Math.max(0.5, parseFloat(newMachineWorkingHours.replace(",", ".")) || 16))
          : 16,
        imageUrl: newMachineImageUrl.trim() || undefined,
        sortOrder: 999,
      });

      void logAuditEvent({
        action: "create",
        module: "system",
        entityLabel: trimmedName,
        summary: `Yeni makine eklendi (${trimmedName} · Bölüm: ${newMachineDepartment})`,
        actor: store.currentUser,
      });

      toast({ title: "Makine Eklendi", description: `"${trimmedName}" başarıyla kaydedildi.` });
      setAddMachineDialogOpen(false);
    } catch (error) {
      toast({
        title: "Makine eklenemedi",
        description: error instanceof Error ? error.message : "Bir hata oluştu.",
        variant: "destructive",
      });
    } finally {
      setIsAddingMachine(false);
    }
  };

  const handleOpenEditDialog = (machine: Machine) => {
    if (!machine.id) return;
    const machineDept = store.departments.find(d => d.name === machine.department);
    const machineHat = machineDept ? store.hats.find(h => h.name === machineDept.hat) : null;
    setEditingMachine(machine);
    setEditedMachineName(machine.name);
    setEditedMachineCategory(machineHat?.category || "");
    setEditedMachineHat(machineDept?.hat || "");
    setEditedMachineDepartment(machine.department);
    setEditedMachineMetricDefs((machine.metricDefinitions || []).map(metric => ({ ...metric })));
    setEditedMachineHourlyCapacity(String(machine.hourlyCapacity || ""));
    setEditedMachineWorkingHours(String(machine.workingHoursPerDay || "16"));
    setEditedMachineImageUrl(machine.imageUrl || "");
    setEditMachineDialogOpen(true);
  };

  const handleUpdateMachine = async () => {
    if (
      !editingMachine ||
      !editedMachineName ||
      !editedMachineDepartment ||
      editedMachineMetricDefs.length === 0
    ) {
      toast({
        title: "Eksik Bilgi",
        description: "Lütfen tüm zorunlu alanları doldurun ve en az bir metrik tanımı ekleyin.",
        variant: "destructive",
      });
      return;
    }
    if (editedMachineMetricDefs.some(def => !def.name.trim())) {
      toast({
        title: "Eksik Metrik Adı",
        description: "Lütfen tüm metrik tanımlarına bir ad verin.",
        variant: "destructive",
      });
      return;
    }

    if (machineSaveLock.current) return;
    machineSaveLock.current = true;
    setIsSavingMachine(true);
    try {
      await store.updateMachine(editingMachine.id!, {
        department: editedMachineDepartment,
        metricDefinitions: editedMachineMetricDefs.map(d => ({ ...d, name: d.name.trim() })),
        metricSchemaRevision: editingMachine.metricSchemaRevision || 0,
        hourlyCapacity: editedMachineHourlyCapacity
          ? parseInt(editedMachineHourlyCapacity, 10)
          : undefined,
        workingHoursPerDay: editedMachineWorkingHours
          ? Math.min(24, Math.max(0.5, parseFloat(editedMachineWorkingHours.replace(",", ".")) || 16))
          : 16,
        imageUrl: editedMachineImageUrl.trim() || undefined,
      });

      void logAuditEvent({
        action: "update",
        module: "system",
        entityId: editingMachine.id,
        entityLabel: editingMachine.name,
        summary: `Makine güncellendi (${editingMachine.name} · Bölüm: ${editedMachineDepartment})`,
        actor: store.currentUser,
      });

      setEditMachineDialogOpen(false);
      setEditingMachine(null);
      toast({ title: "Makine ve bağlı tablo metrikleri güncellendi" });
    } catch (error) {
      toast({
        title: "Makine kaydedilemedi",
        description:
          error instanceof Error ? error.message : "Metrik eşleştirmelerini kontrol edin.",
        variant: "destructive",
      });
    } finally {
      machineSaveLock.current = false;
      setIsSavingMachine(false);
    }
  };

  const handleSaveNewCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      toast({ title: "Hata", description: "Lütfen kategori adını girin.", variant: "destructive" });
      return;
    }
    try {
      await store.addCategory({ name: trimmed, sortOrder: 999 });
      toast({ title: "Kategori Eklendi", description: `"${trimmed}" oluşturuldu.` });
      setAddCategoryDialogOpen(false);
      setNewCategoryName("");
    } catch (error) {
      toast({
        title: "Hata",
        description: error instanceof Error ? error.message : "Kategori eklenemedi.",
        variant: "destructive",
      });
    }
  };

  const handleSaveNewHat = async () => {
    const trimmed = newHatName.trim();
    if (!trimmed || !newHatCategory) {
      toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
      return;
    }
    try {
      await store.addHat({ name: trimmed, category: newHatCategory, sortOrder: 999 });
      toast({ title: "Hat Eklendi", description: `"${trimmed}" oluşturuldu.` });
      setAddHatDialogOpen(false);
      setNewHatName("");
      setNewHatCategoryForNewHat("");
    } catch (error) {
      toast({
        title: "Hata",
        description: error instanceof Error ? error.message : "Hat eklenemedi.",
        variant: "destructive",
      });
    }
  };

  const handleSaveNewDepartment = async () => {
    const trimmed = newDepartmentName.trim();
    if (!trimmed || !newDepartmentHat) {
      toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
      return;
    }
    try {
      await store.addDepartment({ name: trimmed, hat: newDepartmentHat, sortOrder: 999 });
      toast({ title: "Bölüm Eklendi", description: `"${trimmed}" oluşturuldu.` });
      setAddDepartmentDialogOpen(false);
      setNewDepartmentName("");
      setNewDepartmentCategoryForNewDept("");
      setNewDepartmentHatForNewDept("");
    } catch (error) {
      toast({
        title: "Hata",
        description: error instanceof Error ? error.message : "Bölüm eklenemedi.",
        variant: "destructive",
      });
    }
  };

  const handleOpenCopyDialog = (machine: Machine) => {
    setMachineToCopy(machine);
    setNewCopiedMachineName(`${machine.name} - Kopya`);
    setCopyDialogOpen(true);
  };

  const handleConfirmCopy = async () => {
    const trimmed = newCopiedMachineName.trim();
    if (!machineToCopy || !trimmed) {
      toast({
        title: "Hata",
        description: "Lütfen yeni makine için bir ad girin.",
        variant: "destructive",
      });
      return;
    }
    if (norm(trimmed) === norm(machineToCopy.name)) {
      toast({
        title: "Hata",
        description: "Yeni makine adı orijinalinden farklı olmalıdır.",
        variant: "destructive",
      });
      return;
    }

    setIsCopying(true);
    try {
      const result = await store.copyMachine(machineToCopy.id, trimmed);
      if (result.success) {
        toast({
          title: "Kopyalandı",
          description: `"${machineToCopy.name}" makinesi "${trimmed}" olarak kopyalandı.`,
        });
        setCopyDialogOpen(false);
        setMachineToCopy(null);
        setNewCopiedMachineName("");
      } else {
        toast({ title: "Hata", description: result.error, variant: "destructive" });
      }
    } finally {
      setIsCopying(false);
    }
  };

  const renderMachineRow = (
    machine: Machine,
    options?: {
      showOrderButtons?: boolean;
      departmentName?: string;
      machineIndex?: number;
      groupLength?: number;
      showHierarchyColumn?: boolean;
    }
  ) => {
    const meta = deptToHierarchy.get(machine.department);
    return (
      <TableRow key={machine.id} className="hover:bg-muted/40">
        {options?.showOrderButtons && options.departmentName !== undefined && (
          <TableCell className="pl-4 w-[72px]">
            {canEditMachine ? (
              <div className="flex items-center gap-0.5">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() =>
                    handleMoveGroupedItem(
                      orderedMachines,
                      setOrderedMachines,
                      options.departmentName!,
                      options.machineIndex || 0,
                      "up",
                      (k, v) => setHasMachineOrderChanged(prev => ({ ...prev, [k]: v }))
                    )
                  }
                  disabled={(options.machineIndex || 0) === 0}
                >
                  <ArrowUp className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() =>
                    handleMoveGroupedItem(
                      orderedMachines,
                      setOrderedMachines,
                      options.departmentName!,
                      options.machineIndex || 0,
                      "down",
                      (k, v) => setHasMachineOrderChanged(prev => ({ ...prev, [k]: v }))
                    )
                  }
                  disabled={(options.machineIndex || 0) === (options.groupLength || 1) - 1}
                >
                  <ArrowDown className="h-3 w-3" />
                </Button>
              </div>
            ) : (
              <span className="text-xs text-muted-foreground font-mono">
                {(options.machineIndex || 0) + 1}
              </span>
            )}
          </TableCell>
        )}

        <TableCell className="font-medium">
          <div className="flex items-center gap-2.5">
            {machine.imageUrl && <SafeImagePreview url={machine.imageUrl} size={32} />}
            <div className="min-w-0">
              <div className="font-semibold text-sm leading-tight">{machine.name}</div>
              <div className="text-[11px] text-muted-foreground flex items-center gap-2 mt-0.5">
                <span>{(machine.metricDefinitions || []).length} metrik</span>
                {machine.hourlyCapacity ? (
                  <span>· {machine.hourlyCapacity.toLocaleString("tr-TR")} ad/sa</span>
                ) : null}
              </div>
            </div>
          </div>
        </TableCell>

        {options?.showHierarchyColumn && (
          <TableCell className="text-xs text-muted-foreground">
            <div className="font-medium text-foreground">{machine.department}</div>
            <div>
              {meta?.category} / {meta?.hat}
            </div>
          </TableCell>
        )}

        <TableCell>
          <OperatorPickerDropdown
            machine={machine}
            users={sortedUsers}
            disabled={!canEditMachine}
            onChange={newIds => void handleMachineResponsibilityChange(machine.id, newIds)}
          />
        </TableCell>

        <TableCell>
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="font-mono text-xs">
              {machine.workingHoursPerDay || 16} Saat
            </Badge>
          </div>
        </TableCell>

        <TableCell>
          {canEditMachine ? (
            <Select
              value={machine.status}
              onValueChange={val => void handleMachineStatusChange(machine, val as Machine["status"])}
            >
              <SelectTrigger
                className={`h-7 w-[112px] text-xs font-medium border ${
                  machine.status === "Bakımda"
                    ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300"
                }`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Aktif">Aktif</SelectItem>
                <SelectItem value="Bakımda">Bakımda</SelectItem>
              </SelectContent>
            </Select>
          ) : (
            <Badge variant={machine.status === "Bakımda" ? "destructive" : "default"}>
              {machine.status}
            </Badge>
          )}
        </TableCell>

        <TableCell className="text-right pr-4">
          <div className="inline-flex items-center gap-1">
            {canEditMachine && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => handleOpenEditDialog(machine)}
                title="Makineyi Düzenle"
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            )}
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button aria-haspopup="true" size="icon" variant="ghost" className="h-8 w-8">
                  <MoreHorizontal className="h-4 w-4" />
                  <span className="sr-only">Menüyü aç</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => router.push("/maintenance")}>
                  <Wrench className="mr-2 h-4 w-4" />
                  Arıza Bildir
                </DropdownMenuItem>
                {canEditMachine && (
                  <DropdownMenuItem onSelect={() => handleOpenEditDialog(machine)}>
                    <Settings2 className="mr-2 h-4 w-4" />
                    Düzenle & Metrikler
                  </DropdownMenuItem>
                )}
                {canAddMachine && (
                  <DropdownMenuItem onSelect={() => handleOpenCopyDialog(machine)}>
                    <Copy className="mr-2 h-4 w-4" />
                    Kopyala
                  </DropdownMenuItem>
                )}
                {canDeleteMachine && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() =>
                        setPendingDelete({ type: "machine", id: machine.id, name: machine.name })
                      }
                      className="text-destructive focus:bg-destructive/90 focus:text-destructive-foreground"
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Sil
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </TableCell>
      </TableRow>
    );
  };

  const allDataLoaded =
    store.dataLoaded.machines &&
    store.dataLoaded.departments &&
    store.dataLoaded.hats &&
    store.dataLoaded.categories &&
    store.dataLoaded.users &&
    store.currentUser;

  if (!allDataLoaded) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="mx-auto my-12 max-w-md rounded-xl border bg-card p-8 text-center space-y-3">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h1 className="text-lg font-semibold">Yetkisiz Erişim</h1>
        <p className="text-sm text-muted-foreground">
          Makineler & Sorumlular sayfasını görüntülemek için yetkiniz bulunmuyor.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-5">
        {/* Üst Başlık & Aksiyon Butonları */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <Factory className="h-7 w-7 text-primary" />
            Makineler & Sorumlular
          </h1>
          <div className="flex flex-wrap gap-2">
            {canManageCategories && (
              <Button variant="outline" size="sm" onClick={() => setAddCategoryDialogOpen(true)}>
                <Plus className="h-3.5 w-3.5 mr-1" />
                Kategori
              </Button>
            )}
            {canManageHats && (
              <Button variant="outline" size="sm" onClick={() => setAddHatDialogOpen(true)}>
                <Plus className="h-3.5 w-3.5 mr-1" />
                Hat
              </Button>
            )}
            {canManageDepartments && (
              <Button variant="outline" size="sm" onClick={() => setAddDepartmentDialogOpen(true)}>
                <Plus className="h-3.5 w-3.5 mr-1" />
                Bölüm
              </Button>
            )}
            {canAddMachine && (
              <Button size="sm" onClick={() => openAddMachineForContext()}>
                <PlusCircle className="h-4 w-4 mr-1.5" />
                Yeni Makine
              </Button>
            )}
          </div>
        </div>

        {/* Özet KPI Kartları */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Card>
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Toplam Makine</p>
                <p className="text-2xl font-bold tabular-nums">{stats.total}</p>
              </div>
              <Factory className="h-5 w-5 text-primary/70" />
            </CardContent>
          </Card>
          <Card
            className="cursor-pointer hover:border-emerald-400 transition-colors"
            onClick={() => setStatusFilter(s => (s === "Aktif" ? "all" : "Aktif"))}
          >
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Aktif</p>
                <p className="text-2xl font-bold text-emerald-600 tabular-nums">{stats.active}</p>
              </div>
              <Activity className="h-5 w-5 text-emerald-500" />
            </CardContent>
          </Card>
          <Card
            className="cursor-pointer hover:border-rose-400 transition-colors"
            onClick={() => setStatusFilter(s => (s === "Bakımda" ? "all" : "Bakımda"))}
          >
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Bakımda</p>
                <p className="text-2xl font-bold text-rose-600 tabular-nums">{stats.maintenance}</p>
              </div>
              <Wrench className="h-5 w-5 text-rose-500" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Operatörsüz</p>
                <p className="text-2xl font-bold text-amber-600 tabular-nums">{stats.unassigned}</p>
              </div>
              <Users className="h-5 w-5 text-amber-500" />
            </CardContent>
          </Card>
          <Card className="col-span-2 md:col-span-1">
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Saatlik Kapasite</p>
                <p className="text-xl font-bold tabular-nums">
                  {stats.totalHourlyCapacity.toLocaleString("tr-TR")}
                </p>
              </div>
              <Gauge className="h-5 w-5 text-indigo-500" />
            </CardContent>
          </Card>
        </div>

        {/* Arama, Filtre ve Görünüm Kontrol Barı */}
        <Card>
          <CardContent className="p-3 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Makine, bölüm, hat, kategori veya operatör ara..."
                className="pl-8 pr-8 h-9 text-sm"
              />
              {searchQuery && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0.5 top-0.5 h-8 w-8"
                  onClick={() => setSearchQuery("")}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>

            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[160px] h-9 text-xs">
                <SelectValue placeholder="Tüm Kategoriler" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Kategoriler</SelectItem>
                {orderedCategories.map(cat => (
                  <SelectItem key={cat.id} value={cat.name}>
                    {cat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={v => setStatusFilter(v as "all" | "Aktif" | "Bakımda")}
            >
              <SelectTrigger className="w-[130px] h-9 text-xs">
                <SelectValue placeholder="Tüm Durumlar" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Durumlar</SelectItem>
                <SelectItem value="Aktif">Aktif</SelectItem>
                <SelectItem value="Bakımda">Bakımda</SelectItem>
              </SelectContent>
            </Select>

            {isFiltering && (
              <Button
                variant="ghost"
                size="sm"
                className="h-9 text-xs"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("all");
                  setCategoryFilter("all");
                }}
              >
                Filtreyi Temizle
              </Button>
            )}

            <div className="flex items-center gap-1 ml-auto">
              {viewMode === "hierarchy" && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 text-xs"
                    onClick={expandAll}
                    title="Tüm grupları aç"
                  >
                    <ChevronsUpDown className="h-3.5 w-3.5 mr-1" />
                    Aç
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 text-xs"
                    onClick={collapseAll}
                    title="Tüm grupları kapat"
                  >
                    <ChevronsDownUp className="h-3.5 w-3.5 mr-1" />
                    Kapat
                  </Button>
                </>
              )}
              <div className="inline-flex rounded-md border bg-muted/40 p-0.5">
                <Button
                  type="button"
                  size="sm"
                  variant={viewMode === "hierarchy" ? "default" : "ghost"}
                  className="h-8 px-2.5 text-xs"
                  onClick={() => setViewMode("hierarchy")}
                >
                  <Layers className="h-3.5 w-3.5 mr-1" />
                  Hiyerarşi
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={viewMode === "table" ? "default" : "ghost"}
                  className="h-8 px-2.5 text-xs"
                  onClick={() => setViewMode("table")}
                >
                  <LayoutList className="h-3.5 w-3.5 mr-1" />
                  Liste ({flatFilteredMachines.length})
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* DÜZ TABLO GÖRÜNÜMÜ */}
        {viewMode === "table" ? (
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              {flatFilteredMachines.length === 0 ? (
                <div className="py-16 text-center text-sm text-muted-foreground">
                  Filtreye uygun makine bulunamadı.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Makine</TableHead>
                      <TableHead>Konum (Bölüm / Hat)</TableHead>
                      <TableHead>Sorumlu Operatörler</TableHead>
                      <TableHead>Çalışma</TableHead>
                      <TableHead>Durum</TableHead>
                      <TableHead className="pr-4 text-right">Eylemler</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {flatFilteredMachines.map(machine =>
                      renderMachineRow(machine, { showHierarchyColumn: true })
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        ) : (
          /* HİYERARŞİ GÖRÜNÜMÜ */
          <div className="space-y-3">
            {hasCategoryOrderChanged && canManageCategories && (
              <Card className="p-2.5 bg-amber-50 border-amber-300 dark:bg-amber-950/30">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">Kategori sıralaması değiştirildi.</p>
                  <Button
                    size="sm"
                    disabled={savingOrderKey === "category:root"}
                    onClick={() => void handleSaveOrder("category")}
                  >
                    {savingOrderKey === "category:root" && (
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    )}
                    Sıralamayı Kaydet
                  </Button>
                </div>
              </Card>
            )}

            <Accordion
              type="multiple"
              value={isFiltering ? orderedCategories.map(c => c.name) : expandedCategories}
              onValueChange={setExpandedCategories}
              className="space-y-3"
            >
              {orderedCategories
                .filter(cat => categoryFilter === "all" || cat.name === categoryFilter)
                .map((category, index) => {
                  const categoryHats = orderedHats[category.name] || [];
                  const visibleHats = isFiltering
                    ? categoryHats.filter(hat =>
                        (orderedDepartments[hat.name] || []).some(dept =>
                          (orderedMachines[dept.name] || []).some(matchesMachineFilter)
                        )
                      )
                    : categoryHats;

                  if (isFiltering && visibleHats.length === 0) return null;

                  const catMachineCount = categoryHats.reduce(
                    (sum, h) =>
                      sum +
                      (orderedDepartments[h.name] || []).reduce(
                        (dSum, d) =>
                          dSum +
                          (orderedMachines[d.name] || []).filter(matchesMachineFilter).length,
                        0
                      ),
                    0
                  );

                  return (
                    <AccordionItem
                      key={category.id}
                      value={category.name}
                      className="w-full bg-card rounded-xl shadow-sm border px-0"
                    >
                      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                        <AccordionTrigger className="text-lg sm:text-xl font-bold p-0 hover:no-underline flex-grow text-left">
                          <div className="flex items-center gap-2.5">
                            <span>{category.name.toUpperCase()}</span>
                            <Badge variant="secondary" className="text-xs font-normal">
                              {catMachineCount} makine
                            </Badge>
                          </div>
                        </AccordionTrigger>

                        <div className="flex items-center gap-2">
                          <Label className="text-xs text-muted-foreground hidden sm:inline">
                            Sorumlu:
                          </Label>
                          <Select
                            value={category.responsibleUserId || UNASSIGNED_VALUE}
                            disabled={!canManageCategories}
                            onValueChange={userId =>
                              void handleResponsibilityChange("category", category.id, userId)
                            }
                          >
                            <SelectTrigger className="w-[170px] h-8 text-xs">
                              <SelectValue placeholder="Personel Seç" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={UNASSIGNED_VALUE}>— Atanmamış —</SelectItem>
                              {sortedUsers.map(user => (
                                <SelectItem key={user.id} value={user.id}>
                                  {user.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {canManageCategories && (
                          <div className="flex items-center gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() =>
                                handleMoveItem(
                                  orderedCategories,
                                  setOrderedCategories,
                                  index,
                                  "up",
                                  setHasCategoryOrderChanged
                                )
                              }
                              disabled={index === 0}
                            >
                              <ArrowUp className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() =>
                                handleMoveItem(
                                  orderedCategories,
                                  setOrderedCategories,
                                  index,
                                  "down",
                                  setHasCategoryOrderChanged
                                )
                              }
                              disabled={index === orderedCategories.length - 1}
                            >
                              <ArrowDown className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-muted-foreground hover:text-destructive h-8 w-8"
                              onClick={() =>
                                setPendingDelete({
                                  type: "category",
                                  id: category.id,
                                  name: category.name,
                                })
                              }
                              title="Kategoriyi Sil"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                      </div>

                      <AccordionContent className="pt-0 pb-4 px-4 space-y-3">
                        {hasHatOrderChanged[category.name] && canManageHats && (
                          <Card className="p-2 bg-amber-50 border-amber-300 dark:bg-amber-950/30">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-medium">
                                &ldquo;{category.name}&rdquo; kategorisindeki hat sıralaması değişti.
                              </p>
                              <Button
                                size="sm"
                                className="h-7 text-xs"
                                disabled={savingOrderKey === `hat:${category.name}`}
                                onClick={() => void handleSaveOrder("hat", category.name)}
                              >
                                Sıralamayı Kaydet
                              </Button>
                            </div>
                          </Card>
                        )}

                        <Accordion
                          type="multiple"
                          value={isFiltering ? visibleHats.map(h => h.name) : expandedHats}
                          onValueChange={setExpandedHats}
                          className="space-y-2.5"
                        >
                          {visibleHats.map((hat, hatIndex) => {
                            const hatDepts = orderedDepartments[hat.name] || [];
                            const visibleDepts = isFiltering
                              ? hatDepts.filter(dept =>
                                  (orderedMachines[dept.name] || []).some(matchesMachineFilter)
                                )
                              : hatDepts;

                            return (
                              <AccordionItem
                                key={hat.id}
                                value={hat.name}
                                className="w-full border rounded-lg bg-muted/20"
                              >
                                <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                                  <AccordionTrigger className="px-1 py-1 text-base sm:text-lg font-semibold hover:no-underline flex-grow text-left">
                                    {hat.name}
                                  </AccordionTrigger>

                                  <div className="flex items-center gap-2">
                                    <Label className="text-xs text-muted-foreground hidden sm:inline">
                                      Sorumlu:
                                    </Label>
                                    <Select
                                      value={hat.responsibleUserId || UNASSIGNED_VALUE}
                                      disabled={!canManageHats}
                                      onValueChange={userId =>
                                        void handleResponsibilityChange("hat", hat.id, userId)
                                      }
                                    >
                                      <SelectTrigger className="w-[165px] h-8 text-xs">
                                        <SelectValue placeholder="Personel Seç" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value={UNASSIGNED_VALUE}>
                                          — Atanmamış —
                                        </SelectItem>
                                        {sortedUsers.map(user => (
                                          <SelectItem key={user.id} value={user.id}>
                                            {user.name}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  {canManageHats && (
                                    <div className="flex items-center gap-0.5">
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7"
                                        onClick={() =>
                                          handleMoveGroupedItem(
                                            orderedHats,
                                            setOrderedHats,
                                            category.name,
                                            hatIndex,
                                            "up",
                                            (k, v) =>
                                              setHasHatOrderChanged(prev => ({ ...prev, [k]: v }))
                                          )
                                        }
                                        disabled={hatIndex === 0}
                                      >
                                        <ArrowUp className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7"
                                        onClick={() =>
                                          handleMoveGroupedItem(
                                            orderedHats,
                                            setOrderedHats,
                                            category.name,
                                            hatIndex,
                                            "down",
                                            (k, v) =>
                                              setHasHatOrderChanged(prev => ({ ...prev, [k]: v }))
                                          )
                                        }
                                        disabled={hatIndex === categoryHats.length - 1}
                                      >
                                        <ArrowDown className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="text-muted-foreground hover:text-destructive h-7 w-7"
                                        onClick={() =>
                                          setPendingDelete({
                                            type: "hat",
                                            id: hat.id,
                                            name: hat.name,
                                          })
                                        }
                                        title="Hattı Sil"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  )}
                                </div>

                                <AccordionContent className="px-3 pb-3 space-y-2.5 border-t bg-card rounded-b-lg">
                                  {hasDepartmentOrderChanged[hat.name] && canManageDepartments && (
                                    <Card className="p-2 mt-2 bg-amber-50 border-amber-300 dark:bg-amber-950/30">
                                      <div className="flex items-center justify-between gap-2">
                                        <p className="text-xs font-medium">
                                          &ldquo;{hat.name}&rdquo; hattındaki bölüm sıralaması
                                          değişti.
                                        </p>
                                        <Button
                                          size="sm"
                                          className="h-7 text-xs"
                                          disabled={savingOrderKey === `department:${hat.name}`}
                                          onClick={() => void handleSaveOrder("department", hat.name)}
                                        >
                                          Sıralamayı Kaydet
                                        </Button>
                                      </div>
                                    </Card>
                                  )}

                                  <Accordion
                                    type="multiple"
                                    value={
                                      isFiltering ? visibleDepts.map(d => d.name) : expandedDepts
                                    }
                                    onValueChange={setExpandedDepts}
                                    className="space-y-2 pt-2"
                                  >
                                    {visibleDepts.map((department, deptIndex) => {
                                      const deptMachines = (
                                        orderedMachines[department.name] || []
                                      ).filter(matchesMachineFilter);

                                      return (
                                        <AccordionItem
                                          key={department.id}
                                          value={department.name}
                                          className="border rounded-lg"
                                        >
                                          <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                                            <AccordionTrigger className="px-1 py-1 text-sm sm:text-base font-semibold hover:no-underline flex-grow text-left">
                                              <div className="flex items-center gap-2">
                                                <span>{department.name}</span>
                                                <Badge variant="secondary" className="text-xs">
                                                  {deptMachines.length}
                                                </Badge>
                                              </div>
                                            </AccordionTrigger>

                                            {canAddMachine && (
                                              <Button
                                                variant="outline"
                                                size="sm"
                                                className="h-7 text-xs"
                                                onClick={() =>
                                                  openAddMachineForContext(
                                                    category.name,
                                                    hat.name,
                                                    department.name
                                                  )
                                                }
                                              >
                                                <Plus className="h-3 w-3 mr-1" />
                                                Makine
                                              </Button>
                                            )}

                                            <div className="flex items-center gap-1.5">
                                              <Label className="text-xs text-muted-foreground hidden sm:inline">
                                                Sorumlu:
                                              </Label>
                                              <Select
                                                value={
                                                  department.responsibleUserId || UNASSIGNED_VALUE
                                                }
                                                disabled={!canManageDepartments}
                                                onValueChange={userId =>
                                                  void handleResponsibilityChange(
                                                    "department",
                                                    department.id,
                                                    userId
                                                  )
                                                }
                                              >
                                                <SelectTrigger className="w-[160px] h-7 text-xs">
                                                  <SelectValue placeholder="Personel Seç" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                  <SelectItem value={UNASSIGNED_VALUE}>
                                                    — Atanmamış —
                                                  </SelectItem>
                                                  {sortedUsers.map(user => (
                                                    <SelectItem key={user.id} value={user.id}>
                                                      {user.name}
                                                    </SelectItem>
                                                  ))}
                                                </SelectContent>
                                              </Select>
                                            </div>

                                            {canManageDepartments && (
                                              <div className="flex items-center gap-0.5">
                                                <Button
                                                  variant="ghost"
                                                  size="icon"
                                                  className="h-7 w-7"
                                                  onClick={() =>
                                                    handleMoveGroupedItem(
                                                      orderedDepartments,
                                                      setOrderedDepartments,
                                                      hat.name,
                                                      deptIndex,
                                                      "up",
                                                      (k, v) =>
                                                        setHasDepartmentOrderChanged(prev => ({
                                                          ...prev,
                                                          [k]: v,
                                                        }))
                                                    )
                                                  }
                                                  disabled={deptIndex === 0}
                                                >
                                                  <ArrowUp className="h-3.5 w-3.5" />
                                                </Button>
                                                <Button
                                                  variant="ghost"
                                                  size="icon"
                                                  className="h-7 w-7"
                                                  onClick={() =>
                                                    handleMoveGroupedItem(
                                                      orderedDepartments,
                                                      setOrderedDepartments,
                                                      hat.name,
                                                      deptIndex,
                                                      "down",
                                                      (k, v) =>
                                                        setHasDepartmentOrderChanged(prev => ({
                                                          ...prev,
                                                          [k]: v,
                                                        }))
                                                    )
                                                  }
                                                  disabled={deptIndex === hatDepts.length - 1}
                                                >
                                                  <ArrowDown className="h-3.5 w-3.5" />
                                                </Button>
                                                <Button
                                                  variant="ghost"
                                                  size="icon"
                                                  className="text-muted-foreground hover:text-destructive h-7 w-7"
                                                  onClick={() =>
                                                    setPendingDelete({
                                                      type: "department",
                                                      id: department.id,
                                                      name: department.name,
                                                    })
                                                  }
                                                  title="Bölümü Sil"
                                                >
                                                  <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                              </div>
                                            )}
                                          </div>

                                          <AccordionContent className="px-0 pb-0 border-t">
                                            {hasMachineOrderChanged[department.name] &&
                                              canEditMachine && (
                                                <div className="p-2 bg-amber-50 dark:bg-amber-950/30 border-b flex items-center justify-between gap-2">
                                                  <p className="text-xs font-medium">
                                                    &ldquo;{department.name}&rdquo; makine sıralaması
                                                    değişti.
                                                  </p>
                                                  <Button
                                                    size="sm"
                                                    className="h-7 text-xs"
                                                    disabled={
                                                      savingOrderKey ===
                                                      `machine:${department.name}`
                                                    }
                                                    onClick={() =>
                                                      void handleSaveOrder(
                                                        "machine",
                                                        department.name
                                                      )
                                                    }
                                                  >
                                                    Sıralamayı Kaydet
                                                  </Button>
                                                </div>
                                              )}

                                            {deptMachines.length > 0 ? (
                                              <div className="overflow-x-auto">
                                                <Table>
                                                  <TableHeader>
                                                    <TableRow>
                                                      <TableHead className="pl-4 w-[72px]">
                                                        Sıra
                                                      </TableHead>
                                                      <TableHead>Makine</TableHead>
                                                      <TableHead>Sorumlu Operatörler</TableHead>
                                                      <TableHead>Çalışma</TableHead>
                                                      <TableHead>Durum</TableHead>
                                                      <TableHead className="pr-4 text-right">
                                                        Eylemler
                                                      </TableHead>
                                                    </TableRow>
                                                  </TableHeader>
                                                  <TableBody>
                                                    {deptMachines.map((machine, machineIndex) =>
                                                      renderMachineRow(machine, {
                                                        showOrderButtons: !isFiltering,
                                                        departmentName: department.name,
                                                        machineIndex,
                                                        groupLength: deptMachines.length,
                                                      })
                                                    )}
                                                  </TableBody>
                                                </Table>
                                              </div>
                                            ) : (
                                              <div className="px-6 py-4 text-xs text-center text-muted-foreground">
                                                Bu bölümde henüz makine yok.
                                              </div>
                                            )}
                                          </AccordionContent>
                                        </AccordionItem>
                                      );
                                    })}
                                  </Accordion>
                                </AccordionContent>
                              </AccordionItem>
                            );
                          })}
                        </Accordion>
                      </AccordionContent>
                    </AccordionItem>
                  );
                })}
            </Accordion>
          </div>
        )}
      </div>

      {/* Silme Onay Penceresi */}
      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={open => !open && !isDeleting && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Silme İşlemini Onaylayın</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{pendingDelete?.name}</strong> kaydını silmek istediğinize emin misiniz? Bu
              işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>İptal</AlertDialogCancel>
            <AlertDialogAction
              onClick={e => {
                e.preventDefault();
                void confirmDelete();
              }}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              Evet, Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Yeni Kategori Dialog */}
      <Dialog open={isAddCategoryDialogOpen} onOpenChange={setAddCategoryDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Yeni Kategori Ekle</DialogTitle>
            <DialogDescription>Yeni bir ana kategori ekleyin (örn: 9mm, 5.56mm).</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-3">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="category-name" className="text-right">
                Kategori Adı
              </Label>
              <Input
                id="category-name"
                value={newCategoryName}
                onChange={e => setNewCategoryName(e.target.value)}
                placeholder="örn: 7.62mm"
                className="col-span-3"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddCategoryDialogOpen(false)}>
              İptal
            </Button>
            <Button type="button" onClick={() => void handleSaveNewCategory()}>
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Yeni Hat Dialog */}
      <Dialog open={isAddHatDialogOpen} onOpenChange={setAddHatDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Yeni Hat Ekle</DialogTitle>
            <DialogDescription>
              Mevcut bir kategorinin altına yeni bir üretim hattı ekleyin.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-3">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label className="text-right">Kategori</Label>
              <Select value={newHatCategory} onValueChange={setNewHatCategoryForNewHat}>
                <SelectTrigger className="col-span-3">
                  <SelectValue placeholder="Kategori Seçin" />
                </SelectTrigger>
                <SelectContent>
                  {orderedCategories.map(cat => (
                    <SelectItem key={cat.id} value={cat.name}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="hat-name" className="text-right">
                Hat Adı
              </Label>
              <Input
                id="hat-name"
                value={newHatName}
                onChange={e => setNewHatName(e.target.value)}
                placeholder="örn: Kovan Hattı"
                className="col-span-3"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddHatDialogOpen(false)}>
              İptal
            </Button>
            <Button type="button" onClick={() => void handleSaveNewHat()}>
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Yeni Bölüm Dialog */}
      <Dialog open={isAddDepartmentDialogOpen} onOpenChange={setAddDepartmentDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Yeni Bölüm Ekle</DialogTitle>
            <DialogDescription>Mevcut bir hattın altına yeni bir bölüm ekleyin.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-3">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label className="text-right">Kategori</Label>
              <Select
                value={newDepartmentCategoryForNewDept}
                onValueChange={v => {
                  setNewDepartmentCategoryForNewDept(v);
                  setNewDepartmentHatForNewDept("");
                }}
              >
                <SelectTrigger className="col-span-3">
                  <SelectValue placeholder="Kategori Seçin" />
                </SelectTrigger>
                <SelectContent>
                  {orderedCategories.map(cat => (
                    <SelectItem key={cat.id} value={cat.name}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label className="text-right">Hat</Label>
              <Select
                value={newDepartmentHat}
                onValueChange={setNewDepartmentHatForNewDept}
                disabled={!newDepartmentCategoryForNewDept}
              >
                <SelectTrigger className="col-span-3">
                  <SelectValue
                    placeholder={
                      newDepartmentCategoryForNewDept ? "Hat Seçin" : "Önce Kategori Seçin"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {hatsForNewDepartment.map(hat => (
                    <SelectItem key={hat.id} value={hat.name}>
                      {hat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="department-name" className="text-right">
                Bölüm Adı
              </Label>
              <Input
                id="department-name"
                value={newDepartmentName}
                onChange={e => setNewDepartmentName(e.target.value)}
                placeholder="örn: Kovan Pres"
                className="col-span-3"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddDepartmentDialogOpen(false)}>
              İptal
            </Button>
            <Button type="button" onClick={() => void handleSaveNewDepartment()}>
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Yeni Makine Ekle Dialog (Sabit Footer + İç Kaydırma) */}
      <Dialog open={isAddMachineDialogOpen} onOpenChange={setAddMachineDialogOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col p-0">
          <DialogHeader className="px-6 pt-6 pb-2">
            <DialogTitle>Yeni Makine Ekle</DialogTitle>
            <DialogDescription>
              Makine bilgilerini ve üretim metriklerini tanımlayın.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-6 py-3 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="new-machine-name">Makine Adı *</Label>
                <Input
                  id="new-machine-name"
                  value={newMachineName}
                  onChange={e => setNewMachineName(e.target.value)}
                  placeholder="örn: CUP 9MM"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Kategori *</Label>
                <Select
                  value={newMachineCategory}
                  onValueChange={value => {
                    setNewMachineCategory(value);
                    setNewMachineHat("");
                    setNewMachineDepartment("");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Kategori Seçin" />
                  </SelectTrigger>
                  <SelectContent>
                    {orderedCategories.map(cat => (
                      <SelectItem key={cat.id} value={cat.name}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Hat *</Label>
                <Select
                  value={newMachineHat}
                  onValueChange={value => {
                    setNewMachineHat(value);
                    setNewMachineDepartment("");
                  }}
                  disabled={!newMachineCategory}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={newMachineCategory ? "Hat Seçin" : "Önce Kategori Seçin"}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {hatsForNewMachine.map(hat => (
                      <SelectItem key={hat.id} value={hat.name}>
                        {hat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Bölüm *</Label>
                <Select
                  value={newMachineDepartment}
                  onValueChange={setNewMachineDepartment}
                  disabled={!newMachineHat}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={newMachineHat ? "Bölüm Seçin" : "Önce Hat Seçin"}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {departmentsForNewMachine.map(dep => (
                      <SelectItem key={dep.id} value={dep.name}>
                        {dep.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-capacity">Saatlik Kapasite</Label>
                <Input
                  id="new-capacity"
                  type="number"
                  min={0}
                  value={newMachineHourlyCapacity}
                  onChange={e => setNewMachineHourlyCapacity(e.target.value)}
                  placeholder="örn: 1000"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="new-working-hours">Günlük Çalışma (Saat)</Label>
                  <div className="flex gap-1">
                    {["8", "16", "24"].map(h => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setNewMachineWorkingHours(h)}
                        className={`px-1.5 py-0.5 text-[11px] rounded border ${
                          newMachineWorkingHours === h
                            ? "bg-primary text-primary-foreground border-primary"
                            : "text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {h}s
                      </button>
                    ))}
                  </div>
                </div>
                <Input
                  id="new-working-hours"
                  type="number"
                  min={0.5}
                  max={24}
                  step="0.5"
                  value={newMachineWorkingHours}
                  onChange={e => setNewMachineWorkingHours(e.target.value)}
                  placeholder="örn: 16 veya 12.5"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-image-url">Görsel URL (Opsiyonel)</Label>
                <Input
                  id="new-image-url"
                  value={newMachineImageUrl}
                  onChange={e => setNewMachineImageUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
            </div>

            {newMachineImageUrl.trim() && (
              <div>
                <SafeImagePreview url={newMachineImageUrl} size={88} />
              </div>
            )}

            <MetricDefinitionsEditor
              definitions={newMachineMetricDefs}
              setDefinitions={setNewMachineMetricDefs}
            />
          </div>
          <DialogFooter className="px-6 py-4 border-t bg-muted/20">
            <Button
              variant="outline"
              onClick={() => setAddMachineDialogOpen(false)}
              disabled={isAddingMachine}
            >
              İptal
            </Button>
            <Button type="button" onClick={() => void handleSaveNewMachine()} disabled={isAddingMachine}>
              {isAddingMachine && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Makineyi Düzenle Dialog (Sabit Footer + İç Kaydırma) */}
      <Dialog open={isEditMachineDialogOpen} onOpenChange={setEditMachineDialogOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col p-0">
          <DialogHeader className="px-6 pt-6 pb-2">
            <DialogTitle>Makineyi Düzenle — {editedMachineName}</DialogTitle>
            <DialogDescription>
              Makine adı, ilişkili üretim verilerinin bütünlüğü için değiştirilemez.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-6 py-3 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Kategori *</Label>
                <Select
                  value={editedMachineCategory}
                  onValueChange={value => {
                    setEditedMachineCategory(value);
                    setEditedMachineHat("");
                    setEditedMachineDepartment("");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Kategori Seçin" />
                  </SelectTrigger>
                  <SelectContent>
                    {orderedCategories.map(cat => (
                      <SelectItem key={cat.id} value={cat.name}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Hat *</Label>
                <Select
                  value={editedMachineHat}
                  onValueChange={value => {
                    setEditedMachineHat(value);
                    setEditedMachineDepartment("");
                  }}
                  disabled={!editedMachineCategory}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={editedMachineCategory ? "Hat Seçin" : "Önce Kategori Seçin"}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {hatsForEditedMachine.map(hat => (
                      <SelectItem key={hat.id} value={hat.name}>
                        {hat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Bölüm *</Label>
                <Select
                  value={editedMachineDepartment}
                  onValueChange={setEditedMachineDepartment}
                  disabled={!editedMachineHat}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={editedMachineHat ? "Bölüm Seçin" : "Önce Hat Seçin"}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {departmentsForEditedMachine.map(dep => (
                      <SelectItem key={dep.id} value={dep.name}>
                        {dep.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-capacity">Saatlik Kapasite</Label>
                <Input
                  id="edit-capacity"
                  type="number"
                  min={0}
                  value={editedMachineHourlyCapacity}
                  onChange={e => setEditedMachineHourlyCapacity(e.target.value)}
                  placeholder="örn: 1000"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="edit-working-hours">Günlük Çalışma (Saat)</Label>
                  <div className="flex gap-1">
                    {["8", "16", "24"].map(h => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setEditedMachineWorkingHours(h)}
                        className={`px-1.5 py-0.5 text-[11px] rounded border ${
                          editedMachineWorkingHours === h
                            ? "bg-primary text-primary-foreground border-primary"
                            : "text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {h}s
                      </button>
                    ))}
                  </div>
                </div>
                <Input
                  id="edit-working-hours"
                  type="number"
                  min={0.5}
                  max={24}
                  step="0.5"
                  value={editedMachineWorkingHours}
                  onChange={e => setEditedMachineWorkingHours(e.target.value)}
                  placeholder="örn: 16 veya 12.5"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-image-url">Görsel URL (Opsiyonel)</Label>
                <Input
                  id="edit-image-url"
                  value={editedMachineImageUrl}
                  onChange={e => setEditedMachineImageUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
            </div>

            {editedMachineImageUrl.trim() && (
              <div>
                <SafeImagePreview url={editedMachineImageUrl} size={88} />
              </div>
            )}

            <MetricDefinitionsEditor
              definitions={editedMachineMetricDefs}
              setDefinitions={setEditedMachineMetricDefs}
            />
          </div>
          <DialogFooter className="px-6 py-4 border-t bg-muted/20">
            <Button
              variant="outline"
              onClick={() => setEditMachineDialogOpen(false)}
              disabled={isSavingMachine}
            >
              İptal
            </Button>
            <Button type="button" disabled={isSavingMachine} onClick={() => void handleUpdateMachine()}>
              {isSavingMachine && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              {isSavingMachine ? "Kaydediliyor…" : "Kaydet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Makine Kopyala Dialog */}
      <Dialog open={isCopyDialogOpen} onOpenChange={setCopyDialogOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Makineyi Kopyala</DialogTitle>
            <DialogDescription>
              &ldquo;{machineToCopy?.name}&rdquo; makinesinin tüm metrik ve ayarlarıyla yeni bir
              kopyasını oluşturun.
            </DialogDescription>
          </DialogHeader>
          <div className="py-3 space-y-2">
            <Label htmlFor="copy-name">Yeni Makine Adı *</Label>
            <Input
              id="copy-name"
              value={newCopiedMachineName}
              onChange={e => setNewCopiedMachineName(e.target.value)}
              placeholder="Yeni makine adı"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCopyDialogOpen(false)}
              disabled={isCopying}
            >
              İptal
            </Button>
            <Button type="button" onClick={() => void handleConfirmCopy()} disabled={isCopying}>
              {isCopying && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              Kopyala
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
