'use client'

import { EmptyState } from '@/components/ui/empty-state'
import { useOrderHistory } from '@/hooks/use-order-history'
import { useRealtimeRefresh } from '@/hooks/use-realtime-refresh'
import { OrderList } from './OrderList'
import type { OrderRow } from './order-row'

interface OwnerOrderListProps {
  /** Diproses orders only. */
  rows: OrderRow[]
  /** More Diproses orders exist than were loaded. */
  truncated: boolean
  /** Orders of every status, or null when the count could not be read. */
  totalCount: number | null
}

/**
 * The owner's /pesanan list: Diproses orders come with the page, and the rest
 * load in the background. A realtime event refreshes the page, which refetches
 * only the Diproses rows; the older orders decide for themselves whether that
 * event affects them.
 */
export function OwnerOrderList({ rows, truncated, totalCount }: OwnerOrderListProps) {
  const history = useOrderHistory()
  useRealtimeRefresh('pesanan', undefined, { onSignal: history.handleSignal })

  if (totalCount === 0 && rows.length === 0) return <EmptyState message="Belum ada pesanan." />

  return <OrderList rows={rows} isOwner truncated={truncated} history={history} />
}
