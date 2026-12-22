'use client'

import type { RefObject } from 'react'
import { Plus, X, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { EditState } from './itemsSectionShared'

interface AddItemFormProps {
  addingNew: boolean
  newItem: EditState
  newQtyRef: RefObject<HTMLInputElement | null>
  newNamaRef: RefObject<HTMLInputElement | null>
  onQtyChange: (value: string) => void
  onNamaChange: (value: string) => void
  /** `keepAdding`: save, clear and refocus Qty for the next line. */
  onSave: (keepAdding?: boolean) => void
  onCancel: () => void
  onStartAdding: () => void
  isSaving: boolean
}

/**
 * The brief's "Tambah barang" strip under the item table. Collapsed it is a
 * full-width quiet row; expanded it is an inline Qty + Nama form. Enter moves
 * Qty → Nama, and Enter in Nama adds the line and starts the next one — the
 * fast path for keying in a long order on a phone.
 */
export function AddItemForm({
  addingNew,
  newItem,
  newQtyRef,
  newNamaRef,
  onQtyChange,
  onNamaChange,
  onSave,
  onCancel,
  onStartAdding,
  isSaving,
}: AddItemFormProps) {
  if (!addingNew) {
    return (
      <button
        type="button"
        onClick={onStartAdding}
        className="flex w-full cursor-pointer items-center gap-2 border-t border-border px-4 py-3 text-left text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <Plus className="size-4" />
        Tambah barang
      </button>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border bg-surface-subtle px-4 py-3">
      <Input
        ref={newQtyRef}
        type="number"
        inputMode="numeric"
        min="1"
        value={newItem.qty}
        onChange={(e) => onQtyChange(e.target.value)}
        placeholder="Qty"
        className="w-input-qty text-center font-mono"
        aria-label="Qty"
        enterKeyHint="next"
        autoFocus
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); newNamaRef.current?.focus() }
        }}
      />
      <Input
        ref={newNamaRef}
        value={newItem.nama_barang}
        onChange={(e) => onNamaChange(e.target.value)}
        placeholder="Nama barang"
        className="min-w-40 flex-1"
        enterKeyHint="go"
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); onSave(true) }
        }}
      />
      <div className="flex gap-2 max-sm:w-full [&>*]:max-sm:flex-1">
        <Button onClick={() => onSave()} disabled={isSaving || !newItem.nama_barang.trim()}>
          <Check />
          Tambah
        </Button>
        <Button variant="outline" onClick={onCancel} aria-label="Batal tambah barang">
          <X />
          Batal
        </Button>
      </div>
    </div>
  )
}
