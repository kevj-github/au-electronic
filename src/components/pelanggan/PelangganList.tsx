'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/ui/pagination'
import { EmptyState } from '@/components/ui/empty-state'
import { FilterBar } from '@/components/ui/filter-bar'
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DeletePelangganButton } from './DeletePelangganButton'
import { useSearchable } from '@/hooks/use-searchable'
import { usePagedList } from '@/hooks/use-paged-list'
import { useFullSearch } from '@/hooks/use-full-search'
import { FullSearchPrompt } from '@/components/ui/full-search-prompt'
import { searchAllPelanggan } from '@/app/(app)/pelanggan/search-actions'
import type { Pelanggan, TipePelanggan } from '@/lib/types'

interface PelangganListProps {
  pelangganList: Pelanggan[]
  /** `pelangganList` is only part of all customers, so offer a full search. */
  truncated?: boolean
}

const PAGE_SIZE = 10

const tipeOptions: Array<{ value: TipePelanggan | 'semua'; label: string }> = [
  { value: 'semua', label: 'Semua tipe' },
  { value: 'retail', label: 'Retail' },
  { value: 'grosir', label: 'Grosir' },
]

export function PelangganList({ pelangganList, truncated = false }: PelangganListProps) {
  const [query, setQuery] = useState('')
  const [tipe, setTipe] = useState<TipePelanggan | 'semua'>('semua')

  // NUL separators keep a query from matching across the
  // nama/telepon/alamat boundaries.
  const searchable = useSearchable(
    pelangganList,
    (p) => `${p.nama}\u0000${p.telepon ?? ''}\u0000${p.alamat ?? ''}`,
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return searchable
      .filter(({ item: p, haystack }) => {
        if (tipe !== 'semua' && p.tipe !== tipe) return false
        return !q || haystack.includes(q)
      })
      .map(({ item }) => item)
  }, [searchable, query, tipe])

  const filterKey = JSON.stringify([query, tipe])
  const fullSearch = useFullSearch<Pelanggan>(filterKey, pelangganList, () =>
    searchAllPelanggan(query, tipe),
  )
  const results = fullSearch.rows ?? filtered

  const {
    totalPages,
    pageRows: paged,
    page,
    setPage,
  } = usePagedList(results, PAGE_SIZE, `${filterKey}:${fullSearch.rows ? 'all' : 'loaded'}`)

  if (pelangganList.length === 0) {
    return (
      <EmptyState message="Belum ada pelanggan." />
    )
  }

  return (
    <div className="space-y-3">
      <FilterBar
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="Cari nama, telepon, atau alamat..."
        selectValue={tipe}
        onSelectChange={setTipe}
        selectOptions={tipeOptions}
      />

      {truncated && query.trim() !== '' && (
        <FullSearchPrompt noun="pelanggan" loadedCount={pelangganList.length} search={fullSearch} />
      )}

      {results.length === 0 ? (
        <EmptyState message="Tidak ada pelanggan yang cocok. Coba kata kunci lain atau ubah filter." />
      ) : (
        <>
          <TableCard>
            <Table>
              <TableHeader>
                <tr>
                  <TableHead>Nama</TableHead>
                  <TableHead>Telepon</TableHead>
                  <TableHead>Tipe</TableHead>
                  <TableHead align="end"><span className="sr-only">Aksi</span></TableHead>
                </tr>
              </TableHeader>
              <TableBody>
                {paged.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell cell="primary" className="font-medium">{p.nama}</TableCell>
                    <TableCell label="Telepon" className="text-muted-foreground">
                      {p.telepon ?? '—'}
                    </TableCell>
                    <TableCell label="Tipe">
                      <Badge variant={p.tipe === 'grosir' ? 'default' : 'neutral'}>
                        {p.tipe === 'grosir' ? 'Grosir' : 'Retail'}
                      </Badge>
                    </TableCell>
                    <TableCell cell="action" align="end">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          nativeButton={false}
                          render={<Link href={`/pelanggan/${p.id}`} />}
                        >
                          Edit
                        </Button>
                        <DeletePelangganButton pelangganId={p.id} />
                      </div>
                    </TableCell>
                  </TableRow>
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
