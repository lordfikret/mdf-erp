"use client"

import * as React from "react"
import { useStore, type User } from "@/lib/store"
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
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
} from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Checkbox } from "@/components/ui/checkbox"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Badge } from "@/components/ui/badge"
import { MoreHorizontal } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { useToast } from "@/hooks/use-toast"

export default function SettingsPage() {
  const { users, addUser, updateUser, deleteUser, currentUser, updatePassword, updateUserMachineAuth, machines } = useStore();
  const { toast } = useToast();

  const machineNameList = React.useMemo(() => [...new Set(machines.map(m => m.name))], [machines]);

  // Profile Form State
  const [profileName, setProfileName] = React.useState(currentUser?.name || "");
  const [profilePassword, setProfilePassword] = React.useState("");
  
  React.useEffect(() => {
      setProfileName(currentUser?.name || "");
  }, [currentUser]);

  // Auth Dialog State
  const [isAuthDialogOpen, setAuthDialogOpen] = React.useState(false);
  const [selectedUserForAuth, setSelectedUserForAuth] = React.useState<User | null>(null);
  const [tempAssignedMachines, setTempAssignedMachines] = React.useState<string[]>([]);
  
  // New User Dialog State
  const [isNewUserDialogOpen, setNewUserDialogOpen] = React.useState(false);
  const [newUserName, setNewUserName] = React.useState("");
  const [newUserEmail, setNewUserEmail] = React.useState("");
  const [newUserRole, setNewUserRole] = React.useState<User['role'] | "">("");
  const [newUserPassword, setNewUserPassword] = React.useState("");

  // Edit User Dialog State
  const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<User | null>(null);
  const [editedName, setEditedName] = React.useState("");
  const [editedRole, setEditedRole] = React.useState<User['role'] | "">("");


  const handleOpenAuthDialog = (user: User) => {
    setSelectedUserForAuth(user);
    setTempAssignedMachines(user.assignedMachines || []);
    setAuthDialogOpen(true);
  }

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
  }

  const handleAddNewUser = async () => {
    if (!newUserName || !newUserEmail || !newUserRole || !newUserPassword) {
      alert("Lütfen tüm alanları doldurun.");
      return;
    }
    const success = await addUser({
      name: newUserName,
      email: newUserEmail,
      role: newUserRole as User['role'],
      password_DO_NOT_USE_IN_REAL_APP: newUserPassword,
    });

    if (success) {
        setNewUserDialogOpen(false);
        setNewUserName("");
        setNewUserEmail("");
        setNewUserRole("");
        setNewUserPassword("");
    } else {
        alert("Bu email adresi zaten kullanımda.");
    }
  };

  const handleOpenEditDialog = (user: User) => {
    setEditingUser(user);
    setEditedName(user.name);
    setEditedRole(user.role);
    setEditDialogOpen(true);
  };

  const handleUpdateUser = async () => {
    if (!editingUser || !editedName || !editedRole) return;
    await updateUser(editingUser.email, {
      name: editedName,
      role: editedRole as User['role'],
    });
    setEditDialogOpen(false);
    setEditingUser(null);
  };

  const handleDeleteUser = async (userId: string) => {
    await deleteUser(userId);
  };

  const handleProfileUpdate = async () => {
    if (!currentUser) return;
    await updateUser(currentUser.email, {
        name: profileName,
        role: currentUser.role,
    });

    if (profilePassword) {
      await updatePassword(currentUser.email, profilePassword);
    }

    toast({
      title: "Başarılı",
      description: "Profil bilgileriniz güncellendi.",
    });
    setProfilePassword("");
  };

  if (!currentUser) {
      return <div>Yükleniyor...</div>;
  }

  return (
    <>
      <div className="flex flex-col gap-8">
        <div>
          <h1 className="text-3xl font-bold">Ayarlar</h1>
          <p className="text-muted-foreground">
            Hesap ve uygulama ayarlarınızı yönetin.
          </p>
        </div>

        <Tabs defaultValue="users" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="profile">Profil</TabsTrigger>
            <TabsTrigger value="users">Kullanıcılar</TabsTrigger>
            <TabsTrigger value="general">Genel</TabsTrigger>
          </TabsList>
          <TabsContent value="profile">
            <Card>
              <CardHeader>
                <CardTitle>Profil</CardTitle>
                <CardDescription>
                  Kişisel bilgilerinizi burada güncelleyebilirsiniz.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Ad Soyad</Label>
                  <Input id="name" value={profileName} onChange={(e) => setProfileName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" value={currentUser.email} disabled />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Yeni Şifre</Label>
                  <Input id="password" type="password" value={profilePassword} onChange={(e) => setProfilePassword(e.target.value)} placeholder="Değiştirmek için yeni şifre girin" />
                </div>
              </CardContent>
              <CardFooter>
                <Button onClick={handleProfileUpdate}>Değişiklikleri Kaydet</Button>
              </CardFooter>
            </Card>
          </TabsContent>
          <TabsContent value="users">
            <Card>
              <CardHeader>
                <CardTitle>Kullanıcı Yönetimi</CardTitle>
                <CardDescription>
                  Kullanıcıları yönetin, rollerini ve makine yetkilerini düzenleyin.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <TooltipProvider>
                  <Table>
                      <TableHeader>
                          <TableRow>
                          <TableHead>Kullanıcı</TableHead>
                          <TableHead>Rol</TableHead>
                          <TableHead>Yetkili Makineler</TableHead>
                          <TableHead>Son Giriş</TableHead>
                          <TableHead className="text-right">Eylemler</TableHead>
                          </TableRow>
                      </TableHeader>
                      <TableBody>
                        {users.map((user) => (
                          <TableRow key={user.id}>
                              <TableCell>
                                  <div className="flex items-center gap-3">
                                      <Avatar>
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
                                <Badge variant={user.role === 'Operatör' ? 'secondary' : 'default'}>{user.role}</Badge>
                              </TableCell>
                               <TableCell>
                                <Tooltip>
                                  <TooltipTrigger>
                                     <Badge variant="outline">{user.assignedMachines?.length === machineNameList.length ? 'Tümü' : `${user.assignedMachines?.length || 0} Makine`}</Badge>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <div className="max-w-xs p-2">
                                      {user.assignedMachines && user.assignedMachines.length > 0 ? user.assignedMachines.join(', ') : 'Makine atanmamış'}
                                    </div>
                                  </TooltipContent>
                                </Tooltip>
                              </TableCell>
                              <TableCell>{user.lastLogin}</TableCell>
                               <TableCell className="text-right">
                                {user.role !== 'Admin' && (
                                   <AlertDialog>
                                     <DropdownMenu>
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
                                              Yetki Ver
                                          </DropdownMenuItem>
                                          <DropdownMenuSeparator />
                                           <AlertDialogTrigger asChild>
                                            <DropdownMenuItem className="text-destructive">
                                                Sil
                                            </DropdownMenuItem>
                                          </AlertDialogTrigger>
                                      </DropdownMenuContent>
                                      </DropdownMenu>
                                      <AlertDialogContent>
                                          <AlertDialogHeader>
                                              <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                                              <AlertDialogDescription>
                                              Bu eylem geri alınamaz. Bu, kullanıcıyı kalıcı olarak silecektir.
                                              </AlertDialogDescription>
                                          </AlertDialogHeader>
                                          <AlertDialogFooter>
                                              <AlertDialogCancel>İptal</AlertDialogCancel>
                                              <AlertDialogAction onClick={() => user.id && handleDeleteUser(user.id)}>Sil</AlertDialogAction>
                                          </AlertDialogFooter>
                                      </AlertDialogContent>
                                  </AlertDialog>
                                )}
                              </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                  </Table>
                </TooltipProvider>
              </CardContent>
              <CardFooter>
                 <Button onClick={() => setNewUserDialogOpen(true)}>Yeni Kullanıcı Ekle</Button>
              </CardFooter>
            </Card>
          </TabsContent>
          <TabsContent value="general">
            <Card>
              <CardHeader>
                <CardTitle>Genel Ayarlar</CardTitle>
                <CardDescription>
                  Uygulamanın genel ayarlarını buradan yapabilirsiniz.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p>Genel ayarlar içeriği buraya gelecek.</p>
              </CardContent>
              <CardFooter>
                <Button>Değişiklikleri Kaydet</Button>
              </CardFooter>
            </Card>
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
                    {machineNameList.map(machine => (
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
              <Input id="new-name" value={newUserName} onChange={(e) => setNewUserName(e.target.value)} className="col-span-3" placeholder="örn: Zeynep Güneş" />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-email" className="text-right">
                Email
              </Label>
              <Input id="new-email" type="email" value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} className="col-span-3" placeholder="örn: zeynep@example.com" />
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
              <Select value={newUserRole} onValueChange={(value) => setNewUserRole(value as User['role'])}>
                <SelectTrigger className="col-span-3">
                  <SelectValue placeholder="Rol Seçin" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Yönetici">Yönetici</SelectItem>
                  <SelectItem value="Usta">Usta</SelectItem>
                  <SelectItem value="Operatör">Operatör</SelectItem>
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
              Kullanıcı bilgilerini güncelleyin. Email adresi değiştirilemez.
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
                Email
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
                onValueChange={(value) => setEditedRole(value as User['role'])}
              >
                <SelectTrigger className="col-span-3">
                  <SelectValue placeholder="Rol Seçin" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Yönetici">Yönetici</SelectItem>
                  <SelectItem value="Usta">Usta</SelectItem>
                  <SelectItem value="Operatör">Operatör</SelectItem>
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
    </>
  )
}
