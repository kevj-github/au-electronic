import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import postcss, { type Rule } from 'postcss'

/**
 * On wide screens the order header's right column is `auto`, sized to its
 * content's one-line width. An error line under the action buttons would count
 * toward that and squeeze the order code to one character per line. jsdom has
 * no layout, so this pins the containment that keeps it out of the sizing.
 */
describe('order head action errors', () => {
  it('keeps error lines out of the column width calculation', () => {
    const css = postcss.parse(readFileSync('src/app/globals.css', 'utf8'))
    const contained: string[] = []
    css.walkDecls('contain', (decl) => {
      if (decl.value === 'inline-size') contained.push((decl.parent as Rule).selector)
    })

    expect(contained).toContain('.order-head > [data-area="actions"] > :not(button)')
  })
})
