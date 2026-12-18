'use server'

import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/supabase/require-owner'
import { ownerOrderListSelect } from '@/lib/pesanan-select'
import { toOrderRows, type OrderRow, type PesananWithRelations } from '@/components/pesanan/order-row'
import { FULL_SEARCH_LIMIT, containsPattern, mergeSearchResults } from '@/lib/full-search'
import type { StatusPesanan } from '@/lib/types'

export interface SearchPesananInput {
  query: string
  status: StatusPesanan | 'semua'
  /** Inclusive ISO instants. The browser computes them, so days are in its timezone. */
  createdFrom: string | null
  createdTo: string | null
}

/**
 * Search every order, not just the newest ones /pesanan loads. Owner-only, like
 * the search box itself.
 *
 * All filters run in the database: applying the date range after the row limit
 * would drop older matches. One `.ilike()` per column rather than a single
 * `.or()` string, because typed commas and parentheses are syntax inside `.or()`.
 */
export async function searchAllPesanan(
  input: SearchPesananInput,
): Promise<{ error?: string; rows?: OrderRow[]; capped?: boolean }> {
  const supabase = await createClient()
  const ownerError = await requireOwner(supabase)
  if (ownerError) return ownerError

  const query = input.query.trim()
  if (!query) return { rows: [], capped: false }
  const pattern = containsPattern(query)

  function find(column: string, select: string) {
    let q = supabase.from('pesanan').select(select).ilike(column, pattern)
    if (input.status !== 'semua') q = q.eq('status', input.status)
    if (input.createdFrom) q = q.gte('created_at', input.createdFrom)
    if (input.createdTo) q = q.lte('created_at', input.createdTo)
    return q
      .order('created_at', { ascending: false })
      .limit(FULL_SEARCH_LIMIT + 1)
      .returns<PesananWithRelations[]>()
  }

  // `nama_pelanggan` is only set for typed-in names; an order for a registered
  // customer stores NULL there and takes its name from the joined row.
  const results = await Promise.all([
    find('kode_pesanan', ownerOrderListSelect('pelanggan')),
    find('nama_pelanggan', ownerOrderListSelect('pelanggan')),
    find('pelanggan.nama', ownerOrderListSelect('pelanggan!inner')),
  ])
  if (results.some((r) => r.error)) return { error: 'Gagal mencari pesanan.' }

  const { rows, capped } = mergeSearchResults(
    results.map((r) => r.data ?? []),
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  )
  return { rows: toOrderRows(rows, true), capped }
}
