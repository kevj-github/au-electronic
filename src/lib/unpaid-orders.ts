import type { createClient } from '@/lib/supabase/server'
import { itemsEmbed, pembayaranEmbed } from '@/lib/pesanan-select'
import type { PesananWithRelations } from '@/components/pesanan/order-row'

type ServerClient = Awaited<ReturnType<typeof createClient>>

/** PostgREST silently cuts a result set off here, so ids are read in pages. */
export const ID_PAGE_SIZE = 1000
/** Ids travel in the request URL, which has a length limit. */
export const DETAIL_BATCH_SIZE = 100

/**
 * Every unpaid, non-cancelled order, oldest first, with no upper limit.
 *
 * Returns null if any read fails: a partial or empty list would say that
 * customers owe nothing when they do.
 */
export async function fetchUnpaidOrders(
  supabase: ServerClient,
): Promise<PesananWithRelations[] | null> {
  const ids: string[] = []
  for (;;) {
    const { data, error } = await supabase
      .from('pesanan_unpaid_owner')
      .select('id')
      // `id` breaks ties, so no order is skipped or repeated between pages.
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(ids.length, ids.length + ID_PAGE_SIZE - 1)
      .returns<{ id: string }[]>()
    if (error || !data) return null
    ids.push(...data.map((row) => row.id))
    if (data.length < ID_PAGE_SIZE) break
  }

  const select = `id, kode_pesanan, status, created_at, nama_pelanggan, pelanggan(nama), ${itemsEmbed(true, 'subtotal, diambil_oleh_helper')}, ${pembayaranEmbed('jumlah')}`
  const batches: string[][] = []
  for (let i = 0; i < ids.length; i += DETAIL_BATCH_SIZE) {
    batches.push(ids.slice(i, i + DETAIL_BATCH_SIZE))
  }
  const results = await Promise.all(
    batches.map((batch) =>
      supabase.from('pesanan').select(select).in('id', batch).returns<PesananWithRelations[]>(),
    ),
  )
  if (results.some((r) => r.error || !r.data)) return null

  // Rows come back in any order; the ids are already oldest first. An order
  // deleted between the two reads is simply absent.
  const byId = new Map(results.flatMap((r) => r.data ?? []).map((order) => [order.id, order]))
  return ids.flatMap((id) => byId.get(id) ?? [])
}
