"use client";

import * as React from "react";
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  QueryConstraint,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { format, endOfDay, startOfDay } from "date-fns";
import { tr } from "date-fns/locale";
import {
  Bug,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  Clock3,
  Eye,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  TicketCheck,
  UserRound,
} from "lucide-react";

import { db } from "@/lib/firebase/config";
import { useStore } from "@/lib/store";
import { prepareWorkflowNotification } from "@/lib/workflow-notification-client";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type TicketPriority = "Düşük" | "Normal" | "Yüksek" | "Kritik";
type TicketStatus = "Açık" | "İnceleniyor" | "Çözüm Bekliyor" | "Çözüldü" | "Kapandı";
type TicketCategory = "Ekran / Tasarım" | "Veri / Hesaplama" | "Yetki / Erişim" | "Raporlama" | "Üretim Girişi" | "Performans" | "Diğer";

type IssueTicket = {
  id: string;
  ticketNo: string;
  title: string;
  description: string;
  affectedArea: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  reporterId: string;
  reporterName: string;
  reporterRole: string;
  assigneeName: string;
  resolutionNote: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  resolvedAt: Timestamp | null;
  lastUpdatedById: string;
  lastUpdatedByName: string;
};

type TicketEvent = {
  id: string;
  action: "created" | "updated" | "status_changed";
  previousStatus: TicketStatus | null;
  status: TicketStatus;
  note: string;
  authorId: string;
  authorName: string;
  createdAt: Timestamp | null;
};

type TicketQueryOptions = {
  from: string;
  to: string;
  recordLimit: number;
};

const PRIORITIES: TicketPriority[] = ["Düşük", "Normal", "Yüksek", "Kritik"];
const STATUSES: TicketStatus[] = ["Açık", "İnceleniyor", "Çözüm Bekliyor", "Çözüldü", "Kapandı"];
const CATEGORIES: TicketCategory[] = ["Ekran / Tasarım", "Veri / Hesaplama", "Yetki / Erişim", "Raporlama", "Üretim Girişi", "Performans", "Diğer"];

const priorityClasses: Record<TicketPriority, string> = {
  "Düşük": "border-slate-200 bg-slate-100 text-slate-700",
  "Normal": "border-sky-200 bg-sky-50 text-sky-700",
  "Yüksek": "border-orange-200 bg-orange-50 text-orange-700",
  "Kritik": "border-rose-200 bg-rose-50 text-rose-700",
};

const priorityDots: Record<TicketPriority, string> = {
  "Düşük": "bg-slate-400",
  "Normal": "bg-sky-500",
  "Yüksek": "bg-orange-500",
  "Kritik": "bg-rose-600",
};

const statusClasses: Record<TicketStatus, string> = {
  "Açık": "border-rose-200 bg-rose-50 text-rose-700",
  "İnceleniyor": "border-amber-200 bg-amber-50 text-amber-700",
  "Çözüm Bekliyor": "border-violet-200 bg-violet-50 text-violet-700",
  "Çözüldü": "border-emerald-200 bg-emerald-50 text-emerald-700",
  "Kapandı": "border-slate-200 bg-slate-100 text-slate-600",
};

const dateFromFirestore = (value: unknown) => {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate();
  if (typeof value === "object" && value !== null && "toDate" in value && typeof (value as { toDate?: unknown }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate();
  }
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatTicketDate = (value: unknown, includeTime = true) => {
  const date = dateFromFirestore(value);
  if (!date) return "—";
  return format(date, includeTime ? "dd MMM yyyy · HH:mm" : "dd MMM yyyy", { locale: tr });
};

const initialCreateForm = {
  title: "",
  description: "",
  affectedArea: "",
  category: "Ekran / Tasarım" as TicketCategory,
  priority: "Normal" as TicketPriority,
};

export default function IssueTicketsPage() {
  const { currentUser, hasPermission } = useStore();
  const { toast } = useToast();

  const canView = hasPermission("view_issue_tickets");
  const canCreate = hasPermission("create_issue_ticket");
  const canManage = hasPermission("manage_issue_tickets");

  const [tickets, setTickets] = React.useState<IssueTicket[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isCreating, setIsCreating] = React.useState(false);
  const [isUpdating, setIsUpdating] = React.useState(false);
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [selectedTicket, setSelectedTicket] = React.useState<IssueTicket | null>(null);
  const [ticketEvents, setTicketEvents] = React.useState<TicketEvent[]>([]);
  const [eventsLoading, setEventsLoading] = React.useState(false);
  const [createForm, setCreateForm] = React.useState(initialCreateForm);

  const [fromDate, setFromDate] = React.useState("");
  const [toDate, setToDate] = React.useState("");
  const [recordLimit, setRecordLimit] = React.useState("10");
  const [loadedScope, setLoadedScope] = React.useState<TicketQueryOptions>({ from: "", to: "", recordLimit: 10 });
  const [searchTerm, setSearchTerm] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [priorityFilter, setPriorityFilter] = React.useState("all");

  const [editStatus, setEditStatus] = React.useState<TicketStatus>("Açık");
  const [editAssignee, setEditAssignee] = React.useState("");
  const [editResolution, setEditResolution] = React.useState("");

  const loadTickets = React.useCallback(async (options: TicketQueryOptions) => {
    if (!canView) return;
    if (options.from && options.to && options.from > options.to) {
      toast({ title: "Tarih aralığı hatalı", description: "Başlangıç tarihi bitiş tarihinden sonra olamaz.", variant: "destructive" });
      return;
    }

    setIsLoading(true);
    try {
      const constraints: QueryConstraint[] = [];
      if (options.from) {
        constraints.push(where("createdAt", ">=", Timestamp.fromDate(startOfDay(new Date(`${options.from}T00:00:00`)))));
      }
      if (options.to) {
        constraints.push(where("createdAt", "<=", Timestamp.fromDate(endOfDay(new Date(`${options.to}T00:00:00`)))));
      }
      const fetchLimit = canManage ? options.recordLimit : Math.max(options.recordLimit * 5, 100);
      constraints.push(orderBy("createdAt", "desc"), limit(fetchLimit));

      const snapshot = await getDocs(query(collection(db, "issueTickets"), ...constraints));
      const allLoaded = snapshot.docs.map(ticketDoc => ({ id: ticketDoc.id, ...ticketDoc.data() } as IssueTicket));
      const scoped = canManage
        ? allLoaded
        : allLoaded.filter(ticket => ticket.reporterId === currentUser?.id).slice(0, options.recordLimit);
      setTickets(scoped);
      setLoadedScope(options);
    } catch (error) {
      console.error("Sorun bildirimleri yüklenemedi:", error);
      toast({ title: "Kayıtlar yüklenemedi", description: "Sorun bildirimleri sorgulanırken bir hata oluştu.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, [canView, canManage, currentUser?.id, toast]);

  React.useEffect(() => {
    if (canView) {
      void loadTickets({ from: "", to: "", recordLimit: 10 });
    }
  }, [canView, loadTickets]);

  const filteredTickets = React.useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase("tr-TR");
    return tickets.filter(ticket => {
      if (statusFilter !== "all" && ticket.status !== statusFilter) return false;
      if (priorityFilter !== "all" && ticket.priority !== priorityFilter) return false;
      if (!normalizedSearch) return true;
      return [ticket.ticketNo, ticket.title, ticket.description, ticket.affectedArea, ticket.reporterName]
        .some(value => String(value || "").toLocaleLowerCase("tr-TR").includes(normalizedSearch));
    });
  }, [priorityFilter, searchTerm, statusFilter, tickets]);

  const loadedStats = React.useMemo(() => ({
    open: tickets.filter(ticket => !["Çözüldü", "Kapandı"].includes(ticket.status)).length,
    reviewing: tickets.filter(ticket => ticket.status === "İnceleniyor" || ticket.status === "Çözüm Bekliyor").length,
    resolved: tickets.filter(ticket => ticket.status === "Çözüldü" || ticket.status === "Kapandı").length,
    critical: tickets.filter(ticket => ticket.priority === "Kritik" && !["Çözüldü", "Kapandı"].includes(ticket.status)).length,
  }), [tickets]);

  const handleCreateTicket = async () => {
    if (!currentUser || !canCreate) return;
    const title = createForm.title.trim();
    const description = createForm.description.trim();
    const affectedArea = createForm.affectedArea.trim();
    if (title.length < 3 || title.length > 120) {
      toast({ title: "Başlık gerekli", description: "Başlık 3-120 karakter arasında olmalıdır.", variant: "destructive" });
      return;
    }
    if (description.length < 10 || description.length > 3000) {
      toast({ title: "Açıklama gerekli", description: "Sorunu en az 10 karakterle açıklayın.", variant: "destructive" });
      return;
    }
    if (affectedArea.length > 120) {
      toast({ title: "Alan adı çok uzun", description: "İlgili ekran veya alan en fazla 120 karakter olabilir.", variant: "destructive" });
      return;
    }

    setIsCreating(true);
    try {
      const ticketRef = doc(collection(db, "issueTickets"));
      const eventRef = doc(collection(ticketRef, "events"));
      const notice = await prepareWorkflowNotification(currentUser, "issue", ticketRef.id);
      const todayKey = format(new Date(), "yyyyMMdd");
      const counterRef = doc(db, "issueTicketCounters", todayKey);
      const ticketNo = await runTransaction(db, async (transaction) => {
        const counterSnapshot = await transaction.get(counterRef);
        const currentSequence = counterSnapshot.exists()
          ? Number(counterSnapshot.data().lastSequence || 0)
          : 0;
        const nextSequence = currentSequence + 1;
        const nextTicketNo = `TC-${todayKey}-${String(nextSequence).padStart(2, "0")}`;

        transaction.set(counterRef, {
          dateKey: todayKey,
          lastSequence: nextSequence,
          updatedAt: serverTimestamp(),
        }, { merge: true });
        transaction.set(ticketRef, {
          ticketNo: nextTicketNo,
          title,
          description,
          affectedArea,
          category: createForm.category,
          priority: createForm.priority,
          status: "Açık",
          reporterId: currentUser.id,
          reporterName: currentUser.name.slice(0, 80),
          reporterRole: currentUser.role.slice(0, 80),
          assigneeName: "",
          resolutionNote: "",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          resolvedAt: null,
          lastUpdatedById: currentUser.id,
          lastUpdatedByName: currentUser.name.slice(0, 80),
        });
        transaction.set(eventRef, {
          action: "created",
          previousStatus: null,
          status: "Açık",
          note: "Sorun bildirimi oluşturuldu.",
          authorId: currentUser.id,
          authorName: currentUser.name.slice(0, 80),
          createdAt: serverTimestamp(),
        });
        notice.write(transaction, null, { ticketNo: nextTicketNo, title, status: "Açık" });

        return nextTicketNo;
      });
      notice.dispatch();

      setCreateForm(initialCreateForm);
      setIsCreateOpen(false);
      toast({ title: "Ticket oluşturuldu", description: `${ticketNo} numaralı sorun bildirimi kaydedildi.` });
      await loadTickets(loadedScope);
    } catch (error) {
      console.error("Ticket oluşturulamadı:", error);
      toast({ title: "Ticket oluşturulamadı", description: "Kayıt sırasında bir hata oluştu.", variant: "destructive" });
    } finally {
      setIsCreating(false);
    }
  };

  const openTicketDetails = async (ticket: IssueTicket) => {
    setSelectedTicket(ticket);
    setEditStatus(ticket.status);
    setEditAssignee(ticket.assigneeName || "");
    setEditResolution(ticket.resolutionNote || "");
    setTicketEvents([]);
    setEventsLoading(true);
    try {
      const eventsSnapshot = await getDocs(query(
        collection(db, "issueTickets", ticket.id, "events"),
        orderBy("createdAt", "desc"),
        limit(20),
      ));
      setTicketEvents(eventsSnapshot.docs.map(eventDoc => ({ id: eventDoc.id, ...eventDoc.data() } as TicketEvent)));
    } catch (error) {
      console.error("Ticket geçmişi yüklenemedi:", error);
    } finally {
      setEventsLoading(false);
    }
  };

  const handleUpdateTicket = async () => {
    if (!selectedTicket || !currentUser || !canManage) return;
    const assigneeName = editAssignee.trim().slice(0, 80);
    const resolutionNote = editResolution.trim().slice(0, 2000);
    const hasChanged = editStatus !== selectedTicket.status
      || assigneeName !== (selectedTicket.assigneeName || "")
      || resolutionNote !== (selectedTicket.resolutionNote || "");
    if (!hasChanged) {
      toast({ title: "Değişiklik yok", description: "Kaydedilecek bir güncelleme bulunamadı." });
      return;
    }
    if (["Çözüldü", "Kapandı"].includes(editStatus) && resolutionNote.length < 5) {
      toast({ title: "Çözüm notu gerekli", description: "Çözülen veya kapatılan ticket için kısa bir çözüm notu yazın.", variant: "destructive" });
      return;
    }

    setIsUpdating(true);
    try {
      const ticketRef = doc(db, "issueTickets", selectedTicket.id);
      const eventRef = doc(collection(ticketRef, "events"));
      const statusChanged = editStatus !== selectedTicket.status;
      const notice = statusChanged ? await prepareWorkflowNotification(currentUser, "issue", selectedTicket.id) : null;
      const batch = writeBatch(db);
      batch.update(ticketRef, {
        status: editStatus,
        assigneeName,
        resolutionNote,
        updatedAt: serverTimestamp(),
        resolvedAt: ["Çözüldü", "Kapandı"].includes(editStatus) ? serverTimestamp() : null,
        lastUpdatedById: currentUser.id,
        lastUpdatedByName: currentUser.name.slice(0, 80),
      });
      batch.set(eventRef, {
        action: statusChanged ? "status_changed" : "updated",
        previousStatus: selectedTicket.status,
        status: editStatus,
        note: resolutionNote || (statusChanged ? `${selectedTicket.status} → ${editStatus}` : "Ticket bilgileri güncellendi."),
        authorId: currentUser.id,
        authorName: currentUser.name.slice(0, 80),
        createdAt: serverTimestamp(),
      });
      if (notice) {
        notice.write(batch, { status: selectedTicket.status }, { ticketNo: selectedTicket.ticketNo, title: selectedTicket.title, status: editStatus });
      }
      await batch.commit();
      notice?.dispatch();

      setSelectedTicket(null);
      toast({ title: "Ticket güncellendi", description: `${selectedTicket.ticketNo} başarıyla güncellendi.` });
      await loadTickets(loadedScope);
    } catch (error) {
      console.error("Ticket güncellenemedi:", error);
      toast({ title: "Güncelleme başarısız", description: "Ticket durumu kaydedilemedi.", variant: "destructive" });
    } finally {
      setIsUpdating(false);
    }
  };

  if (!canView) {
    return <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">Sorun bildirimlerini görüntüleme yetkiniz bulunmamaktadır.</div>;
  }

  return (
    <>
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-indigo-600">
              <Bug className="h-4 w-4" /> ERP Destek Merkezi
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-950">Sorun Bildirimleri</h1>
          </div>
          {canCreate && (
            <Button onClick={() => setIsCreateOpen(true)} className="h-10 bg-slate-900 px-5 text-white hover:bg-slate-800">
              <Plus className="mr-2 h-4 w-4" /> Yeni Sorun Bildir
            </Button>
          )}
        </div>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b bg-slate-50/70 px-5 py-4">
            <CardTitle className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Filter className="h-4 w-4 text-indigo-600" /> Kayıt Sorgusu
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <div className="grid gap-4 lg:grid-cols-[minmax(150px,0.8fr)_minmax(150px,0.8fr)_150px_auto] lg:items-end">
              <div className="space-y-2">
                <Label htmlFor="ticket-from-date" className="text-xs font-semibold text-slate-600">Başlangıç Tarihi</Label>
                <Input id="ticket-from-date" type="date" value={fromDate} onChange={event => setFromDate(event.target.value)} className="h-10" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ticket-to-date" className="text-xs font-semibold text-slate-600">Bitiş Tarihi</Label>
                <Input id="ticket-to-date" type="date" value={toDate} onChange={event => setToDate(event.target.value)} className="h-10" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-slate-600">Kayıt Sayısı</Label>
                <Select value={recordLimit} onValueChange={setRecordLimit}>
                  <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[10, 25, 50, 100].map(value => <SelectItem key={value} value={String(value)}>Son {value} kayıt</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={() => void loadTickets({ from: fromDate, to: toDate, recordLimit: Number(recordLimit) })}
                  disabled={isLoading}
                  className="h-10 flex-1 bg-slate-900 text-white hover:bg-slate-800 lg:flex-none"
                >
                  {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                  Kayıtları Getir
                </Button>
                <Button variant="outline" size="icon" className="h-10 w-10" disabled={isLoading} onClick={() => void loadTickets(loadedScope)} title="Yenile">
                  <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="border-rose-100 shadow-sm">
            <CardContent className="flex items-center justify-between p-5">
              <div><p className="text-xs font-semibold text-slate-500">Açık Sorun</p><p className="mt-1 text-2xl font-black text-slate-950">{loadedStats.open}</p></div>
              <div className="rounded-xl bg-rose-50 p-2.5 text-rose-600"><CircleDot className="h-5 w-5" /></div>
            </CardContent>
          </Card>
          <Card className="border-amber-100 shadow-sm">
            <CardContent className="flex items-center justify-between p-5">
              <div><p className="text-xs font-semibold text-slate-500">İşlemde</p><p className="mt-1 text-2xl font-black text-slate-950">{loadedStats.reviewing}</p></div>
              <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600"><Clock3 className="h-5 w-5" /></div>
            </CardContent>
          </Card>
          <Card className="border-emerald-100 shadow-sm">
            <CardContent className="flex items-center justify-between p-5">
              <div><p className="text-xs font-semibold text-slate-500">Sonuçlanan</p><p className="mt-1 text-2xl font-black text-slate-950">{loadedStats.resolved}</p></div>
              <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600"><CheckCircle2 className="h-5 w-5" /></div>
            </CardContent>
          </Card>
          <Card className="border-red-200 bg-red-50/40 shadow-sm">
            <CardContent className="flex items-center justify-between p-5">
              <div><p className="text-xs font-semibold text-red-700">Açık Kritik</p><p className="mt-1 text-2xl font-black text-red-950">{loadedStats.critical}</p></div>
              <div className="rounded-xl bg-red-100 p-2.5 text-red-700"><ShieldAlert className="h-5 w-5" /></div>
            </CardContent>
          </Card>
        </div>

        <Card className="min-w-0 overflow-hidden border-slate-200 shadow-sm">
          <CardHeader className="border-b bg-white px-5 py-4">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-slate-900 p-2.5 text-white"><TicketCheck className="h-5 w-5" /></div>
                <div>
                  <CardTitle className="text-base font-bold text-slate-900">Ticket Listesi</CardTitle>
                  <p className="mt-1 text-[11px] text-slate-500">{loadedScope.from || loadedScope.to ? "Seçilen tarih aralığı" : `Son ${loadedScope.recordLimit} kayıt`} · {tickets.length} kayıt yüklendi</p>
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative min-w-[220px]">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input value={searchTerm} onChange={event => setSearchTerm(event.target.value)} placeholder="Ticket veya sorun ara..." className="h-9 pl-9" />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="h-9 min-w-[150px]"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="all">Tüm Durumlar</SelectItem>{STATUSES.map(status => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                  <SelectTrigger className="h-9 min-w-[145px]"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="all">Tüm Aciliyetler</SelectItem>{PRIORITIES.map(priority => <SelectItem key={priority} value={priority}>{priority}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex h-52 items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-indigo-600" /></div>
            ) : filteredTickets.length > 0 ? (
              <div className="overflow-x-auto">
                <div className="min-w-[1080px]">
                  <div className="grid grid-cols-[130px_minmax(270px,1fr)_130px_150px_170px_155px_48px] border-b bg-slate-50 px-5 py-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <span>Ticket</span><span>Sorun</span><span>Aciliyet</span><span>Durum</span><span>Bildiren</span><span>Tarih</span><span />
                  </div>
                  {filteredTickets.map(ticket => (
                    <button
                      key={ticket.id}
                      type="button"
                      onClick={() => void openTicketDetails(ticket)}
                      className="grid w-full grid-cols-[130px_minmax(270px,1fr)_130px_150px_170px_155px_48px] items-center border-b border-slate-100 px-5 py-4 text-left transition-colors last:border-b-0 hover:bg-indigo-50/40"
                    >
                      <span className="font-mono text-[11px] font-bold text-indigo-700">{ticket.ticketNo}</span>
                      <span className="min-w-0 pr-5">
                        <span className="block truncate text-sm font-bold text-slate-900">{ticket.title}</span>
                        <span className="mt-1 block truncate text-[11px] text-slate-500">{ticket.affectedArea || ticket.category}</span>
                      </span>
                      <span><Badge variant="outline" className={cn("gap-1.5 text-[10px] font-bold", priorityClasses[ticket.priority])}><span className={cn("h-1.5 w-1.5 rounded-full", priorityDots[ticket.priority])} />{ticket.priority}</Badge></span>
                      <span><Badge variant="outline" className={cn("text-[10px] font-bold", statusClasses[ticket.status])}>{ticket.status}</Badge></span>
                      <span className="truncate pr-3 text-xs font-medium text-slate-700">{ticket.reporterName}</span>
                      <span className="text-[11px] text-slate-500">{formatTicketDate(ticket.createdAt)}</span>
                      <span className="flex justify-end"><ChevronRight className="h-4 w-4 text-slate-400" /></span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex h-52 flex-col items-center justify-center text-center">
                <Bug className="mb-3 h-8 w-8 text-slate-300" />
                <p className="text-sm font-semibold text-slate-600">Gösterilecek sorun bildirimi bulunamadı.</p>
                <p className="mt-1 text-xs text-slate-400">Filtreleri veya tarih aralığını değiştirip tekrar deneyin.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Bug className="h-5 w-5 text-indigo-600" /> Yeni Sorun Bildirimi</DialogTitle>
            <DialogDescription>Sorunun görüldüğü alanı ve etkisini açık biçimde yazın.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="ticket-title">Sorun Başlığı *</Label>
              <Input id="ticket-title" value={createForm.title} onChange={event => setCreateForm(previous => ({ ...previous, title: event.target.value }))} maxLength={120} placeholder="Örn: Üretim adetleri toplamı yanlış görünüyor" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Kategori *</Label>
                <Select value={createForm.category} onValueChange={(value: TicketCategory) => setCreateForm(previous => ({ ...previous, category: value }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIES.map(category => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Aciliyet *</Label>
                <Select value={createForm.priority} onValueChange={(value: TicketPriority) => setCreateForm(previous => ({ ...previous, priority: value }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{PRIORITIES.map(priority => <SelectItem key={priority} value={priority}><span className="flex items-center gap-2"><span className={cn("h-2 w-2 rounded-full", priorityDots[priority])} />{priority}</span></SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ticket-area">İlgili Sayfa / Alan</Label>
              <Input id="ticket-area" value={createForm.affectedArea} onChange={event => setCreateForm(previous => ({ ...previous, affectedArea: event.target.value }))} maxLength={120} placeholder="Örn: Üretim Girişi / Paketleme" />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between"><Label htmlFor="ticket-description">Sorunun Açıklaması *</Label><span className="text-[10px] text-slate-400">{createForm.description.length}/3000</span></div>
              <Textarea id="ticket-description" value={createForm.description} onChange={event => setCreateForm(previous => ({ ...previous, description: event.target.value }))} maxLength={3000} rows={7} placeholder="Ne yaparken sorun oluştu, beklenen sonuç neydi, ekranda ne gördünüz?" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateOpen(false)} disabled={isCreating}>İptal</Button>
            <Button onClick={() => void handleCreateTicket()} disabled={isCreating} className="bg-slate-900 text-white hover:bg-slate-800">
              {isCreating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />} Ticket Oluştur
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedTicket} onOpenChange={open => !open && setSelectedTicket(null)}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          {selectedTicket && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="font-mono text-[10px] text-indigo-700">{selectedTicket.ticketNo}</Badge>
                  <Badge variant="outline" className={cn("text-[10px] font-bold", priorityClasses[selectedTicket.priority])}>{selectedTicket.priority}</Badge>
                  <Badge variant="outline" className={cn("text-[10px] font-bold", statusClasses[selectedTicket.status])}>{selectedTicket.status}</Badge>
                </div>
                <DialogTitle className="pt-2 text-xl">{selectedTicket.title}</DialogTitle>
                <DialogDescription>{selectedTicket.category}{selectedTicket.affectedArea ? ` · ${selectedTicket.affectedArea}` : ""}</DialogDescription>
              </DialogHeader>

              <div className="grid gap-5">
                <div className="grid gap-3 rounded-xl border bg-slate-50/70 p-4 sm:grid-cols-3">
                  <div className="flex items-center gap-2"><UserRound className="h-4 w-4 text-slate-400" /><div><p className="text-[10px] font-bold uppercase text-slate-400">Bildiren</p><p className="text-xs font-semibold text-slate-700">{selectedTicket.reporterName}</p></div></div>
                  <div className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-slate-400" /><div><p className="text-[10px] font-bold uppercase text-slate-400">Açılış</p><p className="text-xs font-semibold text-slate-700">{formatTicketDate(selectedTicket.createdAt)}</p></div></div>
                  <div className="flex items-center gap-2"><Eye className="h-4 w-4 text-slate-400" /><div><p className="text-[10px] font-bold uppercase text-slate-400">Sorumlu</p><p className="text-xs font-semibold text-slate-700">{selectedTicket.assigneeName || "Atanmadı"}</p></div></div>
                </div>

                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Sorun Açıklaması</h3>
                  <div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700">{selectedTicket.description}</div>
                </div>

                {selectedTicket.resolutionNote && !canManage && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Çözüm Notu</h3>
                    <p className="whitespace-pre-wrap text-sm leading-6 text-emerald-900">{selectedTicket.resolutionNote}</p>
                  </div>
                )}

                {canManage && (
                  <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
                    <h3 className="mb-4 text-sm font-bold text-slate-900">Ticket Yönetimi</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2"><Label>Durum</Label><Select value={editStatus} onValueChange={(value: TicketStatus) => setEditStatus(value)}><SelectTrigger className="bg-white"><SelectValue /></SelectTrigger><SelectContent>{STATUSES.map(status => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent></Select></div>
                      <div className="space-y-2"><Label htmlFor="ticket-assignee">Sorumlu Kişi / Birim</Label><Input id="ticket-assignee" value={editAssignee} onChange={event => setEditAssignee(event.target.value)} maxLength={80} className="bg-white" placeholder="Örn: ERP Yönetimi" /></div>
                    </div>
                    <div className="mt-4 space-y-2"><Label htmlFor="ticket-resolution">Çözüm / İşlem Notu</Label><Textarea id="ticket-resolution" value={editResolution} onChange={event => setEditResolution(event.target.value)} maxLength={2000} rows={4} className="bg-white" placeholder="Yapılan işlemi veya beklenen aksiyonu yazın..." /></div>
                    <div className="mt-4 flex justify-end"><Button onClick={() => void handleUpdateTicket()} disabled={isUpdating} className="bg-indigo-600 text-white hover:bg-indigo-700">{isUpdating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Güncellemeyi Kaydet</Button></div>
                  </div>
                )}

                <div>
                  <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">İşlem Geçmişi</h3>
                  {eventsLoading ? (
                    <div className="flex h-20 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-indigo-600" /></div>
                  ) : ticketEvents.length > 0 ? (
                    <div className="space-y-2">
                      {ticketEvents.map(event => (
                        <div key={event.id} className="flex gap-3 rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                          <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-indigo-500" />
                          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold text-slate-800">{event.authorName}</p><span className="text-[10px] text-slate-400">{formatTicketDate(event.createdAt)}</span></div><p className="mt-1 text-xs leading-5 text-slate-600">{event.note}</p>{event.previousStatus && event.previousStatus !== event.status && <p className="mt-1 text-[10px] font-semibold text-indigo-600">{event.previousStatus} → {event.status}</p>}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-lg border border-dashed p-4 text-center text-xs text-slate-400">İşlem geçmişi bulunamadı.</p>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
