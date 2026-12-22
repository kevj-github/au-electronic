import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { endOfDay, parseISO, startOfDay } from 'date-fns'
import { OrderList, type OrderRow } from './OrderList'

const searchAllPesanan = vi.fn()
vi.mock('@/app/(app)/pesanan/search-actions', () => ({
  searchAllPesanan: (...a: unknown[]) => searchAllPesanan(...a),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('./DeletePesananButton', () => ({ DeletePesananButton: () => null }))

function row(id: string, nama: string): OrderRow {
  return {
    p: {
      id, kode_pesanan: id, status: 'diproses', created_at: '2026-08-01T00:00:00.000Z',
      nama_pelanggan: nama, pelanggan: null, tanggal_pengiriman: null,
    },
    view: {
      diambilCount: 0, totalItems: 1, totalPesanan: 1000, totalDibayar: 0, sisaTagihan: 1000,
      tagihan: { kind: 'sisa', amount: 1000 },
    },
  }
}

const loaded = [row('NEW', 'Budi')]
const codes = () => {
  const table = document.querySelector('table')
  // The kode is in each row link's accessible name; its visible text is the customer.
  return table
    ? within(table)
        .queryAllByRole('link', { name: /^Buka pesanan / })
        .map((a) => a.getAttribute('aria-label')?.match(/^Buka pesanan (\S+),/)?.[1])
    : []
}
const type = (text: string) =>
  userEvent.type(screen.getByPlaceholderText(/Cari kode pesanan/), text)
const button = () => screen.getByRole('button', { name: 'Cari di semua pesanan' })

beforeEach(() => {
  searchAllPesanan.mockReset()
})

describe('OrderList full search', () => {
  it('is offered only for a truncated list with a typed query', async () => {
    const { rerender } = render(<OrderList rows={loaded} isOwner truncated />)
    expect(screen.queryByRole('button', { name: /Cari di semua/ })).not.toBeInTheDocument()
    await type('budi')
    expect(button()).toBeInTheDocument()
    rerender(<OrderList rows={loaded} isOwner />)
    expect(screen.queryByRole('button', { name: /Cari di semua/ })).not.toBeInTheDocument()
  })

  it('is offered even when loaded orders match, and then shows the older ones too', async () => {
    searchAllPesanan.mockResolvedValue({ rows: [row('NEW', 'Budi'), row('OLD', 'Budi')], capped: false })
    render(<OrderList rows={loaded} isOwner truncated />)
    await type('budi')
    expect(codes()).toEqual(['NEW'])
    await userEvent.click(button())
    await waitFor(() => expect(codes()).toEqual(['NEW', 'OLD']))
  })

  it('sends the date range to the server as whole local days', async () => {
    searchAllPesanan.mockResolvedValue({ rows: [] })
    render(<OrderList rows={loaded} isOwner truncated />)
    await type('budi')
    fireEvent.change(screen.getByLabelText('Dari tanggal'), { target: { value: '2026-01-02' } })
    fireEvent.change(screen.getByLabelText('Sampai tanggal'), { target: { value: '2026-01-03' } })
    await userEvent.click(button())
    expect(searchAllPesanan).toHaveBeenCalledWith({
      query: 'budi',
      status: 'diproses',
      createdFrom: startOfDay(parseISO('2026-01-02')).toISOString(),
      createdTo: endOfDay(parseISO('2026-01-03')).toISOString(),
    })
  })

  it('ignores a response for a query that has since changed', async () => {
    let finish: (v: unknown) => void = () => {}
    searchAllPesanan.mockReturnValue(new Promise((r) => { finish = r }))
    render(<OrderList rows={loaded} isOwner truncated />)
    await type('bud')
    await userEvent.click(button())
    await type('i')
    await act(async () => finish({ rows: [row('STALE', 'Bud')] }))
    expect(codes()).toEqual(['NEW'])
    expect(button()).toBeEnabled()
  })

  it('searches again when the server sends new rows, so a deleted order disappears', async () => {
    searchAllPesanan.mockResolvedValueOnce({ rows: [row('OLD', 'Budi')] })
    const { rerender } = render(<OrderList rows={loaded} isOwner truncated />)
    await type('budi')
    await userEvent.click(button())
    await waitFor(() => expect(codes()).toEqual(['OLD']))
    searchAllPesanan.mockResolvedValueOnce({ rows: [] })
    rerender(<OrderList rows={[...loaded]} isOwner truncated />)
    await waitFor(() => expect(codes()).toEqual([]))
    expect(searchAllPesanan).toHaveBeenCalledTimes(2)
  })

  it('shows an error and allows a retry when the request fails', async () => {
    searchAllPesanan.mockRejectedValue(new Error('network'))
    render(<OrderList rows={loaded} isOwner truncated />)
    await type('budi')
    await userEvent.click(button())
    expect(await screen.findByText('Pencarian gagal. Silakan coba lagi.')).toBeInTheDocument()
    expect(button()).toBeEnabled()
  })

  it('says when there are more matches than it shows', async () => {
    searchAllPesanan.mockResolvedValue({ rows: [row('OLD', 'Budi')], capped: true })
    render(<OrderList rows={loaded} isOwner truncated />)
    await type('budi')
    await userEvent.click(button())
    expect(await screen.findByText(/Menampilkan 50 hasil pertama/)).toBeInTheDocument()
  })
})
