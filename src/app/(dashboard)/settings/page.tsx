
"use client"

import * as React from "react"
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

const machineList = [ "CUP 9MM", "CUP 5.56", "ÖRS 9MM", "ÖRS 5.56", "FMJ 1", "FMJ 2", "FMJ OPTIK 1", "FMJ OPTIK 2", "KOVAN PRES 1", "KOVAN PRES 2", "TIRNAK AÇMA 1", "TIRNAK AÇMA 2", "TIRNAK AÇMA 3", "TIRNAK AÇMA 4", "TIRNAK AÇMA 5", "TIRNAK AÇMA 6", "KOVAN OPTİK 1", "KOVAN OPTİK 2", "KAPSÜL ÇAKMA 1", "KAPSÜL ÇAKMA 2", "KAPSÜL ÇAKMA 3", "KAPSÜL ÇAKMA 4", "KAPSÜL ÇAKMA 5", "KAPSÜL ÇAKMA 6", "OTOMATİK DOLUM 1", "OTOMATİK DOLUM 2", "MEKANİK DOLUM 3", "MEKANİK DOLUM 4", "MEKANİK DOLUM 5", "MEKANİK DOLUM 6", "MANUEL DOLUM 7", "MANUEL DOLUM 8", "MANUEL DOLUM 9", "LAKLAMA 1 - 9MM", "LAKLAMA 2 - 9MM", "OPTIK 9 MM", "CUP OPTIK 1", "CUP OPTIK 2", "CUP OPTIK 3", "CUP OPTIK 4", "5.56 Kapsül Çakma", "5.56 Otomatik Dolum 1" ];

type User = {
  name: string;
  email: string;
  avatar: string;
  fallback: string;
  role: "Admin" | "Yönetici" | "Operatör";
  lastLogin: string;
  assignedMachines: string[];
};

const initialUsers: User[] = [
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


export default function SettingsPage() {
  const [users, setUsers] = React.useState<User[]>(initialUsers);
  const [isAuthDialogOpen, setAuthDialogOpen] = React.useState(false);
  const [selectedUser, setSelectedUser] = React.useState<User | null>(null);
  const [tempAssignedMachines, setTempAssignedMachines] = React.useState<string[]>([]);

  const handleRoleChange = (email: string, newRole: User['role']) => {
    setUsers(users.map(user => user.email === email ? { ...user, role: newRole } : user));
  };

  const handleOpenAuthDialog = (user: User) => {
    setSelectedUser(user);
    setTempAssignedMachines(user.assignedMachines);
    setAuthDialogOpen(true);
  }

  const handleMachineCheckboxChange = (machineName: string, checked: boolean | 'indeterminate') => {
      setTempAssignedMachines(prev => 
        checked ? [...prev, machineName] : prev.filter(m => m !== machineName)
      );
  }

  const handleSaveMachineAuth = () => {
    if (!selectedUser) return;
    setUsers(users.map(user => 
        user.email === selectedUser.email 
        ? { ...user, assignedMachines: tempAssignedMachines } 
        : user
    ));
    setAuthDialogOpen(false);
    setSelectedUser(null);
    setTempAssignedMachines([]);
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
                  <Input id="name" defaultValue="Admin User" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" defaultValue="admin@example.com" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Yeni Şifre</Label>
                  <Input id="password" type="password" />
                </div>
              </CardContent>
              <CardFooter>
                <Button>Değişiklikleri Kaydet</Button>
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
                          <TableRow key={user.email}>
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
                                <Select
                                    value={user.role}
                                    onValueChange={(newRole) => handleRoleChange(user.email, newRole as User['role'])}
                                    disabled={user.role === 'Admin'}
                                  >
                                    <SelectTrigger className="w-[120px]">
                                      <SelectValue placeholder="Rol Seçin" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="Admin">Admin</SelectItem>
                                      <SelectItem value="Yönetici">Yönetici</SelectItem>
                                      <SelectItem value="Operatör">Operatör</SelectItem>
                                    </SelectContent>
                                  </Select>
                              </TableCell>
                               <TableCell>
                                <Tooltip>
                                  <TooltipTrigger>
                                     <Badge variant="outline">{user.assignedMachines.length === machineList.length ? 'Tümü' : `${user.assignedMachines.length} Makine`}</Badge>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <div className="max-w-xs p-2">
                                      {user.assignedMachines.length > 0 ? user.assignedMachines.join(', ') : 'Makine atanmamış'}
                                    </div>
                                  </TooltipContent>
                                </Tooltip>
                              </TableCell>
                              <TableCell>{user.lastLogin}</TableCell>
                               <TableCell className="text-right">
                                <Button 
                                  variant="outline" 
                                  size="sm"
                                  onClick={() => handleOpenAuthDialog(user)}
                                  disabled={user.role === 'Admin'}
                                >
                                  Yetki Ver
                                </Button>
                              </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                  </Table>
                </TooltipProvider>
              </CardContent>
              <CardFooter>
                <Button>Yeni Kullanıcı Ekle</Button>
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
                      <span className="font-semibold">{selectedUser?.name}</span> adlı kullanıcı için makine erişim yetkilerini düzenleyin.
                  </DialogDescription>
              </DialogHeader>
              <ScrollArea className="h-72 w-full rounded-md border">
                <div className="p-4 space-y-2">
                    {machineList.map(machine => (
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
    </>
  )
}
