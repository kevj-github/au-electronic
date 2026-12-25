'use client'

import { useRealtimeRefresh } from '@/hooks/use-realtime-refresh'

interface RealtimeRefreshProps {
  table: string
  filter?: { column: string; value: string }
  /** `updated_at` of the row on screen, to skip the event our own save caused. */
  shownVersion?: string
}

export function RealtimeRefresh({ table, filter, shownVersion }: RealtimeRefreshProps) {
  useRealtimeRefresh(table, filter, { shownVersion })
  return null
}
