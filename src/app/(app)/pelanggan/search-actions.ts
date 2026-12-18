'use server'

import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/supabase/require-owner'
import { FULL_SEARCH_LIMIT, containsPattern, mergeSearchResults } from '@/lib/full-search'
import type { Pelanggan, TipePelanggan } from '@/lib/types'

/** Search every customer, not just the ones /pelanggan loads. See searchAllPesanan. */
export async function searchAllPelanggan(
  rawQuery: string,
  tipe: TipePelanggan | 'semua',
): Promise<{ error?: string; rows?: Pelanggan[]; capped?: boolean }> {
  const supabase = await createClient()
  const ownerError = await requireOwner(supabase)
  if (ownerError) return ownerError

  const query = rawQuery.trim()
  if (!query) return { rows: [], capped: false }
  const pattern = containsPattern(query)

  function find(column: 'nama' | 'telepon' | 'alamat') {
    let q = supabase.from('pelanggan').select('*').ilike(column, pattern)
    if (tipe !== 'semua') q = q.eq('tipe', tipe)
    return q.order('nama').limit(FULL_SEARCH_LIMIT + 1).returns<Pelanggan[]>()
  }

  const results = await Promise.all([find('nama'), find('telepon'), find('alamat')])
  if (results.some((r) => r.error)) return { error: 'Gagal mencari pelanggan.' }

  return mergeSearchResults(
    results.map((r) => r.data ?? []),
    (a, b) => a.nama.localeCompare(b.nama, 'id'),
  )
}
