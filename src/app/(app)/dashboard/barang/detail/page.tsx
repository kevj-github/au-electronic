import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { GrupEjaanEditor } from '@/components/barang/GrupEjaanEditor'
import { PenjualanMingguanChart } from '@/components/barang/PenjualanMingguanChart'
import { EmptyState } from '@/components/ui/empty-state'
import type { Database } from '@/lib/database.types'
import { getCurrentUser } from '@/lib/supabase/request-cache'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Detail Penjualan Barang' }

const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const quantity = new Intl.NumberFormat('id-ID')
const jumlah = z.union([z.number(), z.string()]).transform(Number)

const detailSchema = z.object({
  nama: z.string(),
  ejaan: z.array(z.object({ kunci: z.string(), contoh_nama: z.string(), terjual: jumlah })),
  mingguan: z.array(z.object({ minggu: z.iso.date(), qty: jumlah })),
  pelanggan_teratas: z.array(z.object({ nama: z.string(), qty: jumlah })),
})

export default async function DetailBarangPage({
  searchParams,
}: {
  searchParams: Promise<{ barang?: string | string[]; kunci?: string | string[] }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (user.role !== 'owner') redirect('/pesanan')

  const { barang, kunci } = await searchParams
  const barangId = typeof barang === 'string' && uuidPattern.test(barang) ? barang : undefined
  const ejaanKey = typeof kunci === 'string' ? kunci : undefined
  if (!((barangId && kunci === undefined) || (ejaanKey !== undefined && barang === undefined))) notFound()

  const supabase = await createClient()
  // The generated types cannot represent nullable arguments on Postgres functions.
  const args = { p_barang_id: barangId ?? null, p_kunci: ejaanKey ?? null }
  const { data, error } = await supabase.rpc(
    'detail_barang',
    args as Database['public']['Functions']['detail_barang']['Args'],
  )
  if (error) throw new Error(`detail_barang: ${error.message}`)
  if (data === null) notFound()

  const detail = detailSchema.parse(data)
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold break-words min-w-0">{detail.nama}</h1>
        <Link href="/dashboard/barang" className="text-sm text-muted-foreground hover:text-foreground">
          ← Penjualan Barang
        </Link>
      </header>

      <GrupEjaanEditor
        key={barangId ?? ejaanKey}
        barangId={barangId}
        initialValue={detail.nama}
        ejaan={detail.ejaan}
      />

      <section className="space-y-3 rounded-lg border p-4">
        <h2 className="text-sm font-medium">Penjualan Mingguan</h2>
        <PenjualanMingguanChart mingguan={detail.mingguan} />
      </section>

      <section className="space-y-3 rounded-lg border p-4">
        <h2 className="text-sm font-medium">Pelanggan Teratas</h2>
        {detail.pelanggan_teratas.length === 0 ? (
          <EmptyState message="Belum ada penjualan ke pelanggan." />
        ) : (
          <ol className="divide-y pl-5 list-decimal text-sm">
            {detail.pelanggan_teratas.map(({ nama, qty }, index) => (
              <li key={index} className="py-2">
                <div className="flex justify-between gap-3">
                  <span className="min-w-0 break-words">{nama}</span>
                  <span className="shrink-0 tabular-nums">{quantity.format(qty)} terjual</span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
