import type { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/supabase/require-owner'
import { ownerOrderListSelect } from '@/lib/pesanan-select'
import { PESANAN_BATCH_SIZE } from '@/lib/pesanan-list'
import { toOrderRows, type PesananWithRelations } from '@/components/pesanan/order-row'

const headers = { 'Cache-Control': 'private, no-store' }
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i

/**
 * A page of finished and cancelled orders for the owner's list, loaded after it
 * shows. A GET route rather than a Server Action because Next.js runs a
 * browser's actions one at a time: as an action, this would hold up saves.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const supabase = await createClient()
  const ownerError = await requireOwner(supabase)
  if (ownerError) return Response.json(ownerError, { status: 403, headers })

  const after = request.nextUrl.searchParams.get('after')
  if (after !== null && !uuid.test(after)) {
    return Response.json({ error: 'Filter tidak valid.' }, { status: 400, headers })
  }

  const query = supabase
    .from('pesanan')
    .select(ownerOrderListSelect('pelanggan'))
    .in('status', ['selesai', 'dibatalkan'])
  // Use the immutable ID to avoid shifting pages as orders change status.
  // OrderList sorts the combined Diproses and history rows by date.
  if (after !== null) query.lt('id', after)
  const { data, error } = await query
    .order('id', { ascending: false })
    .limit(PESANAN_BATCH_SIZE + 1)
    .returns<PesananWithRelations[]>()

  if (error || !data) {
    return Response.json({ error: 'Gagal memuat pesanan lama.' }, { status: 500, headers })
  }

  const page = data.slice(0, PESANAN_BATCH_SIZE)
  return Response.json(
    {
      rows: toOrderRows(page, true),
      nextCursor: data.length > PESANAN_BATCH_SIZE ? page.at(-1)!.id : null,
    },
    { headers },
  )
}
