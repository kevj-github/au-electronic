import { describe, it, expect } from 'vitest'
import { currentJakartaMonth, jakartaPeriodBounds, parseDateParam, resolvePeriod, parsePage, readSearchParam, MAX_PAGE } from './period'

describe('parseDateParam', () => {
  it('accepts real dates', () => expect(parseDateParam('2026-02-28')).toBe('2026-02-28'))
  it.each(['', undefined, 'garbage', '2026-02-31', '2026-2-3', '0000-01-01', '2026-13-01', '2026-12-01T00:00'])(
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

describe('readSearchParam', () => {
  it('uses the first value for a repeated query parameter', () => {
    expect(readSearchParam(['kabel', 'resistor'])).toBe('kabel')
    expect(readSearchParam('kabel')).toBe('kabel')
    expect(readSearchParam(undefined)).toBeUndefined()
  })
})

describe('Jakarta sales dates', () => {
  it('switches to the new month at midnight in Jakarta', () => {
    expect(currentJakartaMonth(new Date('2024-01-31T16:59:59Z'))).toEqual({
      from: '2024-01-01',
      to: '2024-01-31',
    })
    expect(currentJakartaMonth(new Date('2024-01-31T17:00:00Z'))).toEqual({
      from: '2024-02-01',
      to: '2024-02-29',
    })
  })

  it('sends the first and last PostgreSQL instants of the chosen days', () => {
    expect(jakartaPeriodBounds('2026-12-01', '2026-12-07')).toEqual({
      p_from: '2026-12-01T00:00:00+07:00',
      p_to: '2026-12-07T23:59:59.999999+07:00',
    })
  })
})
