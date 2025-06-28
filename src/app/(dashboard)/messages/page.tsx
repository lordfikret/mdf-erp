"use client"

import * as React from "react"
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
import { Send, Bot } from "lucide-react"

type User = { 
  name: string; 
  avatar: string; 
  initial: string; 
  lastMessage: string; 
  time: string;
};

type Message = {
    id: number;
    text: string;
    sender: 'user' | 'other';
    isTyping?: boolean;
}

const users: User[] = [
    { name: "Ali Veli", avatar: "https://placehold.co/32x32.png", initial: "AV", lastMessage: "Tamamdır, kontrol ediyorum.", time: "10:30" },
    { name: "Ayşe Yılmaz", avatar: "https://placehold.co/32x32.png", initial: "AY", lastMessage: "Yeni verileri girdim.", time: "09:15" },
    { name: "Mehmet Öztürk", avatar: "https://placehold.co/32x32.png", initial: "MÖ", lastMessage: "Raporu gönderdim.", time: "Dün" },
    { name: "Fatma Kaya", avatar: "https://placehold.co/32x32.png", initial: "FK", lastMessage: "Makine bakıma alındı.", time: "2 gün önce" },
];

const initialMessages: Message[] = [
    { id: 1, text: "Merhaba, CNC Torna 1'in bugünkü üretim adedi nedir?", sender: 'other' },
    { id: 2, text: "Merhaba, 2,500 adet. Sisteme girdim.", sender: 'user' },
    { id: 3, text: "Tamamdır, kontrol ediyorum.", sender: 'other' },
];

export default function MessagesPage() {
    const [selectedUser, setSelectedUser] = React.useState<User>(users[0]);
    const [messages, setMessages] = React.useState<Message[]>(initialMessages);
    const [newMessage, setNewMessage] = React.useState("");
    const scrollAreaRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        if (scrollAreaRef.current) {
             const scrollableView = scrollAreaRef.current.querySelector('div');
             if(scrollableView) {
                scrollableView.scrollTop = scrollableView.scrollHeight;
             }
        }
    }, [messages]);

    const handleSendMessage = () => {
        if (newMessage.trim() === "") return;

        const userMessage: Message = {
            id: messages.length + 1,
            text: newMessage,
            sender: 'user',
        };

        const typingIndicator: Message = {
            id: messages.length + 2,
            text: "",
            sender: 'other',
            isTyping: true,
        }

        setMessages(prev => [...prev, userMessage, typingIndicator]);
        setNewMessage("");

        // Simulate a reply
        setTimeout(() => {
            const replyMessage: Message = {
                id: messages.length + 3,
                text: "Anlaşıldı, hemen ilgileniyorum.",
                sender: 'other',
            };
            setMessages(prev => [...prev.filter(m => !m.isTyping), replyMessage]);
        }, 2000);
    };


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
                  <div key={user.name} onClick={() => setSelectedUser(user)} className={`flex items-center gap-3 p-4 cursor-pointer ${selectedUser.name === user.name ? 'bg-muted' : 'hover:bg-muted/50'}`}>
                      <Avatar>
                        <AvatarImage data-ai-hint="person" src={user.avatar} />
                        <AvatarFallback>{user.initial}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 overflow-hidden">
                          <p className="font-semibold truncate">{user.name}</p>
                          <p className="text-sm text-muted-foreground truncate">{user.lastMessage}</p>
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
                    <AvatarImage data-ai-hint="person" src={selectedUser.avatar} />
                    <AvatarFallback>{selectedUser.initial}</AvatarFallback>
                </Avatar>
                <div>
                    <h3 className="font-semibold">{selectedUser.name}</h3>
                    <p className="text-sm text-muted-foreground">Aktif</p>
                </div>
            </div>
            <ScrollArea className="flex-grow p-4" ref={scrollAreaRef}>
                <div className="space-y-4">
                    {messages.map(message => (
                        <div key={message.id} className={`flex ${message.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                            {message.isTyping ? (
                                <div className="bg-muted p-3 rounded-lg max-w-xs flex items-center space-x-2">
                                    <Bot className="h-5 w-5 animate-pulse" />
                                    <span className="text-sm text-muted-foreground italic">yazıyor...</span>
                                </div>
                            ) : (
                                <div className={`${message.sender === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted'} p-3 rounded-lg max-w-md`}>
                                    <p>{message.text}</p>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </ScrollArea>
            <div className="p-4 border-t">
              <form onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }} className="relative">
                <Input 
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Bir mesaj yazın..." 
                    className="pr-12" 
                    autoComplete="off"
                />
                <Button type="submit" size="icon" className="absolute top-1/2 right-1.5 transform -translate-y-1/2 h-7 w-7">
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </div>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
      </Card>
    </div>
  )
}
