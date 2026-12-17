/** Most rows a full-table search returns. One extra is fetched to detect more. */
export const FULL_SEARCH_LIMIT = 50

/**
 * Turn typed text into a literal "contains" pattern for `.ilike()`. `%`, `_`
 * and `\` are LIKE syntax. `*` is rewritten to `%` by PostgREST itself and has
 * no escape there, so it becomes `_` (exactly one character) instead.
 */
export function containsPattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, '\\$&').replace(/\*/g, '_')}%`
}

/**
 * Combine one result set per searched column: dedupe by id, sort, and cap.
 * Each set must be ordered by the same rule and fetched with
 * `FULL_SEARCH_LIMIT + 1`, so the combined top rows are correct and `capped`
 * says whether any were left out.
 */
export function mergeSearchResults<T extends { id: string }>(
  sets: T[][],
  compare: (a: T, b: T) => number,
): { rows: T[]; capped: boolean } {
  const unique = [...new Map(sets.flat().map((row) => [row.id, row])).values()].sort(compare)
  return {
    rows: unique.slice(0, FULL_SEARCH_LIMIT),
    capped: unique.length > FULL_SEARCH_LIMIT,
  }
}
