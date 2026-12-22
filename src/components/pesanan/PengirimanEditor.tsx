'use client'

import { useState } from 'react'
import { updatePengiriman } from '@/app/(app)/pesanan/actions'
import { controlClassName } from '@/components/ui/control'

interface PengirimanEditorProps {
  pesananId: string
  initialValue: string | null
  locked?: boolean
}

/**
 * Owner-only text field for the courier/ekspedisi name (e.g. "Expedisi Jaya").
 * The saved value is written on the "Penerima," signature line of both the PDF
 * and the Epson receipt. Saves on blur, like TanggalPengirimanEditor.
 */
export function PengirimanEditor({ pesananId, initialValue, locked }: PengirimanEditorProps) {
  const [value, setValue] = useState(initialValue ?? '')
  const [saving, setSaving] = useState(false)

  // Drop the stale mount-time value when RealtimeRefresh pushes a fresh
  // initialValue from another device's save — a useState initialiser only
  // runs once, so without this the field (and a later blur) would keep
  // comparing against a value no longer on the server.
  const [prevInitialValue, setPrevInitialValue] = useState(initialValue)
  if (initialValue !== prevInitialValue) {
    setPrevInitialValue(initialValue)
    setValue(initialValue ?? '')
  }

  async function handleBlur() {
    const next = value.trim() || null
    if (next === (initialValue ?? null)) return
    setSaving(true)
    await updatePengiriman(pesananId, next)
    setSaving(false)
  }

  return (
    <input
      type="text"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={handleBlur}
      disabled={saving || locked}
      placeholder="mis. Expedisi Jaya"
      className={controlClassName}
      aria-label="Pengiriman"
    />
  )
}
