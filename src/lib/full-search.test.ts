import { describe, expect, it } from 'vitest'
import { FULL_SEARCH_LIMIT, containsPattern, mergeSearchResults } from './full-search'

describe('containsPattern', () => {
  it('wraps plain text and leaves filter punctuation alone', () => {
    expect(containsPattern('Budi, (Jaya)')).toBe('%Budi, (Jaya)%')
  })

  it('treats LIKE syntax as literal text', () => {
    expect(containsPattern('50%_a\\')).toBe('%50\\%\\_a\\\\%')
  })

  it('does not let * act as a match-anything wildcard', () => {
    expect(containsPattern('a*b')).toBe('%a_b%')
  })
})

describe('mergeSearchResults', () => {
  const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id)

  it('drops duplicates found through more than one column', () => {
    expect(mergeSearchResults([[{ id: 'b' }, { id: 'a' }], [{ id: 'a' }]], byId)).toEqual({
      rows: [{ id: 'a' }, { id: 'b' }],
      capped: false,
    })
  })

  it('caps the rows and says so', () => {
    const many = Array.from({ length: FULL_SEARCH_LIMIT + 1 }, (_, i) => ({ id: String(i).padStart(3, '0') }))
    const result = mergeSearchResults([many], byId)
    expect(result.rows).toHaveLength(FULL_SEARCH_LIMIT)
    expect(result.capped).toBe(true)
  })
})
