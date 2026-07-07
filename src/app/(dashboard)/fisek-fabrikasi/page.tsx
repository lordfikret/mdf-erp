"use client"

import * as React from "react"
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Factory, AlertTriangle, Timer, Loader2, Zap, TrendingUp, X,
  Gauge, Users as UsersIcon, Activity, Wrench, Check, Edit3, Move, RotateCw, Settings, Trash2, Plus,
  Search, ChevronLeft, ChevronRight
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Tooltip as RTooltip } from "recharts"
import { format, subDays, startOfDay } from 'date-fns'
import { tr } from 'date-fns/locale'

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
  const [chartData, setChartData] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [totalWeek, setTotalWeek] = React.useState(0);
  const users = (machine.responsibleUserIds || []).map(id => userMap.get(id)).filter(Boolean) as User[];
  const mMalf = malfunctions.filter(m => m.machine === machine.name && m.status === 'Açık');
  const mDown = downtimes.filter(d => d.machine === machine.name && d.status === 'Açık');
  const isActive = machine.status === 'Aktif';
  const hasIssue = mMalf.length > 0 || mDown.length > 0;

  React.useEffect(() => {
    setLoading(true);
    fetchEntries(machine.name, 7).then(entries => {
      const days = new Map<string, number>();
      for (let i = 6; i >= 0; i--) days.set(format(subDays(new Date(), i), 'd MMM', { locale: tr }), 0);
      const cutoff = startOfDay(subDays(new Date(), 6));
      entries.filter(p => p.machine === machine.name && new Date(p.queryTimestamp) >= cutoff).forEach(e => {
        const d = format(new Date(e.queryTimestamp), 'd MMM', { locale: tr });
        if (days.has(d)) {
          const net = machine.metricDefinitions.filter(def => ['primary', 'secondary'].includes(def.role))
            .reduce((s, def) => s + (Number(e.metrics[def.name]) || 0), 0);
          days.set(d, (days.get(d) || 0) + net);
        }
      });
      const data = Array.from(days.entries()).map(([date, v]) => ({ date, üretim: v }));
      setChartData(data);
      setTotalWeek(data.reduce((s, d) => s + d.üretim, 0));
      setLoading(false);
    });
  }, [machine, fetchEntries]);

  if (!layout) return null;

  const cardWidth = 350;
  const machineWidth = 120 * sizeScale;
  const leftPos = layout.x - (cardWidth - machineWidth) / 2;
  const topPos = layout.y + 130 * sizeScale; // Render below the machine

  const layoutColor = layout?.color;

  return (
    <div 
      className="absolute bg-slate-900/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.6)] flex flex-col z-[100] w-[350px] animate-in zoom-in-95 duration-200 overflow-hidden"
      style={{
        left: `${leftPos}px`,
        top: `${topPos}px`,
      }}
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
          <Button variant="ghost" size="icon" onClick={onClose} className="size-6 text-slate-400 hover:text-white hover:bg-white/10 rounded-full shrink-0">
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
      <div className="p-4 space-y-4 max-h-[260px] overflow-y-auto">
        {/* Stats */}
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-slate-800/60 rounded-xl border border-white/5 p-2.5 space-y-0.5">
            <div className="flex items-center gap-1 text-slate-400">
              <Gauge className="size-3" />
              <span className="text-[8px] font-black uppercase tracking-wider">Saatlik Kap.</span>
            </div>
            <p className="text-md font-black text-white">{machine.hourlyCapacity?.toLocaleString('tr-TR') || '-'}</p>
            <p className="text-[8px] text-slate-500">adet/saat</p>
          </div>
          <div className="bg-slate-800/60 rounded-xl border border-white/5 p-2.5 space-y-0.5">
            <div className="flex items-center gap-1 text-slate-400">
              <TrendingUp className="size-3" />
              <span className="text-[8px] font-black uppercase tracking-wider">Haftalık Ürt.</span>
            </div>
            <p className="text-md font-black text-white">{loading ? '...' : totalWeek.toLocaleString('tr-TR')}</p>
            <p className="text-[8px] text-slate-500">son 7 gün toplam</p>
          </div>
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
            ) : chartData.every(d => d.üretim === 0) ? (
              <div className="h-[100px] flex items-center justify-center text-[9px] text-slate-500">Üretim kaydı yok.</div>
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

      {/* Arrow pointing up to machine */}
      <div className="absolute top-[-6px] left-1/2 -translate-x-1/2 w-3 h-3 bg-slate-900 border-l border-t border-white/15 rotate-45" />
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
  const hasIssue = hasMalfunction || hasDowntime;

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
  const topColor = colors.top;
  const leftColor = colors.left;
  const rightColor = colors.right;

  const rotationAngle = layout?.rotation || 0;

  const style: React.CSSProperties = layout ? {
    position: 'absolute',
    left: `${layout.x}px`,
    top: `${layout.y}px`,
  } : {
    position: 'relative'
  };

  // Tall box depth styling with customization support
  const baseBoxHeight = 36;
  const boxHeight = baseBoxHeight * sizeScale;

  return (
    <div
      className={cn(
        "flex flex-col items-center transition-all select-none",
        isSelected ? "z-30 scale-105" : "hover:scale-102 hover:z-10",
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
        <div 
          className="relative transition-transform duration-500"
          style={{
            width: `${80 * sizeScale}px`,
            height: `${80 * sizeScale}px`,
            transform: `rotateX(60deg) rotateZ(${-45 + rotationAngle}deg)`,
            transformStyle: 'preserve-3d',
          }}
        >
          {/* Shadow */}
          <div 
            className="absolute bg-black/60 blur-md translate-z-[-24px] rounded-lg scale-95" 
            style={{
              inset: `${-8 * sizeScale}px`
            }}
          />

          {/* Bottom Face */}
          <div className="absolute inset-0 bg-slate-950/70 border border-white/5" />

          {/* Left Face */}
          <div 
            className="absolute top-0 left-0 bottom-0 origin-left transition-all duration-300"
            style={{
              transform: 'rotateY(-90deg)',
              backgroundColor: leftColor,
              width: `${boxHeight}px`,
              borderRight: '1px solid rgba(255,255,255,0.12)',
            }}
          />

          {/* Right Face */}
          <div 
            className="absolute bottom-0 left-0 right-0 origin-bottom transition-all duration-300"
            style={{
              transform: 'rotateX(-90deg)',
              backgroundColor: rightColor,
              height: `${boxHeight}px`,
              borderTop: '1px solid rgba(255,255,255,0.12)',
            }}
          />

          {/* Top Face - Clean Black Square */}
          <div 
            className="absolute inset-0 flex flex-col items-center justify-between border border-white/15 transition-all duration-300 shadow-2xl"
            style={{
              transform: `translateZ(${boxHeight}px)`,
              backgroundColor: topColor,
              padding: `${10 * sizeScale}px`
            }}
          >
            {/* LED Status indicator */}
            <div className="flex justify-between w-full items-center">
              <div 
                className={cn(
                  "rounded-full border border-white/30 shadow-lg",
                  hasIssue ? "bg-red-500 animate-pulse" : isActive ? "bg-emerald-500" : "bg-amber-500"
                )} 
                style={{
                  width: `${12 * sizeScale}px`,
                  height: `${12 * sizeScale}px`,
                }}
              />
              
              <div className="flex flex-col gap-0.5">
                <div className="bg-white/15" style={{ width: `${16 * sizeScale}px`, height: `${2 * sizeScale}px` }} />
                <div className="bg-white/15" style={{ width: `${16 * sizeScale}px`, height: `${2 * sizeScale}px` }} />
              </div>
            </div>
            
            {/* Machine text/number */}
            <div 
              className="font-black text-slate-300 tracking-wider uppercase leading-none mt-auto"
              style={{
                fontSize: `${9 * sizeScale}px`
              }}
            >
              {machine.name.replace(/[^0-9]/g, '') || machine.name.substring(0, 3)}
            </div>
          </div>
        </div>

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
          className="text-slate-400 font-semibold bg-slate-950/30 px-1.5 py-0.5 rounded mt-0.5"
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
    fetchMalfunctions, fetchDowntimes,
    fetchProductionEntriesForMachine, updateMachineLayout, updateHat, updateFloorElement,
    addHat, deleteHat, hasPermission, addMachine, deleteMachine,
    addFloorElement, deleteFloorElement
  } = useStore();

  const { setOpen: setSidebarOpen } = useSidebar();
  const { toast } = useToast();

  const [selectedMachine, setSelectedMachine] = React.useState<Machine | null>(null);
  const [editMode, setEditMode] = React.useState(false);
  const [showSettingsDialog, setShowSettingsDialog] = React.useState(false);
  const [isAddMachineOpen, setIsAddMachineOpen] = React.useState(false);
  const [machineToDelete, setMachineToDelete] = React.useState<{ id: string; name: string } | null>(null);

  // Machine List Search & Collapsing
  const [searchQuery, setSearchQuery] = React.useState("");
  const [isMachineListCollapsed, setIsMachineListCollapsed] = React.useState(false);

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
  const containerRef = React.useRef<HTMLDivElement>(null);
  
  // Drag-and-drop state trackers
  const [draggedMachineId, setDraggedMachineId] = React.useState<string | null>(null);
  const [draggedHatName, setDraggedHatName] = React.useState<string | null>(null);
  const [resizingHatName, setResizingHatName] = React.useState<string | null>(null);
  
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
  }, [fetchMachines, fetchWorkOrders, fetchMalfunctions, fetchDowntimes, fetchMachineLayouts, fetchFloorElements]);

  // Sync machine layouts
  React.useEffect(() => {
    const layoutsObj: Record<string, MachineLayout> = {};
    let offset = 0;
    filteredMachines.forEach((machine) => {
      const dbLayout = machineLayouts.find(l => l.id === machine.id);
      if (dbLayout) {
        layoutsObj[machine.id] = dbLayout;
      } else {
        layoutsObj[machine.id] = {
          id: machine.id,
          x: 150 + (offset % 6) * 150,
          y: 200 + Math.floor(offset / 6) * 160,
          rotation: 0,
        };
        offset++;
      }
    });
    setLocalLayouts(layoutsObj);
  }, [machineLayouts, filteredMachines]);

  // Sync floor elements/hat frames
  React.useEffect(() => {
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
  }, [hats, floorElements]);

  // Add a new factory area zone
  const handleAddNewZone = async () => {
    if (!canEditLayout) return;
    try {
      const newHatName = `YENİ ALAN ${hats.length + 1}`;
      // 1. Add Hat Category entry
      await addHat({
        name: newHatName,
        category: categories[0]?.name || 'Fişek Montaj',
        sortOrder: hats.length
      });
      
      toast({
        title: "Başarılı",
        description: "Yeni fabrika alanı eklendi. Düzenlemek için 'Kaydet' butonuna basınız.",
      });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Hata",
        description: "Alan eklenemedi.",
      });
    }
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

  // Completely delete a machine from the system
  const handleRemoveMachine = async (machineId: string, name: string) => {
    setMachineToDelete({ id: machineId, name });
  };

  // Delete factory area zone
  const handleDeleteZone = async (hatId: string) => {
    if (!canEditLayout) return;
    try {
      await deleteHat(hatId);
      const savedElement = floorElements.find(fe => fe.targetId === hatId);
      if (savedElement) {
        await deleteFloorElement(savedElement.id);
      }
      toast({
        title: "Alan Silindi",
        description: "Fabrika alanı başarıyla silindi.",
      });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Hata",
        description: "Alan silinemedi.",
      });
    }
  };

  // Save configs to Firestore
  const handleSaveConfigs = async () => {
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
        const originalHat = hats.find(h => h.id === hatId);
        if (originalHat && originalHat.name !== value.name) {
          await updateHat(hatId, { name: value.name });
        }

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

      setEditMode(false);
      toast({
        title: "Başarılı",
        description: "Makine konumları ve fabrika alanları başarıyla kaydedildi.",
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

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();

    if (draggedMachineId && editMode) {
      const newX = e.clientX - rect.left - dragStartOffset.current.x;
      const newY = e.clientY - rect.top - dragStartOffset.current.y;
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
      const newX = e.clientX - rect.left - dragStartOffset.current.x;
      const newY = e.clientY - rect.top - dragStartOffset.current.y;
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
  };

  const handleMouseUp = () => {
    setDraggedMachineId(null);
    setDraggedHatName(null);
    setResizingHatName(null);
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

  const handleHatNameChange = (hatId: string, newName: string) => {
    setLocalHats(prev => ({
      ...prev,
      [hatId]: { ...prev[hatId], name: newName }
    }));
  };

  const malfMap = React.useMemo(() => {
    const m = new Set<string>(); malfunctions.filter(x => x.status === 'Açık').forEach(x => m.add(x.machine)); return m;
  }, [malfunctions]);
  const downMap = React.useMemo(() => {
    const m = new Set<string>(); downtimes.filter(x => x.status === 'Açık').forEach(x => m.add(x.machine)); return m;
  }, [downtimes]);

  const loaded = dataLoaded.machines;

  if (!loaded) return (
    <div className="flex h-screen w-full items-center justify-center bg-[#1a2332]">
      <Loader2 className="h-10 w-10 animate-spin text-sky-400" />
    </div>
  );

  return (
    <div className="relative flex h-[calc(100vh-80px)] w-full flex-col overflow-hidden rounded-xl border border-white/5 shadow-2xl bg-[#1a2332]">

      {/* ── HEADER ── */}
      <header className="flex items-center justify-between px-5 py-3 shrink-0 z-30 bg-slate-900/60 backdrop-blur-xl border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/20">
            <Factory className="size-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-black tracking-tight text-white uppercase leading-none">Fişek Fabrikası</h2>
            <p className="text-[9px] text-sky-300/70 font-bold tracking-[0.12em] uppercase mt-0.5">3D Zemin Planı Yerleşimi</p>
          </div>
        </div>

        <div className="hidden lg:block">
          <StatsBar machines={filteredMachines} malfunctions={malfunctions} downtimes={downtimes} />
        </div>

        <div className="flex items-center gap-2">
          {/* Settings button */}
          <Button 
            size="sm" 
            variant="outline" 
            onClick={() => setShowSettingsDialog(true)} 
            className="h-8 border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold gap-1 px-3"
          >
            <Settings className="size-3.5" /> Ayarlar
          </Button>

          {canEditLayout && (
            editMode ? (
              <>
                <Button size="sm" variant="outline" onClick={handleAddNewZone} className="h-8 border-sky-500/30 bg-sky-500/10 text-sky-400 hover:bg-sky-500/20 text-xs font-bold gap-1 px-3">
                  <Plus className="size-3.5" /> Alan Ekle
                </Button>
                <Button size="sm" variant="default" onClick={handleSaveLayout} className="h-8 bg-emerald-600 hover:bg-emerald-700 text-xs font-bold gap-1.5 px-3">
                  <Check className="size-3.5" /> Düzeni Kaydet
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setEditMode(false); fetchMachineLayouts(); fetchFloorElements(); }} className="h-8 text-xs text-slate-400 hover:text-white px-3">
                  İptal
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setEditMode(true)} className="h-8 border-white/10 bg-white/5 hover:bg-white/10 hover:text-white text-xs font-bold gap-1.5 px-3 text-slate-300">
                <Edit3 className="size-3.5" /> Fabrikayı Düzenle
              </Button>
            )
          )}
        </div>
      </header>

      {/* ── BODY ── */}
      <div className="flex flex-1 overflow-hidden relative w-full h-full">

        {/* Machine List Sidebar */}
        <div className={cn(
          "h-full bg-slate-900/90 border-r border-white/10 flex flex-col transition-all duration-300 relative z-20 backdrop-blur-md shrink-0",
          isMachineListCollapsed ? "w-12" : "w-80"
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
              <div className="writing-mode-vertical rotate-180 font-bold uppercase tracking-widest text-[10px] select-none py-2">
                Makineler
              </div>
            </div>
          ) : (
            <div className="flex flex-col h-full overflow-hidden p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase text-white tracking-wider">Makine Listesi</span>
                  <Badge className="bg-sky-500/20 text-sky-400 border-sky-500/30 text-[9px] font-black">{machines.length}</Badge>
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
                  placeholder="Makine ara..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 pl-8 text-xs bg-slate-950/40 border-white/10 text-white placeholder-slate-500 rounded-lg focus-visible:ring-sky-500"
                />
              </div>

              {/* Machine scrollarea */}
              <div className="flex-grow overflow-y-auto pr-1 space-y-2 max-h-[calc(100vh-280px)]">
                {machines
                  .filter(m => m.name.toLowerCase().includes(searchQuery.toLowerCase()) || m.department.toLowerCase().includes(searchQuery.toLowerCase()))
                  .map(m => {
                    const hasLayout = !!localLayouts[m.id];
                    return (
                      <div
                        key={m.id}
                        className={cn(
                          "p-2.5 rounded-xl border transition-all flex flex-col gap-1 bg-slate-800/40 border-white/5",
                          hasLayout ? "hover:border-sky-500/30" : "opacity-80 border-dashed border-white/10"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="truncate">
                            <span className="text-xs font-bold text-white block truncate">{m.name}</span>
                            <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider block mt-0.5">{m.department}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {canEditLayout && (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="size-6 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-md"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveMachine(m.id, m.name);
                                }}
                              >
                                <Trash2 className="size-3" />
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
                            canEditLayout ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-5 px-1.5 text-[8px] font-bold border-sky-500/30 bg-sky-500/15 text-sky-400 hover:bg-sky-500/35 rounded"
                                onClick={() => {
                                  // Place machine at visible coordinates
                                  setLocalLayouts(prev => ({
                                    ...prev,
                                    [m.id]: {
                                      id: m.id,
                                      x: 200,
                                      y: 200,
                                      rotation: 0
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

        {/* Main Drag-and-Drop Floor Area */}
        <main 
          className="flex-1 overflow-auto relative bg-[#eef2f6]" 
          onClick={() => setSelectedMachine(null)}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          {/* Floor grid effect */}
          <div className="absolute inset-0 z-0">
            <div className="absolute inset-0 opacity-[0.25]" style={{
              backgroundImage: `
                linear-gradient(#cfd8dc 1px, transparent 1px),
                linear-gradient(90deg, #cfd8dc 1px, transparent 1px)
              `,
              backgroundSize: '40px 40px',
            }} />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.7)_0%,transparent_100%)]" />
          </div>

          {/* Interactive Playground Canvas using customized width/height values */}
          <div 
            ref={containerRef}
            className="relative z-10 p-10"
            style={{
              minWidth: `${canvasWidth}px`,
              height: `${canvasHeight}px`
            }}
          >
            {/* Render customizable Hat Area Boundary Frames */}
            {Object.entries(localHats).map(([hatId, area]) => (
              <div
                key={hatId}
                className={cn(
                  "absolute border-2 border-[#b0bec5] rounded-3xl p-5 bg-white/30 shadow-sm transition-shadow",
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
                  {editMode ? (
                    <Input
                      value={area.name}
                      onChange={(e) => handleHatNameChange(hatId, e.target.value)}
                      className="h-6 w-64 text-[10px] font-black uppercase tracking-widest text-[#78909c] bg-white border-[#cfd8dc]"
                    />
                  ) : (
                    <div className="text-[10px] font-black text-[#78909c] uppercase tracking-widest">{area.name}</div>
                  )}
                  <div className="flex items-center gap-2">
                    {editMode && (
                      <>
                        <span className="text-[8px] text-slate-400 font-bold">{Math.round(area.w)}x{Math.round(area.h)}</span>
                        <Button 
                          size="icon" 
                          variant="ghost" 
                          onClick={() => handleDeleteZone(hatId)} 
                          className="delete-btn size-5 text-red-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </>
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

            {/* Render black square isometric machines */}
            {filteredMachines.map((machine) => {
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
            {/* Render Floating Detail Card if selected */}
            {selectedMachine && (
              <MachineDetailCard
                machine={selectedMachine}
                layout={localLayouts[selectedMachine.id]}
                userMap={userMap}
                malfunctions={malfunctions}
                downtimes={downtimes}
                onClose={() => setSelectedMachine(null)}
                fetchEntries={fetchProductionEntriesForMachine}
                sizeScale={machineSizeScale}
                canEditLayout={canEditLayout}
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
        </main>
      </div>

      {/* ── SETTINGS DIALOG (Canvas Limits, Machine & Avatar Scaling) ── */}
      <Dialog open={showSettingsDialog} onOpenChange={setShowSettingsDialog}>
        <DialogContent className="bg-slate-900 border border-white/10 text-white max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white text-md font-bold uppercase tracking-tight">Fabrika Görünüm Ayarları</DialogTitle>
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

      {/* ── DELETE CONFIRMATION DIALOG ── */}
      <Dialog open={!!machineToDelete} onOpenChange={(open) => !open && setMachineToDelete(null)}>
        <DialogContent className="bg-slate-900 border border-white/10 text-white max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-white text-md font-bold uppercase tracking-tight">Makineyi Sil</DialogTitle>
          </DialogHeader>
          <div className="py-4 text-xs text-slate-300">
            <strong>{machineToDelete?.name}</strong> makinesini tamamen silmek istediğinize emin misiniz? Bu işlem geri alınamaz.
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setMachineToDelete(null)} className="text-slate-400 hover:text-white">İptal</Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={async () => {
                if (!machineToDelete) return;
                const mId = machineToDelete.id;
                setMachineToDelete(null);
                try {
                  const res = await deleteMachine(mId);
                  if (res && !res.success) {
                    toast({ title: "Hata", description: res.error || "Silinemedi.", variant: "destructive" });
                  } else {
                    setLocalLayouts(prev => {
                      const next = { ...prev };
                      delete next[mId];
                      return next;
                    });
                    toast({ title: "Başarılı", description: "Makine başarıyla silindi." });
                  }
                } catch (err) {
                  toast({ title: "Hata", description: "Silme işlemi başarısız.", variant: "destructive" });
                }
              }}
            >
              Sil
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
