import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PenjualanBarangList, trendLabel, type PenjualanRow } from './PenjualanBarangList'

const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams('from=2026-12-01&to=2026-12-31&q=kabel'),
}))

const row = (over: Partial<PenjualanRow> = {}): PenjualanRow => ({
  barang_id: 'b1',
  kunci: null,
  nama: 'Kabel HDMI',
  qty: 12,
  qty_sebelumnya: 10,
  jumlah_pesanan: 4,
  jumlah_pelanggan: 3,
  ...over,
})

describe('trendLabel', () => {
  it('shows baru when the previous period was 0', () => {
    expect(trendLabel(5, 0)).toBe('baru')
  })
  it('shows an up arrow with percent', () => {
    expect(trendLabel(12, 10)).toBe('▲ 20%')
  })
  it('shows a down arrow with percent', () => {
    expect(trendLabel(8, 10)).toBe('▼ 20%')
  })
  it('shows a 100% drop when sales stopped', () => {
    expect(trendLabel(0, 6)).toBe('▼ 100%')
  })
  it('shows a dash when both are 0', () => {
    expect(trendLabel(0, 0)).toBe('–')
  })
  it('shows a dash when unchanged', () => {
    expect(trendLabel(10, 10)).toBe('–')
  })
})

describe('PenjualanBarangList', () => {
  const rows = [
    row(),
    row({ barang_id: null, kunci: 'solo & co', nama: 'Solo Co', qty: 5, qty_sebelumnya: 0 }),
  ]

  it('renders both the mobile card list and the desktop table', () => {
    const { container } = render(<PenjualanBarangList rows={rows} page={1} totalPages={1} />)
    expect(container.querySelector('.sm\\:hidden')).toBeTruthy()
    expect(container.querySelector('table')).toBeTruthy()
    expect(screen.getAllByText('Kabel HDMI')).toHaveLength(2)
    expect(screen.getAllByText('baru')).toHaveLength(2)
    expect(screen.getAllByText('▲ 20%')).toHaveLength(2)
  })

  it('links grouped rows by barang id and ungrouped rows by encoded key', () => {
    render(<PenjualanBarangList rows={rows} page={1} totalPages={1} />)
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toContain('/dashboard/barang/detail?barang=b1')
    expect(hrefs).toContain(`/dashboard/barang/detail?kunci=${encodeURIComponent('solo & co')}`)
  })

  it('shows an empty message with no rows', () => {
    render(<PenjualanBarangList rows={[]} page={1} totalPages={1} />)
    expect(screen.getByText(/Tidak ada penjualan/)).toBeTruthy()
  })

  it('pagination pushes the page while keeping the other params', async () => {
    push.mockReset()
    const user = userEvent.setup()
    render(<PenjualanBarangList rows={rows} page={1} totalPages={3} />)
    await user.click(screen.getByRole('button', { name: /Selanjutnya/ }))
    expect(push).toHaveBeenCalledWith('/dashboard/barang?from=2026-12-01&to=2026-12-31&q=kabel&page=2')
  })
})
