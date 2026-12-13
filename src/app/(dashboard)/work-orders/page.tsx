"use client";

import * as React from "react";
import Link from "next/link";
import { collection, getDocs, query, where } from "firebase/firestore";
import { format } from "date-fns";
import { tr } from "date-fns/locale";
import { type DateRange } from "react-day-picker";
import { renderToStaticMarkup } from "react-dom/server";
import {
  AlertTriangle,
  BrainCircuit,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Gauge,
  HelpCircle,
  Loader2,
  MoreHorizontal,
  Pencil,
  PlayCircle,
  PlusCircle,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Target,
  Trash2,
  X,
} from "lucide-react";

import { db } from "@/lib/firebase/config";
import {
  useStore,
  type WorkOrder,
  type Machine,
  type Department,
  type Hat,
  type Malfunction,
  type Downtime,
} from "@/lib/store";
import { workOrderDepartmentNet } from "@/lib/production-calculations";
import { logAuditEvent } from "@/lib/audit-log";
import { cn, parseTurkishDate } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { runWorkOrderAnalysis } from "./actions";
import { type WorkOrderAnalysisOutput } from "@/ai/flows/analyze-work-order-flow";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";

const clampPct = (val: number) => Math.min(100, Math.max(0, Number.isFinite(val) ? val : 0));
const norm = (v: unknown) => String(v ?? "").trim().toLocaleLowerCase("tr");

const MetricInput = ({
  metric,
  value,
  onChange,
}: {
  metric: Machine["metricDefinitions"][0];
  value: string;
  onChange: (value: string) => void;
}) => {
  const roleClasses: Record<string, string> = {
    primary: "bg-green-50 dark:bg-green-900/30 border-green-500/30 focus-visible:ring-green-400",
    secondary: "bg-green-50 dark:bg-green-900/30 border-green-500/30 focus-visible:ring-green-400",
    Toplam: "bg-green-50 dark:bg-green-900/30 border-green-500/30 focus-visible:ring-green-400",
    scrap: "bg-red-50 dark:bg-red-900/30 border-red-500/30 focus-visible:ring-red-400",
    secondary_scrap: "bg-red-50 dark:bg-red-900/30 border-red-500/30 focus-visible:ring-red-400",
    salvage: "bg-blue-50 dark:bg-blue-900/30 border-blue-500/30 focus-visible:ring-blue-400",
    tertiary_salvage:
      "bg-purple-50 dark:bg-purple-900/30 border-purple-500/30 focus-visible:ring-purple-400",
    info: "",
  };
  const className = roleClasses[metric.role] || "";

  switch (metric.type) {
    case "select":
      return (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger className={cn(className)}>
            <SelectValue placeholder={`${metric.name} seçin`} />
          </SelectTrigger>
          <SelectContent>
            {(metric.options || []).map(opt => (
              <SelectItem key={opt} value={opt}>
                {opt}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    case "textarea":
      return (
        <Textarea
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={metric.name}
          className={cn(className)}
        />
      );
    case "text":
    case "capsule_lot":
      return (
        <Input
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={metric.name}
          className={cn(className)}
        />
      );
    case "number":
    default:
      return (
        <Input
          type="number"
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="0"
          className={cn(className)}
          onWheel={e => (e.target as HTMLElement).blur()}
          onKeyDown={e => {
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
            }
          }}
        />
      );
  }
};

const generateEstimationTooltip = (
  order: WorkOrder,
  machines: Machine[],
  departments: Department[],
  malfunctions: Malfunction[],
  downtimes: Downtime[]
): React.ReactNode => {
  if (!order.departmentHourlyCapacities) {
    return "Hesaplama için veri bulunamadı.";
  }

  const deptsInHat = (
    order.activeDepartments || departments.filter(d => d.hat === order.hat).map(d => d.name)
  )
    .map(deptName => departments.find(d => d.name === deptName))
    .filter(Boolean) as Department[];

  const openMalfunctionMachines = new Set(
    malfunctions.filter(m => m.status === "Açık").map(m => m.machine)
  );
  const openDowntimeMachines = new Set(
    downtimes.filter(d => d.status === "Açık").map(d => d.machine)
  );

  return (
    <div className="text-xs space-y-2 p-2 max-w-sm">
      <p className="font-bold text-center">Tahmini Süre Hesaplama Detayları</p>
      <div className="grid grid-cols-2 gap-1 bg-muted/50 p-2 rounded-md">
        <p className="font-semibold">Çalışma Günleri:</p>
        <p>Pazartesi - Cumartesi</p>
      </div>

      {deptsInHat.map(dept => {
        const capacity = order.departmentHourlyCapacities?.[dept.name];
        const produced =
          (order.producedByDepartment?.[dept.name] || 0) +
          (order.salvagedByDepartment?.[dept.name] || 0) +
          (order.tertiarySalvagedByDepartment?.[dept.name] || 0);
        const remaining = order.target - produced;
        const machinesInDept = machines.filter(m => m.department === dept.name);

        const nonActiveMachines = machinesInDept
          .filter(m => openMalfunctionMachines.has(m.name) || openDowntimeMachines.has(m.name))
          .map(m => `${m.name} (${openMalfunctionMachines.has(m.name) ? "Arıza" : "Duruş"})`);

        const deptHours = machinesInDept.find(m => m.workingHoursPerDay)?.workingHoursPerDay || 16;

        let timeString: React.ReactNode = "";
        if (
          capacity === -1 ||
          (machinesInDept.length > 0 && nonActiveMachines.length === machinesInDept.length)
        ) {
          timeString = <span className="text-red-500 font-bold">Makineler Arızalı/Duruşta</span>;
        } else if (capacity && capacity > 0 && remaining > 0) {
          const hours = remaining / capacity;
          const days = Math.floor(hours / deptHours);
          const remainingHours = Math.round(hours % deptHours);
          timeString = `${days} gün ${remainingHours} saat`;
        } else {
          timeString = <span className="text-green-600 font-bold">Tamamlandı</span>;
        }

        return (
          <div key={dept.id} className="space-y-1 p-2 border-b last:border-b-0">
            <div className="flex justify-between items-center">
              <span className="font-bold text-sm">{dept.name}</span>
              <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded font-medium">
                {deptHours} Saat/Gün
              </span>
            </div>
            <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
              <span className="text-muted-foreground">Kapasite:</span>
              <span className="font-mono text-right">
                {capacity && capacity > 0 ? capacity.toLocaleString("tr-TR") : 0} adet/saat
              </span>
              <span className="text-muted-foreground">Kalan Üretim:</span>
              <span className="font-mono text-right">
                {remaining > 0 ? remaining.toLocaleString("tr-TR") : 0} adet
              </span>
              {nonActiveMachines.length > 0 && (
                <>
                  <span className="text-muted-foreground">Aktif Olmayan:</span>
                  <span className="text-right text-red-500">{nonActiveMachines.join(", ")}</span>
                </>
              )}
              <span className="font-semibold">Tahmini Süre:</span>
              <span className="font-semibold text-right">{timeString}</span>
            </div>
          </div>
        );
      })}
      <div className="text-center pt-2 bg-muted/50 p-2 rounded-md">
        <p className="font-bold">Genel Tahmin: {order.estimatedRemainingTime || "—"}</p>
        <p className="text-muted-foreground text-[10px]">(En yavaş bölüme göre hesaplanır)</p>
      </div>
    </div>
  );
};

const WORK_ORDER_PRINT_CSS = `
  @page { size: A4 portrait; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; background: #ffffff; }
  .wo-sheet { width: 100%; max-width: 190mm; margin: 0 auto; background: #ffffff; color: #0f172a; font-size: 11px; line-height: 1.38; }
  .wo-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2.5px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; }
  .wo-brand { font-size: 10px; font-weight: 700; letter-spacing: 0.14em; color: #475569; text-transform: uppercase; }
  .wo-title { font-size: 20px; font-weight: 800; letter-spacing: 0.02em; color: #0f172a; margin: 2px 0 0; }
  .wo-header-right { text-align: right; }
  .wo-no { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 17px; font-weight: 800; color: #0f172a; }
  .wo-badge { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 10px; font-weight: 700; margin-top: 3px; }
  .wo-badge-done { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
  .wo-badge-prog { background: #ffedd5; color: #9a3412; border: 1px solid #fdba74; }
  .wo-badge-wait { background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; }
  .wo-print-date { font-size: 9.5px; color: #64748b; margin-top: 3px; }
  .wo-section-title { font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #1e293b; background: #f1f5f9; border: 1px solid #cbd5e1; border-bottom: none; padding: 5px 8px; margin-top: 12px; }
  .wo-info-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .wo-info-table td { border: 1px solid #cbd5e1; padding: 4.5px 7px; vertical-align: middle; font-size: 10.5px; }
  .wo-info-table td.wo-lbl { background: #f8fafc; color: #475569; font-weight: 600; width: 18%; }
  .wo-info-table td.wo-val { color: #0f172a; font-weight: 600; width: 32%; word-break: break-word; }
  .wo-dept-table { width: 100%; border-collapse: collapse; font-size: 10px; }
  .wo-dept-table th { background: #1e293b; color: #ffffff; font-weight: 700; text-align: left; padding: 5px 6px; border: 1px solid #1e293b; }
  .wo-dept-table th.num, .wo-dept-table td.num { text-align: right; font-variant-numeric: tabular-nums; }
  .wo-dept-table td { border: 1px solid #cbd5e1; padding: 4.5px 6px; vertical-align: middle; }
  .wo-dept-table tr:nth-child(even) td { background: #f8fafc; }
  .wo-dept-table tr.wo-bottleneck td { background: #fffbeb !important; }
  .wo-bar-wrap { width: 100%; height: 6px; background: #e2e8f0; border-radius: 3px; overflow: hidden; margin-top: 2px; }
  .wo-bar-fill { height: 100%; background: #0f172a; }
  .wo-tag-bn { display: inline-block; font-size: 8.5px; font-weight: 700; padding: 1px 4px; border-radius: 3px; background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; margin-left: 4px; }
  .wo-kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; border: 1px solid #cbd5e1; padding: 8px; background: #ffffff; }
  .wo-kpi-box { border: 1px solid #e2e8f0; border-radius: 4px; padding: 6px 8px; background: #f8fafc; text-align: center; }
  .wo-kpi-lbl { font-size: 9.5px; color: #475569; font-weight: 600; }
  .wo-kpi-val { font-size: 14px; font-weight: 800; margin-top: 2px; font-variant-numeric: tabular-nums; }
  .wo-kpi-sub { font-size: 8.5px; color: #64748b; margin-top: 1px; }
  .wo-green { color: #15803d; }
  .wo-red { color: #b91c1c; }
  .wo-amber { color: #b45309; }
  .wo-indigo { color: #3730a3; }
  .wo-notes-box { border: 1px solid #cbd5e1; padding: 7px 9px; font-size: 10.5px; white-space: pre-wrap; background: #ffffff; }
  .wo-notes-warn { background: #fffbeb; border-color: #fcd34d; }
  .wo-sign-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 18px; page-break-inside: avoid; }
  .wo-sign-box { border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 10px; min-height: 62px; display: flex; flex-direction: column; justify-content: space-between; }
  .wo-sign-role { font-size: 10px; font-weight: 700; color: #334155; text-align: center; border-bottom: 1px dashed #cbd5e1; padding-bottom: 4px; }
  .wo-sign-line { font-size: 9px; color: #64748b; text-align: center; padding-top: 24px; }
`;

const PrintableWorkOrder = ({
  order,
  departments,
  machines,
}: {
  order: WorkOrder;
  departments: Department[];
  machines: Machine[];
}) => {
  if (!order) return null;

  const deptsInHat = (
    order.activeDepartments || departments.filter(d => d.hat === order.hat).map(d => d.name)
  )
    .map(deptName => departments.find(d => d.name === deptName))
    .filter((d): d is Department => !!d)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const formatDate = (dateString: string | undefined | null) => {
    if (!dateString) return "—";
    try {
      const parsedDate = parseTurkishDate(dateString);
      if (!parsedDate || isNaN(parsedDate.getTime())) return dateString;
      return format(parsedDate, "d MMMM yyyy", { locale: tr });
    } catch {
      return dateString;
    }
  };

  const firstDept = deptsInHat.length > 0 ? deptsInHat[0] : null;
  const lastDept = deptsInHat.length > 0 ? deptsInHat[deptsInHat.length - 1] : null;

  const firstMachineProduction = firstDept ? order.producedByDepartment?.[firstDept.name] || 0 : 0;
  const lastMachineGrossProduction = lastDept
    ? order.producedByDepartment?.[lastDept.name] || 0
    : 0;
  const lastMachineScrap = lastDept ? order.scrapByDepartment?.[lastDept.name] || 0 : 0;
  const lastMachineSalvaged = lastDept ? order.salvagedByDepartment?.[lastDept.name] || 0 : 0;
  const lastMachineTertiarySalvaged = lastDept
    ? order.tertiarySalvagedByDepartment?.[lastDept.name] || 0
    : 0;
  const lastMachineNetProduction = workOrderDepartmentNet(
    lastDept?.name || "",
    lastMachineGrossProduction,
    lastMachineScrap,
    lastMachineSalvaged,
    lastMachineTertiarySalvaged
  );

  const totalGrossScrap = Object.values(order.scrapByDepartment || {}).reduce(
    (sum, current) => sum + current,
    0
  );
  const totalSalvaged = Object.values(order.salvagedByDepartment || {}).reduce(
    (sum, current) => sum + current,
    0
  );
  const totalTertiarySalvaged = Object.values(order.tertiarySalvagedByDepartment || {}).reduce(
    (sum, current) => sum + current,
    0
  );
  const finalNetScrap = totalGrossScrap - totalSalvaged - totalTertiarySalvaged;

  const remainingTarget = Math.max(0, (order.target || 0) - lastMachineNetProduction);
  const scrapPercentage =
    firstMachineProduction > 0 ? (finalNetScrap / firstMachineProduction) * 100 : 0;
  const totalLoss = firstMachineProduction - lastMachineNetProduction - finalNetScrap;
  const totalLossPercentage =
    firstMachineProduction > 0 ? (totalLoss / firstMachineProduction) * 100 : 0;
  const productionEfficiency =
    firstMachineProduction > 0 ? (lastMachineNetProduction / firstMachineProduction) * 100 : 0;

  // Darboğaz tespiti
  let maxRemHours = 0;
  const deptRows = deptsInHat.map(dept => {
    const deptProduced = order.producedByDepartment?.[dept.name] || 0;
    const deptScrap = order.scrapByDepartment?.[dept.name] || 0;
    const deptSalvaged = order.salvagedByDepartment?.[dept.name] || 0;
    const deptTertiary = order.tertiarySalvagedByDepartment?.[dept.name] || 0;
    const net = workOrderDepartmentNet(
      dept.name,
      deptProduced,
      deptScrap,
      deptSalvaged,
      deptTertiary
    );
    const pct = order.target > 0 ? (deptProduced / order.target) * 100 : 0;
    const scrapPct = deptProduced + deptScrap > 0 ? (deptScrap / (deptProduced + deptScrap)) * 100 : 0;
    const cap = order.departmentHourlyCapacities?.[dept.name];
    const remaining = Math.max(0, (order.target || 0) - deptProduced);
    const dailyHours =
      machines.find(m => m.department === dept.name && m.workingHoursPerDay)?.workingHoursPerDay ||
      16;
    let remHours = 0;
    if (cap === -1) remHours = Infinity;
    else if (cap && cap > 0 && remaining > 0) remHours = remaining / cap;
    if (remHours > maxRemHours) maxRemHours = remHours;
    const remLabel =
      remHours <= 0
        ? "Bitti"
        : remHours === Infinity
          ? "Arızalı"
          : `${Math.floor(remHours / dailyHours)}g ${Math.round(remHours % dailyHours)}s`;
    return {
      dept,
      deptProduced,
      deptScrap,
      scrapPct,
      deptSalvaged,
      deptTertiary,
      net,
      pct,
      cap,
      remHours,
      remLabel,
    };
  });

  const badgeClass =
    order.status === "Tamamlandı"
      ? "wo-badge wo-badge-done"
      : order.status === "Devam Ediyor"
        ? "wo-badge wo-badge-prog"
        : "wo-badge wo-badge-wait";

  return (
    <div className="wo-sheet">
      <style>{WORK_ORDER_PRINT_CSS}</style>

      {/* Kurumsal Başlık */}
      <div className="wo-header">
        <div>
          <div className="wo-brand">MEDEFENCE · ÜRETİM YÖNETİM SİSTEMİ</div>
          <div className="wo-title">ÜRETİM İŞ EMRİ FORMU</div>
        </div>
        <div className="wo-header-right">
          <div className="wo-no">{order.id_custom}</div>
          <div className={badgeClass}>{order.status}</div>
          <div className="wo-print-date">
            Yazdırma: {format(new Date(), "dd.MM.yyyy HH:mm", { locale: tr })}
          </div>
        </div>
      </div>

      {/* 1. İş Emri & Teknik Özellikler */}
      <div className="wo-section-title">1. İş Emri ve Teknik Bilgiler</div>
      <table className="wo-info-table">
        <tbody>
          <tr>
            <td className="wo-lbl">Üretim Hattı</td>
            <td className="wo-val">{order.hat || "—"}</td>
            <td className="wo-lbl">Sipariş No</td>
            <td className="wo-val">{order.siparisNumarasi || "—"}</td>
          </tr>
          <tr>
            <td className="wo-lbl">Hedef Üretim</td>
            <td className="wo-val">{(order.target || 0).toLocaleString("tr-TR")} adet</td>
            <td className="wo-lbl">Toplam Sipariş</td>
            <td className="wo-val">
              {order.toplamSiparisAdedi
                ? `${order.toplamSiparisAdedi.toLocaleString("tr-TR")} adet`
                : "—"}
            </td>
          </tr>
          <tr>
            <td className="wo-lbl">Ürün</td>
            <td className="wo-val">{order.urun || "—"}</td>
            <td className="wo-lbl">Markalama</td>
            <td className="wo-val">{order.markalama || "—"}</td>
          </tr>
          <tr>
            <td className="wo-lbl">Firma Adı</td>
            <td className="wo-val">{order.firmaAdi || "—"}</td>
            <td className="wo-lbl">Ülke</td>
            <td className="wo-val">{order.ulke || "—"}</td>
          </tr>
          <tr>
            <td className="wo-lbl">Başlama Tarihi</td>
            <td className="wo-val">{formatDate(order.uretimBaslamaTarihi)}</td>
            <td className="wo-lbl">Termin Tarihi</td>
            <td className="wo-val">{formatDate(order.terminTarihi)}</td>
          </tr>
          <tr>
            <td className="wo-lbl">Bitiş Tarihi</td>
            <td className="wo-val">{formatDate(order.uretimBitisTarihi)}</td>
            <td className="wo-lbl">Tahmini Kalan Süre</td>
            <td className="wo-val">{order.estimatedRemainingTime || "—"}</td>
          </tr>
          <tr>
            <td className="wo-lbl">Grain / Ceket</td>
            <td className="wo-val">
              {[order.grain, order.ceketMalzeme].filter(Boolean).join(" / ") || "—"}
            </td>
            <td className="wo-lbl">Lak</td>
            <td className="wo-val">{order.lak || "—"}</td>
          </tr>
          <tr>
            <td className="wo-lbl">Basınç / Hız</td>
            <td className="wo-val">
              {[order.basinc, order.hiz].filter(Boolean).join(" / ") || "—"}
            </td>
            <td className="wo-lbl">Kapsül Çakma</td>
            <td className="wo-val">{order.kapsulCakmaDerinligi || "—"}</td>
          </tr>
        </tbody>
      </table>

      {/* 2. Bölüm İlerlemeleri */}
      <div className="wo-section-title">2. Bölüm İlerlemeleri ve Darboğaz Durumu</div>
      <table className="wo-dept-table">
        <thead>
          <tr>
            <th style={{ width: "22%" }}>Bölüm</th>
            <th className="num" style={{ width: "11%" }}>
              Kapasite
            </th>
            <th className="num" style={{ width: "14%" }}>
              Üretilen / İlerleme
            </th>
            <th className="num" style={{ width: "13%" }}>
              Hurda
            </th>
            <th className="num" style={{ width: "14%" }}>
              2./3. Seçim
            </th>
            <th className="num" style={{ width: "14%" }}>
              Bölüm Net
            </th>
            <th className="num" style={{ width: "12%" }}>
              Kalan Süre
            </th>
          </tr>
        </thead>
        <tbody>
          {deptRows.length === 0 ? (
            <tr>
              <td colSpan={7} style={{ textAlign: "center", color: "#64748b", padding: "10px" }}>
                Bu hat için bölüm tanımlanmamış.
              </td>
            </tr>
          ) : (
            deptRows.map(row => {
              const isBn =
                order.status !== "Tamamlandı" &&
                maxRemHours > 0 &&
                row.remHours > 0 &&
                (row.remHours === Infinity || row.remHours >= maxRemHours * 0.98);
              const salvageParts = [
                row.deptSalvaged > 0 ? `2S:+${row.deptSalvaged.toLocaleString("tr-TR")}` : "",
                row.deptTertiary > 0 ? `3S:+${row.deptTertiary.toLocaleString("tr-TR")}` : "",
              ].filter(Boolean);
              return (
                <tr key={row.dept.id} className={isBn ? "wo-bottleneck" : ""}>
                  <td>
                    <strong>{row.dept.name}</strong>
                    {isBn && <span className="wo-tag-bn">DARBOĞAZ</span>}
                  </td>
                  <td className="num">
                    {row.cap && row.cap > 0 ? `${row.cap.toLocaleString("tr-TR")}/sa` : "—"}
                  </td>
                  <td className="num">
                    <div>
                      <strong>{row.deptProduced.toLocaleString("tr-TR")}</strong> (
                      %{row.pct.toFixed(1).replace(".", ",")})
                    </div>
                    <div className="wo-bar-wrap">
                      <div
                        className="wo-bar-fill"
                        style={{ width: `${clampPct(row.pct)}%` }}
                      />
                    </div>
                  </td>
                  <td className="num wo-red">
                    {row.deptScrap.toLocaleString("tr-TR")} (%
                    {row.scrapPct.toFixed(1).replace(".", ",")})
                  </td>
                  <td className="num wo-green">{salvageParts.join(" · ") || "—"}</td>
                  <td className="num wo-green">
                    <strong>{row.net.toLocaleString("tr-TR")}</strong>
                  </td>
                  <td className="num">
                    <strong>{row.remLabel}</strong>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>

      {/* 3. Üretim Sonucu Özeti */}
      <div className="wo-section-title">3. Üretim Sonucu Özeti</div>
      <div className="wo-kpi-grid">
        <div className="wo-kpi-box">
          <div className="wo-kpi-lbl">İlk Makine Üretimi</div>
          <div className="wo-kpi-val">{firstMachineProduction.toLocaleString("tr-TR")}</div>
          <div className="wo-kpi-sub">{firstDept?.name || "—"}</div>
        </div>
        <div className="wo-kpi-box">
          <div className="wo-kpi-lbl">Son Makina Net</div>
          <div className="wo-kpi-val wo-green">
            {lastMachineNetProduction.toLocaleString("tr-TR")}
          </div>
          <div className="wo-kpi-sub">{lastDept?.name || "—"}</div>
        </div>
        <div className="wo-kpi-box">
          <div className="wo-kpi-lbl">Kalan Hedef</div>
          <div className="wo-kpi-val wo-indigo">{remainingTarget.toLocaleString("tr-TR")}</div>
          <div className="wo-kpi-sub">Hedef: {(order.target || 0).toLocaleString("tr-TR")}</div>
        </div>
        <div className="wo-kpi-box">
          <div className="wo-kpi-lbl">Üretim Verimi</div>
          <div className={`wo-kpi-val ${productionEfficiency < 90 ? "wo-amber" : "wo-green"}`}>
            %{productionEfficiency.toFixed(2).replace(".", ",")}
          </div>
          <div className="wo-kpi-sub">Son / İlk Makine</div>
        </div>
        <div className="wo-kpi-box">
          <div className="wo-kpi-lbl">Net Hurda</div>
          <div className="wo-kpi-val wo-red">{finalNetScrap.toLocaleString("tr-TR")}</div>
        </div>
        <div className="wo-kpi-box">
          <div className="wo-kpi-lbl">Hurda Oranı</div>
          <div className="wo-kpi-val wo-red">
            %{scrapPercentage.toFixed(2).replace(".", ",")}
          </div>
        </div>
        <div className="wo-kpi-box">
          <div className="wo-kpi-lbl">Kayıp Adet</div>
          <div className={`wo-kpi-val ${totalLoss < 0 ? "wo-red" : "wo-amber"}`}>
            {totalLoss.toLocaleString("tr-TR")}
          </div>
        </div>
        <div className="wo-kpi-box">
          <div className="wo-kpi-lbl">Kayıp Oranı</div>
          <div className={`wo-kpi-val ${totalLossPercentage > 0 ? "wo-amber" : "wo-green"}`}>
            %{totalLossPercentage.toFixed(2).replace(".", ",")}
          </div>
        </div>
      </div>

      {/* 4. Notlar */}
      {order.description && (
        <>
          <div className="wo-section-title">Ek Açıklamalar</div>
          <div className="wo-notes-box">{order.description}</div>
        </>
      )}
      {order.closeNotes && (
        <>
          <div className="wo-section-title">Kapanış Notları</div>
          <div className="wo-notes-box wo-notes-warn">{order.closeNotes}</div>
        </>
      )}

      {/* 5. Onay / İmza Alanı */}
      <div className="wo-sign-grid">
        <div className="wo-sign-box">
          <div className="wo-sign-role">Hazırlayan</div>
          <div className="wo-sign-line">Ad Soyad / İmza</div>
        </div>
        <div className="wo-sign-box">
          <div className="wo-sign-role">Üretim Sorumlusu</div>
          <div className="wo-sign-line">Ad Soyad / İmza</div>
        </div>
        <div className="wo-sign-box">
          <div className="wo-sign-role">Kalite Kontrol</div>
          <div className="wo-sign-line">Ad Soyad / İmza</div>
        </div>
      </div>
    </div>
  );
};

const PrintDialog = ({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) => {
  const handlePrint = () => {
    const content = renderToStaticMarkup(children);
    const printWindow = window.open("", "_blank", "height=900,width=900");
    if (!printWindow) return;
    printWindow.document.open();
    printWindow.document.write(
      `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8" /><title>Üretim İş Emri Formu</title></head><body>${content}</body></html>`
    );
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 150);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[92vh] flex flex-col p-0">
        <DialogHeader className="px-6 pt-5 pb-3 border-b">
          <DialogTitle className="flex items-center gap-2">
            <Printer className="h-5 w-5 text-primary" />
            A4 Yazdırma Önizleme
          </DialogTitle>
          <DialogDescription>
            A4 dikey baskıya göre hazırlanmış kurumsal iş emri formu.
          </DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-auto bg-slate-200/70 dark:bg-slate-900 p-4 sm:p-6">
          <div className="mx-auto bg-white shadow-md border rounded-sm p-6 max-w-[210mm]">
            {children}
          </div>
        </div>
        <DialogFooter className="px-6 py-3.5 border-t bg-muted/20">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Kapat
          </Button>
          <Button onClick={handlePrint}>
            <Printer className="mr-2 h-4 w-4" /> A4 Yazdır / PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default function WorkOrdersPage() {
  const {
    currentUser,
    workOrders,
    addWorkOrder,
    addProductionEntry,
    updateWorkOrderStatus,
    updateWorkOrder,
    deleteWorkOrder,
    departments,
    hats,
    machines,
    malfunctions,
    downtimes,
    hasPermission,
    dataLoaded,
    recalculateAllWorkOrderTotals,
    fetchWorkOrders,
    fetchDepartments,
    fetchHats,
    fetchMachines,
    fetchMalfunctions,
    fetchDowntimes,
  } = useStore();
  const { toast } = useToast();

  const isAdmin = currentUser?.role === "Admin";
  const canView = isAdmin || hasPermission("view_work_orders");
  const canManage = isAdmin || hasPermission("manage_work_orders");
  const canRecalculate = isAdmin || hasPermission("recalculate_work_order_totals");

  // Filtreler
  const [date, setDate] = React.useState<DateRange | undefined>(undefined);
  const [selectedHat, setSelectedHat] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "Devam Ediyor" | "Bekliyor" | "Tamamlandı"
  >("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [isFetching, setIsFetching] = React.useState(false);

  const [detailDialogState, setDetailDialogState] = React.useState<{
    isOpen: boolean;
    workOrderId: string;
    workOrderCustomId?: string;
    departmentName: string;
  }>({
    isOpen: false,
    workOrderId: "",
    departmentName: "",
  });

  React.useEffect(() => {
    setIsFetching(true);
    Promise.all([
      fetchWorkOrders(undefined, 50),
      fetchDepartments(),
      fetchHats(),
      fetchMachines(),
      fetchMalfunctions(),
      fetchDowntimes(),
    ]).finally(() => setIsFetching(false));
  }, [
    fetchWorkOrders,
    fetchDepartments,
    fetchHats,
    fetchMachines,
    fetchMalfunctions,
    fetchDowntimes,
  ]);

  const handleFetchByDate = () => {
    setIsFetching(true);
    fetchWorkOrders(date).finally(() => setIsFetching(false));
  };

  const handleResetDate = () => {
    setDate(undefined);
    setIsFetching(true);
    fetchWorkOrders(undefined, 50).finally(() => setIsFetching(false));
  };

  // Onay dialogları
  const [isRecalcConfirmOpen, setIsRecalcConfirmOpen] = React.useState(false);
  const [orderToDelete, setOrderToDelete] = React.useState<WorkOrder | null>(null);
  const [isDeletingOrder, setIsDeletingOrder] = React.useState(false);

  const handleRecalculate = async () => {
    setIsRecalcConfirmOpen(false);
    setIsFetching(true);
    try {
      await recalculateAllWorkOrderTotals();
      void logAuditEvent({
        action: "update",
        module: "work_orders",
        summary: "Tüm iş emri toplamları yeniden hesaplandı",
        actor: currentUser,
      });
      toast({
        title: "Başarılı",
        description: "Tüm iş emri verileri yeniden hesaplandı.",
      });
    } catch (error) {
      toast({
        title: "Hata",
        description:
          error instanceof Error ? error.message : "Yeniden hesaplama sırasında bir hata oluştu.",
        variant: "destructive",
      });
    } finally {
      setIsFetching(false);
    }
  };

  const [isPrintDialogOpen, setIsPrintDialogOpen] = React.useState(false);
  const [orderToPrint, setOrderToPrint] = React.useState<WorkOrder | null>(null);

  const [isCreateDialogOpen, setCreateDialogOpen] = React.useState(false);
  const [isSavingOrder, setIsSavingOrder] = React.useState(false);
  const [isEnterCountDialogOpen, setEnterCountDialogOpen] = React.useState(false);
  const [isSavingCount, setIsSavingCount] = React.useState(false);
  const [isCloseOrderDialogOpen, setCloseOrderDialogOpen] = React.useState(false);
  const [isClosingOrder, setIsClosingOrder] = React.useState(false);
  const [isAnalysisDialogOpen, setAnalysisDialogOpen] = React.useState(false);
  const [isAnalyzing, setIsAnalyzing] = React.useState(false);
  const [analysisResult, setAnalysisResult] = React.useState<WorkOrderAnalysisOutput | null>(null);

  const [openWorkOrderId, setOpenWorkOrderId] = React.useState<string | null>(null);

  // Üretim verisi girişi state
  const [selectedOrder, setSelectedOrder] = React.useState<WorkOrder | null>(null);
  const [entryMachine, setEntryMachine] = React.useState("");
  const [metricValues, setMetricValues] = React.useState<Record<string, string>>({});

  // Kapatma state
  const [orderToClose, setOrderToClose] = React.useState<WorkOrder | null>(null);
  const [closeNotes, setCloseNotes] = React.useState("");

  // Düzenleme state
  const [editingOrder, setEditingOrder] = React.useState<WorkOrder | null>(null);

  // Özet KPI istatistikleri
  const kpi = React.useMemo(() => {
    const total = workOrders.length;
    const inProgress = workOrders.filter(w => w.status === "Devam Ediyor").length;
    const waiting = workOrders.filter(w => w.status === "Bekliyor").length;
    const completed = workOrders.filter(w => w.status === "Tamamlandı").length;
    const activeTarget = workOrders
      .filter(w => w.status !== "Tamamlandı")
      .reduce((sum, w) => sum + (Number(w.target) || 0), 0);
    return { total, inProgress, waiting, completed, activeTarget };
  }, [workOrders]);

  const filteredWorkOrders = React.useMemo(() => {
    const q = norm(searchQuery);
    return workOrders.filter(wo => {
      if (selectedHat !== "all" && wo.hat !== selectedHat) return false;
      if (statusFilter !== "all" && wo.status !== statusFilter) return false;
      if (q) {
        const haystack = [
          wo.id_custom,
          wo.hat,
          wo.markalama,
          wo.urun,
          wo.firmaAdi,
          wo.siparisNumarasi,
          wo.ulke,
          wo.grain,
        ]
          .filter(Boolean)
          .join(" ");
        if (!norm(haystack).includes(q)) return false;
      }
      return true;
    });
  }, [workOrders, selectedHat, statusFilter, searchQuery]);

  const machinesForSelectedOrderHat = React.useMemo(() => {
    if (!selectedOrder) return [];
    const activeDepts =
      selectedOrder.activeDepartments ||
      departments.filter(d => d.hat === selectedOrder.hat).map(d => d.name);
    return machines
      .filter(m => activeDepts.includes(m.department))
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));
  }, [selectedOrder, machines, departments]);

  const selectedMachineObject = React.useMemo(() => {
    if (!entryMachine) return null;
    return machines.find(m => m.name === entryMachine) || null;
  }, [entryMachine, machines]);

  React.useEffect(() => {
    setMetricValues({});
  }, [entryMachine]);

  const handleEnterCountClick = (order: WorkOrder) => {
    setSelectedOrder(order);
    setMetricValues({});
    setEntryMachine("");
    setEnterCountDialogOpen(true);
  };

  const handleSaveCount = async () => {
    if (!selectedOrder || !entryMachine) {
      toast({ title: "Hata", description: "Lütfen makine seçimi yapınız.", variant: "destructive" });
      return;
    }
    if (isSavingCount) return;

    const metrics: Record<string, string | number> = {};
    let hasValue = false;
    for (const def of selectedMachineObject?.metricDefinitions || []) {
      const value = metricValues[def.name] || "";
      if (def.type === "number") {
        const enteredValue = parseInt(value, 10) || 0;
        const numValue =
          enteredValue * (def.unitMultiplier && def.unitMultiplier > 1 ? def.unitMultiplier : 1);
        metrics[def.name] = numValue;
        if (numValue > 0) hasValue = true;
      } else {
        metrics[def.name] = value;
        if (value.trim() !== "") hasValue = true;
      }
    }

    if (!hasValue) {
      toast({
        title: "Eksik Bilgi",
        description: "Lütfen en az bir değer girin.",
        variant: "destructive",
      });
      return;
    }

    setIsSavingCount(true);
    try {
      await addProductionEntry({
        machine: entryMachine,
        metrics,
        workOrderId: selectedOrder.id,
      });
      toast({ title: "Kaydedildi", description: "Üretim verisi başarıyla işlendi." });
      setEnterCountDialogOpen(false);
    } catch (error) {
      toast({
        title: "Kayıt Başarısız",
        description: error instanceof Error ? error.message : "Üretim verisi kaydedilemedi.",
        variant: "destructive",
      });
    } finally {
      setIsSavingCount(false);
    }
  };

  const handleOpenCloseOrderDialog = (order: WorkOrder) => {
    setOrderToClose(order);
    setCloseNotes(order.closeNotes || "");
    setCloseOrderDialogOpen(true);
  };

  const handleConfirmCloseOrder = async () => {
    if (!orderToClose || isClosingOrder) return;
    setIsClosingOrder(true);
    try {
      await updateWorkOrderStatus(orderToClose.id, "Tamamlandı", closeNotes);
      void logAuditEvent({
        action: "status",
        module: "work_orders",
        entityId: orderToClose.id,
        entityLabel: orderToClose.id_custom,
        summary: `İş emri kapatıldı (${orderToClose.id_custom})`,
        actor: currentUser,
        metadata: closeNotes ? { closeNotes } : undefined,
      });
      toast({ title: "İş Emri Kapatıldı", description: `${orderToClose.id_custom} tamamlandı.` });
      setCloseOrderDialogOpen(false);
    } catch (error) {
      toast({
        title: "Kapatılamadı",
        description: error instanceof Error ? error.message : "Bir hata oluştu.",
        variant: "destructive",
      });
    } finally {
      setIsClosingOrder(false);
    }
  };

  const handleReopenOrder = async (order: WorkOrder) => {
    try {
      await updateWorkOrderStatus(order.id, "Devam Ediyor", "");
      void logAuditEvent({
        action: "status",
        module: "work_orders",
        entityId: order.id,
        entityLabel: order.id_custom,
        summary: `İş emri yeniden açıldı (${order.id_custom})`,
        actor: currentUser,
      });
      toast({ title: "Yeniden Açıldı", description: `${order.id_custom} devam ediyor durumuna alındı.` });
    } catch (error) {
      toast({
        title: "Hata",
        description: error instanceof Error ? error.message : "İş emri yeniden açılamadı.",
        variant: "destructive",
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!orderToDelete || isDeletingOrder) return;
    setIsDeletingOrder(true);
    try {
      const result = await deleteWorkOrder(orderToDelete.id);
      if (result.success) {
        toast({
          title: "Silindi",
          description: `${orderToDelete.id_custom} başarıyla silindi.`,
        });
        setOrderToDelete(null);
      } else {
        toast({
          title: "Silinemedi",
          description: result.error,
          variant: "destructive",
        });
      }
    } finally {
      setIsDeletingOrder(false);
    }
  };

  const handleOpenEditDialog = (order: WorkOrder) => {
    setEditingOrder(order);
    setCreateDialogOpen(true);
  };

  const handleUpdateWorkOrder = async (updatedOrderData: Partial<WorkOrder>) => {
    if (!editingOrder || isSavingOrder) return;
    setIsSavingOrder(true);
    try {
      await updateWorkOrder(editingOrder.id, updatedOrderData);
      void logAuditEvent({
        action: "update",
        module: "work_orders",
        entityId: editingOrder.id,
        entityLabel: editingOrder.id_custom,
        summary: `İş emri güncellendi (${editingOrder.id_custom})`,
        actor: currentUser,
      });
      setEditingOrder(null);
      setCreateDialogOpen(false);
      toast({ title: "Güncellendi", description: "İş emri başarıyla güncellendi." });
    } catch (error) {
      toast({
        title: "Güncellenemedi",
        description: error instanceof Error ? error.message : "Bir hata oluştu.",
        variant: "destructive",
      });
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleAddWorkOrder = async (newOrderData: Partial<WorkOrder>) => {
    if (isSavingOrder) return;
    setIsSavingOrder(true);
    try {
      await addWorkOrder(newOrderData as any);
      void logAuditEvent({
        action: "create",
        module: "work_orders",
        entityLabel: newOrderData.id_custom,
        summary: `Yeni iş emri oluşturuldu (${newOrderData.id_custom} · Hat: ${newOrderData.hat})`,
        actor: currentUser,
      });
      setCreateDialogOpen(false);
      toast({ title: "Oluşturuldu", description: "Yeni iş emri başarıyla eklendi." });
    } catch (error) {
      toast({
        title: "Oluşturulamadı",
        description: error instanceof Error ? error.message : "Bir hata oluştu.",
        variant: "destructive",
      });
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleAnalyzeWorkOrder = async (order: WorkOrder) => {
    if (!order) return;
    setSelectedOrder(order);
    setIsAnalyzing(true);
    setAnalysisResult(null);
    setAnalysisDialogOpen(true);

    try {
      const result = await runWorkOrderAnalysis({ workOrder: order });
      setAnalysisResult(result);
    } catch (error) {
      console.error("AI analysis failed:", error);
      toast({
        title: "Analiz Başarısız",
        description: "Yapay zeka analizi sırasında bir hata oluştu.",
        variant: "destructive",
      });
      setAnalysisDialogOpen(false);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handlePrepareForPrint = (order: WorkOrder) => {
    const currentOrder = workOrders.find(wo => wo.id === order.id);
    setOrderToPrint(currentOrder || order);
    setIsPrintDialogOpen(true);
  };

  const calculateBottleneckHours = (workOrder: WorkOrder): number => {
    if (!workOrder.departmentHourlyCapacities) return 0;
    let maxHours = 0;
    const depts =
      workOrder.activeDepartments || Object.keys(workOrder.departmentHourlyCapacities);
    if (depts.length === 0) return 0;

    for (const deptName of depts) {
      const produced =
        (workOrder.producedByDepartment?.[deptName] || 0) +
        (workOrder.salvagedByDepartment?.[deptName] || 0) +
        (workOrder.tertiarySalvagedByDepartment?.[deptName] || 0);

      if (produced < workOrder.target) {
        const capacity = workOrder.departmentHourlyCapacities[deptName];
        if (capacity === -1) return Infinity;
        if (capacity > 0) {
          const remaining = workOrder.target - produced;
          const hours = remaining / capacity;
          if (hours > maxHours) maxHours = hours;
        }
      }
    }
    return maxHours;
  };

  if (!dataLoaded.machines || !dataLoaded.workOrders || !dataLoaded.departments || !dataLoaded.hats) {
    return (
      <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="mx-auto my-12 max-w-md rounded-xl border bg-card p-8 text-center space-y-3">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h1 className="text-lg font-semibold">Yetkisiz Erişim</h1>
        <p className="text-sm text-muted-foreground">
          İş Emirleri sayfasını görüntülemek için yetkiniz bulunmuyor.
        </p>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-5">
        {/* Başlık & Ana Aksiyonlar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <ClipboardList className="h-7 w-7 text-primary" />
            İş Emirleri
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {canRecalculate && (
              <Button
                onClick={() => setIsRecalcConfirmOpen(true)}
                disabled={isFetching}
                variant="outline"
                size="sm"
                className="text-rose-600 border-rose-200 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/30"
              >
                {isFetching ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                )}
                Toplamları Yeniden Hesapla
              </Button>
            )}
            {canManage && (
              <Button
                size="sm"
                onClick={() => {
                  setEditingOrder(null);
                  setCreateDialogOpen(true);
                }}
              >
                <PlusCircle className="h-4 w-4 mr-1.5" />
                Yeni İş Emri
              </Button>
            )}
          </div>
        </div>

        {/* Tıklanabilir Özet KPI Kartları */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Card
            className={cn(
              "cursor-pointer transition-colors hover:border-primary/50",
              statusFilter === "all" && "border-primary/60 bg-primary/5"
            )}
            onClick={() => setStatusFilter("all")}
          >
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Toplam Yüklü</p>
                <p className="text-2xl font-bold tabular-nums">{kpi.total}</p>
              </div>
              <ClipboardList className="h-5 w-5 text-primary/70" />
            </CardContent>
          </Card>

          <Card
            className={cn(
              "cursor-pointer transition-colors hover:border-orange-400",
              statusFilter === "Devam Ediyor" && "border-orange-500 bg-orange-50/60 dark:bg-orange-950/20"
            )}
            onClick={() =>
              setStatusFilter(s => (s === "Devam Ediyor" ? "all" : "Devam Ediyor"))
            }
          >
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Devam Ediyor</p>
                <p className="text-2xl font-bold text-orange-600 tabular-nums">{kpi.inProgress}</p>
              </div>
              <PlayCircle className="h-5 w-5 text-orange-500" />
            </CardContent>
          </Card>

          <Card
            className={cn(
              "cursor-pointer transition-colors hover:border-slate-400",
              statusFilter === "Bekliyor" && "border-slate-500 bg-slate-100/70 dark:bg-slate-800/40"
            )}
            onClick={() => setStatusFilter(s => (s === "Bekliyor" ? "all" : "Bekliyor"))}
          >
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Bekliyor</p>
                <p className="text-2xl font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                  {kpi.waiting}
                </p>
              </div>
              <Clock className="h-5 w-5 text-slate-500" />
            </CardContent>
          </Card>

          <Card
            className={cn(
              "cursor-pointer transition-colors hover:border-emerald-400",
              statusFilter === "Tamamlandı" &&
                "border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/20"
            )}
            onClick={() => setStatusFilter(s => (s === "Tamamlandı" ? "all" : "Tamamlandı"))}
          >
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Tamamlandı</p>
                <p className="text-2xl font-bold text-emerald-600 tabular-nums">{kpi.completed}</p>
              </div>
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            </CardContent>
          </Card>

          <Card className="col-span-2 md:col-span-1">
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Aktif Hedef</p>
                <p className="text-xl font-bold tabular-nums">
                  {kpi.activeTarget.toLocaleString("tr-TR")}
                </p>
              </div>
              <Target className="h-5 w-5 text-indigo-500" />
            </CardContent>
          </Card>
        </div>

        {/* Arama, Hat & Tarih Filtre Barı */}
        <Card>
          <CardContent className="p-3 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="İş emri no, markalama, ürün, firma veya sipariş no ara..."
                className="pl-8 pr-8 h-9 text-sm"
              />
              {searchQuery && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0.5 top-0.5 h-8 w-8"
                  onClick={() => setSearchQuery("")}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>

            <Select value={selectedHat} onValueChange={setSelectedHat}>
              <SelectTrigger className="w-[175px] h-9 text-xs">
                <SelectValue placeholder="Tüm Hatlar" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Hatlar</SelectItem>
                {hats.map(hat => (
                  <SelectItem key={hat.id} value={hat.name}>
                    {hat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    "h-9 justify-start text-left font-normal text-xs",
                    !date && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-1.5 h-3.5 w-3.5" />
                  {date?.from ? (
                    date.to ? (
                      <>
                        {format(date.from, "d MMM yy", { locale: tr })} -{" "}
                        {format(date.to, "d MMM yy", { locale: tr })}
                      </>
                    ) : (
                      format(date.from, "d MMM yyyy", { locale: tr })
                    )
                  ) : (
                    <span>Tarih aralığı</span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                  initialFocus
                  mode="range"
                  defaultMonth={date?.from}
                  selected={date}
                  onSelect={setDate}
                  numberOfMonths={2}
                  locale={tr}
                />
              </PopoverContent>
            </Popover>

            <Button
              size="sm"
              variant="secondary"
              className="h-9 text-xs"
              onClick={handleFetchByDate}
              disabled={isFetching || !date}
            >
              {isFetching ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="mr-1.5 h-3.5 w-3.5" />
              )}
              Tarihe Göre Getir
            </Button>

            {date && (
              <Button
                size="sm"
                variant="ghost"
                className="h-9 text-xs"
                onClick={handleResetDate}
                title="Tarih filtresini sıfırla"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                Sıfırla
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Ana İş Emirleri Tablosu */}
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            {filteredWorkOrders.length === 0 ? (
              <div className="py-16 text-center text-sm text-muted-foreground">
                Seçilen filtrelere uygun iş emri bulunamadı.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[175px]">İş Emri No</TableHead>
                    <TableHead>Hat</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead className="min-w-[190px]">İlerleme (Son Makina Net)</TableHead>
                    <TableHead>Tahmini Süre</TableHead>
                    <TableHead>Başlama / Termin</TableHead>
                    <TableHead>Markalama</TableHead>
                    <TableHead className="text-right pr-4">Eylemler</TableHead>
                  </TableRow>
                </TableHeader>
                {filteredWorkOrders.map(order => {
                  const deptsInHat = (
                    order.activeDepartments ||
                    departments.filter(d => d.hat === order.hat).map(d => d.name)
                  )
                    .map(deptName => departments.find(d => d.name === deptName))
                    .filter((d): d is Department => !!d)
                    .sort((a, b) => a.sortOrder - b.sortOrder);

                  const isOpen = openWorkOrderId === order.id;

                  const firstDept = deptsInHat.length > 0 ? deptsInHat[0] : null;
                  const lastDept =
                    deptsInHat.length > 0 ? deptsInHat[deptsInHat.length - 1] : null;

                  const firstMachineProduction = firstDept
                    ? order.producedByDepartment?.[firstDept.name] || 0
                    : 0;
                  const lastMachineGrossProduction = lastDept
                    ? order.producedByDepartment?.[lastDept.name] || 0
                    : 0;
                  const lastMachineScrap = lastDept
                    ? order.scrapByDepartment?.[lastDept.name] || 0
                    : 0;
                  const lastMachineSalvaged = lastDept
                    ? order.salvagedByDepartment?.[lastDept.name] || 0
                    : 0;
                  const lastMachineTertiarySalvaged = lastDept
                    ? order.tertiarySalvagedByDepartment?.[lastDept.name] || 0
                    : 0;
                  const lastMachineNetProduction = workOrderDepartmentNet(
                    lastDept?.name || "",
                    lastMachineGrossProduction,
                    lastMachineScrap,
                    lastMachineSalvaged,
                    lastMachineTertiarySalvaged
                  );

                  const overallProgress =
                    order.target > 0 ? (lastMachineNetProduction / order.target) * 100 : 0;

                  const totalGrossScrap = Object.values(order.scrapByDepartment || {}).reduce(
                    (sum, current) => sum + current,
                    0
                  );
                  const totalSalvaged = Object.values(order.salvagedByDepartment || {}).reduce(
                    (sum, current) => sum + current,
                    0
                  );
                  const totalTertiarySalvaged = Object.values(
                    order.tertiarySalvagedByDepartment || {}
                  ).reduce((sum, current) => sum + current, 0);
                  const finalNetScrap = totalGrossScrap - totalSalvaged - totalTertiarySalvaged;

                  const scrapPercentage =
                    firstMachineProduction > 0
                      ? (finalNetScrap / firstMachineProduction) * 100
                      : 0;
                  const totalLoss =
                    firstMachineProduction - lastMachineNetProduction - finalNetScrap;
                  const totalLossPercentage =
                    firstMachineProduction > 0 ? (totalLoss / firstMachineProduction) * 100 : 0;
                  const productionEfficiency =
                    firstMachineProduction > 0
                      ? (lastMachineNetProduction / firstMachineProduction) * 100
                      : 0;

                  const bottleneckHours = calculateBottleneckHours(order);

                  // Dolu teknik meta alanları (boş alanlar kalabalık yapmaz)
                  const detailFields = [
                    { label: "Sipariş No", value: order.siparisNumarasi },
                    {
                      label: "Toplam Sipariş",
                      value: order.toplamSiparisAdedi?.toLocaleString("tr-TR"),
                    },
                    { label: "Firma", value: order.firmaAdi },
                    { label: "Ülke", value: order.ulke },
                    { label: "Ürün", value: order.urun },
                    { label: "Grain", value: order.grain },
                    { label: "Ceket Malzeme", value: order.ceketMalzeme },
                    { label: "Lak", value: order.lak },
                    { label: "Basınç", value: order.basinc },
                    { label: "Hız", value: order.hiz },
                    { label: "Kapsül Çakma", value: order.kapsulCakmaDerinligi },
                    { label: "Bitiş Tarihi", value: order.uretimBitisTarihi },
                    {
                      label: "Kapanış Zamanı",
                      value: order.kapanisZamani
                        ? new Date(order.kapanisZamani).toLocaleString("tr-TR")
                        : undefined,
                    },
                  ].filter(f => f.value !== undefined && f.value !== null && String(f.value).trim() !== "");

                  return (
                    <Collapsible
                      asChild
                      key={order.id}
                      open={isOpen}
                      onOpenChange={() => setOpenWorkOrderId(isOpen ? null : order.id)}
                    >
                      <TableBody>
                        <TableRow className="align-middle data-[state=open]:bg-muted/40 hover:bg-muted/30">
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-1.5">
                              <CollapsibleTrigger asChild>
                                <Button variant="ghost" size="icon" className="-ml-1 h-7 w-7">
                                  <ChevronDown
                                    className={cn(
                                      "h-4 w-4 transition-transform",
                                      isOpen && "rotate-180"
                                    )}
                                  />
                                  <span className="sr-only">Detayları aç</span>
                                </Button>
                              </CollapsibleTrigger>
                              <div className="min-w-0">
                                <div className="font-semibold font-mono text-sm">
                                  {order.id_custom}
                                </div>
                                {(order.urun || order.firmaAdi) && (
                                  <div className="text-[11px] text-muted-foreground truncate max-w-[140px]">
                                    {[order.urun, order.firmaAdi].filter(Boolean).join(" · ")}
                                  </div>
                                )}
                              </div>
                            </div>
                          </TableCell>

                          <TableCell className="text-sm font-medium">{order.hat}</TableCell>

                          <TableCell>
                            <Badge
                              variant={order.status === "Bekliyor" ? "outline" : "default"}
                              className={cn("text-xs whitespace-nowrap", {
                                "bg-emerald-600 text-white hover:bg-emerald-600/90 border-transparent":
                                  order.status === "Tamamlandı",
                                "bg-orange-500 text-white hover:bg-orange-500/90 border-transparent":
                                  order.status === "Devam Ediyor",
                              })}
                            >
                              {order.status}
                            </Badge>
                          </TableCell>

                          <TableCell>
                            <div className="space-y-1 max-w-[210px]">
                              <div className="flex items-center justify-between text-xs tabular-nums">
                                <span className="font-semibold">
                                  {lastMachineNetProduction.toLocaleString("tr-TR")}
                                  <span className="font-normal text-muted-foreground">
                                    {" "}
                                    / {(order.target || 0).toLocaleString("tr-TR")}
                                  </span>
                                </span>
                                <span className="font-mono text-[11px] font-medium text-muted-foreground">
                                  %{overallProgress.toFixed(1)}
                                </span>
                              </div>
                              <Progress value={clampPct(overallProgress)} className="h-1.5" />
                            </div>
                          </TableCell>

                          <TableCell className="text-xs whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              <span>{order.estimatedRemainingTime || "—"}</span>
                              {order.departmentHourlyCapacities && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button variant="ghost" size="icon" className="h-5 w-5">
                                      <HelpCircle className="h-3.5 w-3.5 text-muted-foreground" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent side="bottom">
                                    {generateEstimationTooltip(
                                      order,
                                      machines,
                                      departments,
                                      malfunctions,
                                      downtimes
                                    )}
                                  </TooltipContent>
                                </Tooltip>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="text-xs">
                            <div>{order.uretimBaslamaTarihi || "—"}</div>
                            {order.terminTarihi && (
                              <div className="text-[11px] text-amber-600 dark:text-amber-400">
                                Termin: {order.terminTarihi}
                              </div>
                            )}
                          </TableCell>

                          <TableCell className="text-xs font-mono">
                            {order.markalama || "—"}
                          </TableCell>

                          <TableCell className="text-right pr-4">
                            <div className="inline-flex items-center gap-1">
                              {order.status !== "Tamamlandı" && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2.5 text-xs hidden sm:inline-flex"
                                  onClick={() => handleEnterCountClick(order)}
                                >
                                  Adet Gir
                                </Button>
                              )}
                              <DropdownMenu modal={false}>
                                <DropdownMenuTrigger asChild>
                                  <Button aria-haspopup="true" size="icon" variant="ghost" className="h-8 w-8">
                                    <MoreHorizontal className="h-4 w-4" />
                                    <span className="sr-only">Menüyü aç</span>
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                  <DropdownMenuItem
                                    onSelect={() => handleEnterCountClick(order)}
                                    disabled={order.status === "Tamamlandı"}
                                  >
                                    Adet Gir
                                  </DropdownMenuItem>
                                  {hasPermission("view_filling_line_records") && (
                                    <DropdownMenuItem asChild>
                                      <Link
                                        href={`/dolum-hatti-verileri?workOrderId=${encodeURIComponent(order.id)}`}
                                      >
                                        Dolum Hattı Kayıtları
                                      </Link>
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuItem onSelect={() => handleAnalyzeWorkOrder(order)}>
                                    <BrainCircuit className="mr-2 h-4 w-4" /> Yapay Zeka Analizi
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onSelect={() => handlePrepareForPrint(order)}>
                                    <Printer className="mr-2 h-4 w-4" /> Yazdır
                                  </DropdownMenuItem>
                                  {canManage && (
                                    <>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem onSelect={() => handleOpenEditDialog(order)}>
                                        <Pencil className="mr-2 h-4 w-4" /> Düzenle
                                      </DropdownMenuItem>
                                      {order.status !== "Tamamlandı" ? (
                                        <DropdownMenuItem
                                          onSelect={() => handleOpenCloseOrderDialog(order)}
                                        >
                                          <CheckCircle2 className="mr-2 h-4 w-4" /> İş Emrini Kapat
                                        </DropdownMenuItem>
                                      ) : (
                                        <DropdownMenuItem onSelect={() => void handleReopenOrder(order)}>
                                          <RotateCcw className="mr-2 h-4 w-4" /> İş Emrini Geri Aç
                                        </DropdownMenuItem>
                                      )}
                                      <DropdownMenuItem
                                        className="text-destructive focus:text-destructive-foreground"
                                        onSelect={() => setOrderToDelete(order)}
                                      >
                                        <Trash2 className="mr-2 h-4 w-4" /> Sil
                                      </DropdownMenuItem>
                                    </>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </TableCell>
                        </TableRow>

                        {/* Genişletilebilir Detay Paneli */}
                        <CollapsibleContent asChild>
                          <TableRow className="bg-muted/35 hover:bg-muted/35">
                            <TableCell colSpan={8} className="p-0">
                              {(() => {
                                const openMalfunctionSet = new Set(
                                  malfunctions.filter(m => m.status === "Açık").map(m => m.machine)
                                );
                                const openDowntimeSet = new Set(
                                  downtimes.filter(d => d.status === "Açık").map(d => d.machine)
                                );

                                const deptAnalytics = deptsInHat.map(dept => {
                                  const deptMachines = machines.filter(
                                    m => m.department === dept.name
                                  );
                                  const dailyWorkHours =
                                    deptMachines.find(m => m.workingHoursPerDay)
                                      ?.workingHoursPerDay || 16;
                                  const deptProduced =
                                    order.producedByDepartment?.[dept.name] || 0;
                                  const deptScrap = order.scrapByDepartment?.[dept.name] || 0;
                                  const deptSalvaged =
                                    order.salvagedByDepartment?.[dept.name] || 0;
                                  const deptTertiarySalvaged =
                                    order.tertiarySalvagedByDepartment?.[dept.name] || 0;

                                  const remainingQty = Math.max(0, order.target - deptProduced);
                                  const deptProgress =
                                    order.target > 0 ? (deptProduced / order.target) * 100 : 0;
                                  const scrapTotalInput = deptProduced + deptScrap;
                                  const deptScrapPct =
                                    scrapTotalInput > 0 ? (deptScrap / scrapTotalInput) * 100 : 0;

                                  const capacity =
                                    order.departmentHourlyCapacities?.[dept.name];
                                  let deptRemainingHours = 0;
                                  if (capacity === -1) {
                                    deptRemainingHours = Infinity;
                                  } else if (capacity && capacity > 0 && remainingQty > 0) {
                                    deptRemainingHours = remainingQty / capacity;
                                  }

                                  let timePressurePct = 0;
                                  if (bottleneckHours > 0 && bottleneckHours !== Infinity) {
                                    timePressurePct = (deptRemainingHours / bottleneckHours) * 100;
                                  } else if (
                                    bottleneckHours === Infinity &&
                                    deptRemainingHours === Infinity
                                  ) {
                                    timePressurePct = 100;
                                  } else if (deptProduced >= order.target) {
                                    timePressurePct = 0;
                                  }

                                  const inactiveMachines = deptMachines
                                    .filter(
                                      m =>
                                        openMalfunctionSet.has(m.name) ||
                                        openDowntimeSet.has(m.name)
                                    )
                                    .map(m => ({
                                      name: m.name,
                                      kind: openMalfunctionSet.has(m.name) ? "Arıza" : "Duruş",
                                    }));

                                  const isBottleneck =
                                    bottleneckHours > 0 &&
                                    deptRemainingHours > 0 &&
                                    (deptRemainingHours === Infinity ||
                                      deptRemainingHours >= bottleneckHours * 0.98);

                                  const remainingText = (() => {
                                    if (deptRemainingHours <= 0) return "Tamamlandı";
                                    if (deptRemainingHours === Infinity) return "Arızalı/Duruş";
                                    const days = Math.floor(deptRemainingHours / dailyWorkHours);
                                    const remHours = Math.round(
                                      deptRemainingHours % dailyWorkHours
                                    );
                                    return `${days}g ${remHours}s`;
                                  })();

                                  const netProductionDisplay = workOrderDepartmentNet(
                                    dept.name,
                                    deptProduced,
                                    deptScrap,
                                    deptSalvaged,
                                    deptTertiarySalvaged
                                  );

                                  return {
                                    dept,
                                    dailyWorkHours,
                                    deptProduced,
                                    deptScrap,
                                    deptSalvaged,
                                    deptTertiarySalvaged,
                                    remainingQty,
                                    deptProgress,
                                    deptScrapPct,
                                    capacity,
                                    deptRemainingHours,
                                    timePressurePct,
                                    inactiveMachines,
                                    isBottleneck,
                                    remainingText,
                                    netProductionDisplay,
                                  };
                                });

                                const bottleneckDept = deptAnalytics.find(d => d.isBottleneck);
                                const allInactiveMachines = deptAnalytics.flatMap(d =>
                                  d.inactiveMachines.map(im => ({
                                    ...im,
                                    deptName: d.dept.name,
                                  }))
                                );
                                const remainingOverallTarget = Math.max(
                                  0,
                                  (order.target || 0) - lastMachineNetProduction
                                );

                                return (
                                  <div className="p-4 sm:p-5 space-y-5 border-t">
                                    {/* 1. Darboğaz & Hat Analiz Paneli */}
                                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                                      <div className="rounded-lg border bg-background p-3.5 space-y-2">
                                        <div className="flex items-center justify-between">
                                          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                                            <Gauge className="h-3.5 w-3.5 text-amber-500" />
                                            Darboğaz Analizi
                                          </span>
                                          {bottleneckDept && order.status !== "Tamamlandı" ? (
                                            <Badge
                                              variant="outline"
                                              className="text-[10px] border-amber-300 text-amber-700 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-300"
                                            >
                                              En Yavaş Bölüm
                                            </Badge>
                                          ) : (
                                            <Badge variant="secondary" className="text-[10px]">
                                              Darboğaz Yok
                                            </Badge>
                                          )}
                                        </div>
                                        {bottleneckDept && order.status !== "Tamamlandı" ? (
                                          <div className="space-y-1">
                                            <div className="text-base font-bold text-amber-700 dark:text-amber-400">
                                              {bottleneckDept.dept.name}
                                            </div>
                                            <div className="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums">
                                              <span>
                                                Kalan:{" "}
                                                <strong className="text-foreground">
                                                  {bottleneckDept.remainingQty.toLocaleString(
                                                    "tr-TR"
                                                  )}{" "}
                                                  ad.
                                                </strong>
                                              </span>
                                              <span>
                                                Kapasite:{" "}
                                                <strong className="text-foreground">
                                                  {bottleneckDept.capacity &&
                                                  bottleneckDept.capacity > 0
                                                    ? `${bottleneckDept.capacity.toLocaleString("tr-TR")} ad/sa`
                                                    : "Durmuş"}
                                                </strong>
                                              </span>
                                              <span>
                                                Süre:{" "}
                                                <strong className="text-foreground">
                                                  {bottleneckDept.remainingText}
                                                </strong>
                                              </span>
                                            </div>
                                          </div>
                                        ) : (
                                          <p className="text-xs text-muted-foreground">
                                            {order.status === "Tamamlandı"
                                              ? "İş emri tamamlandı."
                                              : "Tüm bölümler hedefe ulaşmış veya kapasite tanımı bekleniyor."}
                                          </p>
                                        )}

                                        {allInactiveMachines.length > 0 && (
                                          <div className="pt-2 border-t space-y-1">
                                            <div className="text-[11px] font-semibold text-rose-600 flex items-center gap-1">
                                              <AlertTriangle className="h-3.5 w-3.5" />
                                              Hattaki Açık Arıza / Duruş (
                                              {allInactiveMachines.length})
                                            </div>
                                            <div className="flex flex-wrap gap-1">
                                              {allInactiveMachines.map((im, idx) => (
                                                <Badge
                                                  key={idx}
                                                  variant="destructive"
                                                  className="text-[10px] font-normal"
                                                >
                                                  {im.name} ({im.kind})
                                                </Badge>
                                              ))}
                                            </div>
                                          </div>
                                        )}
                                      </div>

                                      {/* Bölüm Bazlı Darboğaz / Süre Yükü Karşılaştırması */}
                                      <div className="lg:col-span-2 rounded-lg border bg-background p-3.5 space-y-2">
                                        <div className="flex items-center justify-between">
                                          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                            Bölüm Bazlı Süre Yükü (Darboğaz Dağılımı)
                                          </span>
                                          <span className="text-[11px] text-muted-foreground">
                                            Genel Tahmin:{" "}
                                            <strong className="text-foreground">
                                              {order.estimatedRemainingTime || "—"}
                                            </strong>
                                          </span>
                                        </div>
                                        {deptAnalytics.length > 0 ? (
                                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
                                            {deptAnalytics.map(da => (
                                              <div key={da.dept.id} className="space-y-1">
                                                <div className="flex items-center justify-between text-xs">
                                                  <span className="font-medium truncate pr-2">
                                                    {da.dept.name}
                                                  </span>
                                                  <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                                                    %{clampPct(da.timePressurePct).toFixed(0)} ·{" "}
                                                    {da.remainingText}
                                                  </span>
                                                </div>
                                                <Progress
                                                  value={clampPct(da.timePressurePct)}
                                                  className="h-1.5"
                                                  indicatorClassName={
                                                    da.isBottleneck
                                                      ? "bg-amber-500"
                                                      : "bg-cyan-500"
                                                  }
                                                />
                                              </div>
                                            ))}
                                          </div>
                                        ) : (
                                          <p className="text-xs text-muted-foreground">
                                            Bölüm verisi yok.
                                          </p>
                                        )}
                                      </div>
                                    </div>

                                    {/* 2. Dolu Teknik Bilgiler */}
                                    {detailFields.length > 0 && (
                                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
                                        {detailFields.map(field => (
                                          <div
                                            key={field.label}
                                            className="rounded-md border bg-background px-3 py-2"
                                          >
                                            <div className="text-[11px] text-muted-foreground">
                                              {field.label}
                                            </div>
                                            <div
                                              className="font-semibold mt-0.5 truncate"
                                              title={String(field.value)}
                                            >
                                              {field.value}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    {(order.description || order.closeNotes) && (
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                        {order.description && (
                                          <div className="rounded-md border bg-background p-3">
                                            <div className="font-semibold text-muted-foreground mb-1">
                                              Ek Açıklamalar
                                            </div>
                                            <p className="whitespace-pre-wrap">
                                              {order.description}
                                            </p>
                                          </div>
                                        )}
                                        {order.closeNotes && (
                                          <div className="rounded-md border border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 p-3">
                                            <div className="font-semibold text-amber-800 dark:text-amber-300 mb-1">
                                              Kapanış Notları
                                            </div>
                                            <p className="whitespace-pre-wrap">
                                              {order.closeNotes}
                                            </p>
                                          </div>
                                        )}
                                      </div>
                                    )}

                                    {/* 3. Bölüm İlerleme Kartları */}
                                    <div>
                                      <h4 className="font-semibold text-sm mb-2.5">
                                        Bölüm İlerlemeleri ({deptAnalytics.length})
                                      </h4>
                                      {deptAnalytics.length > 0 ? (
                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                          {deptAnalytics.map(da => {
                                            const {
                                              dept,
                                              dailyWorkHours,
                                              deptProduced,
                                              deptScrap,
                                              deptSalvaged,
                                              deptTertiarySalvaged,
                                              remainingQty,
                                              deptProgress,
                                              deptScrapPct,
                                              capacity,
                                              timePressurePct,
                                              inactiveMachines,
                                              isBottleneck,
                                              remainingText,
                                              netProductionDisplay,
                                            } = da;

                                            const hasExtraSalvage =
                                              deptSalvaged > 0 || deptTertiarySalvaged > 0;
                                            const isOptical = dept.name
                                              .toLowerCase()
                                              .includes("optik");
                                            const scrapLabel = isOptical
                                              ? "2. Seçime Girecek"
                                              : "Hurda";
                                            const remainingScrapAfterSalvage = isOptical
                                              ? deptScrap - deptSalvaged
                                              : 0;

                                            return (
                                              <div
                                                key={dept.id}
                                                className={cn(
                                                  "p-3.5 bg-background rounded-lg border space-y-2.5 flex flex-col justify-between",
                                                  isBottleneck &&
                                                    order.status !== "Tamamlandı" &&
                                                    "border-amber-300 dark:border-amber-800"
                                                )}
                                              >
                                                <div className="space-y-2.5">
                                                  {/* Bölüm Başlığı + Kapasite */}
                                                  <div className="flex items-start justify-between gap-2">
                                                    <div>
                                                      <div className="font-semibold text-sm">
                                                        {dept.name}
                                                      </div>
                                                      <div className="text-[11px] text-muted-foreground tabular-nums">
                                                        {capacity && capacity > 0
                                                          ? `${capacity.toLocaleString("tr-TR")} ad/sa`
                                                          : "Kapasite yok"}{" "}
                                                        · {dailyWorkHours} sa/gün
                                                      </div>
                                                    </div>
                                                    <div className="flex items-center gap-1">
                                                      {isBottleneck &&
                                                        order.status !== "Tamamlandı" && (
                                                          <Badge
                                                            variant="outline"
                                                            className="text-[10px] border-amber-300 text-amber-700 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-300"
                                                          >
                                                            Darboğaz
                                                          </Badge>
                                                        )}
                                                      <Badge
                                                        variant="secondary"
                                                        className="text-[10px] font-mono"
                                                      >
                                                        {remainingText}
                                                      </Badge>
                                                    </div>
                                                  </div>

                                                  {inactiveMachines.length > 0 && (
                                                    <div className="flex flex-wrap gap-1">
                                                      {inactiveMachines.map((im, i) => (
                                                        <Badge
                                                          key={i}
                                                          variant="destructive"
                                                          className="text-[10px] font-normal"
                                                        >
                                                          {im.name}: {im.kind}
                                                        </Badge>
                                                      ))}
                                                    </div>
                                                  )}

                                                  {/* İlerleme Barı */}
                                                  <div>
                                                    <div className="flex justify-between text-xs tabular-nums mb-1">
                                                      <span>
                                                        <strong>
                                                          {deptProduced.toLocaleString("tr-TR")}
                                                        </strong>{" "}
                                                        <span className="text-muted-foreground">
                                                          / {order.target.toLocaleString("tr-TR")}
                                                        </span>
                                                      </span>
                                                      <span className="font-semibold">
                                                        %{deptProgress.toFixed(1).replace(".", ",")}
                                                      </span>
                                                    </div>
                                                    <Progress
                                                      value={clampPct(deptProgress)}
                                                      className="h-2"
                                                    />
                                                    {remainingQty > 0 && (
                                                      <div className="text-[10px] text-muted-foreground text-right mt-0.5 tabular-nums">
                                                        Kalan: {remainingQty.toLocaleString("tr-TR")}{" "}
                                                        ad.
                                                      </div>
                                                    )}
                                                  </div>

                                                  {/* Hurda Barı */}
                                                  <div>
                                                    <div className="flex justify-between text-[11px] tabular-nums mb-1">
                                                      <span className="text-rose-600 dark:text-rose-400 font-medium">
                                                        {scrapLabel}
                                                      </span>
                                                      <span className="font-mono text-rose-600 dark:text-rose-400">
                                                        {deptScrap.toLocaleString("tr-TR")} ad. (%
                                                        {deptScrapPct.toFixed(2).replace(".", ",")})
                                                      </span>
                                                    </div>
                                                    <Progress
                                                      value={clampPct(deptScrapPct)}
                                                      className="h-1.5"
                                                      indicatorClassName="bg-destructive"
                                                    />
                                                  </div>

                                                  {/* Süre Yükü (Darboğaz Oranı) Barı */}
                                                  <div>
                                                    <div className="flex justify-between text-[11px] tabular-nums mb-1">
                                                      <span className="text-cyan-700 dark:text-cyan-400 font-medium">
                                                        Süre Yükü (Darboğaz Oranı)
                                                      </span>
                                                      <span className="font-mono text-muted-foreground">
                                                        %{clampPct(timePressurePct).toFixed(0)} ·{" "}
                                                        {remainingText}
                                                      </span>
                                                    </div>
                                                    <Progress
                                                      value={clampPct(timePressurePct)}
                                                      className="h-1.5"
                                                      indicatorClassName={
                                                        isBottleneck
                                                          ? "bg-amber-500"
                                                          : "bg-cyan-500"
                                                      }
                                                    />
                                                  </div>

                                                  {/* Bölüm Net Üretimi */}
                                                  <div className="rounded bg-emerald-50/70 dark:bg-emerald-950/25 px-2.5 py-1.5 flex items-center justify-between">
                                                    <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                                      Bölüm Net Üretimi
                                                    </span>
                                                    <span className="font-mono font-bold text-sm text-emerald-700 dark:text-emerald-400">
                                                      {netProductionDisplay.toLocaleString("tr-TR")}
                                                    </span>
                                                  </div>

                                                  {hasExtraSalvage && (
                                                    <div className="p-2 bg-muted/40 rounded-md text-[11px] space-y-1">
                                                      <div className="font-semibold text-emerald-700 dark:text-emerald-400 text-center">
                                                        Optik Ekstra Seçim
                                                      </div>
                                                      {deptSalvaged > 0 && (
                                                        <div className="flex justify-between text-emerald-600">
                                                          <span>2. Seçim Doğru:</span>
                                                          <span className="font-mono font-semibold">
                                                            +{deptSalvaged.toLocaleString("tr-TR")}
                                                          </span>
                                                        </div>
                                                      )}
                                                      {isOptical && (
                                                        <div className="flex justify-between text-rose-600">
                                                          <span>2. Seçim Kalan Hurda:</span>
                                                          <span className="font-mono font-semibold">
                                                            {remainingScrapAfterSalvage.toLocaleString(
                                                              "tr-TR"
                                                            )}
                                                          </span>
                                                        </div>
                                                      )}
                                                      {deptTertiarySalvaged > 0 && (
                                                        <div className="flex justify-between text-emerald-600">
                                                          <span>3. Seçim Doğru:</span>
                                                          <span className="font-mono font-semibold">
                                                            +
                                                            {deptTertiarySalvaged.toLocaleString(
                                                              "tr-TR"
                                                            )}
                                                          </span>
                                                        </div>
                                                      )}
                                                    </div>
                                                  )}
                                                </div>

                                                <div className="pt-2 border-t flex justify-end">
                                                  <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-7 px-2 text-xs text-primary"
                                                    onClick={e => {
                                                      e.stopPropagation();
                                                      setDetailDialogState({
                                                        isOpen: true,
                                                        workOrderId: order.id,
                                                        workOrderCustomId: order.id_custom,
                                                        departmentName: dept.name,
                                                      });
                                                    }}
                                                  >
                                                    <Search className="h-3.5 w-3.5 mr-1" />
                                                    Üretim Kayıtları
                                                  </Button>
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      ) : (
                                        <p className="text-xs text-muted-foreground">
                                          Bu hat için bölüm tanımlanmamış.
                                        </p>
                                      )}
                                    </div>

                                    {/* 4. Üretim Sonucu Özeti */}
                                    <div className="border bg-background p-4 rounded-lg">
                                      <div className="flex items-center justify-between mb-3">
                                        <h4 className="font-semibold text-sm">
                                          Üretim Sonucu Özeti
                                        </h4>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className="h-6 w-6"
                                            >
                                              <HelpCircle className="h-3.5 w-3.5 text-muted-foreground" />
                                            </Button>
                                          </TooltipTrigger>
                                          <TooltipContent side="left" className="text-xs space-y-1">
                                            <p>
                                              <b>İlk Makine:</b> {firstDept?.name || "—"}
                                            </p>
                                            <p>
                                              <b>Son Makina Net:</b> {lastDept?.name || "—"}
                                            </p>
                                            <p>
                                              <b>Kayıp Adet:</b> (İlk Makine − Son Makina Net) −
                                              Net Hurda
                                            </p>
                                          </TooltipContent>
                                        </Tooltip>
                                      </div>

                                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-center">
                                        <div className="p-2.5 rounded-md bg-muted/40">
                                          <div className="text-[11px] text-muted-foreground">
                                            İlk Makine
                                          </div>
                                          <div className="font-bold text-base tabular-nums">
                                            {firstMachineProduction.toLocaleString("tr-TR")}
                                          </div>
                                          <div className="text-[10px] text-muted-foreground truncate">
                                            {firstDept?.name || "—"}
                                          </div>
                                        </div>
                                        <div className="p-2.5 rounded-md bg-muted/40">
                                          <div className="text-[11px] text-muted-foreground">
                                            Son Makina Net
                                          </div>
                                          <div className="font-bold text-base text-emerald-600 tabular-nums">
                                            {lastMachineNetProduction.toLocaleString("tr-TR")}
                                          </div>
                                          <div className="text-[10px] text-muted-foreground truncate">
                                            {lastDept?.name || "—"}
                                          </div>
                                        </div>
                                        <div className="p-2.5 rounded-md bg-muted/40">
                                          <div className="text-[11px] text-muted-foreground">
                                            Kalan Hedef
                                          </div>
                                          <div className="font-bold text-base text-indigo-600 tabular-nums">
                                            {remainingOverallTarget.toLocaleString("tr-TR")}
                                          </div>
                                        </div>
                                        <div className="p-2.5 rounded-md bg-muted/40">
                                          <div className="text-[11px] text-muted-foreground">
                                            Net Hurda
                                          </div>
                                          <div className="font-bold text-base text-rose-600 tabular-nums">
                                            {finalNetScrap.toLocaleString("tr-TR")}
                                          </div>
                                        </div>
                                        <div className="p-2.5 rounded-md bg-muted/40">
                                          <div className="text-[11px] text-muted-foreground">
                                            Hurda %
                                          </div>
                                          <div className="font-bold text-base text-rose-600 tabular-nums">
                                            %{scrapPercentage.toFixed(2).replace(".", ",")}
                                          </div>
                                        </div>
                                        <div className="p-2.5 rounded-md bg-muted/40">
                                          <div className="text-[11px] text-muted-foreground">
                                            Kayıp Adet
                                          </div>
                                          <div
                                            className={cn(
                                              "font-bold text-base tabular-nums",
                                              totalLoss < 0
                                                ? "text-destructive"
                                                : "text-amber-600"
                                            )}
                                          >
                                            {totalLoss.toLocaleString("tr-TR")}
                                          </div>
                                        </div>
                                        <div className="p-2.5 rounded-md bg-muted/40">
                                          <div className="text-[11px] text-muted-foreground">
                                            Kayıp %
                                          </div>
                                          <div
                                            className={cn(
                                              "font-bold text-base tabular-nums",
                                              totalLossPercentage > 0
                                                ? "text-amber-600"
                                                : "text-emerald-600"
                                            )}
                                          >
                                            %{totalLossPercentage.toFixed(2).replace(".", ",")}
                                          </div>
                                        </div>
                                        <div className="p-2.5 rounded-md bg-muted/40">
                                          <div className="text-[11px] text-muted-foreground">
                                            Üretim Verimi
                                          </div>
                                          <div
                                            className={cn(
                                              "font-bold text-base tabular-nums",
                                              productionEfficiency < 90
                                                ? "text-amber-600"
                                                : "text-emerald-600"
                                            )}
                                          >
                                            %{productionEfficiency.toFixed(2).replace(".", ",")}
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })()}
                            </TableCell>
                          </TableRow>
                        </CollapsibleContent>
                      </TableBody>
                    </Collapsible>
                  );
                })}
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Silme Onayı */}
      <AlertDialog
        open={Boolean(orderToDelete)}
        onOpenChange={open => !open && !isDeletingOrder && setOrderToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>İş Emrini Sil</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{orderToDelete?.id_custom}</strong> iş emrini silmek istediğinize emin
              misiniz? Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingOrder}>İptal</AlertDialogCancel>
            <AlertDialogAction
              onClick={e => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
              disabled={isDeletingOrder}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingOrder && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              Evet, Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Yeniden Hesapla Onayı */}
      <AlertDialog open={isRecalcConfirmOpen} onOpenChange={setIsRecalcConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tüm İş Emri Toplamlarını Yeniden Hesapla</AlertDialogTitle>
            <AlertDialogDescription>
              Bu işlem tüm üretim girişlerini tarayarak iş emirlerinin bölüm toplamlarını yeniden
              hesaplar ve birkaç saniye sürebilir. Devam etmek istiyor musunuz?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction
              onClick={e => {
                e.preventDefault();
                void handleRecalculate();
              }}
            >
              Yeniden Hesapla
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Oluştur / Düzenle Dialog */}
      <Dialog
        open={isCreateDialogOpen}
        onOpenChange={open => {
          if (!open) setEditingOrder(null);
          setCreateDialogOpen(open);
        }}
      >
        <WorkOrderDialogContent
          key={editingOrder?.id || "new"}
          editingOrder={editingOrder}
          hats={hats}
          departments={departments}
          isSaving={isSavingOrder}
          onCancel={() => setCreateDialogOpen(false)}
          onAddWorkOrder={handleAddWorkOrder}
          onUpdateWorkOrder={handleUpdateWorkOrder}
        />
      </Dialog>

      {/* Üretim Verisi Gir Dialog */}
      <Dialog open={isEnterCountDialogOpen} onOpenChange={setEnterCountDialogOpen}>
        <DialogContent className="sm:max-w-md max-h-[90vh] flex flex-col p-0">
          <DialogHeader className="px-6 pt-6 pb-2">
            <DialogTitle>Üretim Verisi Gir — {selectedOrder?.id_custom}</DialogTitle>
            <DialogDescription>
              {selectedOrder?.hat} hattı için makine seçip üretim verisini girin.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-6 py-3 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="machine-entry">Makine *</Label>
              <Select value={entryMachine} onValueChange={setEntryMachine}>
                <SelectTrigger id="machine-entry">
                  <SelectValue placeholder="Makine Seçin" />
                </SelectTrigger>
                <SelectContent>
                  {machinesForSelectedOrderHat.map(m => (
                    <SelectItem key={m.id} value={m.name}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {selectedMachineObject?.metricDefinitions.map(metric => (
              <div key={metric.name} className="space-y-1.5">
                <Label htmlFor={`wo-metric-${metric.name}`} className="text-xs">
                  {metric.name}
                  {metric.unitMultiplier && metric.unitMultiplier > 1 ? (
                    <span className="text-muted-foreground ml-1">
                      (×{metric.unitMultiplier})
                    </span>
                  ) : null}
                </Label>
                <MetricInput
                  metric={metric}
                  value={metricValues[metric.name] || ""}
                  onChange={value =>
                    setMetricValues(prev => ({ ...prev, [metric.name]: value }))
                  }
                />
              </div>
            ))}
          </div>
          <DialogFooter className="px-6 py-4 border-t bg-muted/20">
            <Button
              variant="outline"
              onClick={() => setEnterCountDialogOpen(false)}
              disabled={isSavingCount}
            >
              İptal
            </Button>
            <Button
              type="button"
              onClick={() => void handleSaveCount()}
              disabled={!entryMachine || isSavingCount}
            >
              {isSavingCount && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* İş Emri Kapat Dialog */}
      <Dialog open={isCloseOrderDialogOpen} onOpenChange={setCloseOrderDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>İş Emrini Kapat: {orderToClose?.id_custom}</DialogTitle>
            <DialogDescription>İsteğe bağlı bir kapanış notu ekleyebilirsiniz.</DialogDescription>
          </DialogHeader>
          <div className="py-3 space-y-2">
            <Label htmlFor="close-notes">Kapanış Notları</Label>
            <Textarea
              id="close-notes"
              value={closeNotes}
              onChange={e => setCloseNotes(e.target.value)}
              placeholder="Örn: Hedef tamamlandı / Müşteri isteği üzerine erken kapatıldı."
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCloseOrderDialogOpen(false)}
              disabled={isClosingOrder}
            >
              İptal
            </Button>
            <Button onClick={() => void handleConfirmCloseOrder()} disabled={isClosingOrder}>
              {isClosingOrder && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              İş Emrini Kapat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Yapay Zeka Analiz Dialog */}
      <Dialog open={isAnalysisDialogOpen} onOpenChange={setAnalysisDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BrainCircuit className="h-5 w-5 text-primary" /> Yapay Zeka İş Emri Analizi (
              {selectedOrder?.id_custom})
            </DialogTitle>
            <DialogDescription>
              {isAnalyzing
                ? "Yapay zeka iş emri verilerini analiz ediyor..."
                : "Analiz tamamlandı."}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-5 max-h-[60vh] overflow-y-auto pr-2">
            {isAnalyzing && (
              <div className="flex flex-col items-center justify-center gap-3 p-8">
                <Loader2 className="h-9 w-9 animate-spin text-primary" />
                <p className="text-sm text-muted-foreground">Analiz ediliyor, lütfen bekleyin...</p>
              </div>
            )}
            {analysisResult && (
              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold mb-1.5 text-sm">Genel Değerlendirme</h3>
                  <p className="text-sm text-muted-foreground bg-muted/50 p-3.5 rounded-md whitespace-pre-wrap">
                    {analysisResult.overallAssessment}
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold mb-1.5 text-sm text-emerald-600">Olumlu Yönler</h3>
                  <ul className="space-y-1.5 list-disc list-inside text-sm text-muted-foreground">
                    {analysisResult.positives.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold mb-1.5 text-sm text-destructive">
                    Riskler & Geliştirilecek Alanlar
                  </h3>
                  <ul className="space-y-1.5 list-disc list-inside text-sm text-muted-foreground">
                    {analysisResult.risks.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold mb-1.5 text-sm text-blue-600">Önerilen Aksiyonlar</h3>
                  <ul className="space-y-1.5 list-disc list-inside text-sm text-muted-foreground">
                    {analysisResult.suggestions.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAnalysisDialogOpen(false)}>
              Kapat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PrintDialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
        {orderToPrint && (
          <PrintableWorkOrder
            order={orderToPrint}
            departments={departments}
            machines={machines}
          />
        )}
      </PrintDialog>

      <ProductionEntriesDetailDialog
        isOpen={detailDialogState.isOpen}
        onOpenChange={open => setDetailDialogState(prev => ({ ...prev, isOpen: open }))}
        workOrderId={detailDialogState.workOrderId}
        workOrderCustomId={detailDialogState.workOrderCustomId}
        departmentName={detailDialogState.departmentName}
      />
    </TooltipProvider>
  );
}

interface ProductionEntriesDetailDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  workOrderId: string;
  workOrderCustomId?: string;
  departmentName: string;
}

function ProductionEntriesDetailDialog({
  isOpen,
  onOpenChange,
  workOrderId,
  workOrderCustomId,
  departmentName,
}: ProductionEntriesDetailDialogProps) {
  const { currentUser, hasPermission, deleteProductionEntry } = useStore();
  const { toast } = useToast();
  const [entries, setEntries] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [entryToDelete, setEntryToDelete] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const canDelete =
    currentUser?.role === "Admin" ||
    hasPermission("manage_work_orders") ||
    hasPermission("manage_production_entries");

  React.useEffect(() => {
    if (!isOpen || !workOrderId || !departmentName) return;

    async function fetchEntries() {
      setLoading(true);
      try {
        const q = query(
          collection(db, "productionEntries"),
          where("workOrderId", "==", workOrderId),
          where("department", "==", departmentName)
        );
        const snapshot = await getDocs(q);
        const loaded = snapshot.docs.map(d => ({
          id: d.id,
          ...d.data(),
        }));

        loaded.sort((a: any, b: any) => {
          const dateA = a.queryTimestamp
            ? new Date(a.queryTimestamp).getTime()
            : parseTurkishDate(a.timestamp)?.getTime() || 0;
          const dateB = b.queryTimestamp
            ? new Date(b.queryTimestamp).getTime()
            : parseTurkishDate(b.timestamp)?.getTime() || 0;
          return dateB - dateA;
        });

        setEntries(loaded);
      } catch (err) {
        console.error("Error fetching details:", err);
      } finally {
        setLoading(false);
      }
    }

    void fetchEntries();
  }, [isOpen, workOrderId, departmentName]);

  const confirmDeleteEntry = async () => {
    if (!entryToDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteProductionEntry(entryToDelete);
      setEntries(prev => prev.filter(e => e.id !== entryToDelete));
      setEntryToDelete(null);
      toast({
        title: "Silindi",
        description: "Üretim girişi silindi ve iş emri toplamları güncellendi.",
      });
    } catch (err) {
      toast({
        title: "Silinemedi",
        description: err instanceof Error ? err.message : "Silme işlemi sırasında bir hata oluştu.",
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-xl max-h-[82vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center justify-between pr-6">
              <span>Üretim Kayıtları — {departmentName}</span>
              {workOrderCustomId && (
                <Badge variant="secondary" className="font-mono text-xs">
                  {workOrderCustomId}
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Toplam {entries.length} kayıt (en yeni önce).
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto min-h-[200px] border rounded-md bg-muted/20 p-3 space-y-2.5">
            {loading ? (
              <div className="flex flex-col items-center justify-center h-48 gap-2">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
                <span className="text-xs text-muted-foreground">Kayıtlar yükleniyor...</span>
              </div>
            ) : entries.length === 0 ? (
              <div className="flex items-center justify-center h-48 text-xs text-muted-foreground">
                Bu bölüme henüz üretim girişi yapılmamış.
              </div>
            ) : (
              entries.map(entry => {
                const operatorName =
                  entry.operator ||
                  entry.metrics?.["Operatör"] ||
                  entry.metrics?.["Operatör Adı"] ||
                  "Bilinmiyor";
                return (
                  <div
                    key={entry.id}
                    className="p-2.5 bg-background border rounded-md shadow-xs space-y-1.5 text-xs"
                  >
                    <div className="flex justify-between items-center border-b pb-1">
                      <span className="font-semibold">{entry.machine}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground font-mono text-[11px]">
                          {entry.timestamp}
                        </span>
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-muted-foreground hover:text-destructive"
                            onClick={() => setEntryToDelete(entry.id)}
                            title="Üretim Girişini Sil"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Operatör: <strong className="text-foreground">{operatorName}</strong>
                    </div>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {Object.entries(entry.metrics || {}).map(([key, val]) => {
                        if (val === 0 || val === "" || val === undefined || val === null)
                          return null;
                        const isAlertVal =
                          key.toLowerCase().includes("hurda") ||
                          key.toLowerCase().includes("scrap");
                        return (
                          <span
                            key={key}
                            className={cn(
                              "inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium border",
                              isAlertVal
                                ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-400"
                                : "bg-muted/60 text-foreground border-border"
                            )}
                          >
                            {key}:{" "}
                            <strong className="ml-1">
                              {typeof val === "object"
                                ? JSON.stringify(val)
                                : typeof val === "number"
                                  ? val.toLocaleString("tr-TR")
                                  : String(val)}
                            </strong>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <DialogFooter className="pt-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Kapat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(entryToDelete)}
        onOpenChange={open => !open && !deleting && setEntryToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Üretim Girişini Sil</AlertDialogTitle>
            <AlertDialogDescription>
              Bu üretim girişini silmek istediğinize emin misiniz? İş emri toplamları otomatik
              olarak güncellenecektir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>İptal</AlertDialogCancel>
            <AlertDialogAction
              onClick={e => {
                e.preventDefault();
                void confirmDeleteEntry();
              }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              Evet, Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

type WorkOrderDialogContentProps = {
  editingOrder: WorkOrder | null;
  hats: Hat[];
  departments: Department[];
  isSaving: boolean;
  onCancel: () => void;
  onAddWorkOrder: (data: Partial<WorkOrder>) => void;
  onUpdateWorkOrder: (data: Partial<WorkOrder>) => void;
};

function WorkOrderDialogContent({
  editingOrder,
  hats,
  departments,
  isSaving,
  onCancel,
  onUpdateWorkOrder,
  onAddWorkOrder,
}: WorkOrderDialogContentProps) {
  const onSave = editingOrder ? onUpdateWorkOrder : onAddWorkOrder;

  return (
    <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col p-0">
      <DialogHeader className="px-6 pt-6 pb-2">
        <DialogTitle>
          {editingOrder ? `İş Emrini Düzenle: ${editingOrder.id_custom}` : "Yeni İş Emri Oluştur"}
        </DialogTitle>
        <DialogDescription>
          {editingOrder
            ? "İş emri bilgilerini ve aktif bölümleri güncelleyin."
            : "Üretim hattı seçip hedef adedi ve teknik bilgileri girin."}
        </DialogDescription>
      </DialogHeader>
      <WorkOrderForm
        key={editingOrder?.id || "new"}
        initialData={editingOrder}
        hats={hats}
        departments={departments}
        isSaving={isSaving}
        onCancel={onCancel}
        onSave={onSave}
      />
    </DialogContent>
  );
}

type WorkOrderFormProps = {
  initialData: WorkOrder | null;
  hats: Hat[];
  departments: Department[];
  isSaving: boolean;
  onCancel: () => void;
  onSave: (data: Partial<WorkOrder>) => void;
};

function WorkOrderForm({
  initialData,
  hats,
  departments,
  isSaving,
  onCancel,
  onSave,
}: WorkOrderFormProps) {
  const { toast } = useToast();
  const isEditing = !!initialData;

  const [id_custom, setIdCustom] = React.useState(initialData?.id_custom || "");
  const [hat, setHat] = React.useState(initialData?.hat || "");
  const [target, setTarget] = React.useState(String(initialData?.target || ""));
  const [description, setDescription] = React.useState(initialData?.description || "");
  const [siparisNumarasi, setSiparisNumarasi] = React.useState(
    initialData?.siparisNumarasi || ""
  );
  const [uretimBaslamaTarihi, setUretimBaslamaTarihi] = React.useState<Date | undefined>(
    initialData?.uretimBaslamaTarihi
      ? parseTurkishDate(initialData.uretimBaslamaTarihi) || undefined
      : undefined
  );
  const [uretimBitisTarihi, setUretimBitisTarihi] = React.useState<Date | undefined>(
    initialData?.uretimBitisTarihi
      ? parseTurkishDate(initialData.uretimBitisTarihi) || undefined
      : undefined
  );
  const [markalama, setMarkalama] = React.useState(initialData?.markalama || "");
  const [toplamSiparisAdedi, setToplamSiparisAdedi] = React.useState(
    String(initialData?.toplamSiparisAdedi || "")
  );
  const [terminTarihi, setTerminTarihi] = React.useState<Date | undefined>(
    initialData?.terminTarihi ? parseTurkishDate(initialData.terminTarihi) || undefined : undefined
  );

  const [urun, setUrun] = React.useState(initialData?.urun || "");
  const [grain, setGrain] = React.useState(initialData?.grain || "");
  const [ceketMalzeme, setCeketMalzeme] = React.useState(initialData?.ceketMalzeme || "");
  const [ulke, setUlke] = React.useState(initialData?.ulke || "");
  const [firmaAdi, setFirmaAdi] = React.useState(initialData?.firmaAdi || "");
  const [lak, setLak] = React.useState(initialData?.lak || "");
  const [basinc, setBasinc] = React.useState(initialData?.basinc || "");
  const [hiz, setHiz] = React.useState(initialData?.hiz || "");
  const [kapsulCakmaDerinligi, setKapsulCakmaDerinligi] = React.useState(
    initialData?.kapsulCakmaDerinligi || ""
  );

  const [availableDepartments, setAvailableDepartments] = React.useState<Department[]>([]);
  const [activeDepartments, setActiveDepartments] = React.useState<string[]>(
    initialData?.activeDepartments || []
  );

  React.useEffect(() => {
    if (hat) {
      const depts = departments
        .filter(d => d.hat === hat)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      setAvailableDepartments(depts);
      if (!isEditing) {
        setActiveDepartments(depts.map(d => d.name));
      } else {
        setActiveDepartments(initialData?.activeDepartments || depts.map(d => d.name));
      }
    } else {
      setAvailableDepartments([]);
      setActiveDepartments([]);
    }
  }, [hat, departments, isEditing, initialData]);

  const handleDepartmentToggle = (deptName: string, checked: boolean) => {
    setActiveDepartments(prev =>
      checked ? [...prev, deptName] : prev.filter(name => name !== deptName)
    );
  };

  const handleSubmit = () => {
    const parsedTarget = parseInt(target, 10);
    if (!id_custom.trim() || !hat || !parsedTarget || parsedTarget <= 0) {
      toast({
        title: "Eksik Bilgi",
        description: "Lütfen İş Emri No, Hat ve geçerli bir Üretim Hedefi girin.",
        variant: "destructive",
      });
      return;
    }

    const data: Partial<WorkOrder> = {
      id_custom: id_custom.trim(),
      hat,
      target: parsedTarget,
      description,
      activeDepartments,
      siparisNumarasi: siparisNumarasi.trim() || undefined,
      toplamSiparisAdedi: toplamSiparisAdedi ? parseInt(toplamSiparisAdedi, 10) : undefined,
      markalama: markalama.trim() || undefined,
      uretimBaslamaTarihi: uretimBaslamaTarihi
        ? format(uretimBaslamaTarihi, "d MMMM yyyy", { locale: tr })
        : "",
      uretimBitisTarihi: uretimBitisTarihi
        ? format(uretimBitisTarihi, "d MMMM yyyy", { locale: tr })
        : "",
      terminTarihi: terminTarihi ? format(terminTarihi, "d MMMM yyyy", { locale: tr }) : "",
      urun: urun.trim() || undefined,
      grain: grain.trim() || undefined,
      ceketMalzeme: ceketMalzeme.trim() || undefined,
      ulke: ulke.trim() || undefined,
      firmaAdi: firmaAdi.trim() || undefined,
      lak: lak.trim() || undefined,
      basinc: basinc.trim() || undefined,
      hiz: hiz.trim() || undefined,
      kapsulCakmaDerinligi: kapsulCakmaDerinligi.trim() || undefined,
    };
    onSave(data);
  };

  return (
    <>
      <div className="flex-1 overflow-y-auto px-6 py-3 space-y-5">
        {/* Bölüm 1: Temel Bilgiler */}
        <div className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground border-b pb-1">
            Temel Bilgiler & Tarihler
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="work-order-id">
                İş Emri No <span className="text-red-500">*</span>
              </Label>
              <Input
                id="work-order-id"
                value={id_custom}
                onChange={e => setIdCustom(e.target.value)}
                placeholder="örn: 250001"
                disabled={isEditing}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hat-create">
                Hat <span className="text-red-500">*</span>
              </Label>
              <Select value={hat} onValueChange={setHat} disabled={isEditing}>
                <SelectTrigger id="hat-create">
                  <SelectValue placeholder="Üretim Hattı Seçin" />
                </SelectTrigger>
                <SelectContent>
                  {hats.map(h => (
                    <SelectItem key={h.id} value={h.name}>
                      {h.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="target">
                Üretim Hedefi <span className="text-red-500">*</span>
              </Label>
              <Input
                id="target"
                type="number"
                min={1}
                value={target}
                onChange={e => setTarget(e.target.value)}
                placeholder="örn: 102000"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="siparis-no">Sipariş Numarası</Label>
              <Input
                id="siparis-no"
                value={siparisNumarasi}
                onChange={e => setSiparisNumarasi(e.target.value)}
                placeholder="Müşteri sipariş no"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="siparis-adet">Toplam Sipariş Adedi</Label>
              <Input
                id="siparis-adet"
                type="number"
                value={toplamSiparisAdedi}
                onChange={e => setToplamSiparisAdedi(e.target.value)}
                placeholder="örn: 100000"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="markalama">Markalama</Label>
              <Input
                id="markalama"
                value={markalama}
                onChange={e => setMarkalama(e.target.value)}
                placeholder="Ürün üzerine yazılacak bilgi"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Üretim Başlama Tarihi</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal text-xs",
                      !uretimBaslamaTarihi && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                    {uretimBaslamaTarihi
                      ? format(uretimBaslamaTarihi, "d MMMM yyyy", { locale: tr })
                      : "Tarih seçin"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={uretimBaslamaTarihi}
                    onSelect={setUretimBaslamaTarihi}
                    locale={tr}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-1.5">
              <Label>Üretim Bitiş Tarihi</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal text-xs",
                      !uretimBitisTarihi && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                    {uretimBitisTarihi
                      ? format(uretimBitisTarihi, "d MMMM yyyy", { locale: tr })
                      : "Tarih seçin"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={uretimBitisTarihi}
                    onSelect={setUretimBitisTarihi}
                    locale={tr}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-1.5">
              <Label>Termin Tarihi</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal text-xs",
                      !terminTarihi && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                    {terminTarihi
                      ? format(terminTarihi, "d MMMM yyyy", { locale: tr })
                      : "Tarih seçin"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={terminTarihi}
                    onSelect={setTerminTarihi}
                    locale={tr}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </div>

        {/* Bölüm 2: Ürün & Teknik Özellikler */}
        <div className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground border-b pb-1">
            Ürün & Teknik Özellikler
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="urun">Ürün</Label>
              <Input id="urun" value={urun} onChange={e => setUrun(e.target.value)} placeholder="Ürün adı" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="firma-adi">Firma Adı</Label>
              <Input
                id="firma-adi"
                value={firmaAdi}
                onChange={e => setFirmaAdi(e.target.value)}
                placeholder="Firma Adı"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ulke">Ülke</Label>
              <Input id="ulke" value={ulke} onChange={e => setUlke(e.target.value)} placeholder="Ülke" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="grain">Grain</Label>
              <Input id="grain" value={grain} onChange={e => setGrain(e.target.value)} placeholder="Grain" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ceket-malzeme">Ceket Malzeme</Label>
              <Input
                id="ceket-malzeme"
                value={ceketMalzeme}
                onChange={e => setCeketMalzeme(e.target.value)}
                placeholder="Ceket Malzemesi"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lak">Lak</Label>
              <Input id="lak" value={lak} onChange={e => setLak(e.target.value)} placeholder="Lak" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="basinc">Basınç</Label>
              <Input id="basinc" value={basinc} onChange={e => setBasinc(e.target.value)} placeholder="Basınç" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hiz">Hız</Label>
              <Input id="hiz" value={hiz} onChange={e => setHiz(e.target.value)} placeholder="Hız" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kapsul-cakma-derinligi">Kapsül Çakma Derinliği</Label>
              <Input
                id="kapsul-cakma-derinligi"
                value={kapsulCakmaDerinligi}
                onChange={e => setKapsulCakmaDerinligi(e.target.value)}
                placeholder="Kapsül Çakma Derinliği"
              />
            </div>
          </div>
        </div>

        {/* Bölüm 3: Aktif Bölümler & Notlar */}
        {availableDepartments.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Aktif Bölümler ({activeDepartments.length}/{availableDepartments.length})
              </Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 text-[11px] px-2"
                  onClick={() => setActiveDepartments(availableDepartments.map(d => d.name))}
                >
                  Tümünü Seç
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 text-[11px] px-2"
                  onClick={() => setActiveDepartments([])}
                >
                  Temizle
                </Button>
              </div>
            </div>
            <Card className="p-3">
              <ScrollArea className="max-h-32">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {availableDepartments.map(dept => (
                    <div key={dept.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`dept-${dept.id}`}
                        checked={activeDepartments.includes(dept.name)}
                        onCheckedChange={checked => handleDepartmentToggle(dept.name, !!checked)}
                      />
                      <label
                        htmlFor={`dept-${dept.id}`}
                        className="text-xs font-medium leading-none cursor-pointer"
                      >
                        {dept.name}
                      </label>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </Card>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="description">Ek Açıklamalar</Label>
          <Textarea
            id="description"
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="İş emri ile ilgili ek notlar veya talimatlar..."
          />
        </div>
      </div>

      <DialogFooter className="px-6 py-4 border-t bg-muted/20">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSaving}>
          İptal
        </Button>
        <Button type="button" onClick={handleSubmit} disabled={isSaving}>
          {isSaving && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
          {isEditing ? "Değişiklikleri Kaydet" : "Oluştur"}
        </Button>
      </DialogFooter>
    </>
  );
}
