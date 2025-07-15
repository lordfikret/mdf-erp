
"use client"

import * as React from "react"
import { useStore } from "@/lib/store"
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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { useToast } from "@/hooks/use-toast"
import { Loader2 } from "lucide-react"

export default function SettingsPage() {
  const { currentUser, updateUser, updatePassword } = useStore();
  const { toast } = useToast();

  // Profile Form State
  const [profileName, setProfileName] = React.useState("");
  const [profilePassword, setProfilePassword] = React.useState("");
  const [profilePasswordConfirm, setProfilePasswordConfirm] = React.useState("");
  
  React.useEffect(() => {
      if(currentUser) {
        setProfileName(currentUser.name || "");
      }
  }, [currentUser]);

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

  if (!currentUser) {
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
          <h1 className="text-3xl font-bold">Ayarlar</h1>
          <p className="text-muted-foreground">
            Hesap ve profil ayarlarınızı yönetin.
          </p>
        </div>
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
      </div>
    </>
  )
}
