'use client'

import { useEffect, useRef, useState } from 'react'

export interface FullSearchResult<T> {
  error?: string
  rows?: T[]
  capped?: boolean
}

interface FullSearchState<T> extends FullSearchResult<T> {
  key: string
  loading: boolean
}

/**
 * On-demand search of the whole table, for lists that only hold a capped slice.
 *
 * Results are stored with the `filterKey` they answer and ignored under any
 * other, so a slow response can never appear against filters changed since.
 * `source` is the list prop: when the server sends a new one (a delete, or
 * RealtimeRefresh) a displayed search is re-run, so it cannot go stale.
 */
export function useFullSearch<T>(
  filterKey: string,
  source: unknown,
  search: () => Promise<FullSearchResult<T>>,
) {
  const [state, setState] = useState<FullSearchState<T> | null>(null)
  const active = state?.key === filterKey ? state : null
  const requestId = useRef(0)

  async function load() {
    const id = ++requestId.current
    let result: FullSearchResult<T>
    try {
      result = await search()
    } catch {
      result = { error: 'Pencarian gagal. Silakan coba lagi.' }
    }
    if (id !== requestId.current) return
    setState((prev) =>
      prev?.key === filterKey
        ? { key: filterKey, loading: false, ...result, rows: result.rows ?? prev.rows }
        : prev,
    )
  }

  function run() {
    setState({ key: filterKey, loading: true })
    void load()
  }

  const refresh = useRef<(() => void) | null>(null)
  useEffect(() => {
    refresh.current = active?.rows ? () => void load() : null
  })
  const previousSource = useRef(source)
  useEffect(() => {
    if (previousSource.current === source) return
    previousSource.current = source
    refresh.current?.()
  }, [source])

  return {
    rows: active?.rows ?? null,
    capped: active?.capped ?? false,
    loading: active?.loading ?? false,
    error: active?.error ?? null,
    run,
  }
}
