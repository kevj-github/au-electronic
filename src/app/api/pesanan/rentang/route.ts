import type { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/supabase/require-owner'
import { ownerOrderListSelect } from '@/lib/pesanan-select'
import { PESANAN_RANGE_LIMIT } from '@/lib/pesanan-list'
import { toOrderRows, type PesananWithRelations } from '@/components/pesanan/order-row'
import type { StatusPesanan } from '@/lib/types'

const headers = { 'Cache-Control': 'private, no-store' }
const STATUSES: ReadonlyArray<StatusPesanan | 'semua'> = ['diproses', 'selesai', 'dibatalkan', 'semua']

/**
 * The owner's orders inside a date range, of any age. The dates and status are
 * applied in the database, before the row limit; filtering the newest orders
 * afterwards would hide every older match.
 *
 * `dari` and `sampai` are inclusive ISO instants computed by the browser, so
 * days are in its timezone. A GET route for the same reason as `riwayat`.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const supabase = await createClient()
  const ownerError = await requireOwner(supabase)
  if (ownerError) return Response.json(ownerError, { status: 403, headers })

  const params = request.nextUrl.searchParams
  const status = STATUSES.find((s) => s === params.get('status'))
  const from = params.get('dari')
  const to = params.get('sampai')
  const badDate = [from, to].some((d) => d !== null && Number.isNaN(Date.parse(d)))
  if (!status || (!from && !to) || badDate) {
    return Response.json({ error: 'Filter tidak valid.' }, { status: 400, headers })
  }

  let query = supabase.from('pesanan').select(ownerOrderListSelect('pelanggan'))
  if (status !== 'semua') query = query.eq('status', status)
  if (from) query = query.gte('created_at', from)
  if (to) query = query.lte('created_at', to)
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .limit(PESANAN_RANGE_LIMIT + 1)
    .returns<PesananWithRelations[]>()

  if (error || !data) {
    return Response.json({ error: 'Gagal memuat pesanan.' }, { status: 500, headers })
  }

  return Response.json(
    {
      rows: toOrderRows(data.slice(0, PESANAN_RANGE_LIMIT), true),
      capped: data.length > PESANAN_RANGE_LIMIT,
    },
    { headers },
  )
}
