
"use client";

import * as React from "react";
import { useStore, type Subscription, type MailingList } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MoreHorizontal, PlusCircle, Trash2, Mail, Loader2, Eye, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { sendTestEmail, getReportHtml } from "./actions";
import { startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from "date-fns";
import { tr } from "date-fns/locale";
import { parseTurkishDate } from "@/lib/utils";
import _ from "lodash";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

export default function SubscriptionsPage() {
  const { 
    subscriptions, 
    fetchSubscriptions,
    addSubscription,
    updateSubscription,
    deleteSubscription,
    mailingLists,
    fetchMailingLists,
    addMailingList,
    updateMailingList,
    deleteMailingList,
    dataLoaded,
    productionEntries,
    departments,
    machines,
    fetchDepartments,
    fetchMachines,
    fetchAndSetProductionEntries
  } = useStore();
  
  const [activeTab, setActiveTab] = React.useState("subscriptions");
  const { toast } = useToast();

  // State lifting for dialog triggers
  const [isSubscriptionDialogOpen, setSubscriptionDialogOpen] = React.useState(false);
  const [isMailingListDialogOpen, setMailingListDialogOpen] = React.useState(false);
  const [editingSubscription, setEditingSubscription] = React.useState<Subscription | null>(null);
  const [editingList, setEditingList] = React.useState<MailingList | null>(null);
  const [reportDataLoaded, setReportDataLoaded] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    const today = new Date();
    const monthStart = startOfMonth(today);
    const monthEnd = endOfMonth(today);
    const weekStart = startOfWeek(today, { locale: tr });
    const weekEnd = endOfWeek(today, { locale: tr });

    void fetchSubscriptions();
    void fetchMailingLists();
    void fetchDepartments();
    void fetchMachines();

    void fetchAndSetProductionEntries({
      date: {
        from: weekStart < monthStart ? weekStart : monthStart,
        to: weekEnd > monthEnd ? weekEnd : monthEnd,
      },
      selectedCategory: 'all',
      selectedHat: 'all',
      selectedDepartment: 'all',
      selectedMachine: 'all',
      selectedWorkOrder: 'all',
    }).finally(() => {
      if (active) setReportDataLoaded(true);
    });

    return () => {
      active = false;
    };
  }, [fetchSubscriptions, fetchMailingLists, fetchDepartments, fetchMachines, fetchAndSetProductionEntries]);
  
  if (!dataLoaded.subscriptions
    || !dataLoaded.mailingLists
    || !dataLoaded.departments
    || !dataLoaded.machines
    || !reportDataLoaded) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const handleOpenNewDialog = () => {
    if (activeTab === 'subscriptions') {
      setEditingSubscription(null);
      setSubscriptionDialogOpen(true);
    } else {
      setEditingList(null);
      setMailingListDialogOpen(true);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Abonelikler ve Alıcılar</h1>
            <p className="text-muted-foreground">
              Otomatik rapor gönderimlerini ve alıcı listelerini yönetin.
            </p>
          </div>
          <Button onClick={handleOpenNewDialog}>
            <PlusCircle className="mr-2 h-4 w-4" />
            {activeTab === 'subscriptions' ? "Yeni Abonelik" : "Yeni Alıcı Listesi"}
          </Button>
        </div>

       <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="subscriptions">Rapor Abonelikleri</TabsTrigger>
            <TabsTrigger value="mailingLists">Alıcı Listeleri</TabsTrigger>
        </TabsList>
        <TabsContent value="subscriptions">
            <SubscriptionsTab 
                subscriptions={subscriptions} 
                productionEntries={productionEntries} 
                departments={departments}
                machines={machines}
                updateSubscription={updateSubscription}
                addSubscription={addSubscription}
                deleteSubscription={deleteSubscription}
                setDialogOpen={setSubscriptionDialogOpen}
                setEditingSubscription={setEditingSubscription}
            />
        </TabsContent>
        <TabsContent value="mailingLists">
            <MailingListsTab 
                mailingLists={mailingLists}
                addMailingList={addMailingList}
                updateMailingList={updateMailingList}
                deleteMailingList={deleteMailingList}
                setDialogOpen={setMailingListDialogOpen}
                setEditingList={setEditingList}
            />
        </TabsContent>
      </Tabs>

      <SubscriptionDialog 
          key={editingSubscription?.id || 'new-sub'}
          isOpen={isSubscriptionDialogOpen} 
          setOpen={setSubscriptionDialogOpen} 
          onSave={async (data) => {
              if (editingSubscription) {
                  await updateSubscription(editingSubscription.id, data);
                  toast({ title: "Başarılı", description: "Abonelik güncellendi." });
              } else {
                  await addSubscription(data);
                  toast({ title: "Başarılı", description: "Yeni rapor aboneliği oluşturuldu." });
              }
              setSubscriptionDialogOpen(false);
          }}
          subscription={editingSubscription}
      />

       <MailingListDialog
          key={editingList?.id || 'new-list'}
          isOpen={isMailingListDialogOpen}
          setOpen={setMailingListDialogOpen}
          onSave={async (data) => {
            if (editingList) {
              await updateMailingList(editingList.id, data);
              toast({ title: "Başarılı", description: "Alıcı listesi güncellendi." });
            } else {
              await addMailingList(data);
              toast({ title: "Başarılı", description: "Yeni alıcı listesi oluşturuldu." });
            }
            setMailingListDialogOpen(false);
          }}
          list={editingList}
          onClose={() => setEditingList(null)}
      />
    </div>
  );
}


interface SubscriptionsTabProps {
  subscriptions: Subscription[];
  productionEntries: any[]; // Assuming any for now until ProductionEntry is exported/defined
  departments: any[];
  machines: any[];
  updateSubscription: (id: string, updates: Partial<Subscription>) => Promise<void>;
  addSubscription: (sub: Omit<Subscription, 'id' | 'status'>) => Promise<void>;
  deleteSubscription: (id: string) => Promise<void>;
  setDialogOpen: (open: boolean) => void;
  setEditingSubscription: (sub: Subscription | null) => void;
}

function SubscriptionsTab({ 
    subscriptions, 
    productionEntries, 
    departments, 
    machines, 
    deleteSubscription, 
    updateSubscription,
    addSubscription,
    setDialogOpen, 
    setEditingSubscription 
}: SubscriptionsTabProps) {

  const [isSendingTestMail, setIsSendingTestMail] = React.useState<string | null>(null);
  const [isPreviewOpen, setPreviewOpen] = React.useState(false);
  const [previewHtml, setPreviewHtml] = React.useState("");
  const [previewTitle, setPreviewTitle] = React.useState("");
  const { toast } = useToast();

   const handleDelete = async (id: string) => {
     try {
       await deleteSubscription(id);
       toast({ title: "Başarılı", description: "Abonelik silindi." });
     } catch (error) {
       toast({ title: "Hata", description: "Abonelik silinirken bir hata oluştu.", variant: "destructive" });
     }
  }

  const handleToggleStatus = async (sub: Subscription) => {
    try {
        const newStatus = sub.status === 'active' ? 'paused' : 'active';
        await updateSubscription(sub.id, { status: newStatus });
        toast({ title: "Başarılı", description: `Abonelik durumu "${newStatus === 'active' ? 'Aktif' : 'Duraklatıldı'}" olarak güncellendi.`});
    } catch (error) {
        toast({ title: "Hata", description: "Durum güncellenirken bir hata oluştu.", variant: "destructive" });
    }
  }

  const prepareReportData = React.useCallback((
    reportType: string, 
    timeRange: 'Günlük' | 'Haftalık' | 'Aylık', 
    selectedDepartmentNames: string[]
  ) => {
      let data: any = {};
      const today = new Date();
      let startDate: Date;
      let endDate: Date;

      switch(timeRange) {
          case 'Haftalık':
              startDate = startOfWeek(today, { locale: tr });
              endDate = endOfWeek(today, { locale: tr });
              break;
          case 'Aylık':
              startDate = startOfMonth(today);
              endDate = endOfMonth(today);
              break;
          case 'Günlük':
          default:
              startDate = startOfDay(today);
              endDate = endOfDay(today);
              break;
      }
      
      const relevantEntries = productionEntries.filter((entry: any) => {
          const entryDate = parseTurkishDate(entry.timestamp);
          return entryDate && entryDate >= startDate && entryDate <= endDate;
      });

      const deptsToInclude = selectedDepartmentNames[0] === 'all'
          ? departments.map((d: any) => d.name)
          : selectedDepartmentNames;

      const entriesInDepts = relevantEntries.filter((entry: any) => deptsToInclude.includes(entry.department));
      
      const machinesInDepts = machines.filter((m: any) => deptsToInclude.includes(m.department));
      const allMetricNames = _.uniq(machinesInDepts.flatMap((m: any) => m.metricDefinitions.map((def: any) => def.name)));

      const dataByDepartment = _.chain(entriesInDepts)
        .groupBy('department')
        .map((deptEntries, deptName) => {
            const dataByMachine = _.chain(deptEntries)
                .groupBy('machine')
                .map((machineEntries, machineName) => {
                    const machineMetrics = allMetricNames.reduce((acc, metricName) => {
                        const sum = _.sumBy(machineEntries, entry => Number(entry.metrics[metricName]) || 0);
                        acc[metricName] = sum;
                        return acc;
                    }, {} as Record<string, number>);

                    return { machineName, metrics: machineMetrics };
                })
                .value();
            
            return { departmentName: deptName, machines: dataByMachine };
        })
        .value();

      data = {
          departments: dataByDepartment,
          allMetricNames: allMetricNames,
      };

      return data;
  }, [productionEntries, departments, machines]);

  const handleTestMail = async (sub: Subscription) => {
    setIsSendingTestMail(sub.id);
    try {
        const reportData = prepareReportData(sub.reportType, sub.reportTimeRange, sub.departments);
        
        const { html, text } = await getReportHtml({
          reportType: sub.reportType,
          timeRange: sub.reportTimeRange,
          data: reportData,
        });

        await sendTestEmail({
          to: sub.recipients,
          subject: `Test Raporu: ${sub.name}`,
          html,
          text,
        });

        toast({
          title: "Test Maili Gönderildi",
          description: `"${sub.name}" raporu için test maili başarıyla gönderildi.`,
        });
    } catch (error) {
      console.error("Failed to send test email:", error);
      toast({
        title: "Gönderim Başarısız",
        description: "Test maili gönderilirken bir hata oluştu.",
        variant: "destructive",
      });
    } finally {
      setIsSendingTestMail(null);
    }
  }

  const handlePreview = async (sub: Subscription) => {
    try {
      const reportData = prepareReportData(sub.reportType, sub.reportTimeRange, sub.departments);
      const { html } = await getReportHtml({
        reportType: sub.reportType,
        timeRange: sub.reportTimeRange,
        data: reportData,
      });
      setPreviewHtml(html);
      setPreviewTitle(`Önizleme: ${sub.name}`);
      setPreviewOpen(true);
    } catch (error) {
      console.error("Failed to generate preview:", error);
      toast({ title: "Önizleme Hatası", description: "Rapor önizlemesi oluşturulurken bir hata oluştu.", variant: "destructive"});
    }
  };

    return (
        <>
            <Card>
              <CardHeader>
                <CardTitle>Aktif Abonelikler</CardTitle>
                <CardDescription>
                  Oluşturulmuş tüm otomatik rapor gönderim görevleri.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Abonelik Adı</TableHead>
                      <TableHead>Rapor / Zaman Aralığı</TableHead>
                      <TableHead>Alıcılar</TableHead>
                      <TableHead>Sıklık</TableHead>
                      <TableHead>Durum</TableHead>
                      <TableHead className="text-right">Eylemler</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {subscriptions.map((sub: Subscription) => (
                      <TableRow key={sub.id}>
                        <TableCell className="font-medium">{sub.name}</TableCell>
                        <TableCell>
                          <div>{sub.reportType}</div>
                          <div className="text-xs text-muted-foreground">{sub.reportTimeRange}</div>
                        </TableCell>
                        <TableCell>
                            <div className="flex flex-col text-xs">
                                {sub.recipients.map(r => <span key={r}>{r}</span>)}
                            </div>
                        </TableCell>
                        <TableCell>{sub.frequency}</TableCell>
                        <TableCell>
                            <Badge variant={sub.status === 'active' ? 'default' : 'outline'} className={sub.status === 'active' ? 'bg-green-500' : ''}>
                                {sub.status === 'active' ? 'Aktif' : 'Duraklatıldı'}
                            </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                             <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                  <Button aria-haspopup="true" size="icon" variant="ghost">
                                  <MoreHorizontal className="h-4 w-4" />
                                  <span className="sr-only">Menüyü aç</span>
                                  </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                  <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                  <DropdownMenuItem onSelect={() => { setEditingSubscription(sub); setDialogOpen(true); }}>Düzenle</DropdownMenuItem>
                                  <DropdownMenuItem onSelect={() => handlePreview(sub)}>
                                    <Eye className="mr-2 h-4 w-4"/>
                                    Önizle
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onSelect={() => handleTestMail(sub)} disabled={isSendingTestMail === sub.id}>
                                    {isSendingTestMail === sub.id ? (
                                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    ) : (
                                      <Mail className="mr-2 h-4 w-4"/>
                                    )}
                                     Test Maili Gönder
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onSelect={() => handleToggleStatus(sub)}>{sub.status === 'active' ? 'Duraklat' : 'Aktif Et'}</DropdownMenuItem>
                                   <DropdownMenuItem className="text-destructive focus:text-destructive-foreground" onSelect={() => handleDelete(sub.id)}>
                                        <Trash2 className="mr-2 h-4 w-4" /> Sil
                                    </DropdownMenuItem>
                              </DropdownMenuContent>
                             </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                     {subscriptions.length === 0 && (
                        <TableRow>
                            <TableCell colSpan={6} className="h-24 text-center">Henüz abonelik oluşturulmadı.</TableCell>
                        </TableRow>
                     )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Dialog open={isPreviewOpen} onOpenChange={setPreviewOpen}>
                <DialogContent className="max-w-4xl h-[80vh]">
                    <DialogHeader>
                        <DialogTitle>{previewTitle}</DialogTitle>
                        <DialogDescription>
                            Bu, alıcının e-posta kutusunda göreceği raporun bir önizlemesidir.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="h-full w-full border rounded-md overflow-hidden">
                        <iframe
                            srcDoc={previewHtml}
                            className="w-full h-full"
                            title="E-posta Önizlemesi"
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setPreviewOpen(false)}>
                            Kapat
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

interface MailingListsTabProps {
  mailingLists: MailingList[];
  addMailingList: (data: any) => Promise<any>;
  updateMailingList: (id: string, data: any) => Promise<any>;
  deleteMailingList: (id: string) => Promise<any>;
  setDialogOpen: (open: boolean) => void;
  setEditingList: (list: MailingList | null) => void;
}

function MailingListsTab({ mailingLists, deleteMailingList, setDialogOpen, setEditingList }: MailingListsTabProps) {
  const [isAlertOpen, setAlertOpen] = React.useState(false);
  const [listToDelete, setListToDelete] = React.useState<string | null>(null);
  const { toast } = useToast();

  const handleDelete = (id: string) => {
    setListToDelete(id);
    setAlertOpen(true);
  };

  const confirmDelete = async () => {
    if (listToDelete) {
      await deleteMailingList(listToDelete);
      toast({ title: "Başarılı", description: "Alıcı listesi silindi." });
      setAlertOpen(false);
      setListToDelete(null);
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Alıcı Listeleri</CardTitle>
          <CardDescription>
            Rapor gönderimlerinde hızlıca seçmek için alıcı grupları oluşturun.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Liste Adı</TableHead>
                <TableHead>Alıcılar</TableHead>
                <TableHead className="text-right">Eylemler</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {mailingLists.map((list: MailingList) => (
                <TableRow key={list.id}>
                  <TableCell className="font-medium">{list.name}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {list.emails.map(email => <Badge key={email} variant="secondary">{email}</Badge>)}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => { setEditingList(list); setDialogOpen(true); }}>Düzenle</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => handleDelete(list.id)} className="text-destructive">Sil</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
               {mailingLists.length === 0 && (
                  <TableRow>
                      <TableCell colSpan={3} className="h-24 text-center">Henüz alıcı listesi oluşturulmadı.</TableCell>
                  </TableRow>
               )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <AlertDialog open={isAlertOpen} onOpenChange={setAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
            <AlertDialogDescription>
              Bu alıcı listesi kalıcı olarak silinecektir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Sil</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

interface MailingListDialogProps {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  onSave: (data: any) => Promise<any>;
  list: MailingList | null;
  onClose: () => void;
}

function MailingListDialog({ isOpen, setOpen, onSave, list, onClose }: MailingListDialogProps) {
  const [name, setName] = React.useState("");
  const [emails, setEmails] = React.useState("");
  const isEditing = !!list;

  React.useEffect(() => {
    if (list) {
      setName(list.name);
      setEmails(list.emails.join(", "));
    } else {
      setName("");
      setEmails("");
    }
  }, [list, isOpen]);

  const handleSubmit = () => {
    onSave({
      name,
      emails: emails.split(',').map(e => e.trim()).filter(Boolean),
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { setOpen(open); if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEditing ? "Alıcı Listesini Düzenle" : "Yeni Alıcı Listesi"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="list-name">Liste Adı</Label>
            <Input id="list-name" value={name} onChange={e => setName(e.target.value)} placeholder="Örn: Yönetim Ekibi" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="list-emails">E-posta Adresleri (Virgülle ayırın)</Label>
            <Textarea id="list-emails" value={emails} onChange={e => setEmails(e.target.value)} placeholder="ornek@mail.com, diger@mail.com" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => { setOpen(false); onClose(); }}>İptal</Button>
          <Button onClick={handleSubmit}>{isEditing ? "Kaydet" : "Oluştur"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface SubscriptionDialogProps {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  onSave: (data: any) => Promise<any>;
  subscription: Subscription | null;
}

function SubscriptionDialog({ isOpen, setOpen, onSave, subscription }: SubscriptionDialogProps) {
    const { departments } = useStore();
    const isEditing = !!subscription;
    
    const [name, setName] = React.useState("");
    const [reportType, setReportType] = React.useState("Üretim Raporu");
    const [reportTimeRange, setReportTimeRange] = React.useState<Subscription['reportTimeRange']>("Günlük");
    const [selectedDepartments, setSelectedDepartments] = React.useState<string[]>([]);
    const [recipients, setRecipients] = React.useState("");
    const [frequency, setFrequency] = React.useState("");
    
    const allDepartmentNames = React.useMemo(() => departments.map((d: any) => d.name).sort(), [departments]);


    React.useEffect(() => {
        if (subscription) {
            setName(subscription.name);
            setReportType(subscription.reportType);
            setReportTimeRange(subscription.reportTimeRange);
            setSelectedDepartments(subscription.departments || ['all']);
            setRecipients(subscription.recipients.join(', '));
            setFrequency(subscription.frequency);
        } else {
            setName("");
            setReportType("Üretim Raporu");
            setReportTimeRange("Günlük");
            setSelectedDepartments(['all']);
            setRecipients("");
            setFrequency("");
        }
    }, [subscription, isOpen]);


    const handleSubmit = () => {
        onSave({
            name,
            reportType,
            reportTimeRange,
            departments: selectedDepartments,
            recipients: recipients.split(',').map(r => r.trim()).filter(Boolean),
            frequency,
        })
    };

    return (
        <Dialog open={isOpen} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>{isEditing ? "Aboneliği Düzenle" : "Yeni Rapor Aboneliği"}</DialogTitle>
                    <DialogDescription>
                        Rapor gönderim ayarlarını yapılandırın.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor="sub-name">Abonelik Adı</Label>
                        <Input id="sub-name" value={name} onChange={e => setName(e.target.value)} placeholder="Örn: Günlük Yönetim Raporu" />
                    </div>
                     <div className="space-y-2">
                        <Label>Departmanlar</Label>
                        <ScrollArea className="h-40 w-full rounded-md border">
                            <div className="p-4 space-y-2">
                                <div className="flex items-center space-x-2">
                                    <Checkbox id="dept-all" checked={selectedDepartments.includes('all')}
                                        onCheckedChange={(checked) => setSelectedDepartments(checked ? ['all'] : [])}
                                    />
                                    <label htmlFor="dept-all" className="font-medium">Tüm Bölümler</label>
                                </div>
                                <hr className="my-2"/>
                                {allDepartmentNames.map((deptName: string) => (
                                    <div key={deptName} className="flex items-center space-x-2">
                                        <Checkbox id={`dept-${deptName}`} checked={selectedDepartments.includes(deptName) && !selectedDepartments.includes('all')}
                                            disabled={selectedDepartments.includes('all')}
                                            onCheckedChange={(checked) => {
                                                setSelectedDepartments(prev => 
                                                    checked ? [...prev, deptName] : prev.filter(d => d !== deptName)
                                                )
                                            }}
                                        />
                                        <label htmlFor={`dept-${deptName}`}>{deptName}</label>
                                    </div>
                                ))}
                            </div>
                        </ScrollArea>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                          <Label htmlFor="sub-report">Rapor Türü</Label>
                          <Select value={reportType} onValueChange={setReportType} disabled>
                              <SelectTrigger id="sub-report"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                  <SelectItem value="Üretim Raporu">Üretim Raporu</SelectItem>
                              </SelectContent>
                          </Select>
                      </div>
                      <div className="space-y-2">
                          <Label htmlFor="sub-time-range">Rapor Zaman Aralığı</Label>
                          <Select value={reportTimeRange} onValueChange={(v) => setReportTimeRange(v as any)}>
                              <SelectTrigger id="sub-time-range"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                  <SelectItem value="Günlük">Günlük (Her günün verisi)</SelectItem>
                                  <SelectItem value="Haftalık">Haftalık (Son 7 gün)</SelectItem>
                                  <SelectItem value="Aylık">Aylık (İçinde bulunulan ay)</SelectItem>
                              </SelectContent>
                          </Select>
                      </div>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="sub-recipients">Alıcılar (Virgülle ayırın)</Label>
                        <Textarea id="sub-recipients" value={recipients} onChange={e => setRecipients(e.target.value)} placeholder="ornek@mail.com, diger@mail.com" />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="sub-frequency">Gönderim Sıklığı</Label>
                         <Select value={frequency} onValueChange={setFrequency}>
                            <SelectTrigger id="sub-frequency"><SelectValue placeholder="Sıklık Seçin" /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Her Gün (08:00)">Her Gün (08:00)</SelectItem>
                                <SelectItem value="Her Gün (23:59)">Her Gün (23:59)</SelectItem>
                                <SelectItem value="Her Hafta Başı (Pzt. 08:00)">Her Hafta Başı (Pzt. 08:00)</SelectItem>
                                <SelectItem value="Her Ayın İlk Günü (08:00)">Her Ayın İlk Günü (08:00)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setOpen(false)}>İptal</Button>
                    <Button onClick={handleSubmit}>{isEditing ? "Değişiklikleri Kaydet" : "Oluştur"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
