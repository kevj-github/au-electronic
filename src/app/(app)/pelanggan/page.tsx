import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/request-cache'

export const metadata: Metadata = { title: 'Pelanggan' }
import { RealtimeRefresh } from '@/components/realtime/RealtimeRefresh'
import { PelangganList } from '@/components/pelanggan/PelangganList'
import { Button } from '@/components/ui/button'
import type { Pelanggan } from '@/lib/types'
import { PageHeader } from '@/components/ui/page-header'

/** See PESANAN_LIST_LIMIT in pesanan/page.tsx — same rationale, same cap. */
const PELANGGAN_LIST_LIMIT = 500

export default async function PelangganPage() {
  const supabase = await createClient()

  // User check and pelanggan list are independent — run in parallel.
  // Bounded for the same reason as the order list: PostgREST silently truncates
  // at 1000 rows, and `count: 'exact'` keeps the header accurate if that ever
  // bites. PelangganList searches and paginates client-side over what it gets.
  const [user, { data: pelangganList, count: pelangganCount }] = await Promise.all([
    getCurrentUser(),
    supabase
      .from('pelanggan')
      .select('*', { count: 'exact' })
      .order('nama')
      .limit(PELANGGAN_LIST_LIMIT)
      .returns<Pelanggan[]>(),
  ])
  if (!user) redirect('/login')
  if (user.role !== 'owner') redirect('/pesanan')

  const listTruncated = (pelangganCount ?? 0) > (pelangganList?.length ?? 0)

  return (
    <div className="space-y-6">
      <RealtimeRefresh table="pelanggan" />
      <PageHeader
        title="Pelanggan"
        description={
          <>
            {pelangganCount ?? pelangganList?.length ?? 0} pelanggan terdaftar
            {listTruncated && ` — menampilkan ${pelangganList?.length ?? 0}`}
          </>
        }
        actions={
          <Button nativeButton={false} render={<Link href="/pelanggan/baru" />}>
            + Tambah Pelanggan
          </Button>
        }
      />
      <PelangganList pelangganList={pelangganList ?? []} truncated={listTruncated} />
    </div>
  )
}
