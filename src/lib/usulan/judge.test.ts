import { describe, it, expect, vi } from 'vitest'
import type Anthropic from '@anthropic-ai/sdk'
import { judgePairs } from './judge'

function clientWith(reply: unknown) {
  const create = vi.fn().mockResolvedValue(reply)
  return { client: { beta: { messages: { create } } } as unknown as Anthropic, create }
}
const textReply = (hasil: unknown[]) => ({
  stop_reason: 'end_turn',
  usage: { input_tokens: 10, output_tokens: 5 },
  content: [{ type: 'text', text: JSON.stringify({ hasil }) }],
})
const pairs = [
  { pair_id: '0', a: 'ktk kbl', b: 'kbl ktk' },
  { pair_id: '1', a: 'kabel', b: 'soket' },
]

describe('judgePairs', () => {
  it('drops verdicts with an unknown pair_id', async () => {
    const { client } = clientWith(
      textReply([
        { pair_id: '0', putusan: 'sama', alasan: 'x' },
        { pair_id: '99', putusan: 'beda', alasan: 'y' },
      ]),
    )
    expect(await judgePairs(client, pairs)).toEqual([{ pair_id: '0', putusan: 'sama', alasan: 'x' }])
  })

  it('returns [] on refusal without reading content', async () => {
    const { client } = clientWith({ stop_reason: 'refusal', usage: { input_tokens: 1, output_tokens: 0 }, content: [] })
    expect(await judgePairs(client, pairs)).toEqual([])
  })

  it('returns [] on unparseable text', async () => {
    const { client } = clientWith({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'nope' }] })
    expect(await judgePairs(client, pairs)).toEqual([])
  })

  it('sends only pair_id/a/b, with the fallback beta and low effort', async () => {
    const { client, create } = clientWith(textReply([]))
    await judgePairs(client, [{ ...pairs[0], harga: 5000 } as never])
    const body = create.mock.calls[0][0]
    expect(body.model).toBe('claude-sonnet-5-5')
    expect(body.betas).toContain('server-side-fallback-2026-07-01')
    expect(body.fallbacks).toBe('default')
    expect(body.output_config.effort).toBe('low')
    const sent = JSON.parse(body.messages[0].content)
    expect(Object.keys(sent[0]).sort()).toEqual(['a', 'b', 'pair_id'])
  })
})
