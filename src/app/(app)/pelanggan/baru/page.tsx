import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/supabase/request-cache'
import { PelangganForm } from '@/components/pelanggan/PelangganForm'
import { PageHeader } from '@/components/ui/page-header'

export default async function PelangganBaruPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (user.role !== 'owner') redirect('/pelanggan')

  return (
    <div className="space-y-6">
      <PageHeader title="Tambah Pelanggan Baru" />
      <PelangganForm />
    </div>
  )
}
