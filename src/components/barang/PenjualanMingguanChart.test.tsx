import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PenjualanMingguanChart } from './PenjualanMingguanChart'

vi.mock('recharts', async (importOriginal) => {
  const recharts = await importOriginal<typeof import('recharts')>()
  return {
    ...recharts,
    ResponsiveContainer: ({ children }: React.PropsWithChildren) =>
      <recharts.ResponsiveContainer width={375} height={200}>{children}</recharts.ResponsiveContainer>,
  }
})

describe('PenjualanMingguanChart', () => {
  it('renders each week as a bar, including a zero-sales week', () => {
    const { container } = render(<PenjualanMingguanChart mingguan={[
      { minggu: '2026-11-16', qty: 6 },
      { minggu: '2026-11-23', qty: 0 },
      { minggu: '2026-11-30', qty: 4 },
    ]} />)

    expect(container.querySelectorAll('.recharts-bar-rectangle')).toHaveLength(3)
  })

  it('shows the empty state when there is no sales history', () => {
    render(<PenjualanMingguanChart mingguan={[]} />)
    expect(screen.getByText('Belum ada riwayat penjualan.')).toBeInTheDocument()
  })
})
