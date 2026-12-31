import { describe, expect, it } from 'vitest'
import { DETAIL_BATCH_SIZE, ID_PAGE_SIZE, fetchUnpaidOrders } from './unpaid-orders'

/** A database holding `ids`, which caps a page at 1000 rows as PostgREST does. */
function fakeClient(ids: string[], failOn?: 'ids' | 'details') {
  const batches: string[][] = []
  let detailCalls = 0
  const client = {
    from(table: string) {
      let reply: unknown
      const builder = {
        select: () => builder,
        order: () => builder,
        range(from: number, to: number) {
          reply = failOn === 'ids'
            ? { data: null, error: { message: 'x' } }
            : { data: ids.slice(from, Math.min(to + 1, from + 1000)).map((id) => ({ id })), error: null }
          return builder
        },
        in(_column: string, batch: string[]) {
          batches.push(batch)
          detailCalls += 1
          reply = failOn === 'details' && detailCalls === 2
            ? { data: null, error: { message: 'x' } }
            : { data: [...batch].reverse().map((id) => ({ id })), error: null }
          return builder
        },
        returns: () => Promise.resolve(reply),
      }
      expect(['pesanan_unpaid_owner', 'pesanan']).toContain(table)
      return builder
    },
  }
  return { client: client as unknown as Parameters<typeof fetchUnpaidOrders>[0], batches }
}
const makeIds = (n: number) => Array.from({ length: n }, (_, i) => `o${i}`)

describe('fetchUnpaidOrders', () => {
  it.each([0, 280, ID_PAGE_SIZE, ID_PAGE_SIZE + 1])('returns all %i orders, oldest first', async (n) => {
    const ids = makeIds(n)
    const { client, batches } = fakeClient(ids)
    expect((await fetchUnpaidOrders(client))?.map((o) => o.id)).toEqual(ids)
    expect(batches.every((b) => b.length <= DETAIL_BATCH_SIZE)).toBe(true)
  })

  it.each(['ids', 'details'] as const)('returns null, not a partial list, when reading %s fails', async (failOn) => {
    expect(await fetchUnpaidOrders(fakeClient(makeIds(280), failOn).client)).toBeNull()
  })
})
