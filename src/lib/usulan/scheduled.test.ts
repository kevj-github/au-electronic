import { describe, it, expect, vi, beforeEach } from 'vitest'

const runUsulanJob = vi.hoisted(() => vi.fn())
vi.mock('./run-job', () => ({ runUsulanJob }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))
vi.mock('@anthropic-ai/sdk', () => ({ default: class {} }))

import { runScheduledUsulanJob } from './scheduled'
import { pairsPerRun } from './config'

const meta = { executionId: 'exec-1' }

describe('runScheduledUsulanJob', () => {
  beforeEach(() => {
    runUsulanJob.mockReset()
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  it('logs the execution id and result and resolves on success', async () => {
    runUsulanJob.mockResolvedValue({ candidates: 3, judged: 3, inserted: 3, failedChunks: 0 })
    await expect(runScheduledUsulanJob(meta)).resolves.toBeUndefined()
    const logged = vi.mocked(console.log).mock.calls.map((c) => String(c[0])).join('\n')
    expect(logged).toContain('exec-1')
    expect(logged).toContain('"inserted":3')
  })

  it('throws when any chunk failed so the run is marked failed', async () => {
    runUsulanJob.mockResolvedValue({ candidates: 100, judged: 50, inserted: 50, failedChunks: 1 })
    await expect(runScheduledUsulanJob(meta)).rejects.toThrow(/1 chunk/)
  })

  it('propagates errors from the job', async () => {
    runUsulanJob.mockRejectedValue(new Error('auth'))
    await expect(runScheduledUsulanJob(meta)).rejects.toThrow('auth')
  })
})

describe('pairsPerRun', () => {
  it('defaults to 300 and rejects junk', () => {
    expect(pairsPerRun(undefined)).toBe(300)
    expect(pairsPerRun('abc')).toBe(300)
    expect(pairsPerRun('0')).toBe(300)
    expect(pairsPerRun('600')).toBe(600)
  })
})
