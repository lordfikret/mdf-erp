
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
  ArrowRightLeft,
  Monitor,
  Armchair,
  DoorOpen,
  Waves,
  Building2,
  Lock,
  UserCheck,
  TrendingUp,
  PackageCheck,
  AlertOctagon,
  Package,
  Activity,
  Timer,
  Scan,
  AlertTriangle,
  Layout,
  Cuboid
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
import { Checkbox } from "@/components/ui/checkbox"
import { Progress } from "@/components/ui/progress"
import placeholderImages from "@/app/lib/placeholder-images.json"

const GRID_SIZE = 40;
const CANVAS_WIDTH = 3200;
const CANVAS_HEIGHT = 2400;

const TrafficLight = ({ status }: { status: string }) => {
    const isOk = status === 'Aktif';
    return (
        <div className="flex flex-col gap-1 bg-slate-800/90 p-1 rounded-sm border border-slate-600 shadow-xl scale-90 backdrop-blur-sm">
            <div className={cn("w-2.5 h-2.5 rounded-full border border-black/40", !isOk ? "bg-red-500 shadow-[0_0_8px_#ef4444] animate-pulse" : "bg-red-900/30")} />
            <div className="w-2.5 h-2.5 rounded-full border border-black/40 bg-yellow-900/30" />
            <div className={cn("w-2.5 h-2.5 rounded-full border border-black/40", isOk ? "bg-green-500 shadow-[0_0_8px_#22c55e]" : "bg-green-900/30")} />
        </div>
    );
};

const MachineCube = ({ machine, isSelected, onClick }: { machine: Machine, isSelected: boolean, onClick: () => void }) => {
    const defaultImage = placeholderImages.machine3d.url;
    
    return (
        <div 
            className={cn("relative cursor-pointer transition-all group machine-3d-wrapper", isSelected && "z-50")}
            style={{ width: '120px', height: '120px' }}
            onClick={(e) => { e.stopPropagation(); onClick(); }}
        >
            {/* Tabela (Billboarded - Always facing camera) */}
            <div className="absolute -top-16 left-1/2 -translate-x-1/2 z-50 billboard-element pointer-events-none">
                <div className="bg-slate-950/95 border-2 border-slate-800 shadow-[0_10px_20px_rgba(0,0,0,0.4)] px-4 py-2 rounded-md relative ring-1 ring-white/10 min-w-[100px] backdrop-blur-sm">
                    <div className="absolute top-1 left-1 w-1 h-1 bg-slate-600 rounded-full" />
                    <div className="absolute top-1 right-1 w-1 h-1 bg-slate-600 rounded-full" />
                    <span className="text-slate-100 text-[11px] font-black whitespace-nowrap block tracking-tight text-center uppercase">
                        {machine.name}
                    </span>
                </div>
                <div className="w-0.5 h-6 bg-gradient-to-b from-slate-700 to-transparent mx-auto" />
            </div>

            {/* 3D Isometric Machine Body */}
            <div className="machine-3d-body relative w-full h-full">
                {/* Right Face (Side) */}
                <div className="absolute inset-0 bg-gradient-to-br from-slate-500 to-slate-600 origin-right transform rotateY-90 translate-x-[60px] w-full h-full border-r-4 border-slate-700/50 shadow-inner overflow-hidden">
                    <div className="w-full h-px bg-white/10 mt-4" />
                    <div className="w-full h-px bg-white/10 mt-8" />
                </div>
                
                {/* Front Face */}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-400 to-slate-500 origin-bottom transform rotateX-90 translate-y-[60px] w-full h-full border-b-4 border-slate-600/50 shadow-inner">
                    <div className="flex justify-center items-center h-full">
                        <div className="w-8 h-8 rounded-full bg-slate-800/20 border border-white/5" />
                    </div>
                </div>

                {/* Top Face (Visual Image) */}
                <div className={cn(
                    "absolute inset-0 rounded-sm overflow-hidden border-2 border-slate-200 bg-slate-100 shadow-2xl transition-all duration-300",
                    isSelected ? "border-primary ring-[6px] ring-primary/40 -translate-y-1" : "group-hover:border-primary/50 group-hover:-translate-y-0.5"
                )}>
                    <Image 
                        src={machine.imageUrl || defaultImage}
                        data-ai-hint={placeholderImages.machine3d.hint}
                        alt={machine.name}
                        fill
                        className="object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                    />
                    {/* Status Overlay */}
                    {machine.status !== 'Aktif' && (
                        <div className="absolute inset-0 bg-red-600/30 mix-blend-multiply flex items-center justify-center">
                             <AlertTriangle className="text-white size-10 animate-pulse drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]" />
                        </div>
                    )}
                    {/* Glossy highlight */}
                    <div className="absolute inset-0 bg-gradient-to-tr from-white/0 via-white/5 to-white/20 pointer-events-none" />
                </div>
            </div>

            {/* Traffic Light (Billboarded) */}
            <div className="absolute -right-6 top-6 z-40 billboard-element">
                <TrafficLight status={machine.status} />
            </div>

            {/* Realistic Ground Shadow */}
            <div className="absolute bottom-[-30px] left-6 right-[-30px] h-full bg-black/30 blur-2xl rounded-full -z-10 transform scale-y-50 scale-x-110"></div>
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
            <rect x="45" y="35" width="30" height="2" fill="#1e293b" />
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
    if (!order) return <div className="text-white text-center text-[10px] p-2 bg-slate-900 rounded border border-slate-700">İş Emri Bağlı Değil</div>;
    const activeDepts = order.activeDepartments || departments.filter(d => d.hat === order.hat).map(d => d.name);
    return (
        <div className="bg-slate-900 border-2 border-slate-700 rounded-lg p-3 text-white w-full h-full flex flex-col gap-2 shadow-2xl overflow-hidden ring-1 ring-white/10 billboard-element">
            <div className="flex justify-between items-center border-b border-slate-700 pb-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-primary">İŞ EMRİ: {order.id_custom}</span>
                <Badge className="text-[8px] h-4 bg-orange-500">{order.status}</Badge>
            </div>
            <div className="space-y-1.5 flex-1">
                {activeDepts.map(deptName => {
                    const produced = order.producedByDepartment?.[deptName] || 0;
                    const progress = order.target > 0 ? (produced / order.target) * 100 : 0;
                    return (
                        <div key={deptName} className="space-y-0.5">
                            <div className="flex justify-between text-[8px] font-bold uppercase text-slate-400">
                                <span>{deptName}</span>
                                <span>%{progress.toFixed(0)}</span>
                            </div>
                            <Progress value={progress} className="h-1 bg-slate-800" indicatorClassName="bg-primary shadow-[0_0_8px_hsl(var(--primary))]" />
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
                <span className="text-[10px] font-black uppercase tracking-widest">HAZIRLANAN SEVKİYATLAR</span>
            </div>
            <div className="space-y-1 flex-1">
                {preparing.length > 0 ? preparing.map(s => (
                    <div key={s.id} className="flex justify-between items-center bg-slate-900/50 p-1.5 rounded border border-slate-800/50">
                        <div className="flex flex-col">
                            <span className="text-[9px] font-bold">{s.customerName.toUpperCase()}</span>
                            <span className="text-[7px] text-slate-500">İş Emri: {s.workOrderNumber}</span>
                        </div>
                        <Badge variant="outline" className="text-[7px] h-3 border-primary/30 text-primary">{s.palletCount} Palet</Badge>
                    </div>
                )) : <p className="text-[8px] text-slate-500 text-center py-4">Hazırlanan sevkiyat bulunmuyor.</p>}
            </div>
        </div>
    );
};

const MalfunctionsSign = ({ malfunctions }: { malfunctions: Malfunction[] }) => {
    const active = malfunctions.filter(m => m.status === 'Açık').slice(0, 6);
    return (
        <div className="bg-slate-950 border-2 border-red-600 rounded-lg p-3 text-white w-full h-full flex flex-col gap-2 shadow-2xl ring-1 ring-red-600/20 billboard-element">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-1 text-red-500">
                <AlertTriangle className="size-3" />
                <span className="text-[10px] font-black uppercase tracking-widest">AKTİF ARIZALAR</span>
            </div>
            <div className="space-y-1 flex-1">
                {active.length > 0 ? active.map(m => (
                    <div key={m.id} className="flex justify-between items-center bg-red-950/20 p-1.5 rounded border border-red-900/30">
                        <div className="flex flex-col overflow-hidden">
                            <span className="text-[9px] font-bold truncate">{m.machine.toUpperCase()}</span>
                            <span className="text-[7px] text-slate-400 truncate">{m.description}</span>
                        </div>
                        <Badge variant="destructive" className="text-[6px] h-3 px-1">{m.priority}</Badge>
                    </div>
                )) : <p className="text-[8px] text-slate-500 text-center py-4">Aktif arıza yok.</p>}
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
                <span className="text-[10px] font-black uppercase tracking-widest">PLANLI DURUŞLAR</span>
            </div>
            <div className="space-y-1 flex-1">
                {active.length > 0 ? active.map(d => (
                    <div key={d.id} className="flex justify-between items-center bg-orange-950/20 p-1.5 rounded border border-orange-900/30">
                        <div className="flex flex-col overflow-hidden">
                            <span className="text-[9px] font-bold truncate">{d.machine.toUpperCase()}</span>
                            <span className="text-[7px] text-slate-400 truncate">{d.description}</span>
                        </div>
                        <Badge variant="secondary" className="text-[6px] h-3 px-1 bg-orange-600 text-white">DURUŞ</Badge>
                    </div>
                )) : <p className="text-[8px] text-slate-500 text-center py-4">Aktif duruş yok.</p>}
            </div>
        </div>
    );
};

const CupOrsShipmentSign = ({ cupShipments }: { cupShipments: CupShipment[] }) => {
    const active = cupShipments.filter(s => s.status === 'Onay Bekliyor').slice(0, 5);
    return (
        <div className="bg-slate-950 border-2 border-teal-500 rounded-lg p-3 text-white w-full h-full flex flex-col gap-2 shadow-2xl ring-1 ring-teal-500/20 billboard-element">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-1 text-teal-500">
                <PackageCheck className="size-3" />
                <span className="text-[10px] font-black uppercase tracking-widest">CUP/ÖRS ONAY BEKLEYEN</span>
            </div>
            <div className="space-y-1 flex-1">
                {active.length > 0 ? active.map(s => (
                    <div key={s.id} className="flex justify-between items-center bg-teal-950/20 p-1.5 rounded border border-teal-900/30">
                        <div className="flex flex-col">
                            <span className="text-[9px] font-bold">{s.productName.toUpperCase()}</span>
                            <span className="text-[7px] text-slate-400">LOT: {s.lotNumber}</span>
                        </div>
                        <span className="text-[9px] font-black text-teal-400">{s.quantity} kg</span>
                    </div>
                )) : <p className="text-[8px] text-slate-500 text-center py-4">Onay bekleyen kayıt yok.</p>}
            </div>
        </div>
    );
};

const QuarantineAreaDisplay = ({ items }: { items: QuarantineItem[] }) => {
    const active = items.filter(i => i.status === 'active');
    const totalQty = active.reduce((sum, i) => sum + i.approxQuantity, 0);
    return (
        <div className="bg-blue-950/20 border-2 border-blue-600 border-dashed rounded-lg p-3 text-blue-600 w-full h-full flex flex-col items-center justify-center gap-3 shadow-inner backdrop-blur-sm billboard-element">
            <AlertOctagon className="size-12 opacity-50 animate-pulse" />
            <div className="text-center">
                <span className="text-[12px] font-black uppercase tracking-widest block mb-2">KARANTİNA TOPLAMI</span>
                <p className="text-4xl font-black tabular-nums tracking-tighter">
                    {totalQty.toLocaleString('tr-TR')}
                </p>
                <span className="text-[10px] font-bold uppercase opacity-70">ADET ÜRÜN</span>
            </div>
        </div>
    );
};

export default function FisekFabrikasiPage() {
  const { 
    machines, 
    productionEntries, 
    floorElements,
    workOrders,
    shipments,
    cupShipments,
    malfunctions,
    downtimes,
    quarantineItems,
    departments,
    fetchMachines, 
    fetchRecentProductionEntries, 
    fetchMachineLayouts, 
    fetchFloorElements,
    fetchWorkOrders,
    fetchShipments,
    fetchCupShipments,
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
  const [zoom, setZoom] = React.useState(0.6);
  const [localLayouts, setLocalLayouts] = React.useState<MachineLayout[]>([]);

  const workspaceRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    fetchMachines();
    fetchRecentProductionEntries({ days: 10 });
    fetchMachineLayouts();
    fetchFloorElements();
    fetchWorkOrders();
    fetchShipments();
    fetchCupShipments();
    fetchMalfunctions();
    fetchDowntimes();
    fetchQuarantineItems();
  }, [fetchMachines, fetchRecentProductionEntries, fetchMachineLayouts, fetchFloorElements, fetchWorkOrders, fetchShipments, fetchCupShipments, fetchMalfunctions, fetchDowntimes, fetchQuarantineItems]);

  React.useEffect(() => {
    setLocalLayouts(machineLayouts);
  }, [machineLayouts]);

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
    
    // Convert mouse coordinates to grid coordinates, adjusting for isometric scale and perspective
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
          text: { width: 200, height: 40, text: 'Yeni Metin', fontSize: 24, color: '#000000' },
          square: { width: 160, height: 160, color: '#3b82f6', borderRadius: extra.borderRadius || 0 },
          circle: { width: 120, height: 120, color: '#ef4444' },
          ellipse: { width: 200, height: 100, color: '#10b981' },
          line: { width: 400, height: 4, color: '#94a3b8' },
          personnel: { width: 40, height: 40, color: '#3b82f6', animationSpeed: 5 },
          forklift: { width: 80, height: 60, color: '#facc15', animationSpeed: 10 },
          box: { width: 60, height: 60, color: '#d97706' },
          pallet: { width: 80, height: 80, color: '#d97706' },
          conveyor: { width: 200, height: 40, color: '#94a3b8' },
          computer_desk: { width: 120, height: 80, color: '#475569' },
          office_desk: { width: 120, height: 80, color: '#475569' },
          empty_room: { width: 400, height: 400, color: '#e2e8f0', borderRadius: 8 },
          manager_office: { width: 400, height: 400, color: '#e2e8f0', borderRadius: 8 },
          pallet_jack: { width: 100, height: 60, color: '#ef4444' },
          washing_machine: { width: 80, height: 100, color: '#3b82f6' },
          empty_pallet: { width: 80, height: 80, color: '#8B4513' },
          full_table: { width: 160, height: 80, color: '#d97706' },
          empty_table: { width: 160, height: 80, color: '#d97706' },
          xray_machine: { width: 200, height: 120, color: '#1e293b' },
          security_officer: { width: 40, height: 40, color: '#1e293b' },
          warehouse_stock: { width: 120, height: 120, color: '#d97706' },
          work_order_sign: { width: 240, height: 160, color: '#0f172a' },
          shipments_sign: { width: 240, height: 240, color: '#0f172a' },
          cup_ors_shipment_sign: { width: 240, height: 240, color: '#0f172a' },
          malfunction_sign: { width: 240, height: 240, color: '#0f172a' },
          downtime_sign: { width: 240, height: 240, color: '#0f172a' },
          quarantine_area: { width: 320, height: 320, color: '#3b82f6' },
          industrial_shelf: { width: 200, height: 80, color: '#d97706' }
      };
      
      addFloorElement({
          type,
          x: 800,
          y: 800,
          rotation: 0,
          opacity: 1,
          ...defaults[type],
          ...(extra.width && { width: extra.width }),
          ...(extra.height && { height: extra.height })
      });
  };

  const unplacedMachines = machines.filter(m => !localLayouts.find(l => l.id === m.id));
  const filteredUnplaced = unplacedMachines.filter(m => 
    m.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    m.department.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="relative flex h-[calc(100vh-120px)] w-full flex-col overflow-hidden bg-slate-900 rounded-xl border-slate-800 border shadow-2xl">
      <header className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-6 py-3 shrink-0 z-30 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="size-8 rounded bg-primary flex items-center justify-center text-white">
            <Factory className="size-5" />
          </div>
          <div>
            <h2 className="text-lg font-black tracking-tight text-white">Dijital İkiz (3D Isometric)</h2>
            <p className="text-[10px] text-primary uppercase font-black tracking-widest">Volumetrik Fabrika Şeması</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 bg-slate-900 rounded-full px-4 py-1.5 border border-slate-800">
            <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Düzenleme Modu</span>
            <Switch checked={isEditMode} onCheckedChange={setEditMode} />
          </div>
          
          <div className="flex gap-2">
            <Button variant="outline" size="icon" onClick={() => setZoom(prev => Math.min(prev + 0.1, 2))} className="rounded-full shadow-sm bg-slate-800 border-slate-700 text-white"><Plus className="size-4"/></Button>
            <Button variant="outline" size="icon" onClick={() => setZoom(prev => Math.max(prev - 0.1, 0.2))} className="rounded-full shadow-sm bg-slate-800 border-slate-700 text-white"><Minus className="size-4"/></Button>
            {isEditMode && <Button onClick={handleSaveLayout} className="gap-2 shadow-md bg-primary hover:bg-primary/90 font-black text-xs uppercase tracking-widest text-white"><Save className="size-4"/> Planı Kaydet</Button>}
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden relative">
        
        {isEditMode && (
            <aside className="w-80 bg-slate-950 border-r border-slate-800 z-20 flex flex-col shadow-2xl animate-in slide-in-from-left duration-300">
                <Tabs defaultValue="machines" className="flex flex-1 flex-col">
                    <TabsList className="grid w-full grid-cols-2 rounded-none h-12 bg-slate-900">
                        <TabsTrigger value="machines" className="text-xs font-black uppercase text-slate-400 data-[state=active]:text-white">Makineler</TabsTrigger>
                        <TabsTrigger value="elements" className="text-xs font-black uppercase text-slate-400 data-[state=active]:text-white">Öğe Ekle</TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="machines" className="flex-1 flex flex-col m-0">
                        <div className="p-6 border-b border-slate-800 bg-slate-900/50">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-500" />
                                <Input 
                                    className="pl-10 h-10 text-xs rounded-lg border-slate-800 bg-slate-950 text-white shadow-sm" 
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
                                        className="p-4 border border-slate-800 rounded-xl bg-slate-900 hover:border-primary hover:shadow-lg cursor-grab transition-all group relative overflow-hidden"
                                    >
                                        <div className="flex flex-col gap-2">
                                            <Badge variant="outline" className="w-fit text-[9px] font-black py-0 px-1.5 bg-slate-800 text-slate-400 uppercase border-slate-700">{machine.department}</Badge>
                                            <p className="font-black text-xs text-slate-200 tracking-tight">{machine.name.toUpperCase()}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </ScrollArea>
                    </TabsContent>

                    <TabsContent value="elements" className="flex-1 flex flex-col m-0">
                        <ScrollArea className="flex-1">
                            <div className="p-6 space-y-8">
                                <div>
                                    <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4">Temel & Çizim</h4>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('text')}><Type className="size-4" />YAZI</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('line')}><LineIcon className="size-4" />ÇİZGİ</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('square')}><Square className="size-4" />KARE</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('square', { borderRadius: 20 })}><Square className="size-4" />YUV. KARE</Button>
                                    </div>
                                </div>
                                
                                <div>
                                    <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4">Mobilya & Ofis</h4>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('office_desk')}><Armchair className="size-4" />MASA</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('computer_desk')}><Monitor className="size-4" />BİLG. MASASI</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('empty_room')}><Building2 className="size-4" />BOŞ ODA</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('manager_office')}><Lock className="size-4" />YÖNETİCİ ODA</Button>
                                    </div>
                                </div>

                                <div>
                                    <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4">Lojistik & Ekipman</h4>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('pallet_jack')}><ArrowRightLeft className="size-4" />TRANSPALET</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('washing_machine')}><Waves className="size-4" />YIKAMA MAK.</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('empty_pallet')}><Layers className="size-4" />BOŞ PALET</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('warehouse_stock')}><Package className="size-4" />STOK YIĞINI</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('industrial_shelf', { width: 400, height: 80 })}><Layout className="size-4" />BÜYÜK RAF</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('industrial_shelf', { width: 200, height: 80 })}><Layout className="size-4" />KÜÇÜK RAF</Button>
                                    </div>
                                </div>

                                <div>
                                    <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4">Güvenlik & Canlı</h4>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('xray_machine')}><Scan className="size-4" />X-RAY CİHAZI</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('security_officer')}><Badge className="size-4" />GÜVENLİKÇİ</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('personnel')}><Plus className="size-4" />PERSONEL</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold border-slate-800 text-slate-300" onClick={() => handleAddElement('forklift')}><Truck className="size-4" />FORKLİFT</Button>
                                    </div>
                                </div>

                                <div>
                                    <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4">Veri Tabelaları</h4>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold text-primary border-slate-800" onClick={() => handleAddElement('work_order_sign')}><TrendingUp className="size-4" />İŞ EMRİ PANO</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold text-primary border-slate-800" onClick={() => handleAddElement('shipments_sign')}><Truck className="size-4" />SEVKİYAT PANO</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold text-teal-500 border-slate-800" onClick={() => handleAddElement('cup_ors_shipment_sign')}><PackageCheck className="size-4" />CUP/ÖRS SEV.</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold text-red-500 border-slate-800" onClick={() => handleAddElement('malfunction_sign')}><Activity className="size-4" />ARIZA PANO</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold text-orange-500 border-slate-800" onClick={() => handleAddElement('downtime_sign')}><Timer className="size-4" />DURUŞ PANO</Button>
                                        <Button variant="outline" className="h-16 flex-col gap-1 text-[9px] font-bold text-blue-600 border-slate-800" onClick={() => handleAddElement('quarantine_area')}><AlertOctagon className="size-4" />KARANTİNA ALAN</Button>
                                    </div>
                                </div>
                            </div>
                        </ScrollArea>
                    </TabsContent>
                </Tabs>
            </aside>
        )}

        <div 
            className="flex-1 overflow-auto bg-[#0f172a] relative scrollbar-hide perspective-2000" 
            onDragOver={(e) => e.preventDefault()} 
            onDrop={handleDrop} 
            onClick={() => { setSelectedMachineId(null); setSelectedElementId(null); }}
        >
            <div 
                className="relative bg-[#0f172a] transition-transform duration-500 origin-top-left isometric-container"
                style={{ 
                    width: `${CANVAS_WIDTH}px`, 
                    height: `${CANVAS_HEIGHT}px`, 
                    transform: `scale(${zoom}) rotateX(55deg) rotateZ(-45deg)`,
                    backgroundImage: `linear-gradient(to right, rgba(255, 255, 255, 0.03) 1px, transparent 1px), linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px)`,
                    backgroundSize: '40px 40px',
                    marginLeft: '20%',
                    marginTop: '10%'
                }}
            >
                {/* Ground markings */}
                <div className="absolute inset-0 pointer-events-none">
                    <div className="absolute top-[5%] left-[5%] w-[90%] h-[90%] border-4 border-primary/5 border-dashed rounded-[60px]"></div>
                </div>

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
                                selectedElementId === el.id && "ring-4 ring-primary ring-offset-8 ring-offset-slate-900 z-50 rounded-lg",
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
                                "--target-x": `${deltaX}px`,
                                "--target-y": `${deltaY}px`,
                                animationDuration: `${el.animationSpeed || 10}s`
                            } as React.CSSProperties}
                        >
                            {el.type === 'text' && <span className="billboard-element" style={{ fontSize: `${el.fontSize}px`, color: el.color, fontWeight: 'bold', whiteSpace: 'nowrap' }}>{el.text}</span>}
                            {el.type === 'line' && <div style={{ width: '100%', height: '100%', backgroundColor: el.color }} />}
                            {el.type === 'personnel' && <RealisticPersonnel color={el.color} />}
                            {el.type === 'forklift' && <RealisticForklift color={el.color} />}
                            {el.type === 'pallet' && <RealisticPallet color={el.color} />}
                            {el.type === 'empty_pallet' && <RealisticEmptyPallet />}
                            {el.type === 'conveyor' && <RealisticConveyor color={el.color} />}
                            {el.type === 'warehouse_stock' && <RealisticWarehouseStock color={el.color} />}
                            {el.type === 'pallet_jack' && <RealisticPalletJack color={el.color} />}
                            {el.type === 'washing_machine' && <RealisticWashingMachine color={el.color} />}
                            {el.type === 'computer_desk' && <DetailedComputerDesk />}
                            {el.type === 'office_desk' && <DetailedOfficeTable />}
                            {el.type === 'xray_machine' && <RealisticXRayMachine />}
                            {el.type === 'security_officer' && <RealisticPersonnel color="#1e293b" />}
                            {el.type === 'industrial_shelf' && <RealisticIndustrialShelf color={el.color} />}
                            
                            {/* Signboards (Billboarded) */}
                            {el.type === 'work_order_sign' && <WorkOrderSign order={workOrders.find(wo => wo.id === el.linkedId)} departments={departments} />}
                            {el.type === 'shipments_sign' && <ShipmentsSign shipments={shipments} />}
                            {el.type === 'cup_ors_shipment_sign' && <CupOrsShipmentSign cupShipments={cupShipments} />}
                            {el.type === 'malfunction_sign' && <MalfunctionsSign malfunctions={malfunctions} />}
                            {el.type === 'downtime_sign' && <DowntimesSign downtimes={downtimes} />}
                            {el.type === 'quarantine_area' && <QuarantineAreaDisplay items={quarantineItems} />}
                            
                            {/* Structural Elements */}
                            {el.type === 'empty_room' && <div className="bg-slate-800/50 border-2 border-slate-700 w-full h-full rounded-lg flex items-start p-2"><span className="text-[10px] font-bold text-slate-500">ODA</span></div>}
                            {el.type === 'manager_office' && <div className="bg-slate-800/80 border-2 border-slate-600 w-full h-full rounded-lg flex items-start p-2"><Lock className="size-4 text-slate-500 mr-1"/><span className="text-[10px] font-bold text-slate-400">YÖNETİCİ</span></div>}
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
                            style={{ left: `${layout.x}px`, top: `${layout.y}px`, zIndex: 10 }}
                        >
                            {isEditMode && (
                                <Button 
                                    variant="destructive" size="icon" 
                                    className="absolute -top-24 -left-8 size-8 rounded-full z-[100] shadow-2xl opacity-0 group-hover:opacity-100 transition-opacity billboard-element"
                                    onClick={(e) => { e.stopPropagation(); handleRemoveFromLayout(machine.id); }}
                                ><X className="size-4" /></Button>
                            )}
                            <MachineCube 
                                machine={machine}
                                isSelected={selectedMachineId === machine.id}
                                onClick={() => { setSelectedMachineId(machine.id); setSelectedElementId(null); }}
                            />
                        </div>
                    );
                })}
            </div>
        </div>

        <aside className={cn(
            "w-[450px] bg-slate-950 border-l border-slate-800 shadow-[-20px_0_50px_rgba(0,0,0,0.5)] z-40 flex flex-col transition-transform duration-500 absolute right-0 top-0 h-full",
            (!selectedMachineId && !selectedElementId) && "translate-x-full"
        )}>
            {selectedMachine && (
                <>
                    <div className="p-8 border-b border-slate-800 flex justify-between items-start bg-slate-900/50">
                        <div>
                            <Badge className="mb-3 bg-primary text-white font-black px-2.5 py-0.5 h-6 text-[10px] uppercase tracking-widest">{selectedMachine.department}</Badge>
                            <h2 className="text-3xl font-black text-white tracking-tighter leading-none">{selectedMachine.name.toUpperCase()}</h2>
                        </div>
                        <Button variant="ghost" size="icon" onClick={() => setSelectedMachineId(null)} className="rounded-full size-10 text-slate-400 hover:text-white"><X className="size-5"/></Button>
                    </div>
                    <ScrollArea className="flex-1">
                        <div className="p-8 space-y-6">
                            <div className="space-y-4">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Görsel Ayarları</Label>
                                <Input 
                                    className="bg-slate-900 border-slate-800 text-white"
                                    value={selectedMachine.imageUrl || ""} 
                                    onChange={(e) => useStore.getState().updateMachine(selectedMachine.id, { imageUrl: e.target.value })}
                                    placeholder="Makine 3D Render URL..."
                                />
                                <div className="aspect-video relative rounded-lg overflow-hidden border border-slate-800 bg-slate-900/50 flex items-center justify-center">
                                    {selectedMachine.imageUrl ? (
                                        <Image src={selectedMachine.imageUrl} alt={selectedMachine.name} fill className="object-contain" />
                                    ) : (
                                        <div className="text-center p-4">
                                            <Factory className="size-12 text-slate-700 mx-auto mb-2" />
                                            <p className="text-[10px] text-slate-500 uppercase font-bold">Önizleme Yok</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                            
                            <div className="pt-4 border-t border-slate-800">
                                <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-4">Makine Bilgileri</h4>
                                <div className="space-y-2">
                                    <div className="flex justify-between py-2 border-b border-slate-800/50">
                                        <span className="text-xs text-slate-400">Durum:</span>
                                        <Badge variant={selectedMachine.status === 'Aktif' ? 'default' : 'destructive'} className="text-[10px] uppercase">
                                            {selectedMachine.status}
                                        </Badge>
                                    </div>
                                    <div className="flex justify-between py-2 border-b border-slate-800/50">
                                        <span className="text-xs text-slate-400">Bölüm:</span>
                                        <span className="text-xs font-bold text-slate-200">{selectedMachine.department}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </ScrollArea>
                </>
            )}

            {selectedElement && (
                <>
                    <div className="p-8 border-b border-slate-800 flex justify-between items-start bg-slate-900/50">
                        <div>
                            <Badge className="mb-3 bg-slate-800 text-white font-black px-2.5 py-0.5 h-6 text-[10px] uppercase tracking-widest">Öğe Özellikleri</Badge>
                            <h2 className="text-3xl font-black text-white tracking-tighter leading-none">{selectedElement.type.toUpperCase().replace('_', ' ')}</h2>
                        </div>
                        <Button variant="ghost" size="icon" onClick={() => setSelectedElementId(null)} className="rounded-full size-10 text-slate-400 hover:text-white"><X className="size-5"/></Button>
                    </div>

                    <ScrollArea className="flex-1">
                        <div className="p-8 space-y-6">
                            {selectedElement.type === 'work_order_sign' && (
                                <div className="space-y-4 p-4 border rounded-xl bg-primary/5 border-primary/20">
                                    <h4 className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-2">
                                        <TrendingUp className="size-3" /> İş Emri Bağla
                                    </h4>
                                    <Select 
                                        value={selectedElement.linkedId || "none"} 
                                        onValueChange={(val) => updateFloorElement(selectedElement.id, { linkedId: val === "none" ? undefined : val })}
                                    >
                                        <SelectTrigger className="bg-slate-900 border-slate-800 text-white"><SelectValue placeholder="İş Emri Seç..." /></SelectTrigger>
                                        <SelectContent className="bg-slate-900 border-slate-800 text-white">
                                            <SelectItem value="none">Seçilmedi</SelectItem>
                                            {workOrders.map(wo => <SelectItem key={wo.id} value={wo.id}>{wo.id_custom} - {wo.markalama}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}

                            {(selectedElement.type === 'personnel' || selectedElement.type === 'forklift') && (
                                <div className="space-y-4 p-4 border rounded-xl bg-slate-900 border-slate-800">
                                    <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                                        <Play className="size-3" /> Devriye / Görev Ayarları
                                    </h4>
                                    <div className="space-y-2">
                                        <Label className="text-xs text-slate-300">Hedef Makine (Devriye Rotası)</Label>
                                        <Select 
                                            value={selectedElement.targetId || "none"} 
                                            onValueChange={(val) => updateFloorElement(selectedElement.id, { targetId: val === "none" ? undefined : val })}
                                        >
                                            <SelectTrigger className="bg-slate-950 border-slate-800 text-white"><SelectValue placeholder="Makine Seç..." /></SelectTrigger>
                                            <SelectContent className="bg-slate-950 border-slate-800 text-white">
                                                <SelectItem value="none">Hareketsiz (Sabit)</SelectItem>
                                                {machines.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-3 pt-2">
                                        <div className="flex justify-between text-[10px] font-bold text-slate-500 uppercase">
                                            <span>Hareket Hızı</span>
                                            <span>{selectedElement.animationSpeed || 10}s</span>
                                        </div>
                                        <Slider 
                                            value={[selectedElement.animationSpeed || 10]} 
                                            onValueChange={([val]) => updateFloorElement(selectedElement.id, { animationSpeed: val })} 
                                            min={2} max={30} step={1}
                                        />
                                    </div>
                                </div>
                            )}

                            {selectedElement.type === 'text' && (
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Metin İçeriği</Label>
                                    <Textarea value={selectedElement.text} onChange={(e) => updateFloorElement(selectedElement.id, { text: e.target.value })} className="font-bold text-lg bg-slate-900 border-slate-800 text-white" />
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Genişlik (px)</Label>
                                    <Input className="bg-slate-900 border-slate-800 text-white" type="number" value={selectedElement.width} onChange={(e) => updateFloorElement(selectedElement.id, { width: parseInt(e.target.value) })} />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Yükseklik (px)</Label>
                                    <Input className="bg-slate-900 border-slate-800 text-white" type="number" value={selectedElement.height} onChange={(e) => updateFloorElement(selectedElement.id, { height: parseInt(e.target.value) })} />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Renk</Label>
                                <Input type="color" value={selectedElement.color} onChange={(e) => updateFloorElement(selectedElement.id, { color: e.target.value })} className="h-12 bg-slate-900 border-slate-800 p-1" />
                            </div>

                            <Button className="w-full bg-destructive text-white hover:bg-destructive/90 font-bold" onClick={() => { deleteFloorElement(selectedElement.id); setSelectedElementId(null); }}>
                                <Eraser className="mr-2 size-4" /> Öğeyi Sil
                            </Button>
                        </div>
                    </ScrollArea>
                </>
            )}
        </aside>
      </div>
      
      <style jsx global>{`
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
        
        @keyframes patrol {
            0% { transform: translate(0, 0) scaleX(1); }
            45% { transform: translate(var(--target-x), var(--target-y)) scaleX(1); }
            50% { transform: translate(var(--target-x), var(--target-y)) scaleX(-1); }
            95% { transform: translate(0, 0) scaleX(-1); }
            100% { transform: translate(0, 0) scaleX(1); }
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

        /* 3D Isometric Projection Engine */
        .isometric-container {
            transform-style: preserve-3d;
            perspective: 2000px;
        }

        /* Billboarding: Keeps labels and signs facing the camera directly */
        .billboard-element {
            transform: rotateZ(45deg) rotateX(-55deg) !important;
            transform-origin: center bottom;
        }

        .machine-3d-wrapper {
            transform-style: preserve-3d;
        }

        .machine-3d-body {
            transform-style: preserve-3d;
        }

        .machine-3d-wrapper:hover .machine-3d-body {
            /* hover effect subtle lift */
        }
      `}</style>
    </div>
  );
}

const RealisticWarehouseStock = ({ color }: { color: string }) => (
    <div className="relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-xl">
            <rect x="10" y="60" width="30" height="30" fill={color} stroke="black" strokeWidth="1" rx="2" />
            <rect x="45" y="60" width="30" height="30" fill={color} stroke="black" strokeWidth="1" rx="2" />
            <rect x="25" y="30" width="30" height="30" fill={color} stroke="black" strokeWidth="1" rx="2" />
            <rect x="60" y="30" width="30" height="30" fill={color} stroke="black" strokeWidth="1" rx="2" />
            <rect x="10" y="0" width="30" height="30" fill={color} stroke="black" strokeWidth="1" rx="2" />
        </svg>
    </div>
);

const RealisticPalletJack = ({ color }: { color: string }) => (
    <div className="relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 100 60" className="w-full h-full drop-shadow-lg">
            <rect x="10" y="40" width="60" height="10" rx="2" fill="#475569" />
            <rect x="70" y="10" width="10" height="40" rx="2" fill={color} />
            <rect x="70" y="5" width="20" height="5" rx="2" fill="#1e293b" />
            <circle cx="20" cy="50" r="5" fill="black" />
            <circle cx="60" cy="50" r="5" fill="black" />
        </svg>
    </div>
);

const RealisticWashingMachine = ({ color }: { color: string }) => (
    <div className="relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 80 100" className="w-full h-full drop-shadow-xl">
            <rect x="5" y="5" width="70" height="90" rx="4" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2" />
            <circle cx="40" cy="55" r="25" fill="#f8fafc" stroke={color} strokeWidth="4" />
            <circle cx="40" cy="55" r="15" fill="#bae6fd" opacity="0.5" />
            <rect x="15" y="15" width="50" height="10" rx="2" fill="#94a3b8" />
            <circle cx="60" cy="20" r="3" fill="red" />
        </svg>
    </div>
);

const DetailedOfficeTable = () => (
    <div className="relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 120 80" className="w-full h-full drop-shadow-md">
            <rect x="5" y="30" width="110" height="8" rx="2" fill="#8B4513" />
            <rect x="15" y="38" width="4" height="30" fill="#5D2E0A" />
            <rect x="101" y="38" width="4" height="30" fill="#5D2E0A" />
            <rect x="20" y="15" width="25" height="12" rx="1" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="1" />
            <rect x="22" y="18" width="21" height="1" fill="#e2e8f0" />
            <rect x="22" y="21" width="21" height="1" fill="#e2e8f0" />
            <rect x="70" y="10" width="30" height="18" rx="2" fill="#334155" />
            <rect x="75" y="8" width="20" height="4" rx="1" fill="#1e293b" />
        </svg>
    </div>
);
