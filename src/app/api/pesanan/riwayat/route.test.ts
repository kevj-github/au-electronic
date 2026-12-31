import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

type Call = [method: string, ...args: unknown[]]
const requireOwner = vi.fn()
const from = vi.fn()
let calls: Call[] = []
let result: { data: unknown[] | null; error: unknown }

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ from }) }))
vi.mock('@/lib/supabase/require-owner', () => ({ requireOwner: () => requireOwner() }))

import { GET } from './route'

const request = (search = '') => new NextRequest(`https://example.test/api/pesanan/riwayat${search}`)
const id = (i: number) => `00000000-0000-0000-0000-${i.toString(16).padStart(12, '0')}`
const order = (i: number) => ({
  id: id(i), kode_pesanan: `K${i}`, status: 'selesai', created_at: '2026-08-01T00:00:00Z',
  nama_pelanggan: 'Budi', pelanggan: null, tanggal_pengiriman: null, catatan: 'rahasia',
  items: [{ subtotal: 1000, diambil_oleh_helper: true }], pembayaran: [{ jumlah: 400 }],
})

beforeEach(() => {
  calls = []
  result = { data: [], error: null }
  requireOwner.mockReset().mockResolvedValue(null)
  from.mockReset().mockImplementation(() => {
    const builder: Record<string, unknown> = {
      then: (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok),
    }
    for (const m of ['select', 'in', 'lt', 'order', 'limit', 'returns']) {
      builder[m] = (...args: unknown[]) => {
        calls.push([m, ...args])
        return builder
      }
    }
    return builder
  })
})

describe('GET /api/pesanan/riwayat', () => {
  it('refuses anyone who is not the owner without reading any order', async () => {
    requireOwner.mockResolvedValue({ error: 'Hanya owner' })
    const res = await GET(request())
    expect(res.status).toBe(403)
    expect(from).not.toHaveBeenCalled()
  })

  it('returns only finished and cancelled orders, reduced to row views', async () => {
    result = { data: [order(1)], error: null }
    const res = await GET(request())
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(calls).toContainEqual(['in', 'status', ['selesai', 'dibatalkan']])
    expect(calls).toContainEqual(['order', 'id', { ascending: false }])
    const body = await res.json()
    expect(body.nextCursor).toBeNull()
    expect(body.rows[0].view.sisaTagihan).toBe(600)
    expect(body.rows[0].p).not.toHaveProperty('items')
    expect(body.rows[0].p).not.toHaveProperty('catatan')
  })

  it('continues after the last returned order and includes the lookahead row on the next page', async () => {
    result = { data: Array.from({ length: 501 }, (_, i) => order(501 - i)), error: null }
    const first = await (await GET(request())).json()
    expect(calls).toContainEqual(['limit', 501])
    expect(first.rows).toHaveLength(500)
    expect(first.nextCursor).toBe(id(2))

    result = { data: [order(1)], error: null }
    const second = await (await GET(request(`?after=${first.nextCursor}`))).json()
    expect(calls).toContainEqual(['lt', 'id', id(2)])
    expect(second.rows.map((row: { p: { id: string } }) => row.p.id)).toEqual([id(1)])
    expect(second.nextCursor).toBeNull()
  })

  it('rejects an invalid cursor without reading any order', async () => {
    const res = await GET(request('?after=invalid'))
    expect(res.status).toBe(400)
    expect(from).not.toHaveBeenCalled()
  })

  it('hides the database message when the read fails', async () => {
    result = { data: null, error: { message: 'relation secret' } }
    const res = await GET(request())
    expect(res.status).toBe(500)
    expect(await res.text()).not.toContain('secret')
  })
})
