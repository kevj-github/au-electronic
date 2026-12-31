/** Keep each request below PostgREST's result cap, including any lookahead row. */
export const PESANAN_BATCH_SIZE = 500

/** The date-range view reports when its result exceeds this limit. */
export const PESANAN_RANGE_LIMIT = 500

type DatedOrder = { created_at: string | null }

export function compareNewestOrders(a: DatedOrder, b: DatedOrder): number {
  // Match PostgreSQL's descending date order for older rows without a date.
  if (a.created_at === b.created_at) return 0
  if (a.created_at === null) return -1
  if (b.created_at === null) return 1
  return Date.parse(b.created_at) - Date.parse(a.created_at)
}
