import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import postcss, { type Rule } from 'postcss'

/**
 * In the mobile card layout, one rule resets every cell to a full-width line
 * and the `[data-cell=…]` rules then place the title, checkbox and actions.
 * Those only win if the reset stays at its low `.data-table td` specificity.
 * Adding a stronger selector to it (it once carried
 * `.data-table tbody tr:last-child td`) stacks the last row's actions on top of
 * its title. jsdom has no layout, so this pins the selector itself.
 */
describe('data-table mobile card layout', () => {
  it('resets cells with a selector the placement rules can override', () => {
    const css = postcss.parse(readFileSync('src/app/globals.css', 'utf8'))
    const resets: string[] = []
    css.walkDecls('grid-column', (decl) => {
      const rule = decl.parent as Rule
      if (decl.value === '1 / -1' && rule.selector.includes('.data-table')) {
        resets.push(rule.selector)
      }
    })

    expect(resets).toEqual(['.data-table td'])
  })

  // Cells carry desktop column widths (`w-col-price`, …). Tailwind utilities
  // sit in a later layer than this stylesheet's components, so without
  // `!important` they squeeze the card's rows and clip prices and names.
  it('drops desktop column widths in the card', () => {
    const css = postcss.parse(readFileSync('src/app/globals.css', 'utf8'))
    const widths: boolean[] = []
    css.walkRules('.data-table td', (rule) => {
      rule.walkDecls('width', (decl) => {
        if (decl.value === 'auto') widths.push(Boolean(decl.important))
      })
    })

    expect(widths).toEqual([true])
  })
})
