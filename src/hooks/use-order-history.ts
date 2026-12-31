'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { OrderRow } from '@/components/pesanan/order-row'
import type { RealtimeSignal } from './use-realtime-refresh'

export interface OrderHistory {
  rows: OrderRow[]
  /** `loading` only while there is nothing to show; a reload stays `ready`. */
  state: 'loading' | 'ready' | 'error'
  retry: () => void
  /** Drop a deleted order at once, and distrust any load already under way. */
  remove: (id: string) => void
  /** Whether a filter that shows these orders is selected. */
  setNeeded: (needed: boolean) => void
  handleSignal: (signal: RealtimeSignal) => void
}

const RELOAD_DELAY_MS = 300

/**
 * The owner's finished and cancelled orders, loaded in the background once the
 * Diproses list is on screen.
 *
 * Ticks and price edits fire an event per change on Diproses orders, so the
 * copy is reloaded only for events that can affect it, and only while a filter
 * that shows it is selected. Otherwise it is marked stale until one is.
 */
export function useOrderHistory(): OrderHistory {
  const [rows, setRows] = useState<OrderRow[]>([])
  const [state, setState] = useState<OrderHistory['state']>('loading')

  const heldIds = useRef(new Set<string>())
  const inFlight = useRef<AbortController | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const needed = useRef(false)
  const stale = useRef(false)

  const load = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    inFlight.current?.abort()
    const controller = new AbortController()
    inFlight.current = controller
    stale.current = false
    try {
      const fetchedRows: OrderRow[] = []
      let cursor: string | null = null
      do {
        const url: string = cursor
          ? `/api/pesanan/riwayat?after=${encodeURIComponent(cursor)}`
          : '/api/pesanan/riwayat'
        const response = await fetch(url, { signal: controller.signal })
        // An expired login is redirected to the login page, which is a 200.
        if (!response.ok || response.redirected) throw new Error('Riwayat unavailable')
        const body = (await response.json()) as { rows: OrderRow[]; nextCursor: string | null }
        if (controller.signal.aborted) return
        fetchedRows.push(...body.rows)
        cursor = body.nextCursor
      } while (cursor)

      heldIds.current = new Set(fetchedRows.map((row) => row.p.id))
      setRows(fetchedRows)
      setState('ready')
    } catch {
      if (controller.signal.aborted) return
      setState('error')
    }
    inFlight.current = null
  }, [])

  const invalidate = useCallback(() => {
    stale.current = true
    // A response already on its way may predate this change, so discard it.
    // It still has to be replaced even if no filter needs it yet.
    const interrupted = inFlight.current !== null
    inFlight.current?.abort()
    inFlight.current = null
    if (!interrupted && !needed.current && !timer.current) return
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void load(), RELOAD_DELAY_MS)
  }, [load])

  const remove = useCallback(
    (id: string) => {
      heldIds.current.delete(id)
      setRows((prev) => (prev.some((row) => row.p.id === id) ? prev.filter((row) => row.p.id !== id) : prev))
      invalidate()
    },
    [invalidate],
  )

  const setNeeded = useCallback(
    (next: boolean) => {
      needed.current = next
      if (next && stale.current) void load()
    },
    [load],
  )

  const handleSignal = useCallback(
    (signal: RealtimeSignal) => {
      if (signal.type === 'DELETE') {
        if (signal.id) remove(signal.id)
        else invalidate()
        return
      }
      if (signal.status === 'diproses' && !(signal.id && heldIds.current.has(signal.id))) return
      invalidate()
    },
    [invalidate, remove],
  )

  const retry = useCallback(() => {
    setState('loading')
    void load()
  }, [load])

  useEffect(() => {
    // `load` only sets state after its request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    return () => {
      if (timer.current) clearTimeout(timer.current)
      timer.current = null
      inFlight.current?.abort()
      inFlight.current = null
    }
  }, [load])

  return useMemo(
    () => ({ rows, state, retry, remove, setNeeded, handleSignal }),
    [rows, state, retry, remove, setNeeded, handleSignal],
  )
}
