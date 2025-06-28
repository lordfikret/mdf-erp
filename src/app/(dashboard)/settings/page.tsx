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

type User = {
  name: string;
  email: string;
  avatar: string;
  fallback: string;
  role: "Admin" | "Yönetici" | "Operatör";
  lastLogin: string;
};

const initialUsers: User[] = [
  {
    name: "Admin User",
    email: "admin@example.com",
    avatar: "https://placehold.co/40x40.png",
    fallback: "AU",
    role: "Admin",
    lastLogin: "2 saat önce",
  },
  {
    name: "Ali Veli",
    email: "ali.veli@example.com",
    avatar: "https://placehold.co/40x40.png",
    fallback: "AV",
    role: "Yönetici",
    lastLogin: "5 saat önce",
  },
    {
    name: "Ayşe Yılmaz",
    email: "ayse.yilmaz@example.com",
    avatar: "https://placehold.co/40x40.png",
    fallback: "AY",
    role: "Operatör",
    lastLogin: "Dün",
  },
];


export default function SettingsPage() {
  const [users, setUsers] = React.useState<User[]>(initialUsers);

  const handleRoleChange = (email: string, newRole: User['role']) => {
    setUsers(users.map(user => user.email === email ? { ...user, role: newRole } : user));
  };


  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-bold">Ayarlar</h1>
        <p className="text-muted-foreground">
          Hesap ve uygulama ayarlarınızı yönetin.
        </p>
      </div>

      <Tabs defaultValue="profile" className="w-full">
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
                Kullanıcıları yönetin ve yetkilerini düzenleyin.
              </CardDescription>
            </CardHeader>
            <CardContent>
                 <Table>
                    <TableHeader>
                        <TableRow>
                        <TableHead>Kullanıcı</TableHead>
                        <TableHead>Rol</TableHead>
                        <TableHead>Son Giriş</TableHead>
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
                            <TableCell>{user.lastLogin}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                 </Table>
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
  )
}
