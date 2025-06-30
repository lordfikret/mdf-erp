"use client"

import * as React from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { useStore } from "@/lib/store"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { AlertCircle, Loader2 } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"

export default function LoginPage() {
  const router = useRouter()
  const { login, loggedInUserEmail, isLoading, logoUrl } = useStore()
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [error, setError] = React.useState("")
  const [isLoggingIn, setIsLoggingIn] = React.useState(false);

  React.useEffect(() => {
    if (loggedInUserEmail && !isLoading) {
      router.replace("/dashboard");
    }
  }, [loggedInUserEmail, isLoading, router]);


  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setIsLoggingIn(true);

    if (!email || !password) {
      setError("Lütfen tüm alanları doldurun.")
      setIsLoggingIn(false);
      return
    }

    const result = await login(email, password)
    if (!result.success) {
      setError(result.error || "Bir hata oluştu.");
    }
    // No need to handle success, the onAuthStateChanged listener in store.tsx will trigger the redirect.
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
    <div className="login-bg relative flex items-center justify-center min-h-screen text-white">
      <Card className="mx-auto max-w-sm w-full bg-black/40 backdrop-blur-sm border-white/10 text-white">
        <CardHeader>
          <div className="flex justify-center mb-4">
             {logoUrl ? (
                <Image 
                  src={logoUrl} 
                  data-ai-hint="logo" 
                  alt="Uygulama Logosu" 
                  width={180} 
                  height={42} 
                  priority />
              ) : (
                <Skeleton className="w-[180px] h-[42px] bg-white/10" />
              )
            }
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="grid gap-4">
            {error && (
              <Alert variant="destructive" className="bg-red-500/20 border-red-500/30 text-red-300">
                <AlertCircle className="h-4 w-4 !text-red-300" />
                <AlertTitle>Giriş Başarısız</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="grid gap-2">
              <Label htmlFor="email" className="text-white/80">E-posta</Label>
              <Input
                id="email"
                type="email"
                placeholder="ornek@sirket.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="bg-white/5 border-white/20 placeholder:text-gray-500"
                autoComplete="email"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password" className="text-white/80">Şifre</Label>
              <Input 
                id="password" 
                type="password" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required 
                className="bg-white/5 border-white/20 placeholder:text-gray-500"
                autoComplete="current-password"
              />
            </div>
            <Button type="submit" className="w-full bg-black text-white hover:bg-zinc-800" disabled={isLoggingIn}>
               {isLoggingIn && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Giriş Yap
            </Button>
          </form>
        </CardContent>
      </Card>
      <p className="absolute bottom-6 text-center w-full text-white/50 text-sm">
        Designed By Medef Defence
      </p>
    </div>
  )
}
