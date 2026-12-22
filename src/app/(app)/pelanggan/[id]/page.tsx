import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/request-cache'
import { PelangganForm } from '@/components/pelanggan/PelangganForm'
import type { Pelanggan } from '@/lib/types'
import { PageHeader } from '@/components/ui/page-header'

export default async function EditPelangganPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  // Auth check and pelanggan fetch are independent — run in parallel.
  const [user, { data: pelanggan }] = await Promise.all([
    getCurrentUser(),
    supabase.from('pelanggan').select('*').eq('id', id).single<Pelanggan>(),
  ])
  if (!user) redirect('/login')
  if (user.role !== 'owner') redirect('/pelanggan')
  if (!pelanggan) notFound()

  return (
    <div className="space-y-6">
      <PageHeader title="Edit Pelanggan" />
      <PelangganForm pelanggan={pelanggan} />
    </div>
  )
}
