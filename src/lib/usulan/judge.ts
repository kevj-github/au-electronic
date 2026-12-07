import type Anthropic from '@anthropic-ai/sdk'

export type KandidatPair = { pair_id: string; a: string; b: string }
export type Verdict = {
  pair_id: string
  putusan: 'sama' | 'ragu' | 'beda'
  alasan: string
}

const MODEL = 'claude-sonnet-5-5'

const SYSTEM_PROMPT = `You compare pairs of product names from an Indonesian electronics spare-parts shop and decide whether each pair names the SAME item (just spelled differently) or DIFFERENT items.

Names are lowercase shop shorthand. Known abbreviations: kbl = kabel, ktk = kotak, uf = mikro (microfarad), kap = kapasitor, as = shaft. Word order, abbreviations, spacing and punctuation may differ between two spellings of the same item.

Rules:
- Different numbers, specs, brands, sizes or connector types mean DIFFERENT items (for example 1,5 uf vs 2 uf, 70w vs 90w, sharp vs umum, 2 kabel vs 3 kabel).
- If both names clearly describe the same item with the same specs, answer "sama".
- If you are unsure, answer "ragu". Never guess "sama".
- Answer "beda" when they are clearly different items.

Reply for every pair, using its pair_id exactly as given, with putusan (sama | ragu | beda) and a short alasan in Indonesian (one sentence).`

const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    hasil: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          pair_id: { type: 'string' },
          putusan: { type: 'string', enum: ['sama', 'ragu', 'beda'] },
          alasan: { type: 'string' },
        },
        required: ['pair_id', 'putusan', 'alasan'],
        additionalProperties: false,
      },
    },
  },
  required: ['hasil'],
  additionalProperties: false,
} as const

export type JudgeUsage = { input_tokens: number; output_tokens: number }

/**
 * Asks Claude whether each pair of names is the same item. Only names are
 * sent. Returns only verdicts whose pair_id was in the input. Throws on API
 * errors (the SDK has already retried what it can), on a refusal or
 * max_tokens stop, and on a missing/unparseable reply.
 */
export async function judgePairs(
  client: Anthropic,
  pairs: KandidatPair[],
  onUsage?: (usage: JudgeUsage) => void,
  signal?: AbortSignal,
): Promise<Verdict[]> {
  if (pairs.length === 0) return []

  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM_PROMPT,
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema: OUTPUT_SCHEMA as unknown as Record<string, unknown> },
    },
    messages: [
      {
        role: 'user',
        content: JSON.stringify(pairs.map(({ pair_id, a, b }) => ({ pair_id, a, b }))),
      },
    ],
  }, { signal })

  if (response.usage) onUsage?.(response.usage)

  // A refusal, truncation or malformed reply must not look like an empty
  // success: throw so the caller counts the chunk as failed and logs why.
  if (response.stop_reason !== 'end_turn') {
    const category = (response as { stop_details?: { category?: string | null } | null }).stop_details?.category
    throw new Error(
      `judgePairs: stop_reason=${response.stop_reason}${category ? ` category=${category}` : ''}`,
    )
  }

  const text = response.content.find((b) => b.type === 'text')
  if (!text || text.type !== 'text') throw new Error('judgePairs: reply has no text block')

  let parsed: unknown
  try {
    parsed = JSON.parse(text.text)
  } catch {
    throw new Error('judgePairs: reply is not valid JSON')
  }
  const hasil = (parsed as { hasil?: unknown })?.hasil
  if (!Array.isArray(hasil)) throw new Error('judgePairs: reply has no "hasil" array')

  const known = new Set(pairs.map((p) => p.pair_id))
  const seen = new Set<string>()
  const out: Verdict[] = []
  for (const v of hasil as Partial<Verdict>[]) {
    if (
      typeof v?.pair_id === 'string' &&
      known.has(v.pair_id) &&
      !seen.has(v.pair_id) &&
      (v.putusan === 'sama' || v.putusan === 'ragu' || v.putusan === 'beda')
    ) {
      seen.add(v.pair_id)
      out.push({ pair_id: v.pair_id, putusan: v.putusan, alasan: typeof v.alasan === 'string' ? v.alasan : '' })
    }
  }
  return out
}
