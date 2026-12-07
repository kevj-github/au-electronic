import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { judgePairs, type KandidatPair } from './judge'

const CHUNK_SIZE = 50

export type UsulanJobResult = {
  candidates: number
  judged: number
  inserted: number
  failedChunks: number
}

export async function runUsulanJob(deps: {
  supabase: SupabaseClient<Database>
  anthropic: Anthropic
  limit: number
  signal?: AbortSignal
  log?: (msg: string) => void
}): Promise<UsulanJobResult> {
  const { supabase, anthropic, limit, signal } = deps
  const log = deps.log ?? (() => {})
  const result: UsulanJobResult = { candidates: 0, judged: 0, inserted: 0, failedChunks: 0 }

  const candidatesQuery = supabase.rpc('cari_kandidat_kemiripan', { p_limit: limit })
  if (signal) candidatesQuery.abortSignal(signal)
  const { data, error } = await candidatesQuery
  if (error) throw new Error(`cari_kandidat_kemiripan: ${error.message}`)
  const candidates = data ?? []
  result.candidates = candidates.length
  log(`candidates: ${candidates.length}`)

  for (let i = 0; i < candidates.length; i += CHUNK_SIZE) {
    signal?.throwIfAborted()
    const chunk = candidates.slice(i, i + CHUNK_SIZE)
    const byId = new Map(chunk.map((c, idx) => [String(idx), c]))
    const pairs: KandidatPair[] = chunk.map((c, idx) => ({ pair_id: String(idx), a: c.kunci_a, b: c.kunci_b }))

    try {
      const verdicts = await judgePairs(
        anthropic, pairs,
        (u) => log(`chunk ${i / CHUNK_SIZE + 1} usage: in=${u.input_tokens} out=${u.output_tokens}`),
        signal,
      )
      result.judged += verdicts.length

      const rows = verdicts.flatMap((v) => {
        const c = byId.get(v.pair_id)
        if (!c) return []
        return [
          {
            kunci_a: c.kunci_a,
            kunci_b: c.kunci_b,
            skor_trigram: c.skor,
            prioritas: Number(c.prioritas),
            ai_putusan: v.putusan,
            ai_alasan: v.alasan,
            status: v.putusan === 'beda' ? 'otomatis_beda' : 'menunggu',
          },
        ]
      })
      if (rows.length === 0) continue

      const insertQuery = supabase
        .from('usulan_kemiripan')
        .upsert(rows, { onConflict: 'kunci_a,kunci_b', ignoreDuplicates: true })
        .select('id')
      if (signal) insertQuery.abortSignal(signal)
      const { data: ins, error: insErr } = await insertQuery
      if (insErr) throw new Error(insErr.message)
      result.inserted += ins?.length ?? 0
    } catch (e) {
      signal?.throwIfAborted()
      // Retrying the remaining chunks with a bad key cannot help: abort the run.
      if (e instanceof Anthropic.AuthenticationError) throw e
      result.failedChunks++
      log(`chunk ${i / CHUNK_SIZE + 1} failed: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  log(`done: ${JSON.stringify(result)}`)
  return result
}
