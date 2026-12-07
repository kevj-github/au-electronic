import { randomUUID, timingSafeEqual } from 'node:crypto'
import { runScheduledUsulanJob } from '@/lib/usulan/scheduled'

export const runtime = 'nodejs'
// Up to 6 Claude calls per run; the default function limit is too tight.
export const maxDuration = 300

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET
  const authorization = request.headers.get('authorization')
  if (!secret?.trim() || !authorization) {
    return new Response('Unauthorized', { status: 401 })
  }

  const expected = Buffer.from(`Bearer ${secret}`)
  const received = Buffer.from(authorization)
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return new Response('Unauthorized', { status: 401 })
  }

  await runScheduledUsulanJob({ executionId: randomUUID() })
  return new Response(null, { status: 200 })
}
