import Anthropic from '@anthropic-ai/sdk'
import type { ScheduleMetadata } from '@vercel/schedules'
import { createAdminClient } from '@/lib/supabase/admin'
import { pairsPerRun } from './config'
import { runUsulanJob } from './run-job'

/**
 * Body of the nightly schedule. Lives outside route.ts because Next route files
 * may only export HTTP methods and route config.
 *
 * Throws when any chunk failed so the run shows as failed (500) in Vercel's
 * execution history. Function targets are not retried; duplicate deliveries are
 * harmless because the inserts are idempotent (executionId is only logged).
 */
export async function runScheduledUsulanJob(metadata: Pick<ScheduleMetadata, 'executionId'>): Promise<void> {
  console.log(`usulan-kemiripan: start execution ${metadata.executionId}`)
  const result = await runUsulanJob({
    supabase: createAdminClient(),
    anthropic: new Anthropic(),
    limit: pairsPerRun(),
    log: console.log,
  })
  console.log(`usulan-kemiripan: execution ${metadata.executionId} result ${JSON.stringify(result)}`)
  if (result.failedChunks > 0) {
    throw new Error(`usulan-kemiripan: ${result.failedChunks} chunk(s) failed (inserted ${result.inserted})`)
  }
}
