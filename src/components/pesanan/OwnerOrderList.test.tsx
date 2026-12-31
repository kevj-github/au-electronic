import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { endOfDay, parseISO, startOfDay } from 'date-fns'
import type { OrderHistory } from '@/hooks/use-order-history'
import type { StatusPesanan } from '@/lib/types'
import { OrderList, type OrderRow } from './OrderList'
import { OwnerOrderList } from './OwnerOrderList'

let history: OrderHistory
const useOrderHistory = vi.fn(() => history)
vi.mock('@/hooks/use-order-history', () => ({ useOrderHistory: () => useOrderHistory() }))
const useRealtimeRefresh = vi.fn()
vi.mock('@/hooks/use-realtime-refresh', () => ({
  useRealtimeRefresh: (...a: unknown[]) => useRealtimeRefresh(...a),
}))
vi.mock('@/app/(app)/pesanan/search-actions', () => ({ searchAllPesanan: vi.fn() }))
const lunasiPesanan = vi.fn()
vi.mock('@/app/(app)/pesanan/[id]/payment-actions', () => ({
  lunasiPesanan: (...args: unknown[]) => lunasiPesanan(...args),
}))
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push }) }))
vi.mock('./DeletePesananButton', () => ({
  DeletePesananButton: ({ pesananId, onDeleted }: { pesananId: string; onDeleted?: (id: string) => void }) => (
    <button onClick={() => onDeleted?.(pesananId)}>hapus {pesananId}</button>
  ),
}))

function row(id: string, status: StatusPesanan, created_at = '2026-08-01T00:00:00Z'): OrderRow {
  return {
    p: { id, kode_pesanan: id, status, created_at, nama_pelanggan: 'Budi', pelanggan: null, tanggal_pengiriman: null },
    view: {
      diambilCount: 0, totalItems: 1, totalPesanan: 1000, totalDibayar: 0, sisaTagihan: 1000,
      tagihan: { kind: 'sisa', amount: 1000 },
    },
  }
}
const codes = () => {
  const table = document.querySelector('table')
  return table
    ? within(table)
        .queryAllByRole('link', { name: /^Buka pesanan / })
        .map((a) => a.getAttribute('aria-label')?.match(/^Buka pesanan (\S+),/)?.[1])
    : []
}
const pick = (status: string) => userEvent.selectOptions(screen.getByLabelText('Status'), status)
const NO_MATCH = /Tidak ada pesanan yang cocok/
const LOADING = 'Memuat pesanan lama…'

const ACTIVE = [row('D1', 'diproses', '2026-08-02T00:00:00Z')]
const OLD = [row('S1', 'selesai', '2026-08-03T00:00:00Z'), row('B1', 'dibatalkan')]

function show(active = ACTIVE, props: Partial<{ totalCount: number | null }> = {}) {
  return render(<OwnerOrderList rows={active} totalCount={3} {...props} />)
}

beforeEach(() => {
  useRealtimeRefresh.mockClear()
  useOrderHistory.mockClear()
  lunasiPesanan.mockReset().mockResolvedValue({})
  push.mockClear()
  history = {
    rows: OLD, state: 'ready',
    retry: vi.fn(), remove: vi.fn(), setNeeded: vi.fn(), handleSignal: vi.fn(),
  }
})

describe('OwnerOrderList', () => {
  it('shows Diproses at once while older orders load, without any notice', () => {
    history = { ...history, rows: [], state: 'loading' }
    show()
    expect(codes()).toEqual(['D1'])
    expect(screen.queryByText(LOADING)).not.toBeInTheDocument()
  })

  it('keeps the filters when no order is being processed', async () => {
    show([])
    expect(screen.getByText('Tidak ada pesanan diproses.')).toBeInTheDocument()
    await pick('selesai')
    expect(codes()).toEqual(['S1'])
  })

  it('says there are no orders only when there are none at all', () => {
    history = { ...history, rows: [] }
    show([], { totalCount: 0 })
    expect(screen.getByText('Belum ada pesanan.')).toBeInTheDocument()
  })

  it('says it is loading instead of claiming nothing matches', async () => {
    history = { ...history, rows: [], state: 'loading' }
    show()
    await pick('selesai')
    expect(screen.getByText(LOADING)).toBeInTheDocument()
    expect(screen.queryByText(NO_MATCH)).not.toBeInTheDocument()
    await pick('semua')
    expect(codes()).toEqual(['D1'])
    expect(screen.getByText(LOADING)).toBeInTheDocument()
  })

  it('offers a retry when the load failed', async () => {
    history = { ...history, rows: [], state: 'error' }
    show()
    expect(screen.queryByRole('button', { name: 'Coba lagi' })).not.toBeInTheDocument()
    await pick('selesai')
    expect(screen.queryByText(NO_MATCH)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(history.retry).toHaveBeenCalledTimes(1)
  })

  it('merges newest first, and the Diproses copy of an order wins', async () => {
    history = { ...history, rows: [...OLD, row('D1', 'selesai', '2026-08-02T00:00:00Z')] }
    show()
    await pick('semua')
    expect(codes()).toEqual(['S1', 'D1', 'B1'])
    await pick('selesai')
    expect(codes()).toEqual(['S1'])
  })

  it('tells the history when a filter needs it', async () => {
    show()
    expect(history.setNeeded).toHaveBeenLastCalledWith(false)
    await pick('selesai')
    expect(history.setNeeded).toHaveBeenLastCalledWith(true)
    await pick('diproses')
    expect(history.setNeeded).toHaveBeenLastCalledWith(false)
  })

  it('forwards realtime events and successful deletes to the history', async () => {
    show()
    const [table, filter, options] = useRealtimeRefresh.mock.calls[0]
    expect([table, filter]).toEqual(['pesanan', undefined])
    const signal = { type: 'UPDATE', id: 'x', status: 'selesai', updatedAt: null }
    act(() => options.onSignal(signal))
    expect(history.handleSignal).toHaveBeenCalledWith(signal)

    await pick('selesai')
    await userEvent.click(screen.getByRole('button', { name: 'hapus S1' }))
    expect(history.remove).toHaveBeenCalledWith('S1')
  })

  it('omits the full-search prompt when the history is complete', async () => {
    show()
    await userEvent.type(screen.getByPlaceholderText(/Cari kode pesanan/), 'zzz')
    const button = () => screen.queryByRole('button', { name: 'Cari di semua pesanan' })
    expect(button()).not.toBeInTheDocument()
    await pick('selesai')
    expect(button()).not.toBeInTheDocument()
  })

  it('offers the full search if history fails for the chosen status', async () => {
    history = { ...history, state: 'error' }
    show()
    await userEvent.type(screen.getByPlaceholderText(/Cari kode pesanan/), 'zzz')
    const button = () => screen.queryByRole('button', { name: 'Cari di semua pesanan' })
    expect(button()).not.toBeInTheDocument()
    await pick('selesai')
    expect(button()).toBeInTheDocument()
  })
})

it('loads no history for a plain OrderList, as on the dashboard', () => {
  render(<OrderList rows={ACTIVE} isOwner />)
  expect(useOrderHistory).not.toHaveBeenCalled()
})

describe('one-click payment', () => {
  it('records a transfer for the selected order using the click date and refreshes history', async () => {
    show()
    await pick('selesai')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 31, 0, 1))
    try {
      const button = screen.getByRole('button', { name: 'Lunasi pesanan S1 via transfer' })
      expect(button).toHaveTextContent('L')
      expect(within(button.closest('td')!).getByRole('button', { name: 'hapus S1' })).toBeInTheDocument()
      await userEvent.click(button)
      expect(lunasiPesanan).toHaveBeenCalledExactlyOnceWith('S1', '2026-12-31')
      expect(history.handleSignal).toHaveBeenCalledWith({ type: 'UPDATE', id: 'S1', status: 'selesai', updatedAt: null })
      expect(push).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows an error in the dashboard list and allows a retry', async () => {
    lunasiPesanan.mockRejectedValueOnce(new Error('network'))
    render(<OrderList rows={OLD} isOwner initialStatus="semua" />)
    const button = screen.getByRole('button', { name: 'Lunasi pesanan S1 via transfer' })
    await userEvent.click(button)
    expect(screen.getByRole('alert')).toHaveTextContent('Gagal melunasi pesanan.')
    await userEvent.click(button)
    expect(lunasiPesanan).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('omits the shortcut for helpers and for orders with no outstanding balance', () => {
    const paid = { ...ACTIVE[0], view: { ...ACTIVE[0].view, tagihan: { kind: 'lunas' as const } } }
    const { rerender } = render(<OrderList rows={ACTIVE} isOwner={false} />)
    expect(screen.queryByRole('button', { name: /Lunasi pesanan/ })).not.toBeInTheDocument()
    rerender(<OrderList rows={[paid]} isOwner />)
    expect(screen.getByText('Lunas')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Lunasi pesanan/ })).not.toBeInTheDocument()
  })
})

describe('OwnerOrderList with a date range', () => {
  const AUG = row('AUG', 'selesai', '2026-08-10T10:00:00Z')
  const fetchMock = vi.fn()
  const reply = (rows: OrderRow[], capped = false) =>
    ({ ok: true, redirected: false, json: async () => ({ rows, capped }) }) as Response
  const setDate = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  const setAugust = () => {
    setDate('Dari tanggal', '2026-08-01')
    setDate('Sampai tanggal', '2026-08-31')
  }

  beforeEach(() => {
    // The date query can supply rows the history load has yet to bring in.
    history = { ...history, rows: [row('DEC', 'selesai', '2026-12-10T10:00:00Z')] }
    fetchMock.mockReset().mockResolvedValue(reply([AUG]))
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('finds an order that is missing from the current history', async () => {
    show()
    await pick('selesai')
    expect(fetchMock).not.toHaveBeenCalled()
    setAugust()
    expect(screen.queryByText(NO_MATCH)).not.toBeInTheDocument()
    await waitFor(() => expect(codes()).toEqual(['AUG']))
    // Both edits within the delay make one request, in whole local days.
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const params = new URL(fetchMock.mock.calls[0][0], 'http://x').searchParams
    expect(Object.fromEntries(params)).toEqual({
      status: 'selesai',
      dari: startOfDay(parseISO('2026-08-01')).toISOString(),
      sampai: endOfDay(parseISO('2026-08-31')).toISOString(),
    })
    await userEvent.click(screen.getByRole('button', { name: 'Reset tanggal' }))
    expect(codes()).toEqual(['DEC'])
  })

  it('never shows a reply for a range that has since changed', async () => {
    let finish: (r: Response) => void = () => {}
    fetchMock.mockReturnValueOnce(new Promise((r) => { finish = r }))
    show()
    await pick('semua')
    setAugust()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const newer = row('AUG2', 'selesai', '2026-08-20T10:00:00Z')
    fetchMock.mockResolvedValue(reply([newer]))
    setDate('Dari tanggal', '2026-08-05')
    await waitFor(() => expect(codes()).toEqual(['AUG2']))
    await act(async () => finish(reply([AUG])))
    expect(codes()).toEqual(['AUG2'])
  })

  it('offers a retry when the load fails', async () => {
    fetchMock.mockRejectedValueOnce(new Error('network'))
    show()
    await pick('selesai')
    setAugust()
    await userEvent.click(await screen.findByRole('button', { name: 'Coba lagi' }))
    await waitFor(() => expect(codes()).toEqual(['AUG']))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says how to reach older orders when the range is cut off', async () => {
    fetchMock.mockResolvedValue(reply([AUG], true))
    show()
    await pick('semua')
    setAugust()
    expect(await screen.findByText(/Persempit tanggal/)).toBeInTheDocument()
  })

  it('drops a deleted order at once and reloads when the page refreshes', async () => {
    const { rerender } = show()
    await pick('selesai')
    setAugust()
    await waitFor(() => expect(codes()).toEqual(['AUG']))
    fetchMock.mockResolvedValue(reply([]))
    await userEvent.click(screen.getByRole('button', { name: 'hapus AUG' }))
    expect(codes()).toEqual([])
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    fetchMock.mockResolvedValue(reply([AUG]))
    rerender(<OwnerOrderList rows={[...ACTIVE]} totalCount={3} />)
    await waitFor(() => expect(codes()).toEqual(['AUG']))
  })

  it('leaves the dashboard list filtering its own rows', async () => {
    render(<OrderList rows={ACTIVE} isOwner />)
    setAugust()
    await new Promise((r) => setTimeout(r, 350))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(codes()).toEqual(['D1'])
  })
})
