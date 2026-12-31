import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { OrderList } from '@/components/pesanan/OrderList'
import { OwnerOrderList } from '@/components/pesanan/OwnerOrderList'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/request-cache'
import PesananPage from './page'

vi.mock('@/components/pesanan/OrderList', () => ({ OrderList: vi.fn(() => null) }))
vi.mock('@/components/pesanan/OwnerOrderList', () => ({ OwnerOrderList: vi.fn(() => null) }))
vi.mock('@/components/realtime/RealtimeRefresh', () => ({ RealtimeRefresh: () => null }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/supabase/request-cache', () => ({
  getCurrentUser: vi.fn(),
  getPesananLocked: async () => false,
}))

function order(id: string, created_at: string) {
  return {
    id, created_at, kode_pesanan: id, status: 'diproses', nama_pelanggan: 'Budi',
    items: [], tanggal_pengiriman: null,
  }
}

describe('PesananPage', () => {
  it.each(['owner', 'helper'] as const)('loads every Diproses page for a %s before rendering', async (role) => {
    const firstPage = Array.from({ length: 500 }, (_, i) =>
      order(String(501 - i), '2026-12-01T00:00:00Z'),
    )
    const newest = order('1', '2026-12-02T00:00:00Z')
    const returns = vi.fn()
      .mockResolvedValueOnce({ data: firstPage, error: null })
      .mockResolvedValueOnce({ data: [newest], error: null })
    const query = { eq: vi.fn(), lt: vi.fn(), order: vi.fn(), limit: vi.fn(), returns }
    for (const method of [query.eq, query.lt, query.order, query.limit]) method.mockReturnValue(query)
    const select = vi.fn((columns: string) => columns === 'id' ? { count: 1200 } : query)
    vi.mocked(getCurrentUser).mockResolvedValue({ id: 'user', role, nama: 'Budi', email: 'budi@example.test' })
    vi.mocked(createClient).mockResolvedValue(
      { from: () => ({ select }) } as unknown as Awaited<ReturnType<typeof createClient>>,
    )
    const list = vi.mocked(role === 'owner' ? OwnerOrderList : OrderList)
    list.mockClear()

    render(await PesananPage())

    expect(query.eq.mock.calls).toEqual([['status', 'diproses'], ['status', 'diproses']])
    expect(query.lt.mock.calls).toEqual([['id', '2']])
    expect(returns).toHaveBeenCalledTimes(2)
    const [props] = list.mock.calls[0]
    expect(props.rows).toHaveLength(501)
    expect(props.rows[0].p.id).toBe(newest.id)
  })
})
