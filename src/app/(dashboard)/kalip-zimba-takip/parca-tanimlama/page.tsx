"use client"

import * as React from "react"
import { useStore, type PartMapping } from "@/lib/store"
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
import { MoreHorizontal, PlusCircle, Loader2, Trash2 } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import _ from "lodash"

import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"

const SECTIONS = [
    "Örs",
    "Cup",
    "Leadcore",
    "FMJ Pres",
    "Kovan Pres",
    "Tırnak Açma",
];

const PartDialog = ({
    part,
    onSave,
    onCancel,
}: {
    part?: PartMapping | null,
    onSave: (data: Omit<PartMapping, 'id'>) => Promise<void>,
    onCancel: () => void,
}) => {
    const { toast } = useToast();
    const isEditing = !!part;

    const [section, setSection] = React.useState(part?.section || "");
    const [partName, setPartName] = React.useState(part?.partName || "");
    const [partPrefix, setPartPrefix] = React.useState(part?.partPrefix || "");

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!section || !partName || !partPrefix) {
            toast({ title: "Eksik Bilgi", description: "Lütfen tüm alanları doldurun.", variant: "destructive" });
            return;
        }
        if (partPrefix.length > 4) {
            toast({ title: "Hatalı Giriş", description: "Parça Ön Eki 4 karakterden uzun olamaz.", variant: "destructive" });
            return;
        }
        await onSave({ section, partName, partPrefix });
        onCancel();
    };

    return (
         <DialogContent className="sm:max-w-md">
            <form onSubmit={handleSubmit}>
                <DialogHeader>
                    <DialogTitle>{isEditing ? 'Parçayı Düzenle' : 'Yeni Parça Tanımla'}</DialogTitle>
                    <DialogDescription>
                       İlgili bölüm için yeni parça adı ve 4 haneli sabit ön eki tanımlayın.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                     <div className="space-y-2">
                        <Label htmlFor="section">Bölüm</Label>
                        <Select value={section} onValueChange={setSection}>
                            <SelectTrigger id="section"><SelectValue placeholder="Bölüm Seçin" /></SelectTrigger>
                            <SelectContent>
                                {SECTIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="partName">Parça Adı</Label>
                        <Input id="partName" value={partName} onChange={e => setPartName(e.target.value)} placeholder="örn: Kalıp Zımbası" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="partPrefix">Parça Ön Eki (4 Haneli)</Label>
                        <Input id="partPrefix" value={partPrefix} onChange={e => setPartPrefix(e.target.value.toUpperCase())} placeholder="örn: 42PC" maxLength={4} />
                    </div>
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onCancel}>İptal</Button>
                    <Button type="submit">{isEditing ? 'Değişiklikleri Kaydet' : 'Parçayı Oluştur'}</Button>
                </DialogFooter>
            </form>
        </DialogContent>
    )
};


export default function ParcaTanimlamaPage() {
    const { 
        partMappings,
        addPartMapping,
        updatePartMapping,
        deletePartMapping,
        fetchPartMappings,
        hasPermission,
        dataLoaded 
    } = useStore()
    const { toast } = useToast()

    // Dialog States
    const [isDialogOpen, setDialogOpen] = React.useState(false);
    const [editingPart, setEditingPart] = React.useState<PartMapping | null>(null);
    const [isAlertOpen, setIsAlertOpen] = React.useState(false);
    const [partToDelete, setPartToDelete] = React.useState<string | null>(null);
    
    const canManage = hasPermission('manage_mold_logs');

    React.useEffect(() => {
        fetchPartMappings()
    }, [fetchPartMappings])
    
    const groupedParts = React.useMemo(() => {
        return _.groupBy(partMappings, 'section');
    }, [partMappings]);
    

    const handleOpenDialog = (part: PartMapping | null = null) => {
        setEditingPart(part);
        setDialogOpen(true);
    }
    
    const handleDeleteClick = (id: string) => {
        setPartToDelete(id);
        setIsAlertOpen(true);
    };

    const handleConfirmDelete = async () => {
        if (partToDelete) {
            await deletePartMapping(partToDelete);
            toast({ title: "Başarılı", description: "Parça tanımı başarıyla silindi." });
            setPartToDelete(null);
            setIsAlertOpen(false);
        }
    };
    
    const handleSavePart = async (data: Omit<PartMapping, 'id'>) => {
        if (editingPart) {
            await updatePartMapping(editingPart.id, data);
            toast({ title: "Başarılı", description: "Parça tanımı güncellendi." });
        } else {
            await addPartMapping(data);
            toast({ title: "Başarılı", description: "Yeni parça tanımlandı." });
        }
    };

    if (!dataLoaded.partMappings) {
        return (
            <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        );
    }

  return (
    <div>
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <div>
                        <CardTitle>Parça Tanımlama Listesi</CardTitle>
                        <CardDescription>Kalıp/Zımba takip modüllerinde kullanılacak parçaları yönetin.</CardDescription>
                    </div>
                     {canManage && <Button onClick={() => handleOpenDialog()}><PlusCircle className="mr-2 h-4 w-4" /> Yeni Parça Ekle</Button>}
                </div>
            </CardHeader>
            <CardContent>
                {Object.keys(groupedParts).length === 0 ? (
                    <div className="h-24 text-center flex items-center justify-center text-muted-foreground">
                        Henüz parça tanımlanmamış.
                    </div>
                ) : (
                    <Accordion type="multiple" defaultValue={SECTIONS}>
                        {SECTIONS.map(section => (
                            groupedParts[section] && (
                                <AccordionItem value={section} key={section}>
                                    <AccordionTrigger className="text-lg font-semibold">{section}</AccordionTrigger>
                                    <AccordionContent>
                                        <Table>
                                            <TableHeader>
                                                <TableRow>
                                                    <TableHead>Parça Adı</TableHead>
                                                    <TableHead>Parça Ön Eki</TableHead>
                                                    {canManage && <TableHead className="text-right">Eylemler</TableHead>}
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {groupedParts[section].map((part) => (
                                                    <TableRow key={part.id}>
                                                        <TableCell>{part.partName}</TableCell>
                                                        <TableCell className="font-mono">{part.partPrefix}</TableCell>
                                                        {canManage && (
                                                            <TableCell className="text-right">
                                                                <DropdownMenu>
                                                                <DropdownMenuTrigger asChild>
                                                                    <Button aria-haspopup="true" size="icon" variant="ghost">
                                                                    <MoreHorizontal className="h-4 w-4" />
                                                                    </Button>
                                                                </DropdownMenuTrigger>
                                                                <DropdownMenuContent align="end">
                                                                    <DropdownMenuLabel>Eylemler</DropdownMenuLabel>
                                                                    <DropdownMenuItem onSelect={() => handleOpenDialog(part)}>Düzenle</DropdownMenuItem>
                                                                    <DropdownMenuItem className="text-destructive focus:text-destructive-foreground" onSelect={() => handleDeleteClick(part.id)}>
                                                                        <Trash2 className="mr-2 h-4 w-4" /> Sil
                                                                    </DropdownMenuItem>
                                                                </DropdownMenuContent>
                                                                </DropdownMenu>
                                                            </TableCell>
                                                        )}
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </AccordionContent>
                                </AccordionItem>
                            )
                        ))}
                    </Accordion>
                )}
            </CardContent>
        </Card>

        <Dialog open={isDialogOpen} onOpenChange={(open) => {
            if (!open) setEditingPart(null);
            setDialogOpen(open);
        }}>
            <PartDialog
                key={editingPart?.id || 'new'}
                part={editingPart}
                onSave={handleSavePart}
                onCancel={() => setDialogOpen(false)}
            />
        </Dialog>
        
        <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
            <AlertDialogContent>
                <AlertDialogHeader>
                <AlertDialogTitle>Emin misiniz?</AlertDialogTitle>
                <AlertDialogDescription>
                    Bu parça tanımı kalıcı olarak silinecektir. Bu işlem geri alınamaz.
                </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                <AlertDialogCancel>İptal</AlertDialogCancel>
                <AlertDialogAction onClick={handleConfirmDelete}>Sil</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </div>
  )
}
