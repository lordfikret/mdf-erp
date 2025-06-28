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
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export default function SettingsPage() {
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
                        <TableRow>
                            <TableCell>
                                <div className="flex items-center gap-3">
                                    <Avatar>
                                        <AvatarImage src="https://placehold.co/40x40.png" data-ai-hint="person" />
                                        <AvatarFallback>AU</AvatarFallback>
                                    </Avatar>
                                    <div>
                                        <p className="font-medium">Admin User</p>
                                        <p className="text-sm text-muted-foreground">admin@example.com</p>
                                    </div>
                                </div>
                            </TableCell>
                            <TableCell><Badge>Admin</Badge></TableCell>
                            <TableCell>2 saat önce</TableCell>
                        </TableRow>
                        <TableRow>
                            <TableCell>
                                <div className="flex items-center gap-3">
                                    <Avatar>
                                        <AvatarImage src="https://placehold.co/40x40.png" data-ai-hint="person" />
                                        <AvatarFallback>AV</AvatarFallback>
                                    </Avatar>
                                    <div>
                                        <p className="font-medium">Ali Veli</p>
                                        <p className="text-sm text-muted-foreground">ali.veli@example.com</p>
                                    </div>
                                </div>
                            </TableCell>
                            <TableCell><Badge variant="secondary">Kullanıcı</Badge></TableCell>
                            <TableCell>5 saat önce</TableCell>
                        </TableRow>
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
