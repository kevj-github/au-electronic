import { beforeEach, describe, expect, it, vi } from 'vitest'

type Call = [method: string, ...args: unknown[]]
const requireOwner = vi.fn()
const from = vi.fn()
let queries: Call[][] = []
let respond: (calls: Call[]) => { data: unknown[] | null; error: unknown }

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ from }) }))
vi.mock('@/lib/supabase/require-owner', () => ({ requireOwner: () => requireOwner() }))

import { searchAllPesanan } from './search-actions'

function order(id: string, created_at: string) {
  return {
    id, kode_pesanan: id, status: 'selesai', created_at, nama_pelanggan: null,
    pelanggan: { nama: 'Budi', alamat: null }, tanggal_pengiriman: null, items: [], pembayaran: [],
  }
}
const input = { query: 'budi', status: 'semua' as const, createdFrom: null, createdTo: null }
const column = (calls: Call[]) => calls.find(([m]) => m === 'ilike')?.[1]

beforeEach(() => {
  queries = []
  respond = () => ({ data: [], error: null })
  requireOwner.mockReset().mockResolvedValue(null)
  from.mockReset().mockImplementation(() => {
    const calls: Call[] = []
    queries.push(calls)
    const builder: Record<string, unknown> = {
      then: (ok: (v: unknown) => unknown) => Promise.resolve(respond(calls)).then(ok),
    }
    for (const m of ['select', 'ilike', 'eq', 'gte', 'lte', 'order', 'limit', 'returns']) {
      builder[m] = (...args: unknown[]) => {
        calls.push([m, ...args])
        return builder
      }
    }
    return builder
  })
})

describe('searchAllPesanan', () => {
  it('reads nothing when the caller is not the owner', async () => {
    requireOwner.mockResolvedValue({ error: 'Hanya owner' })
    expect(await searchAllPesanan(input)).toEqual({ error: 'Hanya owner' })
    expect(from).not.toHaveBeenCalled()
  })

  it('reads nothing for a blank query', async () => {
    expect(await searchAllPesanan({ ...input, query: '  ' })).toEqual({ rows: [], capped: false })
    expect(from).not.toHaveBeenCalled()
  })

  it('finds orders by a registered customer name, which nama_pelanggan does not hold', async () => {
    respond = (calls) => ({
      data: column(calls) === 'pelanggan.nama' ? [order('A', '2026-01-01T00:00:00Z')] : [],
      error: null,
    })
    const result = await searchAllPesanan(input)
    expect(result.rows?.map((r) => r.p.id)).toEqual(['A'])
    const joined = queries.find((c) => column(c) === 'pelanggan.nama')!
    expect(joined[0][1]).toContain('pelanggan!inner(nama, alamat)')
  })

  it('applies the status and date range in every database query', async () => {
    await searchAllPesanan({ ...input, status: 'selesai', createdFrom: 'FROM', createdTo: 'TO' })
    expect(queries).toHaveLength(3)
    for (const calls of queries) {
      expect(calls).toContainEqual(['eq', 'status', 'selesai'])
      expect(calls).toContainEqual(['gte', 'created_at', 'FROM'])
      expect(calls).toContainEqual(['lte', 'created_at', 'TO'])
    }
  })

  it('returns each order once, newest first', async () => {
    const old = order('OLD', '2026-01-01T00:00:00Z')
    const recent = order('NEW', '2026-06-01T00:00:00Z')
    respond = (calls) => ({ data: column(calls) === 'kode_pesanan' ? [old] : [recent, old], error: null })
    const result = await searchAllPesanan(input)
    expect(result.rows?.map((r) => r.p.id)).toEqual(['NEW', 'OLD'])
  })

  it('reports an error if any one query fails', async () => {
    respond = (calls) =>
      column(calls) === 'nama_pelanggan' ? { data: null, error: { message: 'x' } } : { data: [], error: null }
    expect(await searchAllPesanan(input)).toEqual({ error: 'Gagal mencari pesanan.' })
  })
})
