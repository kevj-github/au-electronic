import type { Metadata } from 'next'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/request-cache'
import { PenjualanBarangList } from '@/components/barang/PenjualanBarangList'
import { PenjualanFilter } from '@/components/barang/PenjualanFilter'
import { currentJakartaMonth, jakartaPeriodBounds, parsePage, readSearchParam, resolvePeriod } from './period'

export const metadata: Metadata = { title: 'Penjualan Barang' }

const PAGE_SIZE = 50

export default async function PenjualanBarangPage({
  searchParams,
}: {
  searchParams: Promise<Partial<Record<'from' | 'to' | 'q' | 'page', string | string[]>>>
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (user.role !== 'owner') redirect('/pesanan')

  const supabase = await createClient()
  const params = await searchParams
  const from = readSearchParam(params.from)
  const to = readSearchParam(params.to)
  const cari = readSearchParam(params.q)?.trim() || undefined

  const { from: defaultFrom, to: defaultTo } = currentJakartaMonth(new Date())
  const { from: filterFrom, to: filterTo } = resolvePeriod(from, to, defaultFrom, defaultTo)

  const page = parsePage(readSearchParam(params.page))

  const { data, error } = await supabase.rpc('penjualan_barang', {
    ...jakartaPeriodBounds(filterFrom, filterTo),
    p_cari: cari,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  })
  // Fail loudly (error.tsx) instead of rendering an empty list that looks like
  // "nothing sold".
  if (error) throw new Error(`penjualan_barang: ${error.message}`)

  // bigint arrives as a string/number depending on size — coerce.
  const rows = (data ?? []).map((r) => ({
    barang_id: r.barang_id,
    kunci: r.kunci,
    nama: r.nama,
    qty: Number(r.qty),
    qty_sebelumnya: Number(r.qty_sebelumnya),
    jumlah_pesanan: Number(r.jumlah_pesanan),
    jumlah_pelanggan: Number(r.jumlah_pelanggan),
  }))
  const totalRows = Number(data?.[0]?.total_baris ?? 0)
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE))

  // A page past the end (stale link, filter narrowed) would render an empty
  // list with no pagination: send the user back to page 1.
  if (page > totalPages) {
    const p = new URLSearchParams()
    if (from) p.set('from', from)
    if (to) p.set('to', to)
    if (cari) p.set('q', cari)
    redirect(`/dashboard/barang${p.size ? `?${p}` : ''}`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Penjualan Barang"
        actions={
          <Button variant="outline" nativeButton={false} render={<Link href="/dashboard" />}>
            ← Dashboard
          </Button>
        }
      />
      <PenjualanFilter
        search={cari ?? ''}
        from={filterFrom}
        to={filterTo}
        defaultFrom={defaultFrom}
        defaultTo={defaultTo}
      />
      <p className="text-muted-foreground">
        {totalRows} barang · tren dibanding periode sebelumnya yang sama panjang
      </p>
      <PenjualanBarangList rows={rows} page={page} totalPages={totalPages} />
    </div>
  )
}
