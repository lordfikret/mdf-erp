
"use client"

import * as React from "react"
import { useStore, type User, type Department, type Hat, type Category } from "@/lib/store"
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
  DialogClose
} from "@/components/ui/dialog"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { MoreHorizontal } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"

export default function SettingsPage() {
  const { users, addUser, updateUser, currentUser, updatePassword, updateUserMachineAuth, machines, departments, hats, categories, addDepartment, updateDepartment, deleteDepartment, addHat, updateHat, deleteHat } = useStore();
  const { toast } = useToast();

  const machineNameList = React.useMemo(() => [...new Set(machines.map(m => m.name))].sort(), [machines]);
  const isAdminOrManager = currentUser?.role === 'Admin' || currentUser?.role === 'Yönetici';

  // Profile Form State
  const [profileName, setProfileName] = React.useState(currentUser?.name || "");
  const [profilePassword, setProfilePassword] = React.useState("");
  const [profilePasswordConfirm, setProfilePasswordConfirm] = React.useState("");
  
  React.useEffect(() => {
      setProfileName(currentUser?.name || "");
  }, [currentUser]);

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
  const [newUserRole, setNewUserRole] = React.useState<User['role'] | "">("");
  const [newUserPassword, setNewUserPassword] = React.useState("");

  // Edit User Dialog State
  const [isEditDialogOpen, setEditDialogOpen] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<User | null>(null);
  const [editedName, setEditedName] = React.useState("");
  const [editedRole, setEditedRole] = React.useState<User['role'] | "">("");

  // Hat state
  const [isHatDialogOpen, setHatDialogOpen] = React.useState(false);
  const [editingHat, setEditingHat] = React.useState<Hat | null>(null);
  const [hatName, setHatName] = React.useState("");
  const [hatCategory, setHatCategory] = React.useState("");

  // Department state
  const [isDepartmentDialogOpen, setDepartmentDialogOpen] = React.useState(false);
  const [editingDepartment, setEditingDepartment] = React.useState<Department | null>(null);
  const [departmentName, setDepartmentName] = React.useState("");
  const [departmentCategory, setDepartmentCategory] = React.useState("");
  const [departmentHat, setDepartmentHat] = React.useState("");
  
  const hatsForSelectedCategory = React.useMemo(() => {
    if (!departmentCategory) return [];
    return hats.filter(h => h.category === departmentCategory).sort((a,b) => a.name.localeCompare(b.name));
  }, [hats, departmentCategory]);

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
      role: newUserRole as User['role'],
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
      role: editedRole as User['role'],
    });
    setEditDialogOpen(false);
    setEditingUser(null);
    toast({ title: "Başarılı", description: "Kullanıcı bilgileri güncellendi." });
  };

  const handleProfileUpdate = async () => {
    if (!currentUser || !currentUser.id) return;

    // Update name if changed
    if (profileName !== currentUser.name) {
        await updateUser(currentUser.id, {
            name: profileName,
            role: currentUser.role,
        });
    }

    // Update password if fields are filled
    if (profilePassword) {
      if (profilePassword !== profilePasswordConfirm) {
        toast({ title: "Hata", description: "Şifreler eşleşmiyor.", variant: "destructive" });
        return;
      }
      const result = await updatePassword(profilePassword);
      if (result.success) {
        setProfilePassword("");
        setProfilePasswordConfirm("");
      } else {
        toast({ title: "Hata", description: result.error, variant: "destructive" });
        return; // Stop if password update failed
      }
    }

    toast({
      title: "Başarılı",
      description: "Profil bilgileriniz güncellendi.",
    });
  };

  const handleOpenHatDialog = (hat: Hat | null) => {
    setEditingHat(hat);
    setHatName(hat ? hat.name : "");
    setHatCategory(hat ? hat.category : "");
    setHatDialogOpen(true);
  };

  const handleSaveHat = async () => {
    if (!hatName || !hatCategory) {
      toast({ title: "Hata", description: "Hat adı ve kategori boş olamaz.", variant: "destructive" });
      return;
    }
    if (editingHat) {
      await updateHat(editingHat.id, { category: hatCategory });
      toast({ title: "Başarılı", description: "Hat güncellendi." });
    } else {
      await addHat({ name: hatName, category: hatCategory });
      toast({ title: "Başarılı", description: "Yeni hat eklendi." });
    }
    setHatDialogOpen(false);
  };

  const handleDeleteHat = async (hatId: string) => {
    const result = await deleteHat(hatId);
    if (result.success) {
        toast({ title: "Başarılı", description: "Hat silindi." });
    } else {
        toast({ title: "Hata", description: result.error, variant: "destructive" });
    }
  };

  const handleOpenDepartmentDialog = (department: Department | null) => {
    setEditingDepartment(department);
    setDepartmentName(department ? department.name : "");
    const relatedHat = department ? hats.find(h => h.name === department.hat) : null;
    setDepartmentCategory(relatedHat ? relatedHat.category : "");
    setDepartmentHat(department ? department.hat : "");
    setDepartmentDialogOpen(true);
  };
  
  const handleSaveDepartment = async () => {
    if (!departmentName || !departmentHat) {
      toast({ title: "Hata", description: "Bölüm adı ve hat boş olamaz.", variant: "destructive" });
      return;
    }
    if (editingDepartment) {
      await updateDepartment(editingDepartment.id, { hat: departmentHat });
      toast({ title: "Başarılı", description: "Bölüm güncellendi." });
    } else {
      await addDepartment({ name: departmentName, hat: departmentHat });
      toast({ title: "Başarılı", description: "Yeni bölüm eklendi." });
    }
    setDepartmentDialogOpen(false);
  };

  const handleDeleteDepartment = async (departmentId: string) => {
    const result = await deleteDepartment(departmentId);
    if (result.success) {
        toast({ title: "Başarılı", description: "Bölüm silindi." });
    } else {
        toast({ title: "Hata", description: result.error, variant: "destructive" });
    }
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

        <Tabs defaultValue="profile" className="w-full">
          <TabsList className={cn("grid w-full", isAdminOrManager ? "grid-cols-4" : "grid-cols-2")}>
            <TabsTrigger value="profile">Profil</TabsTrigger>
            <TabsTrigger value="users">Kullanıcılar</TabsTrigger>
            {isAdminOrManager && <TabsTrigger value="hatlar">Hatlar</TabsTrigger>}
            {isAdminOrManager && <TabsTrigger value="departments">Bölümler</TabsTrigger>}
          </TabsList>
          <TabsContent value="profile">
            <Card>
              <CardHeader>
                <CardTitle>Profil</CardTitle>
                <CardDescription>
                  Adınızı ve şifrenizi burada güncelleyebilirsiniz.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                
                <div className="flex items-center gap-6">
                    <Avatar className="h-24 w-24">
                        <AvatarImage src={currentUser.avatar} data-ai-hint="person" />
                        <AvatarFallback>{currentUser.fallback}</AvatarFallback>
                    </Avatar>
                     <div>
                        <p className="text-lg font-semibold">{currentUser.name}</p>
                        <p className="text-sm text-muted-foreground">Profil resmi şu anda değiştirilememektedir.</p>
                    </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="name">Ad Soyad</Label>
                  <Input id="name" value={profileName} onChange={(e) => setProfileName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">E-posta</Label>
                  <Input id="email" type="email" value={currentUser.email} disabled />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Yeni Şifre</Label>
                  <Input id="password" type="password" value={profilePassword} onChange={(e) => setProfilePassword(e.target.value)} placeholder="Değiştirmek için yeni şifre girin" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password-confirm">Yeni Şifre (Tekrar)</Label>
                  <Input id="password-confirm" type="password" value={profilePasswordConfirm} onChange={(e) => setProfilePasswordConfirm(e.target.value)} placeholder="Yeni şifrenizi doğrulayın" />
                </div>
              </CardContent>
              <CardFooter>
                <Button onClick={handleProfileUpdate}>
                  Değişiklikleri Kaydet
                </Button>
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
                                <Badge
                                  variant="outline"
                                  className="cursor-pointer transition-colors hover:bg-muted"
                                  onClick={() => handleOpenViewAuthDialog(user)}
                                >
                                  {user.role === 'Admin' || user.role === 'Yönetici' ? 'Tümü' : `${user.assignedMachines?.length || 0} Makine`}
                                </Badge>
                              </TableCell>
                              <TableCell>{user.lastLogin}</TableCell>
                               <TableCell className="text-right">
                                {isAdminOrManager && currentUser.id !== user.id && (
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
                 {isAdminOrManager && <Button onClick={() => setNewUserDialogOpen(true)}>Yeni Kullanıcı Ekle</Button>}
              </CardFooter>
            </Card>
          </TabsContent>
          <TabsContent value="hatlar">
             {isAdminOrManager && (
                <Card>
                    <CardHeader>
                        <CardTitle>Hat Yönetimi</CardTitle>
                        <CardDescription>
                            Üretim hatlarını ekleyin, düzenleyin veya silin.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Hat Adı</TableHead>
                                    <TableHead>Kategori</TableHead>
                                    <TableHead className="text-right">Eylemler</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {hats.map((h) => (
                                    <TableRow key={h.id}>
                                        <TableCell className="font-medium">{h.name}</TableCell>
                                        <TableCell>
                                            <Badge>{h.category}</Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <AlertDialog>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon">
                                                            <MoreHorizontal className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onSelect={() => handleOpenHatDialog(h)}>
                                                            Düzenle
                                                        </DropdownMenuItem>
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
                                                          Bu eylem geri alınamaz. "{h.name}" hattını kalıcı olarak silecektir. Bu işlem yalnızca hatta atanmış bölüm yoksa gerçekleştirilebilir.
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>İptal</AlertDialogCancel>
                                                        <AlertDialogAction onClick={() => handleDeleteHat(h.id)}>Sil</AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                    <CardFooter>
                        <Button onClick={() => handleOpenHatDialog(null)}>Yeni Hat Ekle</Button>
                    </CardFooter>
                </Card>
             )}
          </TabsContent>
          <TabsContent value="departments">
             {isAdminOrManager && (
                <Card>
                    <CardHeader>
                        <CardTitle>Bölüm Yönetimi</CardTitle>
                        <CardDescription>
                            Üretim bölümlerini ekleyin, düzenleyin veya silin.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Bölüm Adı</TableHead>
                                    <TableHead>Hat</TableHead>
                                    <TableHead className="text-right">Eylemler</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {departments.map((dep) => (
                                    <TableRow key={dep.id}>
                                        <TableCell className="font-medium">{dep.name}</TableCell>
                                        <TableCell>
                                            <Badge variant="secondary">{dep.hat}</Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <AlertDialog>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon">
                                                            <MoreHorizontal className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onSelect={() => handleOpenDepartmentDialog(dep)}>
                                                            Düzenle
                                                        </DropdownMenuItem>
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
                                                        Bu eylem geri alınamaz. "{dep.name}" bölümünü kalıcı olarak silecektir. Bu işlem yalnızca bölüme atanmış makine yoksa gerçekleştirilebilir.
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>İptal</AlertDialogCancel>
                                                        <AlertDialogAction onClick={() => handleDeleteDepartment(dep.id)}>Sil</AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                    <CardFooter>
                        <Button onClick={() => handleOpenDepartmentDialog(null)}>Yeni Bölüm Ekle</Button>
                    </CardFooter>
                </Card>
             )}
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
                E-posta
              </Label>
              <Input id="new-email" type="email" value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} className="col-span-3" placeholder="örn: zeynep.gunes@sirket.com" />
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
                  <SelectItem value="Admin">Admin</SelectItem>
                  <SelectItem value="Yönetici">Yönetici</SelectItem>
                  <SelectItem value="Usta">Usta</SelectItem>
                  <SelectItem value="Operatör">Operatör</SelectItem>
                  <SelectItem value="Kalite Kontrol Teknisyeni">Kalite Kontrol Teknisyeni</SelectItem>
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
                onValueChange={(value) => setEditedRole(value as User['role'])}
              >
                <SelectTrigger className="col-span-3">
                  <SelectValue placeholder="Rol Seçin" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Admin">Admin</SelectItem>
                  <SelectItem value="Yönetici">Yönetici</SelectItem>
                  <SelectItem value="Usta">Usta</SelectItem>
                  <SelectItem value="Operatör">Operatör</SelectItem>
                  <SelectItem value="Kalite Kontrol Teknisyeni">Kalite Kontrol Teknisyeni</SelectItem>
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
      
       <Dialog open={isHatDialogOpen} onOpenChange={setHatDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>{editingHat ? 'Hattı Düzenle' : 'Yeni Hat Ekle'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
                <div className="space-y-2">
                    <Label htmlFor="hat-name">Hat Adı</Label>
                    <Input id="hat-name" value={hatName} onChange={(e) => setHatName(e.target.value)} placeholder="örn: Kovan Hattı" disabled={!!editingHat} />
                    {editingHat && <p className="text-xs text-muted-foreground px-1">Hat adı, ilişkili verilerin bütünlüğü için değiştirilemez.</p>}
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="hat-category">Kategori</Label>
                    <Select value={hatCategory} onValueChange={(value) => setHatCategory(value)}>
                      <SelectTrigger id="hat-category">
                          <SelectValue placeholder="Kategori Seçin" />
                      </SelectTrigger>
                      <SelectContent>
                          {categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                </div>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setHatDialogOpen(false)}>İptal</Button>
                <Button onClick={handleSaveHat}>Kaydet</Button>
            </DialogFooter>
          </DialogContent>
      </Dialog>
      
      <Dialog open={isDepartmentDialogOpen} onOpenChange={setDepartmentDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>{editingDepartment ? 'Bölümü Düzenle' : 'Yeni Bölüm Ekle'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
                <div className="space-y-2">
                    <Label htmlFor="department-name">Bölüm Adı</Label>
                    <Input id="department-name" value={departmentName} onChange={(e) => setDepartmentName(e.target.value)} placeholder="örn: Kovan Pres" disabled={!!editingDepartment} />
                    {editingDepartment && <p className="text-xs text-muted-foreground px-1">Bölüm adı, ilişkili verilerin bütünlüğü için değiştirilemez.</p>}
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="department-category-select">Kategori</Label>
                    <Select value={departmentCategory} onValueChange={(value) => {
                      setDepartmentCategory(value);
                      setDepartmentHat("");
                    }}>
                      <SelectTrigger id="department-category-select">
                          <SelectValue placeholder="Kategori Seçin" />
                      </SelectTrigger>
                      <SelectContent>
                          {categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="department-hat-select">Hat</Label>
                    <Select value={departmentHat} onValueChange={(value) => setDepartmentHat(value)} disabled={!departmentCategory}>
                      <SelectTrigger id="department-hat-select">
                          <SelectValue placeholder={departmentCategory ? "Hat Seçin" : "Önce Kategori Seçin"} />
                      </SelectTrigger>
                      <SelectContent>
                          {hatsForSelectedCategory.map(h => <SelectItem key={h.id} value={h.name}>{h.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                </div>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setDepartmentDialogOpen(false)}>İptal</Button>
                <Button onClick={handleSaveDepartment}>Kaydet</Button>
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
                    {viewingUser?.role === 'Admin' || viewingUser?.role === 'Yönetici' ? (
                        <p className="text-sm text-muted-foreground">Yöneticiler tüm makinelere yetkilidir.</p>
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
