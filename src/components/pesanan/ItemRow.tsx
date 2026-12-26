'use client'

import { useRef, type RefObject } from 'react'
import { Pencil, Trash2, X, Check } from 'lucide-react'
import { ItemChecklistCheckbox } from './ItemChecklistCheckbox'
import { HelperItemChecklist } from './HelperItemChecklist'
import { Badge } from '@/components/ui/badge'
import { Button, IconButton } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TableCell, TableRow } from '@/components/ui/table'
import { formatRupiah, formatThousandsInput } from '@/lib/utils'
import type { EditState, SaveInstantly, SectionItem } from './itemsSectionShared'

interface ItemRowProps {
  item: SectionItem
  isOwner: boolean
  isLocked: boolean
  priceEditable: boolean
  isEditing: boolean
  editState: EditState
  totalCols: number
  editQtyRef: RefObject<HTMLInputElement | null>
  onEditQtyChange: (value: string) => void
  onEditNamaChange: (value: string) => void
  onSaveEdit: () => void
  onCancelEdit: () => void
  isDeleting: boolean
  onStartEdit: () => void
  onStartDelete: () => void
  onCancelDelete: () => void
  onConfirmDelete: () => void
  rawPriceValue: string
  numPriceValue: number
  subtotalValue: number
  isSavingPrice: boolean
  onPriceChange: (value: string) => void
  onPriceBlur: () => void
  onChecklistSave: SaveInstantly
}

/**
 * One line item, in the brief's item table. A single markup for every width:
 * the shared `Table` restacks it into a card on tablet/phone, with the owner's
 * "Dicek pemilik" checkbox leading, the name as the title, the edit/delete
 * actions top-right, and Qty / Harga / Subtotal / Diambil as labelled lines.
 *
 * Column order is fixed by the owner's workflow: "Dicek pemilik" (a plain
 * checkbox) on the left, "Diambil" with its partial-qty field on the right.
 */
export function ItemRow({
  item,
  isOwner,
  isLocked,
  priceEditable,
  isEditing,
  editState,
  totalCols,
  editQtyRef,
  onEditQtyChange,
  onEditNamaChange,
  onSaveEdit,
  onCancelEdit,
  isDeleting,
  onStartEdit,
  onStartDelete,
  onCancelDelete,
  onConfirmDelete,
  rawPriceValue,
  numPriceValue,
  subtotalValue,
  isSavingPrice,
  onPriceChange,
  onPriceBlur,
  onChecklistSave,
}: ItemRowProps) {
  const editNamaRef = useRef<HTMLInputElement>(null)

  if (isEditing) {
    return (
      <TableRow hover={false}>
        <TableCell cell="full" colSpan={totalCols}>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              ref={editQtyRef}
              type="number"
              inputMode="numeric"
              min="1"
              value={editState.qty}
              onChange={(e) => onEditQtyChange(e.target.value)}
              className="w-input-qty text-center font-mono"
              aria-label="Qty"
              enterKeyHint="next"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); editNamaRef.current?.focus() }
              }}
            />
            <Input
              ref={editNamaRef}
              value={editState.nama_barang}
              onChange={(e) => onEditNamaChange(e.target.value)}
              className="min-w-40 flex-1"
              placeholder="Nama barang"
              enterKeyHint="done"
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); onSaveEdit() }
              }}
            />
            <div className="flex gap-2 max-sm:w-full [&>*]:max-sm:flex-1">
              <Button onClick={onSaveEdit}>
                <Check />
                Simpan
              </Button>
              <Button variant="outline" onClick={onCancelEdit}>
                <X />
                Batal
              </Button>
            </div>
          </div>
        </TableCell>
      </TableRow>
    )
  }

  return (
    <TableRow>
      {isOwner && (
        <TableCell cell="lead" className="w-control-lg pr-0">
          <ItemChecklistCheckbox
            itemId={item.id}
            itemName={item.nama_barang}
            checked={item.dicek_oleh_owner ?? false}
            kind="owner"
            label="Dicek pemilik"
            showLabel={false}
            disabled={isLocked || item.pending}
            onSave={onChecklistSave}
          />
        </TableCell>
      )}
      <TableCell label="Qty" align="end" className="w-input-qty font-mono">
        {item.qty}
      </TableCell>
      <TableCell cell="primary" className="font-medium wrap-break-word">
        {item.nama_barang}
        {item.pending && (
          <Badge variant="neutral" className="ml-2 align-middle">
            Menyimpan…
          </Badge>
        )}
        {isOwner && item.harga_otomatis && (
          <Badge
            variant="neutral"
            title="Harga diisi otomatis dari pesanan sebelumnya"
            className="ml-2 align-middle"
          >
            otomatis
          </Badge>
        )}
      </TableCell>
      {isOwner && (
        <TableCell label="Harga Satuan" align="end" className="w-col-price">
          {item.pending ? (
            // The database fills in the customer's last price on save.
            <span className="font-mono">…</span>
          ) : priceEditable ? (
            <Input
              type="text"
              inputMode="numeric"
              value={formatThousandsInput(rawPriceValue)}
              onChange={(e) => onPriceChange(e.target.value)}
              onBlur={onPriceBlur}
              disabled={isSavingPrice}
              className="ml-auto w-input-num px-2 text-right font-mono"
              aria-label={`Harga satuan ${item.nama_barang}`}
            />
          ) : (
            <span className="font-mono">{formatRupiah(numPriceValue)}</span>
          )}
        </TableCell>
      )}
      {isOwner && (
        <TableCell label="Subtotal" align="end" className="w-col-wide font-mono">
          {item.pending ? '…' : formatRupiah(subtotalValue)}
        </TableCell>
      )}
      <TableCell label="Diambil" className="w-col-wide">
        <HelperItemChecklist
          itemId={item.id}
          itemName={item.nama_barang}
          qty={item.qty}
          jumlahDiambil={item.jumlah_diambil}
          disabled={isLocked || item.pending}
          onSave={onChecklistSave}
        />
      </TableCell>
      {!isLocked && (
        <TableCell cell="action" align="end" className="w-field-narrow">
          <div className="flex justify-end gap-1">
            {item.pending ? null : isDeleting ? (
              <>
                <Button variant="destructive" size="sm" onClick={onConfirmDelete}>
                  Hapus
                </Button>
                <IconButton onClick={onCancelDelete} aria-label="Batal hapus">
                  <X />
                </IconButton>
              </>
            ) : (
              <>
                <IconButton onClick={onStartEdit} aria-label="Edit item">
                  <Pencil />
                </IconButton>
                <IconButton tone="danger" onClick={onStartDelete} aria-label="Hapus item">
                  <Trash2 />
                </IconButton>
              </>
            )}
          </div>
        </TableCell>
      )}
    </TableRow>
  )
}
