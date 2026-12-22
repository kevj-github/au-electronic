'use client'

import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'

interface TopBarProps {
  title: string
}

/**
 * Brand bar. Deliberately not sticky: per the brief it scrolls away, so it only
 * shows at the very top and lists get the whole screen. On tablet/phone (and
 * any touch screen) it leaves room on the left for the fixed menu button.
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
    <header className="flex h-topbar items-center justify-between gap-2 border-b border-border bg-background px-6 max-tablet:pr-4 max-tablet:pl-[calc(var(--space-6)+var(--size-control-height))] pointer-coarse:pl-[calc(var(--space-6)+var(--size-control-height))]">
      <span className="font-semibold tracking-tight text-primary">{title}</span>
      <Button variant="ghost" size="sm" onClick={handleLogout}>
        Keluar
      </Button>
    </header>
  )
}
