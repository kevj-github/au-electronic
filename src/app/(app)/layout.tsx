import { redirect } from 'next/navigation'
import { AppShell } from '@/components/layout/AppShell'
import { getCurrentUser, getPesananLocked } from '@/lib/supabase/request-cache'
import { MessageScreen } from '@/components/ui/message-screen'

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [user, pesananLocked] = await Promise.all([
    getCurrentUser(),
    getPesananLocked(),
  ])

  if (!user) redirect('/login')

  if (user.role !== 'owner' && pesananLocked) {
    return (
      <MessageScreen
        fullscreen
        title="Sistem Terkunci"
        description="Pemilik telah mengunci akses. Hubungi pemilik untuk membuka kunci."
      />
    )
  }

  return (
    <AppShell role={user.role} nama={user.nama} pesananLocked={pesananLocked}>
      {children}
    </AppShell>
  )
}
