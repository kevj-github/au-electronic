export const SAVE_FAILED = 'Gagal menyimpan. Periksa koneksi lalu coba lagi.'

let pending = 0

function warnBeforeLeaving(event: BeforeUnloadEvent) {
  event.preventDefault()
}

/**
 * Run a save whose result is already on screen.
 *
 * Never rejects: inside a transition, an uncaught rejection (a lost connection)
 * would replace the page with the error screen. Until the last save settles,
 * closing or reloading the tab asks first, because Next.js sends a browser's
 * actions one at a time and queued ones would be lost.
 */
export async function saveSafely(
  save: () => Promise<{ error?: string } | undefined>,
): Promise<{ error?: string }> {
  if (pending++ === 0) window.addEventListener('beforeunload', warnBeforeLeaving)
  try {
    return (await save()) ?? {}
  } catch {
    return { error: SAVE_FAILED }
  } finally {
    if (--pending === 0) window.removeEventListener('beforeunload', warnBeforeLeaving)
  }
}
