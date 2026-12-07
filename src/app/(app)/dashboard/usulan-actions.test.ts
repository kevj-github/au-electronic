import { describe, it, expect, vi, beforeEach } from 'vitest'

const revalidatePath = vi.fn()
const requireOwner = vi.fn()
const rpc = vi.fn()

vi.mock('next/cache', () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc }) }))
vi.mock('@/lib/supabase/require-owner', () => ({
  requireOwner: (...a: unknown[]) => requireOwner(...a),
}))

import { jawabUsulan } from './usulan-actions'

beforeEach(() => {
  vi.clearAllMocks()
  requireOwner.mockResolvedValue(null)
  rpc.mockResolvedValue({ error: null })
})

describe('jawabUsulan', () => {
  it('does not call the RPC when the caller is not owner', async () => {
    requireOwner.mockResolvedValue({ error: 'Hanya owner' })
    expect(await jawabUsulan('x', 'ya')).toEqual({ error: 'Hanya owner' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('calls the RPC and revalidates the dashboard', async () => {
    expect(await jawabUsulan('x', 'tidak')).toEqual({})
    expect(rpc).toHaveBeenCalledWith('jawab_usulan', { p_id: 'x', p_jawaban: 'tidak' })
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard')
  })

  it('returns the RPC error without revalidating', async () => {
    rpc.mockResolvedValue({ error: { message: 'Hanya pemilik.' } })
    expect(await jawabUsulan('x', 'ya')).toEqual({ error: 'Hanya pemilik.' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
