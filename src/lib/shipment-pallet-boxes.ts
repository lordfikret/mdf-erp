import type { Shipment, ShipmentLot, ShipmentPalletAllocation } from './data'

export type PalletBoxesInput = {
  requestId: string
  lotNumber: string
  productName: string
  boxCount: number
  quantityPerBox: number
  witnessSampleCount?: number
  /** Editing is local to this placement, not every pallet containing the lot. */
  allocationId?: string
  expectedAllocation?: ShipmentPalletAllocation
}

const normalizeLot = (value: string) => value.trim().toLocaleLowerCase('tr-TR')
const sameAllocation = (a: ShipmentPalletAllocation, b: ShipmentPalletAllocation) =>
  a.lotId === b.lotId && a.lotNumber === b.lotNumber && a.productName === b.productName &&
  a.boxCount === b.boxCount && a.quantityPerBox === b.quantityPerBox && a.totalQuantity === b.totalQuantity &&
  a.lastEditRequestId === b.lastEditRequestId

/** Called against a transaction's fresh snapshot. Does not mutate the snapshot. */
export function planPalletBoxesChange(shipment: Shipment, palletId: string, input: PalletBoxesInput, context: { newLotId: string; now: string; userName: string }) {
  if (!/^[a-zA-Z0-9-]{8,100}$/.test(input.requestId)) throw new Error('İşlem kimliği geçersiz.')
  const lotNumber = input.lotNumber.trim()
  const productName = input.productName.trim()
  if (!lotNumber || !productName) throw new Error('Lot numarası ve ürün adı zorunludur.')
  const total = input.boxCount * input.quantityPerBox
  if (![input.boxCount, input.quantityPerBox, total].every(value => Number.isSafeInteger(value) && value > 0)) throw new Error('Koli sayısı ve koli başı adet pozitif tam sayı olmalıdır.')
  const samples = input.witnessSampleCount ?? 0
  if (!Number.isSafeInteger(samples) || samples < 0 || samples > total) throw new Error('Şahit numune adedi ürün adedini aşamaz.')
  const pallet = shipment.pallets?.find(item => item.id === palletId)
  if (!pallet) throw new Error('Palet bulunamadı.')
  const old = input.allocationId ? pallet.allocations.find(item => item.id === input.allocationId) : undefined
  if (input.allocationId && !old) throw new Error('Düzenlenecek koli kaydı bulunamadı. Listeyi yenileyin.')
  // A retry after a committed write must not create stock or history twice.
  if (old?.lastEditRequestId === input.requestId) return null
  const duplicate = shipment.pallets?.flatMap(item => item.allocations).find(item => item.id === input.requestId)
  if (!old && duplicate) {
    if (normalizeLot(duplicate.lotNumber) === normalizeLot(lotNumber) && duplicate.productName === productName && duplicate.boxCount === input.boxCount && duplicate.quantityPerBox === input.quantityPerBox) return null
    throw new Error('Bu işlem kimliği farklı bir kayıt için kullanılmış.')
  }
  if (old && (!input.expectedAllocation || !sameAllocation(old, input.expectedAllocation))) throw new Error('Koli kaydı başka bir işlemle değişti. Ekranı yeniden açıp kontrol edin.')
  const lots = shipment.lots || []
  const matches = lots.filter(lot => normalizeLot(lot.lotNumber) === normalizeLot(lotNumber))
  if (matches.length > 1) throw new Error('Aynı numarayla birden fazla lot bulundu. Lot havuzunu kontrol edin.')
  const target = matches[0]
  if (target && target.productName.trim() !== productName) throw new Error('Bu lot numarası farklı bir ürün adına ait. Lot numarasını veya ürün adını kontrol edin.')
  const source = old ? lots.find(lot => lot.id === old.lotId) : undefined
  if (old && !source) throw new Error('Mevcut kolinin lot kaydı bulunamadı.')
  const targetId = target?.id || context.newLotId
  if (old && old.lotId === targetId && old.productName === productName && old.boxCount === input.boxCount && old.quantityPerBox === input.quantityPerBox) return null
  const transferSamples = source && source.id !== targetId && source.quantity === old!.totalQuantity
    ? source.witnessSampleCount || 0 : 0
  const nextLots: ShipmentLot[] = lots.map(lot => {
    const delta = (lot.id === targetId ? total : 0) - (lot.id === source?.id ? old!.totalQuantity : 0)
    if (!delta) return lot
    const quantity = lot.quantity + delta
    const witnessSampleCount = (lot.witnessSampleCount || 0) + (lot.id === targetId ? transferSamples : 0) - (lot.id === source?.id ? transferSamples : 0)
    if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity < witnessSampleCount) throw new Error('Yeni miktar lotun şahit numune adedinden az olamaz. Önce lot bilgilerini kontrol edin.')
    const allocatedElsewhere = (shipment.pallets || []).flatMap(p => p.allocations).filter(a => a.lotId === lot.id && a.id !== old?.id).reduce((sum, a) => sum + a.totalQuantity, 0)
    if (quantity < allocatedElsewhere + (lot.id === targetId ? total : 0)) throw new Error('Lot miktarı diğer paletlerdeki ürünleri karşılamıyor. Lot bilgilerini kontrol edin.')
    return { ...lot, quantity, ...(transferSamples ? { witnessSampleCount } : {}) }
  })
  if (!target) {
    if (transferSamples > total) throw new Error('Yeni miktar lotun şahit numune adedinden az olamaz.')
    nextLots.push({ id: targetId, lotNumber, productName, quantity: total, witnessSampleCount: transferSamples || samples, createdAt: context.now, createdBy: context.userName })
  }
  const allocation: ShipmentPalletAllocation = {
    ...(old || {}), id: old?.id || input.requestId, lotId: targetId,
    lotNumber: target?.lotNumber || lotNumber, productName,
    boxCount: input.boxCount, quantityPerBox: input.quantityPerBox, totalQuantity: total,
    createdAt: old?.createdAt || context.now, createdBy: old?.createdBy || context.userName,
    ...(old ? { lastEditRequestId: input.requestId, updatedAt: context.now, updatedBy: context.userName } : {}),
  }
  const allocations = old ? pallet.allocations.map(item => item.id === old.id ? allocation : item) : [...pallet.allocations, allocation]
  // Preserve every other pallet's placement, status and approvals.
  return { lots: nextLots, pallet: { ...pallet, allocations }, old, allocation }
}
