import { beforeEach, describe, expect, it, vi } from 'vitest'

type Call = [method: string, ...args: unknown[]]
const requireOwner = vi.fn()
const from = vi.fn()
let calls: Call[] = []
let result: { data: unknown[] | null; error: unknown }

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ from }) }))
vi.mock('@/lib/supabase/require-owner', () => ({ requireOwner: () => requireOwner() }))

import { NextRequest } from 'next/server'
import { GET } from './route'

const order = (i: number) => ({
  id: `o${i}`, kode_pesanan: `K${i}`, status: 'selesai', created_at: '2026-08-01T00:00:00Z',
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
    for (const m of ['select', 'eq', 'gte', 'lte', 'order', 'limit', 'returns']) {
      builder[m] = (...args: unknown[]) => {
        calls.push([m, ...args])
        return builder
      }
    }
    return builder
  })
})

const FROM = '2026-07-31T17:00:00.000Z'
const TO = '2026-08-31T16:59:59.999Z'
const get = (params: Record<string, string>) =>
  GET(new NextRequest(`http://localhost/api/pesanan/rentang?${new URLSearchParams(params)}`))

describe('GET /api/pesanan/rentang', () => {
  it('refuses anyone who is not the owner without reading any order', async () => {
    requireOwner.mockResolvedValue({ error: 'Hanya owner' })
    expect((await get({ status: 'semua', dari: FROM })).status).toBe(403)
    expect(from).not.toHaveBeenCalled()
  })

  it('filters by date and status in the database', async () => {
    result = { data: [order(1)], error: null }
    const res = await get({ status: 'selesai', dari: FROM, sampai: TO })
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(calls).toContainEqual(['gte', 'created_at', FROM])
    expect(calls).toContainEqual(['lte', 'created_at', TO])
    expect(calls).toContainEqual(['eq', 'status', 'selesai'])
    const body = await res.json()
    expect(body.capped).toBe(false)
    expect(body.rows[0].view.sisaTagihan).toBe(600)
    expect(body.rows[0].p).not.toHaveProperty('catatan')
  })

  it('accepts one open end and every status', async () => {
    expect((await get({ status: 'semua', sampai: TO })).status).toBe(200)
    expect(calls.map(([m]) => m)).not.toContain('gte')
    expect(calls.map(([m]) => m)).not.toContain('eq')
  })

  it.each([
    { status: 'semua' },
    { dari: FROM },
    { status: 'lain', dari: FROM },
    { status: 'semua', dari: 'kemarin' },
  ])('rejects an unusable filter: %j', async (params) => {
    expect((await get(params as Record<string, string>)).status).toBe(400)
    expect(from).not.toHaveBeenCalled()
  })

  it('returns 500 rows and says so when there are more', async () => {
    result = { data: Array.from({ length: 501 }, (_, i) => order(i)), error: null }
    const body = await (await get({ status: 'semua', dari: FROM })).json()
    expect(body.rows).toHaveLength(500)
    expect(body.capped).toBe(true)
  })

  it('hides the database message when the read fails', async () => {
    result = { data: null, error: { message: 'relation secret' } }
    const res = await get({ status: 'semua', dari: FROM })
    expect(res.status).toBe(500)
    expect(await res.text()).not.toContain('secret')
  })
})
