"use client"

import * as React from "react"
import { useStore, type ProductionEntry, type Machine, type User } from "@/lib/store"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { 
  Loader2, 
  Settings2, 
  Save, 
  Search, 
  GripVertical, 
  X, 
  Download, 
  FileDown, 
  FileOutput, 
  Edit, 
  Trash2, 
  Check, 
  AlertTriangle 
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { format, isValid, parseISO, startOfWeek, startOfMonth, endOfMonth, endOfDay, startOfDay, subDays } from "date-fns"
import { tr } from "date-fns/locale"
import { cn, parseTurkishDate } from "@/lib/utils"
import _ from "lodash"
import { DndContext, closestCenter, useSensor, useSensors, PointerSensor, DragEndEvent, KeyboardSensor } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import * as XLSX from "xlsx"
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

// Recharts imports for beautiful visualization
import { 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell, 
  Tooltip, 
  Legend, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid 
} from 'recharts';

type Column = {
  id: string
  label: string
  type: 'column'
}

const SortableColumnItem: React.FC<{ column: Column; onRemove: (column: Column) => void; }> = ({ column, onRemove }) => {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: column.id });
  
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-2 p-2 bg-background rounded-md border">
        <Button variant="ghost" size="icon" className="cursor-grab h-8 w-8" {...listeners} {...attributes}>
             <GripVertical className="h-4 w-4" />
        </Button>
        <span className="flex-grow text-sm">{column.label}</span>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => onRemove(column)}>
            <X className="h-4 w-4" />
        </Button>
    </div>
  );
};

const HatReportTable = ({ 
    title, 
    departmentNames, 
    allMachines,
    currentUser,
    updateUserReportConfig,
    fullReportData,
    handleExport,
    handlePdfDownload,
    onRefresh,
}: { 
    title: string;
    departmentNames: string[];
    allMachines: Machine[];
    currentUser: User;
    updateUserReportConfig: (config: any) => Promise<void>;
    fullReportData: any[];
    handleExport: (hatTitle: string, data: any[], columns: Column[], totals: any) => void;
    handlePdfDownload: (tableId: string, fileName: string) => void;
    onRefresh: () => Promise<void>;
}) => {
    const { toast } = useToast();
    const { productionEntries, updateProductionEntry, deleteProductionEntry, hasPermission } = useStore();
    const tableId = `report-table-${title.replace(/\s/g, '-')}`;
    const configId = `kapsulRaporu_${departmentNames[0].replace(/\s/g, '')}`;

    const [allPossibleColumns, setAllPossibleColumns] = React.useState<Column[]>([]);
    const [visibleColumns, setVisibleColumns] = React.useState<Column[]>([]);
    const [initialVisibleColumns, setInitialVisibleColumns] = React.useState<Column[]>([]);
    const [isConfigOpen, setConfigOpen] = React.useState(false);
    const [isSavingConfig, setIsSavingConfig] = React.useState(false);
    
    // Cell details & editing states
    const [selectedCell, setSelectedCell] = React.useState<{ row: any; col: Column } | null>(null);
    const [editingEntryId, setEditingEntryId] = React.useState<string | null>(null);
    const [editMetrics, setEditMetrics] = React.useState<Record<string, string | number>>({});
    const [editTimestamp, setEditTimestamp] = React.useState<string>("");
    const [isSavingEntry, setIsSavingEntry] = React.useState(false);

    const hasConfigChanged = React.useMemo(() => !_.isEqual(initialVisibleColumns, visibleColumns), [initialVisibleColumns, visibleColumns]);

    const hatMachines = React.useMemo(() => 
        allMachines.filter(m => departmentNames.includes(m.department) && !m.name.toLowerCase().includes('montaj pres'))
    , [allMachines, departmentNames]);

    React.useEffect(() => {
        if (hatMachines.length > 0) {
            const baseCols = [
                { id: 'tarih', label: 'Tarih', type: 'column' as const },
                { id: 'vardiya', label: 'Vardiya', type: 'column' as const },
                { id: 'kalibre', label: 'Kalibre', type: 'column' as const },
            ];
            const metricCols: Column[] = [];
            hatMachines.forEach(m => {
                m.metricDefinitions.forEach(def => {
                    metricCols.push({ id: `${m.name}__${def.name}`, label: `${m.name} - ${def.name}`, type: 'column' });
                });
                metricCols.push({ id: `${m.name}__OK`, label: `${m.name} - OK`, type: 'column' });
                metricCols.push({ id: `${m.name}__HataOrani`, label: `${m.name} - Hata Oranı (%)`, type: 'column' });
            });
            
            const allCols = [...baseCols, ..._.uniqBy(metricCols, 'id')];
            setAllPossibleColumns(allCols);
            
            const savedConfig = currentUser?.reportConfigs?.[configId]?.visibleColumns;
            if (savedConfig) {
                const restoredColumns = savedConfig
                    .map((item: any) => allCols.find(c => c.id === item.id || c.id === item))
                    .filter(Boolean) as Column[];
                setVisibleColumns(restoredColumns);
                setInitialVisibleColumns(_.cloneDeep(restoredColumns));
            } else {
                const defaultMetricCols = allCols.filter(c => c.id.endsWith('OK') || c.id.endsWith('HataOrani'));
                const defaultCols = [...baseCols, ...defaultMetricCols];
                setVisibleColumns(defaultCols);
                setInitialVisibleColumns(_.cloneDeep(defaultCols));
            }
        }
    }, [hatMachines, currentUser, configId]);

    const reportDataForThisHat = React.useMemo(() => {
       return fullReportData.filter(row => {
          return hatMachines.some(machine => {
              return visibleColumns.some(col => {
                  if (col.id.startsWith(`${machine.name}__`)) {
                      const value = row[col.id];
                      return value !== undefined && value !== 0 && value !== null && value !== '' && value !== '-';
                  }
                  return false;
              });
          });
       });
    }, [fullReportData, hatMachines, visibleColumns]);

    const reportTotals = React.useMemo(() => {
        if (!reportDataForThisHat || reportDataForThisHat.length === 0) return null;
        const totals: Record<string, number> = {};
        visibleColumns.forEach(col => {
            if (['tarih','vardiya','kalibre'].includes(col.id) || col.id.includes('HataOrani')) return;
            const isRelevantColumn = hatMachines.some(m => col.id.startsWith(`${m.name}__`));
            if(isRelevantColumn) {
                totals[col.id] = _.sumBy(reportDataForThisHat, col.id) || 0;
            }
        });
        return totals;
    }, [reportDataForThisHat, visibleColumns, hatMachines]);

    const handleColumnSelectionChange = (col: Column, checked: boolean) => {
        setVisibleColumns(prev => {
            const newVisibleColumns = prev.filter(c => c.id !== col.id);
            if (checked) {
                return [...newVisibleColumns, col];
            }
            return newVisibleColumns;
        });
    };
    
    const handleRemoveSortableItem = (columnToRemove: Column) => {
       setVisibleColumns(prev => prev.filter(p => p.id !== columnToRemove.id));
     };

    const handleSaveConfiguration = async () => {
        if (!currentUser) return;
        setIsSavingConfig(true);
        try {
            const newConfig = {
              ...currentUser.reportConfigs,
              [configId]: {
                visibleColumns: visibleColumns.map(vc => ({ id: vc.id, label: vc.label, type: vc.type }))
              }
            };
            await updateUserReportConfig(newConfig);
            setInitialVisibleColumns(_.cloneDeep(visibleColumns));
            toast({ title: "Başarılı", description: `${title} yapılandırması kaydedildi.` });
            setConfigOpen(false);
        } catch (error) {
            toast({ title: "Hata", description: "Yapılandırma kaydedilemedi.", variant: "destructive" });
        } finally {
            setIsSavingConfig(false);
        }
    };
    
    const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            setVisibleColumns((items) => {
                const oldIndex = items.findIndex(item => item.id === active.id);
                const newIndex = items.findIndex(item => item.id === over.id);
                return arrayMove(items, oldIndex, newIndex);
            });
        }
    };

    // Filter matching entries for the clicked cell
    const matchingEntries = React.useMemo(() => {
        if (!selectedCell) return [];
        const { row, col } = selectedCell;
        const doubleUnderscoreIndex = col.id.indexOf('__');
        const machineName = doubleUnderscoreIndex !== -1 ? col.id.substring(0, doubleUnderscoreIndex) : '';

        return productionEntries.filter(entry => {
            const entryDate = parseTurkishDate(entry.timestamp)?.toLocaleDateString('tr-TR') || entry.timestamp;
            const vardiya = entry.metrics['Vardiya'] as string;
            const kalibre = entry.metrics['Kalibre'] as string;

            return entryDate === row.tarih && 
                   vardiya === row.vardiya && 
                   kalibre === row.kalibre && 
                   entry.machine === machineName;
        });
    }, [selectedCell, productionEntries]);

    const handleStartEdit = (entry: ProductionEntry) => {
        setEditingEntryId(entry.id);
        setEditMetrics({ ...entry.metrics });
        setEditTimestamp(entry.timestamp);
    };

    const handleSaveEdit = async (entry: ProductionEntry) => {
        setIsSavingEntry(true);
        try {
            await updateProductionEntry(entry.id, {
                metrics: editMetrics,
                timestamp: editTimestamp,
            });
            await onRefresh();
            toast({ title: "Başarılı", description: "Veri başarıyla güncellendi." });
            setEditingEntryId(null);
        } catch (error) {
            toast({ title: "Hata", description: "Veri güncellenirken bir sorun oluştu.", variant: "destructive" });
        } finally {
            setIsSavingEntry(false);
        }
    };

    const handleDeleteEntry = async (entryId: string) => {
        if (!window.confirm("Bu üretim kaydını tamamen silmek istediğinize emin misiniz? Bu işlem geri alınamaz.")) return;
        try {
            await deleteProductionEntry(entryId);
            await onRefresh();
            toast({ title: "Başarılı", description: "Üretim kaydı silindi." });
        } catch (error) {
            toast({ title: "Hata", description: "Veri silinirken bir sorun oluştu.", variant: "destructive" });
        }
    };

    const canEdit = hasPermission('enter_direct_production') || currentUser?.role === 'Admin';

    // Group visible columns by machine for spanning headers
    const relevantColumns = React.useMemo(() => {
        return visibleColumns.filter(col => 
            ['tarih', 'vardiya', 'kalibre'].includes(col.id) || 
            hatMachines.some(m => col.id.startsWith(`${m.name}__`))
        );
    }, [visibleColumns, hatMachines]);

    const machineGroups = React.useMemo(() => {
        const groups: { machineName: string; shortName: string; cols: Column[] }[] = [];
        const seen = new Set<string>();
        relevantColumns.forEach(col => {
            if (['tarih', 'vardiya', 'kalibre'].includes(col.id)) return;
            const dblIdx = col.id.indexOf('__');
            if (dblIdx === -1) return;
            const machineName = col.id.substring(0, dblIdx);
            if (!seen.has(machineName)) {
                seen.add(machineName);
                // Remove numeric prefix like "1. Hat ", "2. Hat " etc., but keep the descriptive name (e.g. "Kapsül Paketleme")
                const shortName = machineName.replace(/^[0-9]+\.\s*(Hat|Hattı)\s*/i, '');
                groups.push({
                    machineName,
                    shortName,
                    cols: relevantColumns.filter(c => c.id.startsWith(`${machineName}__`))
                });
            }
        });
        return groups;
    }, [relevantColumns]);

    // Short label for a metric column: extract only the part after " - "
    const getShortLabel = (col: Column): string => {
        const parts = col.label.split(' - ');
        if (parts.length > 1) return parts[parts.length - 1];
        return col.label;
    };

    const baseCols = relevantColumns.filter(c => ['tarih', 'vardiya', 'kalibre'].includes(c.id));

    return (
        <Card id={tableId} className="flex-1 w-full min-w-0 flex flex-col border border-slate-200/80 shadow-sm rounded-lg">
            <CardHeader className="bg-gradient-to-r from-slate-50 to-slate-100/80 border-b py-2.5 px-3">
                <div className="flex justify-between items-center">
                    <CardTitle className="text-sm font-extrabold text-slate-800 tracking-tight">{title}</CardTitle>
                    <div className="flex items-center gap-1">
                         <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px]" onClick={() => handleExport(title, reportDataForThisHat, visibleColumns, reportTotals)}>
                            <Download className="h-3 w-3 mr-1 text-slate-500" /> Excel
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px]" onClick={() => handlePdfDownload(tableId, title)}>
                            <FileDown className="h-3 w-3 mr-1 text-slate-500" /> PDF
                        </Button>
                        {hasConfigChanged && <Badge variant="destructive" className="text-[9px] h-5 px-1.5">Kaydedilmemiş</Badge>}
                        <Button variant="ghost" size="sm" className="h-7 px-2 text-[10px]" onClick={() => setConfigOpen(true)}><Settings2 className="mr-1 h-3 w-3"/>Sütunlar</Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="flex-1 p-0 overflow-x-auto scrollbar-thin">
                 <table className="w-full border-collapse text-[10px]">
                    <thead>
                        {/* Machine group spanning headers */}
                        <tr className="bg-slate-700 text-white">
                            {baseCols.length > 0 && (
                                <th colSpan={baseCols.length} className="px-1 py-1 text-[9px] font-bold text-center border-r border-slate-600 whitespace-nowrap">Genel</th>
                            )}
                            {machineGroups.map(g => (
                                <th key={g.machineName} colSpan={g.cols.length} className="px-1 py-1 text-[9px] font-bold text-center border-r border-slate-600 whitespace-nowrap">
                                    {g.shortName}
                                </th>
                            ))}
                        </tr>
                        {/* Individual column headers */}
                        <tr className="bg-slate-100">
                            {baseCols.map(col => (
                                <th key={col.id} className="px-1 py-1 text-[9px] font-semibold text-center text-slate-600 border-r border-b border-slate-200">{col.label}</th>
                            ))}
                            {machineGroups.map(g => g.cols.map(col => (
                                <th key={col.id} className="px-1 py-1 text-[9px] font-semibold text-center text-slate-600 border-r border-b border-slate-200">{getShortLabel(col)}</th>
                            )))}
                        </tr>
                    </thead>
                    <tbody>
                        {reportDataForThisHat.length > 0 && reportTotals && (
                            <tr className="bg-slate-200/70 font-bold">
                                {baseCols.map((col, index) => (
                                    <td key={`total-${col.id}`} className="px-1 py-0.5 text-[9px] border-r border-b border-slate-200 text-center font-bold text-slate-700">{index === 0 ? 'TOPLAM' : ''}</td>
                                ))}
                                {machineGroups.map(g => g.cols.map(col => {
                                    if (col.id.includes('HataOrani')) return <td key={`total-${col.id}`} className="px-1 py-0.5 text-[9px] text-center border-r border-b border-slate-200 text-slate-500">-</td>;
                                    const totalValue = reportTotals?.[col.id] || 0;
                                    return <td key={`total-${col.id}`} className="px-1 py-0.5 text-[9px] text-center border-r border-b border-slate-200 font-bold text-slate-800">{totalValue > 0 ? totalValue.toLocaleString('tr-TR') : '-'}</td>
                                }))}
                            </tr>
                        )}
                        {reportDataForThisHat.map((row, index) => {
                            return (
                                <tr key={index} className={cn(
                                    "transition-colors",
                                    row.kalibre === "SP" && (row.vardiya === 'Y' ? "bg-green-500/15 hover:bg-green-500/25" : "bg-green-300/15 hover:bg-green-300/25"),
                                    row.kalibre === "SR" && (row.vardiya === 'Y' ? "bg-red-500/15 hover:bg-red-500/25" : "bg-red-300/15 hover:bg-red-300/25"),
                                    row.kalibre === "LR" && (row.vardiya === 'Y' ? "bg-blue-500/15 hover:bg-blue-500/25" : "bg-blue-300/15 hover:bg-blue-300/25"),
                                )}>
                                    {baseCols.map(col => (
                                        <td key={`${col.id}-${index}`} className="px-1 py-0.5 text-[9px] text-center border-r border-b border-slate-200 whitespace-nowrap text-slate-700">{row[col.id] || '-'}</td>
                                    ))}
                                    {machineGroups.map(g => g.cols.map(col => {
                                        const cellValue = row[col.id];
                                        let displayValue: any = cellValue;
                                        if (typeof cellValue === 'number') {
                                            if (col.id.includes('HataOrani')) {
                                                displayValue = `%${cellValue.toFixed(1).replace('.', ',')}`;
                                            } else {
                                                displayValue = cellValue !== 0 ? cellValue.toLocaleString('tr-TR') : '-';
                                            }
                                        }
                                        const isClickable = !col.id.includes('HataOrani');
                                        return (
                                            <td
                                                key={`${col.id}-${index}`}
                                                className={cn(
                                                    "px-1 py-0.5 text-[9px] text-center border-r border-b border-slate-200 tabular-nums",
                                                    isClickable && "cursor-pointer hover:bg-slate-300/40 hover:font-bold text-slate-800"
                                                )}
                                                onClick={() => isClickable && setSelectedCell({ row, col })}
                                                title={isClickable ? "Detayları görmek için tıklayın" : undefined}
                                            >
                                                {displayValue || '-'}
                                            </td>
                                        );
                                    }))}
                                </tr>
                            )
                        })}
                    </tbody>
                </table>
            </CardContent>
            
            {/* Sütun Yapılandırma Modalı */}
            <Dialog open={isConfigOpen} onOpenChange={setConfigOpen}>
                <DialogContent className="max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>{title} Sütunlarını Yapılandır</DialogTitle>
                    </DialogHeader>
                    <div className="py-4 grid grid-cols-2 gap-8">
                        <div className="space-y-4">
                            <h4 className="font-semibold text-slate-700">Kullanılabilir Sütunlar</h4>
                            <ScrollArea className="h-96 border rounded-md p-4 bg-slate-50">
                                {hatMachines.map(machine => (
                                    <div key={machine.id} className="mb-4 bg-white p-3 rounded-lg border">
                                        <h5 className="font-bold text-sm text-slate-800 mb-2 border-b pb-1">{machine.name}</h5>
                                        <div className="pl-2 space-y-2">
                                            {allPossibleColumns.filter(c => c.id.startsWith(`${machine.name}__`)).map(col => {
                                                const isSelected = visibleColumns.some(vc => vc.id === col.id);
                                                return (
                                                    <div key={col.id} className="flex items-center space-x-2">
                                                        <Checkbox id={`check-${configId}-${col.id}`} checked={isSelected} onCheckedChange={(checked) => handleColumnSelectionChange(col, !!checked)} />
                                                        <label htmlFor={`check-${configId}-${col.id}`} className="text-sm cursor-pointer">{col.label.split(' - ')[1]}</label>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </ScrollArea>
                        </div>
                        <div className="space-y-4">
                            <h4 className="font-semibold text-slate-700">Seçili Sütunlar ve Sıralama</h4>
                            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                                <ScrollArea className="h-96 border rounded-md p-2">
                                    <SortableContext items={visibleColumns.map(c => c.id)} strategy={verticalListSortingStrategy}>
                                        <div className="space-y-2">
                                            {visibleColumns.map((col, index) => (
                                                <SortableColumnItem key={`${col.id}-${index}`} column={col} onRemove={handleRemoveSortableItem} />
                                            ))}
                                        </div>
                                    </SortableContext>
                                </ScrollArea>
                            </DndContext>
                        </div>
                    </div>
                     <DialogFooter>
                        <Button variant="outline" onClick={() => setConfigOpen(false)}>İptal</Button>
                        <Button onClick={handleSaveConfiguration} disabled={isSavingConfig || !hasConfigChanged}>
                            {isSavingConfig ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Yapılandırmayı Kaydet
                        </Button>
                     </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Hücre Detay ve Veri Düzenleme Modalı */}
            <Dialog open={!!selectedCell} onOpenChange={() => { setSelectedCell(null); setEditingEntryId(null); }}>
                <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-bold flex items-center gap-2">
                            <span>Veri Detayı ve Düzenleme</span>
                        </DialogTitle>
                        <DialogDescription>
                            {selectedCell && (
                                <span className="text-sm font-semibold text-slate-500">
                                    {selectedCell.row.tarih} | Vardiya: {selectedCell.row.vardiya} | Kalibre: {selectedCell.row.kalibre} | Sütun: {selectedCell.col.label}
                                </span>
                            )}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="py-4 space-y-4">
                        <h4 className="font-bold text-slate-700">Bu Toplama Ait Girişler ({matchingEntries.length} Adet)</h4>
                        
                        {matchingEntries.length === 0 ? (
                            <div className="text-center py-8 text-slate-400 flex flex-col items-center gap-2">
                                <AlertTriangle className="h-8 w-8 text-yellow-500" />
                                <span>Bu kritere uygun detaylı girdi kaydı bulunamadı.</span>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {matchingEntries.map((entry) => {
                                    const isEditing = editingEntryId === entry.id;

                                    return (
                                        <Card key={entry.id} className={cn("border-l-4 transition-all shadow-sm", isEditing ? "border-l-indigo-600 bg-indigo-50/20" : "border-l-slate-400 bg-white")}>
                                            <CardContent className="p-4 space-y-4">
                                                <div className="flex justify-between items-start">
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-xs text-slate-500 font-mono">{entry.timestamp}</span>
                                                            <Badge variant="outline" className="text-[10px]">{entry.operator}</Badge>
                                                        </div>
                                                    </div>
                                                    
                                                    {canEdit && !isEditing && (
                                                        <div className="flex items-center gap-2">
                                                            <Button size="sm" variant="outline" className="h-8 border-slate-300" onClick={() => handleStartEdit(entry)}>
                                                                <Edit className="h-3 w-3 mr-1" /> Düzenle
                                                            </Button>
                                                            <Button size="sm" variant="ghost" className="h-8 text-destructive hover:bg-destructive/10" onClick={() => handleDeleteEntry(entry.id)}>
                                                                <Trash2 className="h-3 w-3" />
                                                            </Button>
                                                        </div>
                                                    )}
                                                </div>

                                                {isEditing ? (
                                                    <div className="space-y-4 border-t pt-3">
                                                        <div className="grid grid-cols-2 gap-4">
                                                            <div className="space-y-1 col-span-2">
                                                                <Label className="text-xs font-semibold text-slate-700">Kayıt Tarih ve Saati</Label>
                                                                <Input 
                                                                    type="text"
                                                                    value={editTimestamp}
                                                                    onChange={(e) => setEditTimestamp(e.target.value)}
                                                                    placeholder="Örn: 02.06.2026 15:30:00"
                                                                />
                                                            </div>
                                                            {Object.entries(editMetrics).map(([metricName, val]) => {
                                                                // Don't edit structural metrics like Calibre or Vardiya directly here to keep aggregation consistent
                                                                if (['Vardiya', 'Kalibre', 'Makine'].includes(metricName)) return null;
                                                                return (
                                                                    <div key={metricName} className="space-y-1">
                                                                        <Label className="text-xs font-semibold text-slate-700">{metricName}</Label>
                                                                        <Input 
                                                                            type={typeof val === 'number' ? 'number' : 'text'}
                                                                            value={val}
                                                                            onChange={(e) => setEditMetrics(prev => ({
                                                                                ...prev,
                                                                                [metricName]: typeof val === 'number' ? Number(e.target.value) : e.target.value
                                                                            }))}
                                                                        />
                                                                    </div>
                                                                )
                                                            })}
                                                        </div>
                                                        <div className="flex justify-end gap-2">
                                                            <Button size="sm" variant="outline" onClick={() => setEditingEntryId(null)}>İptal</Button>
                                                            <Button size="sm" onClick={() => handleSaveEdit(entry)} disabled={isSavingEntry}>
                                                                {isSavingEntry ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Check className="h-3 w-3 mr-1" />}
                                                                Değişiklikleri Kaydet
                                                            </Button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="space-y-2">
                                                        <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2 rounded-md border text-xs">
                                                            {Object.entries(entry.metrics).map(([metricName, val]) => {
                                                                if (['Vardiya', 'Kalibre', 'Makine'].includes(metricName)) return null;
                                                                return (
                                                                    <div key={metricName} className="flex justify-between">
                                                                        <span className="text-slate-500">{metricName}:</span>
                                                                        <span className="font-bold text-slate-800">
                                                                            {typeof val === 'number' ? val.toLocaleString('tr-TR') : String(val)}
                                                                        </span>
                                                                    </div>
                                                                )
                                                            })}
                                                        </div>
                                                    </div>
                                                )}
                                            </CardContent>
                                        </Card>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    
                    <DialogFooter>
                        <Button variant="outline" onClick={() => { setSelectedCell(null); setEditingEntryId(null); }}>Kapat</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Card>
    )
}

export default function KapsulRaporuPage() {
    const { machines, fetchMachines, fetchAndSetProductionEntries, productionEntries, dataLoaded, currentUser, updateUserReportConfig } = useStore();
    const { toast } = useToast();

    const [isLoading, setIsLoading] = React.useState(false);
    const [wasReportGenerated, setWasReportGenerated] = React.useState(false);
    const [dateRange, setDateRange] = React.useState(() => {
        const today = startOfDay(new Date());
        return { from: today, to: today };
    });
    const [draftFrom, setDraftFrom] = React.useState(() => format(dateRange.from, "yyyy-MM-dd"));
    const [draftTo, setDraftTo] = React.useState(() => format(dateRange.to, "yyyy-MM-dd"));
    const from = parseISO(draftFrom);
    const to = parseISO(draftTo);
    const validDraft = isValid(from) && isValid(to) && from <= to;
    const datesChanged = draftFrom !== format(dateRange.from, "yyyy-MM-dd") || draftTo !== format(dateRange.to, "yyyy-MM-dd");
    const [fullReportData, setFullReportData] = React.useState<any[]>([]);
    
    // Export Dialog State
    const [isExportDialogOpen, setExportDialogOpen] = React.useState(false);
    const [exportType, setExportType] = React.useState<'excel' | 'pdf' | null>(null);
    const [selectedHatsForExport, setSelectedHatsForExport] = React.useState<string[]>(['1', '2', '3']);

    React.useEffect(() => { fetchMachines(); }, [fetchMachines]);
    
    const loadReport = async (range: typeof dateRange) => {
        setIsLoading(true);
        try {
            await fetchAndSetProductionEntries({
                date: range,
                selectedCategory: 'Kapsül Montaj',
                selectedHat: 'all',
                selectedDepartment: 'all',
                selectedMachine: 'all',
                selectedWorkOrder: 'all'
            });
            setDateRange(range);
            setWasReportGenerated(true);
        } catch {
            toast({ title: "Hata", description: "Rapor yüklenemedi. Tekrar deneyin.", variant: "destructive" });
        } finally {
            setIsLoading(false);
        }
    };
    const handleGenerateReport = () => {
        if (validDraft && !isLoading) void loadReport({ from, to });
    };
    const refreshReport = () => loadReport(dateRange);

    React.useEffect(() => {
        const from = startOfDay(dateRange.from);
        const to = endOfDay(dateRange.to);
        const filteredEntries = productionEntries.filter(entry => {
            const entryDate = parseTurkishDate(entry.timestamp) || (entry.queryTimestamp ? new Date(entry.queryTimestamp) : new Date(0));
            return entryDate >= from && entryDate <= to;
        });

        const groupedByDateVardiyaKalibre = _.groupBy(filteredEntries, (entry) => {
            const datePart = parseTurkishDate(entry.timestamp)?.toLocaleDateString('tr-TR') || entry.timestamp;
            const vardiya = entry.metrics['Vardiya'] as string || 'Bilinmiyor';
            const kalibre = entry.metrics['Kalibre'] as string || 'Bilinmiyor';
            return `${datePart}#${vardiya}#${kalibre}`;
        });
        
        let processedData = Object.entries(groupedByDateVardiyaKalibre).map(([key, entries]) => {
            const [tarih, vardiya, kalibre] = key.split('#');
            const row: any = { id: key, tarih, vardiya, kalibre };
            
            machines.forEach(m => {
                const machineEntries = entries.filter(e => e.machine === m.name);
                if (machineEntries.length === 0) return;

                let primaryProdMetric = m.metricDefinitions.find(d => d.role === 'primary')?.name;
                if (!primaryProdMetric) {
                    if (m.name.includes('Paketleme')) {
                        primaryProdMetric = m.metricDefinitions.find(d => d.name === 'Paketlenen Adet' || d.name === 'Paketlenen adet')?.name || 'Paketlenen Adet';
                    } else {
                        primaryProdMetric = m.metricDefinitions.find(d => d.name === 'Üretim Adedi' || d.name === 'Üretim adeti' || d.name === 'Üretim')?.name || 'Üretim Adedi';
                    }
                }

                let scrapMetric = m.metricDefinitions.find(d => d.role === 'scrap')?.name;
                if (!scrapMetric) {
                    scrapMetric = m.metricDefinitions.find(d => d.name === 'Hurda' || d.name === 'Hurda Adeti' || d.name === 'Hurda adeti' || d.name === 'Paketleme Hurdası')?.name || 'Hurda';
                }

                const uretim = _.sumBy(machineEntries, e => {
                    const val = e.metrics[primaryProdMetric] !== undefined ? e.metrics[primaryProdMetric] : (e.metrics['Paketlenen Adet'] || e.metrics['Paketlenen adet'] || e.metrics['Üretim Adedi'] || e.metrics['Üretim adeti'] || 0);
                    return Number(val) || 0;
                });
                const hurda = _.sumBy(machineEntries, e => {
                    const val = e.metrics[scrapMetric] !== undefined ? e.metrics[scrapMetric] : (e.metrics['Hurda'] || e.metrics['Hurda Adeti'] || e.metrics['Hurda adeti'] || e.metrics['Paketleme Hurdası'] || 0);
                    return Number(val) || 0;
                });
                
                row[`${m.name}__OK`] = uretim - hurda;
                row[`${m.name}__HataOrani`] = uretim > 0 ? (hurda / uretim) * 100 : 0;
                
                m.metricDefinitions.forEach(def => {
                     const total = _.sumBy(machineEntries, entry => Number(entry.metrics[def.name]) || 0);
                     row[`${m.name}__${def.name}`] = total;
                });
            });
            return row;
        });
        
        const sortedData = processedData.sort((a,b) => (parseTurkishDate(a.tarih) || new Date(0)).getTime() - (parseTurkishDate(b.tarih) || new Date(0)).getTime());
        setFullReportData(sortedData);

    }, [productionEntries, machines, dateRange]);
    
    const packageTotals = React.useMemo(() => {
      if (!fullReportData) return { SP: 0, SR: 0, LR: 0 };
      const totals = { SP: 0, SR: 0, LR: 0 };
      const paketlemeMachines = machines.filter(m => m.name.includes("Paketleme"));

      fullReportData.forEach(row => {
          let rowTotal = 0;
          paketlemeMachines.forEach(m => {
              const uretimMetric = m.metricDefinitions.find(d => d.role === 'primary')?.name || 'Paketlenen Adet';
              rowTotal += row[`${m.name}__${uretimMetric}`] || 0;
          });
          if (row.kalibre === 'SP') totals.SP += rowTotal;
          else if (row.kalibre === 'SR') totals.SR += rowTotal;
          else if (row.kalibre === 'LR') totals.LR += rowTotal;
      });
      return totals;
    }, [fullReportData, machines]);

    // Pie chart data for calibre distribution
    const pieChartData = React.useMemo(() => {
        return Object.entries(packageTotals)
            .filter(([_, total]) => (total as number) > 0)
            .map(([kalibre, total]) => ({
                name: kalibre === 'SP' ? 'SP 9mm' : kalibre === 'SR' ? 'SR 5.56mm' : 'LR 7.62mm',
                value: total,
                color: kalibre === 'SP' ? '#22c55e' : kalibre === 'SR' ? '#ef4444' : '#3b82f6'
            }));
    }, [packageTotals]);

    // Daily trend data for the area chart
    const dailyTrendData = React.useMemo(() => {
        const dailyMap: Record<string, any> = {};
        const paketlemeMachines = machines.filter(m => m.name.includes("Paketleme"));
        
        fullReportData.forEach(row => {
            let rowTotal = 0;
            paketlemeMachines.forEach(m => {
                const uretimMetric = m.metricDefinitions.find(d => d.role === 'primary')?.name || 'Paketlenen Adet';
                rowTotal += row[`${m.name}__${uretimMetric}`] || 0;
            });
            
            if (!dailyMap[row.tarih]) {
                dailyMap[row.tarih] = { name: row.tarih, SP: 0, SR: 0, LR: 0, Toplam: 0 };
            }
            dailyMap[row.tarih][row.kalibre] = (dailyMap[row.tarih][row.kalibre] || 0) + rowTotal;
            dailyMap[row.tarih].Toplam += rowTotal;
        });

        return Object.values(dailyMap).sort((a, b) => {
            const dateA = parseTurkishDate(a.name) || new Date(0);
            const dateB = parseTurkishDate(b.name) || new Date(0);
            return dateA.getTime() - dateB.getTime();
        });
    }, [fullReportData, machines]);

    const setQuickDateRange = (range: 'today' | 'yesterday' | 'this_week' | 'this_month' | 'last_month') => {
        const today = new Date();
        const yesterday = subDays(today, 1);
        const lastMonth = subDays(startOfMonth(today), 1);
        const [first, last] = {
            today: [today, today],
            yesterday: [yesterday, yesterday],
            this_week: [startOfWeek(today, { weekStartsOn: 1 }), today],
            this_month: [startOfMonth(today), endOfMonth(today)],
            last_month: [startOfMonth(lastMonth), endOfMonth(lastMonth)],
        }[range];
        setDraftFrom(format(first, "yyyy-MM-dd"));
        setDraftTo(format(last, "yyyy-MM-dd"));
    };

    const handleExport = (hatTitle: string, data: any[], columns: Column[], totals: any) => {
        const header = columns.map(c => c.label);
        const dataRows = data.map(row => columns.map(col => {
            const cellValue = row[col.id];
            if (typeof cellValue === 'number') {
                if (col.id.includes('HataOrani')) return `${cellValue.toFixed(2).replace('.', ',')}%`;
                return cellValue;
            }
            return cellValue || '';
        }));

        const totalRow = columns.map((col, index) => {
            if (index === 0) return 'Genel Toplam';
            if (['tarih', 'vardiya', 'kalibre'].includes(col.id) || col.id.includes('HataOrani')) return '';
            return totals?.[col.id] || 0;
        });

        const worksheet = XLSX.utils.aoa_to_sheet([header, ...dataRows, totalRow]);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, hatTitle);
        XLSX.writeFile(workbook, `${hatTitle.replace(/\s/g, '_')}_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    const handlePdfDownload = async (tableId: string, fileName: string) => {
        const tableElement = document.getElementById(tableId);
        if (!tableElement) return;

        toast({ title: 'PDF Oluşturuluyor', description: 'Lütfen bekleyin...' });

        // Clone the table element to prevent editing the live DOM
        const clone = tableElement.cloneNode(true) as HTMLElement;
        clone.style.position = 'absolute';
        clone.style.left = '-9999px';
        clone.style.width = '2400px';
        clone.style.background = 'white';
        clone.style.boxShadow = 'none';
        clone.style.border = '1px solid #e2e8f0';
        clone.style.padding = '24px';

        // Add Header Info (Title and Date Range) to PDF
        const headerDiv = document.createElement('div');
        headerDiv.style.padding = '15px 0 25px 0';
        headerDiv.style.textAlign = 'center';
        headerDiv.style.borderBottom = '2px solid #e2e8f0';
        headerDiv.style.marginBottom = '25px';
        
        const titleEl = document.createElement('h1');
        titleEl.textContent = 'KAPSÜL FABRİKASI ÜRETİM RAPORU';
        titleEl.style.fontSize = '28px';
        titleEl.style.fontWeight = 'bold';
        titleEl.style.color = '#1e293b';
        titleEl.style.margin = '0 0 8px 0';
        headerDiv.appendChild(titleEl);

        const subTitleEl = document.createElement('p');
        const rangeText = dateRange?.from ? (
            dateRange.to ? `${format(dateRange.from, 'dd.MM.yyyy', { locale: tr })} - ${format(dateRange.to, 'dd.MM.yyyy', { locale: tr })}` : format(dateRange.from, 'dd.MM.yyyy', { locale: tr })
        ) : '';
        subTitleEl.textContent = `Rapor Tarih Aralığı: ${rangeText} | Hat: ${fileName || 'Genel Rapor'}`;
        subTitleEl.style.fontSize = '16px';
        subTitleEl.style.color = '#64748b';
        subTitleEl.style.margin = '0';
        headerDiv.appendChild(subTitleEl);

        clone.insertBefore(headerDiv, clone.firstChild);

        // Hide action buttons in header
        const buttonsContainer = clone.querySelector('.flex.items-center.gap-1');
        if (buttonsContainer) {
            (buttonsContainer as HTMLElement).style.display = 'none';
        }

        const tableWrappers = clone.querySelectorAll('.overflow-auto, .overflow-x-auto');
        tableWrappers.forEach(tw => {
            (tw as HTMLElement).style.overflow = 'visible';
            (tw as HTMLElement).style.width = '100%';
        });
        const tableEl = clone.querySelector('table');
        if (tableEl) {
            tableEl.style.width = '100%';
            tableEl.style.tableLayout = 'auto';
        }

        document.body.appendChild(clone);

        try {
            const canvas = await html2canvas(clone, { 
                scale: 2,
                backgroundColor: '#ffffff',
                useCORS: true
            });
            document.body.removeChild(clone);
            const imgData = canvas.toDataURL('image/jpeg', 0.7);

            const pdf = new jsPDF({
                orientation: 'landscape',
                unit: 'pt',
                format: 'a4',
            });

            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            const imgWidth = canvas.width;
            const imgHeight = canvas.height;
            const ratio = imgWidth / imgHeight;
            let finalImgWidth = pdfWidth - 40; // with margin
            let finalImgHeight = finalImgWidth / ratio;
            
            if (finalImgHeight > pdfHeight - 40) {
              finalImgHeight = pdfHeight - 40;
              finalImgWidth = finalImgHeight * ratio;
            }

            const x = (pdfWidth - finalImgWidth) / 2;
            const y = (pdfHeight - finalImgHeight) / 2;

            pdf.addImage(imgData, 'JPEG', x, y, finalImgWidth, finalImgHeight, undefined, 'FAST');
            pdf.save(`${fileName.replace(/\s/g, '_')}.pdf`);
             toast({ title: 'Başarılı', description: 'PDF dosyası indirildi.' });
        } catch(error) {
            console.error("PDF generation error: ", error);
            document.body.removeChild(clone);
            toast({ title: 'Hata', description: 'PDF oluşturulurken bir sorun oluştu.', variant: 'destructive' });
        }
    };
    
    const handleGlobalPdfDownload = async (elements: (HTMLElement | null)[]) => {
        const validElements = elements.filter(Boolean) as HTMLElement[];
        if (validElements.length === 0) {
            toast({ title: "Hata", description: "Seçilen hatlar için veri bulunamadı.", variant: "destructive" });
            return;
        }

        toast({ title: 'Birleşik PDF Oluşturuluyor...', description: 'Bu işlem biraz zaman alabilir.' });

        const container = document.createElement('div');
        container.style.position = 'absolute';
        container.style.left = '-9999px';
        // Dynamically compute width based on number of selected tables (1800px per table to avoid compression)
        const widthPerTable = 1800;
        const totalWidth = Math.max(2200, validElements.length * widthPerTable);
        container.style.width = `${totalWidth}px`;
        container.style.display = 'flex';
        container.style.flexDirection = 'column';
        container.style.gap = '20px';
        container.style.padding = '32px';
        container.style.background = 'white';

        // Add Header Info (Title and Date Range) to PDF
        const headerDiv = document.createElement('div');
        headerDiv.style.padding = '15px 0 25px 0';
        headerDiv.style.textAlign = 'center';
        headerDiv.style.borderBottom = '2px solid #e2e8f0';
        headerDiv.style.marginBottom = '25px';
        headerDiv.style.width = '100%';
        
        const titleEl = document.createElement('h1');
        titleEl.textContent = 'KAPSÜL FABRİKASI ÜRETİM RAPORU';
        titleEl.style.fontSize = '32px';
        titleEl.style.fontWeight = 'bold';
        titleEl.style.color = '#1e293b';
        titleEl.style.margin = '0 0 8px 0';
        headerDiv.appendChild(titleEl);

        const subTitleEl = document.createElement('p');
        const rangeText = dateRange?.from ? (
            dateRange.to ? `${format(dateRange.from, 'dd.MM.yyyy', { locale: tr })} - ${format(dateRange.to, 'dd.MM.yyyy', { locale: tr })}` : format(dateRange.from, 'dd.MM.yyyy', { locale: tr })
        ) : '';
        subTitleEl.textContent = `Rapor Tarih Aralığı: ${rangeText} | Birleşik Hat Raporları`;
        subTitleEl.style.fontSize = '18px';
        subTitleEl.style.color = '#64748b';
        subTitleEl.style.margin = '0';
        headerDiv.appendChild(subTitleEl);

        container.appendChild(headerDiv);

        const summaryCard = document.getElementById('donem-ozeti-card');
        if (summaryCard) {
            const clonedSummary = summaryCard.cloneNode(true) as HTMLElement;
            
            // Force horizontal layout for Period Summary Card in PDF
            const gridEl = clonedSummary.querySelector('.grid');
            if (gridEl) {
                gridEl.classList.remove('grid-cols-1', 'md:grid-cols-3', 'gap-8');
                (gridEl as HTMLElement).style.display = 'grid';
                (gridEl as HTMLElement).style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))';
                (gridEl as HTMLElement).style.gap = '20px';
            }
            
            clonedSummary.classList.remove('shadow-md');
            clonedSummary.style.boxShadow = 'none';
            clonedSummary.style.border = '1px solid #e2e8f0';
            
            container.appendChild(clonedSummary);
        }
        
        const tablesContainer = document.createElement('div');
        tablesContainer.style.display = 'flex';
        tablesContainer.style.gap = '20px';
        tablesContainer.style.width = '100%';
        
        validElements.forEach(el => {
            const clone = el.cloneNode(true) as HTMLElement;
            clone.style.flex = '1 1 0%';
            clone.style.minWidth = '0';
            clone.classList.remove('shadow-md');
            clone.style.boxShadow = 'none';
            clone.style.border = '1px solid #e2e8f0';
            
            // Ensure all columns are fully visible without clipping or scrollbars
            const tableWrappers = clone.querySelectorAll('.overflow-auto, .overflow-x-auto');
            tableWrappers.forEach(tw => {
                (tw as HTMLElement).style.overflow = 'visible';
                (tw as HTMLElement).style.width = '100%';
            });
            const tableEl = clone.querySelector('table');
            if (tableEl) {
                tableEl.style.width = '100%';
                tableEl.style.tableLayout = 'auto';
            }
            
            // Hide action buttons and config indicators in PDF table headers
            const buttonsContainer = clone.querySelector('.flex.items-center.gap-1');
            if (buttonsContainer) {
                (buttonsContainer as HTMLElement).style.display = 'none';
            }
            
            tablesContainer.appendChild(clone);
        });
        
        container.appendChild(tablesContainer);
        document.body.appendChild(container);

        try {
            const canvas = await html2canvas(container, { 
                scale: 2, 
                backgroundColor: '#ffffff', 
                useCORS: true,
                logging: false
            });
            document.body.removeChild(container);
            const imgData = canvas.toDataURL('image/jpeg', 0.85);
            const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

            const margin = 10; // minimum margin
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            const usableWidth = pdfWidth - (margin * 2);
            const usableHeight = pdfHeight - (margin * 2);

            const imgWidth = canvas.width;
            const imgHeight = canvas.height;
            const ratio = imgWidth / imgHeight;
            
            let finalImgWidth = usableWidth; 
            let finalImgHeight = finalImgWidth / ratio;
            
            if (finalImgHeight > usableHeight) {
                finalImgHeight = usableHeight;
                finalImgWidth = finalImgHeight * ratio;
            }

            const x = margin + (usableWidth - finalImgWidth) / 2;
            const y = margin + (usableHeight - finalImgHeight) / 2;

            pdf.addImage(imgData, 'JPEG', x, y, finalImgWidth, finalImgHeight, undefined, 'FAST');
            pdf.save(`Kapsul_Raporu_Birlestirilmis_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
            toast({ title: 'Başarılı', description: 'Birleşik PDF dosyası indirildi.' });

        } catch (error) {
            console.error("Global PDF generation error:", error);
            toast({ title: 'Hata', description: 'Birleşik PDF oluşturulurken bir hata oluştu.', variant: 'destructive' });
            if (document.body.contains(container)) {
                document.body.removeChild(container);
            }
        }
    };

    const handleGlobalExport = () => {
        if (!exportType) return;

        if (exportType === 'pdf') {
            const hatDivs = selectedHatsForExport.map(hatNum => document.getElementById(`report-table-Üretim-Hattı-${hatNum}`));
            handleGlobalPdfDownload(hatDivs);
        } else if (exportType === 'excel') {
            toast({ title: "Henüz Geliştirilmedi", description: "Toplu Excel aktarımı yakında eklenecektir." });
        }
        
        setExportDialogOpen(false);
    };

    const handleOpenExportDialog = (type: 'excel' | 'pdf') => {
        setExportType(type);
        setExportDialogOpen(true);
    };

    const allDataLoaded = dataLoaded.machines && currentUser;
    if (!allDataLoaded) return <div className="flex h-full w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>;

    const hatDepartments = {
        '1': ["1. Hat Kapsül Montaj"],
        '2': ["2. Hat Kapsül Montaj"],
        '3': ["3. Hat Kapsül Montaj"]
    };

    return (
        <div className="flex flex-col gap-6 p-1">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-2xl font-extrabold text-slate-800 tracking-tight flex items-center gap-2">Kapsül Rapor Sayfası</h1>
                </div>
            </div>

            <Card className="border border-slate-200 shadow-md">
                <CardHeader className="bg-slate-50/50 border-b pb-4">
                    <CardTitle className="text-lg font-bold text-slate-700">Rapor Tarih Kontrol Paneli</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 pt-6">
                    <div className="flex flex-wrap items-end gap-3">
                        <div role="group" aria-label="Rapor tarih aralığı" className="grid w-full min-w-0 grid-cols-2 gap-2 sm:w-auto">
                            <div className="min-w-0 space-y-1">
                                <Label htmlFor="kapsul-report-from" className="text-xs font-semibold text-slate-600">Başlangıç</Label>
                                <Input id="kapsul-report-from" type="date" value={draftFrom} onChange={event => setDraftFrom(event.target.value)} disabled={isLoading} className="min-w-0 px-2 sm:px-3" />
                            </div>
                            <div className="min-w-0 space-y-1">
                                <Label htmlFor="kapsul-report-to" className="text-xs font-semibold text-slate-600">Bitiş</Label>
                                <Input id="kapsul-report-to" type="date" value={draftTo} onChange={event => setDraftTo(event.target.value)} disabled={isLoading} className="min-w-0 px-2 sm:px-3" />
                            </div>
                        </div>
                        <Button className="h-10 w-full px-6 font-semibold sm:w-auto" onClick={handleGenerateReport} disabled={isLoading || !validDraft}>
                            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                            Raporu Oluştur
                        </Button>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button variant="outline" className="border-slate-300" size="sm" disabled={isLoading} onClick={() => setQuickDateRange('yesterday')}>Dün</Button>
                            <Button variant="outline" className="border-slate-300" size="sm" disabled={isLoading} onClick={() => setQuickDateRange('today')}>Bugün</Button>
                            <Button variant="outline" className="border-slate-300" size="sm" disabled={isLoading} onClick={() => setQuickDateRange('this_week')}>Bu Hafta</Button>
                            <Button variant="outline" className="border-slate-300" size="sm" disabled={isLoading} onClick={() => setQuickDateRange('this_month')}>Bu Ay</Button>
                            <Button variant="outline" className="border-slate-300" size="sm" disabled={isLoading} onClick={() => setQuickDateRange('last_month')}>Geçen Ay</Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button variant="outline" className="border-slate-300" onClick={() => handleOpenExportDialog('excel')} disabled={isLoading || !wasReportGenerated || fullReportData.length === 0}>
                                <Download className="mr-2 h-4 w-4 text-slate-600" /> Excel'e Aktar
                            </Button>
                            <Button variant="outline" className="border-slate-300" onClick={() => handleOpenExportDialog('pdf')} disabled={isLoading || !wasReportGenerated || fullReportData.length === 0}>
                                <FileDown className="mr-2 h-4 w-4 text-slate-600" /> PDF İndir
                            </Button>
                        </div>
                    </div>
                    {draftFrom && draftTo && !validDraft && <p role="alert" className="text-xs text-destructive">Bitiş tarihi başlangıç tarihinden önce olamaz.</p>}
                    {wasReportGenerated && datesChanged && <p className="text-xs text-muted-foreground">Gösterilen rapor: {format(dateRange.from, "dd.MM.yyyy")} – {format(dateRange.to, "dd.MM.yyyy")}</p>}
                </CardContent>
            </Card>

            {/* Dönem Özeti ve Grafikler */}
            {wasReportGenerated && !isLoading && fullReportData.length > 0 && (
                <Card id="donem-ozeti-card" className="border border-slate-200 shadow-md">
                    <CardHeader className="bg-slate-50/50 border-b pb-4">
                        <CardTitle className="text-xl font-extrabold text-slate-800">Dönem Özet & Analiz Paneli</CardTitle>
                    </CardHeader>
                    <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-6">
                         
                         {/* 1. Paketleme Rakamları */}
                         <div className="space-y-4 bg-slate-50/50 p-4 rounded-xl border border-slate-100 flex flex-col justify-between">
                              <div>
                                  <h3 className="text-md font-bold text-slate-700 border-b pb-2 mb-4">Toplam Paketleme Adetleri</h3>
                                  <div className="space-y-6">
                                      {Object.entries(packageTotals).map(([kalibre, total]) => (
                                          (total as number) > 0 && (
                                              <div key={kalibre} className="flex items-center justify-between p-2 rounded-lg bg-white shadow-sm border border-slate-100">
                                                  <div className="flex items-center gap-3">
                                                      <div className={cn("w-4 h-4 rounded-full", {
                                                          "bg-green-500": kalibre === "SP",
                                                          "bg-red-500": kalibre === "SR",
                                                          "bg-blue-500": kalibre === "LR",
                                                      })}></div>
                                                      <span className="font-extrabold text-slate-800 text-base">{kalibre === 'SP' ? 'SP 9mm' : kalibre === 'SR' ? 'SR 5.56mm' : 'LR 7.62mm'}</span>
                                                  </div>
                                                  <span className="text-xl font-black text-slate-900">{(total as number).toLocaleString('tr-TR')}</span>
                                              </div>
                                          )
                                      ))}
                                  </div>
                              </div>
                              <div className="border-t pt-4 mt-4">
                                  <h4 className="text-xs font-bold text-slate-500 mb-2">Vardiya / Renk Bilgisi</h4>
                                  <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-600 font-medium">
                                      <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded bg-green-300/80 border border-green-500/20"></div>SP 9mm (X/Z)</div>
                                      <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded bg-green-500/80"></div>SP 9mm (Y)</div>
                                      <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded bg-red-300/80 border border-red-500/20"></div>SR 5.56 (X/Z)</div>
                                      <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded bg-red-500/80"></div>SR 5.56 (Y)</div>
                                      <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded bg-blue-300/80 border border-blue-500/20"></div>LR 7.62 (X/Z)</div>
                                      <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded bg-blue-500/80"></div>LR 7.62 (Y)</div>
                                  </div>
                              </div>
                          </div>

                          {/* 2. Kalibre Dağılım Pastası */}
                          <div className="flex flex-col items-center bg-slate-50/50 p-4 rounded-xl border border-slate-100">
                              <h3 className="text-md font-bold text-slate-700 border-b pb-2 mb-4 w-full text-center">Üretim Kalibre Dağılımı</h3>
                              <div className="w-full h-48 flex items-center justify-center">
                                  {pieChartData.length > 0 ? (
                                      <ResponsiveContainer width="100%" height="100%">
                                          <PieChart>
                                              <Pie
                                                  data={pieChartData}
                                                  cx="50%"
                                                  cy="50%"
                                                  innerRadius={45}
                                                  outerRadius={70}
                                                  paddingAngle={4}
                                                  dataKey="value"
                                              >
                                                  {pieChartData.map((entry, index) => (
                                                      <Cell key={`cell-${index}`} fill={entry.color} />
                                                  ))}
                                              </Pie>
                                              <Tooltip 
                                                  formatter={(value) => `${Number(value).toLocaleString('tr-TR')} Adet`}
                                                  contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                                              />
                                              <Legend 
                                                  verticalAlign="bottom" 
                                                  height={36} 
                                                  iconType="circle"
                                                  iconSize={8}
                                                  formatter={(value) => <span className="text-[11px] font-bold text-slate-600">{value}</span>}
                                              />
                                          </PieChart>
                                      </ResponsiveContainer>
                                  ) : (
                                      <span className="text-xs text-slate-400">Veri Yok</span>
                                  )}
                              </div>
                          </div>

                          {/* 3. Günlük Üretim Tablosu */}
                          <div className="bg-slate-50/50 p-4 rounded-xl border border-slate-100 flex flex-col">
                              <h3 className="text-md font-bold text-slate-700 border-b pb-2 mb-4">Günlük Üretim Tablosu (Paketleme)</h3>
                              <div className="w-full h-48 flex-grow">
                                  {dailyTrendData.length > 0 ? (
                                      <ResponsiveContainer width="100%" height="100%">
                                          <AreaChart data={dailyTrendData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                                              <defs>
                                                  <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                                                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25}/>
                                                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                                                  </linearGradient>
                                              </defs>
                                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                              <XAxis 
                                                  dataKey="name" 
                                                  tickLine={false} 
                                                  axisLine={false} 
                                                  tick={{ fill: '#64748b', fontSize: 10, fontWeight: 'bold' }} 
                                              />
                                              <YAxis 
                                                  tickLine={false} 
                                                  axisLine={false} 
                                                  tick={{ fill: '#64748b', fontSize: 10, fontWeight: 'bold' }}
                                                  tickFormatter={(value) => value > 0 ? `${(value/1000).toFixed(0)}k` : '0'}
                                              />
                                              <Tooltip 
                                                  formatter={(value) => [`${Number(value).toLocaleString('tr-TR')} Adet`, 'Üretim']}
                                                  contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                                              />
                                              <Area type="monotone" dataKey="Toplam" stroke="#4f46e5" strokeWidth={2.5} fillOpacity={1} fill="url(#colorTotal)" />
                                          </AreaChart>
                                      </ResponsiveContainer>
                                  ) : (
                                      <span className="text-xs text-slate-400">Veri Yok</span>
                                  )}
                              </div>
                          </div>
                    </CardContent>
                </Card>
            )}

            {isLoading ? (
                <div className="flex justify-center items-center h-96"><Loader2 className="h-10 w-10 animate-spin text-primary" /></div>
            ) : wasReportGenerated ? (
                 <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start w-full">
                    <HatReportTable title="Üretim Hattı 1" departmentNames={hatDepartments['1']} allMachines={machines} currentUser={currentUser!} updateUserReportConfig={updateUserReportConfig} fullReportData={fullReportData} handleExport={handleExport} handlePdfDownload={handlePdfDownload} onRefresh={refreshReport} />
                    <HatReportTable title="Üretim Hattı 2" departmentNames={hatDepartments['2']} allMachines={machines} currentUser={currentUser!} updateUserReportConfig={updateUserReportConfig} fullReportData={fullReportData} handleExport={handleExport} handlePdfDownload={handlePdfDownload} onRefresh={refreshReport} />
                    <HatReportTable title="Üretim Hattı 3" departmentNames={hatDepartments['3']} allMachines={machines} currentUser={currentUser!} updateUserReportConfig={updateUserReportConfig} fullReportData={fullReportData} handleExport={handleExport} handlePdfDownload={handlePdfDownload} onRefresh={refreshReport} />
                </div>
            ) : (
                <div className="text-center py-20 border-2 border-dashed border-slate-200 rounded-xl text-slate-400 bg-slate-50/50">
                    <AlertTriangle className="h-10 w-10 mx-auto mb-2 text-slate-400" />
                    <span className="text-sm font-semibold">Raporu görüntülemek için lütfen tarih aralığı seçip "Raporu Oluştur" butonuna tıklayın.</span>
                </div>
            )}
            
            <Dialog open={isExportDialogOpen} onOpenChange={setExportDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Dışa Aktarılacak Hatları Seçin</DialogTitle>
                        <DialogDescription>
                            {exportType === 'excel' ? 'Excel' : 'PDF'} olarak dışa aktarmak istediğiniz üretim hatlarını seçin.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-2">
                        {['1', '2', '3'].map(hatNum => (
                            <div key={hatNum} className="flex items-center space-x-2">
                                <Checkbox
                                    id={`export-hat-${hatNum}`}
                                    checked={selectedHatsForExport.includes(hatNum)}
                                    onCheckedChange={(checked) => {
                                        setSelectedHatsForExport(prev => 
                                            checked ? [...prev, hatNum] : prev.filter(h => h !== hatNum)
                                        )
                                    }}
                                />
                                <label htmlFor={`export-hat-${hatNum}`} className="text-sm font-medium">Üretim Hattı {hatNum}</label>
                            </div>
                        ))}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setExportDialogOpen(false)}>İptal</Button>
                        <Button onClick={handleGlobalExport} disabled={selectedHatsForExport.length === 0}>
                            <FileOutput className="mr-2 h-4 w-4" />
                            {exportType === 'excel' ? 'Excel Oluştur' : 'PDF Oluştur'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </div>
    );
}
