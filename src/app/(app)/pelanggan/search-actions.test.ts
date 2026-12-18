import { beforeEach, describe, expect, it, vi } from 'vitest'

const requireOwner = vi.fn()
const from = vi.fn()
const ilike = vi.fn()
const eq = vi.fn()

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ from }) }))
vi.mock('@/lib/supabase/require-owner', () => ({ requireOwner: () => requireOwner() }))

import { searchAllPelanggan } from './search-actions'

beforeEach(() => {
  vi.resetAllMocks()
  requireOwner.mockResolvedValue(null)
  const result = { data: [{ id: '1', nama: 'Budi' }], error: null }
  const builder: Record<string, unknown> = {
    ilike: (...a: unknown[]) => { ilike(...a); return builder },
    eq: (...a: unknown[]) => { eq(...a); return builder },
    then: (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok),
  }
  for (const m of ['select', 'order', 'limit', 'returns']) builder[m] = () => builder
  from.mockReturnValue(builder)
})

describe('searchAllPelanggan', () => {
  it('reads nothing when the caller is not the owner', async () => {
    requireOwner.mockResolvedValue({ error: 'Hanya owner' })
    expect(await searchAllPelanggan('budi', 'semua')).toEqual({ error: 'Hanya owner' })
    expect(from).not.toHaveBeenCalled()
  })

  it('searches name, phone and address, and returns each customer once', async () => {
    const result = await searchAllPelanggan(' budi ', 'grosir')
    expect(ilike.mock.calls).toEqual([['nama', '%budi%'], ['telepon', '%budi%'], ['alamat', '%budi%']])
    expect(eq).toHaveBeenCalledTimes(3)
    expect(result.rows).toHaveLength(1)
  })
})
