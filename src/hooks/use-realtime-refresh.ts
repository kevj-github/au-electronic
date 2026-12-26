'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

interface RealtimeRefreshFilter {
  column: string
  value: string
}

/**
 * What a change event is used for: deciding whether to refetch. Never render
 * these values — page content always comes from a role-aware server query.
 */
export interface RealtimeSignal {
  type: 'INSERT' | 'UPDATE' | 'DELETE'
  id: string | null
  status: string | null
  updatedAt: string | null
}

interface RealtimeRefreshOptions {
  /** `updated_at` of the row on screen. An event for that version is our own echo. */
  shownVersion?: string
  /** Called for every event, before the debounced refresh. */
  onSignal?: (signal: RealtimeSignal) => void
}

type EventPayload = {
  eventType?: string
  new?: Record<string, unknown>
  old?: Record<string, unknown>
}

function toSignal(payload?: EventPayload): RealtimeSignal {
  const type =
    payload?.eventType === 'INSERT' || payload?.eventType === 'DELETE' ? payload.eventType : 'UPDATE'
  // A deletion carries its id in `old`; `new` is empty.
  const row = (type === 'DELETE' ? payload?.old : payload?.new) ?? {}
  const text = (key: string) => (typeof row[key] === 'string' ? (row[key] as string) : null)
  return { type, id: text('id'), status: text('status'), updatedAt: text('updated_at') }
}

export function useRealtimeRefresh(
  table: string,
  filter?: RealtimeRefreshFilter,
  options?: RealtimeRefreshOptions,
) {
  const router = useRouter()
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Read when an event or timer fires, so a new version or callback never
  // tears down and resubscribes the channel.
  const optionsRef = useRef(options)
  useEffect(() => {
    optionsRef.current = options
  })

  useEffect(() => {
    let cancelled = false
    const supabase = createClient()
    const channelName = filter ? `${table}-${filter.column}-${filter.value}` : `${table}-all`
    let channel: ReturnType<typeof supabase.channel> | null = null

    // The browser client stores the session in cookies (@supabase/ssr), which
    // does not automatically forward the JWT to the Realtime socket. Without
    // this, the socket joins as `anon`, and RLS silently drops every change
    // event for tables whose SELECT policy requires an authenticated role.
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) supabase.realtime.setAuth(session.access_token)
    })

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return
      if (session?.access_token) supabase.realtime.setAuth(session.access_token)

      channel = supabase
        .channel(channelName)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table,
            ...(filter ? { filter: `${filter.column}=eq.${filter.value}` } : {}),
          },
          (payload: EventPayload) => {
            const signal = toSignal(payload)
            optionsRef.current?.onSignal?.(signal)
            if (timeoutRef.current) clearTimeout(timeoutRef.current)
            timeoutRef.current = setTimeout(() => {
              // Skip only an exact match on the raw text: a parsed Date drops
              // microseconds. Any doubt refreshes, which costs one extra load
              // instead of hiding another device's edit.
              const shown = optionsRef.current?.shownVersion
              if (signal.type !== 'DELETE' && shown && signal.updatedAt === shown) return
              router.refresh()
            }, 300)
          }
        )
        .subscribe()
    }).catch((error) => {
      console.error(`[useRealtimeRefresh] failed to start session for ${channelName}:`, error)
    })

    return () => {
      cancelled = true
      authListener.subscription.unsubscribe()
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      if (channel) supabase.removeChannel(channel)
    }
    // Depend on filter's *fields*, not the object. Callers pass an inline
    // literal (`filter={{ column: 'id', value: pesanan.id }}`), which is a new
    // identity every render — listing `filter` itself would tear down and
    // resubscribe the Realtime channel on every render. The fields are the only
    // parts read above, so this covers every real change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, filter?.column, filter?.value, router])
}
