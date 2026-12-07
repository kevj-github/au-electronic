'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Pagination } from '@/components/ui/pagination'
import { EmptyState } from '@/components/ui/empty-state'

export interface PenjualanRow {
  barang_id: string | null
  kunci: string | null
  nama: string
  qty: number
  qty_sebelumnya: number
  jumlah_pesanan: number
  jumlah_pelanggan: number
}

/** `▲ n%` / `▼ n%` / `baru` (previous 0, current > 0) / `–` (no change or no sales). */
export function trendLabel(qty: number, qtySebelumnya: number): string {
  if (qtySebelumnya === 0) return qty > 0 ? 'baru' : '–'
  const pct = Math.round(((qty - qtySebelumnya) / qtySebelumnya) * 100)
  if (pct > 0) return `▲ ${pct}%`
  if (pct < 0) return `▼ ${Math.abs(pct)}%`
  return '–'
}

function trendClass(label: string) {
  if (label.startsWith('▲') || label === 'baru') return 'text-green-600'
  if (label.startsWith('▼')) return 'text-red-600'
  return 'text-muted-foreground'
}

function detailHref(r: PenjualanRow) {
  return r.barang_id
    ? `/dashboard/barang/detail?barang=${r.barang_id}`
    : `/dashboard/barang/detail?kunci=${encodeURIComponent(r.kunci ?? '')}`
}

interface Props {
  rows: PenjualanRow[]
  page: number
  totalPages: number
}

export function PenjualanBarangList({ rows, page, totalPages }: Props) {
  const router = useRouter()
  const params = useSearchParams()

  function goToPage(next: number) {
    const p = new URLSearchParams(params.toString())
    p.set('page', String(next))
    router.push(`/dashboard/barang?${p}`)
  }

  if (rows.length === 0) {
    return <EmptyState message="Tidak ada penjualan barang pada periode ini." />
  }

  return (
    <div className="space-y-3">
      {/* Mobile: card list */}
      <div className="space-y-2 sm:hidden">
        {rows.map((r) => {
          const t = trendLabel(r.qty, r.qty_sebelumnya)
          return (
            <Link
              key={r.barang_id ?? r.kunci}
              href={detailHref(r)}
              className="block border rounded-lg p-3 space-y-1"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="font-medium break-words min-w-0">{r.nama}</span>
                <span className={`text-sm whitespace-nowrap ${trendClass(t)}`}>{t}</span>
              </div>
              <p className="text-sm text-muted-foreground">
                {r.qty} terjual · {r.jumlah_pesanan} pesanan · {r.jumlah_pelanggan} pelanggan
              </p>
            </Link>
          )
        })}
      </div>

      {/* Desktop: table */}
      <div className="hidden sm:block border rounded-lg overflow-hidden overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Barang</th>
              <th className="text-right px-4 py-3 font-medium">Terjual</th>
              <th className="text-right px-4 py-3 font-medium">Tren</th>
              <th className="text-right px-4 py-3 font-medium">Pesanan</th>
              <th className="text-right px-4 py-3 font-medium">Pelanggan</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => {
              const t = trendLabel(r.qty, r.qty_sebelumnya)
              return (
                <tr key={r.barang_id ?? r.kunci} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <Link href={detailHref(r)} className="font-medium hover:underline">
                      {r.nama}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-right">{r.qty}</td>
                  <td className={`px-4 py-3 text-right ${trendClass(t)}`}>{t}</td>
                  <td className="px-4 py-3 text-right">{r.jumlah_pesanan}</td>
                  <td className="px-4 py-3 text-right">{r.jumlah_pelanggan}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <Pagination page={page} totalPages={totalPages} onPageChange={goToPage} />
    </div>
  )
}
