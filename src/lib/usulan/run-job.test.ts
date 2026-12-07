import { describe, it, expect, vi } from 'vitest'
import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { runUsulanJob } from './run-job'

function setup(n: number, replyFor: (pairs: { pair_id: string }[], call: number) => unknown) {
  const cands = Array.from({ length: n }, (_, i) => ({
    kunci_a: `a${String(i).padStart(3, '0')}`,
    kunci_b: `b${String(i).padStart(3, '0')}`,
    skor: 0.5,
    prioritas: 10,
  }))
  const rows: Record<string, unknown>[] = []
  const abortSignal = vi.fn()
  const upsert = vi.fn((r: Record<string, unknown>[], opts?: unknown) => {
    void opts
    rows.push(...r)
    return { select: () => Object.assign(Promise.resolve({ data: r.map((_, i) => ({ id: String(i) })), error: null }), { abortSignal }) }
  })
  const supabase = {
    rpc: vi.fn(() => Object.assign(Promise.resolve({ data: cands, error: null }), { abortSignal })),
    from: vi.fn(() => ({ upsert })),
  } as unknown as SupabaseClient<Database>
  let call = 0
  const create = vi.fn(async (body: { messages: { content: string }[] }) => {
    const pairs = JSON.parse(body.messages[0].content) as { pair_id: string }[]
    return replyFor(pairs, call++)
  })
  const anthropic = { beta: { messages: { create } } } as unknown as Anthropic
  return { supabase, anthropic, create, upsert, rows, abortSignal }
}
const reply = (hasil: unknown[]) => ({
  stop_reason: 'end_turn',
  usage: { input_tokens: 1, output_tokens: 1 },
  content: [{ type: 'text', text: JSON.stringify({ hasil }) }],
})

describe('runUsulanJob', () => {
  it('chunks 120 candidates as 50/50/20 and maps statuses', async () => {
    const s = setup(120, (pairs) =>
      reply(pairs.map((p, i) => ({ pair_id: p.pair_id, putusan: (['sama', 'ragu', 'beda'] as const)[i % 3], alasan: 'r' }))),
    )
    const r = await runUsulanJob({ supabase: s.supabase, anthropic: s.anthropic, limit: 300 })
    expect(s.create).toHaveBeenCalledTimes(3)
    expect(r).toEqual({ candidates: 120, judged: 120, inserted: 120, failedChunks: 0 })
    expect(s.upsert.mock.calls[0][0].length).toBe(50)
    const byStatus = (st: string) => s.rows.filter((x) => x.status === st).length
    expect(byStatus('otomatis_beda')).toBe(38)
    expect(byStatus('menunggu')).toBe(82)
    expect(s.rows.every((x) => (x.ai_putusan === 'beda') === (x.status === 'otomatis_beda'))).toBe(true)
  })

  it('uses ignoreDuplicates upsert on kunci_a,kunci_b', async () => {
    const s = setup(2, (pairs) => reply(pairs.map((p) => ({ pair_id: p.pair_id, putusan: 'sama', alasan: '' }))))
    const signal = new AbortController().signal
    await runUsulanJob({ supabase: s.supabase, anthropic: s.anthropic, limit: 5, signal })
    expect(s.abortSignal.mock.calls).toEqual([[signal], [signal]])
    expect(s.rows).toHaveLength(2)
    expect(s.upsert.mock.calls[0][1]).toEqual({ onConflict: 'kunci_a,kunci_b', ignoreDuplicates: true })
  })

  it('leaves pairs missing from the reply uninserted', async () => {
    const s = setup(3, (pairs) => reply([{ pair_id: pairs[0].pair_id, putusan: 'sama', alasan: '' }]))
    const r = await runUsulanJob({ supabase: s.supabase, anthropic: s.anthropic, limit: 5 })
    expect(s.rows).toHaveLength(1)
    expect(r.judged).toBe(1)
  })

  it('counts a throwing chunk and keeps going', async () => {
    const s = setup(120, (pairs, call) => {
      if (call === 1) throw new Error('boom')
      return reply(pairs.map((p) => ({ pair_id: p.pair_id, putusan: 'sama', alasan: '' })))
    })
    const r = await runUsulanJob({ supabase: s.supabase, anthropic: s.anthropic, limit: 300 })
    expect(r.failedChunks).toBe(1)
    expect(r.inserted).toBe(70)
  })

  it('cancels the active Claude request and stops before the next chunk at the deadline', async () => {
    const controller = new AbortController()
    const s = setup(120, () => {
      controller.abort(new Error('deadline'))
      throw new Error('request cancelled')
    })
    await expect(runUsulanJob({ ...s, limit: 300, signal: controller.signal })).rejects.toThrow('deadline')
    expect(s.create).toHaveBeenCalledTimes(1)
    expect(s.create).toHaveBeenCalledWith(expect.anything(), { signal: controller.signal })
    expect(s.upsert).not.toHaveBeenCalled()
  })

  it('aborts the run on an AuthenticationError', async () => {
    const s = setup(120, () => {
      throw new Anthropic.AuthenticationError(401, { error: { message: 'bad key' } }, 'bad key', new Headers())
    })
    await expect(runUsulanJob({ supabase: s.supabase, anthropic: s.anthropic, limit: 300 })).rejects.toBeInstanceOf(
      Anthropic.AuthenticationError,
    )
    expect(s.create).toHaveBeenCalledTimes(1)
    expect(s.upsert).not.toHaveBeenCalled()
  })

  it('counts a refused chunk as failed and inserts nothing for it', async () => {
    const s = setup(3, () => ({ stop_reason: 'refusal', content: [] }))
    const r = await runUsulanJob({ supabase: s.supabase, anthropic: s.anthropic, limit: 5 })
    expect(r).toEqual({ candidates: 3, judged: 0, inserted: 0, failedChunks: 1 })
  })
})
