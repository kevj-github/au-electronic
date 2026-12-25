'use client'

import { memo, useOptimistic } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { toggleItemDicekOwner } from '@/app/(app)/pesanan/actions'
import type { SaveInstantly } from './itemsSectionShared'

interface ItemChecklistCheckboxProps {
  itemId: string
  itemName: string
  checked: boolean
  kind: 'owner'
  label: string
  disabled?: boolean
  showLabel?: boolean
  /** Must keep its identity between renders, or it defeats the memo below. */
  onSave: SaveInstantly
}

function ItemChecklistCheckboxImpl({
  itemId,
  itemName,
  checked,
  label,
  disabled = false,
  showLabel = true,
  onSave,
}: ItemChecklistCheckboxProps) {
  // Lasts until every save in progress has finished, then `checked` takes over
  // again. So a failure undoes itself, someone else's change (e.g. a checklist
  // reset) shows, and a second tick is not undone by the first one's reply.
  const [value, setValue] = useOptimistic(checked)

  function handleChange(next: boolean) {
    onSave(itemName, () => setValue(next), () => toggleItemDicekOwner(itemId, next))
  }

  return (
    <label className="inline-flex items-center gap-2 cursor-pointer select-none py-1">
      <Checkbox
        checked={value}
        disabled={disabled}
        onCheckedChange={(next) => handleChange(next === true)}
        aria-label={label}
      />
      {showLabel && <span className="text-sm text-muted-foreground">{label}</span>}
    </label>
  )
}

/**
 * Memoised because `ItemsSection` owns the price-input state for every row, so
 * a single keystroke there re-renders the whole item list. Every prop is a
 * primitive except `onSave`, which the caller keeps stable.
 */
export const ItemChecklistCheckbox = memo(ItemChecklistCheckboxImpl)
