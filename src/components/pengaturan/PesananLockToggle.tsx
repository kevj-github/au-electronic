'use client'

import { useState } from 'react'
import { Lock, Unlock } from 'lucide-react'
import { setPesananLocked } from '@/app/(app)/pengaturan/actions'
import { Button } from '@/components/ui/button'

interface PesananLockToggleProps {
  locked: boolean
}

export function PesananLockToggle({ locked: initialLocked }: PesananLockToggleProps) {
  const [locked, setLocked] = useState(initialLocked)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Drop the stale mount-time value when RealtimeRefresh (mounted on this page
  // for the `users` table) pushes a fresh `locked` prop from another device's
  // toggle — a useState initialiser only runs once, so without this the
  // button keeps showing a stale locked/unlocked state until this component's
  // own toggle happens to overwrite it.
  const [prevInitialLocked, setPrevInitialLocked] = useState(initialLocked)
  if (initialLocked !== prevInitialLocked) {
    setPrevInitialLocked(initialLocked)
    setLocked(initialLocked)
  }

  async function handleToggle() {
    setLoading(true)
    setError(null)
    const next = !locked
    const result = await setPesananLocked(next)
    if (result?.error) {
      setError(result.error)
    } else {
      setLocked(next)
    }
    setLoading(false)
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="font-medium">Kunci Pembuatan Pesanan Baru</p>
        <p className="mt-0.5 text-caption text-muted-foreground">
          {locked
            ? 'Helper tidak dapat membuat pesanan baru saat ini.'
            : 'Helper dapat membuat pesanan baru.'}
        </p>
        {error && <p role="alert" className="mt-1 text-caption text-danger">{error}</p>}
      </div>
      <Button
        type="button"
        variant={locked ? 'outline' : 'destructive'}
        size="sm"
        onClick={handleToggle}
        disabled={loading}
        className="shrink-0"
      >
        {locked ? (
          <>
            <Unlock className="size-4 mr-1.5" />
            Buka Kunci
          </>
        ) : (
          <>
            <Lock className="size-4 mr-1.5" />
            Kunci
          </>
        )}
      </Button>
    </div>
  )
}
