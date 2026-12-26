'use client'

import { startTransition, useCallback, useOptimistic, useRef, useState } from 'react'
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
import { saveSafely } from '@/lib/pending-saves'
import { formatRupiah, parseThousandsInput } from '@/lib/utils'
import {
  applyItemPatch,
  emptyAdd,
  numPrice,
  rawPrice,
  subtotalOf,
  type EditState,
  type SaveInstantly,
  type SectionItem,
} from './itemsSectionShared'

interface SaveError {
  itemName: string
  message: string
}

interface ItemsSectionProps {
  pesananId: string
  items: SectionItem[]
  isOwner: boolean
  isLocked: boolean
  // Owner can edit prices inline; false on locked orders (read-only display).
  priceEditable: boolean
}

export function ItemsSection({ pesananId, items, isOwner, isLocked, priceEditable }: ItemsSectionProps) {
  // What the rows show: the server's items plus changes still being saved. Each
  // change lasts until its save and the fresh page have both landed, so a
  // refused save undoes itself. Price resync below must keep reading `items`.
  const [shownItems, patchItems] = useOptimistic(items, applyItemPatch)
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
  // A list: when the connection drops, several quick changes can fail at once.
  const [errors, setErrors] = useState<SaveError[]>([])
  const savesInProgress = useRef(0)
  const tempIds = useRef(0)

  const grandTotal = shownItems.reduce((sum, i) => sum + subtotalOf(i, prices), 0)

  /** Start fresh, unless an earlier save could still report its own failure. */
  const clearErrors = useCallback(() => {
    if (savesInProgress.current === 0) setErrors([])
  }, [])

  const save = useCallback(async (itemName: string, run: () => Promise<{ error?: string }>) => {
    savesInProgress.current += 1
    const { error } = await saveSafely(run)
    savesInProgress.current -= 1
    if (error) setErrors((prev) => [...prev, { itemName, message: error }])
    return !error
  }, [])

  // Stable, because the memoised checklist controls receive it.
  const saveInstantly: SaveInstantly = useCallback(
    (itemName, show, run, onFailure) => {
      // Before the transition: inside it, this would wait for the save to end.
      clearErrors()
      startTransition(async () => {
        show()
        if (!(await save(itemName, run))) onFailure?.()
      })
    },
    [clearErrors, save],
  )

  function setPrice(id: string, value: string) {
    setPrices((prev) => ({ ...prev, [id]: parseThousandsInput(value) }))
    clearErrors()
  }

  // Save on blur, but only when the value actually changed from the saved one —
  // avoids a redundant round-trip every time the field loses focus.
  async function savePrice(item: SectionItem) {
    const value = numPrice(item, prices)
    if (value === (item.harga_satuan ?? 0)) return
    clearErrors()
    setSavingPriceIds((prev) => new Set(prev).add(item.id))
    await save(item.nama_barang, () => updateItemHarga(item.id, value))
    setSavingPriceIds((prev) => {
      const next = new Set(prev)
      next.delete(item.id)
      return next
    })
  }

  function startEdit(item: SectionItem) {
    setEditingId(item.id)
    setEditState({ nama_barang: item.nama_barang, qty: String(item.qty) })
    clearErrors()
  }

  function cancelEdit() {
    setEditingId(null)
    clearErrors()
  }

  function saveEdit(item: SectionItem) {
    const { nama_barang } = editState
    if (!nama_barang.trim()) return
    const qty = parseInt(editState.qty, 10)
    if (!qty || qty < 1) return
    setEditingId(null)
    saveInstantly(
      item.nama_barang,
      () => patchItems({ type: 'edit', id: item.id, nama_barang, qty }),
      () => updateItemDetails(item.id, { nama_barang, qty }),
    )
  }

  function confirmDelete(item: SectionItem) {
    setDeletingId(null)
    saveInstantly(
      item.nama_barang,
      () => patchItems({ type: 'delete', id: item.id }),
      () => deleteItemFromPesanan(item.id),
    )
  }

  function saveNewItem(keepAdding = false) {
    const typed = newItem
    if (!typed.nama_barang.trim()) return
    const qty = parseInt(typed.qty, 10)
    if (!qty || qty < 1) return
    setNewItem(emptyAdd)
    if (keepAdding) newQtyRef.current?.focus()
    else setAddingNew(false)

    const item: SectionItem = {
      id: `baru-${tempIds.current++}`,
      nama_barang: typed.nama_barang,
      qty,
      jumlah_diambil: 0,
      pending: true,
    }
    saveInstantly(
      `${qty}× ${typed.nama_barang}`,
      () => patchItems({ type: 'add', item }),
      () => addItemToPesanan(pesananId, { nama_barang: typed.nama_barang, qty }),
      () => {
        // Hand the text back, unless the next item is already being typed.
        setNewItem((current) => (current.qty || current.nama_barang ? current : typed))
        setAddingNew(true)
      },
    )
  }

  // colSpan for edit/add rows. Owner adds 3 extra cols (checkbox + harga + subtotal);
  // base 3 = qty + nama + helper; edit column only when unlocked.
  const totalCols = (isOwner ? 3 : 0) + 3 + (!isLocked ? 1 : 0)

  return (
    <div className="flex flex-col gap-3">
      {errors.length > 0 && (
        <ul role="alert" className="flex flex-col gap-1 text-sm text-danger">
          {errors.map(({ itemName, message }, index) => (
            <li key={index} className="wrap-break-word">
              <span className="font-medium">{itemName}: </span>
              <span>{message}</span>
            </li>
          ))}
        </ul>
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
            {shownItems.map((item) => (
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
                onSaveEdit={() => saveEdit(item)}
                onCancelEdit={cancelEdit}
                isDeleting={deletingId === item.id}
                onStartEdit={() => startEdit(item)}
                onStartDelete={() => setDeletingId(item.id)}
                onCancelDelete={() => setDeletingId(null)}
                onConfirmDelete={() => confirmDelete(item)}
                rawPriceValue={rawPrice(item, prices)}
                numPriceValue={numPrice(item, prices)}
                subtotalValue={subtotalOf(item, prices)}
                isSavingPrice={savingPriceIds.has(item.id)}
                onPriceChange={(value) => setPrice(item.id, value)}
                onPriceBlur={() => savePrice(item)}
                onChecklistSave={saveInstantly}
              />
            ))}
          </TableBody>
        </Table>

        {shownItems.length === 0 && (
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
          />
        )}

        {/* Order total — owner only */}
        {isOwner && shownItems.length > 0 && (
          <div className="flex items-baseline justify-between gap-8 border-t border-border p-4 sm:justify-end">
            <span className="text-muted-foreground">Total</span>
            <span className="font-mono text-heading-section font-bold">{formatRupiah(grandTotal)}</span>
          </div>
        )}
      </TableCard>
    </div>
  )
}
