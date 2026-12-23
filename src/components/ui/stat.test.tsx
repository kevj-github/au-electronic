import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Stat } from './stat'

describe('Stat', () => {
  it('gives every tone the same value size', () => {
    const sizes = (['default', 'link', 'danger', 'success'] as const).map((tone) => {
      const { getByText } = render(<Stat label="L" value={`v-${tone}`} tone={tone} />)
      return getByText(`v-${tone}`).className.split(' ').filter((c) => c.startsWith('text-[length:'))
    })

    expect(sizes[0]).toHaveLength(1)
    for (const size of sizes) expect(size).toEqual(sizes[0])
  })
})
