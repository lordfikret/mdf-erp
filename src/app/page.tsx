
"use client"

import * as React from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { useStore } from "@/lib/store"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { AlertCircle, Loader2 } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/hooks/use-toast"
import { auth } from "@/lib/firebase/config"
import { sendPasswordResetEmail } from "firebase/auth"
import { RegistrationRequestForm } from '@/components/registration-request-form';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export default function LoginPage() {
  const router = useRouter()
  const { login, loginWithId, loggedInUserEmail, currentUser, isLoading } = useStore()
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [loginId, setLoginId] = React.useState("")
  const [error, setError] = React.useState("")
  const [isLoggingIn, setIsLoggingIn] = React.useState(false);
  
  // Password reset states
  const { toast } = useToast()
  const [isResetOpen, setIsResetOpen] = React.useState(false)
  const [resetEmail, setResetEmail] = React.useState("")
  const [isSendingReset, setIsSendingReset] = React.useState(false)
  
  const idInputRef = React.useRef<HTMLInputElement>(null);
  const [returnTo] = React.useState<string | null>(() => {
    if (typeof window === "undefined") return null
    const candidate = new URLSearchParams(window.location.search).get("returnTo")
    return candidate && candidate.startsWith("/") && !candidate.startsWith("//") ? candidate : null
  });

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail) {
      toast({ title: "Hata", description: "Lütfen e-posta adresinizi girin.", variant: "destructive" });
      return;
    }
    setIsSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, resetEmail);
      toast({ title: "Başarılı", description: "Şifre sıfırlama bağlantısı e-posta adresinize gönderildi." });
      setIsResetOpen(false);
      setResetEmail("");
    } catch (err: any) {
      let errorMsg = "Bağlantı gönderilirken bir hata oluştu.";
      if (err.code === "auth/user-not-found") {
        errorMsg = "Bu e-posta adresine kayıtlı bir kullanıcı bulunamadı.";
      } else if (err.code === "auth/invalid-email") {
        errorMsg = "Geçersiz bir e-posta adresi girdiniz.";
      }
      toast({ title: "Hata", description: errorMsg, variant: "destructive" });
    } finally {
      setIsSendingReset(false);
    }
  };

  React.useEffect(() => {
    if (loggedInUserEmail && !isLoading && currentUser) {
      if (returnTo) {
        router.replace(returnTo);
      } else if (currentUser.role === 'Operatör') {
        router.replace("/operator-view");
      } else {
        router.replace("/dashboard");
      }
    }
  }, [loggedInUserEmail, isLoading, router, currentUser, returnTo]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLogin('email');
  }
  
  const handleIdLogin = async (e: React.FormEvent) => {
      e.preventDefault();
      await performLogin('id');
  }

  const performLogin = async (method: 'email' | 'id') => {
    setError("")
    setIsLoggingIn(true);

    let result;
    if (method === 'email') {
      if (!email || !password) {
        setError("Lütfen tüm alanları doldurun.")
        setIsLoggingIn(false);
        return;
      }
      result = await login(email, password);
    } else { // ID login
      if (!loginId) {
        setError("Lütfen Kullanıcı ID'nizi girin veya kartınızı okutun.");
        setIsLoggingIn(false);
        return;
      }
      result = await loginWithId(loginId);
    }

    if (!result.success) {
      setError(result.error || "Bir hata oluştu.");
    }
    
    // On success, useEffect will handle the redirect.
    setIsLoggingIn(false);
  }

  if (isLoading || loggedInUserEmail) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="login-bg relative flex min-h-screen flex-col items-center justify-center p-4 text-white">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
            <Image 
                src="/MEDEF_LOGO.png" 
                data-ai-hint="logo" 
                alt="Medefence Logo" 
                width={300} 
                height={300} 
                priority 
                className="object-contain"
            />
        </div>
        <Card className="bg-black/40 backdrop-blur-md border-white/20 text-white">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">ERP Sistemine Giriş</CardTitle>
            <CardDescription className="text-white/60">
              Devam etmek için bir giriş yöntemi seçin.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RegistrationRequestForm />
            <Tabs defaultValue="email" className="w-full" onValueChange={(val) => {
                if (val === 'id') {
                    // Short timeout to ensure DOM is ready after tab switch
                    setTimeout(() => idInputRef.current?.focus(), 50);
                }
            }}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="email">E-posta</TabsTrigger>
                <TabsTrigger value="id">ID ile Giriş</TabsTrigger>
              </TabsList>
              <TabsContent value="email">
                <form onSubmit={handleLogin} className="grid gap-4 pt-4">
                  <div className="grid gap-2">
                    <Label htmlFor="email" className="text-white/80">E-posta</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="ali.veli@medefence.net"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="bg-white/10 border-white/20 placeholder:text-gray-400 focus:bg-white/20 focus:ring-offset-0 focus:ring-yellow-400"
                      autoComplete="email"
                    />
                  </div>
                  <div className="grid gap-2">
                    <div className="flex justify-between items-center">
                      <Label htmlFor="password" className="text-white/80">Şifre</Label>
                      <button
                        type="button"
                        onClick={() => setIsResetOpen(true)}
                        className="text-xs text-yellow-400 hover:text-yellow-300 transition-colors"
                      >
                        Şifremi Unuttum
                      </button>
                    </div>
                    <Input 
                      id="password" 
                      type="password" 
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required 
                      className="bg-white/10 border-white/20 placeholder:text-gray-400 focus:bg-white/20 focus:ring-offset-0 focus:ring-yellow-400"
                      autoComplete="current-password"
                    />
                  </div>
                   <Button type="submit" className="w-full bg-white text-black hover:bg-gray-200 mt-2 font-semibold" disabled={isLoggingIn}>
                    {isLoggingIn && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Giriş Yap
                  </Button>
                </form>
              </TabsContent>
              <TabsContent value="id">
                 <form onSubmit={handleIdLogin} className="grid gap-4 pt-4">
                  <div className="grid gap-2">
                    <Label htmlFor="loginId" className="text-white/80">Kart Okutma Alanı</Label>
                    <Input
                      id="loginId"
                      ref={idInputRef}
                      type="password"
                      placeholder="Kartınızı okutunuz..."
                      value={loginId}
                      onChange={(e) => setLoginId(e.target.value)}
                      required
                      autoComplete="new-password"
                      autoCorrect="off"
                      spellCheck="false"
                      className="bg-white/10 border-white/20 placeholder:text-gray-400 focus:bg-white/20 focus:ring-offset-0 focus:ring-yellow-400 text-center tracking-[0.5em] text-lg font-bold"
                    />
                    <p className="text-[10px] text-white/50 text-center mt-1">
                      Güvenliğiniz için kart numarası gizli yazılır ve geçmişe kaydedilmez.
                    </p>
                  </div>
                  <Button type="submit" className="w-full bg-white text-black hover:bg-gray-200 mt-2 font-semibold" disabled={isLoggingIn}>
                    {isLoggingIn && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Giriş Yap
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
            
            {error && (
              <Alert variant="destructive" className="mt-4 bg-red-500/20 border-red-500/30 text-red-300">
                <AlertCircle className="h-4 w-4 !text-red-300" />
                <AlertTitle>Giriş Başarısız</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

          </CardContent>
        </Card>
        
        <Dialog open={isResetOpen} onOpenChange={setIsResetOpen}>
          <DialogContent className="sm:max-w-md bg-zinc-900 border-white/25 text-white">
            <DialogHeader>
              <DialogTitle className="text-white">Şifremi Sıfırla</DialogTitle>
              <DialogDescription className="text-white/60">
                Lütfen sisteme kayıtlı olan e-posta adresinizi girin. Size şifrenizi sıfırlayabilmeniz için bir bağlantı göndereceğiz.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="resetEmail" className="text-white/80">E-posta Adresi</Label>
                <Input
                  id="resetEmail"
                  type="email"
                  placeholder="isim.soyisim@medefence.net"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  required
                  className="bg-white/10 border-white/20 placeholder:text-gray-400 text-white focus:bg-white/20 focus:ring-offset-0 focus:ring-yellow-400"
                />
              </div>
              <DialogFooter className="sm:justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setIsResetOpen(false)} className="text-white/80 hover:text-white hover:bg-white/10">
                  İptal
                </Button>
                <Button type="submit" className="bg-yellow-500 hover:bg-yellow-600 text-black font-semibold" disabled={isSendingReset}>
                  {isSendingReset && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Bağlantıyı Gönder
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      <p className="absolute bottom-6 text-center w-full text-white/50 text-sm">
        Designed By Medef Defence
      </p>
    </div>
  )
}
