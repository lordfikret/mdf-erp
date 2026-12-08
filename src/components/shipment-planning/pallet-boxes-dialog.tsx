"use client"

import * as React from 'react'
import { AlertTriangle, Layers, Loader2 } from 'lucide-react'
import { useStore, type Shipment, type ShipmentPallet, type ShipmentPalletAllocation } from '@/lib/store'
import { getLotRemainingQuantity } from '@/lib/shipment-planning'
import { useToast } from '@/hooks/use-toast'
import { CountInput, parseCountInput } from './count-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type MixedLotDraft = {
  lotNumber: string
  productName: string
  quantity: string
}

const createRequestId = (prefix: string) => {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    return `${prefix}-${Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 14)}`
}

export function PalletBoxesDialog({ shipment, pallet, open, onOpenChange, editLotId }: {
  shipment: Shipment | null; pallet: ShipmentPallet | null; open: boolean; onOpenChange: (open: boolean) => void; editLotId?: string
}) {
  const { allocateShipmentBoxes, saveShipmentPalletBoxes, saveShipmentMixedBox } = useStore()
  const { toast } = useToast()
  const [mode, setMode] = React.useState<'direct' | 'pool' | 'mixed'>('direct')
  const [lotId, setLotId] = React.useState('')
  const [lotNumber, setLotNumber] = React.useState('')
  const [productName, setProductName] = React.useState('')
  const [boxCount, setBoxCount] = React.useState('')
  const [quantityPerBox, setQuantityPerBox] = React.useState('1000')
  const [samples, setSamples] = React.useState('0')
  const [mixedLot1, setMixedLot1] = React.useState<MixedLotDraft>({ lotNumber: '', productName: '', quantity: '' })
  const [mixedLot2, setMixedLot2] = React.useState<MixedLotDraft>({ lotNumber: '', productName: '', quantity: '' })
  const [editing, setEditing] = React.useState<ShipmentPalletAllocation | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [lengthAccepted, setLengthAccepted] = React.useState(false)
  const busy = React.useRef(false)
  const lotNumberInput = React.useRef<HTMLInputElement>(null)
  const request = React.useRef({ payload: '', id: '' })

  const defaultProduct = shipment?.productName || shipment?.product || ''

  const selectPlacement = (allocation: ShipmentPalletAllocation) => {
    setEditing({ ...allocation }); setLotNumber(allocation.lotNumber); setProductName(allocation.productName)
    setBoxCount(String(allocation.boxCount)); setQuantityPerBox(String(allocation.quantityPerBox)); setLengthAccepted(false)
    request.current = { payload: '', id: '' }
  }

  React.useEffect(() => {
    if (!open) return
    setMode('direct'); setLotId(''); setSamples('0'); setLengthAccepted(false)
    setMixedLot1({ lotNumber: '', productName: defaultProduct, quantity: '' })
    setMixedLot2({ lotNumber: '', productName: defaultProduct, quantity: '' })
    request.current = { payload: '', id: '' }
    const allocation = editLotId ? pallet?.allocations.find(item => item.lotId === editLotId) : undefined
    if (allocation) selectPlacement(allocation)
    else { setEditing(null); setLotNumber(''); setProductName(defaultProduct); setBoxCount(''); setQuantityPerBox('1000') }
    // Capture the opening snapshot; a realtime change must not overwrite an unsaved edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pallet?.id, editLotId])

  const isEditingHalfBox = Boolean(editing && editing.boxCount === 0.5)
  const selectedLot = shipment?.lots?.find(lot => mode === 'pool' && !editLotId ? lot.id === lotId : lot.lotNumber.trim().toLocaleLowerCase('tr-TR') === lotNumber.trim().toLocaleLowerCase('tr-TR'))
  const actualLotNumber = mode === 'pool' && !editLotId ? selectedLot?.lotNumber || '' : lotNumber.trim()
  const boxes = isEditingHalfBox ? 0.5 : parseCountInput(boxCount)
  const perBox = parseCountInput(quantityPerBox)
  const total = isEditingHalfBox ? perBox : boxes * perBox
  const remaining = shipment && selectedLot ? getLotRemainingQuantity(shipment, selectedLot) : 0
  const direct = mode === 'direct' || !!editLotId
  const isMixed = mode === 'mixed' && !editLotId

  const mixedQty1 = parseCountInput(mixedLot1.quantity)
  const mixedQty2 = parseCountInput(mixedLot2.quantity)
  const mixedTotal = mixedQty1 + mixedQty2
  const mixedSameLot = Boolean(
    mixedLot1.lotNumber.trim() &&
    mixedLot2.lotNumber.trim() &&
    mixedLot1.lotNumber.trim().toLocaleLowerCase('tr-TR') === mixedLot2.lotNumber.trim().toLocaleLowerCase('tr-TR')
  )

  const otherLengths = [...new Set((pallet?.allocations || []).filter(item => item.id !== editing?.id).map(item => item.lotNumber.replace(/\s/g, '').length).filter(Boolean))]
  const mismatch = isMixed
    ? [mixedLot1.lotNumber.trim(), mixedLot2.lotNumber.trim()].some(ln => !!ln && otherLengths.length > 0 && !otherLengths.includes(ln.replace(/\s/g, '').length))
    : (!!actualLotNumber && otherLengths.length > 0 && !otherLengths.includes(actualLotNumber.replace(/\s/g, '').length))

  const unchanged = editing && actualLotNumber === editing.lotNumber && productName.trim() === editing.productName && boxes === editing.boxCount && perBox === editing.quantityPerBox

  const standardValid = !unchanged && !!actualLotNumber && (!direct || !!productName.trim()) &&
    (isEditingHalfBox
      ? Number.isSafeInteger(perBox) && perBox > 0
      : [boxes, perBox, total].every(n => Number.isSafeInteger(n) && n > 0)) &&
    (direct || total <= remaining) && (!mismatch || lengthAccepted) && (!editLotId || !!editing)

  const mixedValid = !mixedSameLot &&
    !!mixedLot1.lotNumber.trim() && !!mixedLot1.productName.trim() && Number.isSafeInteger(mixedQty1) && mixedQty1 > 0 &&
    !!mixedLot2.lotNumber.trim() && !!mixedLot2.productName.trim() && Number.isSafeInteger(mixedQty2) && mixedQty2 > 0 &&
    (!mismatch || lengthAccepted)

  const valid = isMixed ? mixedValid : standardValid
  const submitTotal = isMixed ? mixedTotal : total

  const submit = async () => {
    if (!valid || busy.current || !shipment || !pallet) return
    busy.current = true; setSaving(true)
    try {
      if (isMixed) {
        const items: [{ lotNumber: string; productName: string; quantity: number }, { lotNumber: string; productName: string; quantity: number }] = [
          { lotNumber: mixedLot1.lotNumber.trim(), productName: mixedLot1.productName.trim(), quantity: mixedQty1 },
          { lotNumber: mixedLot2.lotNumber.trim(), productName: mixedLot2.productName.trim(), quantity: mixedQty2 },
        ]
        const payload = JSON.stringify({ mixed: true, items })
        if (request.current.payload !== payload) request.current = { payload, id: createRequestId('MIX') }
        await saveShipmentMixedBox(shipment.id, pallet.id, { requestId: request.current.id, items })
        toast({ title: 'Karışık koli palete eklendi', description: `1 koli içine 2 lot (${mixedTotal.toLocaleString('tr-TR')} adet) yerleştirildi.` })
      } else if (direct) {
        const values = { lotNumber: actualLotNumber, productName: productName.trim(), boxCount: boxes, quantityPerBox: perBox,
          witnessSampleCount: !selectedLot && !editLotId ? parseCountInput(samples) : 0,
          ...(editing ? { allocationId: editing.id, expectedAllocation: editing } : {}) }
        const payload = JSON.stringify(values)
        if (request.current.payload !== payload) request.current = { payload, id: createRequestId('BOX') }
        await saveShipmentPalletBoxes(shipment.id, pallet.id, { ...values, requestId: request.current.id })
        toast({ title: editLotId ? 'Palet içeriği güncellendi' : 'Koliler palete eklendi' })
      } else {
        await allocateShipmentBoxes(shipment.id, pallet.id, lotId, boxes, perBox)
        toast({ title: 'Koliler palete eklendi' })
      }
      onOpenChange(false)
    } catch (error) { toast({ title: 'İşlem tamamlanamadı', description: error instanceof Error ? error.message : 'Kayıt yapılamadı.', variant: 'destructive' }) }
    finally { busy.current = false; setSaving(false) }
  }

  const changeLotNumber = (value: string) => {
    setLotNumber(value); setLengthAccepted(false)
    const existing = shipment?.lots?.find(lot => lot.lotNumber.trim().toLocaleLowerCase('tr-TR') === value.trim().toLocaleLowerCase('tr-TR'))
    if (existing) setProductName(existing.productName)
  }

  const updateMixedDraft = (which: 1 | 2, patch: Partial<MixedLotDraft>) => {
    setLengthAccepted(false)
    const setter = which === 1 ? setMixedLot1 : setMixedLot2
    setter(prev => {
      const next = { ...prev, ...patch }
      if (patch.lotNumber !== undefined) {
        const existing = shipment?.lots?.find(lot => lot.lotNumber.trim().toLocaleLowerCase('tr-TR') === patch.lotNumber!.trim().toLocaleLowerCase('tr-TR'))
        if (existing) next.productName = existing.productName
      }
      return next
    })
  }

  const selectMixedPoolLot = (which: 1 | 2, selectedLotId: string) => {
    const found = shipment?.lots?.find(lot => lot.id === selectedLotId)
    if (!found || !shipment) return
    const rem = getLotRemainingQuantity(shipment, found)
    updateMixedDraft(which, {
      lotNumber: found.lotNumber,
      productName: found.productName,
      quantity: rem > 0 ? String(rem) : '',
    })
  }

  const poolLotsWithRemaining = (shipment?.lots || []).filter(lot => getLotRemainingQuantity(shipment!, lot) > 0)

  return <Dialog open={open} onOpenChange={value => { if (!busy.current) onOpenChange(value) }}><DialogContent onOpenAutoFocus={event => {
    if (editLotId || !lotNumberInput.current) return
    event.preventDefault()
    lotNumberInput.current.focus()
  }} className="flex max-h-[94dvh] w-[calc(100vw-1rem)] max-w-3xl flex-col gap-4 p-4 sm:p-6">
    <DialogHeader><DialogTitle className="text-xl">{pallet?.name} · {editLotId ? 'Koli Bilgilerini Düzenle' : 'Koli Ekle'}</DialogTitle><DialogDescription>{editLotId ? 'Değişiklik yalnız seçilen koli kaydına uygulanır. Lot toplamı fark kadar güncellenir.' : 'Doğrudan ürün ekleyin, lot havuzundan seçin veya 1 koliye 2 farklı lot (karışık koli) yerleştirin.'}</DialogDescription></DialogHeader>
    <fieldset disabled={saving} className="min-h-0 space-y-4 overflow-y-auto px-1 pb-1">
      {!editLotId && (
        <div className="grid grid-cols-3 gap-2">
          <Button type="button" className="h-12 px-2 text-xs sm:text-sm" variant={mode === 'direct' ? 'default' : 'outline'} onClick={() => { setMode('direct'); setLengthAccepted(false) }}>Doğrudan Ekle</Button>
          <Button type="button" className="h-12 px-2 text-xs sm:text-sm" variant={mode === 'pool' ? 'default' : 'outline'} onClick={() => { setMode('pool'); setLengthAccepted(false) }}>Lot Havuzu</Button>
          <Button type="button" className="h-12 px-2 text-xs sm:text-sm" variant={mode === 'mixed' ? 'default' : 'outline'} onClick={() => { setMode('mixed'); setLengthAccepted(false) }}><Layers className="mr-1.5 hidden h-4 w-4 sm:inline" />Karışık Koli (2 Lot)</Button>
        </div>
      )}

      {isMixed ? (
        <div className="space-y-4">
          <p className="rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
            <strong>1 fiziksel koli</strong> içine 2 farklı lot yerleştirilir (her lot <strong>0,5 koli</strong> olarak sayılır, palet toplamına <strong>1 koli</strong> eklenir). Havuzda kalan miktarı olan lot seçilirse kalanından düşülür; yeni lot yazılırsa otomatik oluşturulur.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {([1, 2] as const).map(slot => {
              const draft = slot === 1 ? mixedLot1 : mixedLot2
              return (
                <div key={slot} className="space-y-3 rounded-xl border bg-muted/20 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-primary">{slot}. Lot</span>
                    <span className="rounded-full bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground ring-1 ring-border">0,5 koli</span>
                  </div>
                  {poolLotsWithRemaining.length > 0 && (
                    <BoxField label="Havuzdan Hızlı Seç (İsteğe Bağlı)">
                      <Select value="" onValueChange={value => selectMixedPoolLot(slot, value)}>
                        <SelectTrigger className="h-10 text-xs">
                          <SelectValue placeholder="Havuzdaki lottan doldur..." />
                        </SelectTrigger>
                        <SelectContent>
                          {poolLotsWithRemaining.map(lot => (
                            <SelectItem key={lot.id} value={lot.id}>
                              {lot.lotNumber} · {getLotRemainingQuantity(shipment!, lot).toLocaleString('tr-TR')} adet kalan
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </BoxField>
                  )}
                  <BoxField label="Lot Numarası *">
                    <Input
                      className="h-11 font-mono text-base"
                      value={draft.lotNumber}
                      onChange={e => updateMixedDraft(slot, { lotNumber: e.target.value })}
                      placeholder={slot === 1 ? 'Örn. LOT-A' : 'Örn. LOT-B'}
                    />
                  </BoxField>
                  <BoxField label="Ürün Adı *">
                    <Input
                      className="h-10 text-sm"
                      value={draft.productName}
                      onChange={e => updateMixedDraft(slot, { productName: e.target.value })}
                    />
                  </BoxField>
                  <BoxField label="Bu Kolideki Adet *">
                    <CountInput
                      className="h-11 text-base"
                      value={draft.quantity}
                      onValueChange={value => updateMixedDraft(slot, { quantity: value })}
                      placeholder="Örn. 500"
                    />
                  </BoxField>
                </div>
              )
            })}
          </div>
          {mixedSameLot && (
            <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
              Karışık koli için iki farklı lot numarası girmelisiniz.
            </p>
          )}
          <div className="rounded-xl border bg-muted/30 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">
                1 karışık koli ({mixedQty1.toLocaleString('tr-TR')} + {mixedQty2.toLocaleString('tr-TR')})
              </span>
              <strong className="text-base">{mixedTotal.toLocaleString('tr-TR')} adet</strong>
            </div>
          </div>
        </div>
      ) : (
        <>
          {editLotId && (pallet?.allocations.filter(item => item.lotId === editLotId).length || 0) > 1 && <div className="grid gap-2"><Label>Düzenlenecek koli kaydı</Label>{pallet?.allocations.filter(item => item.lotId === editLotId).map(item => <Button type="button" key={item.id} className="h-auto justify-start whitespace-normal py-3 text-left" variant={editing?.id === item.id ? 'default' : 'outline'} onClick={() => selectPlacement(item)}>{item.boxCount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli {item.boxCount === 0.5 ? '(Karışık)' : `× ${item.quantityPerBox.toLocaleString('tr-TR')}`} = {item.totalQuantity.toLocaleString('tr-TR')} adet</Button>)}</div>}
          {direct ? <div className="grid gap-4 sm:grid-cols-2"><BoxField label="Lot Numarası *"><Input ref={lotNumberInput} className="h-12 font-mono text-base" value={lotNumber} onChange={e => changeLotNumber(e.target.value)} /></BoxField><BoxField label="Ürün Adı *"><Input className="h-12 text-base" value={productName} onChange={e => setProductName(e.target.value)} /></BoxField></div> : <BoxField label="Lot *"><Select value={lotId} onValueChange={value => { setLotId(value); setLengthAccepted(false) }}><SelectTrigger className="h-12 text-base"><SelectValue placeholder="Dağıtılacak lotu seçin" /></SelectTrigger><SelectContent>{poolLotsWithRemaining.map(lot => <SelectItem key={lot.id} value={lot.id}>{lot.lotNumber} · {getLotRemainingQuantity(shipment!, lot).toLocaleString('tr-TR')} adet kalan</SelectItem>)}</SelectContent></Select></BoxField>}
          {direct && !editLotId && <p className="text-sm text-muted-foreground">{selectedLot ? 'Girilen ürün adedi mevcut lotun toplamına eklenir; havuzdaki kalan miktardan düşülmez.' : 'Lot kaydı ve palet yerleşimi birlikte oluşturulur.'}</p>}
          {isEditingHalfBox ? (
            <div className="grid grid-cols-2 gap-4">
              <BoxField label="Koli Payı">
                <Input className="h-12 bg-muted/40 text-base font-semibold" value="0,5 koli (Karışık)" disabled />
              </BoxField>
              <BoxField label="Bu Kolideki Adet *">
                <CountInput className="h-12 text-lg" value={quantityPerBox} onValueChange={setQuantityPerBox} />
              </BoxField>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4"><BoxField label="Koli Sayısı *"><CountInput className="h-12 text-lg" value={boxCount} onValueChange={setBoxCount} /></BoxField><BoxField label="1 Kolideki Adet *"><CountInput className="h-12 text-lg" value={quantityPerBox} onValueChange={setQuantityPerBox} /></BoxField></div>
              <div className="grid grid-cols-2 gap-2">{[500, 1000].map(n => <Button key={n} type="button" className="h-12" variant={perBox === n ? 'default' : 'outline'} onClick={() => setQuantityPerBox(String(n))}>{n.toLocaleString('tr-TR')} adet</Button>)}</div>
            </>
          )}
          {direct && !selectedLot && !editLotId && <BoxField label="Şahit Numune Adedi"><CountInput className="h-12" value={samples} onValueChange={setSamples} /></BoxField>}
          <div className="rounded-xl border bg-muted/30 p-4"><div className="flex justify-between gap-3"><span>{isEditingHalfBox ? '0,5 koli (Karışık)' : `${boxes.toLocaleString('tr-TR')} koli × ${perBox.toLocaleString('tr-TR')}`}</span><strong>{total.toLocaleString('tr-TR')} adet</strong></div>{!direct && <p className={total > remaining ? 'mt-2 text-sm text-destructive' : 'mt-2 text-sm text-muted-foreground'}>Lot kalan miktarı: {remaining.toLocaleString('tr-TR')} adet</p>}</div>
        </>
      )}

      {mismatch && <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><p className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" />Lot numarası uzunluğu farklı</p><p>Paletteki diğer lotlar {otherLengths.join(' / ')} haneli. Girilen lotu kontrol edin.</p><Button type="button" variant="outline" aria-pressed={lengthAccepted} onClick={() => setLengthAccepted(value => !value)}>{lengthAccepted ? 'Onayı Kaldır' : 'Kontrol Ettim, Devam Et'}</Button></div>}
      {pallet?.workflowStatus && pallet.workflowStatus !== 'Hazırlanıyor' && <p className="rounded-lg border border-amber-300 p-3 text-sm text-amber-900">İçerik değiştiğinde bu paletin onayları sıfırlanır ve durumu Hazırlanıyor olur.</p>}
    </fieldset>
    <DialogFooter className="gap-2"><Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>İptal</Button><Button className="h-12 touch-manipulation" disabled={saving || !valid} onClick={submit}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{editLotId ? 'Değişiklikleri Kaydet' : isMixed ? 'Karışık Koliyi Ekle' : 'Palete Ekle'} · {submitTotal.toLocaleString('tr-TR')} adet</Button></DialogFooter>
  </DialogContent></Dialog>
}

function BoxField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-2"><span className="text-sm font-medium">{label}</span>{children}</label>
}
