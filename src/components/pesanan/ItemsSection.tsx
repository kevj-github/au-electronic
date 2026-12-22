'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  addItemToPesanan,
  updateItemDetails,
  deleteItemFromPesanan,
  updateItemHarga,
} from '@/app/(app)/pesanan/actions'
import { ItemRow } from './ItemRow'
import { AddItemForm } from './AddItemForm'
import {
  Table,
  TableBody,
  TableCard,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatRupiah, parseThousandsInput } from '@/lib/utils'
import {
  emptyAdd,
  numPrice,
  rawPrice,
  subtotalOf,
  type EditState,
  type SectionItem,
} from './itemsSectionShared'

interface ItemsSectionProps {
  pesananId: string
  items: SectionItem[]
  isOwner: boolean
  isLocked: boolean
  // Owner can edit prices inline; false on locked orders (read-only display).
  priceEditable: boolean
}

export function ItemsSection({ pesananId, items, isOwner, isLocked, priceEditable }: ItemsSectionProps) {
  const router = useRouter()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editState, setEditState] = useState<EditState>(emptyAdd)
  const [addingNew, setAddingNew] = useState(false)
  const [newItem, setNewItem] = useState<EditState>(emptyAdd)

  // Raw (digits-only) harga satuan per item, keyed by id. Missing keys fall back
  // to the server value (see rawPrice) so newly added rows work without a re-init.
  const [prices, setPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      items
        .filter((i) => i.harga_satuan !== undefined)
        .map((i) => [i.id, i.harga_satuan && i.harga_satuan > 0 ? String(i.harga_satuan) : ''])
    )
  )
  // A Set, not a single id: with one id, starting (or finishing) a second row's
  // save cleared the first row's flag while its request was still in flight,
  // re-enabling that field early and allowing overlapping saves of one price.
  const [savingPriceIds, setSavingPriceIds] = useState<Set<string>>(() => new Set())

  // Resync pattern (see ItemChecklistCheckbox / HelperItemChecklist): drop the
  // local override for any item whose server-revalidated harga_satuan has
  // changed, so the field shows the new truth.
  //
  // Without this the editor was pinned to its mount-time values for good:
  // `prices` is seeded for every priced item at mount, so `rawPrice`'s
  // `prices[id] ?? server` never fell through. The detail page mounts
  // RealtimeRefresh on the pesanan row, so a price saved from another device
  // pushed a new `items` prop that the field ignored — it kept displaying the
  // stale number, the order total was computed from it, and blurring the field
  // wrote that stale number back over the other device's save.
  //
  // Only changed ids are dropped, so an edit in progress on a different row
  // survives. Adjusting state during render (rather than in an effect) is the
  // React-recommended form and converges: after the update the snapshot
  // matches, so the branch stops firing.
  const [prevServerPrices, setPrevServerPrices] = useState<Record<string, number | undefined>>(
    () => Object.fromEntries(items.map((i) => [i.id, i.harga_satuan])),
  )
  const repricedIds = items
    .filter((i) => prevServerPrices[i.id] !== i.harga_satuan)
    .map((i) => i.id)
  if (repricedIds.length > 0) {
    setPrevServerPrices(Object.fromEntries(items.map((i) => [i.id, i.harga_satuan])))
    setPrices((prev) => {
      const next = { ...prev }
      for (const id of repricedIds) delete next[id]
      return next
    })
  }

  // Refs for keyboard navigation (Enter key: qty → nama → save/add)
  const newQtyRef = useRef<HTMLInputElement>(null)
  const newNamaRef = useRef<HTMLInputElement>(null)
  const editQtyRef = useRef<HTMLInputElement>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const grandTotal = items.reduce((sum, i) => sum + subtotalOf(i, prices), 0)

  function setPrice(id: string, value: string) {
    setPrices((prev) => ({ ...prev, [id]: parseThousandsInput(value) }))
    setError(null)
  }

  // Save on blur, but only when the value actually changed from the saved one —
  // avoids a redundant round-trip every time the field loses focus.
  async function savePrice(item: SectionItem) {
    const value = numPrice(item, prices)
    if (value === (item.harga_satuan ?? 0)) return
    setSavingPriceIds((prev) => new Set(prev).add(item.id))
    setError(null)
    const result = await updateItemHarga(item.id, value)
    setSavingPriceIds((prev) => {
      const next = new Set(prev)
      next.delete(item.id)
      return next
    })
    if (result?.error) { setError(result.error); return }
    router.refresh()
  }

  function startEdit(item: SectionItem) {
    setEditingId(item.id)
    setEditState({ nama_barang: item.nama_barang, qty: String(item.qty) })
    setError(null)
  }

  function cancelEdit() {
    setEditingId(null)
    setError(null)
  }

  async function saveEdit(itemId: string) {
    if (!editState.nama_barang.trim()) return
    const qty = parseInt(editState.qty, 10)
    if (!qty || qty < 1) return
    setLoadingId(itemId)
    setError(null)
    const result = await updateItemDetails(itemId, { nama_barang: editState.nama_barang, qty })
    setLoadingId(null)
    if (result?.error) { setError(result.error); return }
    setEditingId(null)
    router.refresh()
  }

  async function confirmDelete(itemId: string) {
    setLoadingId(itemId)
    setError(null)
    const result = await deleteItemFromPesanan(itemId)
    setLoadingId(null)
    if (result?.error) { setError(result.error); return }
    setDeletingId(null)
    router.refresh()
  }

  async function saveNewItem(keepAdding = false) {
    if (!newItem.nama_barang.trim()) return
    const qty = parseInt(newItem.qty, 10)
    if (!qty || qty < 1) return
    setLoadingId('new')
    setError(null)
    const result = await addItemToPesanan(pesananId, { nama_barang: newItem.nama_barang, qty })
    setLoadingId(null)
    if (result?.error) { setError(result.error); return }
    setNewItem(emptyAdd)
    if (!keepAdding) {
      setAddingNew(false)
    } else {
      setTimeout(() => newQtyRef.current?.focus(), 0)
    }
    router.refresh()
  }

  // colSpan for edit/add rows. Owner adds 3 extra cols (checkbox + harga + subtotal);
  // base 3 = qty + nama + helper; edit column only when unlocked.
  const totalCols = (isOwner ? 3 : 0) + 3 + (!isLocked ? 1 : 0)

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {/*
        One table for every width: below the tablet breakpoint the shared Table
        restacks each row into a card, so there is no second mobile list to keep
        in step (and nothing rendered twice per keystroke).
      */}
      <TableCard>
        <Table head="caps">
          <TableHeader>
            <TableRow hover={false}>
              {isOwner && (
                <TableHead className="w-control-lg pr-0">
                  <span className="sr-only">Dicek pemilik</span>
                </TableHead>
              )}
              <TableHead align="end" className="w-input-qty">Qty</TableHead>
              <TableHead>Nama Barang</TableHead>
              {isOwner && <TableHead align="end" className="w-col-price">Harga Satuan</TableHead>}
              {isOwner && <TableHead align="end" className="w-col-wide">Subtotal</TableHead>}
              <TableHead className="w-col-wide">
                <span className="sr-only">Diambil</span>
              </TableHead>
              {!isLocked && (
                <TableHead className="w-field-narrow">
                  <span className="sr-only">Aksi</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                isOwner={isOwner}
                isLocked={isLocked}
                priceEditable={priceEditable}
                isEditing={editingId === item.id}
                editState={editState}
                totalCols={totalCols}
                editQtyRef={editQtyRef}
                onEditQtyChange={(value) => setEditState((s) => ({ ...s, qty: value }))}
                onEditNamaChange={(value) => setEditState((s) => ({ ...s, nama_barang: value }))}
                onSaveEdit={() => saveEdit(item.id)}
                onCancelEdit={cancelEdit}
                isDeleting={deletingId === item.id}
                onStartEdit={() => startEdit(item)}
                onStartDelete={() => setDeletingId(item.id)}
                onCancelDelete={() => setDeletingId(null)}
                onConfirmDelete={() => confirmDelete(item.id)}
                isLoading={loadingId === item.id}
                rawPriceValue={rawPrice(item, prices)}
                numPriceValue={numPrice(item, prices)}
                subtotalValue={subtotalOf(item, prices)}
                isSavingPrice={savingPriceIds.has(item.id)}
                onPriceChange={(value) => setPrice(item.id, value)}
                onPriceBlur={() => savePrice(item)}
              />
            ))}
          </TableBody>
        </Table>

        {items.length === 0 && (
          <p className="px-4 py-3 text-muted-foreground">Belum ada barang.</p>
        )}

        {!isLocked && (
          <AddItemForm
            addingNew={addingNew}
            newItem={newItem}
            newQtyRef={newQtyRef}
            newNamaRef={newNamaRef}
            onQtyChange={(value) => setNewItem((s) => ({ ...s, qty: value }))}
            onNamaChange={(value) => setNewItem((s) => ({ ...s, nama_barang: value }))}
            onSave={saveNewItem}
            onCancel={() => { setAddingNew(false); setNewItem(emptyAdd) }}
            onStartAdding={() => setAddingNew(true)}
            isSaving={loadingId === 'new'}
          />
        )}

        {/* Order total — owner only */}
        {isOwner && items.length > 0 && (
          <div className="flex items-baseline justify-between gap-8 border-t border-border p-4 sm:justify-end">
            <span className="text-muted-foreground">Total</span>
            <span className="font-mono text-heading-section font-bold">{formatRupiah(grandTotal)}</span>
          </div>
        )}
      </TableCard>
    </div>
  )
}
