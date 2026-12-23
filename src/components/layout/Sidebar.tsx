'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ClipboardList, Users, LayoutDashboard, Settings, Menu } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { UserRole } from '@/lib/types'

interface NavItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  roles: UserRole[]
}

const navItems: NavItem[] = [
  { href: '/pesanan', label: 'Pesanan', icon: ClipboardList, roles: ['owner', 'helper'] },
  { href: '/pelanggan', label: 'Pelanggan', icon: Users, roles: ['owner'] },
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['owner'] },
  { href: '/pengaturan', label: 'Pengaturan', icon: Settings, roles: ['owner'] },
]

interface SidebarProps {
  role: UserRole
  nama: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Overlay navigation in frosted primary glass (brief: "Overlay sidebar").
 *
 * It never takes layout width — pages use the full viewport. It slides in:
 *  - on desktop, when the pointer rests on the 16px strip at the left edge
 *    (the `peer/nav` element), and stays while the pointer is over it;
 *  - when anything inside it has keyboard focus (`has-focus-visible`, not
 *    `focus-within`: a mouse click on a link focuses it too, which would keep
 *    the panel pinned open after navigating);
 *  - when `open` is set by the menu button, which shows on tablet/phone and on
 *    any coarse pointer — a touch screen wider than the breakpoint has no
 *    hover, so without it the panel would be unreachable.
 */
export function Sidebar({ role, nama, open, onOpenChange }: SidebarProps) {
  const pathname = usePathname()

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      onOpenChange(false)
      const active = document.activeElement
      if (active instanceof HTMLElement && active.closest('#app-sidebar')) active.blur()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onOpenChange])

  return (
    <>
      {/* Desktop hover strip. Must precede the aside: it drives it as `peer/nav`. */}
      <div
        aria-hidden="true"
        onClick={() => onOpenChange(true)}
        className={cn(
          'peer/nav fixed inset-y-0 left-0 z-29 w-4 max-tablet:hidden pointer-coarse:hidden',
          "after:absolute after:top-1/2 after:left-0 after:h-control-lg after:w-1 after:-translate-y-1/2 after:rounded-r-pill after:bg-primary/45 after:transition-opacity after:content-['']",
          'hover:after:opacity-0',
          open && 'after:opacity-0',
        )}
      />
      {open && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-25 bg-foreground/25 dark:bg-scrim"
          onClick={() => onOpenChange(false)}
        />
      )}
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-label={open ? 'Tutup menu' : 'Buka menu'}
        aria-controls="app-sidebar"
        aria-expanded={open}
        className="glass-primary fixed top-3 left-3 z-28 hidden size-control cursor-pointer place-items-center rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-accent max-wide:shadow-none max-tablet:grid pointer-coarse:grid"
      >
        <Menu className="size-icon" />
      </button>
      <aside
        id="app-sidebar"
        aria-label="Navigasi"
        className={cn(
          'glass-primary fixed top-3 bottom-3 left-3 z-30 flex w-[min(var(--size-sidebar),calc(100vw_-_var(--space-6)))] flex-col overflow-y-auto rounded-card transition-transform',
          '-translate-x-[calc(100%_+_var(--space-6))] hover:translate-x-0 has-focus-visible:translate-x-0 peer-hover/nav:translate-x-0',
          open && 'translate-x-0',
        )}
      >
        <div className="flex h-topbar flex-none flex-col justify-center border-b border-sidebar-border p-4">
          <span className="font-semibold tracking-tight">AU Electronic</span>
          <span className="text-caption text-sidebar-foreground/75">{nama}</span>
        </div>
        <nav aria-label="Menu utama" className="flex flex-col gap-1 px-2 py-3">
          {navItems
            .filter((item) => item.roles.includes(role))
            .map((item) => {
              const Icon = item.icon
              const active = pathname === item.href || pathname.startsWith(item.href + '/')
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => onOpenChange(false)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-card p-3 transition-colors hover:bg-sidebar-foreground/16 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sidebar-ring',
                    active && 'bg-sidebar-accent font-medium',
                  )}
                >
                  <Icon className="size-icon" />
                  {item.label}
                </Link>
              )
            })}
        </nav>
      </aside>
    </>
  )
}
