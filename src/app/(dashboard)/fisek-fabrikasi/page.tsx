
"use client"

import * as React from "react"
import { useStore, type Machine, type MachineLayout, type User, type Malfunction, type ProductionEntry } from "@/lib/store"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  Loader2,
  Search,
  Save,
  Plus,
  Minus,
  X,
  Factory,
  Bell,
  Eye,
  Cpu,
  LayoutGrid,
  Wrench,
  ChevronRight,
  ChevronLeft,
  MousePointer2,
  Move,
  Check
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { subDays, startOfDay, format } from "date-fns"
import { tr } from "date-fns/locale"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Tooltip as ChartTooltip, ResponsiveContainer } from "recharts"
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart"
import Link from "next/link"

const GRID_SIZE = 40;
const CANVAS_WIDTH = 2400;
const CANVAS_HEIGHT = 1600;

const MachineCube = ({ type, name, status, isSelected, onClick }: { type: 'press' | 'optic' | 'pack', name: string, status: string, isSelected: boolean, onClick: () => void }) => {
    const statusColor = status === 'Aktif' ? '#0bda5e' : '#ef4444';
    
    let faceTop = "#f8fafc";
    let faceFront = "#f1f5f9";
    let faceRight = "#e2e8f0";
    let borderBottom = "rgba(0,0,0,0.1)";

    if (type === 'press') {
        faceTop = "#e2e8f0";
        faceFront = "#cbd5e1";
        faceRight = "#94a3b8";
        borderBottom = "#475569";
    } else if (type === 'optic') {
        faceTop = "#fefce8";
        faceFront = "#fef08a";
        faceRight = "#facc15";
        borderBottom = "#ca8a04";
    } else if (type === 'pack') {
        faceTop = "#eff6ff";
        faceFront = "#dbeafe";
        faceRight = "#93c5fd";
        borderBottom = "#2563eb";
    }

    return (
        <div 
            className={cn("machine-iso relative group cursor-pointer transition-all", isSelected && "z-50 scale-110")}
            style={{ width: '60px', height: '60px' }}
            onClick={(e) => { e.stopPropagation(); onClick(); }}
        >
            {/* Tabela (Signboard) */}
            <div className="absolute -top-12 left-1/2 -translate-x-1/2 flex flex-col items-center z-50">
                <div className="bg-slate-900 text-white text-[10px] font-black px-2.5 py-1 rounded-sm shadow-xl whitespace-nowrap border-b-2 border-slate-700">
                    {name.toUpperCase()}
                </div>
                <div className="w-0.5 h-3 bg-slate-800 shadow-sm"></div>
            </div>

            {/* Status LED */}
            <div 
                className="absolute top-0 right-0 w-3 h-3 rounded-full z-20 shadow-[0_0_8px_currentColor] border border-white/50"
                style={{ backgroundColor: statusColor, color: statusColor }}
            ></div>

            <div className="relative w-full h-full preserve-3d" style={{ transform: 'rotateX(-30deg) rotateY(45deg)' }}>
                {/* Top Face */}
                <div 
                    className="absolute w-full h-full border border-black/5"
                    style={{ backgroundColor: faceTop, transform: 'rotateX(90deg) translateZ(30px)' }}
                >
                    {/* Realistic Details based on type */}
                    {type === 'press' && (
                        <div className="flex items-center justify-center h-full">
                            <div className="w-8 h-8 rounded-full border-4 border-slate-400 bg-slate-300 shadow-inner flex items-center justify-center">
                                <div className="w-4 h-4 rounded-full bg-slate-500 animate-pulse"></div>
                            </div>
                        </div>
                    )}
                    {type === 'optic' && (
                        <div className="w-full h-full p-1">
                            <div className="w-full h-full bg-cyan-100/50 border border-cyan-300 rounded-sm flex items-center justify-center">
                                <Eye className="size-6 text-cyan-600/40" />
                            </div>
                        </div>
                    )}
                    {type === 'pack' && (
                        <div className="w-full h-full flex flex-col gap-1 p-1">
                            <div className="h-1 w-full bg-blue-200"></div>
                            <div className="h-1 w-full bg-blue-200"></div>
                            <div className="h-1 w-full bg-blue-200"></div>
                            <div className="h-1 w-full bg-blue-200"></div>
                        </div>
                    )}
                </div>

                {/* Front Face */}
                <div 
                    className="absolute w-full h-full border border-black/5"
                    style={{ backgroundColor: faceFront, transform: 'translateZ(30px)', borderBottom: `4px solid ${borderBottom}` }}
                >
                    {/* Panel Details */}
                    <div className="absolute top-2 left-2 flex gap-1">
                        <div className="size-1.5 rounded-full bg-red-400"></div>
                        <div className="size-1.5 rounded-full bg-green-400"></div>
                    </div>
                    {type === 'optic' && (
                        <div className="flex items-center justify-center h-full">
                            <div className="size-8 rounded-full border-2 border-amber-600 bg-amber-500/20 flex items-center justify-center">
                                <div className="size-4 rounded-full bg-amber-600"></div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Right Face */}
                <div 
                    className="absolute w-full h-full border border-black/5"
                    style={{ backgroundColor: faceRight, transform: 'rotateY(90deg) translateZ(30px)' }}
                >
                    {/* Side vents */}
                    <div className="flex flex-col gap-1 p-2 opacity-20">
                        <div className="h-0.5 w-full bg-black"></div>
                        <div className="h-0.5 w-full bg-black"></div>
                        <div className="h-0.5 w-full bg-black"></div>
                    </div>
                </div>
            </div>

            {/* Ground Shadow */}
            <div className="absolute bottom-[-10px] left-0 w-full h-4 bg-black/10 blur-md rounded-[50%] scale-x-150 -z-10" style={{ transform: 'rotateX(60deg)' }}></div>
            
            {/* Selection Ring */}
            {isSelected && <div className="absolute inset-[-15px] border-4 border-primary rounded-2xl animate-pulse opacity-50"></div>}
        </div>
    );
};

export default function FisekFabrikasiPage() {
  const { machines, malfunctions, productionEntries, users, machineLayouts, fetchMachines, fetchMalfunctions, fetchRecentProductionEntries, fetchMachineLayouts, updateMachineLayout } = useStore();
  const { toast } = useToast();

  const [isEditMode, setEditMode] = React.useState(false);
  const [selectedMachineId, setSelectedMachineId] = React.useState<string | null>(null);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [zoom, setZoom] = React.useState(0.8);
  const [localLayouts, setLocalLayouts] = React.useState<MachineLayout[]>([]);

  const workspaceRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    fetchMachines();
    fetchMalfunctions();
    fetchRecentProductionEntries({ days: 10 });
    fetchMachineLayouts();
  }, [fetchMachines, fetchMalfunctions, fetchRecentProductionEntries, fetchMachineLayouts]);

  React.useEffect(() => {
    setLocalLayouts(machineLayouts);
  }, [machineLayouts]);

  const selectedMachine = React.useMemo(() => machines.find(m => m.id === selectedMachineId), [machines, selectedMachineId]);
  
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

  const activeMalfunctions = React.useMemo(() => {
    if (!selectedMachine) return [];
    return malfunctions.filter(m => m.machine === selectedMachine.name && m.status === 'Açık');
  }, [selectedMachine, malfunctions]);

  const responsibleUser = React.useMemo(() => {
    if (!selectedMachine?.responsibleUserIds?.length) return null;
    return users.find(u => u.id === selectedMachine.responsibleUserIds![0]);
  }, [selectedMachine, users]);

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

  const handleDragStart = (e: React.DragEvent, id: string) => {
    if (!isEditMode) return;
    e.dataTransfer.setData("machineId", id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDrop = (e: React.DragEvent) => {
    if (!isEditMode) return;
    e.preventDefault();
    const id = e.dataTransfer.getData("machineId");
    if (!id) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const scrollLeft = e.currentTarget.scrollLeft;
    const scrollTop = e.currentTarget.scrollTop;
    
    const x = Math.round((e.clientX - rect.left + scrollLeft - (30 * zoom)) / (GRID_SIZE * zoom)) * GRID_SIZE;
    const y = Math.round((e.clientY - rect.top + scrollTop - (30 * zoom)) / (GRID_SIZE * zoom)) * GRID_SIZE;

    setLocalLayouts(prev => {
        const existing = prev.find(l => l.id === id);
        if (existing) {
            return prev.map(l => l.id === id ? { ...l, x, y } : l);
        }
        return [...prev, { id, x, y }];
    });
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

  const getMachineType = (machine: Machine) => {
    const name = machine.name.toLowerCase();
    if (name.includes('optic') || name.includes('optik')) return 'optic';
    if (name.includes('pack') || name.includes('paket')) return 'pack';
    return 'press';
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
            <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">Endüstriyel Mimari Görünüm</p>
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
        
        {/* Left Sidebar: Unplaced Machines */}
        {isEditMode && (
            <aside className="w-80 bg-white border-r border-slate-200 z-20 flex flex-col shadow-2xl animate-in slide-in-from-left duration-300">
                <div className="p-6 border-b bg-slate-50/50">
                    <h3 className="font-black text-xs flex items-center gap-2 text-slate-700 uppercase tracking-widest">
                        <LayoutGrid className="size-4 text-primary" /> Makine Deposu
                    </h3>
                    <p className="text-[10px] text-muted-foreground mt-2 font-medium">Yerleşimi yapılmamış makineleri fabrikaya sürükleyin.</p>
                    <div className="relative mt-4">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                        <Input 
                            className="pl-10 h-10 text-xs rounded-lg border-slate-200 bg-white focus:ring-primary shadow-sm" 
                            placeholder="Makine veya bölüm ara..." 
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
                                onDragStart={(e) => handleDragStart(e, machine.id)}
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
                        {filteredUnplaced.length === 0 && (
                            <div className="text-center py-16 opacity-30">
                                <Search className="size-12 mx-auto text-slate-300 mb-4" />
                                <p className="text-sm font-bold uppercase tracking-widest text-slate-400">Bekleyen makine yok</p>
                            </div>
                        )}
                    </div>
                </ScrollArea>
            </aside>
        )}

        {/* Designer Workspace */}
        <div 
            ref={workspaceRef}
            className="flex-1 overflow-auto bg-slate-200/50 relative scrollbar-hide" 
            onDragOver={(e) => e.preventDefault()} 
            onDrop={handleDrop} 
            onClick={() => setSelectedMachineId(null)}
        >
            <div 
                className="relative bg-white shadow-2xl transition-transform duration-300 origin-top-left"
                style={{ 
                    width: `${CANVAS_WIDTH}px`, 
                    height: `${CANVAS_HEIGHT}px`, 
                    transform: `scale(${zoom})`,
                    backgroundImage: `linear-gradient(to right, rgba(0,0,0,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.05) 1px, transparent 1px)`,
                    backgroundSize: `${GRID_SIZE}px ${GRID_SIZE}px`
                }}
            >
                {/* Render Placed Machines */}
                {machines.map(machine => {
                    const layout = localLayouts.find(l => l.id === machine.id);
                    if (!layout) return null; 
                    
                    const x = layout.x;
                    const y = layout.y;

                    return (
                        <div 
                            key={machine.id}
                            draggable={isEditMode}
                            onDragStart={(e) => handleDragStart(e, machine.id)}
                            className="absolute transition-all group"
                            style={{ 
                                left: `${x}px`, 
                                top: `${y}px`,
                                zIndex: 10,
                            }}
                        >
                            {isEditMode && (
                                <Button 
                                    variant="destructive" 
                                    size="icon" 
                                    className="absolute -top-6 -left-6 size-6 rounded-full z-[100] shadow-2xl opacity-0 group-hover:opacity-100 transition-opacity hover:scale-110"
                                    onClick={(e) => { e.stopPropagation(); handleRemoveFromLayout(machine.id); }}
                                    title="Plandan Kaldır"
                                >
                                    <X className="size-3" />
                                </Button>
                            )}
                            <MachineCube 
                                type={getMachineType(machine)}
                                name={machine.name}
                                status={machine.status}
                                isSelected={selectedMachineId === machine.id}
                                onClick={() => setSelectedMachineId(machine.id)}
                            />
                        </div>
                    );
                })}

                {/* Grid Labels */}
                <div className="absolute top-4 left-4 text-[12px] font-black text-slate-300 select-none uppercase tracking-[0.2em] opacity-50">
                    Medef Defence Production Floor
                </div>
            </div>
        </div>

        {/* Floating Legend */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 p-4 bg-white/95 backdrop-blur-md rounded-full border border-slate-200 shadow-[0_10px_40px_-5px_rgba(0,0,0,0.1)] flex items-center gap-8 z-20 pointer-events-none px-10">
            <div className="flex items-center gap-3 text-[10px] font-black text-slate-600 tracking-widest">
                <div className="size-2.5 rounded-full bg-[#0bda5e] shadow-[0_0_8px_#0bda5e]"></div>
                <span>AKTİF</span>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-black text-slate-600 tracking-widest">
                <div className="size-2.5 rounded-full bg-[#ef4444] shadow-[0_0_8px_#ef4444]"></div>
                <span>ARIZA / BAKIM</span>
            </div>
            <div className="h-5 w-px bg-slate-200"></div>
            <div className="flex items-center gap-3 text-[10px] font-black text-slate-400 tracking-widest">
                <MousePointer2 className="size-4" />
                <span>SEÇMEK İÇİN TIKLA</span>
            </div>
        </div>

        {/* Detail Sidebar */}
        <aside className={cn(
            "w-[450px] bg-white border-l border-slate-200 shadow-[-20px_0_50px_rgba(0,0,0,0.05)] z-20 flex flex-col transition-transform duration-500 absolute right-0 top-0 h-full",
            !selectedMachineId && "translate-x-full"
        )}>
            {selectedMachine && (
                <>
                    <div className="p-8 border-b border-slate-100 flex justify-between items-start bg-slate-50/50">
                        <div>
                            <Badge className="mb-3 bg-primary text-white hover:bg-primary font-black px-2.5 py-0.5 h-6 text-[10px] border-none tracking-widest uppercase">{selectedMachine.department}</Badge>
                            <h2 className="text-3xl font-black text-slate-900 tracking-tighter leading-none">{selectedMachine.name.toUpperCase()}</h2>
                            <p className="text-xs text-slate-500 font-bold uppercase tracking-widest mt-2">Makine Teknik Göstergeleri</p>
                        </div>
                        <Button variant="ghost" size="icon" onClick={() => setSelectedMachineId(null)} className="rounded-full hover:bg-white shadow-sm border border-slate-100 size-10"><X className="size-5 text-slate-400"/></Button>
                    </div>

                    <ScrollArea className="flex-1">
                        <div className="p-8 space-y-10">
                            {/* Stats */}
                            <div className="grid grid-cols-2 gap-6">
                                <Card className="bg-green-50 border-green-100 shadow-none rounded-2xl overflow-hidden relative">
                                    <div className="absolute top-0 right-0 p-2 opacity-10"><Check className="size-12" /></div>
                                    <CardContent className="p-6">
                                        <p className="text-[10px] font-black text-green-600 uppercase tracking-widest">Haftalık Üretim</p>
                                        <p className="text-3xl font-black text-green-700 mt-2 tracking-tighter">{weeklyProduction.toLocaleString()}</p>
                                    </CardContent>
                                </Card>
                                <Card className="bg-blue-50 border-blue-100 shadow-none rounded-2xl overflow-hidden relative">
                                    <div className="absolute top-0 right-0 p-2 opacity-10"><Cpu className="size-12" /></div>
                                    <CardContent className="p-6">
                                        <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest">Verimlilik</p>
                                        <p className="text-3xl font-black text-blue-700 mt-2 tracking-tighter">%94.2</p>
                                    </CardContent>
                                </Card>
                            </div>

                            {/* Operator */}
                            <div className="space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Sorumlu Operatör</h4>
                                {responsibleUser ? (
                                    <div className="flex items-center gap-5 p-5 border border-slate-100 rounded-2xl bg-slate-50/50 shadow-sm">
                                        <Avatar className="size-14 shadow-md ring-4 ring-white">
                                            <AvatarImage src={responsibleUser.avatar} />
                                            <AvatarFallback className="font-black">{responsibleUser.fallback}</AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <p className="font-black text-slate-900 text-lg tracking-tight">{responsibleUser.name}</p>
                                            <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">{responsibleUser.role}</p>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-xs text-slate-400 font-bold uppercase tracking-widest italic bg-slate-50 p-5 rounded-2xl border border-dashed border-slate-200 text-center">Atanmış operatör bulunmuyor</p>
                                )}
                            </div>

                            {/* Production Chart */}
                            <div className="space-y-4">
                                <div className="flex justify-between items-center">
                                    <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400">7 Günlük Performans</h4>
                                    <Badge variant="outline" className="text-[9px] font-black">CANLI VERİ</Badge>
                                </div>
                                <div className="h-56 w-full bg-slate-50 rounded-2xl border border-slate-100 p-6 shadow-inner">
                                    <ChartContainer config={{ total: { label: "Üretim", color: "hsl(var(--primary))" } }}>
                                        <ResponsiveContainer width="100%" height="100%">
                                            <BarChart data={chartData}>
                                                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#e2e8f0" />
                                                <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} stroke="#94a3b8" fontVariant="black" />
                                                <YAxis fontSize={10} tickLine={false} axisLine={false} stroke="#94a3b8" />
                                                <ChartTooltip content={<ChartTooltipContent />} />
                                                <Bar dataKey="total" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </ChartContainer>
                                </div>
                            </div>

                            {/* Malfunctions */}
                            <div className="space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Aktif Teknik Bildirimler</h4>
                                {activeMalfunctions.length > 0 ? (
                                    <div className="space-y-3">
                                        {activeMalfunctions.map(m => (
                                            <div key={m.id} className="p-5 border-l-4 border-red-500 bg-red-50/50 rounded-2xl text-xs shadow-sm flex gap-4 items-start">
                                                <div className="size-8 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                                                    <Wrench className="size-4 text-red-600" />
                                                </div>
                                                <div className="flex-1">
                                                    <div className="flex justify-between items-start">
                                                        <p className="font-black text-red-700 uppercase text-[9px] tracking-widest">{m.priority} ÖNCELİK</p>
                                                        <p className="text-[9px] text-slate-400 font-bold">{m.openDate}</p>
                                                    </div>
                                                    <p className="text-slate-700 mt-2 font-bold leading-relaxed">{m.description}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-4 text-[10px] text-green-600 font-black uppercase tracking-widest bg-green-50 p-6 rounded-2xl border border-green-100 shadow-sm">
                                        <div className="size-3 rounded-full bg-green-500 animate-pulse shadow-[0_0_8px_#22c55e]"></div>
                                        Aktif teknik arıza bulunmuyor
                                    </div>
                                )}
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
        </aside>
      </div>
      
      <style jsx global>{`
        .preserve-3d { transform-style: preserve-3d; }
        .rotate-x-60 { transform: rotateX(60deg); }
        .rotate-z-45 { transform: rotateZ(45deg); }
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
        .preserve-3d { transform-style: preserve-3d; }
      `}</style>
    </div>
  );
}
