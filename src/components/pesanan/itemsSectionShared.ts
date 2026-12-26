export interface SectionItem {
  id: string
  nama_barang: string
  qty: number
  jumlah_diambil: number
  dicek_oleh_owner?: boolean
  // Price fields are only present for owners (helpers never receive them).
  harga_satuan?: number
  subtotal?: number
  harga_otomatis?: boolean
  /** Added on screen but not saved yet: no real id, and no price known. */
  pending?: boolean
}

export interface EditState {
  nama_barang: string
  qty: string
}

/**
 * Shows a change at once and saves it behind. `show` sets the optimistic value,
 * which reverts by itself if the save fails; the failure is reported under the
 * item's name.
 */
export type SaveInstantly = (
  itemName: string,
  show: () => void,
  run: () => Promise<{ error?: string }>,
  onFailure?: () => void,
) => void

/** An unsaved change laid over the server's items until its save finishes. */
export type ItemPatch =
  | { type: 'edit'; id: string; nama_barang: string; qty: number }
  | { type: 'delete'; id: string }
  | { type: 'add'; item: SectionItem }

export function applyItemPatch(items: SectionItem[], patch: ItemPatch): SectionItem[] {
  switch (patch.type) {
    case 'edit':
      return items.map((i) =>
        i.id === patch.id ? { ...i, nama_barang: patch.nama_barang, qty: patch.qty } : i,
      )
    case 'delete':
      return items.filter((i) => i.id !== patch.id)
    case 'add':
      return [...items, patch.item]
  }
}

export const emptyAdd: EditState = { nama_barang: '', qty: '' }

export function rawPrice(item: SectionItem, priceOverrides: Record<string, string>): string {
  return priceOverrides[item.id] ?? (item.harga_satuan && item.harga_satuan > 0 ? String(item.harga_satuan) : '')
}

export function numPrice(item: SectionItem, priceOverrides: Record<string, string>): number {
  return parseInt(rawPrice(item, priceOverrides) || '0', 10) || 0
}

export function subtotalOf(item: SectionItem, priceOverrides: Record<string, string>): number {
  return item.qty * numPrice(item, priceOverrides)
}
