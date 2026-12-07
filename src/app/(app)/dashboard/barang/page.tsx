import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/request-cache'
import { PenjualanBarangList } from '@/components/barang/PenjualanBarangList'
import { PenjualanFilter } from '@/components/barang/PenjualanFilter'

export const metadata: Metadata = { title: 'Penjualan Barang' }

const PAGE_SIZE = 50

export default async function PenjualanBarangPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; q?: string; page?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (user.role !== 'owner') redirect('/pesanan')

  const supabase = await createClient()
  const { from, to, q, page: pageParam } = await searchParams

  // Same default period and bounds as /dashboard: this month, whole days.
  const now = new Date()
  const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10)
  const defaultTo = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10)
  const filterFrom = from ?? defaultFrom
  const filterTo = to ?? defaultTo

  const page = Math.max(1, Math.floor(Number(pageParam)) || 1)
  const cari = q?.trim() || undefined

  const { data, error } = await supabase.rpc('penjualan_barang', {
    p_from: `${filterFrom}T00:00:00`,
    p_to: `${filterTo}T23:59:59`,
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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-lg font-semibold">Penjualan Barang</h2>
        <Link href="/dashboard" className="text-sm text-muted-foreground hover:text-foreground">
          ← Dashboard
        </Link>
      </div>
      <PenjualanFilter />
      <p className="text-sm text-muted-foreground">
        {totalRows} barang · tren dibanding periode sebelumnya yang sama panjang
      </p>
      <PenjualanBarangList rows={rows} page={page} totalPages={totalPages} />
    </div>
  )
}
