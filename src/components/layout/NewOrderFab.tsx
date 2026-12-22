'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Plus, Lock } from 'lucide-react'
import type { UserRole } from '@/lib/types'

interface NewOrderFabProps {
  role: UserRole
  pesananLocked: boolean
}

// Brief: 56px pill, primary, floating glow — the glow is dropped below the
// `wide` breakpoint, where the FAB sits over denser stacked content.
const fabClass =
  'fixed right-4 bottom-4 z-20 inline-flex h-control-lg items-center gap-3 rounded-pill px-6 font-medium sm:right-6 sm:bottom-6'

export function NewOrderFab({ role, pesananLocked }: NewOrderFabProps) {
  const pathname = usePathname()
  if (pathname === '/pesanan/baru' || pathname === '/pesanan') return null

  const isLockedForHelper = role === 'helper' && pesananLocked

  if (isLockedForHelper) {
    return (
      <div
        title="Pembuatan pesanan baru sedang dikunci oleh pemilik"
        className={`${fabClass} cursor-not-allowed bg-badge-neutral text-muted-foreground select-none`}
      >
        <Lock className="size-icon" />
        Pesanan Baru
      </div>
    )
  }

  return (
    <Link
      href="/pesanan/baru"
      className={`${fabClass} bg-primary text-primary-foreground shadow-floating transition-colors hover:bg-primary-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-wide:shadow-none`}
    >
      <Plus className="size-icon" />
      Pesanan Baru
    </Link>
  )
}
