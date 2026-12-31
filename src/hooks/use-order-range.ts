'use client'

import { useCallback, useEffect, useState } from 'react'
import type { OrderRow } from '@/components/pesanan/order-row'
import type { StatusPesanan } from '@/lib/types'

export interface OrderRangeFilter {
  status: StatusPesanan | 'semua'
  /** Inclusive ISO instants. */
  createdFrom: string | null
  createdTo: string | null
}

interface RangeResult {
  /** The request these rows answer; ignored under any other. */
  url: string
  rows: OrderRow[] | null
  capped: boolean
  failed: boolean
}

/** A date typed by hand passes through several complete-looking values. */
const LOAD_DELAY_MS = 300

function rangeUrl({ status, createdFrom, createdTo }: OrderRangeFilter): string {
  const params = new URLSearchParams({ status })
  if (createdFrom) params.set('dari', createdFrom)
  if (createdTo) params.set('sampai', createdTo)
  return `/api/pesanan/rentang?${params}`
}

/**
 * Orders matching a date range, queried from the database. Pass null while no
 * date is set. `source` is the page's own rows: a new one means an order
 * changed (a delete, or RealtimeRefresh), so the range is loaded again.
 */
export function useOrderRange(filter: OrderRangeFilter | null, source: unknown) {
  const url = filter ? rangeUrl(filter) : null
  const [result, setResult] = useState<RangeResult | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(url, { signal: controller.signal })
        // An expired login is redirected to the login page, which is a 200.
        if (!response.ok || response.redirected) throw new Error('Rentang unavailable')
        const body = (await response.json()) as { rows: OrderRow[]; capped: boolean }
        if (controller.signal.aborted) return
        setResult({ url, rows: body.rows, capped: body.capped, failed: false })
      } catch {
        if (controller.signal.aborted) return
        // A failed reload keeps the rows already shown for this range.
        setResult((prev) =>
          prev?.url === url
            ? { ...prev, failed: true }
            : { url, rows: null, capped: false, failed: true },
        )
      }
    }, LOAD_DELAY_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [url, source, attempt])

  const retry = useCallback(() => {
    setResult((prev) => (prev ? { ...prev, failed: false } : prev))
    setAttempt((n) => n + 1)
  }, [])

  /** Drop a deleted order at once, and replace any load already under way. */
  const remove = useCallback((id: string) => {
    setResult((prev) =>
      prev?.rows ? { ...prev, rows: prev.rows.filter((row) => row.p.id !== id) } : prev,
    )
    setAttempt((n) => n + 1)
  }, [])

  const current = result?.url === url ? result : null
  const state: 'loading' | 'ready' | 'error' = current?.failed
    ? 'error'
    : current?.rows
      ? 'ready'
      : 'loading'
  return {
    active: url !== null,
    rows: current?.rows ?? null,
    capped: current?.capped ?? false,
    state,
    retry,
    remove,
  }
}
