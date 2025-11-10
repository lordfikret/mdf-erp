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
    hats,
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

  const prepareReportData = React.useCallback((reportType: string, timeRange: 'Günlük' | 'Haftalık' | 'Aylık') => {
      let data: any = {};

      if (reportType === 'Kapsül Raporu') {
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

            const entries = productionEntries.filter(entry => {
                const hat = hats.find(h => h.name === entry.hat);
                const category = hat?.category;
                const isKapsul = category === 'Kapsül Montaj' || (entry.hat && entry.hat.includes("Kapsül"));
                if (!isKapsul) return false;

                const entryDate = parseTurkishDate(entry.timestamp);
                return entryDate >= startDate && entryDate <= endDate;
            });
            
            const kapsulDepartments = departments.filter(d => hats.some(h => (h.category === 'Kapsül Montaj' || h.name.includes("Kapsül")) && h.name === d.hat)).sort((a,b) => a.sortOrder - b.sortOrder);
            const machinesByDepartment = _.groupBy(machines.sort((a,b) => (a.sortOrder || 0) - (b.sortOrder || 0)), 'department');
            
            // Get unique dates from the filtered entries
            const uniqueDates = _.uniq(entries.map(entry => parseTurkishDate(entry.timestamp).toLocaleDateString('tr-TR'))).sort((a, b) => parseTurkishDate(a).getTime() - parseTurkishDate(b).getTime());

            const allVardiyas = ['X', 'Y', 'Z'];
            const allKalibres = ['SP', 'SR', 'LR'];
            
            // Pre-group data for faster lookups
            const groupedByDateVardiyaKalibre = _.groupBy(entries, (entry) => {
                const vardiya = entry.metrics['Vardiya'] || 'Bilinmiyor';
                const kalibre = entry.metrics['Kalibre'] || 'Bilinmiyor';
                const datePart = parseTurkishDate(entry.timestamp).toLocaleDateString('tr-TR');
                return `${datePart}#${vardiya}#${kalibre}`;
            });

            // Build the full report data structure
            const processedData = uniqueDates.flatMap(date =>
                allVardiyas.flatMap(vardiya =>
                    allKalibres.map(kalibre => {
                        const key = `${date}#${vardiya}#${kalibre}`;
                        const groupEntries = groupedByDateVardiyaKalibre[key] || [];

                        const hat1Data: Record<string, { uretim: number; hurda: number }> = {};
                        const hat2Data: Record<string, { uretim: number; hurda: number }> = {};
                        
                        groupEntries.forEach(entry => {
                            const machine = machines.find(m => m.name === entry.machine);
                            if (!machine) return;

                            const uretim = Number(entry.metrics['Üretim Adedi']) || Number(entry.metrics['Paketlenen Adet']) || 0;
                            const hurda = Number(entry.metrics['Hurda']) || Number(entry.metrics['Fire']) || 0;

                            const targetHatData = machine.name.includes('1.Hat') ? hat1Data : hat2Data;
                            if (!targetHatData[machine.name]) {
                                targetHatData[machine.name] = { uretim: 0, hurda: 0 };
                            }
                            targetHatData[machine.name].uretim += uretim;
                            targetHatData[machine.name].hurda += hurda;
                        });

                        return { date, vardiya, kalibre, hat1: hat1Data, hat2: hat2Data };
                    })
                )
            ).filter(row => {
                // Keep the row if it has any production data
                return Object.values(row.hat1).some(d => d.uretim > 0 || d.hurda > 0) ||
                       Object.values(row.hat2).some(d => d.uretim > 0 || d.hurda > 0);
            });
            
            const totals: any = { hat1: {}, hat2: {} };
            processedData.forEach(row => {
                 kapsulDepartments.forEach(dept => {
                  (machinesByDepartment[dept.name] || []).forEach(machine => {
                      if(row.hat1[machine.name]){
                          if (!totals.hat1[machine.name]) totals.hat1[machine.name] = { uretim: 0, hurda: 0 };
                          totals.hat1[machine.name].uretim += row.hat1[machine.name].uretim;
                          totals.hat1[machine.name].hurda += row.hat1[machine.name].hurda;
                      }
                      if(row.hat2[machine.name]){
                          if (!totals.hat2[machine.name]) totals.hat2[machine.name] = { uretim: 0, hurda: 0 };
                          totals.hat2[machine.name].uretim += row.hat2[machine.name].uretim;
                          totals.hat2[machine.name].hurda += row.hat2[machine.name].hurda;
                      }
                  });
              });
            });
            
             const packageTotals = processedData.reduce((acc, row) => {
                 const paketleme1 = machines.find(m => m.name.includes('Paketleme (1.Hat)'));
                 const paketleme2 = machines.find(m => m.name.includes('Paketleme (2.Hat)'));
                 let rowTotal = 0;
                 if (paketleme1 && row.hat1[paketleme1.name]) rowTotal += row.hat1[paketleme1.name].uretim;
                 if (paketleme2 && row.hat2[paketleme2.name]) rowTotal += row.hat2[paketleme2.name].uretim;
                 
                 if (row.kalibre === 'SP') acc.SP += rowTotal;
                 else if (row.kalibre === 'SR') acc.SR += rowTotal;
                 else if (row.kalibre === 'LR') acc.LR += rowTotal;
                 return acc;
            }, { SP: 0, SR: 0, LR: 0 });

            data = { reportData: processedData, reportTotals: totals, packageTotals, departments: kapsulDepartments, machinesByDepartment };
      }
      // Add other report types here
      // else if (sub.reportType === 'Arıza Raporu') { ... }

      return data;
  }, [productionEntries, departments, hats, machines]);

  const handleTestMail = async (sub: Subscription) => {
    setIsSendingTestMail(sub.id);
    try {
        const reportData = prepareReportData(sub.reportType, sub.reportTimeRange);
        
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
      const reportData = prepareReportData(sub.reportType, sub.reportTimeRange);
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
    const isEditing = !!subscription;
    
    const [name, setName] = React.useState("");
    const [reportType, setReportType] = React.useState("");
    const [reportTimeRange, setReportTimeRange] = React.useState<Subscription['reportTimeRange']>("Günlük");
    const [recipients, setRecipients] = React.useState("");
    const [frequency, setFrequency] = React.useState("");

    React.useEffect(() => {
        if (subscription) {
            setName(subscription.name);
            setReportType(subscription.reportType);
            setReportTimeRange(subscription.reportTimeRange);
            setRecipients(subscription.recipients.join(', '));
            setFrequency(subscription.frequency);
        } else {
            setName("");
            setReportType("");
            setReportTimeRange("Günlük");
            setRecipients("");
            setFrequency("");
        }
    }, [subscription, isOpen]);


    const handleSubmit = () => {
        onSave({
            name,
            reportType,
            reportTimeRange,
            recipients: recipients.split(',').map(r => r.trim()).filter(Boolean),
            frequency,
        })
    };

    return (
        <Dialog open={isOpen} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-lg">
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
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                          <Label htmlFor="sub-report">Rapor Türü</Label>
                          <Select value={reportType} onValueChange={setReportType}>
                              <SelectTrigger id="sub-report"><SelectValue placeholder="Rapor Seçin" /></SelectTrigger>
                              <SelectContent>
                                  <SelectItem value="Kapsül Raporu">Kapsül Raporu</SelectItem>
                                  <SelectItem value="Arıza Raporu">Arıza Raporu</SelectItem>
                                  <SelectItem value="Sevkiyat Raporu">Sevkiyat Raporu</SelectItem>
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
