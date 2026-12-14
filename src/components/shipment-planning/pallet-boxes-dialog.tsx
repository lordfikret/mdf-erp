"use client"

import * as React from 'react'
import { AlertTriangle, Layers, Loader2, Plus, Trash2 } from 'lucide-react'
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
  key: string
  lotNumber: string
  productName: string
  marking: string
  quantity: string
}

const createRequestId = (prefix: string) => {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    return `${prefix}-${Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 14)}`
}

const createInitialMixedDrafts = (productName: string, marking: string): MixedLotDraft[] => [
  { key: 'mixed-1', lotNumber: '', productName, marking, quantity: '' },
  { key: 'mixed-2', lotNumber: '', productName, marking, quantity: '' },
  { key: 'mixed-3', lotNumber: '', productName, marking, quantity: '' },
]

export function PalletBoxesDialog({ shipment, pallet, open, onOpenChange, editLotId }: {
  shipment: Shipment | null; pallet: ShipmentPallet | null; open: boolean; onOpenChange: (open: boolean) => void; editLotId?: string
}) {
  const { allocateShipmentBoxes, saveShipmentPalletBoxes, saveShipmentMixedBox } = useStore()
  const { toast } = useToast()
  const [mode, setMode] = React.useState<'direct' | 'pool' | 'mixed'>('direct')
  const [lotId, setLotId] = React.useState('')
  const [lotNumber, setLotNumber] = React.useState('')
  const [productName, setProductName] = React.useState('')
  const [marking, setMarking] = React.useState('')
  const [boxCount, setBoxCount] = React.useState('')
  const [quantityPerBox, setQuantityPerBox] = React.useState('1000')
  const [samples, setSamples] = React.useState('0')
  const [mixedLots, setMixedLots] = React.useState<MixedLotDraft[]>([])
  const [editing, setEditing] = React.useState<ShipmentPalletAllocation | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [lengthAccepted, setLengthAccepted] = React.useState(false)
  const busy = React.useRef(false)
  const lotNumberInput = React.useRef<HTMLInputElement>(null)
  const request = React.useRef({ payload: '', id: '' })

  const defaultProduct = shipment?.productName || shipment?.product || ''
  const defaultMarking = shipment?.workOrderMarking || ''

  const selectPlacement = (allocation: ShipmentPalletAllocation) => {
    const linkedLot = shipment?.lots?.find(l => l.id === allocation.lotId)
    setEditing({ ...allocation }); setLotNumber(allocation.lotNumber); setProductName(allocation.productName)
    setMarking(allocation.marking ?? linkedLot?.marking ?? defaultMarking)
    setBoxCount(String(allocation.boxCount)); setQuantityPerBox(String(allocation.quantityPerBox)); setLengthAccepted(false)
    request.current = { payload: '', id: '' }
  }

  React.useEffect(() => {
    if (!open) return
    setMode('direct'); setLotId(''); setSamples('0'); setLengthAccepted(false)
    setMixedLots(createInitialMixedDrafts(defaultProduct, defaultMarking))
    request.current = { payload: '', id: '' }
    const allocation = editLotId ? pallet?.allocations.find(item => item.lotId === editLotId) : undefined
    if (allocation) selectPlacement(allocation)
    else { setEditing(null); setLotNumber(''); setProductName(defaultProduct); setMarking(defaultMarking); setBoxCount(''); setQuantityPerBox('1000') }
    // Capture the opening snapshot; a realtime change must not overwrite an unsaved edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pallet?.id, editLotId])

  const isEditingPartialBox = Boolean(editing && editing.boxCount > 0 && editing.boxCount < 1)
  const selectedLot = shipment?.lots?.find(lot => mode === 'pool' && !editLotId ? lot.id === lotId : lot.lotNumber.trim().toLocaleLowerCase('tr-TR') === lotNumber.trim().toLocaleLowerCase('tr-TR'))
  const actualLotNumber = mode === 'pool' && !editLotId ? selectedLot?.lotNumber || '' : lotNumber.trim()
  const boxes = isEditingPartialBox && editing ? editing.boxCount : parseCountInput(boxCount)
  const perBox = parseCountInput(quantityPerBox)
  const total = isEditingPartialBox ? perBox : boxes * perBox
  const remaining = shipment && selectedLot ? getLotRemainingQuantity(shipment, selectedLot) : 0
  const direct = mode === 'direct' || !!editLotId
  const isMixed = mode === 'mixed' && !editLotId

  // Karışık kolide doldurulmuş lotları değerlendir (boş bırakılan ekstra satırlar görmezden gelinmez; kullanıcı en az 2 dolu satır girer, boş satırları isterse siler ya da tüm satırlar doluysa hepsi eklenir)
  const filledMixedLots = mixedLots.filter(item => item.lotNumber.trim() || item.quantity.trim())
  const activeMixedLots = filledMixedLots.length >= 2 ? filledMixedLots : mixedLots
  const mixedQuantities = activeMixedLots.map(item => parseCountInput(item.quantity))
  const mixedTotal = mixedQuantities.reduce((sum, qty) => sum + qty, 0)
  const normalizedMixedNumbers = activeMixedLots.map(item => item.lotNumber.trim().toLocaleLowerCase('tr-TR')).filter(Boolean)
  const mixedDuplicateLot = normalizedMixedNumbers.length !== new Set(normalizedMixedNumbers).size

  const otherLengths = [...new Set((pallet?.allocations || []).filter(item => item.id !== editing?.id).map(item => item.lotNumber.replace(/\s/g, '').length).filter(Boolean))]
  const mismatch = isMixed
    ? activeMixedLots.some(item => !!item.lotNumber.trim() && otherLengths.length > 0 && !otherLengths.includes(item.lotNumber.trim().replace(/\s/g, '').length))
    : (!!actualLotNumber && otherLengths.length > 0 && !otherLengths.includes(actualLotNumber.replace(/\s/g, '').length))

  const unchanged = editing && actualLotNumber === editing.lotNumber && productName.trim() === editing.productName && marking.trim() === (editing.marking || '') && boxes === editing.boxCount && perBox === editing.quantityPerBox

  const standardValid = !unchanged && !!actualLotNumber && (!direct || !!productName.trim()) &&
    (isEditingPartialBox
      ? Number.isSafeInteger(perBox) && perBox > 0
      : [boxes, perBox, total].every(n => Number.isSafeInteger(n) && n > 0)) &&
    (direct || total <= remaining) && (!mismatch || lengthAccepted) && (!editLotId || !!editing)

  const mixedValid = activeMixedLots.length >= 2 &&
    !mixedDuplicateLot &&
    activeMixedLots.every((item, idx) => !!item.lotNumber.trim() && !!item.productName.trim() && Number.isSafeInteger(mixedQuantities[idx]) && mixedQuantities[idx] > 0) &&
    (!mismatch || lengthAccepted)

  const valid = isMixed ? mixedValid : standardValid
  const submitTotal = isMixed ? mixedTotal : total

  const submit = async () => {
    if (!valid || busy.current || !shipment || !pallet) return
    busy.current = true; setSaving(true)
    try {
      if (isMixed) {
        const items = activeMixedLots.map((item, idx) => ({
          lotNumber: item.lotNumber.trim(),
          productName: item.productName.trim(),
          marking: item.marking.trim(),
          quantity: mixedQuantities[idx],
        }))
        const payload = JSON.stringify({ mixed: true, items })
        if (request.current.payload !== payload) request.current = { payload, id: createRequestId('MIX') }
        await saveShipmentMixedBox(shipment.id, pallet.id, { requestId: request.current.id, items })
        toast({ title: 'Karışık koli palete eklendi', description: `1 koli içine ${items.length} lot (${mixedTotal.toLocaleString('tr-TR')} adet) yerleştirildi.` })
      } else if (direct) {
        const values = { lotNumber: actualLotNumber, productName: productName.trim(), marking: marking.trim(), boxCount: boxes, quantityPerBox: perBox,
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
    if (existing) {
      setProductName(existing.productName)
      if (existing.marking) setMarking(existing.marking)
    }
  }

  const updateMixedDraft = (key: string, patch: Partial<MixedLotDraft>) => {
    setLengthAccepted(false)
    setMixedLots(prev => prev.map(item => {
      if (item.key !== key) return item
      const next = { ...item, ...patch }
      if (patch.lotNumber !== undefined) {
        const existing = shipment?.lots?.find(lot => lot.lotNumber.trim().toLocaleLowerCase('tr-TR') === patch.lotNumber!.trim().toLocaleLowerCase('tr-TR'))
        if (existing) {
          next.productName = existing.productName
          if (existing.marking) next.marking = existing.marking
        }
      }
      return next
    }))
  }

  const selectMixedPoolLot = (key: string, selectedLotId: string) => {
    const found = shipment?.lots?.find(lot => lot.id === selectedLotId)
    if (!found || !shipment) return
    const rem = getLotRemainingQuantity(shipment, found)
    updateMixedDraft(key, {
      lotNumber: found.lotNumber,
      productName: found.productName,
      marking: found.marking || defaultMarking,
      quantity: rem > 0 ? String(rem) : '',
    })
  }

  const addMixedSlot = () => {
    setMixedLots(prev => [
      ...prev,
      { key: `mixed-${Date.now()}-${prev.length + 1}`, lotNumber: '', productName: defaultProduct, marking: defaultMarking, quantity: '' },
    ])
  }

  const removeMixedSlot = (key: string) => {
    setMixedLots(prev => prev.length > 2 ? prev.filter(item => item.key !== key) : prev)
  }

  const poolLotsWithRemaining = (shipment?.lots || []).filter(lot => getLotRemainingQuantity(shipment!, lot) > 0)

  return <Dialog open={open} onOpenChange={value => { if (!busy.current) onOpenChange(value) }}><DialogContent onOpenAutoFocus={event => {
    if (editLotId || !lotNumberInput.current) return
    event.preventDefault()
    lotNumberInput.current.focus()
  }} className="flex max-h-[94dvh] w-[calc(100vw-1rem)] max-w-4xl flex-col gap-4 p-4 sm:p-6">
    <DialogHeader><DialogTitle className="text-xl">{pallet?.name} · {editLotId ? 'Koli Bilgilerini Düzenle' : 'Koli Ekle'}</DialogTitle><DialogDescription>{editLotId ? 'Değişiklik yalnız seçilen koli kaydına uygulanır. Lot toplamı fark kadar güncellenir.' : 'Doğrudan ürün ekleyin, lot havuzundan seçin veya 1 koliye birden fazla lot yerleştirin.'}</DialogDescription></DialogHeader>
    <fieldset disabled={saving} className="min-h-0 space-y-4 overflow-y-auto px-1 pb-1">
      {!editLotId && (
        <div className="grid grid-cols-3 gap-2">
          <Button type="button" className="h-12 px-2 text-xs sm:text-sm" variant={mode === 'direct' ? 'default' : 'outline'} onClick={() => { setMode('direct'); setLengthAccepted(false) }}>Doğrudan Ekle</Button>
          <Button type="button" className="h-12 px-2 text-xs sm:text-sm" variant={mode === 'pool' ? 'default' : 'outline'} onClick={() => { setMode('pool'); setLengthAccepted(false) }}>Lot Havuzu</Button>
          <Button type="button" className="h-12 px-2 text-xs sm:text-sm" variant={mode === 'mixed' ? 'default' : 'outline'} onClick={() => { setMode('mixed'); setLengthAccepted(false) }}><Layers className="mr-1.5 hidden h-4 w-4 sm:inline" />Karışık Koli</Button>
        </div>
      )}

      {isMixed ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">En az 2 lot doldurun (boş bırakılan satırlar eklenmez).</span>
            <Button type="button" variant="outline" size="sm" onClick={addMixedSlot}>
              <Plus className="mr-1.5 h-4 w-4" />Lot Ekle
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mixedLots.map((draft, index) => (
              <div key={draft.key} className="space-y-3 rounded-xl border bg-muted/20 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-primary">{index + 1}. Lot</span>
                  {mixedLots.length > 2 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      aria-label={`${index + 1}. lotu kaldır`}
                      onClick={() => removeMixedSlot(draft.key)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                {poolLotsWithRemaining.length > 0 && (
                  <BoxField label="Havuzdan Hızlı Seç">
                    <Select value="" onValueChange={value => selectMixedPoolLot(draft.key, value)}>
                      <SelectTrigger className="h-9 text-xs">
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
                    className="h-10 font-mono text-sm"
                    value={draft.lotNumber}
                    onChange={e => updateMixedDraft(draft.key, { lotNumber: e.target.value })}
                    placeholder={`Örn. LOT-${index + 1}`}
                  />
                </BoxField>
                <BoxField label="Ürün Adı *">
                  <Input
                    className="h-9 text-sm"
                    value={draft.productName}
                    onChange={e => updateMixedDraft(draft.key, { productName: e.target.value })}
                  />
                </BoxField>
                <BoxField label="Case Headstamp / FMJ Type">
                  <Input
                    className="h-9 text-sm"
                    value={draft.marking}
                    onChange={e => updateMixedDraft(draft.key, { marking: e.target.value })}
                    placeholder="Örn. VNM 9x19 / 115 gr FMJ"
                  />
                </BoxField>
                <BoxField label="Bu Kolideki Adet *">
                  <CountInput
                    className="h-10 text-base"
                    value={draft.quantity}
                    onValueChange={value => updateMixedDraft(draft.key, { quantity: value })}
                    placeholder="Örn. 300"
                  />
                </BoxField>
              </div>
            ))}
          </div>
          {mixedDuplicateLot && (
            <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
              Karışık koli içindeki tüm lot numaraları birbirinden farklı olmalıdır.
            </p>
          )}
          <div className="rounded-xl border bg-muted/30 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">
                1 karışık koli · {activeMixedLots.length} lot ({mixedQuantities.map(q => q.toLocaleString('tr-TR')).join(' + ')})
              </span>
              <strong className="text-base">{mixedTotal.toLocaleString('tr-TR')} adet</strong>
            </div>
          </div>
        </div>
      ) : (
        <>
          {editLotId && (pallet?.allocations.filter(item => item.lotId === editLotId).length || 0) > 1 && <div className="grid gap-2"><Label>Düzenlenecek koli kaydı</Label>{pallet?.allocations.filter(item => item.lotId === editLotId).map(item => <Button type="button" key={item.id} className="h-auto justify-start whitespace-normal py-3 text-left" variant={editing?.id === item.id ? 'default' : 'outline'} onClick={() => selectPlacement(item)}>{item.boxCount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli {item.boxCount < 1 ? '(Karışık)' : `× ${item.quantityPerBox.toLocaleString('tr-TR')}`} = {item.totalQuantity.toLocaleString('tr-TR')} adet</Button>)}</div>}
          {direct ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <BoxField label="Lot Numarası *"><Input ref={lotNumberInput} className="h-12 font-mono text-base" value={lotNumber} onChange={e => changeLotNumber(e.target.value)} /></BoxField>
              <BoxField label="Ürün Adı *"><Input className="h-12 text-base" value={productName} onChange={e => setProductName(e.target.value)} /></BoxField>
              <BoxField label="Case Headstamp / FMJ Type"><Input className="h-12 text-base" value={marking} onChange={e => setMarking(e.target.value)} placeholder="Örn. VNM 9x19 / 115 gr" /></BoxField>
            </div>
          ) : <BoxField label="Lot *"><Select value={lotId} onValueChange={value => { setLotId(value); setLengthAccepted(false) }}><SelectTrigger className="h-12 text-base"><SelectValue placeholder="Dağıtılacak lotu seçin" /></SelectTrigger><SelectContent>{poolLotsWithRemaining.map(lot => <SelectItem key={lot.id} value={lot.id}>{lot.lotNumber} · {getLotRemainingQuantity(shipment!, lot).toLocaleString('tr-TR')} adet kalan</SelectItem>)}</SelectContent></Select></BoxField>}
          {direct && !editLotId && <p className="text-sm text-muted-foreground">{selectedLot ? 'Girilen ürün adedi mevcut lotun toplamına eklenir; havuzdaki kalan miktardan düşülmez.' : 'Lot kaydı ve palet yerleşimi birlikte oluşturulur.'}</p>}
          {isEditingPartialBox ? (
            <div className="grid grid-cols-2 gap-4">
              <BoxField label="Koli Payı">
                <Input className="h-12 bg-muted/40 text-base font-semibold" value={`${boxes.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli (Karışık)`} disabled />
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
          {direct && !selectedLot && !editLotId && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label>Şahit Numune Adedi</Label>
                <div className="flex items-center gap-1">
                  {[50, 40, 20].map(n => (
                    <Button
                      key={n}
                      type="button"
                      size="sm"
                      variant={parseCountInput(samples) === n ? 'default' : 'outline'}
                      className="h-6 px-2 text-xs tabular-nums"
                      onClick={() => setSamples(String(n))}
                    >
                      {n}
                    </Button>
                  ))}
                </div>
              </div>
              <CountInput className="h-12" value={samples} onValueChange={setSamples} />
            </div>
          )}
          <div className="rounded-xl border bg-muted/30 p-4"><div className="flex justify-between gap-3"><span>{isEditingPartialBox ? `${boxes.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} koli (Karışık)` : `${boxes.toLocaleString('tr-TR')} koli × ${perBox.toLocaleString('tr-TR')}`}</span><strong>{total.toLocaleString('tr-TR')} adet</strong></div>{!direct && <p className={total > remaining ? 'mt-2 text-sm text-destructive' : 'mt-2 text-sm text-muted-foreground'}>Lot kalan miktarı: {remaining.toLocaleString('tr-TR')} adet</p>}</div>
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
