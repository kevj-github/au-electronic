import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { runScheduledUsulanJob } from '@/lib/usulan/scheduled'
import { proxy } from '@/proxy'
import { POST } from './route'

vi.mock('@/lib/usulan/scheduled', () => ({
  runScheduledUsulanJob: vi.fn(),
}))

const path = '/api/jobs/usulan-kemiripan'
const secret = 'test-only-schedule-secret'

function request(authorization?: string) {
  return new Request(`https://example.test${path}`, {
    method: 'POST',
    headers: authorization ? { authorization } : undefined,
  })
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetAllMocks()
})

describe('scheduled item similarity route', () => {
  it.each([
    ['missing header', secret, undefined],
    ['wrong secret', secret, 'Bearer test-only-schedule-secrex'],
    ['wrong scheme', secret, `Basic ${secret}`],
    ['missing configuration', undefined, 'Bearer undefined'],
    ['empty configuration', '', `Bearer ${secret}`],
    ['blank configuration', '   ', `Bearer ${secret}`],
  ])('rejects %s before calling the job', async (_, configured, authorization) => {
    vi.stubEnv('CRON_SECRET', configured)
    const response = await POST(request(authorization))
    expect(response.status).toBe(401)
    expect(runScheduledUsulanJob).not.toHaveBeenCalled()
  })

  it('runs the job once with the configured bearer secret', async () => {
    vi.stubEnv('CRON_SECRET', secret)
    const response = await POST(request(`Bearer ${secret}`))
    expect(response.status).toBe(200)
    expect(runScheduledUsulanJob).toHaveBeenCalledExactlyOnceWith({
      executionId: expect.any(String),
    })
  })

  it('propagates job failures so Vercel records a failed run', async () => {
    vi.stubEnv('CRON_SECRET', secret)
    vi.mocked(runScheduledUsulanJob).mockRejectedValueOnce(new Error('chunk failed'))
    await expect(POST(request(`Bearer ${secret}`))).rejects.toThrow('chunk failed')
  })

  it('lets the schedule reach bearer authentication without a login session', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-key')
    const schedule = await proxy(new NextRequest(`https://example.test${path}`))
    expect(schedule.headers.get('x-middleware-next')).toBe('1')

    const otherRoute = await proxy(new NextRequest(`https://example.test${path}-other`))
    expect(otherRoute.headers.get('location')).toBe('https://example.test/login')
  })
})
