
"use client"

import * as React from "react"
import { useStore, type User, type Department } from "@/lib/store"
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
import { MoreHorizontal, Loader2 } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useToast } from "@/hooks/use-toast"
import Image from "next/image"

export default function SettingsPage() {
  const { users, addUser, updateUser, currentUser, updatePassword, updateUserMachineAuth, machines, departments, categories, addDepartment, updateDepartment, deleteDepartment, uploadAppLogo, logoUrl } = useStore();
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

  // Department state
  const [isDepartmentDialogOpen, setDepartmentDialogOpen] = React.useState(false);
  const [editingDepartment, setEditingDepartment] = React.useState<Department | null>(null);
  const [departmentName, setDepartmentName] = React.useState("");
  const [departmentCategory, setDepartmentCategory] = React.useState("");

  // Logo upload state
  const [selectedLogo, setSelectedLogo] = React.useState<File | null>(null);
  const [isUploadingLogo, setIsUploadingLogo] = React.useState(false);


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

  const handleOpenDepartmentDialog = (department: Department | null) => {
    setEditingDepartment(department);
    setDepartmentName(department ? department.name : "");
    setDepartmentCategory(department ? department.category : "");
    setDepartmentDialogOpen(true);
  };
  
  const handleSaveDepartment = async () => {
    if (!departmentName || !departmentCategory) {
      toast({ title: "Hata", description: "Bölüm adı ve kategori boş olamaz.", variant: "destructive" });
      return;
    }
    if (editingDepartment) {
      await updateDepartment(editingDepartment.id, { name: departmentName, category: departmentCategory });
      toast({ title: "Başarılı", description: "Bölüm güncellendi." });
    } else {
      await addDepartment({ name: departmentName, category: departmentCategory });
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

  const handleLogoUpload = async () => {
    if (!selectedLogo) {
      toast({ title: "Hata", description: "Lütfen bir logo dosyası seçin.", variant: "destructive" });
      return;
    }
    setIsUploadingLogo(true);
    try {
      await uploadAppLogo(selectedLogo);
      toast({ title: "Başarılı", description: "Uygulama logosu güncellendi." });
      setSelectedLogo(null);
    } catch (error) {
      console.error("Logo upload failed:", error);
      toast({ title: "Hata", description: "Logo yüklenirken bir sorun oluştu.", variant: "destructive" });
    } finally {
      setIsUploadingLogo(false);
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
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="profile">Profil</TabsTrigger>
            <TabsTrigger value="users">Kullanıcılar</TabsTrigger>
            {isAdminOrManager && <TabsTrigger value="departments">Bölümler</TabsTrigger>}
            {isAdminOrManager && <TabsTrigger value="general">Genel</TabsTrigger>}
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
                                    <TableHead>Kategori</TableHead>
                                    <TableHead className="text-right">Eylemler</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {departments.map((dep) => (
                                    <TableRow key={dep.id}>
                                        <TableCell className="font-medium">{dep.name}</TableCell>
                                        <TableCell>
                                            <Badge variant={dep.category === "9mm" ? "default" : "secondary"}>{dep.category}</Badge>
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
           <TabsContent value="general">
             {isAdminOrManager && (
                <Card>
                    <CardHeader>
                        <CardTitle>Genel Uygulama Ayarları</CardTitle>
                        <CardDescription>
                            Uygulamanın genel ayarlarını buradan yönetin.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div>
                          <Label>Uygulama Logosu</Label>
                          <p className="text-sm text-muted-foreground mb-2">
                            Giriş ekranında ve panelde görünecek olan logoyu buradan güncelleyebilirsiniz.
                          </p>
                          <div className="flex items-center gap-6 p-4 border rounded-md">
                              <div className="w-48">
                                {logoUrl && (
                                  <Image
                                    src={logoUrl}
                                    alt="Mevcut Logo"
                                    width={180}
                                    height={42}
                                    className="rounded-md"
                                  />
                                )}
                              </div>
                              <div className="flex-1 space-y-2">
                                <Input
                                  id="logo-upload"
                                  type="file"
                                  accept="image/png, image/jpeg, image/svg+xml"
                                  onChange={(e) => setSelectedLogo(e.target.files?.[0] || null)}
                                  disabled={isUploadingLogo}
                                />
                                 <p className="text-xs text-muted-foreground">
                                    Önerilen boyut: 180x42. PNG, JPG veya SVG formatında olabilir.
                                </p>
                              </div>
                          </div>
                        </div>
                    </CardContent>
                    <CardFooter>
                        <Button onClick={handleLogoUpload} disabled={isUploadingLogo || !selectedLogo}>
                            {isUploadingLogo && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Logoyu Kaydet
                        </Button>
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
      
      <Dialog open={isDepartmentDialogOpen} onOpenChange={setDepartmentDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>{editingDepartment ? 'Bölümü Düzenle' : 'Yeni Bölüm Ekle'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
                <div className="space-y-2">
                    <Label htmlFor="department-name">Bölüm Adı</Label>
                    <Input id="department-name" value={departmentName} onChange={(e) => setDepartmentName(e.target.value)} placeholder="örn: Kovan Pres"/>
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="department-category">Kategori</Label>
                    <Select value={departmentCategory} onValueChange={(value) => setDepartmentCategory(value)}>
                      <SelectTrigger id="department-category">
                          <SelectValue placeholder="Kategori Seçin" />
                      </SelectTrigger>
                      <SelectContent>
                          {categories.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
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
