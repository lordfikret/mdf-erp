
"use client"

import * as React from "react"
import Image from "next/image"
import { useStore, type Machine, type MachineLayout, type User, type FloorElement, type WorkOrder, type Shipment, type CupShipment, type QuarantineItem, type Malfunction, type Downtime } from "@/lib/store"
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
import {
  Search,
  Save,
  Plus,
  Minus,
  X,
  Factory,
  GripVertical,
  AlertTriangle,
  Layout,
  Truck,
  Box as BoxIcon,
  Activity,
  Timer,
  ArrowRightLeft,
  Waves,
  AlertOctagon,
  TrendingUp,
  Package,
  Calendar
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { format } from "date-fns"
import { tr } from "date-fns/locale"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Progress } from "@/components/ui/progress"
import placeholderImages from "@/app/lib/placeholder-images.json"

const GRID_SIZE = 40;
const CANVAS_WIDTH = 2000; 
const CANVAS_HEIGHT = 2000; 

const TrafficLight = ({ status }: { status: string }) => {
    const isOk = status === 'Aktif';
    return (
        <div className="flex flex-col gap-1 bg-slate-900/90 p-1 rounded-full border border-white/20 shadow-xl scale-75 backdrop-blur-sm">
            <div className={cn("w-2.5 h-2.5 rounded-full border border-black/40", !isOk ? "bg-red-500 shadow-[0_0_8px_#ef4444] animate-pulse" : "bg-red-950")} />
            <div className={cn("w-2.5 h-2.5 rounded-full border border-black/40", isOk ? "bg-green-500 shadow-[0_0_8px_#22c55e]" : "bg-green-950")} />
        </div>
    );
};

const MachineCube = ({ machine, isSelected, onClick, rotation = 45 }: { machine: Machine, isSelected: boolean, onClick: () => void, rotation?: number }) => {
    const defaultImage = placeholderImages.machine3d.url;
    const cubeSize = 120;
    
    const billboardRotation = 45 - rotation;

    return (
        <div 
            className={cn("relative cursor-pointer transition-all group machine-3d-wrapper", isSelected && "z-50")}
            style={{ 
                width: `${cubeSize}px`, 
                height: `${cubeSize}px`,
                transform: `rotateZ(${rotation}deg)`,
                transformStyle: 'preserve-3d'
            }}
            onClick={(e) => { e.stopPropagation(); onClick(); }}
        >
            <div className="machine-3d-body relative w-full h-full transform-style-3d">
                <div className={cn(
                    "absolute inset-0 rounded-2xl overflow-hidden border-2 transition-all duration-300 z-30 shadow-xl",
                    isSelected ? "border-primary ring-8 ring-primary/20 -translate-y-4" : "border-slate-200 bg-white group-hover:border-primary/40 group-hover:-translate-y-2"
                )}>
                    <Image 
                        src={machine.imageUrl || defaultImage}
                        data-ai-hint={placeholderImages.machine3d.hint}
                        alt={machine.name}
                        fill
                        className="object-cover"
                    />
                    {machine.status !== 'Aktif' && (
                        <div className="absolute inset-0 bg-red-600/20 flex items-center justify-center backdrop-blur-[1px]">
                             <AlertTriangle className="text-white size-12 drop-shadow-lg animate-pulse" />
                        </div>
                    )}
                </div>
            </div>

            <div 
                className="absolute -right-6 -top-6 z-[55] billboard-element"
                style={{ '--bb-rotate': `rotateZ(${billboardRotation}deg) rotateX(-55deg)` } as React.CSSProperties}
            >
                <TrafficLight status={machine.status} />
            </div>

            <div className="absolute bottom-[-10px] left-2 right-[-10px] h-full bg-black/5 blur-xl rounded-full -z-10 transform scale-y-50"></div>
        </div>
    );
};

const RealisticPersonnel = ({ color }: { color: string }) => (
    <div className="relative group w-full h-full flex items-center justify-center billboard-element">
        <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-xl">
            <path d="M32 8c-4.4 0-8 3.6-8 8s3.6 8 8 8 8-3.6 8-8-3.6-8-8-8z" fill="#f59e0b" />
            <path d="M32 12c-2.2 0-4 1.8-4 4s1.8 4 4 4 4-1.8 4-4-1.8-4-4-4z" fill="#ffe0b2" />
            <path d="M20 24h24v16H20z" fill={color} />
            <path d="M24 24v16M40 24v16" stroke="white" strokeWidth="2" strokeDasharray="2 2" />
            <path d="M22 24l-4 12M42 24l4 12" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
            <path d="M26 40v16M38 40v16" stroke="#1e293b" strokeWidth="6" strokeLinecap="round" />
            <path d="M24 56h4M36 56h4" stroke="black" strokeWidth="2" strokeLinecap="round" />
        </svg>
    </div>
);

const RealisticForklift = ({ color }: { color: string }) => (
    <div className="relative w-full h-full flex items-center justify-center billboard-element">
        <svg viewBox="0 0 120 80" className="w-full h-full drop-shadow-2xl">
            <rect x="20" y="40" width="80" height="25" rx="4" fill={color} />
            <rect x="20" y="60" width="80" height="5" fill="#1e293b" />
            <path d="M40 40 L45 15 H75 L80 40" fill="none" stroke="#334155" strokeWidth="3" />
            <rect x="45" y="15" width="30" height="5" fill="#334155" />
            <rect x="95" y="10" width="4" height="55" fill="#475569" />
            <rect x="95" y="45" width="20" height="3" fill="#94a3b8" />
            <circle cx="35" cy="65" r="8" fill="#0f172a" />
            <circle cx="85" cy="65" r="8" fill="#0f172a" />
        </svg>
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
        </svg>
    </div>
);

const RealisticEmptyPallet = () => (
    <div className="relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-lg">
            <rect x="5" y="20" width="90" height="8" fill="#A0522D" rx="1" />
            <rect x="5" y="40" width="90" height="8" fill="#A0522D" rx="1" />
            <rect x="5" y="60" width="90" height="8" fill="#A0522D" rx="1" />
            <rect x="5" y="80" width="90" height="8" fill="#A0522D" rx="1" />
            <rect x="10" y="20" width="10" height="68" fill="#8B4513" />
            <rect x="45" y="20" width="10" height="68" fill="#8B4513" />
            <rect x="80" y="20" width="10" height="68" fill="#8B4513" />
        </svg>
    </div>
);

const DetailedComputerDesk = () => (
    <div className="relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 120 100" className="w-full h-full drop-shadow-md">
            <rect x="10" y="40" width="100" height="10" rx="2" fill="#475569" />
            <rect x="15" y="50" width="5" height="40" fill="#334155" />
            <rect x="100" y="50" width="5" height="40" fill="#334155" />
            <rect x="35" y="10" width="50" height="30" rx="2" fill="#1e293b" />
            <rect x="40" y="15" width="40" height="20" rx="1" fill="#3b82f6" opacity="0.3" />
            <rect x="40" y="42" width="20" height="4" rx="1" fill="#94a3b8" />
            <circle cx="70" cy="44" r="2" fill="#94a3b8" />
        </svg>
    </div>
);

const RealisticXRayMachine = () => (
    <div className="relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 200 120" className="w-full h-full drop-shadow-2xl">
            <rect x="40" y="20" width="120" height="80" rx="4" fill="#334155" />
            <rect x="0" y="70" width="200" height="15" fill="#1e293b" />
            {[10, 30, 50, 70, 90, 110, 130, 150, 170, 190].map((x, i) => (
                <circle key={i} cx={x} cy="77.5" r="4" fill="#475569" />
            ))}
            <rect x="50" y="30" width="100" height="60" fill="black" opacity="0.5" />
            <rect x="165" y="10" width="30" height="40" rx="2" fill="#475569" />
            <rect x="170" y="15" width="20" height="15" fill="#22c55e" opacity="0.4" />
            <path d="M60 20 L60 100 M140 20 L140 100" stroke="#fbbf24" strokeWidth="2" strokeDasharray="4 4" />
            <circle cx="180" cy="40" r="3" fill="red" className="animate-pulse" />
        </svg>
    </div>
);

const RealisticConveyor = ({ color }: { color: string }) => (
    <div className="relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 200 40" className="w-full h-full drop-shadow-lg" preserveAspectRatio="none">
            <rect x="0" y="30" width="200" height="10" fill="#334155" />
            <rect x="0" y="5" width="200" height="25" rx="5" fill="#1e293b" />
            {[10, 30, 50, 70, 90, 110, 130, 150, 170, 190].map((x, i) => (
                <circle key={i} cx={x} cy="17.5" r="6" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
            ))}
            <line 
                x1="5" y1="10" x2="195" y2="10" 
                stroke={color} strokeWidth="2" 
                strokeDasharray="8,8" 
                className="conveyor-belt-animated"
            />
        </svg>
    </div>
);

const RealisticIndustrialShelf = ({ color }: { color: string }) => (
    <div className="relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 200 80" className="w-full h-full drop-shadow-lg" preserveAspectRatio="none">
            <rect x="0" y="0" width="200" height="80" fill="none" stroke="#475569" strokeWidth="4" />
            <rect x="0" y="0" width="10" height="80" fill="#334155" />
            <rect x="190" y="0" width="10" height="80" fill="#334155" />
            <rect x="95" y="0" width="10" height="80" fill="#334155" />
            <rect x="10" y="5" width="180" height="5" fill="#94a3b8" />
            <rect x="10" y="70" width="180" height="5" fill="#94a3b8" />
            <rect x="15" y="15" width="30" height="50" rx="2" fill={color} opacity="0.6" stroke="rgba(0,0,0,0.2)" />
            <rect x="50" y="15" width="30" height="50" rx="2" fill={color} opacity="0.8" stroke="rgba(0,0,0,0.2)" />
            <rect x="110" y="15" width="30" height="50" rx="2" fill={color} opacity="0.7" stroke="rgba(0,0,0,0.2)" />
            <rect x="145" y="15" width="30" height="50" rx="2" fill={color} opacity="0.9" stroke="rgba(0,0,0,0.2)" />
        </svg>
    </div>
);

const WorkOrderSign = ({ order, departments }: { order?: WorkOrder, departments: any[] }) => {
    if (!order) return <div className="text-white text-center text-[10px] p-2 bg-slate-900 rounded border border-slate-700 billboard-element">İş Emri Bağlı Değil</div>;
    const activeDepts = order.activeDepartments || departments.filter(d => d.hat === order.hat).map(d => d.name);
    return (
        <div className="bg-slate-950 border-2 border-slate-700 rounded-lg p-3 text-white w-full h-full flex flex-col gap-2 shadow-2xl overflow-hidden ring-1 ring-white/10 billboard-element">
            <div className="flex justify-between items-center border-b border-slate-700 pb-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-primary">İŞ EMRİ: {order.id_custom}</span>
                <Badge className="text-[8px] h-4 bg-orange-500">{order.status}</Badge>
            </div>
            <div className="space-y-1.5 flex-1">
                {activeDepts.slice(0, 4).map(deptName => {
                    const produced = order.producedByDepartment?.[deptName] || 0;
                    const progress = order.target > 0 ? (produced / order.target) * 100 : 0;
                    return (
                        <div key={deptName} className="space-y-0.5">
                            <div className="flex justify-between text-[8px] font-bold uppercase text-slate-400">
                                <span>{deptName}</span>
                                <span>%{progress.toFixed(0)}</span>
                            </div>
                            <Progress value={progress} className="h-1 bg-slate-800" indicatorClassName="bg-primary" />
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

const ShipmentsSign = ({ shipments }: { shipments: Shipment[] }) => {
    const preparing = shipments.filter(s => s.status === 'Hazırlanıyor').slice(0, 5);
    return (
        <div className="bg-slate-950 border-2 border-primary/50 rounded-lg p-3 text-white w-full h-full flex flex-col gap-2 shadow-2xl ring-1 ring-primary/20 billboard-element">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-1 text-primary">
                <Truck className="size-3" />
                <span className="text-[10px] font-black uppercase tracking-widest">SEVKİYATLAR</span>
            </div>
            <div className="space-y-1 flex-1">
                {preparing.length > 0 ? preparing.map(s => (
                    <div key={s.id} className="flex justify-between items-center bg-slate-900/50 p-1.5 rounded border border-slate-800/50">
                        <div className="flex flex-col">
                            <span className="text-[9px] font-bold">{s.customerName.toUpperCase()}</span>
                            <span className="text-[7px] text-slate-500">{s.palletCount} Palet</span>
                        </div>
                    </div>
                )) : <p className="text-[8px] text-slate-500 text-center py-4">Bekleyen yok.</p>}
            </div>
        </div>
    );
};

const MalfunctionsSign = ({ malfunctions }: { malfunctions: Malfunction[] }) => {
    const active = malfunctions.filter(m => m.status === 'Açık').slice(0, 6);
    return (
        <div className="bg-slate-950 border-2 border-red-600 rounded-lg p-3 text-white w-full h-full flex flex-col gap-2 shadow-2xl ring-1 ring-red-600/20 billboard-element">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-1 text-red-500">
                <Activity className="size-3" />
                <span className="text-[10px] font-black uppercase tracking-widest">AKTİF ARIZALAR</span>
            </div>
            <div className="space-y-1 flex-1">
                {active.length > 0 ? active.map(m => (
                    <div key={m.id} className="flex justify-between items-center bg-red-950/20 p-1.5 rounded border border-red-900/30">
                        <span className="text-[9px] font-bold truncate">{m.machine.toUpperCase()}</span>
                        <Badge variant="destructive" className="text-[6px] h-3 px-1">{m.priority}</Badge>
                    </div>
                )) : <p className="text-[8px] text-slate-500 text-center py-4">Arıza yok.</p>}
            </div>
        </div>
    );
};

const DowntimesSign = ({ downtimes }: { downtimes: Downtime[] }) => {
    const active = downtimes.filter(d => d.status === 'Açık').slice(0, 6);
    return (
        <div className="bg-slate-950 border-2 border-orange-500 rounded-lg p-3 text-white w-full h-full flex flex-col gap-2 shadow-2xl ring-1 ring-orange-500/20 billboard-element">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-1 text-orange-500">
                <Timer className="size-3" />
                <span className="text-[10px] font-black uppercase tracking-widest">AKTİF DURUŞLAR</span>
            </div>
            <div className="space-y-1 flex-1">
                {active.length > 0 ? active.map(d => (
                    <div key={d.id} className="flex justify-between items-center bg-orange-950/20 p-1.5 rounded border border-orange-900/30">
                        <span className="text-[9px] font-bold truncate">{d.machine.toUpperCase()}</span>
                        <span className="text-[7px] text-slate-500">{d.openDate.split(' ')[0]}</span>
                    </div>
                )) : <p className="text-[8px] text-slate-500 text-center py-4">Duruş yok.</p>}
            </div>
        </div>
    );
};

const QuarantineAreaDisplay = ({ items }: { items: QuarantineItem[] }) => {
    const active = items.filter(i => i.status === 'active');
    const totalQty = active.reduce((sum, i) => sum + i.approxQuantity, 0);
    return (
        <div className="bg-blue-100/50 border-4 border-blue-600 border-dashed rounded-3xl p-6 text-blue-600 w-full h-full flex flex-col items-center justify-center gap-4 shadow-inner backdrop-blur-sm billboard-element">
            <AlertOctagon className="size-16 opacity-50 animate-pulse" />
            <div className="text-center">
                <span className="text-[14px] font-black uppercase tracking-[0.2em] block mb-2 text-blue-800">KARANTİNA TOPLAMI</span>
                <p className="text-6xl font-black tabular-nums tracking-tighter text-blue-900 drop-shadow-sm">
                    {totalQty.toLocaleString('tr-TR')}
                </p>
                <span className="text-[12px] font-bold uppercase opacity-70">ADET ÜRÜN</span>
            </div>
        </div>
    );
};

export default function FisekFabrikasiPage() {
  const { 
    machines, 
    floorElements,
    workOrders,
    shipments,
    malfunctions,
    downtimes,
    quarantineItems,
    departments,
    fetchMachines, 
    fetchMachineLayouts, 
    fetchFloorElements,
    fetchWorkOrders,
    fetchShipments,
    fetchMalfunctions,
    fetchDowntimes,
    fetchQuarantineItems,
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
  const [zoom, setZoom] = React.useState(1.2);
  const [localLayouts, setLocalLayouts] = React.useState<MachineLayout[]>([]);

  React.useEffect(() => {
    fetchMachines();
    fetchMachineLayouts();
    fetchFloorElements();
    fetchWorkOrders();
    fetchShipments();
    fetchMalfunctions();
    fetchDowntimes();
    fetchQuarantineItems();
  }, [fetchMachines, fetchMachineLayouts, fetchFloorElements, fetchWorkOrders, fetchShipments, fetchMalfunctions, fetchDowntimes, fetchQuarantineItems]);

  React.useEffect(() => {
    setLocalLayouts(machineLayouts);
  }, [machineLayouts]);

  // Keyboard movement logic
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if (!isEditMode) return;
        
        const id = selectedMachineId || selectedElementId;
        if (!id) return;

        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
            e.preventDefault();
        } else {
            return;
        }

        let dx = 0;
        let dy = 0;
        const step = GRID_SIZE;

        if (e.key === 'ArrowUp') dy = -step;
        if (e.key === 'ArrowDown') dy = step;
        if (e.key === 'ArrowLeft') dx = -step;
        if (e.key === 'ArrowRight') dx = step;

        if (selectedMachineId) {
            setLocalLayouts(prev => {
                const existing = prev.find(l => l.id === selectedMachineId);
                if (existing) {
                    return prev.map(l => l.id === selectedMachineId ? { ...l, x: l.x + dx, y: l.y + dy } : l);
                }
                return prev;
            });
        } else if (selectedElementId) {
            const el = floorElements.find(e => e.id === selectedElementId);
            if (el) {
                updateFloorElement(selectedElementId, { x: el.x + dx, y: el.y + dy });
            }
        }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEditMode, selectedMachineId, selectedElementId, localLayouts, floorElements, updateFloorElement]);

  const selectedMachine = React.useMemo(() => machines.find(m => m.id === selectedMachineId), [machines, selectedMachineId]);
  const selectedElement = React.useMemo(() => floorElements.find(e => e.id === selectedElementId), [floorElements, selectedElementId]);
  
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
    
    const x = Math.round((e.clientX - rect.left + scrollLeft - (60 * zoom)) / (GRID_SIZE * zoom)) * GRID_SIZE;
    const y = Math.round((e.clientY - rect.top + scrollTop - (60 * zoom)) / (GRID_SIZE * zoom)) * GRID_SIZE;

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

  const handleAddElement = (type: FloorElement['type'], extra: any = {}) => {
      const defaults: Record<string, any> = {
          text: { width: 200, height: 40, text: 'Yeni Metin', fontSize: 24, color: '#334155' },
          square: { width: 160, height: 160, color: '#3b82f6', borderRadius: extra.borderRadius || 0 },
          circle: { width: 120, height: 120, color: '#ef4444' },
          line: { width: 400, height: 4, color: '#94a3b8' },
          personnel: { width: 40, height: 40, color: '#3b82f6' },
          forklift: { width: 80, height: 60, color: '#facc15' },
          pallet: { width: 80, height: 80, color: '#d97706' },
          conveyor: { width: 240, height: 40, color: '#94a3b8' },
          computer_desk: { width: 120, height: 80, color: '#475569' },
          office_desk: { width: 120, height: 80, color: '#475569' },
          empty_room: { width: 400, height: 400, color: '#f1f5f9', borderRadius: 8 },
          manager_office: { width: 400, height: 400, color: '#f1f5f9', borderRadius: 8 },
          washing_machine: { width: 80, height: 100, color: '#3b82f6' },
          empty_pallet: { width: 80, height: 80, color: '#8B4513' },
          xray_machine: { width: 200, height: 120, color: '#1e293b' },
          warehouse_stock: { width: 120, height: 120, color: '#d97706' },
          work_order_sign: { width: 240, height: 180, color: '#0f172a' },
          shipments_sign: { width: 240, height: 240, color: '#0f172a' },
          malfunction_sign: { width: 240, height: 240, color: '#0f172a' },
          downtime_sign: { width: 240, height: 240, color: '#0f172a' },
          quarantine_area: { width: 400, height: 400, color: '#3b82f6' },
          industrial_shelf: { width: 200, height: 80, color: '#d97706' }
      };
      
      addFloorElement({
          type, x: 400, y: 400, rotation: 45, opacity: 1, ...defaults[type], ...extra
      });
  };

  const unplacedMachines = machines.filter(m => !localLayouts.find(l => l.id === m.id));
  const filteredUnplaced = unplacedMachines.filter(m => 
    m.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="relative flex h-[calc(100vh-120px)] w-full flex-col overflow-hidden bg-slate-50 rounded-xl border-slate-200 border shadow-2xl font-sans">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white/80 px-6 py-3 shrink-0 z-30 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <div className="size-10 rounded-xl bg-primary flex items-center justify-center text-white shadow-lg shadow-primary/20">
            <Factory className="size-6" />
          </div>
          <div>
            <h2 className="text-xl font-black tracking-tight text-slate-900 uppercase">Fabrika 3D</h2>
            <p className="text-[10px] text-primary font-black tracking-widest uppercase">Dijital İkiz Görünümü</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 bg-slate-100 rounded-full px-4 py-2 border border-slate-200">
            <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Düzenleme</span>
            <Switch checked={isEditMode} onCheckedChange={setEditMode} />
          </div>
          
          <div className="flex gap-2">
            <Button variant="outline" size="icon" onClick={() => setZoom(prev => Math.min(prev + 0.1, 3))} className="rounded-full bg-white border-slate-200 text-slate-900 shadow-sm"><Plus className="size-4"/></Button>
            <Button variant="outline" size="icon" onClick={() => setZoom(prev => Math.max(prev - 0.1, 0.2))} className="rounded-full bg-white border-slate-200 text-slate-900 shadow-sm"><Minus className="size-4"/></Button>
            {isEditMode && <Button onClick={handleSaveLayout} className="gap-2 font-black text-xs uppercase tracking-widest shadow-md"><Save className="size-4"/> Kaydet</Button>}
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden relative">
        {isEditMode && (
            <aside className="w-80 bg-white border-r border-slate-200 z-20 flex flex-col shadow-2xl">
                <Tabs defaultValue="machines" className="flex flex-1 flex-col">
                    <TabsList className="grid w-full grid-cols-2 rounded-none h-14 bg-slate-50 border-b">
                        <TabsTrigger value="machines" className="text-xs font-black uppercase tracking-widest">Makineler</TabsTrigger>
                        <TabsTrigger value="elements" className="text-xs font-black uppercase tracking-widest">Öğe Ekle</TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="machines" className="flex-1 flex flex-col m-0">
                        <div className="p-4 border-b border-slate-100">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                                <Input className="pl-10 h-10 text-xs bg-slate-50 border-slate-200" placeholder="Makine ara..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                            </div>
                        </div>
                        <ScrollArea className="flex-1">
                            <div className="grid grid-cols-2 gap-3 p-4">
                                {filteredUnplaced.map(machine => (
                                    <div key={machine.id} draggable onDragStart={(e) => handleDragStart(e, machine.id, 'machine')} className="aspect-square border-2 border-slate-200 rounded-xl bg-white hover:border-primary cursor-grab transition-all shadow-sm group p-2 flex flex-col items-center justify-center text-center">
                                        <p className="font-black text-[8px] text-slate-400 uppercase mb-1 truncate w-full">{machine.department}</p>
                                        <p className="font-bold text-[10px] text-slate-900 group-hover:text-primary transition-colors leading-tight line-clamp-2">{machine.name.toUpperCase()}</p>
                                    </div>
                                ))}
                            </div>
                        </ScrollArea>
                    </TabsContent>

                    <TabsContent value="elements" className="flex-1 flex flex-col m-0 overflow-hidden">
                        <ScrollArea className="flex-1">
                            <div className="p-6 space-y-8">
                                <div>
                                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Lojistik & Ekipman</h4>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-200 bg-white" onClick={() => handleAddElement('conveyor')}><ArrowRightLeft className="size-4" />KONVEYÖR</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-200 bg-white" onClick={() => handleAddElement('industrial_shelf', { width: 240, height: 80 })}><Layout className="size-4" />BÜYÜK RAF</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-200 bg-white" onClick={() => handleAddElement('industrial_shelf', { width: 120, height: 80 })}><Layout className="size-4" />KÜÇÜK RAF</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-200 bg-white" onClick={() => handleAddElement('forklift')}><Truck className="size-4" />FORKLİFT</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-200 bg-white" onClick={() => handleAddElement('pallet')}><BoxIcon className="size-4" />PALETLİ ÜRÜN</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-200 bg-white" onClick={() => handleAddElement('personnel')}><GripVertical className="size-4" />PERSONEL</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-200 bg-white" onClick={() => handleAddElement('xray_machine')}><Search className="size-4" />X-RAY</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-200 bg-white" onClick={() => handleAddElement('empty_pallet')}><BoxIcon className="size-4" />BOŞ PALET</Button>
                                    </div>
                                </div>
                                <div>
                                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Veri Tabelaları</h4>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold text-primary border-slate-200 bg-white" onClick={() => handleAddElement('work_order_sign')}><TrendingUp className="size-4" />İŞ EMRİ PANO</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold text-red-500 border-slate-200 bg-white" onClick={() => handleAddElement('malfunction_sign')}><Activity className="size-4" />ARIZA PANO</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold text-blue-500 border-slate-200 bg-white" onClick={() => handleAddElement('quarantine_area')}><AlertOctagon className="size-4" />KARANTİNA</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold text-orange-500 border-slate-200 bg-white" onClick={() => handleAddElement('downtime_sign')}><Timer className="size-4" />DURUŞ PANO</Button>
                                    </div>
                                </div>
                            </div>
                        </ScrollArea>
                    </TabsContent>
                </Tabs>
            </aside>
        )}

        <main className="flex-1 overflow-auto bg-slate-50 relative grid place-items-center" onDragOver={(e) => e.preventDefault()} onDrop={handleDrop} onClick={() => { setSelectedMachineId(null); setSelectedElementId(null); }}>
            <div 
                className="relative bg-white transition-all duration-700 isometric-container border border-slate-200 shadow-sm"
                style={{ 
                    width: `${CANVAS_WIDTH}px`, 
                    height: `${CANVAS_HEIGHT}px`, 
                    transform: `scale(${zoom}) rotateX(55deg) rotateZ(-45deg)`,
                    backgroundImage: `linear-gradient(to right, rgba(0, 0, 0, 0.05) 1px, transparent 1px), linear-gradient(rgba(0, 0, 0, 0.05) 1px, transparent 1px)`,
                    backgroundSize: '40px 40px',
                }}
            >
                {/* 3D Floor Markings */}
                <div className="absolute inset-0 border-8 border-primary/5 rounded-[100px] pointer-events-none"></div>

                {floorElements.map(el => {
                    const billboardRotation = 45 - (el.rotation || 0);
                    return (
                        <div 
                            key={el.id}
                            draggable={isEditMode}
                            onDragStart={(e) => handleDragStart(e, el.id, 'element')}
                            onClick={(e) => { e.stopPropagation(); setSelectedElementId(el.id); setSelectedMachineId(null); }}
                            className={cn(
                                "absolute transition-all cursor-pointer", 
                                selectedElementId === el.id && "ring-4 ring-primary ring-offset-8 ring-offset-white z-50 rounded-2xl shadow-2xl"
                            )}
                            style={{
                                left: `${el.x}px`,
                                top: `${el.y}px`,
                                width: `${el.width}px`,
                                height: `${el.height}px`,
                                transform: `rotate(${el.rotation}deg)`,
                                opacity: el.opacity,
                                borderRadius: el.type === 'circle' ? '50%' : `${el.borderRadius || 0}px`,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                transformStyle: 'preserve-3d'
                            }}
                        >
                            <div className="w-full h-full flex items-center justify-center" style={{ '--bb-rotate': `rotateZ(${billboardRotation}deg) rotateX(-55deg)` } as React.CSSProperties}>
                                {el.type === 'text' && <span className="billboard-element font-black uppercase text-center" style={{ fontSize: `${el.fontSize}px`, color: el.color }}>{el.text}</span>}
                                {el.type === 'personnel' && <RealisticPersonnel color={el.color} />}
                                {el.type === 'forklift' && <RealisticForklift color={el.color} />}
                                {el.type === 'pallet' && <RealisticPallet color={el.color} />}
                                {el.type === 'empty_pallet' && <RealisticEmptyPallet />}
                                {el.type === 'conveyor' && <RealisticConveyor color={el.color} />}
                                {el.type === 'xray_machine' && <RealisticXRayMachine />}
                                {el.type === 'industrial_shelf' && <RealisticIndustrialShelf color={el.color} />}
                                {el.type === 'work_order_sign' && <WorkOrderSign order={workOrders.find(wo => wo.id === el.linkedId)} departments={departments} />}
                                {el.type === 'shipments_sign' && <ShipmentsSign shipments={shipments} />}
                                {el.type === 'malfunction_sign' && <MalfunctionsSign malfunctions={malfunctions} />}
                                {el.type === 'downtime_sign' && <DowntimesSign downtimes={downtimes} />}
                                {el.type === 'quarantine_area' && <QuarantineAreaDisplay items={quarantineItems} />}
                            </div>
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
                            className="absolute transition-all"
                            style={{ 
                                left: `${layout.x}px`, 
                                top: `${layout.y}px`, 
                                zIndex: 10,
                                transformStyle: 'preserve-3d'
                            }}
                        >
                            {isEditMode && (
                                <Button 
                                    variant="destructive" size="icon" 
                                    className="absolute -top-40 -left-12 size-10 rounded-full z-[100] shadow-2xl opacity-0 group-hover:opacity-100 transition-opacity billboard-element"
                                    onClick={(e) => { e.stopPropagation(); handleRemoveFromLayout(machine.id); }}
                                ><X className="size-5" /></Button>
                            )}
                            <MachineCube 
                                machine={machine}
                                isSelected={selectedMachineId === machine.id}
                                onClick={() => { setSelectedMachineId(machine.id); setSelectedElementId(null); }}
                                rotation={layout.rotation || 45}
                            />
                        </div>
                    );
                })}
            </div>
        </main>

        <aside className={cn(
            "w-96 bg-white border-l border-slate-200 shadow-2xl z-40 flex flex-col transition-transform duration-500 absolute right-0 top-0 h-full",
            (!selectedMachineId && !selectedElementId) && "translate-x-full"
        )}>
            {selectedMachine && (
                <>
                    <div className="p-8 border-b border-slate-200 bg-slate-50/50">
                        <Badge className="mb-3 bg-primary/10 text-primary border-primary/20 uppercase font-black text-[9px] tracking-widest">{selectedMachine.department}</Badge>
                        <h2 className="text-3xl font-black text-slate-900 tracking-tighter uppercase leading-none">{selectedMachine.name}</h2>
                    </div>
                    <ScrollArea className="flex-1 p-8">
                        <div className="space-y-8">
                            <div className="space-y-4">
                                <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Makine Görseli</Label>
                                <Input className="bg-slate-50 border-slate-200 text-xs" value={selectedMachine.imageUrl || ""} onChange={(e) => useStore.getState().updateMachine(selectedMachine.id, { imageUrl: e.target.value })} placeholder="Render URL..." />
                                <div className="aspect-square relative rounded-2xl overflow-hidden border-2 border-slate-200 bg-slate-50 flex items-center justify-center">
                                    {selectedMachine.imageUrl ? <Image src={selectedMachine.imageUrl} alt={selectedMachine.name} fill className="object-cover" /> : <Factory className="size-16 text-slate-200" />}
                                </div>
                            </div>
                            <div className="pt-6 border-t border-slate-200 space-y-4">
                                <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Durum Bilgisi</h4>
                                <div className="flex justify-between items-center py-3 border-b border-slate-200/50">
                                    <span className="text-sm text-slate-600">Anlık Durum</span>
                                    <Badge variant={selectedMachine.status === 'Aktif' ? 'default' : 'destructive'} className="uppercase font-black">{selectedMachine.status}</Badge>
                                </div>
                            </div>
                        </div>
                    </ScrollArea>
                </>
            )}

            {selectedElement && (
                <>
                    <div className="p-8 border-b border-slate-200 bg-slate-50/50">
                        <Badge className="mb-3 bg-slate-200 text-slate-600 border-slate-300 uppercase font-black text-[9px] tracking-widest">Yerleşim Öğesi</Badge>
                        <h2 className="text-3xl font-black text-slate-900 tracking-tighter uppercase leading-none">{selectedElement.type.replace('_', ' ')}</h2>
                    </div>
                    <ScrollArea className="flex-1 p-8">
                        <div className="space-y-8">
                            {selectedElement.type === 'work_order_sign' && (
                                <div className="space-y-4 p-6 border rounded-2xl bg-primary/10 border-primary/20">
                                    <Label className="text-xs font-black uppercase tracking-widest text-primary">İş Emri Bağlantısı</Label>
                                    <Select value={selectedElement.linkedId || "none"} onValueChange={(val) => updateFloorElement(selectedElement.id, { linkedId: val === "none" ? undefined : val })}>
                                        <SelectTrigger className="bg-white border-slate-200"><SelectValue placeholder="İş Emri Seç..." /></SelectTrigger>
                                        <SelectContent>{workOrders.map(wo => <SelectItem key={wo.id} value={wo.id}>{wo.id_custom}</SelectItem>)}</SelectContent>
                                    </Select>
                                </div>
                            )}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Genişlik</Label>
                                    <Input className="bg-white border-slate-200" type="number" value={selectedElement.width} onChange={(e) => updateFloorElement(selectedElement.id, { width: parseInt(e.target.value) })} />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Yükseklik</Label>
                                    <Input className="bg-white border-slate-200" type="number" value={selectedElement.height} onChange={(e) => updateFloorElement(selectedElement.id, { height: parseInt(e.target.value) })} />
                                </div>
                            </div>
                            <div className="space-y-4">
                                <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Renk ve Görünüm</Label>
                                <Input type="color" value={selectedElement.color} onChange={(e) => updateFloorElement(selectedElement.id, { color: e.target.value })} className="h-14 bg-white border-slate-200 p-1" />
                            </div>
                            <div className="space-y-4">
                                <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Dönüş Açısı</Label>
                                <Input type="number" value={selectedElement.rotation} onChange={(e) => updateFloorElement(selectedElement.id, { rotation: parseInt(e.target.value) })} className="bg-white border-slate-200" />
                            </div>
                            <Button className="w-full h-12 bg-destructive/10 text-destructive hover:bg-destructive hover:text-white border border-destructive/20 font-black uppercase tracking-widest text-xs" onClick={() => { deleteFloorElement(selectedElement.id); setSelectedElementId(null); }}>
                                <Trash2 className="mr-2 size-4" /> Öğeyi Sil
                            </Button>
                        </div>
                    </ScrollArea>
                </>
            )}
        </aside>
      </div>
      
      <style jsx global>{`
        .transform-style-3d { transform-style: preserve-3d; }
        
        .billboard-element {
            transform: var(--bb-rotate, rotateZ(0deg) rotateX(-55deg)) !important;
            transform-origin: center bottom;
        }

        @keyframes conveyor-belt-move {
            from { stroke-dashoffset: 16; }
            to { stroke-dashoffset: 0; }
        }
        .conveyor-belt-animated { animation: conveyor-belt-move 0.8s linear infinite; }

        .isometric-container {
            transform-style: preserve-3d;
            perspective: 2000px;
        }
      `}</style>
    </div>
  );
}
