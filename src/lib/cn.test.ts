import { describe, expect, it } from 'vitest'
import { cn } from './utils'

describe('cn with the design-system text sizes', () => {
  it.each(['caption', 'body-sm', 'body', 'heading-section', 'heading-page', 'stat', 'display'])(
    'keeps text-%s next to a text colour, and lets a later size override it',
    (size) => {
      expect(cn(`text-${size}`, 'text-danger')).toBe(`text-${size} text-danger`)
      expect(cn(`text-${size}`, 'text-sm')).toBe('text-sm')
    },
  )
})
