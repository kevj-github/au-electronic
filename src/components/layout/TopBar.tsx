'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { DayNightSwitch } from './DayNightSwitch'

interface TopBarProps {
  title: string
}

/**
 * Brand bar. On desktop it scrolls away, per the brief, so lists get the whole
 * screen. On tablet/phone (and any touch screen) the menu button is fixed at
 * the top-left, so there the bar is sticky: the button always sits on the bar
 * instead of floating over scrolled content.
 */
export function TopBar({ title }: TopBarProps) {
  const router = useRouter()

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <header className="flex h-topbar max-tablet:sticky max-tablet:top-0 max-tablet:z-20 pointer-coarse:sticky pointer-coarse:top-0 pointer-coarse:z-20 items-center justify-between gap-2 border-b border-border bg-background px-6 max-tablet:pr-4 max-tablet:pl-[calc(var(--space-6)+var(--size-control-height))] pointer-coarse:pl-[calc(var(--space-6)+var(--size-control-height))]">
      <Link
        href="/pesanan"
        className="rounded-sm font-semibold tracking-tight text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {title}
      </Link>
      <div className="flex shrink-0 items-center gap-2">
        <DayNightSwitch />
        <Button variant="ghost" size="sm" onClick={handleLogout}>
          Keluar
        </Button>
      </div>
    </header>
  )
}
