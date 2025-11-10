
"use client";

import * as React from "react";
import { useStore, type Subscription } from "@/lib/store";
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
import { MoreHorizontal, PlusCircle, Trash2, Mail, Loader2, Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { sendTestEmail, getReportHtml } from "./actions.tsx";
import { startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, parseISO } from "date-fns";
import { tr } from "date-fns/locale";
import { parseTurkishDate } from "@/lib/utils";
import _ from "lodash";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";

export default function SubscriptionsPage() {
  const { 
    subscriptions, 
    fetchSubscriptions,
    addSubscription,
    updateSubscription,
    deleteSubscription,
    dataLoaded,
    productionEntries,
    departments,
    machines
  } = useStore();
  
  const [isDialogOpen, setDialogOpen] = React.useState(false);
  const [editingSubscription, setEditingSubscription] = React.useState<Subscription | null>(null);
  const [isSendingTestMail, setIsSendingTestMail] = React.useState<string | null>(null);
  const [isPreviewOpen, setPreviewOpen] = React.useState(false);
  const [previewHtml, setPreviewHtml] = React.useState("");
  const [previewTitle, setPreviewTitle] = React.useState("");
  const { toast } = useToast();

  React.useEffect(() => {
    fetchSubscriptions();
  }, [fetchSubscriptions]);
  
  const handleSave = async (subscriptionData: Omit<Subscription, 'id' | 'status'>) => {
    try {
      if (editingSubscription) {
        await updateSubscription(editingSubscription.id, subscriptionData);
        toast({ title: "Başarılı", description: "Abonelik güncellendi." });
      } else {
        await addSubscription(subscriptionData);
        toast({ title: "Başarılı", description: "Yeni rapor aboneliği oluşturuldu." });
      }
      setDialogOpen(false);
      setEditingSubscription(null);
    } catch (error) {
       toast({ title: "Hata", description: "İşlem sırasında bir hata oluştu.", variant: "destructive" });
    }
  };
  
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

  const prepareReportData = React.useCallback((reportType: string, timeRange: 'Günlük' | 'Haftalık' | 'Aylık', selectedDepartmentNames: string[]) => {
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
      
      const relevantEntries = productionEntries.filter(entry => {
          const entryDate = parseTurkishDate(entry.timestamp);
          return entryDate >= startDate && entryDate <= endDate;
      });

      const deptsToInclude = selectedDepartmentNames[0] === 'all'
          ? departments.map(d => d.name)
          : selectedDepartmentNames;

      const entriesInDepts = relevantEntries.filter(entry => deptsToInclude.includes(entry.department));
      
      const machinesInDepts = machines.filter(m => deptsToInclude.includes(m.department));
      const allMetricNames = _.uniq(machinesInDepts.flatMap(m => m.metricDefinitions.map(def => def.name)));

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
  
  if (!dataLoaded.subscriptions) {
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
            <h1 className="text-3xl font-bold">Rapor Abonelikleri</h1>
            <p className="text-muted-foreground">
              Raporların otomatik olarak e-posta ile gönderilmesi için abonelikler oluşturun ve yönetin.
            </p>
          </div>
          <Button onClick={() => { setEditingSubscription(null); setDialogOpen(true); }}>
            <PlusCircle className="mr-2 h-4 w-4" />
            Yeni Abonelik Oluştur
          </Button>
        </div>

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
                {subscriptions.map((sub) => (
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
      </div>
      <SubscriptionDialog 
        key={editingSubscription?.id || 'new'}
        isOpen={isDialogOpen} 
        setOpen={setDialogOpen} 
        onSave={handleSave}
        subscription={editingSubscription}
       />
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


type SubscriptionDialogProps = {
    isOpen: boolean;
    setOpen: (isOpen: boolean) => void;
    onSave: (subscription: Omit<Subscription, 'id' | 'status'>) => void;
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
    
    const allDepartmentNames = React.useMemo(() => departments.map(d => d.name).sort(), [departments]);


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
                                {allDepartmentNames.map(deptName => (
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
