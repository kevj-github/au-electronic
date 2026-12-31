import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RealtimeSignal } from './use-realtime-refresh'
import { useOrderHistory } from './use-order-history'

interface Pending { signal: AbortSignal; resolve: (r: unknown) => void; reject: (e: unknown) => void }
let requests: Pending[] = []

const row = (id: string) => ({ p: { id }, view: {} })
const ok = (ids: string[], nextCursor: string | null = null) => ({
  ok: true, redirected: false, json: async () => ({ rows: ids.map(row), nextCursor }),
})
const signal = (type: RealtimeSignal['type'], id: string, status: string | null = null): RealtimeSignal =>
  ({ type, id, status, updatedAt: null })

async function reply(i: number, response: unknown) {
  await act(async () => { requests[i].resolve(response) })
}
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

beforeEach(() => {
  vi.useFakeTimers()
  requests = []
  vi.stubGlobal('fetch', vi.fn((_url: string, init: { signal: AbortSignal }) =>
    new Promise((resolve, reject) => { requests.push({ signal: init.signal, resolve, reject }) })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function loaded(ids: string[]) {
  const view = renderHook(() => useOrderHistory())
  await reply(0, ok(ids))
  return view
}
const ids = (view: { result: { current: ReturnType<typeof useOrderHistory> } }) =>
  view.result.current.rows.map((r) => r.p.id)

describe('useOrderHistory', () => {
  it('loads every page in the background before publishing the combined rows', async () => {
    const view = renderHook(() => useOrderHistory())
    expect(fetch).toHaveBeenCalledWith('/api/pesanan/riwayat', expect.anything())
    expect(view.result.current.state).toBe('loading')
    await reply(0, ok(['a'], 'a'))
    expect(fetch).toHaveBeenLastCalledWith('/api/pesanan/riwayat?after=a', expect.anything())
    expect(view.result.current.state).toBe('loading')
    expect(ids(view)).toEqual([])
    await reply(1, ok(['b'], 'b'))
    expect(fetch).toHaveBeenLastCalledWith('/api/pesanan/riwayat?after=b', expect.anything())
    await reply(2, ok(['c']))
    expect(view.result.current.state).toBe('ready')
    expect(ids(view)).toEqual(['a', 'b', 'c'])
    expect(requests).toHaveLength(3)
  })

  it.each([
    ['an expired login redirected to the login page', { ok: true, redirected: true, json: async () => ({ rows: [] }) }],
    ['a refused request', { ok: false, redirected: false, json: async () => ({}) }],
    ['a reply that is not JSON', { ok: true, redirected: false, json: async () => { throw new SyntaxError() } }],
  ])('reports %s, and retry recovers', async (_, response) => {
    const view = renderHook(() => useOrderHistory())
    await reply(0, response)
    expect(view.result.current.state).toBe('error')
    act(() => view.result.current.retry())
    expect(view.result.current.state).toBe('loading')
    await reply(1, ok(['a']))
    expect(view.result.current.state).toBe('ready')
  })

  it('ignores a change to a Diproses order it does not hold', async () => {
    const view = await loaded(['a'])
    act(() => {
      view.result.current.setNeeded(true)
      view.result.current.handleSignal(signal('UPDATE', 'x', 'diproses'))
    })
    await wait(300)
    expect(requests).toHaveLength(1)
  })

  it.each([
    ['an order is finished', signal('UPDATE', 'x', 'selesai')],
    ['an order it holds is reopened', signal('UPDATE', 'a', 'diproses')],
    ['an order is deleted', signal('DELETE', 'a')],
  ])('waits until needed when %s', async (_, s) => {
    const view = await loaded(['a'])
    act(() => view.result.current.handleSignal(s))
    await wait(300)
    expect(requests).toHaveLength(1)
    act(() => view.result.current.setNeeded(true))
    expect(requests).toHaveLength(2)
  })

  it('reloads once for a burst while needed, keeping the rows on screen', async () => {
    const view = await loaded(['a', 'b'])
    act(() => view.result.current.setNeeded(true))
    act(() => {
      view.result.current.handleSignal(signal('UPDATE', 'x', 'selesai'))
      view.result.current.handleSignal(signal('UPDATE', 'y', 'selesai'))
    })
    await wait(300)
    expect(requests).toHaveLength(2)
    expect(ids(view)).toEqual(['a', 'b'])
    expect(view.result.current.state).toBe('ready')
  })

  it('never brings back an order deleted while a load was open', async () => {
    const view = renderHook(() => useOrderHistory())
    await reply(0, ok(['a'], 'a'))
    act(() => view.result.current.remove('a'))
    expect(requests[1].signal.aborted).toBe(true)
    await reply(1, ok(['b'], 'b'))
    expect(ids(view)).toEqual([])
    await wait(300)
    expect(requests).toHaveLength(3)
    expect(fetch).toHaveBeenLastCalledWith('/api/pesanan/riwayat', expect.anything())
    await reply(2, ok(['b']))
    expect(ids(view)).toEqual(['b'])
  })

  it('retries from the first page after a later page fails', async () => {
    const view = await loaded(['a', 'older'])
    act(() => view.result.current.retry())
    await reply(1, ok(['b'], 'b'))
    await reply(2, { ok: false })
    expect(view.result.current.state).toBe('error')
    expect(ids(view)).toEqual(['a', 'older'])
    act(() => view.result.current.retry())
    expect(fetch).toHaveBeenLastCalledWith('/api/pesanan/riwayat', expect.anything())
    await reply(3, ok(['b', 'c']))
    expect(ids(view)).toEqual(['b', 'c'])
  })

  it('drops a deleted row at once', async () => {
    const view = await loaded(['a', 'b'])
    act(() => view.result.current.remove('a'))
    expect(ids(view)).toEqual(['b'])
  })

  it('cancels when the page is left', async () => {
    const view = renderHook(() => useOrderHistory())
    view.unmount()
    expect(requests[0].signal.aborted).toBe(true)
  })
})
