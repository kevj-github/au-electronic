import Anthropic from '@anthropic-ai/sdk'
import { createAdminClient } from '@/lib/supabase/admin'
import { pairsPerRun } from './config'
import { runUsulanJob } from './run-job'

/**
 * Body of the nightly schedule. Lives outside route.ts because Next route files
 * may only export HTTP methods and route config.
 *
 * Throws when any chunk failed so the run shows as failed (500) in Vercel's
 * execution history. Path targets are not retried; duplicate deliveries are
 * harmless because the inserts are idempotent (executionId is only logged).
 */
export async function runScheduledUsulanJob(metadata: { executionId: string }): Promise<void> {
  console.log(`usulan-kemiripan: start execution ${metadata.executionId}`)
  const result = await runUsulanJob({
    supabase: createAdminClient(),
    anthropic: new Anthropic(),
    limit: pairsPerRun(),
    // Leave time for the last database write and HTTP response before Vercel stops the function.
    signal: AbortSignal.timeout(270_000),
    log: console.log,
  })
  console.log(`usulan-kemiripan: execution ${metadata.executionId} result ${JSON.stringify(result)}`)
  if (result.failedChunks > 0) {
    throw new Error(`usulan-kemiripan: ${result.failedChunks} chunk(s) failed (inserted ${result.inserted})`)
  }
}
