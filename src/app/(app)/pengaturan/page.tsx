import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/request-cache'

export const metadata: Metadata = { title: 'Pengaturan' }
import { RealtimeRefresh } from '@/components/realtime/RealtimeRefresh'
import { AddHelperForm } from '@/components/pengaturan/AddHelperForm'
import { DeleteHelperButton } from '@/components/pengaturan/DeleteHelperButton'
import { PesananLockToggle } from '@/components/pengaturan/PesananLockToggle'
import { EpsonPrinterSetting } from '@/components/pengaturan/EpsonPrinterSetting'
import { ClearAllButton } from '@/components/pengaturan/ClearAllButton'
import { clearAllPesanan, clearAllPelanggan } from '@/app/(app)/pengaturan/actions'
import type { User } from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { PageHeader, SectionTitle } from '@/components/ui/page-header'
import { Panel, PanelLabel } from '@/components/ui/panel'
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export default async function PengaturanPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (user.role !== 'owner') redirect('/pesanan')

  const supabase = await createClient()
  const [{ data: userList }, { data: lockSetting }, { data: epsonSetting }] = await Promise.all([
    supabase.from('users').select('*').order('created_at', { ascending: true }).returns<User[]>(),
    supabase.from('settings').select('value').eq('key', 'pesanan_locked').single<{ value: string }>(),
    supabase.from('settings').select('value').eq('key', 'epson_printer_name').single<{ value: string }>(),
  ])
  const pesananLocked = lockSetting?.value === 'true'
  const epsonPrinterName = epsonSetting?.value ?? ''

  return (
    <div className="space-y-6">
      <RealtimeRefresh table="users" />
      <PageHeader title="Pengaturan" description="Kelola akun owner dan helper toko." />

      <div className="grid gap-6 wide:grid-cols-[minmax(0,1fr)_var(--size-side-column)] wide:items-start">
        <div className="space-y-6">
          <section className="space-y-3">
            <SectionTitle>Daftar Akun</SectionTitle>
            <TableCard>
              <Table>
                <TableHeader>
                  <tr>
                    <TableHead>Nama</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Peran</TableHead>
                    <TableHead align="end"><span className="sr-only">Aksi</span></TableHead>
                  </tr>
                </TableHeader>
                <TableBody>
                  {(userList ?? []).map((u) => (
                    <TableRow key={u.id}>
                      <TableCell cell="primary" className="font-medium">{u.nama}</TableCell>
                      <TableCell label="Email" className="text-muted-foreground wrap-anywhere">
                        {u.email}
                      </TableCell>
                      <TableCell label="Peran">
                        <Badge variant={u.role === 'owner' ? 'default' : 'neutral'}>
                          {u.role === 'owner' ? 'Owner' : 'Helper'}
                        </Badge>
                      </TableCell>
                      <TableCell cell="action" align="end">
                        {u.role === 'helper' && <DeleteHelperButton userId={u.id} />}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableCard>
          </section>

          <Panel>
            <PanelLabel>Tambah Akun</PanelLabel>
            <AddHelperForm />
          </Panel>
        </div>

        <aside className="space-y-6">
          <Panel>
            <PanelLabel>Kontrol Pesanan</PanelLabel>
            <PesananLockToggle locked={pesananLocked} />
          </Panel>

          <Panel>
            <PanelLabel>Printer</PanelLabel>
            <EpsonPrinterSetting name={epsonPrinterName} />
          </Panel>

          <Panel className="border-danger/40">
            <div>
              <PanelLabel className="text-danger">Hapus Data</PanelLabel>
              <p className="mt-1 text-muted-foreground">
                Tindakan ini permanen dan tidak dapat dibatalkan.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <ClearAllButton
                label="Hapus Semua Pesanan"
                description="Semua pesanan beserta item dan pembayarannya akan dihapus permanen dari database."
                action={clearAllPesanan}
              />
              <ClearAllButton
                label="Hapus Semua Pelanggan"
                description="Semua data pelanggan akan dihapus. Pesanan yang terhubung akan tetap ada namun tidak lagi tertaut ke pelanggan."
                action={clearAllPelanggan}
              />
            </div>
          </Panel>
        </aside>
      </div>
    </div>
  )
}
