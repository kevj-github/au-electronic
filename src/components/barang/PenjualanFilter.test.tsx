import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PenjualanFilter } from './PenjualanFilter'

const { push } = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

const props = {
  from: '2026-12-01',
  to: '2026-12-31',
  defaultFrom: '2026-12-01',
  defaultTo: '2026-12-31',
  search: 'kabel',
}

describe('PenjualanFilter', () => {
  beforeEach(() => {
    push.mockReset()
  })

  it('updates the inputs when navigation changes the active filters', () => {
    const { rerender } = render(<PenjualanFilter {...props} />)
    rerender(<PenjualanFilter {...props} from="2026-12-02" to="2026-12-20" search="resistor" />)

    expect(screen.getByLabelText('Dari tanggal')).toHaveValue('2026-12-02')
    expect(screen.getByLabelText('Sampai tanggal')).toHaveValue('2026-12-20')
    expect(screen.getByRole('searchbox')).toHaveValue('resistor')
  })

  it('restores a cleared date to the default and leaves draft search text unsubmitted', () => {
    render(<PenjualanFilter {...props} />)
    const from = screen.getByLabelText('Dari tanggal')
    const search = screen.getByRole('searchbox')

    fireEvent.change(search, { target: { value: 'resistor' } })
    fireEvent.change(from, { target: { value: '' } })
    fireEvent.blur(from)

    expect(from).toHaveValue(props.defaultFrom)
    expect(search).toHaveValue('resistor')
    expect(push).toHaveBeenCalledWith('/dashboard/barang?to=2026-12-31&q=kabel')
  })
})
