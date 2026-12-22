'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

export function DashboardDateFilter() {
  const router = useRouter()
  const params = useSearchParams()

  // Local state avoids the race where each onChange pushes immediately and the
  // next push reads stale URL params for the other field.
  const [from, setFrom] = useState(params.get('from') ?? '')
  const [to, setTo] = useState(params.get('to') ?? '')

  function apply(nextFrom: string, nextTo: string) {
    const p = new URLSearchParams()
    if (nextFrom) p.set('from', nextFrom)
    if (nextTo) p.set('to', nextTo)
    router.push(`/dashboard${p.size ? `?${p}` : ''}`)
  }

  function reset() {
    setFrom('')
    setTo('')
    router.push('/dashboard')
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-caption text-muted-foreground">Periode:</span>
      <div className="flex items-center gap-2 flex-wrap">
        <Input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          onBlur={(e) => apply(e.target.value, to)}
          className="sm:w-auto"
          aria-label="Dari tanggal"
        />
        <span aria-hidden="true" className="text-muted-foreground max-sm:hidden">—</span>
        <Input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          onBlur={(e) => apply(from, e.target.value)}
          className="sm:w-auto"
          aria-label="Sampai tanggal"
        />
      </div>
      {(from || to) && (
        <Button type="button" variant="ghost" size="sm" onClick={reset}>
          Reset
        </Button>
      )}
    </div>
  )
}
