"use client"

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Send } from "lucide-react"

const users = [
    { name: "Ali Veli", avatar: "https://placehold.co/32x32.png", initial: "AV", message: "Tamamdır, kontrol ediyorum.", time: "10:30" },
    { name: "Ayşe Yılmaz", avatar: "https://placehold.co/32x32.png", initial: "AY", message: "Yeni verileri girdim.", time: "09:15" },
    { name: "Mehmet Öztürk", avatar: "https://placehold.co/32x32.png", initial: "MÖ", message: "Raporu gönderdim.", time: "Dün" },
    { name: "Fatma Kaya", avatar: "https://placehold.co/32x32.png", initial: "FK", message: "Makine bakıma alındı.", time: "2 gün önce" },
];

export default function MessagesPage() {
  return (
    <div className="flex flex-col h-[calc(100vh-120px)]">
       <div className="mb-8">
        <h1 className="text-3xl font-bold">Mesajlar</h1>
        <p className="text-muted-foreground">
          Ekip içi anlık iletişim.
        </p>
      </div>
      <Card className="flex-grow">
      <ResizablePanelGroup
        direction="horizontal"
        className="h-full rounded-lg border"
      >
        <ResizablePanel defaultSize={25} minSize={20} maxSize={30}>
          <div className="flex h-full flex-col">
            <div className="p-4">
              <h2 className="text-lg font-semibold">Kişiler</h2>
            </div>
            <Separator />
            <ScrollArea className="flex-grow">
              {users.map(user => (
                  <div key={user.name} className="flex items-center gap-3 p-4 hover:bg-muted/50 cursor-pointer">
                      <Avatar>
                        <AvatarImage data-ai-hint="person" src={user.avatar} />
                        <AvatarFallback>{user.initial}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 overflow-hidden">
                          <p className="font-semibold truncate">{user.name}</p>
                          <p className="text-sm text-muted-foreground truncate">{user.message}</p>
                      </div>
                      <span className="text-xs text-muted-foreground">{user.time}</span>
                  </div>
              ))}
            </ScrollArea>
          </div>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={75}>
          <div className="flex h-full flex-col">
            <div className="p-4 flex items-center gap-3 border-b">
                <Avatar>
                    <AvatarImage data-ai-hint="person" src="https://placehold.co/40x40.png" />
                    <AvatarFallback>AV</AvatarFallback>
                </Avatar>
                <div>
                    <h3 className="font-semibold">Ali Veli</h3>
                    <p className="text-sm text-muted-foreground">Aktif</p>
                </div>
            </div>
            <ScrollArea className="flex-grow p-4 space-y-4">
                 <div className="flex justify-start">
                    <div className="bg-muted p-3 rounded-lg max-w-xs">
                        <p>Merhaba, CNC Torna 1'in bugünkü üretim adedi nedir?</p>
                    </div>
                </div>
                 <div className="flex justify-end">
                    <div className="bg-primary text-primary-foreground p-3 rounded-lg max-w-xs">
                        <p>Merhaba, 2,500 adet. Sisteme girdim.</p>
                    </div>
                </div>
                <div className="flex justify-start">
                    <div className="bg-muted p-3 rounded-lg max-w-xs">
                        <p>Tamamdır, kontrol ediyorum.</p>
                    </div>
                </div>
            </ScrollArea>
            <div className="p-4 border-t">
              <div className="relative">
                <Input placeholder="Bir mesaj yazın..." className="pr-12" />
                <Button size="icon" className="absolute top-1/2 right-1.5 transform -translate-y-1/2 h-7 w-7">
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
      </Card>
    </div>
  )
}
