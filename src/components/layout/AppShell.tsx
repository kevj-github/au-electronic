'use client'

import { useState } from 'react'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import { NewOrderFab } from './NewOrderFab'
import type { UserRole } from '@/lib/types'

interface AppShellProps {
  role: UserRole
  nama: string
  pesananLocked: boolean
  children: React.ReactNode
}

/**
 * Holds the sidebar's open state (shared by the menu button and the panel) and
 * lays out the full-width page: the sidebar overlays content rather than
 * taking a column. `pb-24` keeps the fixed "Pesanan Baru" FAB from covering
 * the last row of content.
 */
export function AppShell({ role, nama, pesananLocked, children }: AppShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="min-h-screen">
      <Sidebar role={role} nama={nama} open={sidebarOpen} onOpenChange={setSidebarOpen} />
      <div className="flex min-w-0 flex-col">
        <TopBar title="AU Electronic" />
        <main className="w-full flex-1 p-4 pb-24 sm:p-6 sm:pb-24">{children}</main>
      </div>
      <NewOrderFab role={role} pesananLocked={pesananLocked} />
    </div>
  )
}
