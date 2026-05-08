"use client"

import * as React from "react"
import { useStore, type Machine, type MachineLayout, type User, type WorkOrder, type Malfunction, type Downtime, type FloorElement } from "@/lib/store"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Search, Save, Plus, Minus, X, Factory, AlertTriangle, Timer,
  Loader2, Package, Zap, RotateCcw, BoxIcon, TrendingUp, Paintbrush, Layers
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Tooltip as RTooltip } from "recharts"
import { format, subDays, startOfDay } from 'date-fns'
import { tr } from 'date-fns/locale'

const GRID = 40;
const CANVAS_WIDTH = 2200;
const CANVAS_HEIGHT = 1600;

// ═══════════════════════════════════════════
// Floating Machine Detail Popover
// ═══════════════════════════════════════════
const MachinePopover = ({ machine, userMap, malfunctions, downtimes, onClose, fetchEntries }: {
  machine: Machine; userMap: Map<string, User>;
  malfunctions: Malfunction[]; downtimes: Downtime[];
  onClose: () => void; fetchEntries: (n: string, d: number) => Promise<any[]>;
}) => {
  const [chartData, setChartData] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const users = (machine.responsibleUserIds || []).map(id => userMap.get(id)).filter(Boolean) as User[];
  const mMalf = malfunctions.filter(m => m.machine === machine.name && m.status === 'Açık');
  const mDown = downtimes.filter(d => d.machine === machine.name && d.status === 'Açık');

  React.useEffect(() => {
    setLoading(true);
    fetchEntries(machine.name, 5).then(entries => {
      const days = new Map<string, number>();
      for (let i = 4; i >= 0; i--) days.set(format(subDays(new Date(), i), 'd MMM', { locale: tr }), 0);
      const cutoff = startOfDay(subDays(new Date(), 4));
      entries.filter(p => p.machine === machine.name && new Date(p.queryTimestamp) >= cutoff).forEach(e => {
        const d = format(new Date(e.queryTimestamp), 'd MMM', { locale: tr });
        if (days.has(d)) {
          const net = machine.metricDefinitions.filter(def => ['primary','secondary'].includes(def.role))
            .reduce((s, def) => s + (Number(e.metrics[def.name]) || 0), 0);
          days.set(d, (days.get(d) || 0) + net);
        }
      });
      setChartData(Array.from(days.entries()).map(([date, v]) => ({ date, üretim: v })));
      setLoading(false);
    });
  }, [machine, fetchEntries]);

  return (
    <div 
      className="absolute bottom-full left-1/2 -translate-x-1/2 mb-4 w-[280px] bg-slate-900/95 backdrop-blur-xl border border-white/20 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] z-[100] cursor-default"
      onClick={e => e.stopPropagation()}
    >
      <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-slate-900/95 border-b border-r border-white/20 rotate-45" />
      
      <div className="relative p-4 text-left">
        <div className="flex justify-between items-start mb-3">
          <div>
            <Badge className="mb-1 bg-sky-500/20 text-sky-400 border-sky-500/30 text-[8px] font-black uppercase">{machine.department}</Badge>
            <h2 className="text-sm font-black text-white uppercase tracking-tight leading-tight">{machine.name}</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} className="size-6 -mr-2 -mt-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-full"><X className="size-3" /></Button>
        </div>

        <div className="flex flex-wrap gap-1 mb-3">
          <Badge variant={machine.status === 'Aktif' ? 'default' : 'destructive'} className="text-[8px] font-black uppercase px-1.5 py-0">{machine.status}</Badge>
          {mMalf.length > 0 && <Badge variant="destructive" className="text-[8px] px-1.5 py-0"><AlertTriangle className="size-3 mr-1" />{mMalf.length} Arıza</Badge>}
          {mDown.length > 0 && <Badge className="bg-amber-600 text-[8px] px-1.5 py-0"><Timer className="size-3 mr-1" />{mDown.length} Duruş</Badge>}
        </div>

        {users.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-3">
            {users.map(u => (
              <div key={u.id} className="flex items-center gap-1.5 bg-slate-800/80 rounded-full pl-0.5 pr-2 py-0.5 border border-white/5">
                <Avatar className="size-5"><AvatarImage src={u.avatar}/><AvatarFallback className="text-[7px] bg-slate-700">{u.fallback}</AvatarFallback></Avatar>
                <span className="text-[9px] font-bold text-slate-200">{u.name.split(' ')[0]}</span>
              </div>
            ))}
          </div>
        )}

        <div className="bg-slate-800/50 rounded-lg border border-white/5 p-2 mt-2">
          <div className="flex items-center gap-1 mb-2">
            <TrendingUp className="size-3 text-sky-400" />
            <Label className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Son 5 Gün Üretim</Label>
          </div>
          {loading ? (
            <div className="flex h-[80px] items-center justify-center"><Loader2 className="size-4 animate-spin text-sky-500" /></div>
          ) : chartData.every(d => d.üretim === 0) ? (
            <div className="h-[80px] flex items-center justify-center text-[9px] text-slate-500">Üretim yok.</div>
          ) : (
            <ChartContainer config={{}} className="h-[80px] w-full">
              <BarChart data={chartData} margin={{ top: 0, right: 0, left: -25, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="date" tickLine={false} axisLine={false} fontSize={8} tick={{ fill: '#94a3b8' }} dy={5} />
                <YAxis tickLine={false} axisLine={false} fontSize={8} tick={{ fill: '#94a3b8' }} />
                <RTooltip cursor={{fill: 'rgba(255,255,255,0.05)'}} content={<ChartTooltipContent formatter={v => v.toLocaleString('tr-TR')} />} />
                <Bar dataKey="üretim" fill="hsl(var(--primary))" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ChartContainer>
          )}
        </div>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════
// 3D Isometric Industrial Building (Machines)
// ═══════════════════════════════════════════
const IsoBuilding = ({
  machine, isSelected, onClick, isEditMode, onRemove, userMap,
  hasMalfunction, hasDowntime, width = 80, height = 50, depth = 50, fetchEntries, malfunctions, downtimes
}: {
  machine: Machine; isSelected: boolean; onClick: () => void;
  isEditMode: boolean; onRemove: () => void; userMap: Map<string, User>;
  hasMalfunction: boolean; hasDowntime: boolean;
  width?: number; height?: number; depth?: number;
  fetchEntries: (n: string, d: number) => Promise<any[]>;
  malfunctions: Malfunction[]; downtimes: Downtime[];
}) => {
  const isActive = machine.status === 'Aktif';
  const hasIssue = hasMalfunction || hasDowntime;
  const users = (machine.responsibleUserIds || []).map(id => userMap.get(id)).filter(Boolean) as User[];

  // Clean, professional industrial colors
  const topColor = hasIssue ? '#fca5a5' : isActive ? '#f8fafc' : '#fef3c7'; // red-300 / slate-50 / amber-100
  const leftColor = hasIssue ? '#f87171' : isActive ? '#cbd5e1' : '#fde68a'; // red-400 / slate-300 / amber-200
  const rightColor = hasIssue ? '#ef4444' : isActive ? '#94a3b8' : '#fcd34d'; // red-500 / slate-400 / amber-300
  
  const dropShadow = isSelected 
    ? "drop-shadow(0 0 20px rgba(56,189,248,0.9))" 
    : hasIssue 
      ? "drop-shadow(0 8px 16px rgba(239,68,68,0.5))"
      : "drop-shadow(0 6px 12px rgba(0,0,0,0.6))";

  return (
    <div
      className={cn("relative cursor-pointer group transition-transform duration-300", isSelected ? "z-50 scale-105" : "z-10 hover:z-20 hover:-translate-y-1")}
      onClick={e => { e.stopPropagation(); onClick(); }}
      style={{ width: width, height: height + depth }}
    >
      {isSelected && (
        <MachinePopover 
          machine={machine} userMap={userMap} 
          malfunctions={malfunctions} downtimes={downtimes} 
          onClose={onClick} fetchEntries={fetchEntries} 
        />
      )}

      {isEditMode && (
        <Button variant="destructive" size="icon"
          className="absolute -top-4 -right-4 size-6 rounded-full z-[100] shadow-xl opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={e => { e.stopPropagation(); onRemove(); }}
        ><X className="size-4" /></Button>
      )}

      <div className="absolute inset-0" style={{ filter: dropShadow }}>
        {/* SADE VE KARE BİR İZOMETRİK KUTU (CLEAN ISOMETRIC CUBE) */}
        <svg viewBox={`0 0 ${width} ${height + depth}`} className="w-full h-full overflow-visible">
          {/* Top Face */}
          <polygon
            points={`${width/2},0 ${width},${height/2} ${width/2},${height} 0,${height/2}`}
            fill={topColor} stroke="#ffffff" strokeWidth="1" strokeLinejoin="round"
          />
          {/* Left Face */}
          <polygon
            points={`0,${height/2} ${width/2},${height} ${width/2},${height + depth} 0,${height/2 + depth}`}
            fill={leftColor} stroke="#ffffff" strokeWidth="1" strokeLinejoin="round"
          />
          {/* Right Face */}
          <polygon
            points={`${width/2},${height} ${width},${height/2} ${width},${height/2 + depth} ${width/2},${height + depth}`}
            fill={rightColor} stroke="#ffffff" strokeWidth="1" strokeLinejoin="round"
          />
          
          {/* Ufak LED Işık Göstergesi */}
          <circle cx={width/2} cy={height/2} r="3" fill={hasIssue ? '#991b1b' : isActive ? '#10b981' : '#f59e0b'} className={hasIssue ? "animate-pulse" : ""} />
          <circle cx={width/2} cy={height/2} r="1.5" fill="#ffffff" />
        </svg>

        {/* Machine Name Floating Label */}
        <div className="absolute inset-x-0 bottom-0 translate-y-full pt-1 flex flex-col items-center z-[60]">
          <Badge className={cn(
            "text-[10px] font-black uppercase tracking-widest px-2 py-0.5 border-2 shadow-2xl rounded-md relative -top-2 hover:z-50 hover:scale-110 transition-transform",
            hasIssue ? "bg-red-500 text-white border-red-300" :
            isActive ? "bg-slate-800 text-white border-slate-500" : "bg-amber-500 text-white border-amber-300"
          )}>
            {machine.name}
          </Badge>
        </div>

        {users.length > 0 && (
          <div className="absolute -top-1 right-0 flex -space-x-1.5 z-20 drop-shadow-md">
             {users.slice(0, 3).map(u => (
              <Avatar key={u.id} className="size-4 border border-slate-900 filter saturate-50 hover:saturate-100 transition-all">
                <AvatarImage src={u.avatar} />
                <AvatarFallback className="text-[6px] bg-slate-200 text-slate-800 font-bold">{u.fallback}</AvatarFallback>
              </Avatar>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════
// SVG Rendering For Movable Props
// ═══════════════════════════════════════════
const IsoProp = ({ type, isSelected, onClick, isEditMode, onRemove }: { type: string, isSelected: boolean, onClick: () => void, isEditMode: boolean, onRemove: () => void }) => {
  const dropShadow = isSelected ? "drop-shadow(0 0 20px rgba(56,189,248,0.9))" : "drop-shadow(0 6px 12px rgba(0,0,0,0.6))";
  
  const content = () => {
    switch (type) {
      case 'conveyor':
        return (
          <svg width="600" height="40" viewBox="0 0 600 40">
            <polygon points="0,20 600,20 600,40 0,40" fill="#1e293b" />
            <polygon points="0,0 600,0 600,20 0,20" fill="#334155" />
            {Array.from({ length: 40 }).map((_, i) => (
              <line key={`belt-${i}`} x1={i * 15} y1={0} x2={i * 15} y2={20} stroke="#475569" strokeWidth="2" />
            ))}
          </svg>
        );
      case 'conveyor_short':
        return (
          <svg width="200" height="40" viewBox="0 0 200 40">
            <polygon points="0,20 200,20 200,40 0,40" fill="#1e293b" />
            <polygon points="0,0 200,0 200,20 0,20" fill="#334155" />
            {Array.from({ length: 13 }).map((_, i) => (
              <line key={`belt-${i}`} x1={i * 15} y1={0} x2={i * 15} y2={20} stroke="#475569" strokeWidth="2" />
            ))}
          </svg>
        );
      case 'pallet':
        return (
          <svg width="100" height="80" viewBox="0 0 100 80">
            <polygon points="10,60 90,60 90,70 10,70" fill="#b45309" />
            <polygon points="15,70 25,70 25,80 15,80" fill="#92400e" />
            <polygon points="45,70 55,70 55,80 45,80" fill="#92400e" />
            <polygon points="75,70 85,70 85,80 75,80" fill="#92400e" />
            <polygon points="20,10 50,10 50,60 20,60" fill="#d97706" />
            <polygon points="52,20 80,20 80,60 52,60" fill="#b45309" />
            <polygon points="35,15 65,15 65,60 35,60" fill="#f59e0b" />
            <polygon points="40,5 70,5 70,25 40,25" fill="#fcd34d" />
          </svg>
        );
      case 'washing_machine':
        return (
          <svg width="80" height="100" viewBox="0 0 80 100">
            <ellipse cx="40" cy="20" rx="30" ry="15" fill="#cbd5e1" stroke="#ffffff" strokeWidth="1" />
            <path d="M 10 20 L 10 80 A 30 15 0 0 0 70 80 L 70 20 A 30 15 0 0 1 10 20 Z" fill="#94a3b8" stroke="#ffffff" strokeWidth="1" />
            <ellipse cx="40" cy="80" rx="30" ry="15" fill="#64748b" />
            <ellipse cx="40" cy="20" rx="20" ry="10" fill="#3b82f6" opacity="0.8" />
          </svg>
        );
      default:
        // Render a basic generic box 50x50
        return <div className="w-10 h-10 bg-slate-600 border border-slate-400 rotate-45 transform skew-x-12" />; 
    }
  };

  return (
    <div
      className={cn("relative cursor-pointer transition-transform duration-300", isSelected ? "z-50 scale-105" : "z-[5] opacity-90")}
      onClick={e => { e.stopPropagation(); onClick(); }}
      style={{ filter: dropShadow }}
    >
      {isEditMode && (
        <Button variant="destructive" size="icon"
          className="absolute -top-4 -right-4 size-6 rounded-full z-[100] shadow-xl opacity-0 hover:opacity-100 transition-opacity group-hover:opacity-100"
          onClick={e => { e.stopPropagation(); onRemove(); }}
        ><X className="size-4" /></Button>
      )}
      {content()}
    </div>
  );
};

// ═══════════════════════════════════════════
// Stats Bar
// ═══════════════════════════════════════════
const StatsBar = ({ machines, workOrders, malfunctions, downtimes }: {
  machines: Machine[]; workOrders: WorkOrder[]; malfunctions: Malfunction[]; downtimes: Downtime[];
}) => {
  const stats = [
    { l: 'Makine', v: machines.length, icon: Factory, bg: 'text-white' },
    { l: 'Üretimde', v: machines.filter(m => m.status === 'Aktif').length, icon: Zap, bg: 'text-emerald-400' },
    { l: 'Arıza', v: malfunctions.filter(m => m.status === 'Açık').length, icon: AlertTriangle, bg: 'text-red-400' },
    { l: 'Duruş', v: downtimes.filter(d => d.status === 'Açık').length, icon: Timer, bg: 'text-amber-400' },
    { l: 'Sipariş', v: workOrders.filter(w => w.status === 'Devam Ediyor').length, icon: Package, bg: 'text-sky-400' },
  ];
  return (
    <div className="flex gap-2">
      {stats.map(s => (
        <div key={s.l} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 backdrop-blur-md shadow-sm">
          <s.icon className={cn("size-3.5", s.bg)} />
          <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">{s.l}</span>
          <span className={cn("text-xs font-black", s.bg)}>{s.v}</span>
        </div>
      ))}
    </div>
  );
};

export const AVAILABLE_PROPS = [
  { type: 'conveyor', name: 'Uzun Bant', icon: Layers },
  { type: 'conveyor_short', name: 'Kısa Bant', icon: Layers },
  { type: 'pallet', name: 'Koliler & Palet', icon: BoxIcon },
  { type: 'washing_machine', name: 'Yıkama Tankı', icon: Paintbrush },
];

// ═══════════════════════════════════════════
// MAIN PAGE
// ═══════════════════════════════════════════
export default function FisekFabrikasiPage() {
  const {
    machines, machineLayouts, workOrders, malfunctions, downtimes,
    departments, hats, categories, users, dataLoaded, floorElements,
    fetchMachines, fetchMachineLayouts, fetchWorkOrders, fetchFloorElements,
    fetchMalfunctions, fetchDowntimes,
    updateMachineLayout, fetchProductionEntriesForMachine,
    addFloorElement, updateFloorElement, deleteFloorElement
  } = useStore();
  const { toast } = useToast();

  const [isEditMode, setEditMode] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [zoom, setZoom] = React.useState(0.85);

  const [localLayouts, setLocalLayouts] = React.useState<MachineLayout[]>([]);
  const [localProps, setLocalProps] = React.useState<FloorElement[]>([]); // Sadece lokalde haraket eden floor elementleri

  const userMap = React.useMemo(() => new Map(users.map(u => [u.id, u])), [users]);

  // Exclude Kapsül Montaj
  const filteredMachines = React.useMemo(() => {
    const exHats = hats.filter(h => categories.find(c => c.name === h.category)?.name === 'Kapsül Montaj').map(h => h.name);
    const exDepts = departments.filter(d => exHats.includes(d.hat)).map(d => d.name);
    return machines.filter(m => !exDepts.includes(m.department));
  }, [machines, departments, hats, categories]);

  const malfMap = React.useMemo(() => {
    const m = new Set<string>(); malfunctions.filter(x => x.status === 'Açık').forEach(x => m.add(x.machine)); return m;
  }, [malfunctions]);
  const downMap = React.useMemo(() => {
    const m = new Set<string>(); downtimes.filter(x => x.status === 'Açık').forEach(x => m.add(x.machine)); return m;
  }, [downtimes]);

  React.useEffect(() => {
    fetchMachines(); fetchMachineLayouts(); fetchFloorElements();
    fetchWorkOrders(); fetchMalfunctions(); fetchDowntimes();
  }, [fetchMachines, fetchMachineLayouts, fetchWorkOrders, fetchMalfunctions, fetchDowntimes, fetchFloorElements]);

  React.useEffect(() => { setLocalLayouts(machineLayouts); }, [machineLayouts]);
  React.useEffect(() => { setLocalProps(floorElements.filter(e => AVAILABLE_PROPS.map(p => p.type).includes(e.type))); }, [floorElements]);

  // Keyboard navigation
  React.useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (!isEditMode || !selectedId || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      const MOVE_STEP = 10;
      let dx = 0, dy = 0;
      if (e.key === 'ArrowUp') dy = -MOVE_STEP; if (e.key === 'ArrowDown') dy = MOVE_STEP;
      if (e.key === 'ArrowLeft') dx = -MOVE_STEP; if (e.key === 'ArrowRight') dx = MOVE_STEP;
      
      // Update Machine Layouts locally
      setLocalLayouts(p => p.map(l => l.id === selectedId ? { ...l, x: l.x + dx, y: l.y + dy } : l));
      
      // Update Props locally (they will be saved automatically or individually)
      const propExists = localProps.find(l => l.id === selectedId);
      if (propExists) {
        setLocalProps(p => p.map(l => l.id === selectedId ? { ...l, x: l.x + dx, y: l.y + dy } : l));
        // Also update db immediately (debounce would be better, but acceptable for now)
        updateFloorElement(selectedId, { x: propExists.x + dx, y: propExists.y + dy });
      }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [isEditMode, selectedId, localProps, updateFloorElement]);

  const handleDragStartItem = (e: React.DragEvent, id: string, kind: 'machine' | 'prop') => {
    if (!isEditMode) return;
    e.dataTransfer.setData("id", id);
    e.dataTransfer.setData("kind", kind);
  };

  const handleDropItem = async (e: React.DragEvent) => {
    if (!isEditMode) return;
    e.preventDefault();
    const id = e.dataTransfer.getData("id");
    const kind = e.dataTransfer.getData("kind");
    if (!id || !kind) return;
    
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / zoom - 45) / 10) * 10;
    const y = Math.round(((e.clientY - rect.top) / zoom - 45) / 10) * 10;
    
    if (kind === 'machine') {
      const m = machines.find(mac => mac.id === id);
      const randW = m ? 80 + (m.name.length % 3) * 15 : 90;
      setLocalLayouts(p => { 
        const ex = p.find(l => l.id === id); 
        return ex ? p.map(l => l.id === id ? { ...l, x, y } : l) : [...p, { id, x, y, width: randW, height: 50, rotation: 0 }]; 
      });
    } else if (kind === 'prop') {
      try {
        await addFloorElement({
          type: id as any, x, y, width: 100, height: 100, rotation: 0, text: '', color: '#ffffff', opacity: 1
        });
        toast({ title: "Nesne Eklendi", description: "Fabrika nesnesi zemine yerleştirildi." });
      } catch (e) {
        console.error(e);
      }
    }
  };

  const handleRemoveProp = async (propId: string) => {
    await deleteFloorElement(propId);
    toast({ title: "Kaldırıldı", description: "Nesne zeminden kaldırıldı." });
  };

  const handleSave = async () => {
    await updateMachineLayout(localLayouts);
    toast({ title: "Başarılı", description: "Yerleşimler başarıyla güncellendi." });
  };

  const unplaced = filteredMachines.filter(m => !localLayouts.find(l => l.id === m.id));
  const filtered = unplaced.filter(m => m.name.toLowerCase().includes(searchTerm.toLowerCase()));

  const loaded = dataLoaded.machines && dataLoaded.machineLayouts;

  if (!loaded) return (
    <div className="flex h-screen w-full items-center justify-center bg-[#293649]">
      <Loader2 className="h-10 w-10 animate-spin text-sky-400" />
    </div>
  );

  return (
    <div className="relative flex h-[calc(100vh-80px)] w-full flex-col overflow-hidden rounded-xl border border-white/5 shadow-2xl bg-[#293649]">
      
      {/* ── HEADER ── */}
      <header className="flex items-center justify-between px-4 py-3 shrink-0 z-30 absolute top-0 w-full pointer-events-none">
        <div className="flex items-center gap-3 bg-slate-900/60 backdrop-blur-xl border border-white/10 p-2 pr-4 rounded-xl pointer-events-auto shadow-lg">
          <div className="size-8 rounded-lg bg-sky-100 flex items-center justify-center text-sky-700 shadow-inner">
            <Factory className="size-4" />
          </div>
          <div>
            <h2 className="text-[13px] font-black tracking-tight text-white uppercase leading-none">Fişek Fabrikası</h2>
            <p className="text-[8px] text-sky-300 font-bold tracking-[0.1em] uppercase mt-0.5">İzometrik Görünüm</p>
          </div>
        </div>
        
        <div className="pointer-events-auto hidden md:block">
          <StatsBar machines={filteredMachines} workOrders={workOrders} malfunctions={malfunctions} downtimes={downtimes} />
        </div>

        <div className="flex items-center gap-2 bg-slate-900/60 backdrop-blur-xl border border-white/10 p-1.5 rounded-xl pointer-events-auto shadow-lg">
          <div className="flex items-center gap-1.5 bg-white/10 rounded-lg px-2.5 py-1 border border-white/5">
            <span className="text-[9px] font-black text-slate-300 uppercase tracking-widest">Düzenleme Modu</span>
            <Switch checked={isEditMode} onCheckedChange={setEditMode} className="data-[state=checked]:bg-sky-500 scale-75 origin-right" />
          </div>
          
          <div className="flex items-center gap-1 bg-white/5 rounded-lg px-1.5 py-1 border border-white/5">
            <Button variant="ghost" size="icon" className="size-6 text-slate-400 hover:text-white rounded-md hover:bg-white/10" onClick={() => setZoom(p => Math.min(p + 0.1, 2))}><Plus className="size-3" /></Button>
            <span className="text-[10px] font-bold text-white w-8 text-center">{Math.round(zoom * 100)}%</span>
            <Button variant="ghost" size="icon" className="size-6 text-slate-400 hover:text-white rounded-md hover:bg-white/10" onClick={() => setZoom(p => Math.max(p - 0.1, 0.3))}><Minus className="size-3" /></Button>
          </div>
          
          {isEditMode && (
            <Button onClick={handleSave} className="h-8 px-3 gap-1.5 font-black text-[9px] uppercase tracking-widest rounded-lg bg-sky-500 hover:bg-sky-400 text-white shadow-lg ml-1">
              <Save className="size-3" /> Kaydet
            </Button>
          )}
        </div>
      </header>

      {/* ── BODY ── */}
      <div className="flex flex-1 overflow-hidden relative w-full h-full">
        {/* Edit Sidebar */}
        {isEditMode && (
          <aside className="w-64 bg-slate-900/90 backdrop-blur-2xl border-r border-white/10 z-20 flex flex-col pt-20 shadow-2xl">
            <div className="p-3 border-b border-white/10">
              <p className="text-[9px] text-sky-400 mb-2 leading-relaxed">
                Makineyi veya nesneyi haritaya sürükleyip bırakın. Haritadakileri seçip <strong className="text-white bg-white/20 px-1 py-0.5 rounded">Yön Tuşları</strong> ile hassas taşıyabilirsiniz.
              </p>
            </div>
            
            <ScrollArea className="flex-1">
              <div className="p-3">
                <Badge className="mb-2 bg-slate-800 text-slate-400 border-white/10 text-[9px]">Süslemeler (Harita Objesi)</Badge>
                <div className="grid grid-cols-2 gap-2 mb-4">
                  {AVAILABLE_PROPS.map(p => (
                    <div key={p.type} draggable onDragStart={e => handleDragStartItem(e, p.type, 'prop')}
                      className="border border-amber-500/20 rounded-lg bg-amber-900/20 hover:bg-amber-500/30 hover:border-amber-500/50 cursor-grab p-2 text-center shadow-md transition-all group">
                      <p.icon className="size-4 text-amber-500/70 mx-auto w-full group-hover:text-amber-400 transition-colors" />
                      <p className="text-[9px] text-amber-200/90 font-bold leading-tight mt-1 truncate">{p.name}</p>
                    </div>
                  ))}
                </div>

                <Badge className="mb-2 bg-slate-800 text-slate-400 border-white/10 text-[9px]">Yerleşmemiş Makineler</Badge>
                <div className="relative mb-2">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3 text-slate-400" />
                  <Input className="pl-7 h-8 text-[11px] bg-slate-800 border-white/10 text-white placeholder:text-slate-500 rounded-lg" placeholder="Makine Ara..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {filtered.map(m => (
                    <div key={m.id} draggable onDragStart={e => handleDragStartItem(e, m.id, 'machine')}
                      className="border border-white/10 rounded-lg bg-slate-800/80 hover:bg-sky-500/20 hover:border-sky-500/50 cursor-grab p-2 text-center shadow-md transition-all group">
                      <BoxIcon className="size-4 text-slate-500 mx-auto w-full group-hover:text-sky-400 transition-colors" />
                      <p className="text-[7px] text-sky-500 font-black uppercase truncate mt-1">{m.department}</p>
                      <p className="text-[9px] text-slate-200 font-bold leading-tight line-clamp-2">{m.name}</p>
                    </div>
                  ))}
                </div>
              </div>
            </ScrollArea>
          </aside>
        )}

        {/* ── 3D CANVAS ── */}
        <main className="flex-1 overflow-auto relative cursor-grab active:cursor-grabbing"
          onDragOver={e => e.preventDefault()} onDrop={handleDropItem}
          onClick={() => setSelectedId(null)}
        >
          {/* Confined Studio Backdrop */}
          <div className="absolute inset-0 z-0 bg-[#293649]">
            <div className="absolute inset-0 opacity-[0.25]" style={{
              backgroundImage: `linear-gradient(rgba(255,255,255,0.2) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.2) 1px, transparent 1px)`,
              backgroundSize: '100px 100px',
            }} />
          </div>

          {/* Centered/Scaled Container to prevent endless horizontal scrolling */}
          <div className="relative mx-auto mt-20 transition-transform duration-300 z-10"
            style={{ width: `${CANVAS_WIDTH}px`, height: `${CANVAS_HEIGHT}px`, transform: `scale(${zoom})`, transformOrigin: 'top center' }}>
            
            {/* The ground platform */}
            <div className="absolute inset-0 border border-white/10 rounded-[40px] bg-sky-900/10 shadow-[inset_0_0_100px_rgba(0,0,0,0.3)] pointer-events-none" />

            {/* DYNAMIC PROPS */}
            {localProps.map(prop => (
              <div key={prop.id} draggable={isEditMode}
                onDragStart={e => handleDragStartItem(e, prop.id, 'prop')}
                className="absolute transition-all duration-75 group" style={{ left: prop.x, top: prop.y, zIndex: selectedId === prop.id ? 45 : 5 }}
              >
                <IsoProp 
                  type={prop.type} isSelected={selectedId === prop.id} 
                  onClick={() => setSelectedId(selectedId === prop.id ? null : prop.id)}
                  isEditMode={isEditMode} onRemove={() => handleRemoveProp(prop.id)}
                />
              </div>
            ))}

            {/* DYNAMIC MACHINES */}
            {filteredMachines.map(machine => {
              const layout = localLayouts.find(l => l.id === machine.id);
              if (!layout) return null;
              
              const w = layout.width || 90;
              const h = layout.height || 45;

              return (
                <div key={machine.id} draggable={isEditMode}
                  onDragStart={e => handleDragStartItem(e, machine.id, 'machine')}
                  className="absolute transition-all duration-75" style={{ left: layout.x, top: layout.y, zIndex: selectedId === machine.id ? 50 : 10 }}
                >
                  <IsoBuilding
                    machine={machine} isSelected={selectedId === machine.id}
                    onClick={() => setSelectedId(selectedId === machine.id ? null : machine.id)}
                    isEditMode={isEditMode} onRemove={() => { setLocalLayouts(p => p.filter(l => l.id !== machine.id)); if (selectedId === machine.id) setSelectedId(null); }}
                    userMap={userMap} hasMalfunction={malfMap.has(machine.name)} hasDowntime={downMap.has(machine.name)}
                    width={w} height={h} depth={50} fetchEntries={fetchProductionEntriesForMachine}
                    malfunctions={malfunctions} downtimes={downtimes}
                  />
                </div>
              );
            })}
          </div>
        </main>
      </div>
    </div>
  );
}
