"use client";

import * as React from 'react';
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import {
  Download,
  History,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

import { db } from '@/lib/firebase/config';
import { useStore } from '@/lib/store';
import {
  AUDIT_ACTION_LABELS,
  AUDIT_LOGS_COLLECTION,
  AUDIT_MODULE_LABELS,
  type AuditAction,
  type AuditLogEntry,
  type AuditModule,
} from '@/lib/audit-log';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';

const PAGE_SIZE = 50;

const ACTION_BADGE_CLASS: Record<AuditAction, string> = {
  create: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300',
  update: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300',
  delete: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300',
  move: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300',
  checkout: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300',
  status: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300',
  permission: 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300',
  export: 'bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-200',
};

export default function AuditLogPage() {
  const { currentUser, hasPermission } = useStore();
  const { toast } = useToast();

  const canView = currentUser?.role === 'Admin' || hasPermission('view_audit_log');

  const [logs, setLogs] = React.useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [hasMore, setHasMore] = React.useState(false);
  const lastDocRef = React.useRef<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [searchTerm, setSearchTerm] = React.useState('');
  const [moduleFilter, setModuleFilter] = React.useState<string>('all');
  const [actionFilter, setActionFilter] = React.useState<string>('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [expandedId, setExpandedId] = React.useState<string | null>(null);

  const fetchLogs = React.useCallback(async (append = false) => {
    if (!canView) return;
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const baseRef = collection(db, AUDIT_LOGS_COLLECTION);
      const q = append && lastDocRef.current
        ? query(baseRef, orderBy('createdAt', 'desc'), startAfter(lastDocRef.current), limit(PAGE_SIZE))
        : query(baseRef, orderBy('createdAt', 'desc'), limit(PAGE_SIZE));
      const snap = await getDocs(q);
      const rows: AuditLogEntry[] = snap.docs.map(d => ({
        id: d.id,
        ...(d.data() as Omit<AuditLogEntry, 'id'>),
      }));
      lastDocRef.current = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : lastDocRef.current;
      setHasMore(snap.docs.length === PAGE_SIZE);
      setLogs(prev => (append ? [...prev, ...rows] : rows));
    } catch (err) {
      console.error('Audit log yüklenemedi:', err);
      toast({
        title: 'Kayıtlar yüklenemedi',
        description: 'İşlem geçmişi alınırken bir hata oluştu.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [canView, toast]);

  React.useEffect(() => {
    if (canView) void fetchLogs(false);
  }, [canView, fetchLogs]);

  const filteredLogs = React.useMemo(() => {
    const q = searchTerm.trim().toLocaleLowerCase('tr');
    return logs.filter(item => {
      if (moduleFilter !== 'all' && item.module !== moduleFilter) return false;
      if (actionFilter !== 'all' && item.action !== actionFilter) return false;
      if (dateFrom && item.createdAt.slice(0, 10) < dateFrom) return false;
      if (dateTo && item.createdAt.slice(0, 10) > dateTo) return false;
      if (q) {
        const haystack = [
          item.summary,
          item.entityLabel,
          item.entityId,
          item.actorName,
          item.actorRole,
          AUDIT_MODULE_LABELS[item.module] || item.module,
          AUDIT_ACTION_LABELS[item.action] || item.action,
        ]
          .filter(Boolean)
          .join(' ')
          .toLocaleLowerCase('tr');
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [logs, moduleFilter, actionFilter, dateFrom, dateTo, searchTerm]);

  const exportCsv = () => {
    const header = ['Tarih', 'Kullanıcı', 'Rol', 'Modül', 'İşlem', 'Kayıt', 'Açıklama'];
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      header.map(escape).join(';'),
      ...filteredLogs.map(r =>
        [
          r.createdAt ? format(new Date(r.createdAt), 'dd.MM.yyyy HH:mm:ss') : '',
          r.actorName,
          r.actorRole || '',
          AUDIT_MODULE_LABELS[r.module] || r.module,
          AUDIT_ACTION_LABELS[r.action] || r.action,
          r.entityLabel || r.entityId || '',
          r.summary,
        ]
          .map(escape)
          .join(';')
      ),
    ];
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `islem-gecmisi-${format(new Date(), 'yyyy-MM-dd-HHmm')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!canView) {
    return (
      <div className="mx-auto my-12 max-w-md rounded-xl border bg-card p-8 text-center space-y-3">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h1 className="text-lg font-semibold">Yetkisiz Erişim</h1>
        <p className="text-sm text-muted-foreground">
          İşlem Geçmişi (Audit Log) sayfasını görüntülemek için yetkiniz bulunmuyor.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <History className="h-6 w-6 text-primary" />
            Merkezi İşlem Geçmişi (Audit Log)
          </h1>
          <p className="text-sm text-muted-foreground">
            Kim, ne zaman, hangi modülde hangi işlemi yaptı — sayfalama ile veri dostu denetim kaydı.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void fetchLogs(false)} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Yenile
          </Button>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={filteredLogs.length === 0}>
            <Download className="h-4 w-4 mr-1.5" />
            CSV İndir ({filteredLogs.length})
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Filtreler</CardTitle>
          <CardDescription>
            Yüklü {logs.length} kayıttan {filteredLogs.length} tanesi gösteriliyor.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
            <div className="relative md:col-span-2">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Lot, sevkiyat, kullanıcı veya açıklama ara..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>

            <Select value={moduleFilter} onValueChange={setModuleFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Tüm Modüller" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Modüller</SelectItem>
                {(Object.keys(AUDIT_MODULE_LABELS) as AuditModule[]).map(key => (
                  <SelectItem key={key} value={key}>
                    {AUDIT_MODULE_LABELS[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={actionFilter} onValueChange={setActionFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Tüm İşlemler" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm İşlemler</SelectItem>
                {(Object.keys(AUDIT_ACTION_LABELS) as AuditAction[]).map(key => (
                  <SelectItem key={key} value={key}>
                    {AUDIT_ACTION_LABELS[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5">
              <Input
                type="date"
                value={dateFrom}
                onChange={e => setDateFrom(e.target.value)}
                title="Başlangıç tarihi"
                className="text-xs"
              />
              <Input
                type="date"
                value={dateTo}
                onChange={e => setDateTo(e.target.value)}
                title="Bitiş tarihi"
                className="text-xs"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
              <Loader2 className="h-5 w-5 animate-spin" />
              İşlem geçmişi yükleniyor...
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              Seçilen filtrelere uygun işlem kaydı bulunamadı.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[155px]">Tarih / Saat</TableHead>
                    <TableHead className="w-[160px]">Kullanıcı</TableHead>
                    <TableHead className="w-[150px]">Modül</TableHead>
                    <TableHead className="w-[130px]">İşlem</TableHead>
                    <TableHead className="w-[160px]">Kayıt / Lot</TableHead>
                    <TableHead>Açıklama</TableHead>
                    <TableHead className="w-[44px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLogs.map(item => {
                    const expanded = expandedId === item.id;
                    const hasMeta = item.metadata && Object.keys(item.metadata).length > 0;
                    return (
                      <React.Fragment key={item.id}>
                        <TableRow className="hover:bg-muted/40">
                          <TableCell className="text-xs font-mono whitespace-nowrap">
                            {item.createdAt
                              ? format(new Date(item.createdAt), 'dd.MM.yyyy HH:mm:ss', { locale: tr })
                              : '—'}
                          </TableCell>
                          <TableCell>
                            <div className="text-sm font-medium leading-tight">{item.actorName}</div>
                            {item.actorRole && (
                              <div className="text-[11px] text-muted-foreground">{item.actorRole}</div>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-xs font-normal">
                              {AUDIT_MODULE_LABELS[item.module] || item.module}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={`text-xs ${ACTION_BADGE_CLASS[item.action] || ''}`}
                            >
                              {AUDIT_ACTION_LABELS[item.action] || item.action}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs font-mono">
                            {item.entityLabel || item.entityId || '—'}
                          </TableCell>
                          <TableCell className="text-sm">{item.summary}</TableCell>
                          <TableCell>
                            {hasMeta && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => setExpandedId(expanded ? null : item.id)}
                                title="Detayları göster"
                              >
                                {expanded ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                        {expanded && hasMeta && (
                          <TableRow className="bg-muted/30">
                            <TableCell colSpan={7} className="p-3">
                              <pre className="text-xs font-mono whitespace-pre-wrap break-all text-muted-foreground">
                                {JSON.stringify(item.metadata, null, 2)}
                              </pre>
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {hasMore && !loading && (
            <div className="flex justify-center border-t p-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void fetchLogs(true)}
                disabled={loadingMore}
              >
                {loadingMore && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Daha Fazla Yükle (+{PAGE_SIZE})
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
