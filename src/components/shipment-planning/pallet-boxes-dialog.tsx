"use client"

import * as React from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { useStore, type Shipment, type ShipmentPallet, type ShipmentPalletAllocation } from '@/lib/store'
import { getLotRemainingQuantity } from '@/lib/shipment-planning'
import { useToast } from '@/hooks/use-toast'
import { CountInput, parseCountInput } from './count-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export function PalletBoxesDialog({ shipment, pallet, open, onOpenChange, editLotId }: {
  shipment: Shipment | null; pallet: ShipmentPallet | null; open: boolean; onOpenChange: (open: boolean) => void; editLotId?: string
}) {
  const { allocateShipmentBoxes, saveShipmentPalletBoxes } = useStore()
  const { toast } = useToast()
  const [mode, setMode] = React.useState<'direct' | 'pool'>('direct')
  const [lotId, setLotId] = React.useState('')
  const [lotNumber, setLotNumber] = React.useState('')
  const [productName, setProductName] = React.useState('')
  const [boxCount, setBoxCount] = React.useState('')
  const [quantityPerBox, setQuantityPerBox] = React.useState('1000')
  const [samples, setSamples] = React.useState('0')
  const [editing, setEditing] = React.useState<ShipmentPalletAllocation | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [lengthAccepted, setLengthAccepted] = React.useState(false)
  const busy = React.useRef(false)
  const lotNumberInput = React.useRef<HTMLInputElement>(null)
  const request = React.useRef({ payload: '', id: '' })

  const selectPlacement = (allocation: ShipmentPalletAllocation) => {
    setEditing({ ...allocation }); setLotNumber(allocation.lotNumber); setProductName(allocation.productName)
    setBoxCount(String(allocation.boxCount)); setQuantityPerBox(String(allocation.quantityPerBox)); setLengthAccepted(false)
    request.current = { payload: '', id: '' }
  }
  React.useEffect(() => {
    if (!open) return
    setMode('direct'); setLotId(''); setSamples('0'); setLengthAccepted(false)
    request.current = { payload: '', id: '' }
    const allocation = editLotId ? pallet?.allocations.find(item => item.lotId === editLotId) : undefined
    if (allocation) selectPlacement(allocation)
    else { setEditing(null); setLotNumber(''); setProductName(shipment?.productName || shipment?.product || ''); setBoxCount(''); setQuantityPerBox('1000') }
    // Capture the opening snapshot; a realtime change must not overwrite an unsaved edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pallet?.id, editLotId])

  const selectedLot = shipment?.lots?.find(lot => mode === 'pool' && !editLotId ? lot.id === lotId : lot.lotNumber.trim().toLocaleLowerCase('tr-TR') === lotNumber.trim().toLocaleLowerCase('tr-TR'))
  const actualLotNumber = mode === 'pool' && !editLotId ? selectedLot?.lotNumber || '' : lotNumber.trim()
  const boxes = parseCountInput(boxCount), perBox = parseCountInput(quantityPerBox), total = boxes * perBox
  const remaining = shipment && selectedLot ? getLotRemainingQuantity(shipment, selectedLot) : 0
  const direct = mode === 'direct' || !!editLotId
  const otherLengths = [...new Set((pallet?.allocations || []).filter(item => item.id !== editing?.id).map(item => item.lotNumber.replace(/\s/g, '').length).filter(Boolean))]
  const mismatch = !!actualLotNumber && otherLengths.length > 0 && !otherLengths.includes(actualLotNumber.replace(/\s/g, '').length)
  const unchanged = editing && actualLotNumber === editing.lotNumber && productName.trim() === editing.productName && boxes === editing.boxCount && perBox === editing.quantityPerBox
  const valid = !unchanged && !!actualLotNumber && (!direct || !!productName.trim()) && [boxes, perBox, total].every(n => Number.isSafeInteger(n) && n > 0) && (direct || total <= remaining) && (!mismatch || lengthAccepted) && (!editLotId || !!editing)

  const submit = async () => {
    if (!valid || busy.current || !shipment || !pallet) return
    busy.current = true; setSaving(true)
    try {
      if (direct) {
        const values = { lotNumber: actualLotNumber, productName: productName.trim(), boxCount: boxes, quantityPerBox: perBox,
          witnessSampleCount: !selectedLot && !editLotId ? parseCountInput(samples) : 0,
          ...(editing ? { allocationId: editing.id, expectedAllocation: editing } : {}) }
        const payload = JSON.stringify(values)
        if (request.current.payload !== payload) request.current = { payload, id: `BOX-${Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')}` }
        await saveShipmentPalletBoxes(shipment.id, pallet.id, { ...values, requestId: request.current.id })
      } else await allocateShipmentBoxes(shipment.id, pallet.id, lotId, boxes, perBox)
      toast({ title: editLotId ? 'Palet içeriği güncellendi' : 'Koliler palete eklendi' })
      onOpenChange(false)
    } catch (error) { toast({ title: 'İşlem tamamlanamadı', description: error instanceof Error ? error.message : 'Kayıt yapılamadı.', variant: 'destructive' }) }
    finally { busy.current = false; setSaving(false) }
  }
  const changeLotNumber = (value: string) => {
    setLotNumber(value); setLengthAccepted(false)
    const existing = shipment?.lots?.find(lot => lot.lotNumber.trim().toLocaleLowerCase('tr-TR') === value.trim().toLocaleLowerCase('tr-TR'))
    if (existing) setProductName(existing.productName)
  }
  return <Dialog open={open} onOpenChange={value => { if (!busy.current) onOpenChange(value) }}><DialogContent onOpenAutoFocus={event => {
    if (editLotId || !lotNumberInput.current) return
    event.preventDefault()
    lotNumberInput.current.focus()
  }} className="flex max-h-[94dvh] w-[calc(100vw-1rem)] max-w-3xl flex-col gap-4 p-4 sm:p-6">
    <DialogHeader><DialogTitle className="text-xl">{pallet?.name} · {editLotId ? 'Koli Bilgilerini Düzenle' : 'Koli Ekle'}</DialogTitle><DialogDescription>{editLotId ? 'Değişiklik yalnız seçilen koli kaydına uygulanır. Lot toplamı fark kadar güncellenir.' : 'Doğrudan ürün ekleyin veya mevcut lot havuzundan koli yerleştirin.'}</DialogDescription></DialogHeader>
    <fieldset disabled={saving} className="min-h-0 space-y-4 overflow-y-auto px-1 pb-1">
      {!editLotId && <div className="grid grid-cols-2 gap-2"><Button type="button" className="h-12 px-2 text-xs sm:text-sm" variant={mode === 'direct' ? 'default' : 'outline'} onClick={() => { setMode('direct'); setLengthAccepted(false) }}>Doğrudan Ürün Ekle</Button><Button type="button" className="h-12 px-2 text-xs sm:text-sm" variant={mode === 'pool' ? 'default' : 'outline'} onClick={() => { setMode('pool'); setLengthAccepted(false) }}>Lot Havuzundan Seç</Button></div>}
      {editLotId && (pallet?.allocations.filter(item => item.lotId === editLotId).length || 0) > 1 && <div className="grid gap-2"><Label>Düzenlenecek koli kaydı</Label>{pallet?.allocations.filter(item => item.lotId === editLotId).map(item => <Button type="button" key={item.id} className="h-auto justify-start whitespace-normal py-3 text-left" variant={editing?.id === item.id ? 'default' : 'outline'} onClick={() => selectPlacement(item)}>{item.boxCount} koli × {item.quantityPerBox.toLocaleString('tr-TR')} = {item.totalQuantity.toLocaleString('tr-TR')} adet</Button>)}</div>}
      {direct ? <div className="grid gap-4 sm:grid-cols-2"><BoxField label="Lot Numarası *"><Input ref={lotNumberInput} className="h-12 font-mono text-base" value={lotNumber} onChange={e => changeLotNumber(e.target.value)} /></BoxField><BoxField label="Ürün Adı *"><Input className="h-12 text-base" value={productName} onChange={e => setProductName(e.target.value)} /></BoxField></div> : <BoxField label="Lot *"><Select value={lotId} onValueChange={value => { setLotId(value); setLengthAccepted(false) }}><SelectTrigger className="h-12 text-base"><SelectValue placeholder="Dağıtılacak lotu seçin" /></SelectTrigger><SelectContent>{shipment?.lots?.filter(lot => getLotRemainingQuantity(shipment, lot) > 0).map(lot => <SelectItem key={lot.id} value={lot.id}>{lot.lotNumber} · {getLotRemainingQuantity(shipment!, lot).toLocaleString('tr-TR')} adet kalan</SelectItem>)}</SelectContent></Select></BoxField>}
      {direct && !editLotId && <p className="text-sm text-muted-foreground">{selectedLot ? 'Girilen ürün adedi mevcut lotun toplamına eklenir; havuzdaki kalan miktardan düşülmez.' : 'Lot kaydı ve palet yerleşimi birlikte oluşturulur.'}</p>}
      <div className="grid grid-cols-2 gap-4"><BoxField label="Koli Sayısı *"><CountInput className="h-12 text-lg" value={boxCount} onValueChange={setBoxCount} /></BoxField><BoxField label="1 Kolideki Adet *"><CountInput className="h-12 text-lg" value={quantityPerBox} onValueChange={setQuantityPerBox} /></BoxField></div>
      <div className="grid grid-cols-2 gap-2">{[500, 1000].map(n => <Button key={n} type="button" className="h-12" variant={perBox === n ? 'default' : 'outline'} onClick={() => setQuantityPerBox(String(n))}>{n.toLocaleString('tr-TR')} adet</Button>)}</div>
      {direct && !selectedLot && !editLotId && <BoxField label="Şahit Numune Adedi"><CountInput className="h-12" value={samples} onValueChange={setSamples} /></BoxField>}
      <div className="rounded-xl border bg-muted/30 p-4"><div className="flex justify-between gap-3"><span>{boxes.toLocaleString('tr-TR')} koli × {perBox.toLocaleString('tr-TR')}</span><strong>{total.toLocaleString('tr-TR')} adet</strong></div>{!direct && <p className={total > remaining ? 'mt-2 text-sm text-destructive' : 'mt-2 text-sm text-muted-foreground'}>Lot kalan miktarı: {remaining.toLocaleString('tr-TR')} adet</p>}</div>
      {mismatch && <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><p className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" />Lot numarası uzunluğu farklı</p><p>Paletteki diğer lotlar {otherLengths.join(' / ')} haneli. Girilen lotu kontrol edin.</p><Button type="button" variant="outline" aria-pressed={lengthAccepted} onClick={() => setLengthAccepted(value => !value)}>{lengthAccepted ? 'Onayı Kaldır' : 'Kontrol Ettim, Devam Et'}</Button></div>}
      {pallet?.workflowStatus && pallet.workflowStatus !== 'Hazırlanıyor' && <p className="rounded-lg border border-amber-300 p-3 text-sm text-amber-900">İçerik değiştiğinde bu paletin onayları sıfırlanır ve durumu Hazırlanıyor olur.</p>}
    </fieldset>
    <DialogFooter className="gap-2"><Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>İptal</Button><Button className="h-12 touch-manipulation" disabled={saving || !valid} onClick={submit}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{editLotId ? 'Değişiklikleri Kaydet' : 'Palete Ekle'} · {total.toLocaleString('tr-TR')} adet</Button></DialogFooter>
  </DialogContent></Dialog>
}

function BoxField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-2"><span className="text-sm font-medium">{label}</span>{children}</label>
}
