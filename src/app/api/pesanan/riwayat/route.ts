import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/supabase/require-owner'
import { ownerOrderListSelect } from '@/lib/pesanan-select'
import { PESANAN_LIST_LIMIT } from '@/lib/pesanan-list'
import { toOrderRows, type PesananWithRelations } from '@/components/pesanan/order-row'

const headers = { 'Cache-Control': 'private, no-store' }

/**
 * Finished and cancelled orders for the owner's list, loaded after the page
 * shows. A GET route rather than a Server Action because Next.js runs a
 * browser's actions one at a time: as an action, this would hold up saves.
 */
export async function GET(): Promise<Response> {
  const supabase = await createClient()
  const ownerError = await requireOwner(supabase)
  if (ownerError) return Response.json(ownerError, { status: 403, headers })

  const { data, error } = await supabase
    .from('pesanan')
    .select(ownerOrderListSelect('pelanggan'))
    .in('status', ['selesai', 'dibatalkan'])
    .order('created_at', { ascending: false })
    .limit(PESANAN_LIST_LIMIT + 1)
    .returns<PesananWithRelations[]>()

  if (error || !data) {
    return Response.json({ error: 'Gagal memuat pesanan lama.' }, { status: 500, headers })
  }

  return Response.json(
    {
      rows: toOrderRows(data.slice(0, PESANAN_LIST_LIMIT), true),
      capped: data.length > PESANAN_LIST_LIMIT,
    },
    { headers },
  )
}
