'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { resolvePeriod } from '@/app/(app)/dashboard/barang/period'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

/**
 * Period + search filter for /dashboard/barang. Dates push on blur (two inputs
 * pushing on every change would overwrite each other with stale params);
 * search pushes on submit. Any change resets to page 1.
 */
interface Props {
  /** Resolved period actually shown (URL values or the defaults). */
  from: string
  to: string
  search: string
  defaultFrom: string
  defaultTo: string
}

export function PenjualanFilter({ from: activeFrom, to: activeTo, search, defaultFrom, defaultTo }: Props) {
  const router = useRouter()
  const [from, setFrom] = useState(activeFrom)
  const [to, setTo] = useState(activeTo)
  const [q, setQ] = useState(search)
  const [previousPeriod, setPreviousPeriod] = useState({ from: activeFrom, to: activeTo })
  const [previousSearch, setPreviousSearch] = useState(search)

  if (activeFrom !== previousPeriod.from || activeTo !== previousPeriod.to) {
    setPreviousPeriod({ from: activeFrom, to: activeTo })
    setFrom(activeFrom)
    setTo(activeTo)
  }
  if (search !== previousSearch) {
    setPreviousSearch(search)
    setQ(search)
  }

  function apply(nextFrom: string, nextTo: string, nextQ: string) {
    const period = resolvePeriod(nextFrom, nextTo, defaultFrom, defaultTo)
    setFrom(period.from)
    setTo(period.to)
    const p = new URLSearchParams()
    // A cleared date input means "default": drop it from the URL.
    if (nextFrom) p.set('from', nextFrom)
    if (nextTo) p.set('to', nextTo)
    if (nextQ.trim()) p.set('q', nextQ.trim())
    router.push(`/dashboard/barang${p.size ? `?${p}` : ''}`)
  }

  function reset() {
    setFrom(defaultFrom)
    setTo(defaultTo)
    setQ('')
    router.push('/dashboard/barang')
  }

  return (
    <div className="space-y-3">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const nextSearch = q.trim()
          setQ(nextSearch)
          apply(from, to, nextSearch)
        }}
        className="flex gap-2"
      >
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari nama barang..."
          aria-label="Cari barang"
          className="h-9 flex-1 sm:max-w-sm"
        />
        <Button type="submit" size="sm" className="h-9">
          Cari
        </Button>
      </form>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm text-muted-foreground">Periode:</span>
        <Input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          onBlur={(e) => {
            if (e.target.value !== activeFrom) apply(e.target.value, to, search)
          }}
          className="h-8 w-36 text-sm"
          aria-label="Dari tanggal"
        />
        <span className="text-sm text-muted-foreground">—</span>
        <Input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          onBlur={(e) => {
            if (e.target.value !== activeTo) apply(from, e.target.value, search)
          }}
          className="h-8 w-36 text-sm"
          aria-label="Sampai tanggal"
        />
        {(from !== defaultFrom || to !== defaultTo || q) && (
          <Button variant="ghost" size="sm" onClick={reset} className="h-8 text-xs">
            Reset
          </Button>
        )}
      </div>
    </div>
  )
}
