import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../src/lib/database.types'
import { runUsulanJob } from '../src/lib/usulan/run-job'
import { pairsPerRun } from '../src/lib/usulan/config'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing')

const supabase = createClient<Database>(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const anthropic = new Anthropic()
const limit = pairsPerRun()

runUsulanJob({ supabase, anthropic, limit, log: console.log })
  .then((result) => {
    console.log(result)
    if (result.failedChunks > 0) process.exit(1)
  })
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
