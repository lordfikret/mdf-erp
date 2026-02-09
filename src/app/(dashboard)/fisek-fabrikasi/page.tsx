"use client"

import * as React from "react"
import Image from "next/image"
import { useStore, type Machine, type MachineLayout, type User, type FloorElement } from "@/lib/store"
import {
  Card,
  CardContent,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { Slider } from "@/components/ui/slider"
import {
  Search,
  Save,
  Plus,
  Minus,
  X,
  Factory,
  LayoutGrid,
  Move,
  Type,
  Square,
  Circle,
  Type as LineIcon,
  Eraser,
  Loader2,
  Truck,
  Box as BoxIcon,
  Play,
  Layers,
  ArrowRightLeft
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { subDays, startOfDay, format } from "date-fns"
import { tr } from "date-fns/locale"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Tooltip as ChartTooltip, ResponsiveContainer } from "recharts"
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart"
import Link from "next/link"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import placeholderImages from "@/app/lib/placeholder-images.json"

const GRID_SIZE = 40;
const CANVAS_WIDTH = 2400;
const CANVAS_HEIGHT = 1600;

const TrafficLight = ({ status }: { status: string }) => {
    const isOk = status === 'Aktif';
    return (
        <div className="flex flex-col gap-1 bg-slate-800 p-1 rounded-sm border border-slate-600 shadow-lg scale-75">
            <div className={cn("w-3 h-3 rounded-full border border-black/40", !isOk ? "bg-red-500 shadow-[0_0_12px_#ef4444] animate-pulse" : "bg-red-900/30")} />
            <div className="w-3 h-3 rounded-full border border-black/40 bg-yellow-900/30" />
            <div className={cn("w-3 h-3 rounded-full border border-black/40", isOk ? "bg-green-500 shadow-[0_0_12px_#22c55e]" : "bg-green-900/30")} />
        </div>
    );
};

const MachineCube = ({ machine, isSelected, onClick }: { machine: Machine, isSelected: boolean, onClick: () => void }) => {
    const defaultImage = placeholderImages.machine3d.url;
    
    return (
        <div 
            className={cn("relative group cursor-pointer transition-all", isSelected && "z-50 scale-105")}
            style={{ width: '80px', height: '80px' }}
            onClick={(e) => { e.stopPropagation(); onClick(); }}
        >
            {/* Tabela Style Name */}
            <div className="absolute -top-10 left-1/2 -translate-x-1/2 z-50">
                <div className="bg-orange-50 border-2 border-slate-800 shadow-[2px_2px_0px_rgba(0,0,0,0.8)] px-3 py-1 rounded-sm relative">
                    <div className="absolute top-0.5 left-0.5 w-1 h-1 bg-slate-400 rounded-full" />
                    <div className="absolute top-0.5 right-0.5 w-1 h-1 bg-slate-400 rounded-full" />
                    <div className="absolute bottom-0.5 left-0.5 w-1 h-1 bg-slate-400 rounded-full" />
                    <div className="absolute bottom-0.5 right-0.5 w-1 h-1 bg-slate-400 rounded-full" />
                    
                    <span className="text-slate-900 text-[10px] font-black whitespace-nowrap block tracking-tighter">
                        {machine.name.toUpperCase()}
                    </span>
                </div>
                <div className="w-0.5 h-3 bg-slate-800 mx-auto" />
            </div>

            {/* Traffic Light Icon */}
            <div className="absolute -right-6 top-2 z-40">
                <TrafficLight status={machine.status} />
            </div>

            {/* Visual */}
            <div className="relative w-full h-full rounded-lg overflow-hidden border-2 border-slate-200 bg-white shadow-xl group-hover:border-primary/50 transition-colors transform perspective-1000 rotateX-10 rotateY--10">
                <Image 
                    src={machine.imageUrl || defaultImage}
                    data-ai-hint={placeholderImages.machine3d.hint}
                    alt={machine.name}
                    fill
                    className="object-cover"
                />
                {machine.status !== 'Aktif' && (
                    <div className="absolute inset-0 bg-red-500/10 mix-blend-multiply" />
                )}
            </div>

            <div className="absolute bottom-[-5px] left-2 right-2 h-2 bg-black/20 blur-sm rounded-full -z-10"></div>
            {isSelected && <div className="absolute inset-[-10px] border-2 border-primary rounded-xl animate-pulse opacity-50"></div>}
        </div>
    );
};

const RealisticPersonnel = ({ color }: { color: string }) => (
    <div className="relative group w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-xl" style={{ filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.3))' }}>
            <path d="M32 8c-4.4 0-8 3.6-8 8s3.6 8 8 8 8-3.6 8-8-3.6-8-8-8z" fill="#f59e0b" />
            <path d="M32 12c-2.2 0-4 1.8-4 4s1.8 4 4 4 4-1.8 4-4-1.8-4-4-4z" fill="#ffe0b2" />
            <path d="M20 24h24v16H20z" fill={color} />
            <path d="M24 24v16M40 24v16" stroke="white" strokeWidth="2" strokeDasharray="2 2" />
            <path d="M22 24l-4 12M42 24l4 12" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
            <path d="M26 40v16M38 40v16" stroke="#1e293b" strokeWidth="6" strokeLinecap="round" />
            <path d="M24 56h4M36 56h4" stroke="black" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-[60%] h-[15%] bg-black/20 blur-[3px] rounded-full" />
    </div>
);

const RealisticForklift = ({ color }: { color: string }) => (
    <div className="relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 120 80" className="w-full h-full drop-shadow-2xl" transform="scale(-1, 1)">
            <g transform="translate(0, 0)">
                <rect x="20" y="40" width="80" height="25" rx="4" fill={color} />
                <rect x="20" y="60" width="80" height="5" fill="#1e293b" />
                <path d="M40 40 L45 15 H75 L80 40" fill="none" stroke="#334155" strokeWidth="3" />
                <rect x="45" y="15" width="30" height="5" fill="#334155" />
                <rect x="95" y="10" width="4" height="55" fill="#475569" />
                <rect x="95" y="45" width="20" height="3" fill="#94a3b8" />
                <circle cx="35" cy="65" r="8" fill="#0f172a" />
                <circle cx="35" cy="65" r="4" fill="#475569" />
                <circle cx="85" cy="65" r="8" fill="#0f172a" />
                <circle cx="85" cy="65" r="4" fill="#475569" />
                <rect x="25" y="45" width="10" height="5" fill="#fbbf24" opacity="0.8" />
            </g>
        </svg>
        <div className="absolute bottom-1 w-full h-1 bg-[repeating-linear-gradient(45deg,black,black_4px,#fbce07_4px,#fbce07_8px)] opacity-50" />
    </div>
);

const RealisticPallet = ({ color }: { color: string }) => (
    <div className="relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-xl">
            <rect x="5" y="80" width="90" height="6" fill="#8B4513" rx="1" />
            <rect x="10" y="86" width="10" height="8" fill="#5D2E0A" />
            <rect x="45" y="86" width="10" height="8" fill="#5D2E0A" />
            <rect x="80" y="86" width="10" height="8" fill="#5D2E0A" />
            <rect x="5" y="94" width="90" height="4" fill="#8B4513" rx="1" />
            <rect x="10" y="45" width="38" height="35" fill={color} stroke="rgba(0,0,0,0.2)" strokeWidth="1" rx="2" />
            <rect x="52" y="45" width="38" height="35" fill={color} stroke="rgba(0,0,0,0.2)" strokeWidth="1" rx="2" />
            <rect x="15" y="10" width="38" height="35" fill={color} stroke="rgba(0,0,0,0.2)" strokeWidth="1" rx="2" />
            <rect x="57" y="10" width="38" height="35" fill={color} stroke="rgba(0,0,0,0.2)" strokeWidth="1" rx="2" />
            <rect x="10" y="60" width="38" height="4" fill="rgba(0,0,0,0.1)" />
            <rect x="52" y="60" width="38" height="4" fill="rgba(0,0,0,0.1)" />
            <rect x="15" y="25" width="38" height="4" fill="rgba(0,0,0,0.1)" />
            <rect x="57" y="25" width="38" height="4" fill="rgba(0,0,0,0.1)" />
        </svg>
    </div>
);

const RealisticConveyor = ({ color }: { color: string }) => (
    <div className="relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 200 40" className="w-full h-full drop-shadow-lg" preserveAspectRatio="none">
            {/* Base Structure */}
            <rect x="0" y="30" width="200" height="10" fill="#334155" />
            <rect x="0" y="5" width="200" height="25" rx="5" fill="#1e293b" />
            
            {/* Static Rollers */}
            {[10, 30, 50, 70, 90, 110, 130, 150, 170, 190].map((x, i) => (
                <circle key={i} cx={x} cy="17.5" r="6" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
            ))}
            
            {/* Animated Belt Top Surface */}
            <line 
                x1="5" y1="10" x2="195" y2="10" 
                stroke="#000" strokeWidth="2" 
                strokeOpacity="0.4"
            />
            <line 
                x1="5" y1="10" x2="195" y2="10" 
                stroke={color} strokeWidth="2" 
                strokeDasharray="8,8" 
                className="conveyor-belt-animated"
            />

            {/* Side Rails */}
            <rect x="0" y="2" width="200" height="4" fill={color} opacity="0.8" />
            <rect x="0" y="34" width="200" height="4" fill={color} opacity="0.8" />
        </svg>
    </div>
);

export default function FisekFabrikasiPage() {
  const { 
    machines, 
    productionEntries, 
    floorElements,
    fetchMachines, 
    fetchRecentProductionEntries, 
    fetchMachineLayouts, 
    fetchFloorElements,
    updateMachineLayout,
    addFloorElement,
    updateFloorElement,
    deleteFloorElement,
    machineLayouts
  } = useStore();
  const { toast } = useToast();

  const [isEditMode, setEditMode] = React.useState(false);
  const [selectedMachineId, setSelectedMachineId] = React.useState<string | null>(null);
  const [selectedElementId, setSelectedElementId] = React.useState<string | null>(null);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [zoom, setZoom] = React.useState(0.8);
  const [localLayouts, setLocalLayouts] = React.useState<MachineLayout[]>([]);

  const workspaceRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    fetchMachines();
    fetchRecentProductionEntries({ days: 10 });
    fetchMachineLayouts();
    fetchFloorElements();
  }, [fetchMachines, fetchRecentProductionEntries, fetchMachineLayouts, fetchFloorElements]);

  React.useEffect(() => {
    setLocalLayouts(machineLayouts);
  }, [machineLayouts]);

  const selectedMachine = React.useMemo(() => machines.find(m => m.id === selectedMachineId), [machines, selectedMachineId]);
  const selectedElement = React.useMemo(() => floorElements.find(e => e.id === selectedElementId), [floorElements, selectedElementId]);
  
  const weeklyProduction = React.useMemo(() => {
    if (!selectedMachine) return 0;
    const sevenDaysAgo = startOfDay(subDays(new Date(), 7));
    return productionEntries
        .filter(e => e.machine === selectedMachine.name && new Date(e.queryTimestamp) >= sevenDaysAgo)
        .reduce((sum, e) => {
            const primaryVal = Number(e.metrics[selectedMachine.metricDefinitions.find(d => d.role === 'primary')?.name || '']) || 0;
            return sum + primaryVal;
        }, 0);
  }, [selectedMachine, productionEntries]);

  const chartData = React.useMemo(() => {
    if (!selectedMachine) return [];
    const days = [];
    for (let i = 6; i >= 0; i--) {
        const d = subDays(new Date(), i);
        const dayLabel = format(d, 'EEE', { locale: tr });
        const dayEntries = productionEntries.filter(e => 
            e.machine === selectedMachine.name && 
            format(new Date(e.queryTimestamp), 'yyyy-MM-dd') === format(d, 'yyyy-MM-dd')
        );
        const total = dayEntries.reduce((sum, e) => {
            const primaryVal = Number(e.metrics[selectedMachine.metricDefinitions.find(d => d.role === 'primary')?.name || '']) || 0;
            return sum + primaryVal;
        }, 0);
        days.push({ name: dayLabel, total });
    }
    return days;
  }, [selectedMachine, productionEntries]);

  const handleDragStart = (e: React.DragEvent, id: string, type: 'machine' | 'element') => {
    if (!isEditMode) return;
    e.dataTransfer.setData("id", id);
    e.dataTransfer.setData("type", type);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDrop = (e: React.DragEvent) => {
    if (!isEditMode) return;
    e.preventDefault();
    const id = e.dataTransfer.getData("id");
    const type = e.dataTransfer.getData("type");
    if (!id) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const scrollLeft = e.currentTarget.scrollLeft;
    const scrollTop = e.currentTarget.scrollTop;
    
    const x = Math.round((e.clientX - rect.left + scrollLeft - (40 * zoom)) / (GRID_SIZE * zoom)) * GRID_SIZE;
    const y = Math.round((e.clientY - rect.top + scrollTop - (40 * zoom)) / (GRID_SIZE * zoom)) * GRID_SIZE;

    if (type === 'machine') {
        setLocalLayouts(prev => {
            const existing = prev.find(l => l.id === id);
            if (existing) {
                return prev.map(l => l.id === id ? { ...l, x, y } : l);
            }
            return [...prev, { id, x, y }];
        });
    } else if (type === 'element') {
        updateFloorElement(id, { x, y });
    }
  };

  const handleSaveLayout = async () => {
    await updateMachineLayout(localLayouts);
    toast({ title: "Başarılı", description: "Fabrika yerleşimi kaydedildi." });
  };

  const handleRemoveFromLayout = (id: string) => {
    if (!isEditMode) return;
    setLocalLayouts(prev => prev.filter(l => l.id !== id));
    if (selectedMachineId === id) setSelectedMachineId(null);
  };

  const handleAddElement = (type: FloorElement['type'], isRounded: boolean = false) => {
      const defaults = {
          text: { width: 200, height: 40, text: 'Yeni Metin', fontSize: 24, color: '#000000', borderRadius: 0 },
          square: { width: 160, height: 160, color: '#3b82f6', borderRadius: isRounded ? 20 : 0 },
          circle: { width: 120, height: 120, color: '#ef4444', borderRadius: 1000 },
          ellipse: { width: 200, height: 100, color: '#10b981', borderRadius: 1000 },
          line: { width: 400, height: 4, color: '#94a3b8', borderRadius: 0 },
          personnel: { width: 40, height: 40, color: '#3b82f6', borderRadius: 0, animationSpeed: 5 },
          forklift: { width: 80, height: 60, color: '#facc15', borderRadius: 0, animationSpeed: 10 },
          box: { width: 60, height: 60, color: '#d97706', borderRadius: 0 },
          pallet: { width: 80, height: 80, color: '#d97706', borderRadius: 0 },
          conveyor: { width: 200, height: 40, color: '#94a3b8', borderRadius: 0 }
      };
      
      const elementDefaults = (defaults as any)[type];
      addFloorElement({
          type,
          x: 400,
          y: 400,
          rotation: 0,
          opacity: 1,
          ...elementDefaults
      } as any);
  };

  const unplacedMachines = machines.filter(m => !localLayouts.find(l => l.id === m.id));
  const filteredUnplaced = unplacedMachines.filter(m => 
    m.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    m.department.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="relative flex h-[calc(100vh-120px)] w-full flex-col overflow-hidden bg-slate-50 rounded-xl border shadow-inner">
      <header className="flex items-center justify-between border-b bg-white px-6 py-3 shrink-0 z-30 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="size-8 rounded bg-primary flex items-center justify-center text-white">
            <Factory className="size-5" />
          </div>
          <div>
            <h2 className="text-lg font-black tracking-tight">Fişek Fabrikası Planı</h2>
            <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Canlı Endüstriyel Teknik Şema</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 bg-slate-100 rounded-full px-4 py-1.5 border border-slate-200">
            <span className="text-xs font-black text-slate-500 uppercase tracking-widest">Düzenleme Modu</span>
            <Switch checked={isEditMode} onCheckedChange={setEditMode} />
          </div>
          
          <div className="flex gap-2">
            <Button variant="outline" size="icon" onClick={() => setZoom(prev => Math.min(prev + 0.1, 2))} className="rounded-full shadow-sm"><Plus className="size-4"/></Button>
            <Button variant="outline" size="icon" onClick={() => setZoom(prev => Math.max(prev - 0.1, 0.2))} className="rounded-full shadow-sm"><Minus className="size-4"/></Button>
            {isEditMode && <Button onClick={handleSaveLayout} className="gap-2 shadow-md bg-primary hover:bg-primary/90 font-black text-xs uppercase tracking-widest"><Save className="size-4"/> Planı Kaydet</Button>}
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden relative">
        
        {isEditMode && (
            <aside className="w-80 bg-white border-r border-slate-200 z-20 flex flex-col shadow-2xl animate-in slide-in-from-left duration-300">
                <Tabs defaultValue="machines" className="flex flex-1 flex-col">
                    <TabsList className="grid w-full grid-cols-2 rounded-none h-12">
                        <TabsTrigger value="machines" className="text-xs font-black uppercase">Makineler</TabsTrigger>
                        <TabsTrigger value="elements" className="text-xs font-black uppercase">Öğe Ekle</TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="machines" className="flex-1 flex flex-col m-0">
                        <div className="p-6 border-b bg-slate-50/50">
                            <h3 className="font-black text-xs flex items-center gap-2 text-slate-700 uppercase tracking-widest">
                                <LayoutGrid className="size-4 text-primary" /> Makine Deposu
                            </h3>
                            <div className="relative mt-4">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                                <Input 
                                    className="pl-10 h-10 text-xs rounded-lg border-slate-200 bg-white focus:ring-primary shadow-sm" 
                                    placeholder="Makine ara..." 
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                        </div>
                        <ScrollArea className="flex-1">
                            <div className="p-4 grid grid-cols-1 gap-3">
                                {filteredUnplaced.map(machine => (
                                    <div 
                                        key={machine.id}
                                        draggable
                                        onDragStart={(e) => handleDragStart(e, machine.id, 'machine')}
                                        className="p-4 border border-slate-100 rounded-xl bg-white hover:border-primary hover:shadow-lg cursor-grab active:cursor-grabbing transition-all group relative overflow-hidden"
                                    >
                                        <div className="absolute top-0 right-0 p-1 opacity-10 group-hover:opacity-100 transition-opacity">
                                            <Move className="size-4 text-primary" />
                                        </div>
                                        <div className="flex flex-col gap-2">
                                            <Badge variant="outline" className="w-fit text-[9px] font-black py-0 px-1.5 bg-slate-50 text-slate-500 uppercase border-slate-200">{machine.department}</Badge>
                                            <p className="font-black text-xs text-slate-800 tracking-tight">{machine.name.toUpperCase()}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </ScrollArea>
                    </TabsContent>

                    <TabsContent value="elements" className="flex-1 flex flex-col m-0">
                        <ScrollArea className="flex-1">
                            <div className="p-6 space-y-6">
                                <div>
                                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Temel Öğeler</h4>
                                    <div className="grid grid-cols-2 gap-3">
                                        <Button variant="outline" className="flex-col h-20 gap-2 border-dashed" onClick={() => handleAddElement('text')}>
                                            <Type className="size-5" /> <span className="text-[10px] font-black uppercase">Yazı</span>
                                        </Button>
                                        <Button variant="outline" className="flex-col h-20 gap-2 border-dashed" onClick={() => handleAddElement('line')}>
                                            <LineIcon className="size-5" /> <span className="text-[10px] font-black uppercase">Çizgi</span>
                                        </Button>
                                        <Button variant="outline" className="flex-col h-20 gap-2 border-dashed" onClick={() => handleAddElement('square')}>
                                            <Square className="size-5" /> <span className="text-[10px] font-black uppercase">Kare</span>
                                        </Button>
                                        <Button variant="outline" className="flex-col h-20 gap-2 border-dashed" onClick={() => handleAddElement('square', true)}>
                                            <Square className="size-5" /> <span className="text-[10px] font-black uppercase text-center">Yuvarlak Kare</span>
                                        </Button>
                                        <Button variant="outline" className="flex-col h-20 gap-2 border-dashed" onClick={() => handleAddElement('ellipse')}>
                                            <Circle className="size-5" /> <span className="text-[10px] font-black uppercase">Elips / Daire</span>
                                        </Button>
                                    </div>
                                </div>
                                
                                <div>
                                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Canlı Figürler</h4>
                                    <div className="grid grid-cols-2 gap-3">
                                        <Button variant="outline" className="flex-col h-24 gap-2 border-dashed bg-blue-50/50" onClick={() => handleAddElement('personnel')}>
                                            <RealisticPersonnel color="#3b82f6" />
                                            <span className="text-[10px] font-black uppercase">Personel</span>
                                        </Button>
                                        <Button variant="outline" className="flex-col h-24 gap-2 border-dashed bg-yellow-50/50" onClick={() => handleAddElement('forklift')}>
                                            <RealisticForklift color="#facc15" />
                                            <span className="text-[10px] font-black uppercase">Forklift</span>
                                        </Button>
                                        <Button variant="outline" className="flex-col h-24 gap-2 border-dashed bg-orange-50/50" onClick={() => handleAddElement('box')}>
                                            <div className="relative flex flex-col items-center">
                                                <BoxIcon className="size-8 text-orange-600 drop-shadow-md" />
                                                <BoxIcon className="size-6 mt-[-12px] opacity-80" />
                                            </div>
                                            <span className="text-[10px] font-black uppercase">Koli</span>
                                        </Button>
                                        <Button variant="outline" className="flex-col h-24 gap-2 border-dashed bg-amber-50/50" onClick={() => handleAddElement('pallet')}>
                                            <div className="relative flex flex-col items-center">
                                                <Layers className="size-8 text-amber-700 drop-shadow-md" />
                                            </div>
                                            <span className="text-[10px] font-black uppercase text-center leading-tight">Paletli Ürün</span>
                                        </Button>
                                        <Button variant="outline" className="flex-col h-24 gap-2 border-dashed bg-slate-50/50" onClick={() => handleAddElement('conveyor')}>
                                            <RealisticConveyor color="#94a3b8" />
                                            <span className="text-[10px] font-black uppercase">Konveyör</span>
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        </ScrollArea>
                    </TabsContent>
                </Tabs>
            </aside>
        )}

        <div 
            ref={workspaceRef}
            className="flex-1 overflow-auto bg-white relative scrollbar-hide" 
            onDragOver={(e) => e.preventDefault()} 
            onDrop={handleDrop} 
            onClick={() => { setSelectedMachineId(null); setSelectedElementId(null); }}
        >
            <div 
                className="relative bg-white transition-transform duration-300 origin-top-left"
                style={{ 
                    width: `${CANVAS_WIDTH}px`, 
                    height: `${CANVAS_HEIGHT}px`, 
                    transform: `scale(${zoom})`,
                    backgroundImage: `linear-gradient(to right, rgba(0, 0, 0, 0.05) 1px, transparent 1px), linear-gradient(rgba(0, 0, 0, 0.05) 1px, transparent 1px)`,
                    backgroundSize: '40px 40px'
                }}
            >
                {floorElements.map(el => {
                    const targetLayout = el.targetId ? localLayouts.find(l => l.id === el.targetId) : null;
                    const deltaX = targetLayout ? targetLayout.x - el.x : 0;
                    const deltaY = targetLayout ? targetLayout.y - el.y : 0;
                    
                    return (
                        <div 
                            key={el.id}
                            draggable={isEditMode}
                            onDragStart={(e) => handleDragStart(e, el.id, 'element')}
                            onClick={(e) => { e.stopPropagation(); setSelectedElementId(el.id); setSelectedMachineId(null); }}
                            className={cn(
                                "absolute transition-all cursor-pointer", 
                                selectedElementId === el.id && "ring-2 ring-primary ring-offset-2 z-50",
                                el.targetId && "moving-element"
                            )}
                            style={{
                                left: `${el.x}px`,
                                top: `${el.y}px`,
                                width: `${el.width}px`,
                                height: `${el.height}px`,
                                transform: `rotate(${el.rotation}deg)`,
                                opacity: el.opacity,
                                borderRadius: el.type === 'circle' ? '50%' : el.type === 'ellipse' ? '100%' : `${el.borderRadius || 0}px`,
                                border: (el.type === 'square' || el.type === 'circle' || el.type === 'ellipse') 
                                    ? `4px solid ${el.color}` 
                                    : 'none',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxSizing: 'border-box',
                                // Custom animation variables
                                "--target-x": `${deltaX}px`,
                                "--target-y": `${deltaY}px`,
                                animationDuration: `${el.animationSpeed || 10}s`
                            } as React.CSSProperties}
                        >
                            {el.type === 'text' && (
                                <span style={{ fontSize: `${el.fontSize}px`, color: el.color, fontBold: 'bold', whiteSpace: 'nowrap' }}>{el.text}</span>
                            )}
                            {el.type === 'line' && (
                                <div style={{ width: '100%', height: '100%', backgroundColor: el.color }} />
                            )}
                            {el.type === 'personnel' && (
                                <RealisticPersonnel color={el.color} />
                            )}
                            {el.type === 'forklift' && (
                                <RealisticForklift color={el.color} />
                            )}
                            {el.type === 'box' && (
                                <div className="relative w-full h-full flex flex-col gap-[-4px] items-center justify-center">
                                    <BoxIcon style={{ color: el.color }} className="w-[80%] h-[80%] drop-shadow-md" />
                                    <BoxIcon style={{ color: el.color }} className="w-[60%] h-[60%] mt-[-15%] opacity-80" />
                                </div>
                            )}
                            {el.type === 'pallet' && (
                                <RealisticPallet color={el.color} />
                            )}
                            {el.type === 'conveyor' && (
                                <RealisticConveyor color={el.color} />
                            )}
                        </div>
                    );
                })}

                {machines.map(machine => {
                    const layout = localLayouts.find(l => l.id === machine.id);
                    if (!layout) return null; 
                    return (
                        <div 
                            key={machine.id}
                            draggable={isEditMode}
                            onDragStart={(e) => handleDragStart(e, machine.id, 'machine')}
                            className="absolute transition-all group"
                            style={{ left: `${layout.x}px`, top: `${layout.y}px`, zIndex: 10 }}
                        >
                            {isEditMode && (
                                <Button 
                                    variant="destructive" size="icon" 
                                    className="absolute -top-6 -left-6 size-6 rounded-full z-[100] shadow-2xl opacity-0 group-hover:opacity-100 transition-opacity"
                                    onClick={(e) => { e.stopPropagation(); handleRemoveFromLayout(machine.id); }}
                                ><X className="size-3" /></Button>
                            )}
                            <MachineCube 
                                machine={machine}
                                isSelected={selectedMachineId === machine.id}
                                onClick={() => { setSelectedMachineId(machine.id); setSelectedElementId(null); }}
                            />
                        </div>
                    );
                })}

                <div className="absolute top-4 left-4 text-[12px] font-black text-slate-200 select-none uppercase tracking-[0.2em]">
                    Medef Defence Production Floor
                </div>
            </div>
        </div>

        <aside className={cn(
            "w-[450px] bg-white border-l border-slate-200 shadow-[-20px_0_50px_rgba(0,0,0,0.05)] z-20 flex flex-col transition-transform duration-500 absolute right-0 top-0 h-full",
            (!selectedMachineId && !selectedElementId) && "translate-x-full"
        )}>
            {selectedMachine && (
                <>
                    <div className="p-8 border-b border-slate-100 flex justify-between items-start bg-slate-50/50">
                        <div>
                            <Badge className="mb-3 bg-primary text-white font-black px-2.5 py-0.5 h-6 text-[10px] uppercase tracking-widest">{selectedMachine.department}</Badge>
                            <h2 className="text-3xl font-black text-slate-900 tracking-tighter leading-none">{selectedMachine.name.toUpperCase()}</h2>
                        </div>
                        <Button variant="ghost" size="icon" onClick={() => setSelectedMachineId(null)} className="rounded-full size-10"><X className="size-5 text-slate-400"/></Button>
                    </div>

                    <ScrollArea className="flex-1">
                        <div className="p-8 space-y-10">
                            <div className="grid grid-cols-2 gap-6">
                                <Card className="bg-green-50 border-green-100 shadow-none rounded-2xl">
                                    <CardContent className="p-6">
                                        <p className="text-[10px] font-black text-green-600 uppercase tracking-widest">Haftalık Üretim</p>
                                        <p className="text-3xl font-black text-green-700 mt-2 tracking-tighter">{weeklyProduction.toLocaleString()}</p>
                                    </CardContent>
                                </Card>
                                <Card className="bg-blue-50 border-blue-100 shadow-none rounded-2xl">
                                    <CardContent className="p-6">
                                        <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest">Durum</p>
                                        <Badge variant={selectedMachine.status === 'Aktif' ? 'default' : 'destructive'} className="mt-2 h-8 px-4 text-sm font-black uppercase">
                                            {selectedMachine.status}
                                        </Badge>
                                    </CardContent>
                                </Card>
                            </div>

                            <div className="space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Görsel Ayarları</h4>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold">Makine Görseli (URL)</Label>
                                    <Input 
                                        value={selectedMachine.imageUrl || ""} 
                                        onChange={(e) => useStore.getState().updateMachine(selectedMachine.id, { imageUrl: e.target.value })}
                                        placeholder="https://.../machine.png"
                                    />
                                    <p className="text-[10px] text-muted-foreground italic">Görsel girmezseniz varsayılan 3D model gösterilir.</p>
                                </div>
                            </div>

                            <div className="space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400">7 Günlük Performans</h4>
                                <div className="h-56 w-full bg-slate-50 rounded-2xl border border-slate-100 p-6 shadow-inner">
                                    <ChartContainer config={{ total: { label: "Üretim", color: "hsl(var(--primary))" } }}>
                                        <ResponsiveContainer width="100%" height="100%">
                                            <BarChart data={chartData}>
                                                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#e2e8f0" />
                                                <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} stroke="#94a3b8" />
                                                <YAxis fontSize={10} tickLine={false} axisLine={false} stroke="#94a3b8" />
                                                <ChartTooltip content={<ChartTooltipContent />} />
                                                <Bar dataKey="total" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </ChartContainer>
                                </div>
                            </div>
                        </div>
                    </ScrollArea>

                    <div className="p-8 border-t border-slate-100 bg-slate-50/50 flex gap-4">
                        <Button className="flex-1 h-14 font-black text-xs uppercase tracking-widest shadow-lg border-2" variant="outline" asChild>
                            <Link href="/machines">Teknik Dosya</Link>
                        </Button>
                        <Button className="flex-1 h-14 font-black text-xs uppercase tracking-widest shadow-lg bg-primary hover:bg-primary/90" asChild>
                            <Link href="/maintenance">Arıza Bildir</Link>
                        </Button>
                    </div>
                </>
            )}

            {selectedElement && (
                <>
                    <div className="p-8 border-b border-slate-100 flex justify-between items-start bg-slate-50/50">
                        <div>
                            <Badge className="mb-3 bg-slate-900 text-white font-black px-2.5 py-0.5 h-6 text-[10px] uppercase tracking-widest">Öğe Düzenle</Badge>
                            <h2 className="text-3xl font-black text-slate-900 tracking-tighter leading-none">{selectedElement.type.toUpperCase()}</h2>
                        </div>
                        <Button variant="ghost" size="icon" onClick={() => setSelectedElementId(null)} className="rounded-full size-10"><X className="size-5 text-slate-400"/></Button>
                    </div>

                    <ScrollArea className="flex-1">
                        <div className="p-8 space-y-6">
                            {(selectedElement.type === 'personnel' || selectedElement.type === 'forklift') && (
                                <div className="space-y-4 p-4 border rounded-xl bg-primary/5 border-primary/10">
                                    <h4 className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-2">
                                        <Play className="size-3" /> Hareket Görevi Atama
                                    </h4>
                                    <div className="space-y-2">
                                        <Label className="text-[10px] font-bold">Hedef Makine</Label>
                                        <Select 
                                            value={selectedElement.targetId || "none"} 
                                            onValueChange={(val) => updateFloorElement(selectedElement.id, { targetId: val === "none" ? undefined : val })}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder="Makine Seç..." />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="none">Hareketsiz (Sabit)</SelectItem>
                                                {machines.map(m => (
                                                    <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <div className="flex justify-between">
                                            <Label className="text-[10px] font-bold">Hareket Hızı</Label>
                                            <span className="text-[10px] font-mono">{selectedElement.animationSpeed || 10}s</span>
                                        </div>
                                        <Slider 
                                            min={2} max={30} step={1} 
                                            value={[selectedElement.animationSpeed || 10]} 
                                            onValueChange={([val]) => updateFloorElement(selectedElement.id, { animationSpeed: val })} 
                                        />
                                    </div>
                                </div>
                            )}

                            {selectedElement.type === 'text' && (
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Metin İçeriği</Label>
                                    <Textarea 
                                        value={selectedElement.text} 
                                        onChange={(e) => updateFloorElement(selectedElement.id, { text: e.target.value })}
                                        className="font-bold text-lg"
                                    />
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Genişlik (px)</Label>
                                    <Input type="number" value={selectedElement.width} onChange={(e) => updateFloorElement(selectedElement.id, { width: parseInt(e.target.value) })} />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Yükseklik (px)</Label>
                                    <Input type="number" value={selectedElement.height} onChange={(e) => updateFloorElement(selectedElement.id, { height: parseInt(e.target.value) })} />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Döndürme (Derece)</Label>
                                    <Input type="number" value={selectedElement.rotation} onChange={(e) => updateFloorElement(selectedElement.id, { rotation: parseInt(e.target.value) })} />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Şeffaflık</Label>
                                    <Input type="number" step="0.1" min="0" max="1" value={selectedElement.opacity} onChange={(e) => updateFloorElement(selectedElement.id, { opacity: parseFloat(e.target.value) })} />
                                </div>
                            </div>

                            {(selectedElement.type === 'square' || selectedElement.type === 'box' || selectedElement.type === 'pallet' || selectedElement.type === 'conveyor') && (
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Köşe Yumuşatma (Radius)</Label>
                                    <Slider 
                                        min={0} max={100} step={1} 
                                        value={[selectedElement.borderRadius || 0]} 
                                        onValueChange={([val]) => updateFloorElement(selectedElement.id, { borderRadius: val })} 
                                    />
                                </div>
                            )}

                            {selectedElement.type === 'text' && (
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Font Boyutu</Label>
                                    <Input type="number" value={selectedElement.fontSize} onChange={(e) => updateFloorElement(selectedElement.id, { fontSize: parseInt(e.target.value) })} />
                                </div>
                            )}

                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Renk</Label>
                                <div className="flex gap-2 items-center">
                                    <Input type="color" value={selectedElement.color} onChange={(e) => updateFloorElement(selectedElement.id, { color: e.target.value })} className="w-12 h-12 p-1" />
                                    <Input value={selectedElement.color} onChange={(e) => updateFloorElement(selectedElement.id, { color: e.target.value })} className="flex-1 font-mono uppercase" />
                                </div>
                            </div>
                        </div>
                    </ScrollArea>

                    <div className="p-8 border-t border-slate-100 bg-slate-50/50 flex gap-4">
                        <Button className="flex-1 h-14 font-black text-xs uppercase tracking-widest shadow-lg bg-destructive hover:bg-destructive/90 text-white" onClick={() => { deleteFloorElement(selectedElement.id); setSelectedElementId(null); }}>
                            <Eraser className="mr-2 size-4" /> Öğeyi Sil
                        </Button>
                    </div>
                </>
            )}
        </aside>
      </div>
      
      <style jsx global>{`
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
        
        .perspective-1000 { perspective: 1000px; }
        .rotateX-10 { transform: rotateX(10deg); }
        .rotateY--10 { transform: rotateY(-10deg); }

        @keyframes patrol {
            0% { 
                transform: translate(0, 0) scaleX(1); 
            }
            45% {
                transform: translate(var(--target-x), var(--target-y)) scaleX(1);
            }
            50% { 
                transform: translate(var(--target-x), var(--target-y)) scaleX(-1); 
            }
            95% {
                transform: translate(0, 0) scaleX(-1);
            }
            100% { 
                transform: translate(0, 0) scaleX(1); 
            }
        }

        @keyframes conveyor-belt-move {
            from { stroke-dashoffset: 16; }
            to { stroke-dashoffset: 0; }
        }

        .moving-element {
            animation-name: patrol;
            animation-timing-function: ease-in-out;
            animation-iteration-count: infinite;
        }

        .conveyor-belt-animated {
            animation: conveyor-belt-move 0.8s linear infinite;
        }
      `}</style>
    </div>
  );
}
