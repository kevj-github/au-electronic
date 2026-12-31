import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser, getPesananLocked } from '@/lib/supabase/request-cache'

export const metadata: Metadata = { title: 'Pesanan' }
import { RealtimeRefresh } from '@/components/realtime/RealtimeRefresh'
import { OrderList } from '@/components/pesanan/OrderList'
import { OwnerOrderList } from '@/components/pesanan/OwnerOrderList'
// `toOrderRows` runs during server render, so it must come from the server-safe
// module, not from the `'use client'` OrderList.
import { toOrderRows, type PesananWithRelations } from '@/components/pesanan/order-row'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { compareNewestOrders, PESANAN_BATCH_SIZE } from '@/lib/pesanan-list'
import { itemsEmbed, ownerOrderListSelect } from '@/lib/pesanan-select'

async function fetchDiprosesOrders(supabase: Awaited<ReturnType<typeof createClient>>, select: string) {
  const orders: PesananWithRelations[] = []
  let after: string | null = null
  for (;;) {
    const query = supabase
      .from('pesanan')
      .select(select)
      .eq('status', 'diproses')
    if (after !== null) query.lt('id', after)
    const { data, error } = await query
      .order('id', { ascending: false })
      .limit(PESANAN_BATCH_SIZE)
      .returns<PesananWithRelations[]>()

    // A partial list would hide orders that still need processing.
    if (error || !data) throw new Error('Gagal memuat pesanan.')
    orders.push(...data)
    if (data.length < PESANAN_BATCH_SIZE) return orders.sort(compareNewestOrders)
    after = data.at(-1)!.id
  }
}

export default async function PesananPage() {
  const [user, pesananLocked] = await Promise.all([
    getCurrentUser(),
    getPesananLocked(),
  ])
  if (!user) redirect('/login')

  const isOwner = user.role === 'owner'
  const isLocked = !isOwner && pesananLocked

  const supabase = await createClient()
  // Helpers get an explicit column allowlist rather than `*`: an unfetched
  // column can never reach the RSC payload, whereas `*` would ship catatan,
  // pengiriman, dibuat_oleh and tanggal_pengiriman to the browser even when the
  // UI hides them. Same defense-in-depth rule as the price columns — see the
  // per-role selects in `[id]/page.tsx`.
  // Embed sources come from lib/pesanan-select — see the rules encoded there.
  const select = isOwner
    ? ownerOrderListSelect('pelanggan')
    : `id, kode_pesanan, nama_pelanggan, status, created_at, pelanggan(nama, alamat), ${itemsEmbed(false, 'diambil_oleh_helper')}`

  // Everyone starts on Diproses, across all dates. For owners the finished and
  // cancelled orders (nearly all of them) load after the page shows; see
  // OwnerOrderList.
  const [pesananList, allOrders] = await Promise.all([
    fetchDiprosesOrders(supabase, select),
    isOwner ? supabase.from('pesanan').select('id', { count: 'exact', head: true }) : null,
  ])

  // The helper select above already omits tanggal_pengiriman, so nothing is
  // stripped here — this only fills the field the shared type requires.
  const visiblePesananList = isOwner
    ? pesananList
    : pesananList.map((p) => ({ ...p, tanggal_pengiriman: null }))

  // Collapse each order's embedded items/pembayaran into its row view here, on
  // the server. OrderList only ever reduced them to four numbers per order, so
  // sending the arrays themselves meant serialising thousands of objects into
  // the RSC payload to render a handful of totals.
  const rows = toOrderRows(visiblePesananList, isOwner)

  // Null when the owner's count could not be read: leave it out, don't guess.
  const totalPesanan = allOrders ? allOrders.count : rows.length

  return (
    <div className="flex flex-col gap-4">
      {/* OwnerOrderList subscribes itself: it also needs the events. */}
      {!isOwner && <RealtimeRefresh table="pesanan" />}
      <PageHeader
        title="Pesanan"
        description={totalPesanan === null ? undefined : `${totalPesanan} pesanan`}
        actions={
          !isLocked && (
            <Button nativeButton={false} render={<Link href="/pesanan/baru" />}>
              + Pesanan Baru
            </Button>
          )
        }
      />
      {isOwner ? (
        <OwnerOrderList rows={rows} totalCount={totalPesanan} />
      ) : (
        <OrderList rows={rows} isOwner={false} />
      )}
    </div>
  )
}
