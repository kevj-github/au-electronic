'use client'

import { useMemo, useState } from 'react'
import { parseISO, startOfDay, endOfDay } from 'date-fns'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Pagination } from '@/components/ui/pagination'
import { EmptyState } from '@/components/ui/empty-state'
import { FilterBar } from '@/components/ui/filter-bar'
import {
  Table,
  TableBody,
  TableCard,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { OrderTableRow } from './OrderListRow'
import { useSearchable } from '@/hooks/use-searchable'
import { usePagedList } from '@/hooks/use-paged-list'
import { useFullSearch } from '@/hooks/use-full-search'
import { FullSearchPrompt } from '@/components/ui/full-search-prompt'
import { searchAllPesanan } from '@/app/(app)/pesanan/search-actions'
import type { StatusPesanan } from '@/lib/types'
// Types only — erased at compile time, so importing them from the server-safe
// module does not drag it into the client bundle. The functions that live there
// must NOT be imported here: they are called during server render, which is
// exactly why they no longer sit in this `'use client'` file.
import type { OrderRow } from './order-row'

// Re-exported so existing importers keep working. Type-only, so this stays a
// compile-time alias and creates no runtime edge back into the client module.
export type {
  PesananWithRelations,
  PesananListItem,
  OrderRow,
  OrderRowView,
  TagihanState,
} from './order-row'

interface OrderListProps {
  rows: OrderRow[]
  isOwner: boolean
  /**
   * `rows` is only the newest part of all orders, so offer a full search. Leave
   * unset for a list that is a subset by design (the dashboard's unpaid orders).
   */
  truncated?: boolean
}

const statusOptions: Array<{ value: StatusPesanan | 'semua'; label: string }> =
  [
    { value: 'diproses', label: 'Diproses' },
    { value: 'selesai', label: 'Selesai' },
    { value: 'dibatalkan', label: 'Dibatalkan' },
    { value: 'semua', label: 'Semua' },
  ]

const PAGE_SIZE = 10

export function OrderList({ rows, isOwner, truncated = false }: OrderListProps) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<StatusPesanan | 'semua'>(
    isOwner ? 'diproses' : 'semua',
  )
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  /**
   * Search text, lowercased once per order rather than once per order *per
   * keystroke*. Joined with NUL, which cannot appear in a typed query, so a
   * match can never span the boundary. That keeps the original 'kode matches
   * OR nama matches' semantics rather than quietly widening them.
   */
  const searchable = useSearchable(
    rows,
    (row) =>
      `${row.p.kode_pesanan}\u0000${row.p.pelanggan?.nama ?? row.p.nama_pelanggan ?? ''}`,
  )

  // Parsed once per order rather than once per order per keystroke.
  const createdAtByRow = useMemo(
    () =>
      new Map(
        rows.map((row) => [row.p.id, parseISO(row.p.created_at).getTime()]),
      ),
    [rows],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    // Hoisted out of the row loop: these depend only on the filter inputs, but
    // sat inside the predicate, so each keystroke re-parsed the same two dates
    // once per order — 1000 extra parses on a full 500-order list.
    const fromMs = dateFrom ? startOfDay(parseISO(dateFrom)).getTime() : null
    const toMs = dateTo ? endOfDay(parseISO(dateTo)).getTime() : null

    return searchable
      .filter(({ item: row, haystack }) => {
        const { p } = row
        if (status !== 'semua' && p.status !== status) return false
        const createdAt = createdAtByRow.get(p.id)!
        if (fromMs !== null && createdAt < fromMs) return false
        if (toMs !== null && createdAt > toMs) return false
        // The NUL separator keeps a match from spanning kode and nama.
        return !q || haystack.includes(q)
      })
      .map(({ item }) => item)
  }, [searchable, createdAtByRow, query, status, dateFrom, dateTo])

  const filterKey = JSON.stringify([query, status, dateFrom, dateTo])
  const fullSearch = useFullSearch<OrderRow>(filterKey, rows, () =>
    searchAllPesanan({
      query,
      status,
      createdFrom: dateFrom ? startOfDay(parseISO(dateFrom)).toISOString() : null,
      createdTo: dateTo ? endOfDay(parseISO(dateTo)).toISOString() : null,
    }),
  )
  const results = fullSearch.rows ?? filtered

  // The row views are already derived (server-side, in `toOrderRows`), so
  // pagination is just the page slice.
  const { totalPages, pageRows, page, setPage } = usePagedList(
    results,
    PAGE_SIZE,
    `${filterKey}:${fullSearch.rows ? 'all' : 'loaded'}`,
  )

  if (rows.length === 0) {
    return <EmptyState message="Belum ada pesanan." />
  }

  return (
    <div className="flex flex-col gap-4">
      {isOwner && (
        <section aria-label="Filter pesanan" className="flex flex-col gap-3">
          <FilterBar
            searchValue={query}
            onSearchChange={setQuery}
            searchPlaceholder="Cari kode pesanan atau nama pelanggan…"
            selectValue={status}
            onSelectChange={setStatus}
            selectOptions={statusOptions}
            selectLabel="Status"
          />
          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <span className="text-caption text-muted-foreground">Tanggal:</span>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="sm:w-auto"
              aria-label="Dari tanggal"
            />
            <span aria-hidden="true" className="text-muted-foreground max-sm:hidden">
              —
            </span>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="sm:w-auto"
              aria-label="Sampai tanggal"
            />
            {(dateFrom || dateTo) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDateFrom('')
                  setDateTo('')
                }}
                className="justify-self-start"
              >
                Reset tanggal
              </Button>
            )}
          </div>
        </section>
      )}

      {truncated && isOwner && query.trim() !== '' && (
        <FullSearchPrompt noun="pesanan" loadedCount={rows.length} search={fullSearch} />
      )}

      {results.length === 0 ? (
        <EmptyState message="Tidak ada pesanan yang cocok. Coba kata kunci lain atau ubah filter." />
      ) : (
        <>
          {/* One table for every width — it restacks into cards on tablet/phone. */}
          <TableCard>
            <Table>
              <TableHeader>
                <TableRow hover={false}>
                  <TableHead>Pelanggan</TableHead>
                  <TableHead>Tgl. Pesanan</TableHead>
                  {isOwner && <TableHead>Tgl. Pengiriman</TableHead>}
                  {isOwner ? (
                    <>
                      <TableHead align="end">Total</TableHead>
                      <TableHead align="end">Sisa</TableHead>
                    </>
                  ) : (
                    <TableHead align="end">Diambil</TableHead>
                  )}
                  <TableHead>Status</TableHead>
                  {isOwner && (
                    <TableHead align="end" className="w-field-narrow">
                      <span className="sr-only">Aksi</span>
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((row) => (
                  <OrderTableRow key={row.p.id} row={row} isOwner={isOwner} />
                ))}
              </TableBody>
            </Table>
          </TableCard>

          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  )
}
