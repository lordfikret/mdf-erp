"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { HallSurface, MachineShell } from "./hall"
import { calculateProductionEntryTotals } from '@/lib/production-calculations'
import { db } from "@/lib/firebase/config"
import { doc, setDoc } from "firebase/firestore"
import { useStore, type Machine, type User, type Malfunction, type Downtime, type MachineLayout, type FloorElement, type Hat } from "@/lib/store"
import { useSidebar } from "@/components/ui/sidebar"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Factory, AlertTriangle, Timer, Loader2, Zap, TrendingUp, X,
  Gauge, Users as UsersIcon, Activity, Edit3, Move, RotateCw, Settings, Trash2, Plus,
  Search, ChevronLeft, ChevronRight, Forklift, Warehouse, Boxes, Box, Route,
  Info, Layers, EyeOff, Undo2, Grid3X3, Package, DoorOpen, Save
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Tooltip as RTooltip } from "recharts"
import { format, subDays, startOfDay } from 'date-fns'
import { tr } from 'date-fns/locale'

const BULLET_FACTORY_SCOPE = 'bullet_factory';
const GRID_SIZE = 20;
const FactoryScene = dynamic(()=>import('./scene'),{ssr:false,loading:()=> <div className="m-auto text-sm text-white">3D salon hazırlanıyor…</div>})

type FactoryObjectType = 'forklift' | 'box' | 'pallet' | 'warehouse_stock' | 'industrial_shelf' | 'conveyor' | 'security_gate' | 'empty_room';

const FACTORY_OBJECT_CATALOG: Array<{
  type: FactoryObjectType;
  label: string;
  description: string;
  width: number;
  height: number;
  color: string;
  icon: React.ElementType;
}> = [
  { type: 'forklift', label: 'Forklift', description: 'Fabrika içi taşıma aracı', width: 100, height: 70, color: '#f59e0b', icon: Forklift },
  { type: 'pallet', label: 'Palet', description: 'Malzeme palet alanı', width: 110, height: 80, color: '#a16207', icon: Package },
  { type: 'box', label: 'Sandık', description: 'Ürün veya parça sandığı', width: 90, height: 70, color: '#b45309', icon: Box },
  { type: 'warehouse_stock', label: 'Depo Alanı', description: 'Stok ve malzeme bölgesi', width: 300, height: 220, color: '#475569', icon: Warehouse },
  { type: 'industrial_shelf', label: 'Raf Sistemi', description: 'Endüstriyel raf grubu', width: 220, height: 90, color: '#64748b', icon: Boxes },
  { type: 'conveyor', label: 'Konveyör', description: 'Üretim taşıma hattı', width: 260, height: 70, color: '#0284c7', icon: Route },
  { type: 'security_gate', label: 'Geçiş Kapısı', description: 'Kontrollü giriş veya çıkış', width: 120, height: 50, color: '#dc2626', icon: DoorOpen },
  { type: 'empty_room', label: 'Serbest Alan', description: 'Depo, kalite veya hazırlık bölgesi', width: 360, height: 240, color: '#0f766e', icon: Layers },
];

// ═══════════════════════════════════════════
// Machine Detail Side Panel (Slide-in)
// ═══════════════════════════════════════════
// ═══════════════════════════════════════════
// Machine Detail Floating Card (Overlay over machine)
// ═══════════════════════════════════════════
const MachineDetailCard = ({
  machine, layout, userMap, malfunctions, downtimes, onClose, fetchEntries, sizeScale = 1, onColorSelect, canEditLayout
}: {
  machine: Machine; layout?: MachineLayout; userMap: Map<string, User>;
  malfunctions: Malfunction[]; downtimes: Downtime[];
  onClose: () => void; fetchEntries: (n: string, d: number) => Promise<any[]>;
  sizeScale?: number; onColorSelect?: (color?: string) => void; canEditLayout?: boolean;
}) => {
  const [chartData, setChartData] = React.useState<{date:string;üretim:number}[]>([]);
  const [extra,setExtra]=React.useState({scrap:0,bQuality:0,secondary:0,count:0});
  const [failed,setFailed]=React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [totalWeek, setTotalWeek] = React.useState(0);
  const users = (machine.responsibleUserIds || []).map(id => userMap.get(id)).filter(Boolean) as User[];
  const mMalf = malfunctions.filter(m => m.machine === machine.name && m.status === 'Açık');
  const mDown = downtimes.filter(d => d.machine === machine.name && d.status === 'Açık');
  const isActive = machine.status === 'Aktif';
  const hasIssue = mMalf.length > 0 || mDown.length > 0;

  React.useEffect(() => {
    let active=true;
    setLoading(true);
    setFailed(false);
    fetchEntries(machine.name, 7).then(entries => {
      if(!active)return;
      const sums={scrap:0,bQuality:0,secondary:0,count:0};
      const days = new Map<string, number>();
      for (let i = 6; i >= 0; i--) days.set(format(subDays(new Date(), i), 'd MMM', { locale: tr }), 0);
      const cutoff = startOfDay(subDays(new Date(), 6));
      entries.filter(p => p.machine === machine.name && new Date(p.queryTimestamp) >= cutoff).forEach(e => {
        const d = format(new Date(e.queryTimestamp), 'd MMM', { locale: tr });
        if (days.has(d)) {
          const totals=calculateProductionEntryTotals(machine,e);
          sums.count++;
          sums.scrap+=totals.scrap;
          sums.bQuality+=totals.bQuality;
          sums.secondary+=totals.secondaryProduction;
          days.set(d, (days.get(d) || 0) + totals.production);
        }
      });
      const data = Array.from(days.entries()).map(([date, v]) => ({ date, üretim: v }));
      setChartData(data);
      setExtra(sums);
      setTotalWeek(data.reduce((s, d) => s + d.üretim, 0));
      setLoading(false);
    }).catch(()=>{if(active){setFailed(true);setLoading(false)}});
    return ()=>{active=false};
  }, [machine, fetchEntries]);

  if (!layout) return null;

  const value=(n:number)=>loading?'…':failed||!extra.count?'—':n.toLocaleString('tr-TR');

  const layoutColor = layout?.color;

  return (
    <div 
      role="region" aria-label="Makine bilgileri"
      className="absolute right-2 bottom-2 sm:bottom-auto sm:top-3 sm:right-3 bg-slate-900 border border-white/15 rounded-2xl shadow-2xl flex flex-col z-[100] w-[min(380px,calc(100%-1rem))] max-h-[85%] animate-in slide-in-from-right-3 overflow-hidden"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className={cn(
        "p-4 border-b border-white/10 shrink-0",
        hasIssue ? "bg-gradient-to-r from-red-950/50 to-red-900/30" : isActive ? "bg-gradient-to-r from-sky-950/50 to-sky-900/30" : "bg-gradient-to-r from-amber-950/50 to-amber-900/30"
      )}>
        <div className="flex justify-between items-start">
          <div className="space-y-1">
            <Badge className="bg-sky-500/20 text-sky-400 border-sky-500/30 text-[9px] font-black uppercase tracking-wider">{machine.department}</Badge>
            <h2 className="text-md font-black text-white uppercase tracking-tight">{machine.name}</h2>
          </div>
          <Button variant="ghost" size="icon" aria-label="Makine bilgilerini kapat" onClick={onClose} className="size-9 text-slate-200 hover:text-white hover:bg-white/10 rounded-full shrink-0">
            <X className="size-3.5" />
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2">
          <Badge variant={isActive ? 'default' : 'destructive'} className={cn("text-[9px] font-black uppercase px-2 py-0.5", isActive && "bg-emerald-600")}>{machine.status}</Badge>
          {mMalf.length > 0 && <Badge variant="destructive" className="text-[9px] px-2 py-0.5 gap-1"><AlertTriangle className="size-3" />{mMalf.length} Arıza</Badge>}
          {mDown.length > 0 && <Badge className="bg-amber-600 text-[9px] px-2 py-0.5 gap-1"><Timer className="size-3" />{mDown.length} Duruş</Badge>}
        </div>

        {/* Color Selector */}
        {canEditLayout && (
          <div className="flex items-center gap-2 mt-2 pt-2 border-t border-white/5">
            <span className="text-[8px] font-black text-slate-400 uppercase tracking-wider">Renk:</span>
            <div className="flex gap-1.5">
              {[
                { name: 'default', bg: 'bg-slate-800 border-white/20' },
                { name: 'sky', bg: 'bg-sky-500 border-sky-400' },
                { name: 'emerald', bg: 'bg-emerald-500 border-emerald-400' },
                { name: 'red', bg: 'bg-red-500 border-red-400' },
                { name: 'amber', bg: 'bg-amber-500 border-amber-400' },
                { name: 'purple', bg: 'bg-purple-500 border-purple-400' },
              ].map(c => (
                <button
                  key={c.name}
                  type="button"
                  className={cn(
                    "size-4 rounded-full border transition-all hover:scale-110",
                    c.bg,
                    (layoutColor || 'default') === c.name ? "ring-2 ring-white scale-110" : "opacity-60"
                  )}
                  onClick={() => onColorSelect && onColorSelect(c.name === 'default' ? undefined : c.name)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Body - scrollable */}
      <div className="p-4 space-y-4 min-h-0 overflow-y-auto">
        <div className="rounded-xl bg-sky-400/10 border border-sky-300/20 p-3 text-white">
          <div className="text-xs font-semibold text-sky-200">Bugünkü üretim</div>
          <div className="text-3xl font-semibold tabular-nums">{value(chartData[6]?.üretim??0)} <span className="text-sm font-normal text-slate-300">adet</span></div>
        </div>
        {/* Stats */}
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-slate-800/60 rounded-xl border border-white/5 p-2.5 space-y-0.5">
            <div className="flex items-center gap-1 text-slate-400">
              <Gauge className="size-3" />
              <span className="text-xs font-semibold">Saatlik kapasite</span>
            </div>
            <p className="text-md font-black text-white">{machine.hourlyCapacity?.toLocaleString('tr-TR') || '-'}</p>
            <p className="text-[8px] text-slate-500">adet/saat</p>
          </div>
          <div className="bg-slate-800/60 rounded-xl border border-white/5 p-2.5 space-y-0.5">
            <div className="flex items-center gap-1 text-slate-400">
              <TrendingUp className="size-3" />
              <span className="text-xs font-semibold">Son 7 gün</span>
            </div>
            <p className="text-lg font-bold text-white">{value(totalWeek)}</p>
            <p className="text-xs text-slate-400">adet</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 text-xs text-slate-300">
          <span>Hurda (7 gün): <strong className="text-white">{value(extra.scrap)}</strong></span>
          {/paketleme/i.test(machine.name+' '+machine.department)
            ? <span>B kalite: <strong className="text-white">{value(extra.bQuality)}</strong></span>
            : <span>İkincil üretim: <strong className="text-white">{value(extra.secondary)}</strong></span>}
        </div>
        {/* Staff */}
        {users.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1">
              <UsersIcon className="size-3 text-sky-400" />
              <span className="text-[8px] font-black text-slate-400 uppercase tracking-wider">Sorumlu Personel</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {users.map(u => (
                <div key={u.id} className="flex items-center gap-1.5 bg-slate-800/40 rounded-lg px-2 py-1 border border-white/5">
                  <Avatar className="size-5 border border-sky-500/30">
                    <AvatarImage src={u.avatar} />
                    <AvatarFallback className="text-[8px] bg-slate-700 font-bold">{u.fallback}</AvatarFallback>
                  </Avatar>
                  <span className="text-[10px] font-bold text-white">{u.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active Issues */}
        {(mMalf.length > 0 || mDown.length > 0) && (
          <div className="space-y-2">
            {mMalf.map(m => (
              <div key={m.id} className="bg-red-950/40 border border-red-500/20 rounded-lg p-2 text-xs">
                <span className="font-bold text-red-300">Arıza: </span>
                <span className="text-red-200/70">{m.description || 'Detay girilmemiş.'}</span>
              </div>
            ))}
            {mDown.map(d => (
              <div key={d.id} className="bg-amber-950/40 border border-amber-500/20 rounded-lg p-2 text-xs">
                <span className="font-bold text-amber-300">Duruş: </span>
                <span className="text-amber-200/70">{d.description || 'Detay girilmemiş.'}</span>
              </div>
            ))}
          </div>
        )}

        {/* Production Chart */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1">
            <Activity className="size-3 text-sky-400" />
            <span className="text-[8px] font-black text-slate-400 uppercase tracking-wider">Son 7 Gün Grafiği</span>
          </div>
          <div className="bg-slate-800/40 rounded-xl border border-white/5 p-2">
            {loading ? (
              <div className="flex h-[100px] items-center justify-center"><Loader2 className="size-4 animate-spin text-sky-500" /></div>
            ) : failed||!extra.count ? (
              <div className="h-16 flex items-center justify-center text-xs text-slate-300">{failed?'Üretim bilgisi alınamadı.':'Son 7 gün için veri bulunamadı.'}</div>
            ) : (
              <ChartContainer config={{}} className="h-[100px] w-full">
                <BarChart data={chartData} margin={{ top: 5, right: 0, left: -25, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="date" tickLine={false} axisLine={false} fontSize={8} tick={{ fill: '#94a3b8' }} dy={5} />
                  <YAxis tickLine={false} axisLine={false} fontSize={8} tick={{ fill: '#94a3b8' }} />
                  <RTooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} content={<ChartTooltipContent formatter={v => v.toLocaleString('tr-TR')} />} />
                  <Bar dataKey="üretim" fill="hsl(200, 80%, 55%)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ChartContainer>
            )}
          </div>
        </div>
      </div>

    </div>
  );
};

// ═══════════════════════════════════════════
// Black Square Isometric 3D Machine Block
// ═══════════════════════════════════════════
const IsoMachine = ({
  machine, isSelected, onClick, hasMalfunction, hasDowntime, users, editMode, layout, onDragStart, onRotate, sizeScale = 1, avatarScale = 1
}: {
  machine: Machine; isSelected: boolean; onClick: () => void;
  hasMalfunction: boolean; hasDowntime: boolean; users: User[];
  editMode: boolean; layout?: MachineLayout;
  onDragStart?: (e: React.MouseEvent, machineId: string) => void;
  onRotate?: (machineId: string) => void;
  sizeScale?: number;
  avatarScale?: number;
}) => {
  const isActive = machine.status === 'Aktif';

  // Solid Black / Dark Charcoal 3D square styling with color variants
  const get3DColors = (colorName?: string, isSelected?: boolean) => {
    switch (colorName) {
      case 'sky': return { top: '#0284c7', left: '#0369a1', right: '#0ea5e9' };
      case 'emerald': return { top: '#059669', left: '#047857', right: '#10b981' };
      case 'red': return { top: '#dc2626', left: '#b91c1c', right: '#ef4444' };
      case 'amber': return { top: '#d97706', left: '#b45309', right: '#f59e0b' };
      case 'purple': return { top: '#7c3aed', left: '#6d28d9', right: '#8b5cf6' };
      default: return {
        top: isSelected ? '#1e293b' : '#111827',
        left: '#030712',
        right: '#0b0f19'
      };
    }
  };

  const colors = get3DColors(layout?.color, isSelected);
  const accent = isSelected ? '#0284c7' : layout?.color ? colors.top : '#216579';

  const rotationAngle = layout?.rotation || 0;

  const style: React.CSSProperties = layout ? {
    position: 'absolute',
    left: `${layout.x}px`,
    top: `${layout.y}px`,
  } : {
    position: 'relative'
  };
  const signal = hasMalfunction ? '#ef4444' : hasDowntime ? '#fbbf24' : isActive ? '#22d895' : '#94a3b8';

  return (
    <div
      className={cn(
        "flex flex-col items-center transition-all select-none",
        isSelected ? "z-30 scale-105" : "z-[6] hover:scale-105 hover:z-10",
        editMode ? "cursor-move" : "cursor-pointer"
      )}
      style={{
        ...style,
        padding: `${10 * sizeScale}px`
      }}
      onMouseDown={(e) => {
        if (editMode && onDragStart) {
          onDragStart(e, machine.id);
        }
      }}
      onClick={(e) => {
        if (editMode) return;
        e.stopPropagation();
        onClick();
      }}
    >
      {/* 3D Isometric Viewport */}
      <div 
        className="relative flex items-center justify-center"
        style={{
          width: `${120 * sizeScale}px`,
          height: `${120 * sizeScale}px`,
        }}
      >
        <MachineShell rotation={rotationAngle} accent={accent} signal={signal} selected={isSelected} />
        {/* User Avatars Overlay with customization scaling */}
        {users.length > 0 && (
          <div className="absolute top-1 right-2 flex -space-x-1 z-30">
            {users.slice(0, 3).map(u => (
              <Avatar 
                key={u.id} 
                className="border border-slate-900 shadow-md"
                style={{
                  width: `${12 * avatarScale}px`,
                  height: `${12 * avatarScale}px`,
                }}
              >
                <AvatarImage src={u.avatar} />
                <AvatarFallback className="bg-slate-800 text-white font-black" style={{ fontSize: `${4 * avatarScale}px` }}>{u.fallback}</AvatarFallback>
              </Avatar>
            ))}
          </div>
        )}
      </div>

      {/* Title & Info */}
      <div className="mt-1 flex flex-col items-center gap-0.5 w-full text-center">
        <span 
          className={cn(
            "font-black tracking-wide uppercase px-2 py-0.5 rounded border shadow-sm text-center break-words line-clamp-2 h-auto",
            isSelected ? "bg-sky-500 text-white border-sky-400" : "bg-slate-900/90 text-slate-100 border-white/10"
          )}
          style={{
            fontSize: `${10 * sizeScale}px`,
            maxWidth: `${120 * sizeScale}px`
          }}
        >
          {machine.name}
        </span>
        <span 
          className="text-slate-800 font-semibold bg-white/80 px-1.5 py-0.5 rounded mt-0.5"
          style={{
            fontSize: `${9 * sizeScale}px`
          }}
        >
          {machine.hourlyCapacity ? `${machine.hourlyCapacity.toLocaleString()} / sa` : '-'}
        </span>
      </div>

      {/* Drag & Rotate overlay for editing */}
      {editMode && (
        <div className="absolute top-0 right-0 flex gap-1.5 z-40">
          <Button
            size="icon"
            variant="ghost"
            className="rounded bg-sky-600 text-white hover:bg-sky-700 shadow border border-sky-400"
            style={{
              width: `${24 * sizeScale}px`,
              height: `${24 * sizeScale}px`,
            }}
            onClick={(e) => { e.stopPropagation(); if (onRotate) onRotate(machine.id); }}
          >
            <RotateCw style={{ width: `${12 * sizeScale}px`, height: `${12 * sizeScale}px` }} />
          </Button>
          <div 
            className="bg-sky-500 font-black px-1.5 rounded flex items-center gap-0.5 text-white shadow border border-sky-400"
            style={{
              fontSize: `${8 * sizeScale}px`,
              height: `${24 * sizeScale}px`,
            }}
          >
            <Move style={{ width: `${10 * sizeScale}px`, height: `${10 * sizeScale}px` }} />
          </div>
        </div>
      )}
    </div>
  );
};

// ═══════════════════════════════════════════
// Factory floor objects (forklift, pallet, warehouse, etc.)
// ═══════════════════════════════════════════
const FactoryFloorObject = ({
  element, editMode, isSelected, onSelect, onDragStart, onResizeStart, onRotate, onDelete
}: {
  element: FloorElement;
  editMode: boolean;
  isSelected: boolean;
  onSelect: () => void;
  onDragStart: (event: React.MouseEvent, elementId: string) => void;
  onResizeStart: (event: React.MouseEvent, elementId: string) => void;
  onRotate: (elementId: string) => void;
  onDelete: (elementId: string) => void;
}) => {
  const catalogItem = FACTORY_OBJECT_CATALOG.find(item => item.type === element.type);
  if (!catalogItem) return null;
  const Icon = catalogItem.icon;
  const surface = {
    industrial_shelf: 'repeating-linear-gradient(90deg,#334b62 0 5px,transparent 5px 48px),repeating-linear-gradient(0deg,#d57926 0 5px,#445565 5px 8px,#be9764 8px 26px,#8a673f 26px 30px)',
    conveyor: 'linear-gradient(0deg,#394a54 0 10%,transparent 10% 90%,#394a54 90%),repeating-linear-gradient(90deg,#42515c,#edf3f6 5px,#7e909e 10px,#27353e 12px)',
    pallet: 'repeating-linear-gradient(90deg,#a1713d,#ecc795 3px,#c89865 14px,#65492d 15px,#46301e 18px)',
    box: 'linear-gradient(90deg,transparent 45%,#e0c290 45% 55%,transparent 55%),linear-gradient(32deg,#ab7540,#e6bf8c)',
    warehouse_stock: 'repeating-linear-gradient(90deg,transparent 0 36px,#6b5843 36px 39px),repeating-linear-gradient(0deg,#93663d,#e2b984 4px,#c69a66 28px,#62513d 30px)',
    empty_room: 'linear-gradient(#f3f5f550,#e1eaec50)',
    security_gate: 'repeating-linear-gradient(135deg,#3b4751 0 10px,#f4c656 10px 20px)',
    forklift: 'linear-gradient(90deg,#282f35 0 12%,#f0a71d 12% 36%,#394852 36% 75%,#f0a71d 75% 88%,#282f35 88%)',
  }[catalogItem.type];

  return (
    <div
      className={cn(
        "absolute group select-none rounded-sm border-2 shadow-[3px_6px_0_#44525d,7px_12px_12px_#19263059] transition-[box-shadow,border-color]",
        editMode ? "cursor-move border-dashed" : "cursor-pointer",
        isSelected ? "border-sky-500 ring-4 ring-sky-500/20 z-30" : "border-white/80 z-[5]"
      )}
      style={{
        left: element.x,
        top: element.y,
        width: element.width,
        height: element.height,
        transform: `rotate(${element.rotation || 0}deg)`,
        transformOrigin: 'center',
        backgroundImage: surface,
        borderColor: element.color,
        opacity: element.opacity ?? 1,
      }}
      onMouseDown={(event) => editMode && onDragStart(event, element.id)}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
    >
      <div className="relative flex h-full w-full items-center justify-center p-1 text-center">
        <span className="flex max-w-full items-center gap-1 rounded-sm bg-slate-900/90 px-1.5 py-1 text-[10px] font-bold text-white shadow">
          <Icon className="size-3 shrink-0" />
          <span className="truncate">
          {element.text || catalogItem.label}
          </span>
        </span>
      </div>

      {editMode && (
        <>
          <div className="factory-element-control absolute -top-3 -right-3 z-20 flex gap-1">
            <Button size="icon" type="button" className="size-6 bg-sky-600 text-white hover:bg-sky-700" onClick={(event) => { event.stopPropagation(); onRotate(element.id); }} aria-label="Öğeyi döndür">
              <RotateCw className="size-3" />
            </Button>
            <Button size="icon" type="button" className="size-6 bg-red-600 text-white hover:bg-red-700" onClick={(event) => { event.stopPropagation(); onDelete(element.id); }} aria-label="Öğeyi kaldır">
              <Trash2 className="size-3" />
            </Button>
          </div>
          <div
            className="factory-element-control absolute -bottom-2 -right-2 z-20 size-5 cursor-se-resize rounded-md border-2 border-white bg-sky-600 shadow"
            onMouseDown={(event) => onResizeStart(event, element.id)}
            title="Boyutlandır"
          />
        </>
      )}
    </div>
  );
};

// ═══════════════════════════════════════════
// Stats Bar
// ═══════════════════════════════════════════
const StatsBar = ({ machines, malfunctions, downtimes }: {
  machines: Machine[]; malfunctions: Malfunction[]; downtimes: Downtime[];
}) => {
  const stats = [
    { l: 'Toplam', v: machines.length, icon: Factory, c: 'text-white' },
    { l: 'Üretimde', v: machines.filter(m => m.status === 'Aktif').length, icon: Zap, c: 'text-emerald-400' },
    { l: 'Arıza', v: malfunctions.filter(m => m.status === 'Açık').length, icon: AlertTriangle, c: 'text-red-400' },
    { l: 'Duruş', v: downtimes.filter(d => d.status === 'Açık').length, icon: Timer, c: 'text-amber-400' },
  ];
  return (
    <div className="flex gap-2">
      {stats.map(s => (
        <div key={s.l} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 backdrop-blur-md">
          <s.icon className={cn("size-3.5", s.c)} />
          <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">{s.l}</span>
          <span className={cn("text-sm font-black", s.c)}>{s.v}</span>
        </div>
      ))}
    </div>
  );
};

// ═══════════════════════════════════════════
// MAIN PAGE
// ═══════════════════════════════════════════
export default function FisekFabrikasiPage() {
  const {
    machines, malfunctions, downtimes,
    departments, hats, categories, users, dataLoaded, machineLayouts, floorElements,
    fetchMachines, fetchWorkOrders, fetchMachineLayouts, fetchFloorElements,
    fetchMalfunctions, fetchDowntimes, fetchDepartments, fetchHats, fetchCategories, fetchUsers,
    fetchProductionEntriesForMachine, updateMachineLayout, updateFloorElement,
    hasPermission, addMachine,
    addFloorElement, deleteFloorElement
  } = useStore();

  const { setOpen: setSidebarOpen } = useSidebar();
  const { toast } = useToast();

  const [selectedMachine, setSelectedMachine] = React.useState<Machine | null>(null);
  const [editMode, setEditMode] = React.useState(false);
  const [showSettingsDialog, setShowSettingsDialog] = React.useState(false);
  const [isAddMachineOpen, setIsAddMachineOpen] = React.useState(false);
  const [machineToRemove, setMachineToRemove] = React.useState<{ id: string; name: string } | null>(null);
  const [selectedFloorElementId, setSelectedFloorElementId] = React.useState<string | null>(null);
  const [showInfoPanel, setShowInfoPanel] = React.useState(false);
  const [zoom,setZoom] = React.useState(0.8);
  const [mode,setMode]=React.useState<'walk'|'iso'|'plan'>('walk');
  const [focus,setFocus]=React.useState<{id:string}|null>(null);
  const [onlyPlaced,setOnlyPlaced]=React.useState(false);
  const showPlan=editMode||mode==='plan';
  const viewport = React.useRef<HTMLElement>(null);
  const [snapToGrid, setSnapToGrid] = React.useState(true);

  // Machine List Search & Collapsing
  const [searchQuery, setSearchQuery] = React.useState("");
  const [isMachineListCollapsed, setIsMachineListCollapsed] = React.useState(true);

  // Add Machine Form State
  const [newMachineName, setNewMachineName] = React.useState("");
  const [newMachineDept, setNewMachineDept] = React.useState("");
  const [newMachineCapacity, setNewMachineCapacity] = React.useState("");

  // Layout limits and sizing configs (Saved locally in localStorage)
  const [canvasWidth, setCanvasWidth] = React.useState(4000);
  const [canvasHeight, setCanvasHeight] = React.useState(2000);
  const [machineSizeScale, setMachineSizeScale] = React.useState(1.0);
  const [avatarSizeScale, setAvatarSizeScale] = React.useState(1.4);

  // Local state for dragging machines and hats
  const [localLayouts, setLocalLayouts] = React.useState<Record<string, MachineLayout>>({});
  const [localFactoryElements, setLocalFactoryElements] = React.useState<Record<string, FloorElement>>({});
  const [deletedFactoryElementIds, setDeletedFactoryElementIds] = React.useState<Set<string>>(new Set());
  const containerRef = React.useRef<HTMLDivElement>(null);
  const editSnapshotRef = React.useRef<{
    layouts: Record<string, MachineLayout>;
    hats: Record<string, { x: number; y: number; w: number; h: number; name: string }>;
    elements: Record<string, FloorElement>;
  } | null>(null);
  
  // Drag-and-drop state trackers
  const [draggedMachineId, setDraggedMachineId] = React.useState<string | null>(null);
  const [draggedHatName, setDraggedHatName] = React.useState<string | null>(null);
  const [resizingHatName, setResizingHatName] = React.useState<string | null>(null);
  const [draggedFloorElementId, setDraggedFloorElementId] = React.useState<string | null>(null);
  const [resizingFloorElementId, setResizingFloorElementId] = React.useState<string | null>(null);
  
  const dragStartOffset = React.useRef({ x: 0, y: 0 });
  const startDimensions = React.useRef({ width: 0, height: 0, x: 0, y: 0 });

  const userMap = React.useMemo(() => new Map(users.map(u => [u.id, u])), [users]);

  // Sync layout settings from Firestore (floorElements)
  React.useEffect(() => {
    const settingsDoc = floorElements.find(fe => fe.id === 'canvas_settings');
    if (settingsDoc) {
      if (settingsDoc.width) setCanvasWidth(settingsDoc.width);
      if (settingsDoc.height) setCanvasHeight(settingsDoc.height);
      if ((settingsDoc as any).machineScale) setMachineSizeScale((settingsDoc as any).machineScale);
      if ((settingsDoc as any).avatarScale) setAvatarSizeScale((settingsDoc as any).avatarScale);
    }
  }, [floorElements]);

  // Collapse sidebar on mount
  React.useEffect(() => {
    setSidebarOpen(false);
  }, [setSidebarOpen]);

  // Check if current user has layout editing authorization
  const canEditLayout = React.useMemo(() => {
    return hasPermission('manage_categories') || hasPermission('manage_hats');
  }, [hasPermission]);

  // Exclude Kapsül Montaj
  const filteredMachines = React.useMemo(() => {
    const exHats = hats.filter(h => categories.find(c => c.name === h.category)?.name === 'Kapsül Montaj').map(h => h.name);
    const exDepts = departments.filter(d => exHats.includes(d.hat)).map(d => d.name);
    return machines.filter(m => !exDepts.includes(m.department));
  }, [machines, departments, hats, categories]);

  // Local state for hats layout dimensions
  const [localHats, setLocalHats] = React.useState<Record<string, { x: number; y: number; w: number; h: number; name: string }>>({});

  // Fetch data
  React.useEffect(() => {
    fetchMachines();
    fetchWorkOrders(); 
    fetchMalfunctions(); 
    fetchDowntimes();
    fetchMachineLayouts();
    fetchFloorElements();
    fetchDepartments();
    fetchHats();
    fetchCategories();
    fetchUsers();
  }, [fetchMachines, fetchWorkOrders, fetchMalfunctions, fetchDowntimes, fetchMachineLayouts, fetchFloorElements, fetchDepartments, fetchHats, fetchCategories, fetchUsers]);

  // Sync machine layouts
  React.useEffect(() => {
    if (editMode) return;
    const layoutsObj: Record<string, MachineLayout> = {};
    let offset = 0;
    filteredMachines.forEach((machine) => {
      const dbLayout = machineLayouts.find(l => l.id === machine.id);
      if (dbLayout) {
        layoutsObj[machine.id] = { ...dbLayout, visible: dbLayout.visible !== false };
      } else {
        layoutsObj[machine.id] = {
          id: machine.id,
          x: 150 + (offset % 6) * 150,
          y: 200 + Math.floor(offset / 6) * 160,
          rotation: 0,
          visible: true,
        };
        offset++;
      }
    });
    setLocalLayouts(layoutsObj);
  }, [machineLayouts, filteredMachines, editMode]);

  // Sync floor elements/hat frames
  React.useEffect(() => {
    if (editMode) return;
    const hatsObj: Record<string, { x: number; y: number; w: number; h: number; name: string }> = {};
    hats.forEach((h, index) => {
      const savedElement = floorElements.find(fe => fe.targetId === h.id);
      if (savedElement) {
        hatsObj[h.id] = {
          x: savedElement.x,
          y: savedElement.y,
          w: savedElement.width,
          h: savedElement.height,
          name: h.name
        };
      } else {
        hatsObj[h.id] = {
          x: 50 + (index * 850) % 1700,
          y: index > 1 ? 460 : 40,
          w: index > 1 ? 1700 : 800,
          h: index > 1 ? 500 : 400,
          name: h.name
        };
      }
    });
    setLocalHats(hatsObj);
  }, [hats, floorElements, editMode]);

  React.useEffect(() => {
    if (editMode) return;
    const objects = floorElements
      .filter(element => element.scope === BULLET_FACTORY_SCOPE)
      .reduce<Record<string, FloorElement>>((result, element) => {
        result[element.id] = element;
        return result;
      }, {});
    setLocalFactoryElements(objects);
    setDeletedFactoryElementIds(new Set());
  }, [floorElements, editMode]);

  const cloneLayouts = (value: Record<string, MachineLayout>) => Object.fromEntries(
    Object.entries(value).map(([key, layout]) => [key, { ...layout }])
  );
  const cloneHats = (value: Record<string, { x: number; y: number; w: number; h: number; name: string }>) => Object.fromEntries(
    Object.entries(value).map(([key, area]) => [key, { ...area }])
  );
  const cloneElements = (value: Record<string, FloorElement>) => Object.fromEntries(
    Object.entries(value).map(([key, element]) => [key, { ...element }])
  );

  const startEditing = () => {
    editSnapshotRef.current = {
      layouts: cloneLayouts(localLayouts),
      hats: cloneHats(localHats),
      elements: cloneElements(localFactoryElements),
    };
    setDeletedFactoryElementIds(new Set());
    setSelectedMachine(null);
    setEditMode(true);
  };

  const cancelEditing = () => {
    const snapshot = editSnapshotRef.current;
    if (snapshot) {
      setLocalLayouts(cloneLayouts(snapshot.layouts));
      setLocalHats(cloneHats(snapshot.hats));
      setLocalFactoryElements(cloneElements(snapshot.elements));
    }
    setDeletedFactoryElementIds(new Set());
    setSelectedFloorElementId(null);
    editSnapshotRef.current = null;
    setEditMode(false);
  };

  const handleAddFactoryObject = (item: typeof FACTORY_OBJECT_CATALOG[number]) => {
    if (!canEditLayout || !editMode) return;
    const id = `bullet_factory_${item.type}_${Date.now()}`;
    const view=viewport.current;
    const center=(start:number,length:number,size:number,limit:number)=>Math.max(0,Math.min(limit-size,Math.round((start+(length-size)/2)/GRID_SIZE)*GRID_SIZE));
    const element: FloorElement = {
      id,
      type: item.type,
      x: center(view?.scrollLeft??0,view?.clientWidth??600,item.width,canvasWidth),
      y: center(view?.scrollTop??0,view?.clientHeight??480,item.height,canvasHeight),
      width: item.width,
      height: item.height,
      rotation: 0,
      color: item.color,
      text: item.label,
      opacity: 1,
      scope: BULLET_FACTORY_SCOPE,
    };
    setLocalFactoryElements(previous => ({ ...previous, [id]: element }));
    setSelectedFloorElementId(id);
    if(window.innerWidth<768)setIsMachineListCollapsed(true);
    setShowInfoPanel(true);
    toast({ title: `${item.label} eklendi`, description: "Öğeyi sürükleyip boyutlandırabilirsiniz. Kalıcı olması için düzeni kaydedin." });
  };

  // Add a new machine to the system
  const handleCreateMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMachineName || !newMachineDept) {
      toast({ title: "Hata", description: "Lütfen ad ve departman alanlarını doldurun.", variant: "destructive" });
      return;
    }
    try {
      await addMachine({
        name: newMachineName,
        department: newMachineDept,
        metricDefinitions: [
          { name: 'Üretilen Adet', type: 'number', role: 'primary', required: true, unitMultiplier: 1 }
        ],
        hourlyCapacity: newMachineCapacity ? parseInt(newMachineCapacity, 10) : undefined,
        sortOrder: machines.length + 1
      });
      setIsAddMachineOpen(false);
      setNewMachineName("");
      setNewMachineDept("");
      setNewMachineCapacity("");
      toast({ title: "Başarılı", description: "Yeni makine başarıyla eklendi." });
    } catch (err) {
      toast({ title: "Hata", description: "Makine eklenemedi.", variant: "destructive" });
    }
  };

  // Remove only from this floor plan. The machine master record is never deleted here.
  const handleRemoveMachine = async (machineId: string, name: string) => {
    setMachineToRemove({ id: machineId, name });
  };

  // Save configs to Firestore
  const handleSaveConfigs = async () => {
    if (!canEditLayout) {
      toast({ title: "Yetkiniz yok", description: "Fabrika görünüm ayarlarını değiştirme yetkiniz bulunmuyor.", variant: "destructive" });
      return;
    }
    try {
      const dbDocRef = doc(db, "floorElements", "canvas_settings");
      await setDoc(dbDocRef, {
        width: canvasWidth,
        height: canvasHeight,
        machineScale: machineSizeScale,
        avatarScale: avatarSizeScale,
        type: 'industrial_shelf', // fallback standard field
        x: 0,
        y: 0,
        rotation: 0,
        color: '',
        opacity: 0
      });

      setShowSettingsDialog(false);
      toast({
        title: "Ayarlar Kaydedildi",
        description: "Panel ayarları tüm kullanıcılar için güncellendi.",
      });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Hata",
        description: "Ayarlar kaydedilemedi.",
      });
    }
  };

  // Save layout configurations
  const handleSaveLayout = async () => {
    try {
      // 1. Save machine coordinates
      const layoutsArray = Object.values(localLayouts);
      await updateMachineLayout(layoutsArray);

      // 2. Save floor elements/zone sizes & names to Firestore
      for (const [hatId, value] of Object.entries(localHats)) {
        const savedElement = floorElements.find(fe => fe.targetId === hatId);
        if (savedElement) {
          await updateFloorElement(savedElement.id, {
            x: value.x,
            y: value.y,
            width: value.w,
            height: value.h,
            text: value.name
          });
        } else {
          // Create a new FloorElement for this Hat zone so its layout is saved permanently
          await addFloorElement({
            type: 'empty_room',
            x: value.x,
            y: value.y,
            width: value.w,
            height: value.h,
            rotation: 0,
            color: '#b0bec5',
            opacity: 0.3,
            text: value.name,
            targetId: hatId
          });
        }
      }

      // 3. Save visual factory objects independently from machine master data.
      await Promise.all(Object.values(localFactoryElements).map(async element => {
        const { id, ...elementData } = element;
        await setDoc(doc(db, 'floorElements', id), elementData, { merge: true });
      }));
      await Promise.all(Array.from(deletedFactoryElementIds).map(id => deleteFloorElement(id)));

      editSnapshotRef.current = null;
      setDeletedFactoryElementIds(new Set());
      setSelectedFloorElementId(null);
      setEditMode(false);
      toast({
        title: "Başarılı",
        description: "Makine konumları, fabrika alanları ve yerleşim öğeleri kaydedildi.",
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Hata",
        description: "Düzen kaydedilemedi.",
      });
    }
  };

  // Drag & Resize Handlers
  const handleDragStart = (e: React.MouseEvent, machineId: string) => {
    e.preventDefault();
    if (!editMode) return;
    setDraggedMachineId(machineId);

    const layout = localLayouts[machineId];
    if (layout && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      dragStartOffset.current = {
        x: e.clientX - rect.left - layout.x,
        y: e.clientY - rect.top - layout.y,
      };
    }
  };

  const handleHatDragStart = (e: React.MouseEvent, hatId: string) => {
    if (!editMode) return;
    if ((e.target as HTMLElement).closest('.resize-handle') || (e.target as HTMLElement).closest('.delete-btn') || (e.target as HTMLElement).tagName === 'INPUT') return;
    e.preventDefault();
    setDraggedHatName(hatId);

    const hat = localHats[hatId];
    if (hat && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      dragStartOffset.current = {
        x: e.clientX - rect.left - hat.x,
        y: e.clientY - rect.top - hat.y,
      };
    }
  };

  const handleHatResizeStart = (e: React.MouseEvent, hatId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!editMode) return;
    setResizingHatName(hatId);

    const hat = localHats[hatId];
    if (hat) {
      startDimensions.current = {
        width: hat.w,
        height: hat.h,
        x: e.clientX,
        y: e.clientY
      };
    }
  };

  const handleFactoryElementDragStart = (event: React.MouseEvent, elementId: string) => {
    if (!editMode || (event.target as HTMLElement).closest('.factory-element-control')) return;
    event.preventDefault();
    event.stopPropagation();
    const element = localFactoryElements[elementId];
    if (!element || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    dragStartOffset.current = {
      x: event.clientX - rect.left - element.x,
      y: event.clientY - rect.top - element.y,
    };
    setSelectedFloorElementId(elementId);
    setDraggedFloorElementId(elementId);
  };

  const handleFactoryElementResizeStart = (event: React.MouseEvent, elementId: string) => {
    if (!editMode) return;
    event.preventDefault();
    event.stopPropagation();
    const element = localFactoryElements[elementId];
    if (!element) return;
    startDimensions.current = {
      width: element.width,
      height: element.height,
      x: event.clientX,
      y: event.clientY,
    };
    setSelectedFloorElementId(elementId);
    setResizingFloorElementId(elementId);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();

    if (draggedMachineId && editMode) {
      const rawX = e.clientX - rect.left - dragStartOffset.current.x;
      const rawY = e.clientY - rect.top - dragStartOffset.current.y;
      const newX = snapToGrid ? Math.round(rawX / GRID_SIZE) * GRID_SIZE : rawX;
      const newY = snapToGrid ? Math.round(rawY / GRID_SIZE) * GRID_SIZE : rawY;
      setLocalLayouts(prev => ({
        ...prev,
        [draggedMachineId]: {
          ...prev[draggedMachineId],
          x: Math.max(10, Math.min(newX, canvasWidth - 100)),
          y: Math.max(10, Math.min(newY, canvasHeight - 100)),
        }
      }));
    }

    if (draggedHatName && editMode) {
      const rawX = e.clientX - rect.left - dragStartOffset.current.x;
      const rawY = e.clientY - rect.top - dragStartOffset.current.y;
      const newX = snapToGrid ? Math.round(rawX / GRID_SIZE) * GRID_SIZE : rawX;
      const newY = snapToGrid ? Math.round(rawY / GRID_SIZE) * GRID_SIZE : rawY;
      setLocalHats(prev => ({
        ...prev,
        [draggedHatName]: {
          ...prev[draggedHatName],
          x: Math.max(0, Math.min(newX, canvasWidth - prev[draggedHatName].w)),
          y: Math.max(0, Math.min(newY, canvasHeight - prev[draggedHatName].h)),
        }
      }));
    }

    if (resizingHatName && editMode) {
      const deltaX = e.clientX - startDimensions.current.x;
      const deltaY = e.clientY - startDimensions.current.y;
      setLocalHats(prev => ({
        ...prev,
        [resizingHatName]: {
          ...prev[resizingHatName],
          w: Math.max(200, Math.min(startDimensions.current.width + deltaX, canvasWidth - 100)),
          h: Math.max(150, Math.min(startDimensions.current.height + deltaY, canvasHeight - 100)),
        }
      }));
    }

    if (draggedFloorElementId && editMode) {
      const element = localFactoryElements[draggedFloorElementId];
      if (element) {
        const rawX = e.clientX - rect.left - dragStartOffset.current.x;
        const rawY = e.clientY - rect.top - dragStartOffset.current.y;
        const newX = snapToGrid ? Math.round(rawX / GRID_SIZE) * GRID_SIZE : rawX;
        const newY = snapToGrid ? Math.round(rawY / GRID_SIZE) * GRID_SIZE : rawY;
        setLocalFactoryElements(previous => ({
          ...previous,
          [draggedFloorElementId]: {
            ...previous[draggedFloorElementId],
            x: Math.max(0, Math.min(newX, canvasWidth - element.width)),
            y: Math.max(0, Math.min(newY, canvasHeight - element.height)),
          }
        }));
      }
    }

    if (resizingFloorElementId && editMode) {
      const deltaX = e.clientX - startDimensions.current.x;
      const deltaY = e.clientY - startDimensions.current.y;
      const rawWidth = Math.max(60, startDimensions.current.width + deltaX);
      const rawHeight = Math.max(45, startDimensions.current.height + deltaY);
      setLocalFactoryElements(previous => ({
        ...previous,
        [resizingFloorElementId]: {
          ...previous[resizingFloorElementId],
          width: snapToGrid ? Math.round(rawWidth / GRID_SIZE) * GRID_SIZE : rawWidth,
          height: snapToGrid ? Math.round(rawHeight / GRID_SIZE) * GRID_SIZE : rawHeight,
        }
      }));
    }
  };

  const handleMouseUp = () => {
    setDraggedMachineId(null);
    setDraggedHatName(null);
    setResizingHatName(null);
    setDraggedFloorElementId(null);
    setResizingFloorElementId(null);
  };

  const handleRotateMachine = (machineId: string) => {
    setLocalLayouts(prev => {
      const current = prev[machineId];
      if (!current) return prev;
      const nextRotation = ((current.rotation || 0) + 90) % 360;
      return {
        ...prev,
        [machineId]: { ...current, rotation: nextRotation }
      };
    });
  };

  const handleRotateFactoryElement = (elementId: string) => {
    setLocalFactoryElements(previous => ({
      ...previous,
      [elementId]: {
        ...previous[elementId],
        rotation: ((previous[elementId]?.rotation || 0) + 90) % 360,
      }
    }));
  };

  const handleDeleteFactoryElement = (elementId: string) => {
    if (floorElements.some(element => element.id === elementId)) {
      setDeletedFactoryElementIds(previous => new Set(previous).add(elementId));
    }
    setLocalFactoryElements(previous => {
      const next = { ...previous };
      delete next[elementId];
      return next;
    });
    setSelectedFloorElementId(current => current === elementId ? null : current);
  };

  const malfMap = React.useMemo(() => {
    const m = new Set<string>(); malfunctions.filter(x => x.status === 'Açık').forEach(x => m.add(x.machine)); return m;
  }, [malfunctions]);
  const downMap = React.useMemo(() => {
    const m = new Set<string>(); downtimes.filter(x => x.status === 'Açık').forEach(x => m.add(x.machine)); return m;
  }, [downtimes]);
  const selectedFactoryElement = selectedFloorElementId ? localFactoryElements[selectedFloorElementId] : undefined;
  const placedMachineCount = filteredMachines.filter(machine => !!localLayouts[machine.id] && localLayouts[machine.id].visible !== false).length;

  const loaded = dataLoaded.machines
    && dataLoaded.departments
    && dataLoaded.hats
    && dataLoaded.categories
    && dataLoaded.users;

  const changeZoom = (value: number | 'fit') => {
    const view = viewport.current;
    if (!view) return;
    const current = zoom;
    const next = value === 'fit'
      ? Math.min(view.clientWidth/canvasWidth, view.clientHeight/canvasHeight, 1)
      : Math.min(1.6, Math.max(.1, value));
    const x = (view.scrollLeft + view.clientWidth/2)/current;
    const y = (view.scrollTop + view.clientHeight/2)/current;
    setZoom(next);
    requestAnimationFrame(() => view.scrollTo(value === 'fit' ? 0 : x*next-view.clientWidth/2, value === 'fit' ? 0 : y*next-view.clientHeight/2));
  };
  if (!loaded) return (
    <div className="flex h-screen w-full items-center justify-center bg-[#1a2332]">
      <Loader2 className="h-10 w-10 animate-spin text-sky-400" />
    </div>
  );

  return (
    <div className="relative flex h-[calc(100vh-80px)] w-full flex-col overflow-hidden rounded-xl border border-white/5 shadow-2xl bg-[#1a2332]">

      {/* ── HEADER ── */}
      <header className="flex flex-wrap gap-2 items-center justify-between px-3 sm:px-5 py-3 shrink-0 z-30 bg-slate-900 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/20">
            <Factory className="size-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-black tracking-tight text-white uppercase leading-none">Fişek Fabrikası</h2>
            <p className="text-[9px] text-sky-300/70 font-bold tracking-[0.12em] uppercase mt-0.5">Fabrika görünümü</p>
          </div>
        </div>

        <div className="hidden lg:block">
          <StatsBar machines={filteredMachines} malfunctions={malfunctions} downtimes={downtimes} />
        </div>

        <div className="flex max-w-full items-center gap-2 overflow-x-auto">
          <Button size="sm" variant="ghost" onClick={() => setShowInfoPanel(value => !value)} className="h-8 text-slate-300 hover:bg-white/10 hover:text-white text-xs font-bold gap-1 px-3">
            <Info className="size-3.5" /> Bilgi
          </Button>

          {canEditLayout && <Button
              size="sm"
              variant="outline"
              onClick={() => setShowSettingsDialog(true)}
              className="h-8 border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold gap-1 px-3"
            >
              <Settings className="size-3.5" /> Ayarlar
            </Button>}

          {canEditLayout && (
            editMode ? (
              <>
                <Button size="sm" variant={snapToGrid ? "default" : "outline"} onClick={() => setSnapToGrid(value => !value)} className={cn("h-8 text-xs font-bold gap-1 px-3", snapToGrid ? "bg-sky-600 hover:bg-sky-700" : "border-white/10 bg-white/5 text-slate-300")}>
                  <Grid3X3 className="size-3.5" /> Izgara
                </Button>
                <Button size="sm" variant="outline" onClick={() => { const areaItem = FACTORY_OBJECT_CATALOG.find(item => item.type === 'empty_room'); if (areaItem) handleAddFactoryObject(areaItem); }} className="h-8 border-sky-500/30 bg-sky-500/10 text-sky-400 hover:bg-sky-500/20 text-xs font-bold gap-1 px-3">
                  <Plus className="size-3.5" /> Serbest Alan
                </Button>
                <Button size="sm" variant="default" onClick={handleSaveLayout} className="h-8 bg-emerald-600 hover:bg-emerald-700 text-xs font-bold gap-1.5 px-3">
                  <Save className="size-3.5" /> Düzeni Kaydet
                </Button>
                <Button size="sm" variant="ghost" onClick={cancelEditing} className="h-8 text-xs text-slate-400 hover:text-white px-3 gap-1">
                  <Undo2 className="size-3.5" /> Vazgeç
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" onClick={()=>{setZoom(1);startEditing();setIsMachineListCollapsed(false);setShowInfoPanel(false)}} className="h-8 border-white/10 bg-white/5 hover:bg-white/10 hover:text-white text-xs font-bold gap-1.5 px-3 text-slate-300">
                <Edit3 className="size-3.5" /> Fabrikayı Düzenle
              </Button>
            )
          )}
        </div>
      </header>
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b bg-white px-2 py-2 text-slate-800">
        <Button size="sm" variant="outline" className="shrink-0 bg-white" onClick={()=>setIsMachineListCollapsed(v=>!v)} aria-expanded={!isMachineListCollapsed}><Layers className="mr-1 size-4"/>Makineler</Button>
        {editMode ? <span className="whitespace-nowrap px-2 text-xs font-medium">Plan düzenleme · Sürükleyerek yerleştirin</span> :
          (['walk','iso','plan'] as const).map((value,index)=><button type="button" key={value} aria-pressed={mode===value} className={cn('shrink-0 rounded-lg px-3 py-2 text-xs font-semibold',mode===value?'bg-sky-100 text-sky-900':'hover:bg-slate-100')} onClick={()=>{setMode(value);setFocus(null);setSelectedMachine(null)}}>{['İçeriden','İzometrik','Kat planı'][index]}</button>)}
      </div>

      {/* ── BODY ── */}
      <div className="flex flex-1 overflow-hidden relative w-full h-full">

        {/* Machine List Sidebar */}
        <div className={cn(
          "h-full bg-slate-900/90 border-r border-white/10 flex flex-col transition-all duration-300 relative z-20 backdrop-blur-md shrink-0",
          isMachineListCollapsed ? "hidden" : "max-md:!absolute max-md:left-0 w-80 max-w-[85%]"
        )}>
          {/* Toggle button */}
          <Button
            size="icon"
            variant="ghost"
            className="absolute -right-3 top-3 size-6 bg-slate-800 border border-white/10 hover:bg-slate-700 text-white rounded-full z-30"
            onClick={() => setIsMachineListCollapsed(!isMachineListCollapsed)}
          >
            {isMachineListCollapsed ? <ChevronRight className="size-3" /> : <ChevronLeft className="size-3" />}
          </Button>

          {isMachineListCollapsed ? (
            <div className="flex flex-col items-center pt-16 gap-4 text-slate-400">
              <div className="[writing-mode:vertical-rl] rotate-180 font-bold uppercase tracking-widest text-[10px] select-none py-2">
                Makineler
              </div>
            </div>
          ) : (
            <div className="flex flex-col h-full overflow-y-auto p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase text-white tracking-wider">Makine Listesi</span>
                  <Badge className="bg-sky-500/20 text-sky-400 border-sky-500/30 text-[9px] font-black">{filteredMachines.length}</Badge>
                </div>
                {canEditLayout && (
                  <Button
                    size="sm"
                    className="h-7 bg-sky-600 hover:bg-sky-700 text-[10px] font-bold gap-1 px-2.5 rounded-lg text-white"
                    onClick={() => setIsAddMachineOpen(true)}
                  >
                    <Plus className="size-3" /> Ekle
                  </Button>
                )}
              </div>

              {/* Search bar */}
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 size-3.5 text-slate-500" />
                <Input
                  placeholder="Makine veya bölüm ara…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 pl-8 text-xs bg-slate-950/40 border-white/10 text-white placeholder-slate-500 rounded-lg focus-visible:ring-sky-500"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-200"><input type="checkbox" checked={onlyPlaced} onChange={e=>setOnlyPlaced(e.target.checked)}/>Yalnızca plandakiler ({placedMachineCount})</label>
              {editMode && (
                <details open className="rounded-xl border border-white/10 bg-slate-950/30 p-2.5">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-100 mb-3">Yerleşim araçları</summary>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-white"><Layers className="size-3.5 text-sky-400" /> Fabrika Öğeleri</span>
                    <span className="text-[8px] font-bold text-slate-500">Tıklayarak ekle</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FACTORY_OBJECT_CATALOG.map(item => {
                      const Icon = item.icon;
                      return (
                        <button key={item.type} type="button" onClick={() => handleAddFactoryObject(item)} title={item.description} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2 py-2.5 text-left text-xs font-semibold text-slate-100 transition hover:border-sky-500/40 hover:bg-sky-500/10 hover:text-white">
                          <Icon className="size-3.5 shrink-0 text-sky-400" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </details>
              )}

              {/* Machine scrollarea */}
              <div className="min-h-44 flex-grow overflow-y-auto pr-1 space-y-2">
                {filteredMachines
                  .filter(m => (!onlyPlaced || (localLayouts[m.id]&&localLayouts[m.id].visible!==false)) && [m.name,m.department].join(' ').toLocaleLowerCase('tr').includes(searchQuery.trim().toLocaleLowerCase('tr')))
                  .sort((a,b)=>a.name.localeCompare(b.name,'tr',{numeric:true}))
                  .map(m => {
                    const hasLayout = !!localLayouts[m.id] && localLayouts[m.id].visible !== false;
                    return (
                      <div
                        key={m.id}
                        className={cn(
                          "p-2.5 rounded-xl border transition-all flex flex-col gap-1 bg-slate-800/40 border-white/5",
                          hasLayout ? "hover:border-sky-500/30" : "opacity-80 border-dashed border-white/10"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button disabled={!hasLayout} className="min-w-0 flex-1 text-left enabled:hover:underline text-white" onClick={()=>{
                            if(showPlan){
                              const view=viewport.current, point=localLayouts[m.id],factor=editMode?1:zoom;
                              if(view)view.scrollTo({left:point.x*factor-view.clientWidth/2+60,top:point.y*factor-view.clientHeight/2+70,behavior:'smooth'});
                            }else {setFocus({id:m.id});setSelectedMachine(m);setShowInfoPanel(false)}
                            if(window.innerWidth<768)setIsMachineListCollapsed(true)
                          }}>
                            <span className="text-sm font-bold block">{m.name}</span>
                            <span className="text-xs text-slate-300 block mt-0.5">{m.department}</span>
                          </button>
                          <div className="flex items-center gap-1.5">
                            {canEditLayout && editMode && hasLayout && (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="size-6 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-md"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveMachine(m.id, m.name);
                                }}
                                title="Yalnızca plandan kaldır"
                                aria-label={`${m.name} makinesini plandan kaldır`}
                              >
                                <EyeOff className="size-3" />
                              </Button>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between mt-1 pt-1.5 border-t border-white/5">
                          <span className="text-[9px] text-slate-500 font-medium">{m.hourlyCapacity ? `${m.hourlyCapacity} / sa` : 'Kapasite girilmemiş'}</span>
                          
                          {hasLayout ? (
                            <Badge className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[8px] font-black uppercase px-1 py-0 rounded">
                              Plana Eklendi
                            </Badge>
                          ) : (
                            canEditLayout && editMode ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-5 px-1.5 text-[8px] font-bold border-sky-500/30 bg-sky-500/15 text-sky-400 hover:bg-sky-500/35 rounded"
                                onClick={() => {
                                  // Place machine at visible coordinates
                                  setLocalLayouts(prev => ({
                                    ...prev,
                                    [m.id]: {
                                      ...(prev[m.id] || { id: m.id, x: 200, y: 200, rotation: 0 }),
                                      visible: true,
                                    }
                                  }));
                                  toast({
                                    title: "Plana Eklendi",
                                    description: `${m.name} makinesi planın sol üstüne yerleştirildi. Konumunu ayarlayıp 'Düzeni Kaydet' butonu ile kaydedebilirsiniz.`
                                  });
                                }}
                              >
                                Zemine Ekle
                              </Button>
                            ) : (
                              <span className="text-[8px] text-amber-400/80 font-bold uppercase">Planda Yok</span>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>

        {showInfoPanel && (
          <aside className="absolute right-3 top-3 z-40 max-h-[85%] w-72 max-w-[95%] overflow-y-auto rounded-2xl border border-white/15 bg-slate-900/95 text-white shadow-2xl backdrop-blur-xl" onClick={event => event.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-sky-950/80 to-slate-900 px-4 py-3">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.16em] text-sky-400">Yerleşim Merkezi</p>
                <p className="text-sm font-black">Fişek Fabrikası Planı</p>
              </div>
              <Button size="icon" variant="ghost" className="size-7 text-slate-400 hover:bg-white/10 hover:text-white" onClick={() => setShowInfoPanel(false)}><X className="size-3.5" /></Button>
            </div>
            <div className="grid grid-cols-3 gap-px bg-white/10">
              <div className="bg-slate-900 p-3 text-center"><p className="text-lg font-black text-sky-400">{placedMachineCount}</p><p className="text-[8px] font-bold uppercase text-slate-500">Plandaki Makine</p></div>
              <div className="bg-slate-900 p-3 text-center"><p className="text-lg font-black text-violet-400">{Object.keys(localFactoryElements).length}</p><p className="text-[8px] font-bold uppercase text-slate-500">Fabrika Öğesi</p></div>
              <div className="bg-slate-900 p-3 text-center"><p className="text-lg font-black text-amber-400">{localHats ? Object.keys(localHats).length : 0}</p><p className="text-[8px] font-bold uppercase text-slate-500">Üretim Alanı</p></div>
            </div>
            <div className="space-y-3 p-4">
              {selectedFactoryElement && editMode ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-black"><Layers className="size-4 text-sky-400" /> Seçili Öğe</div>
                  <div className="space-y-1">
                    <Label htmlFor="factory-object-name" className="text-[9px] uppercase text-slate-400">Görünen ad</Label>
                    <Input id="factory-object-name" value={selectedFactoryElement.text || ''} onChange={event => setLocalFactoryElements(previous => ({ ...previous, [selectedFactoryElement.id]: { ...previous[selectedFactoryElement.id], text: event.target.value } }))} className="h-8 border-white/10 bg-slate-950/60 text-xs text-white" />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
                    {(['x','y','width','height'] as const).map((field,index)=>{
                      const item=selectedFactoryElement;
                      const limit=[canvasWidth-item.width,canvasHeight-item.height,canvasWidth-item.x,canvasHeight-item.y][index];
                      return <label key={field}>{['Sol','Üst','Genişlik','Yükseklik'][index]}
                        <Input type="number" key={item.id+':'+item[field]} className="mt-1 h-9 bg-slate-800 border-white/20 text-white" defaultValue={Math.round(item[field])}
                          onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
                          onBlur={e=>{
                            const n=e.currentTarget.valueAsNumber;
                            const value=Number.isFinite(n)?Math.max(index<2?0:30,Math.min(limit,Math.round(n))):item[field];
                            e.currentTarget.value=String(value);
                            if(value!==item[field])setLocalFactoryElements(prev=>({...prev,[item.id]:{...prev[item.id],[field]:value}}));
                          }}/>
                      </label>
                    })}
                  </div>
                  <Button size="sm" className="w-full bg-sky-700 hover:bg-sky-600" onClick={()=>handleRotateFactoryElement(selectedFactoryElement.id)}><RotateCw className="mr-2 size-4"/>90° döndür</Button>
                  <div className="flex gap-1.5">
                    {['#f59e0b', '#0284c7', '#059669', '#7c3aed', '#475569', '#dc2626'].map(color => (
                      <button key={color} type="button" aria-label={`Renk ${color}`} className={cn("size-6 rounded-full border-2", selectedFactoryElement.color === color ? "border-white ring-2 ring-sky-500" : "border-white/20")} style={{ backgroundColor: color }} onClick={() => setLocalFactoryElements(previous => ({ ...previous, [selectedFactoryElement.id]: { ...previous[selectedFactoryElement.id], color } }))} />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2 text-[10px] leading-relaxed text-slate-400">
                  <p className="flex gap-2"><Move className="mt-0.5 size-3.5 shrink-0 text-sky-400" /> Düzenleme modunda makineleri, alanları ve fabrika öğelerini sürükleyebilirsiniz.</p>
                  <p className="flex gap-2"><Grid3X3 className="mt-0.5 size-3.5 shrink-0 text-emerald-400" /> Izgara açıkken öğeler 20 piksel aralıklarla hizalanır.</p>
                  <p className="flex gap-2"><EyeOff className="mt-0.5 size-3.5 shrink-0 text-amber-400" /> Plandan kaldırılan makine, Makine Listesi ve üretim kayıtlarında korunur.</p>
                </div>
              )}
            </div>
          </aside>
        )}

        {!showPlan ? <FactoryScene machines={filteredMachines} selectedId={selectedMachine?.id} onSelect={id=>{setSelectedMachine(filteredMachines.find(m=>m.id===id)??null);setShowInfoPanel(false)}} layouts={localLayouts} elements={localFactoryElements} zones={localHats} width={canvasWidth} height={canvasHeight} scale={machineSizeScale} iso={mode==='iso'} focus={focus} fallback={()=>{setMode('plan');toast({title:'3D açılamadı',description:'WebGL desteklenmediği için kat planı açıldı.'})}}/> : <>
        {!editMode && <div className="absolute bottom-4 right-3 z-20 flex items-center rounded-xl border border-slate-200 bg-white p-1 text-slate-800 shadow-lg">
          <Button variant="ghost" size="icon" aria-label="Uzaklaştır" onClick={()=>changeZoom(zoom-.1)}>−</Button>
          <button type="button" className="w-14 text-xs font-bold tabular-nums" title="Gerçek boyut" onClick={()=>changeZoom(1)}>%{Math.round(zoom*100)}</button>
          <Button variant="ghost" size="icon" aria-label="Yakınlaştır" onClick={()=>changeZoom(zoom+.1)}>+</Button>
          <Button variant="ghost" size="sm" onClick={()=>changeZoom('fit')}>Sığdır</Button>
        </div>}
        <main ref={viewport}
          className="flex-1 overflow-auto relative bg-[#a3b1b8]"
          onClick={() => { setSelectedMachine(null); setSelectedFloorElementId(null); }}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <div
            ref={containerRef}
            className="relative isolate"
            style={{width:canvasWidth,height:canvasHeight,zoom: editMode ? 1 : zoom}}
          >
            <HallSurface editing={editMode && snapToGrid} />
            {/* Render customizable Hat Area Boundary Frames */}
            {Object.entries(localHats).map(([hatId, area]) => (
              <div
                key={hatId}
                className={cn(
                  "absolute border-[3px] border-[#ffe487] rounded-sm p-3 bg-white/10 shadow-[inset_0_0_0_2px_#766e50,inset_0_10px_16px_#23334420,0_0_0_1px_#827c64] transition-shadow",
                  editMode ? "cursor-move hover:shadow-md border-dashed" : ""
                )}
                style={{
                  left: `${area.x}px`,
                  top: `${area.y}px`,
                  width: `${area.w}px`,
                  height: `${area.h}px`,
                }}
                onMouseDown={(e) => handleHatDragStart(e, hatId)}
              >
                {/* Zone Label */}
                <div className="flex items-center justify-between border-b border-[#cfd8dc] pb-1.5 mb-2">
                  <div className="bg-slate-800 text-white border-l-4 border-amber-400 rounded-sm shadow-md px-3 py-1 text-xs font-bold uppercase tracking-widest">{area.name}</div>
                  <div className="flex items-center gap-2">
                    {editMode && (
                      <span className="text-[8px] text-slate-400 font-bold">{Math.round(area.w)}x{Math.round(area.h)}</span>
                    )}
                  </div>
                </div>

                {/* Resize handle in bottom right corner during editMode */}
                {editMode && (
                  <div
                    className="resize-handle absolute bottom-2 right-2 w-4 h-4 cursor-se-resize flex items-center justify-center bg-sky-500 rounded text-white shadow-sm hover:scale-105"
                    onMouseDown={(e) => handleHatResizeStart(e, hatId)}
                  >
                    ↙
                  </div>
                )}
              </div>
            ))}

            {Object.values(localFactoryElements).map(element => (
              <FactoryFloorObject
                key={element.id}
                element={element}
                editMode={editMode}
                isSelected={selectedFloorElementId === element.id}
                onSelect={() => {setSelectedFloorElementId(element.id);if(editMode)setShowInfoPanel(true)}}
                onDragStart={handleFactoryElementDragStart}
                onResizeStart={handleFactoryElementResizeStart}
                onRotate={handleRotateFactoryElement}
                onDelete={handleDeleteFactoryElement}
              />
            ))}

            {/* Machine positions follow the saved floor plan. */}
            {filteredMachines.filter(machine => !!localLayouts[machine.id] && localLayouts[machine.id].visible !== false).map((machine) => {
              const machineUsers = (machine.responsibleUserIds || []).map(id => userMap.get(id)).filter(Boolean) as User[];
              const layout = localLayouts[machine.id];
              return (
                <IsoMachine
                  key={machine.id}
                  machine={machine}
                  isSelected={selectedMachine?.id === machine.id}
                  onClick={() => setSelectedMachine(selectedMachine?.id === machine.id ? null : machine)}
                  hasMalfunction={malfMap.has(machine.name)}
                  hasDowntime={downMap.has(machine.name)}
                  users={machineUsers}
                  editMode={editMode}
                  layout={layout}
                  onDragStart={handleDragStart}
                  onRotate={handleRotateMachine}
                  sizeScale={machineSizeScale}
                  avatarScale={avatarSizeScale}
                />
              );
            })}

          </div>
        </main>
        </>}
            {/* Render Floating Detail Card if selected */}
            {selectedMachine && !editMode && (
              <MachineDetailCard key={selectedMachine.id}
                machine={selectedMachine}
                layout={localLayouts[selectedMachine.id]}
                userMap={userMap}
                malfunctions={malfunctions}
                downtimes={downtimes}
                onClose={() => setSelectedMachine(null)}
                fetchEntries={fetchProductionEntriesForMachine}
                sizeScale={machineSizeScale}
                canEditLayout={canEditLayout && showPlan}
                onColorSelect={(color) => {
                  setLocalLayouts(prev => {
                    const current = prev[selectedMachine.id];
                    if (!current) return prev;
                    return {
                      ...prev,
                      [selectedMachine.id]: { ...current, color }
                    };
                  });
                }}
              />
            )}
      </div>

      {/* ── SETTINGS DIALOG (Canvas Limits, Machine & Avatar Scaling) ── */}
      <Dialog open={showSettingsDialog} onOpenChange={setShowSettingsDialog}>
        <DialogContent className="bg-slate-900 border border-white/10 text-white max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white text-md font-bold uppercase tracking-tight">Fabrika Görünüm Ayarları</DialogTitle>
            <DialogDescription className="text-xs text-slate-400">Tuval ölçülerini ve plandaki makine görünüm boyutlarını ayarlayın.</DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            {/* Canvas Width slider */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-bold text-slate-300">
                <Label>Tuval Genişliği (Piksel)</Label>
                <span>{canvasWidth}px</span>
              </div>
              <Slider 
                min={1200} 
                max={6000} 
                step={100}
                value={[canvasWidth]} 
                onValueChange={(val) => setCanvasWidth(val[0])}
                className="py-2"
              />
            </div>

            {/* Canvas Height slider */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-bold text-slate-300">
                <Label>Tuval Yüksekliği (Piksel)</Label>
                <span>{canvasHeight}px</span>
              </div>
              <Slider 
                min={800} 
                max={4000} 
                step={100}
                value={[canvasHeight]} 
                onValueChange={(val) => setCanvasHeight(val[0])}
                className="py-2"
              />
            </div>

            {/* Machine Size Scale slider */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-bold text-slate-300">
                <Label>Makine Boyut Katsayısı</Label>
                <span>{machineSizeScale.toFixed(1)}x</span>
              </div>
              <Slider 
                min={0.6} 
                max={2.0} 
                step={0.1}
                value={[machineSizeScale]} 
                onValueChange={(val) => setMachineSizeScale(val[0])}
                className="py-2"
              />
            </div>

            {/* Avatar Size Scale slider */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-bold text-slate-300">
                <Label>Operatör Avatar Katsayısı</Label>
                <span>{avatarSizeScale.toFixed(1)}x</span>
              </div>
              <Slider 
                min={0.6} 
                max={2.5} 
                step={0.1}
                value={[avatarSizeScale]} 
                onValueChange={(val) => setAvatarSizeScale(val[0])}
                className="py-2"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowSettingsDialog(false)} className="text-slate-400 hover:text-white">İptal</Button>
            <Button onClick={handleSaveConfigs} className="bg-sky-600 hover:bg-sky-700 text-white">Kaydet</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── ADD MACHINE DIALOG ── */}
      <Dialog open={isAddMachineOpen} onOpenChange={setIsAddMachineOpen}>
        <DialogContent className="bg-slate-900 border border-white/10 text-white max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white text-md font-bold uppercase tracking-tight">Yeni Makine Ekle</DialogTitle>
            <DialogDescription className="text-xs text-slate-400">Bu işlem ana Makine Listesine yeni bir makine tanımı ekler.</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateMachine} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="m-name" className="text-xs text-slate-300 font-bold">Makine Adı</Label>
              <Input
                id="m-name"
                value={newMachineName}
                onChange={(e) => setNewMachineName(e.target.value)}
                placeholder="Örn: 9mm Pres Makinesi"
                className="h-9 bg-slate-950/40 border-white/10 text-white text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="m-dept" className="text-xs text-slate-300 font-bold">Departman / Hat</Label>
              <Select value={newMachineDept} onValueChange={setNewMachineDept}>
                <SelectTrigger id="m-dept" className="h-9 bg-slate-950/40 border-white/10 text-white text-xs">
                  <SelectValue placeholder="Departman seçiniz" />
                </SelectTrigger>
                <SelectContent className="bg-slate-900 border-white/10 text-white">
                  {departments.map((dept) => (
                    <SelectItem key={dept.id} value={dept.name} className="text-xs hover:bg-slate-800">
                      {dept.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="m-capacity" className="text-xs text-slate-300 font-bold">Saatlik Kapasite (Adet)</Label>
              <Input
                id="m-capacity"
                type="number"
                value={newMachineCapacity}
                onChange={(e) => setNewMachineCapacity(e.target.value)}
                placeholder="Örn: 1500"
                className="h-9 bg-slate-950/40 border-white/10 text-white text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="ghost" onClick={() => setIsAddMachineOpen(false)} className="text-slate-400 hover:text-white">İptal</Button>
              <Button type="submit" className="bg-sky-600 hover:bg-sky-700 text-white">Ekle</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── REMOVE FROM FLOOR PLAN CONFIRMATION ── */}
      <Dialog open={!!machineToRemove} onOpenChange={(open) => !open && setMachineToRemove(null)}>
        <DialogContent className="bg-slate-900 border border-white/10 text-white max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-white text-md font-bold uppercase tracking-tight">Plandan Kaldır</DialogTitle>
            <DialogDescription className="text-xs text-slate-400">Yalnızca görsel yerleşim kaydı değiştirilecektir.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-4 text-xs text-slate-300">
            <p><strong>{machineToRemove?.name}</strong> makinesi yalnızca Fişek Fabrikası zemin planından kaldırılacak.</p>
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-emerald-300">
              Makine tanımı, üretim kayıtları, raporlar ve Makine Listesi kesinlikle silinmez.
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setMachineToRemove(null)} className="text-slate-400 hover:text-white">İptal</Button>
            <Button
              className="bg-amber-600 hover:bg-amber-700 text-white"
              onClick={() => {
                if (!machineToRemove) return;
                const machineId = machineToRemove.id;
                setLocalLayouts(previous => ({
                  ...previous,
                  [machineId]: {
                    ...(previous[machineId] || { id: machineId, x: 200, y: 200, rotation: 0 }),
                    visible: false,
                  }
                }));
                setSelectedMachine(current => current?.id === machineId ? null : current);
                setMachineToRemove(null);
                toast({ title: "Plandan kaldırıldı", description: "Makine kaydı korunuyor. Değişikliği kalıcı yapmak için düzeni kaydedin." });
              }}
            >
              Plandan Kaldır
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
