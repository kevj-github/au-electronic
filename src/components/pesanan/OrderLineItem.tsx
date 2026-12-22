'use client'

import { memo } from 'react'
import { X } from 'lucide-react'
import { formatRupiah, parseIntOrZero } from '@/lib/utils'
import { IconButton } from '@/components/ui/button'
import { TableCell, TableRow } from '@/components/ui/table'
import { Input } from '@/components/ui/input'

export interface LineItem {
  id: string   // client-only uuid for React key
  nama_barang: string
  qty: string
  harga_satuan: string
}

interface OrderLineItemProps {
  item: LineItem
  isOwner: boolean
  onChange: (id: string, changes: Partial<LineItem>) => void
  onRemove: (id: string) => void
  autoFocus?: boolean
}

/**
 * One line of the new-order form. Rendered once into the responsive
 * `.data-table`: a table row on wide screens, a card below `tablet` (qty as
 * the lead cell, the name as the title, the remove button top-right).
 */
function OrderLineItemImpl({ item, isOwner, onChange, onRemove, autoFocus }: OrderLineItemProps) {
  const subtotal = parseIntOrZero(item.qty) * parseIntOrZero(item.harga_satuan)

  return (
    <TableRow hover={false}>
      <TableCell cell="lead" className="w-input-qty">
        <Input
          type="number"
          min="1"
          inputMode="numeric"
          value={item.qty}
          onChange={(e) => onChange(item.id, { qty: e.target.value })}
          placeholder="Qty"
          aria-label={`Qty ${item.nama_barang}`}
          className="w-input-qty px-2 text-center font-mono"
          autoFocus={autoFocus}
        />
      </TableCell>
      <TableCell cell="primary">
        <Input
          value={item.nama_barang}
          onChange={(e) => onChange(item.id, { nama_barang: e.target.value })}
          placeholder="Nama barang..."
          aria-label="Nama barang"
        />
      </TableCell>
      <TableCell label="Harga Satuan" align="end">
        {isOwner ? (
          <Input
            type="number"
            min="0"
            inputMode="numeric"
            value={item.harga_satuan}
            onChange={(e) => onChange(item.id, { harga_satuan: e.target.value })}
            aria-label={`Harga satuan ${item.nama_barang}`}
            className="w-input-num px-2 text-right font-mono"
          />
        ) : (
          <span className="text-caption text-muted-foreground">Diisi oleh pemilik nanti</span>
        )}
      </TableCell>
      <TableCell label="Subtotal" align="end" className="font-mono">
        {formatRupiah(subtotal)}
      </TableCell>
      <TableCell cell="action" align="end">
        <IconButton
          type="button"
          tone="danger"
          onClick={() => onRemove(item.id)}
          aria-label={`Hapus ${item.nama_barang}`}
        >
          <X />
        </IconButton>
      </TableCell>
    </TableRow>
  )
}

export const OrderLineItem = memo(OrderLineItemImpl)
