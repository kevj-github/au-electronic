'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { keluarkanEjaan, ubahNamaBarang } from '@/app/(app)/dashboard/barang/actions'
import { ConfirmDeleteButton } from '@/components/ConfirmDeleteButton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export interface Ejaan {
  kunci: string
  contoh_nama: string
  terjual: number
}

interface Props {
  barangId?: string
  initialValue: string
  ejaan: Ejaan[]
}

const quantity = new Intl.NumberFormat('id-ID')

export function GrupEjaanEditor({ barangId, initialValue, ejaan }: Props) {
  const router = useRouter()
  const [value, setValue] = useState(initialValue)
  const [savedValue, setSavedValue] = useState(initialValue)
  const [prevInitialValue, setPrevInitialValue] = useState(initialValue)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (initialValue !== prevInitialValue) {
    setPrevInitialValue(initialValue)
    setSavedValue(initialValue)
    setValue(initialValue)
    setError(null)
  }

  async function handleBlur() {
    const next = value.trim()
    setValue(next)
    if (!barangId || next === savedValue || saving) return
    setSaving(true)
    setError(null)
    try {
      const result = await ubahNamaBarang(barangId, next)
      if (result.error) setError(result.error)
      else setSavedValue(next)
    } catch {
      setError('Nama barang gagal disimpan.')
    } finally {
      setSaving(false)
    }
  }

  function handleRemoval(kunci: string) {
    const remaining = ejaan.find((alias) => alias.kunci !== kunci)
    if (ejaan.length <= 2 && remaining) {
      router.replace(`/dashboard/barang/detail?kunci=${encodeURIComponent(remaining.kunci)}`)
    } else {
      router.refresh()
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-card border border-border bg-card p-5">
      {barangId && (
        <div className="space-y-1">
          <label htmlFor="nama-barang" className="text-caption text-muted-foreground">Nama barang</label>
          <Input
            id="nama-barang"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              setError(null)
            }}
            onBlur={handleBlur}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
            disabled={saving}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'nama-barang-error' : undefined}
          />
          {error && <p role="alert" id="nama-barang-error" className="text-sm text-danger">{error}</p>}
        </div>
      )}
      <h2 className="text-caption font-medium tracking-wide text-muted-foreground uppercase">Ejaan barang</h2>
      <ul className="divide-y">
        {ejaan.map(({ kunci, contoh_nama, terjual }) => (
          <li key={kunci} aria-label={contoh_nama} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="text-sm break-words">{contoh_nama}</p>
              <p className="text-xs text-muted-foreground">{quantity.format(terjual)} terjual</p>
            </div>
            {barangId && (
              <ConfirmDeleteButton
                renderTrigger={<Button type="button" variant="outline" size="sm" />}
                triggerLabel="Keluarkan"
                title="Keluarkan ejaan ini?"
                description={`“${contoh_nama}” akan dipisahkan dari grup barang ini.`}
                confirmLabel="Keluarkan"
                action={() => keluarkanEjaan(kunci)}
                onSuccess={() => handleRemoval(kunci)}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
