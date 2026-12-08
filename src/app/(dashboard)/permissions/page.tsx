"use client"
import { normalizeTaskPermissions } from '@/lib/task-permissions';
import { RegistrationRequests } from '@/components/registration-requests';
import { AdminPageAccessPanel } from '@/components/admin-page-access-panel';

import * as React from "react"
import { canManageLowerRole, mergeRolePermissionEdits } from '@/lib/role-hierarchy';
import { normalizeIncomingQualityPermissions } from '@/lib/incoming-quality-permissions';
import { useStore, type User, type Role } from "@/lib/store"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { MoreHorizontal, Loader2, Save, Trash2, PlusCircle, ArrowUp, ArrowDown } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useToast } from "@/hooks/use-toast"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { type Permission, permissionGroups } from "@/lib/permissions"
import { cn } from "@/lib/utils"
import _ from 'lodash';

const legacyShipmentPermissionIds: Permission[] = [
  'view_general_shipments',
  'create_shipments',
  'edit_shipments',
  'delete_shipments',
  'complete_shipment_production',
  'review_shipments',
  'dispatch_shipments_to_warehouse',
  'complete_shipments_exit',
  'revert_shipment_workflow',
];

const normalizeShipmentPermissions = (permissions: Role['permissions']): Role['permissions'] => {
  const normalized = { ...permissions };
  if (permissions.manage_shipments === true) {
    legacyShipmentPermissionIds.forEach(permission => {
      if (normalized[permission] === undefined) normalized[permission] = true;
    });
  }
  return normalized;
};


export default function PermissionsPage() {
  const { 
    users, 
    roles,
    addUser, 
    updateUser,
    deleteUser, 
    currentUser, 
    updateUserMachineAuth, 
    updateUserCustomPermissions,
    machines,
    addRole,
    deleteRole,
    updateRolePermissions,
    updateRoleOrder,
    updateRoleColor,
    hasPermission,
    dataLoaded,
    fetchUsers,
    fetchRoles,
    fetchMachines,
  } = useStore();
  const { toast } = useToast();

  React.useEffect(() => {
    if (!hasPermission('view_permissions')) return;
    fetchUsers();
    fetchRoles();
    fetchMachines();
  }, [fetchUsers, fetchRoles, fetchMachines, hasPermission]);

  const machineNameList = React.useMemo(() => [...new Set(machines.map(m => m.name))].sort(), [machines]);
  
  const canViewUsers = hasPermission('view_permissions') && hasPermission('view_users');
  const canAddUser = hasPermission('add_user');
  const canEditUser = hasPermission('edit_user');
  const canDeleteUser = hasPermission('delete_user');
  const canAssignMachines = hasPermission('assign_machine_auth');
  const canManageRoles = hasPermission('view_permissions') && hasPermission('manage_roles');
  const canEditRole = (roleId: string) => canManageRoles && canManageLowerRole(currentUser, roleId, roles);
  const canEditTarget = (user: User) => canManageLowerRole(currentUser, user.role, roles);
  const canGrantPermission = (permission: Permission) => currentUser?.role === 'Admin' || (permission !== 'use_qc_autofill' && hasPermission(permission) && permission !== 'view_qc_measurement_times');

  // Custom Permissions Dialog State
  const [isCustomPermissionsDialogOpen, setCustomPermissionsDialogOpen] = React.useState(false);
  const [selectedUserForCustomPerms, setSelectedUserForCustomPerms] = React.useState<User | null>(null);
  const [tempCustomPermissions, setTempCustomPermissions] = React.useState<Partial<Record<Permission, boolean>>>({});

  // Auth Dialog State
  const [isAuthDialogOpen, setAuthDialogOpen] = React.useState(false);
  const [selectedUserForAuth, setSelectedUserForAuth] = React.useState<User | null>(null);
  const [tempAssignedMachines, setTempAssignedMachines] = React.useState<string[]>([]);

  // State for viewing assigned machines
  const [isViewAuthDialogOpen, setViewAuthDialogOpen] = React.useState(false);
  const [viewingUser, setViewingUser] = React.useState<User | null>(null);
  
  // New User Dialog State
  const [isNewUserDialogOpen, setNewUserDialogOpen] = React.useState(false);
  const [newUserName, setNewUserName] = React.useState("");
  const [newUserEmail, setNewUserEmail] = React.useState("");
  const [newUserRole, setNewUserRole] = React.useState<string>("");
  const [newUserPassword, setNewUserPassword] = React.useState("");
  const [newUserLoginId, setNewUserLoginId] = React.useState("");


  // Edit User Dialog State
  const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<User | null>(null);
  const [editedName, setEditedName] = React.useState("");
  const [editedRole, setEditedRole] = React.useState<string>("");
  const [editedAvatar, setEditedAvatar] = React.useState("");
  const [editedLoginId, setEditedLoginId] = React.useState("");
  
  // Delete Dialog State
  const [isDeleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [userToDelete, setUserToDelete] = React.useState<User | null>(null);

  // Role Management State
  const [isNewRoleDialogOpen, setNewRoleDialogOpen] = React.useState(false);
  const [isDeleteRoleDialogOpen, setDeleteRoleDialogOpen] = React.useState(false);
  const [newRoleName, setNewRoleName] = React.useState("");
  const [roleToDelete, setRoleToDelete] = React.useState<Role | null>(null);

  // Hover Highlight matrix states
  const [hoveredRow, setHoveredRow] = React.useState<string | null>(null);
  const [hoveredCol, setHoveredCol] = React.useState<string | null>(null);


  // Centralized state for all roles' permissions and order
  const [initialPermissions, setInitialPermissions] = React.useState<Record<string, Role['permissions']>>({});
  const [modifiedPermissions, setModifiedPermissions] = React.useState<Record<string, Role['permissions']>>({});
  const [orderedRoles, setOrderedRoles] = React.useState<Role[]>([]);
  const [hasRoleOrderChanged, setHasRoleOrderChanged] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);

  const hasPermissionChanges = React.useMemo(() => !_.isEqual(initialPermissions, modifiedPermissions), [initialPermissions, modifiedPermissions]);
  const hasChanges = hasPermissionChanges || hasRoleOrderChanged;

  // Initialize and sync state when roles from store change
  React.useEffect(() => {
    // Realtime snapshots arrive while a save is in progress. Do not replace
    // the user's draft with that intermediate snapshot.
    if (roles.length > 0 && !isSaving && !hasChanges) {
      const sorted = [...roles].sort((a,b) => Number(a.sortOrder) - Number(b.sortOrder) || a.id.localeCompare(b.id));
      setOrderedRoles(sorted);

      const perms = roles.reduce((acc, role) => {
        acc[role.id] = normalizeTaskPermissions(normalizeIncomingQualityPermissions(normalizeShipmentPermissions(role.permissions || {})));
        return acc;
      }, {} as Record<string, Role['permissions']>);
      setInitialPermissions(_.cloneDeep(perms));
      setModifiedPermissions(_.cloneDeep(perms));
      setHasRoleOrderChanged(false);
    }
  }, [roles, isSaving, hasChanges]);

  const handlePermissionChange = (roleId: string, permissionId: Permission, checked: boolean) => {
    if (!canEditRole(roleId) || !canGrantPermission(permissionId)) return;
    setModifiedPermissions(prev => ({
      ...prev,
      [roleId]: {
        ...(prev[roleId] || {}),
        [permissionId]: checked,
      }
    }));
  };
  
  const handleSaveAllRoles = async () => {
    if (!canManageRoles) return;
    setIsSaving(true);
    try {
      const rolesToSave = orderedRoles.map(role => ({
        ...role,
        // Admin permissions remain untouched; all other role permissions and
        // their order are saved together in one Firestore batch.
        permissions: role.id === 'Admin'
          ? role.permissions
          : canEditRole(role.id) ? mergeRolePermissionEdits(role.permissions || {}, initialPermissions[role.id] || {}, modifiedPermissions[role.id] || {}) : role.permissions,
      }));
      await updateRoleOrder(rolesToSave);

      const nextPermissions = rolesToSave.reduce((acc, role) => {
        acc[role.id] = normalizeTaskPermissions(normalizeIncomingQualityPermissions(normalizeShipmentPermissions(role.permissions || {})));
        return acc;
      }, {} as Record<string, Role['permissions']>);
      setOrderedRoles(rolesToSave);
      setInitialPermissions(_.cloneDeep(nextPermissions));
      setModifiedPermissions(_.cloneDeep(nextPermissions));
      setHasRoleOrderChanged(false);

      toast({
        title: "Başarılı",
        description: "Rol ve yetki değişiklikleri kaydedildi."
      });
    } catch (error) {
       toast({
        title: "Hata",
        description: "Değişiklikler kaydedilirken bir hata oluştu.",
        variant: "destructive",
      });
    } finally {
        setIsSaving(false);
    }
  };

  const handleMoveRole = (index: number, direction: 'up' | 'down') => {
    if (currentUser?.role !== 'Admin') return;
    const newList = [...orderedRoles];
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= newList.length) return;
    [newList[index], newList[newIndex]] = [newList[newIndex], newList[index]];
    setOrderedRoles(newList);
    setHasRoleOrderChanged(true);
  };

   const handleOpenCustomPermissionsDialog = (user: User) => {
     if (!canManageRoles || !canEditTarget(user)) return;
     setSelectedUserForCustomPerms(user);
     setTempCustomPermissions(user.customPermissions || {});
     setCustomPermissionsDialogOpen(true);
   };

   const handleCustomPermissionChange = (permId: Permission, value: 'inherit' | 'allow' | 'deny') => {
     if (!canGrantPermission(permId)) return;
     setTempCustomPermissions(prev => {
       const updated = { ...prev };
       if (value === 'inherit') {
         delete updated[permId];
       } else {
         updated[permId] = value === 'allow';
       }
       return updated;
     });
   };

   const handleSaveCustomPermissions = async () => {
     if (!selectedUserForCustomPerms || !selectedUserForCustomPerms.id) return;
     try {
     await updateUserCustomPermissions(selectedUserForCustomPerms.id, tempCustomPermissions);
     setCustomPermissionsDialogOpen(false);
     setSelectedUserForCustomPerms(null);
     toast({
         title: "Başarılı",
         description: "Kullanıcıya özel yetki istisnaları kaydedildi.",
     });
     } catch (error) { toast({ title: "Yetki kaydedilemedi", description: error instanceof Error ? error.message : "Tekrar deneyin.", variant: "destructive" }); }
   };

  const handleOpenAuthDialog = (user: User) => {
    if (!canAssignMachines || !canEditTarget(user)) return;
    setSelectedUserForAuth(user);
    setTempAssignedMachines(user.assignedMachines || []);
    setAuthDialogOpen(true);
  }

  const handleOpenViewAuthDialog = (user: User) => {
    setViewingUser(user);
    setViewAuthDialogOpen(true);
  };

  const handleMachineCheckboxChange = (machineName: string, checked: boolean | 'indeterminate') => {
      setTempAssignedMachines(prev => 
        checked ? [...prev, machineName] : prev.filter(m => m !== machineName)
      );
  }

  const handleSaveMachineAuth = async () => {
    if (!selectedUserForAuth || !selectedUserForAuth.id) return;
    try {
    await updateUserMachineAuth(selectedUserForAuth.id, tempAssignedMachines);
    setAuthDialogOpen(false);
    setSelectedUserForAuth(null);
    setTempAssignedMachines([]);
    toast({
        title: "Başarılı",
        description: "Kullanıcı yetkileri güncellendi.",
    });
    } catch (error) { toast({ title: "Makine yetkisi kaydedilemedi", description: error instanceof Error ? error.message : "Tekrar deneyin.", variant: "destructive" }); }
  }

  const handleAddNewUser = async () => {
    if (!newUserName || !newUserEmail || !newUserRole || !newUserPassword) {
      toast({ title: "Hata", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
      return;
    }
    const result = await addUser({
      name: newUserName,
      email: newUserEmail,
      role: newUserRole,
      password_DO_NOT_USE_IN_REAL_APP: newUserPassword,
      loginId: newUserLoginId || undefined,
    });

    if (result.success) {
        setNewUserDialogOpen(false);
        setNewUserName("");
        setNewUserEmail("");
        setNewUserRole("");
        setNewUserPassword("");
        setNewUserLoginId("");
        toast({ title: "Başarılı", description: "Yeni kullanıcı eklendi." });
    } else {
        toast({ title: "Hata", description: result.error, variant: "destructive" });
    }
  };

  const handleOpenEditDialog = (user: User) => {
    setEditingUser(user);
    setEditedName(user.name);
    setEditedRole(user.role);
    setEditedAvatar(user.avatar || "");
    setEditedLoginId(user.loginId || "");
    setEditDialogOpen(true);
  };

  const handleUpdateUser = async () => {
    if (!editingUser || !editedName || !editedRole || !editingUser.id) return;
    if (editedRole !== editingUser.role && !canManageRoles) {
      toast({ title: "Yetkisiz İşlem", description: "Kullanıcı rolünü değiştirmek için rol yönetme yetkisi gerekir.", variant: "destructive" });
      return;
    }
    try {
      await updateUser(editingUser.id, {
        name: editedName,
        role: editedRole,
        avatar: editedAvatar,
        loginId: editedLoginId,
      });
      setEditDialogOpen(false);
      setEditingUser(null);
      toast({ title: "Başarılı", description: "Kullanıcı bilgileri güncellendi." });
    } catch (error: any) {
      toast({ title: "Hata", description: error?.message || "Kullanıcı güncellenemedi.", variant: "destructive" });
    }
  };
  
  const handleDeleteClick = (user: User) => {
    setUserToDelete(user);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!userToDelete) return;
    const result = await deleteUser(userToDelete.id);
    if (result.success) {
      toast({
        title: "Başarılı",
        description: `Kullanıcı "${userToDelete.name}" başarıyla silindi.`
      });
    } else {
      toast({
        title: "Hata",
        description: result.error,
        variant: "destructive"
      });
    }
    setDeleteDialogOpen(false);
    setUserToDelete(null);
  };

  const handleAddNewRole = async () => {
    if (!newRoleName.trim()) {
        toast({ title: "Hata", description: "Lütfen bir rol adı girin.", variant: "destructive" });
        return;
    }
    const result = await addRole(newRoleName.trim());
    if (result.success) {
        setNewRoleDialogOpen(false);
        setNewRoleName("");
        toast({ title: "Başarılı", description: `"${newRoleName.trim()}" rolü eklendi.` });
    } else {
        toast({ title: "Hata", description: result.error, variant: "destructive" });
    }
  }

  const handleDeleteRoleClick = (role: Role) => {
      if (['Admin', 'Operatör', 'Yönetici', 'CEO', 'ÜRETİM DİREKTÖRÜ'].includes(role.id)) {
          toast({ title: "İşlem Reddedildi", description: "Bu temel rol silinemez.", variant: "destructive" });
          return;
      }
      setRoleToDelete(role);
      setDeleteRoleDialogOpen(true);
  };

  const handleConfirmDeleteRole = async () => {
      if (!roleToDelete) return;
      const result = await deleteRole(roleToDelete.id);
      if (result.success) {
          toast({ title: "Başarılı", description: `"${roleToDelete.id}" rolü silindi.` });
      } else {
          toast({ title: "Hata", description: result.error, variant: "destructive" });
      }
      setDeleteRoleDialogOpen(false);
      setRoleToDelete(null);
  }
  
  const sortedUsers = [...users].sort((a, b) => {
    const idxA = orderedRoles.findIndex(r => r.id === a.role);
    const idxB = orderedRoles.findIndex(r => r.id === b.role);
    const roleA = idxA === -1 ? 999 : idxA;
    const roleB = idxB === -1 ? 999 : idxB;
    if (roleA !== roleB) {
      return roleA - roleB;
    }
    return a.name.localeCompare(b.name);
  });

  const allDataLoaded = currentUser && (!hasPermission('view_permissions') || (dataLoaded.users && dataLoaded.roles && dataLoaded.machines));

  if (!allDataLoaded) {
    return (
        <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  if (!hasPermission('view_permissions') && !hasPermission('view_registration_requests')) {
    return <div className="p-8 text-center">Bu sayfayı görüntülemek için yetkiniz bulunmamaktadır.</div>;
  }

  const isAdmin = currentUser?.role === 'Admin';

  return (
    <>
      <div className="flex flex-col gap-8">
        <div>
          <h1 className="text-3xl font-bold">Yetki Yönetimi</h1>
          <p className="text-muted-foreground">
            Kullanıcıları yönetin, rollerini ve rollerin uygulama içi yetkilerini düzenleyin.
          </p>
        </div>

        <Tabs defaultValue={canViewUsers ? 'users' : canManageRoles ? 'roles' : 'requests'}>
          <TabsList className="flex h-auto w-full flex-wrap justify-start">
            <TabsTrigger value="users" disabled={!canViewUsers}>Kullanıcılar</TabsTrigger>
            <TabsTrigger value="roles" disabled={!canManageRoles}>Roller ve Yetkiler</TabsTrigger>
            {hasPermission('view_registration_requests') && <TabsTrigger value="requests">Kayıt Talepleri</TabsTrigger>}
            {isAdmin && <TabsTrigger value="pages">Sayfa Yönetimi</TabsTrigger>}
          </TabsList>
          {hasPermission('view_registration_requests') && <TabsContent value="requests"><RegistrationRequests /></TabsContent>}
          {isAdmin && <TabsContent value="pages"><AdminPageAccessPanel /></TabsContent>}
          <TabsContent value="users">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-7">
                <div>
                  <CardTitle>Kullanıcı Listesi</CardTitle>
                  <CardDescription>
                    Tüm sistem kullanıcıları ve rolleri.
                  </CardDescription>
                </div>
                {canAddUser && (
                  <Button onClick={() => setNewUserDialogOpen(true)}>
                    <PlusCircle className="mr-2 h-4 w-4" /> Yeni Kullanıcı Ekle
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                  <Table>
                      <TableHeader>
                          <TableRow>
                          <TableHead>Kullanıcı</TableHead>
                          {isAdmin && <TableHead>Giriş ID</TableHead>}
                          <TableHead>Rol</TableHead>
                          <TableHead>Yetkili Makineler</TableHead>
                          <TableHead>Son Giriş</TableHead>
                          <TableHead className="text-right">Eylemler</TableHead>
                          </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sortedUsers.map((user) => (
                          <TableRow key={user.id}>
                              <TableCell>
                                  <div className="flex items-center gap-3">
                                      <Avatar className="h-12 w-12">
                                          <AvatarImage src={user.avatar} data-ai-hint="person" />
                                          <AvatarFallback>{user.fallback}</AvatarFallback>
                                      </Avatar>
                                      <div>
                                          <p className="font-medium">{user.name}</p>
                                          <p className="text-sm text-muted-foreground">{user.email}</p>
                                      </div>
                                  </div>
                              </TableCell>
                              {isAdmin && (
                                <TableCell>
                                  <Badge variant="outline">{user.loginId || 'Tanımlanmamış'}</Badge>
                                </TableCell>
                              )}
                              <TableCell>
                                {(() => {
                                  const rColor = orderedRoles.find(r => r.id === user.role)?.color;
                                  return (
                                    <Badge 
                                        style={rColor ? { backgroundColor: rColor, color: '#ffffff' } : undefined}
                                        className={cn(!rColor && {
                                            "bg-yellow-500 text-black hover:bg-yellow-400 border-yellow-600": user.role === 'CEO',
                                            "bg-purple-600 text-white hover:bg-purple-500 border-purple-700": user.role === 'ÜRETİM DİREKTÖRÜ',
                                            "bg-green-800 text-white hover:bg-green-700 border-green-900": user.role === 'Admin',
                                            "bg-blue-800 text-white hover:bg-blue-700 border-blue-900": user.role === 'Yönetici',
                                            "bg-teal-600 text-white hover:bg-teal-500 border-teal-700": user.role === 'Mühendis',
                                            "bg-gray-900 text-white hover:bg-gray-800 border-gray-950": user.role === 'Usta',
                                            "bg-rose-800 text-white hover:bg-rose-700 border-rose-900": user.role === 'Kalite Kontrol Teknisyeni',
                                            "bg-indigo-600 text-white hover:bg-indigo-500 border-indigo-700": user.role === 'Kimyasal Üretim Kalite',
                                            "bg-gray-200 text-gray-800 border-gray-400 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-500": user.role === 'Operatör',
                                        })}
                                    >
                                        {user.role}
                                    </Badge>
                                  );
                                })()}
                              </TableCell>
                                <TableCell>
                                <Badge
                                  variant="outline"
                                  className="cursor-pointer transition-colors hover:bg-muted"
                                  onClick={() => handleOpenViewAuthDialog(user)}
                                >
                                  {user.role === 'Admin' ? 'Tümü' : `${user.assignedMachines?.length || 0} Makine`}
                                </Badge>
                              </TableCell>
                              <TableCell>{user.lastLogin}</TableCell>
                                <TableCell className="text-right">
                                {(currentUser.id !== user.id || currentUser.role === 'Admin') && canEditTarget(user) && (
                                    <DropdownMenu modal={false}>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon">
                                            <MoreHorizontal className="h-4 w-4" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                        {canEditUser && (
                                            <DropdownMenuItem onSelect={() => handleOpenEditDialog(user)}>
                                                Düzenle
                                            </DropdownMenuItem>
                                        )}
                                        {canManageRoles && user.role !== 'Admin' && (
                                            <DropdownMenuItem onSelect={() => handleOpenCustomPermissionsDialog(user)}>
                                                Kişisel Yetkileri Düzenle
                                            </DropdownMenuItem>
                                        )}
                                        {canAssignMachines && user.role !== 'Admin' && (
                                            <DropdownMenuItem onSelect={() => handleOpenAuthDialog(user)}>
                                                Makine Yetkisi Ver
                                            </DropdownMenuItem>
                                        )}
                                        {canDeleteUser && currentUser.id !== user.id && (
                                            <>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem className="text-destructive focus:bg-destructive/90 focus:text-destructive-foreground" onSelect={() => handleDeleteClick(user)}>
                                                  <Trash2 className="mr-2 h-4 w-4" />
                                                  Sil
                                                </DropdownMenuItem>
                                            </>
                                        )}
                                    </DropdownMenuContent>
                                    </DropdownMenu>
                                )}
                              </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                  </Table>
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="roles">
            <Card className="border-slate-200 shadow-sm">
                <CardHeader className="pb-3 border-b">
                    <div className="flex justify-between items-center">
                        <div>
                            <CardTitle className="text-base font-bold">Rol Yetki Matrisi</CardTitle>
                            <CardDescription className="text-xs">
                                Her rol için uygulama içi yetkileri toplu olarak düzenleyin.
                            </CardDescription>
                        </div>
                        <div className="flex items-center gap-2">
                          {canManageRoles && hasChanges && (
                            <Button onClick={handleSaveAllRoles} size="sm" disabled={isSaving} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs">
                                {isSaving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                                Değişiklikleri Kaydet
                            </Button>
                          )}
                          {canManageRoles && <Button variant="outline" size="sm" className="text-xs" onClick={() => setNewRoleDialogOpen(true)}><PlusCircle className="mr-1.5 h-3.5 w-3.5"/> Yeni Rol</Button>}
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-auto" style={{ maxHeight: 'calc(100vh - 16rem)' }}>
                    <table className="w-full border-collapse text-[11px]">
                      <thead className="sticky top-0 z-30">
                        <tr className="bg-slate-50 dark:bg-slate-900 border-b-2 border-slate-300 dark:border-slate-600">
                          <th className="sticky left-0 z-40 bg-slate-50 dark:bg-slate-900 text-left py-2 px-3 font-bold text-slate-600 dark:text-slate-300 min-w-[200px] border-r border-slate-200 dark:border-slate-700">
                            Yetki
                          </th>
                          {orderedRoles.map((role, index) => (
                            <th 
                              key={role.id}
                              className={cn(
                                "py-2 px-1.5 font-bold text-center min-w-[80px] max-w-[100px] transition-colors border-r border-slate-100 dark:border-slate-800 last:border-r-0",
                                hoveredCol === role.id && "bg-slate-100 dark:bg-slate-800"
                              )}
                              onMouseEnter={() => setHoveredCol(role.id)}
                              onMouseLeave={() => setHoveredCol(null)}
                            >
                              <div className="flex flex-col items-center gap-0.5">
                                <div className="flex items-center gap-1">
                                  {role.color && (
                                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: role.color }} />
                                  )}
                                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-200 leading-tight truncate max-w-[70px]">{role.id}</span>
                                </div>
                                {canEditRole(role.id) && (
                                  <div className="flex items-center gap-0.5 opacity-40 hover:opacity-100 transition-opacity">
                                    <input 
                                      type="color" 
                                      value={role.color || "#888888"} 
                                      onChange={async (e) => {
                                        const newColor = e.target.value;
                                        await updateRoleColor(role.id, newColor);
                                        toast({ title: "Başarılı", description: `"${role.id}" rol rengi güncellendi.` });
                                      }}
                                      className="w-3 h-3 border-0 rounded cursor-pointer p-0 bg-transparent shrink-0"
                                      title="Renk"
                                    />
                                    <Button variant="ghost" size="icon" className="h-4 w-4 p-0" onClick={() => handleMoveRole(index, 'up')} disabled={!isAdmin || index === 0}><ArrowUp className="h-2.5 w-2.5"/></Button>
                                    <Button variant="ghost" size="icon" className="h-4 w-4 p-0" onClick={() => handleMoveRole(index, 'down')} disabled={!isAdmin || index === orderedRoles.length - 1}><ArrowDown className="h-2.5 w-2.5"/></Button>
                                    {!['Admin', 'Operatör', 'Yönetici', 'CEO', 'ÜRETİM DİREKTÖRÜ'].includes(role.id) && (
                                      <Button variant="ghost" size="icon" className="h-4 w-4 p-0 text-muted-foreground hover:text-destructive" onClick={() => handleDeleteRoleClick(role)}><Trash2 className="h-2.5 w-2.5" /></Button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(permissionGroups).map(([groupKey, group]) => (
                          <React.Fragment key={groupKey}>
                            <tr className="bg-slate-100/70 dark:bg-slate-800/50">
                              <td 
                                colSpan={orderedRoles.length + 1} 
                                className="sticky left-0 z-20 bg-slate-100/70 dark:bg-slate-800/50 py-1.5 px-3 font-bold text-[11px] text-primary tracking-wide border-t border-slate-200 dark:border-slate-700"
                              >
                                {group.label}
                              </td>
                            </tr>
                            {group.permissions.filter(permission => permission.id !== 'use_qc_autofill' || isAdmin).filter(permission => permission.id !== 'view_qc_measurement_times' || isAdmin).map(permission => (
                              <tr 
                                key={`${groupKey}-${permission.id}`} 
                                className={cn(
                                  "border-b border-slate-50 dark:border-slate-800/30 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors",
                                  hoveredRow === permission.id && "bg-slate-50 dark:bg-slate-800/30"
                                )}
                              >
                                <td 
                                  className={cn(
                                    "sticky left-0 z-20 bg-white dark:bg-slate-950 py-1 px-3 pl-6 font-medium text-slate-600 dark:text-slate-400 border-r border-slate-100 dark:border-slate-800 transition-colors whitespace-nowrap",
                                    hoveredRow === permission.id && "bg-slate-50 dark:bg-slate-800/30 text-slate-800 dark:text-slate-200"
                                  )}
                                  onMouseEnter={() => setHoveredRow(permission.id)}
                                  onMouseLeave={() => setHoveredRow(null)}
                                >
                                  {permission.label}
                                </td>
                                {orderedRoles.map(role => (
                                  <td 
                                    key={`${groupKey}-${role.id}-${permission.id}`} 
                                    className={cn(
                                      "text-center py-1 px-1.5 transition-colors border-r border-slate-50 dark:border-slate-800/20 last:border-r-0",
                                      hoveredRow === permission.id && hoveredCol === role.id && "bg-primary/10",
                                      (hoveredRow === permission.id || hoveredCol === role.id) && !(hoveredRow === permission.id && hoveredCol === role.id) && "bg-primary/[0.03]"
                                    )}
                                    onMouseEnter={() => {
                                      setHoveredRow(permission.id);
                                      setHoveredCol(role.id);
                                    }}
                                    onMouseLeave={() => {
                                      setHoveredRow(null);
                                      setHoveredCol(null);
                                    }}
                                  >
                                    <Checkbox
                                      checked={(permission.id === 'use_qc_autofill' || permission.id === 'view_qc_measurement_times') && role.id === 'Admin' ? true : modifiedPermissions[role.id]?.[permission.id] || false}
                                      onCheckedChange={(checked) => handlePermissionChange(role.id, permission.id, !!checked)}
                                      disabled={!canEditRole(role.id) || !canGrantPermission(permission.id) || role.id === 'Admin'}
                                      className="h-3.5 w-3.5"
                                    />
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </React.Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
                {canManageRoles && hasChanges && (
                  <CardFooter className="border-t bg-amber-50/50 dark:bg-amber-950/10 py-2 px-4 sticky bottom-0">
                    <div className="flex items-center justify-between w-full">
                      <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">Kaydedilmemiş değişiklikler var.</span>
                      <Button onClick={handleSaveAllRoles} size="sm" disabled={isSaving} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs">
                          {isSaving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                          Tüm Değişiklikleri Kaydet
                      </Button>
                    </div>
                  </CardFooter>
                )}
            </Card>
          </TabsContent>
        </Tabs>
      </div>

       <Dialog open={isCustomPermissionsDialogOpen} onOpenChange={setCustomPermissionsDialogOpen}>
          <DialogContent className="sm:max-w-4xl h-[85vh] flex flex-col">
              <DialogHeader>
                  <DialogTitle>Kişisel Yetki İstisnaları</DialogTitle>
                  <DialogDescription>
                      <span className="font-semibold">{selectedUserForCustomPerms?.name}</span> ({selectedUserForCustomPerms?.role}) adlı kullanıcıya özel yetki istisnaları tanımlayın.
                      <br />
                      <strong>Rol Yetkisi (Varsayılan):</strong> Kullanıcı, kendi rolünün yetkisini aynen kullanır.
                      <br />
                      <strong>İzin Ver:</strong> Rolü yetkisiz olsa bile bu kullanıcının bu işlemi yapmasına izin verilir.
                      <br />
                      <strong>Engelle:</strong> Rolü yetkili olsa bile bu kullanıcının bu işlemi yapması engellenir.
                  </DialogDescription>
              </DialogHeader>
              <div className="flex-1 overflow-y-auto pr-2 my-2 border rounded-md p-4">
                <div className="space-y-6">
                  {Object.entries(permissionGroups).map(([groupKey, group]) => (
                    <div key={groupKey} className="space-y-2">
                      <h4 className="font-bold text-sm text-primary border-b pb-1">{group.label}</h4>
                      <div className="grid gap-2">
                        {group.permissions.filter(permission => permission.id !== 'use_qc_autofill' || isAdmin).filter(permission => permission.id !== 'view_qc_measurement_times' || isAdmin).map(permission => {
                          const customValue = tempCustomPermissions[permission.id];
                          const uiValue = customValue === undefined ? 'inherit' : (customValue ? 'allow' : 'deny');
                          return (
                            <div key={permission.id} className="flex items-center justify-between py-1 border-b border-dashed border-muted">
                              <span className="text-sm font-medium">{permission.label}</span>
                              <Select disabled={!canGrantPermission(permission.id)} value={uiValue} onValueChange={(val) => handleCustomPermissionChange(permission.id, val as any)}>
                                <SelectTrigger className="w-[180px] h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="inherit" className="text-xs">Rol Yetkisi</SelectItem>
                                  <SelectItem value="allow" className="text-xs text-green-600 font-semibold">İzin Ver (Evet)</SelectItem>
                                  <SelectItem value="deny" className="text-xs text-destructive font-semibold">Engelle (Hayır)</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <DialogFooter className="pt-4 border-t">
                  <Button variant="outline" onClick={() => setCustomPermissionsDialogOpen(false)}>İptal</Button>
                  <Button onClick={handleSaveCustomPermissions}>Değişiklikleri Kaydet</Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>

       <Dialog open={isAuthDialogOpen} onOpenChange={setAuthDialogOpen}>
          <DialogContent className="sm:max-w-md">
              <DialogHeader>
                  <DialogTitle>Makine Yetki Tanımlama</DialogTitle>
                  <DialogDescription>
                      <span className="font-semibold">{selectedUserForAuth?.name}</span> adlı kullanıcı için makine erişim yetkilerini düzenleyin.
                  </DialogDescription>
              </DialogHeader>
              <ScrollArea className="h-72 w-full rounded-md border">
                <div className="p-4 space-y-2">
                    {!dataLoaded.machines ? (
                        <div className="flex justify-center items-center py-4">
                            <Loader2 className="h-6 v-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : machineNameList.map(machine => (
                        <div key={machine} className="flex items-center space-x-2">
                            <Checkbox 
                                id={`auth-${machine}`}
                                checked={tempAssignedMachines.includes(machine)}
                                onCheckedChange={(checked) => handleMachineCheckboxChange(machine, checked)}
                            />
                            <label
                                htmlFor={`auth-${machine}`}
                                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                            >
                                {machine}
                            </label>
                        </div>
                    ))}
                </div>
              </ScrollArea>
              <DialogFooter>
                  <Button variant="outline" onClick={() => setAuthDialogOpen(false)}>İptal</Button>
                  <Button onClick={handleSaveMachineAuth}>Kaydet</Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>

      <Dialog open={isViewAuthDialogOpen} onOpenChange={setViewAuthDialogOpen}>
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>{viewingUser?.name} - Yetkili Makineler</DialogTitle>
                <DialogDescription>
                    Bu kullanıcının veri girişi yapabileceği makinelerin listesi.
                </DialogDescription>
            </DialogHeader>
            <ScrollArea className="h-72 w-full rounded-md border">
                <div className="p-4 space-y-3">
                    {viewingUser?.role === 'Admin' ? (
                        <p className="text-sm text-muted-foreground">Admin rolü tüm makinelere yetkilidir.</p>
                    ) : viewingUser?.assignedMachines && viewingUser.assignedMachines.length > 0 ? (
                        viewingUser.assignedMachines.sort().map(machine => (
                            <div key={machine} className="text-sm font-medium">{machine}</div>
                        ))
                    ) : (
                        <p className="text-sm text-muted-foreground">Bu kullanıcıya atanmış makine bulunmuyor.</p>
                    )}
                </div>
            </ScrollArea>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Kapat</Button>
              </DialogClose>
            </DialogFooter>
        </DialogContent>
      </Dialog>
      
       <Dialog open={isNewRoleDialogOpen} onOpenChange={setNewRoleDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Yeni Rol Ekle</DialogTitle>
            <DialogDescription>
              Sistemde kullanılacak yeni bir rol adı tanımlayın. Yetkileri daha sonra matristen atayabilirsiniz.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-role-name" className="text-right">
                Rol Adı
              </Label>
              <Input id="new-role-name" value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} className="col-span-3" placeholder="örn: Bakım Sorumlusu" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewRoleDialogOpen(false)}>İptal</Button>
            <Button onClick={handleAddNewRole}>Rolü Oluştur</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <AlertDialog open={isDeleteRoleDialogOpen} onOpenChange={setDeleteRoleDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rolü Silmek İstediğinizden Emin misiniz?</AlertDialogTitle>
            <AlertDialogDescription>
              Bu işlem geri alınamaz. "{roleToDelete?.id}" rolü kalıcı olarak silinecektir. Bu role sahip kullanıcılar varsa, silme işlemi başarısız olacaktır.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDeleteRole}>Evet, Sil</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={isNewUserDialogOpen} onOpenChange={setNewUserDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Yeni Kullanıcı Ekle</DialogTitle>
            <DialogDescription>Yeni bir kullanıcı oluşturun ve sisteme erişim verin.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-name" className="text-right">Ad Soyad</Label>
              <Input id="new-name" value={newUserName} onChange={e => setNewUserName(e.target.value)} className="col-span-3" />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-email" className="text-right">E-posta</Label>
              <Input id="new-email" type="email" value={newUserEmail} onChange={e => setNewUserEmail(e.target.value)} className="col-span-3" />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-password" className="text-right">Şifre</Label>
              <Input id="new-password" type="password" value={newUserPassword} onChange={e => setNewUserPassword(e.target.value)} className="col-span-3" />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-login-id" className="text-right">Giriş ID</Label>
              <Input id="new-login-id" value={newUserLoginId} onChange={e => setNewUserLoginId(e.target.value)} className="col-span-3" placeholder="Opsiyonel"/>
            </div>
             <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-role" className="text-right">Rol</Label>
              <Select value={newUserRole} onValueChange={setNewUserRole}>
                <SelectTrigger className="col-span-3">
                  <SelectValue placeholder="Rol Seçin" />
                </SelectTrigger>
                <SelectContent>
                  {roles.filter(r => canManageLowerRole(currentUser, r.id, roles)).map(r => <SelectItem key={r.id} value={r.id}>{r.id}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewUserDialogOpen(false)}>İptal</Button>
            <Button onClick={handleAddNewUser}>Kullanıcı Ekle</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <Dialog open={isEditDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kullanıcıyı Düzenle</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="edit-name" className="text-right">Ad Soyad</Label>
                <Input id="edit-name" value={editedName} onChange={e => setEditedName(e.target.value)} className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="edit-role" className="text-right">Rol</Label>
                <Select value={editedRole} onValueChange={setEditedRole} disabled={editingUser?.id === currentUser.id || !canManageRoles}>
                  <SelectTrigger className="col-span-3">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map(r => <SelectItem key={r.id} value={r.id} disabled={!canManageLowerRole(currentUser, r.id, roles) || (editingUser?.role === 'Admin' && r.id !== 'Admin')}>{r.id}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="edit-avatar" className="text-right">Avatar URL</Label>
                <Input id="edit-avatar" value={editedAvatar} onChange={e => setEditedAvatar(e.target.value)} className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="edit-login-id" className="text-right">Giriş ID</Label>
                <Input id="edit-login-id" value={editedLoginId} onChange={e => setEditedLoginId(e.target.value)} className="col-span-3" placeholder="Opsiyonel"/>
              </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>İptal</Button>
            <Button onClick={handleUpdateUser}>Kaydet</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
       <AlertDialog open={isDeleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Kullanıcıyı Silmek İstediğinizden Emin misiniz?</AlertDialogTitle>
              <AlertDialogDescription>
                Bu işlem geri alınamaz. "{userToDelete?.name}" adlı kullanıcı kalıcı olarak silinecektir.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>İptal</AlertDialogCancel>
              <AlertDialogAction onClick={handleConfirmDelete}>Evet, Sil</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

    </>
  )
}
