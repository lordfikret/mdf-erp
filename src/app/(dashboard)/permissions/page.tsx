
"use client"

import * as React from "react"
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
import { ScrollArea } from "@/components/ui/scroll-area"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { MoreHorizontal, Loader2 } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useToast } from "@/hooks/use-toast"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { type Permission, permissionGroups } from "@/lib/permissions"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { cn } from "@/lib/utils"

// This is now a "dumb" component that receives all its data and handlers as props.
function RolePermissionsCard({
  role,
  permissions,
  onPermissionChange,
  onSave,
  canEdit
}: {
  role: Role;
  permissions: Role['permissions'];
  onPermissionChange: (permission: Permission, checked: boolean) => void;
  onSave: () => void;
  canEdit: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{role.id}</CardTitle>
        <CardDescription>Bu rolün uygulama içindeki yetkilerini düzenleyin.</CardDescription>
      </CardHeader>
      <CardContent>
        <Accordion type="multiple" defaultValue={Object.keys(permissionGroups)} className="w-full space-y-4">
          {Object.entries(permissionGroups).map(([groupKey, group]) => (
            <AccordionItem value={groupKey} key={groupKey}>
              <AccordionTrigger className="text-base font-semibold">{group.label}</AccordionTrigger>
              <AccordionContent className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                {group.permissions.map(permission => (
                  <div key={permission.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={`${role.id}-${permission.id}`}
                      checked={!!permissions[permission.id]}
                      onCheckedChange={(checked) => onPermissionChange(permission.id, !!checked)}
                      disabled={!canEdit || role.id === 'Admin'}
                    />
                    <label
                      htmlFor={`${role.id}-${permission.id}`}
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                    >
                      {permission.label}
                    </label>
                  </div>
                ))}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </CardContent>
      <CardFooter>
        <div className={cn({ 'hidden': !(canEdit && role.id !== 'Admin') })}>
            <Button onClick={onSave}>Değişiklikleri Kaydet</Button>
        </div>
        <div className={cn({ 'hidden': role.id !== 'Admin' })}>
            <p className="text-sm text-muted-foreground">Admin rolünün tüm yetkileri vardır ve değiştirilemez.</p>
        </div>
      </CardFooter>
    </Card>
  )
}

const roleOrder: Record<string, number> = {
  'CEO': 1,
  'ÜRETİM DİREKTÖRÜ': 2,
  'Admin': 3,
  'Yönetici': 4,
  'Usta': 5,
  'Kalite Kontrol Teknisyeni': 6,
  'Operatör': 7,
};

export default function PermissionsPage() {
  const { 
    users, 
    roles,
    addUser, 
    updateUser, 
    currentUser, 
    updateUserMachineAuth, 
    machines,
    updateRolePermissions,
    hasPermission,
    dataLoaded,
    fetchUsers,
    fetchRoles,
    fetchMachines,
  } = useStore();
  const { toast } = useToast();

  React.useEffect(() => {
    fetchUsers();
    fetchRoles();
    fetchMachines();
  }, [fetchUsers, fetchRoles, fetchMachines]);

  const machineNameList = React.useMemo(() => [...new Set(machines.map(m => m.name))].sort(), [machines]);
  
  const canManageUsers = hasPermission('manage_users');
  const canManageRoles = hasPermission('manage_roles');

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

  // Edit User Dialog State
  const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<User | null>(null);
  const [editedName, setEditedName] = React.useState("");
  const [editedRole, setEditedRole] = React.useState<string>("");

  // Centralized state for all roles' permissions
  const [modifiedPermissions, setModifiedPermissions] = React.useState<Record<string, Role['permissions']>>({});

  // Initialize and sync state when roles from store change
  React.useEffect(() => {
    if (roles.length > 0) {
      const perms = roles.reduce((acc, role) => {
        acc[role.id] = role.permissions;
        return acc;
      }, {} as Record<string, Role['permissions']>);
      setModifiedPermissions(perms);
    }
  }, [roles]);

  const handlePermissionChange = (roleId: string, permissionId: Permission, checked: boolean) => {
    setModifiedPermissions(prev => ({
      ...prev,
      [roleId]: {
        ...(prev[roleId] || {}),
        [permissionId]: checked,
      }
    }));
  };
  
  const handleSaveRole = async (roleId: string) => {
    if (!modifiedPermissions[roleId]) return;
    
    await updateRolePermissions(roleId, modifiedPermissions[roleId]);
    toast({
      title: "Başarılı",
      description: `"${roleId}" rolünün yetkileri güncellendi.`
    });
  };

  const handleOpenAuthDialog = (user: User) => {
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
    await updateUserMachineAuth(selectedUserForAuth.id, tempAssignedMachines);
    setAuthDialogOpen(false);
    setSelectedUserForAuth(null);
    setTempAssignedMachines([]);
    toast({
        title: "Başarılı",
        description: "Kullanıcı yetkileri güncellendi.",
    });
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
    });

    if (result.success) {
        setNewUserDialogOpen(false);
        setNewUserName("");
        setNewUserEmail("");
        setNewUserRole("");
        setNewUserPassword("");
        toast({ title: "Başarılı", description: "Yeni kullanıcı eklendi." });
    } else {
        toast({ title: "Hata", description: result.error, variant: "destructive" });
    }
  };

  const handleOpenEditDialog = (user: User) => {
    setEditingUser(user);
    setEditedName(user.name);
    setEditedRole(user.role);
    setEditDialogOpen(true);
  };

  const handleUpdateUser = async () => {
    if (!editingUser || !editedName || !editedRole || !editingUser.id) return;
    await updateUser(editingUser.id, {
      name: editedName,
      role: editedRole,
    });
    setEditDialogOpen(false);
    setEditingUser(null);
    toast({ title: "Başarılı", description: "Kullanıcı bilgileri güncellendi." });
  };
  
  const sortedUsers = [...users].sort((a, b) => {
    const roleA = roleOrder[a.role] || 99;
    const roleB = roleOrder[b.role] || 99;
    if (roleA !== roleB) {
      return roleA - roleB;
    }
    return a.name.localeCompare(b.name);
  });
  
  const sortedRoles = [...roles].sort((a, b) => {
    const roleA = roleOrder[a.id] || 99;
    const roleB = roleOrder[b.id] || 99;
    if (roleA !== roleB) {
      return roleA - roleB;
    }
    return a.id.localeCompare(b.id);
  });

  const allDataLoaded = currentUser && dataLoaded.users && dataLoaded.roles && dataLoaded.machines;

  if (!allDataLoaded) {
    return (
        <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-8">
        <div>
          <h1 className="text-3xl font-bold">Yetki Yönetimi</h1>
          <p className="text-muted-foreground">
            Kullanıcıları yönetin, rollerini ve rollerin uygulama içi yetkilerini düzenleyin.
          </p>
        </div>

        <Tabs defaultValue="users">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="users">Kullanıcılar</TabsTrigger>
            <TabsTrigger value="roles">Roller ve Yetkiler</TabsTrigger>
          </TabsList>
          <TabsContent value="users">
            <Card>
              <CardHeader>
                <CardTitle>Kullanıcı Listesi</CardTitle>
                <CardDescription>
                  Tüm sistem kullanıcıları ve rolleri.
                </CardDescription>
              </CardHeader>
              <CardContent>
                  <Table>
                      <TableHeader>
                          <TableRow>
                          <TableHead>Kullanıcı</TableHead>
                          <TableHead>Rol</TableHead>
                          <TableHead>Yetkili Makineler</TableHead>
                          <TableHead>Son Giriş</TableHead>
                          {canManageUsers && <TableHead className="text-right">Eylemler</TableHead>}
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
                              <TableCell>
                                <Badge className={cn({
                                    "bg-yellow-500 text-black hover:bg-yellow-400 border-yellow-600": user.role === 'CEO',
                                    "bg-purple-600 text-white hover:bg-purple-500 border-purple-700": user.role === 'ÜRETİM DİREKTÖRÜ',
                                    "bg-green-800 text-white hover:bg-green-700 border-green-900": user.role === 'Admin',
                                    "bg-blue-800 text-white hover:bg-blue-700 border-blue-900": user.role === 'Yönetici',
                                    "bg-gray-900 text-white hover:bg-gray-800 border-gray-950": user.role === 'Usta',
                                    "bg-rose-800 text-white hover:bg-rose-700 border-rose-900": user.role === 'Kalite Kontrol Teknisyeni',
                                    "bg-gray-200 text-gray-800 border-gray-400 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-500": user.role === 'Operatör',
                                })}>
                                    {user.role}
                                </Badge>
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
                                {canManageUsers && currentUser.id !== user.id && (
                                    <DropdownMenu modal={false}>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon">
                                            <MoreHorizontal className="h-4 w-4" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                        <DropdownMenuItem onSelect={() => handleOpenEditDialog(user)}>
                                            Düzenle
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => handleOpenAuthDialog(user)}>
                                            Makine Yetkisi Ver
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                    </DropdownMenu>
                                )}
                              </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                  </Table>
              </CardContent>
              <CardFooter>
                  {canManageUsers && <Button onClick={() => setNewUserDialogOpen(true)}>Yeni Kullanıcı Ekle</Button>}
              </CardFooter>
            </Card>
          </TabsContent>
          <TabsContent value="roles">
            <div className="space-y-6">
                {sortedRoles.map(role => (
                  modifiedPermissions[role.id] && (
                    <RolePermissionsCard 
                      key={role.id} 
                      role={role}
                      permissions={modifiedPermissions[role.id]}
                      onPermissionChange={(permission, checked) => handlePermissionChange(role.id, permission, checked)}
                      onSave={() => handleSaveRole(role.id)}
                      canEdit={canManageRoles}
                    />
                  )
                ))}
            </div>
          </TabsContent>
        </Tabs>
      </div>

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
                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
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

      <Dialog open={isNewUserDialogOpen} onOpenChange={setNewUserDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Yeni Kullanıcı Ekle</DialogTitle>
            <DialogDescription>
              Yeni kullanıcı bilgilerini girin ve rolünü atayın.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-name" className="text-right">
                Ad Soyad
              </Label>
              <Input id="new-name" value={newUserName} onChange={(e) => setNewUserName(e.target.value)} className="col-span-3" placeholder="örn: Ali Veli" />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-email" className="text-right">
                E-posta
              </Label>
              <Input id="new-email" type="email" value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} className="col-span-3" placeholder="örn: ali.veli@medefence.net" />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-password" className="text-right">
                Şifre
              </Label>
              <Input id="new-password" type="password" value={newUserPassword} onChange={(e) => setNewUserPassword(e.target.value)} className="col-span-3" placeholder="Yeni kullanıcı için şifre" />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-role" className="text-right">
                Rol
              </Label>
              <Select value={newUserRole} onValueChange={(value) => setNewUserRole(value)}>
                <SelectTrigger className="col-span-3">
                  <SelectValue placeholder="Rol Seçin" />
                </SelectTrigger>
                <SelectContent>
                  {sortedRoles.map(r => <SelectItem key={r.id} value={r.id}>{r.id}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewUserDialogOpen(false)}>İptal</Button>
            <Button onClick={handleAddNewUser}>Kaydet</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <Dialog open={isEditDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Kullanıcıyı Düzenle</DialogTitle>
            <DialogDescription>
              Kullanıcı bilgilerini güncelleyin. E-posta adresi değiştirilemez.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="edit-name" className="text-right">
                Ad Soyad
              </Label>
              <Input
                id="edit-name"
                value={editedName}
                onChange={(e) => setEditedName(e.target.value)}
                className="col-span-3"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="edit-email" className="text-right">
                E-posta
              </Label>
              <Input
                id="edit-email"
                type="email"
                value={editingUser?.email || ""}
                className="col-span-3"
                disabled
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="edit-role" className="text-right">
                Rol
              </Label>
              <Select
                value={editedRole}
                onValueChange={(value) => setEditedRole(value)}
                disabled={editingUser?.role === 'Admin'}
              >
                <SelectTrigger className="col-span-3">
                  <SelectValue placeholder="Rol Seçin" />
                </SelectTrigger>
                <SelectContent>
                   {sortedRoles.map(r => <SelectItem key={r.id} value={r.id} disabled={r.id === 'Admin'}>{r.id}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>İptal</Button>
            <Button onClick={handleUpdateUser}>Değişiklikleri Kaydet</Button>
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
    </>
  )
}
