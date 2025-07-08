"use client"

import * as React from "react"
import { useStore, type User, type Message } from "@/lib/store"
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
import { Send, MessageSquare, Loader2 } from "lucide-react"

const getConversationId = (email1: string, email2: string) => {
    return [email1, email2].sort().join('--');
};

export default function MessagesPage() {
    const { currentUser, users, messages, sendMessage, listenForMessages, cleanupListener, markConversationAsRead, dataLoaded } = useStore();
    
    // Using a ref to hold a stable reference to the function to avoid useEffect dependency loops.
    const markConversationAsReadRef = React.useRef(markConversationAsRead);
    React.useEffect(() => {
        markConversationAsReadRef.current = markConversationAsRead;
    });

    const otherUsers = React.useMemo(() => {
        if (!currentUser) return [];
        // Filter out the current user and then remove any potential duplicates from the list.
        // This prevents the "duplicate key" error and ensures the UI is clean.
        // We use a Map keyed by the user's unique ID (or email as a fallback) to ensure uniqueness.
        const filteredUsers = users.filter(u => u.email !== currentUser?.email);
        const uniqueUsers = Array.from(new Map(filteredUsers.map(user => [user.id || user.email, user])).values());
        return uniqueUsers;
    }, [users, currentUser]);
    
    const [selectedUser, setSelectedUser] = React.useState<User | null>(null);
    const [newMessage, setNewMessage] = React.useState("");
    const scrollAreaRef = React.useRef<HTMLDivElement>(null);

    const conversationId = selectedUser && currentUser ? getConversationId(currentUser.email, selectedUser.email) : null;
    
    const conversationMessages = React.useMemo(() => {
        return conversationId ? messages[conversationId] || [] : [];
    }, [conversationId, messages]);
    
    React.useEffect(() => {
        if (conversationId) {
            listenForMessages(conversationId);
            
            return () => {
                cleanupListener(conversationId);
            }
        }
    }, [conversationId, listenForMessages, cleanupListener]);

    React.useEffect(() => {
      if (!conversationId || !currentUser || conversationMessages.length === 0) {
        return;
      }
    
      const lastMessage = conversationMessages[conversationMessages.length - 1];
      if (!lastMessage?.timestamp) return;

      const lastMessageTimestamp = new Date(lastMessage.timestamp).getTime();
      const lastReadTimestamp = currentUser.lastReadMessages?.[conversationId]
        ? new Date(currentUser.lastReadMessages[conversationId]).getTime()
        : 0;
      
      if (lastMessageTimestamp > lastReadTimestamp) {
          markConversationAsReadRef.current(conversationId);
      }
    }, [conversationId, conversationMessages, currentUser]);
    
    React.useEffect(() => {
        if (scrollAreaRef.current) {
             const scrollableView = scrollAreaRef.current.querySelector('div[data-radix-scroll-area-viewport]');
             if(scrollableView) {
                scrollableView.scrollTop = scrollableView.scrollHeight;
             }
        }
    }, [conversationMessages]);

    const handleSendMessage = async () => {
        if (newMessage.trim() === "" || !selectedUser) return;
        await sendMessage(selectedUser.email, newMessage);
        setNewMessage("");
    };
    
    const groupedUsers = React.useMemo(() => {
        if (!currentUser) return {};
        // Define the desired order of roles
        const roleOrder = ['Admin', 'Yönetici', 'Usta', 'Kalite Kontrol Teknisyeni', 'Operatör'];

        // First, enrich user data with last message info
        const usersWithMessageData = otherUsers.map(user => {
            const convId = getConversationId(currentUser.email, user.email);
            const convMessages = messages[convId] || [];
            const lastMessage = convMessages.length > 0 ? convMessages[convMessages.length - 1] : null;
            return {
                ...user,
                lastMessage,
            };
        });

        // Group users by role
        const groups: Record<string, (User & {lastMessage: Message | null})[]> = {};
        usersWithMessageData.forEach(user => {
            const role = user.role || 'Diğer';
            if (!groups[role]) {
                groups[role] = [];
            }
            groups[role].push(user);
        });

        // Sort users within each group by last message time
        for (const role in groups) {
            groups[role].sort((a, b) => {
                const timeA = a.lastMessage?.timestamp ? new Date(a.lastMessage.timestamp).getTime() : 0;
                const timeB = b.lastMessage?.timestamp ? new Date(b.lastMessage.timestamp).getTime() : 0;
                return timeB - timeA;
            });
        }
        
        // Order the groups themselves according to roleOrder
        const orderedGroups: Record<string, (User & {lastMessage: Message | null})[]> = {};
        roleOrder.forEach(role => {
            if (groups[role]) {
                orderedGroups[role] = groups[role];
            }
        });

        // Add any other roles not in the predefined order to the end
        Object.keys(groups).forEach(role => {
            if (!orderedGroups[role]) {
                orderedGroups[role] = groups[role];
            }
        });

        return orderedGroups;
    }, [otherUsers, messages, currentUser]);
    
    React.useEffect(() => {
        if (!selectedUser && Object.keys(groupedUsers).length > 0) {
            const firstUser = Object.values(groupedUsers).flat()[0];
            if (firstUser) {
                setSelectedUser(firstUser);
            }
        }
    }, [groupedUsers, selectedUser]);

  if (!currentUser || !dataLoaded.users) {
    return (
        <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-120px)]">
       <div className="mb-8">
        <h1 className="text-3xl font-bold">Mesajlar</h1>
        <p className="text-muted-foreground">
          Ekip içi özel iletişim. Mesajlarınız sadece sizinle alıcı arasında özeldir.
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
              {Object.entries(groupedUsers).map(([role, userList]) => (
                <div key={role}>
                    <h3 className="px-4 pt-4 pb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{role}</h3>
                    {userList.map(user => {
                        const lastMessageText = user.lastMessage 
                            ? `${user.lastMessage.senderEmail === currentUser.email ? 'Siz: ' : ''}${user.lastMessage.text}` 
                            : 'Henüz mesaj yok';
                        let lastMessageTime = '';
                        if (user.lastMessage?.timestamp) {
                            try {
                                lastMessageTime = new Date(user.lastMessage.timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit'});
                            } catch (e) {
                                // ignore invalid date
                            }
                        }

                        return (
                          <div key={user.id || user.email} onClick={() => setSelectedUser(user)} className={`flex items-center gap-3 p-3 mx-2 rounded-md cursor-pointer ${selectedUser?.email === user.email ? 'bg-muted' : 'hover:bg-muted/50'}`}>
                              <Avatar>
                                <AvatarImage data-ai-hint="person" src={user.avatar} />
                                <AvatarFallback>{user.fallback}</AvatarFallback>
                              </Avatar>
                              <div className="flex-1 overflow-hidden">
                                  <p className="font-semibold truncate">{user.name}</p>
                                  <p className="text-sm text-muted-foreground truncate">{lastMessageText}</p>
                              </div>
                              <span className="text-xs text-muted-foreground">{lastMessageTime}</span>
                          </div>
                        )
                    })}
                </div>
              ))}
            </ScrollArea>
          </div>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={75}>
         {selectedUser ? (
          <div className="flex h-full flex-col">
            <div className="p-4 flex items-center gap-3 border-b">
                <Avatar>
                    <AvatarImage data-ai-hint="person" src={selectedUser.avatar} />
                    <AvatarFallback>{selectedUser.fallback}</AvatarFallback>
                </Avatar>
                <div>
                    <h3 className="font-semibold">{selectedUser.name}</h3>
                    <p className="text-sm text-muted-foreground">{selectedUser.role}</p>
                </div>
            </div>
            <ScrollArea className="flex-grow p-4" ref={scrollAreaRef}>
                <div className="space-y-4">
                    {conversationMessages.map((message, index) => {
                        let messageTime = '';
                        if (message.timestamp) {
                           try {
                               messageTime = new Date(message.timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit'});
                           } catch (e) {
                               // ignore
                           }
                        }
                        return (
                            <div key={`${message.id}-${index}`} className={`flex ${message.senderEmail === currentUser.email ? 'justify-end' : 'justify-start'}`}>
                                <div className={`${message.senderEmail === currentUser.email ? 'bg-primary text-primary-foreground' : 'bg-muted'} p-3 rounded-lg max-w-md`}>
                                    <p>{message.text}</p>
                                    <p className={`text-xs mt-1 ${message.senderEmail === currentUser.email ? 'text-primary-foreground/70' : 'text-muted-foreground'} text-right`}>
                                        {messageTime}
                                    </p>
                                </div>
                            </div>
                        )
                    })}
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
           ) : (
            <div className="flex h-full items-center justify-center">
                <div className="text-center text-muted-foreground">
                    <MessageSquare className="mx-auto h-12 w-12" />
                    <p className="mt-2">Görüntülemek için bir kişi seçin.</p>
                </div>
            </div>
           )}
        </ResizablePanel>
      </ResizablePanelGroup>
      </Card>
    </div>
  )
}
