
"use client"

import * as React from "react"
import { useStore } from "@/lib/store"
import { formatDistanceToNow } from "date-fns"
import { tr } from "date-fns/locale"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Megaphone, PlusCircle, Trash2, Loader2 } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"


export default function AnnouncementsPage() {
  const { announcements, addAnnouncement, deleteAnnouncement, currentUser, users, unreadAnnouncementsCount, markAnnouncementsAsRead, dataLoaded, fetchAnnouncements, fetchUsers } = useStore();
  const [isDialogOpen, setDialogOpen] = React.useState(false);
  const [newAnnouncementText, setNewAnnouncementText] = React.useState("");
  const [isDeleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [announcementToDelete, setAnnouncementToDelete] = React.useState<string | null>(null);


  React.useEffect(() => {
    fetchAnnouncements();
    fetchUsers();
  }, [fetchAnnouncements, fetchUsers]);

  React.useEffect(() => {
    if (unreadAnnouncementsCount > 0) {
      markAnnouncementsAsRead();
    }
  }, [unreadAnnouncementsCount, markAnnouncementsAsRead]);

  const canManageAnnouncements = currentUser?.role === 'Admin' || currentUser?.role === 'Yönetici';

  const handlePublish = async () => {
    if (newAnnouncementText.trim()) {
      await addAnnouncement(newAnnouncementText);
      setNewAnnouncementText("");
      setDialogOpen(false);
    }
  };
  
  const openDeleteDialog = (id: string) => {
    setAnnouncementToDelete(id);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (announcementToDelete) {
        deleteAnnouncement(announcementToDelete);
    }
    setDeleteDialogOpen(false);
    setAnnouncementToDelete(null);
  };

  if (!dataLoaded.announcements || !dataLoaded.users) {
    return (
        <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Duyurular</h1>
            <p className="text-muted-foreground">
              Tüm ekibe yönelik genel duyurular ve bildirimler.
            </p>
          </div>
          {canManageAnnouncements && (
            <Dialog open={isDialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <PlusCircle className="h-4 w-4 mr-2" />
                  Yeni Duyuru Yayınla
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[525px]">
                <DialogHeader>
                  <DialogTitle>Yeni Duyuru Oluştur</DialogTitle>
                  <DialogDescription>
                    Duyurunuzu aşağıya yazın. Yayınla'ya tıkladığınızda tüm kullanıcılara gösterilecektir.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid w-full gap-1.5">
                    <Label htmlFor="announcement-text">Duyuru Metni</Label>
                    <Textarea 
                      id="announcement-text" 
                      placeholder="Duyurunuzu buraya yazın..." 
                      rows={6}
                      value={newAnnouncementText}
                      onChange={(e) => setNewAnnouncementText(e.target.value)}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" onClick={handlePublish}>Yayınla</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>

        <div className="space-y-6">
          {announcements.length > 0 ? (
            announcements.map((announcement) => {
              const author = users.find(u => u.email === announcement.authorEmail);
              const authorAvatar = author?.avatar;
              const authorFallback = author?.fallback || announcement.authorName.charAt(0);
              
              return (
              <Card key={announcement.id} className="overflow-hidden">
                <CardHeader className="flex flex-row items-center gap-4 bg-muted/50 p-4">
                  <Avatar>
                      <AvatarImage data-ai-hint="person" src={authorAvatar} />
                      <AvatarFallback>{authorFallback}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                      <p className="font-semibold">{announcement.authorName}</p>
                      <p className="text-xs text-muted-foreground">
                          {announcement.authorRole} • {formatDistanceToNow(new Date(announcement.timestamp), { addSuffix: true, locale: tr })}
                      </p>
                  </div>
                  {canManageAnnouncements && (
                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive h-8 w-8" onClick={() => openDeleteDialog(announcement.id)}>
                        <Trash2 className="h-4 w-4" />
                        <span className="sr-only">Duyuruyu Sil</span>
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="p-6 text-sm whitespace-pre-wrap">
                  {announcement.text}
                </CardContent>
              </Card>
            )})
          ) : (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed p-12 text-center">
                <Megaphone className="h-12 w-12 text-muted-foreground" />
                <h3 className="mt-4 text-lg font-semibold">Henüz Duyuru Yok</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                    Yöneticiler tarafından bir duyuru yayınlandığında burada görünecektir.
                </p>
            </div>
          )}
        </div>
      </div>
      
       <AlertDialog open={isDeleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
            <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                <AlertDialogDescription>
                Bu eylem geri alınamaz. Bu duyuruyu kalıcı olarak silecektir.
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>İptal</AlertDialogCancel>
                <AlertDialogAction
                onClick={confirmDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                Sil
                </AlertDialogAction>
            </AlertDialogFooter>
            </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
