import { beforeEach, describe, expect, it, vi } from 'vitest'

type Call = [method: string, ...args: unknown[]]
const requireOwner = vi.fn()
const from = vi.fn()
let calls: Call[] = []
let result: { data: unknown[] | null; error: unknown }

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ from }) }))
vi.mock('@/lib/supabase/require-owner', () => ({ requireOwner: () => requireOwner() }))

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
    for (const m of ['select', 'in', 'order', 'limit', 'returns']) {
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
    const res = await GET()
    expect(res.status).toBe(403)
    expect(from).not.toHaveBeenCalled()
  })

  it('returns only finished and cancelled orders, newest first, reduced to row views', async () => {
    result = { data: [order(1)], error: null }
    const res = await GET()
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(calls).toContainEqual(['in', 'status', ['selesai', 'dibatalkan']])
    expect(calls).toContainEqual(['order', 'created_at', { ascending: false }])
    const body = await res.json()
    expect(body.capped).toBe(false)
    expect(body.rows[0].view.sisaTagihan).toBe(600)
    expect(body.rows[0].p).not.toHaveProperty('items')
    expect(body.rows[0].p).not.toHaveProperty('catatan')
  })

  it('returns 500 rows and says so when there are more', async () => {
    result = { data: Array.from({ length: 501 }, (_, i) => order(i)), error: null }
    const body = await (await GET()).json()
    expect(calls).toContainEqual(['limit', 501])
    expect(body.rows).toHaveLength(500)
    expect(body.capped).toBe(true)
  })

  it('hides the database message when the read fails', async () => {
    result = { data: null, error: { message: 'relation secret' } }
    const res = await GET()
    expect(res.status).toBe(500)
    expect(await res.text()).not.toContain('secret')
  })
})
