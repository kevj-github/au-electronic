import { describe, expect, it, vi } from 'vitest'
import { SAVE_FAILED, saveSafely } from './pending-saves'

const closeTab = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe('saveSafely', () => {
  it('passes on the result, and treats no result as success', async () => {
    expect(await saveSafely(async () => ({ error: 'x' }))).toEqual({ error: 'x' })
    expect(await saveSafely(async () => undefined)).toEqual({})
  })

  it('turns a lost connection into an error message', async () => {
    expect(await saveSafely(async () => { throw new TypeError('fetch failed') })).toEqual({ error: SAVE_FAILED })
  })

  it('warns before the tab closes until the last save settles', async () => {
    const finish: Array<() => void> = []
    const hold = () => saveSafely(() => new Promise((r) => { finish.push(() => r({})) }))
    expect(closeTab()).toBe(false)
    const first = hold()
    const second = hold()
    finish[0]()
    await first
    expect(closeTab()).toBe(true)
    finish[1]()
    await second
    expect(closeTab()).toBe(false)
  })

  it('stops warning after a failed save', async () => {
    await saveSafely(vi.fn().mockRejectedValue(new Error()))
    expect(closeTab()).toBe(false)
  })
})
