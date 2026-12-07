import { describe, it, expect } from 'vitest'
import { parseDateParam, resolvePeriod, parsePage, MAX_PAGE } from './period'

describe('parseDateParam', () => {
  it('accepts real dates', () => expect(parseDateParam('2026-02-28')).toBe('2026-02-28'))
  it.each(['', undefined, 'garbage', '2026-02-31', '2026-2-3', '2026-13-01', '2026-12-01T00:00'])(
    'rejects %s',
    (v) => expect(parseDateParam(v)).toBeNull(),
  )
})

describe('resolvePeriod', () => {
  it('falls back to defaults for invalid or empty values', () => {
    expect(resolvePeriod('', 'x', '2026-12-01', '2026-12-31')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })
  it('swaps when from is after to', () => {
    expect(resolvePeriod('2026-12-20', '2026-12-05', 'a', 'b')).toEqual({ from: '2026-12-05', to: '2026-12-20' })
  })
})

describe('parsePage', () => {
  it('defaults to 1 for junk and clamps huge values', () => {
    expect(parsePage(undefined)).toBe(1)
    expect(parsePage('abc')).toBe(1)
    expect(parsePage('-3')).toBe(1)
    expect(parsePage('99999999999')).toBe(MAX_PAGE)
    expect(parsePage('7')).toBe(7)
  })
})
