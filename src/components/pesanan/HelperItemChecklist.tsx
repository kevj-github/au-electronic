'use client'

import { memo, useOptimistic, useState } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { setItemJumlahDiambil } from '@/app/(app)/pesanan/actions'
import type { SaveInstantly } from './itemsSectionShared'

interface HelperItemChecklistProps {
  itemId: string
  itemName: string
  qty: number
  jumlahDiambil: number
  disabled?: boolean
  /** Must keep its identity between renders, or it defeats the memo below. */
  onSave: SaveInstantly
}

function HelperItemChecklistImpl({
  itemId,
  itemName,
  qty,
  jumlahDiambil,
  disabled = false,
  onSave,
}: HelperItemChecklistProps) {
  // Lasts until every save in progress has finished (see ItemChecklistCheckbox).
  const [value, setValue] = useOptimistic(jumlahDiambil)
  // Only what is being typed right now. It exists from the first keystroke to
  // the blur, so it can never be a stale copy of the server's amount, and a
  // save landing mid-typing does not replace it.
  const [draft, setDraft] = useState<string | null>(null)

  const checked = qty > 0 && value >= qty

  function commit(next: number) {
    const clamped = Math.max(0, Math.min(next, qty))
    setDraft(null)
    if (clamped === value) return
    onSave(itemName, () => setValue(clamped), () => setItemJumlahDiambil(itemId, clamped))
  }

  function handleInputChange(raw: string) {
    if (raw === '') { setDraft(''); return }
    const parsed = parseInt(raw, 10)
    if (Number.isNaN(parsed)) return
    // Clamp while typing so the field can never display more than what was ordered.
    setDraft(String(Math.max(0, Math.min(parsed, qty))))
  }

  function handleInputBlur() {
    if (draft === null) return
    commit(draft === '' ? 0 : parseInt(draft, 10))
  }

  return (
    <div className="inline-flex items-center gap-2">
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => commit(next === true ? qty : 0)}
        aria-label="Diambil dari etalase"
      />
      <Input
        type="number"
        min="0"
        max={qty}
        value={draft ?? (value > 0 ? String(value) : '')}
        onChange={(e) => handleInputChange(e.target.value)}
        onBlur={handleInputBlur}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur() }
        }}
        disabled={disabled}
        placeholder="0"
        aria-label="Jumlah diambil"
        className="w-input-qty px-2 text-center font-mono"
      />
    </div>
  )
}

/**
 * Memoised for the same reason as `ItemChecklistCheckbox`: the parent owns the
 * price inputs, so every keystroke re-rendered each row's picker.
 */
export const HelperItemChecklist = memo(HelperItemChecklistImpl)
