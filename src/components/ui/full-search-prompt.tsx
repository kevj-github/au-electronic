import { Button } from '@/components/ui/button'
import { FULL_SEARCH_LIMIT } from '@/lib/full-search'

interface FullSearchPromptProps {
  /** What is being searched, e.g. "pesanan". */
  noun: string
  /** How many rows the normal search covers. */
  loadedCount: number
  search: {
    rows: unknown[] | null
    capped: boolean
    loading: boolean
    error: string | null
    run: () => void
  }
}

/** Says what the current search covers, and offers to widen it to every row. */
export function FullSearchPrompt({ noun, loadedCount, search }: FullSearchPromptProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
      {search.rows ? (
        <span>
          {search.capped
            ? `Menampilkan ${FULL_SEARCH_LIMIT} hasil pertama dari semua ${noun}. Persempit pencarian untuk hasil lain.`
            : `Menampilkan hasil dari semua ${noun}.`}
        </span>
      ) : (
        <>
          <span>
            Pencarian ini hanya mencakup {loadedCount} {noun} yang dimuat.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={search.run} disabled={search.loading}>
            {search.loading ? 'Mencari...' : `Cari di semua ${noun}`}
          </Button>
        </>
      )}
      {search.error && <span className="text-red-500">{search.error}</span>}
    </div>
  )
}
