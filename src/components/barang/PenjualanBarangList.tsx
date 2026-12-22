'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Pagination } from '@/components/ui/pagination'
import { EmptyState } from '@/components/ui/empty-state'
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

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
  if (label.startsWith('▲') || label === 'baru') return 'text-success'
  if (label.startsWith('▼')) return 'text-danger'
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
      <TableCard>
        <Table>
          <TableHeader>
            <tr>
              <TableHead>Barang</TableHead>
              <TableHead align="end">Terjual</TableHead>
              <TableHead align="end">Tren</TableHead>
              <TableHead align="end">Pesanan</TableHead>
              <TableHead align="end">Pelanggan</TableHead>
            </tr>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const t = trendLabel(r.qty, r.qty_sebelumnya)
              return (
                <TableRow key={r.barang_id ?? r.kunci}>
                  <TableCell cell="primary">
                    <Link href={detailHref(r)} className="font-medium break-words hover:underline">
                      {r.nama}
                    </Link>
                  </TableCell>
                  <TableCell label="Terjual" align="end" className="font-mono">{r.qty}</TableCell>
                  <TableCell cell="action" align="end" className={`whitespace-nowrap ${trendClass(t)}`}>
                    {t}
                  </TableCell>
                  <TableCell label="Pesanan" align="end" className="font-mono">{r.jumlah_pesanan}</TableCell>
                  <TableCell label="Pelanggan" align="end" className="font-mono">{r.jumlah_pelanggan}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </TableCard>

      <Pagination page={page} totalPages={totalPages} onPageChange={goToPage} />
    </div>
  )
}
