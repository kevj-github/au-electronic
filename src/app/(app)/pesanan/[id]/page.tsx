import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { AlertTriangle, Check } from 'lucide-react'
import { format } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser, getPesananLocked } from '@/lib/supabase/request-cache'
import { RealtimeRefresh } from '@/components/realtime/RealtimeRefresh'
import { TanggalPengirimanEditor } from '@/components/pesanan/TanggalPengirimanEditor'
import { PengirimanEditor } from '@/components/pesanan/PengirimanEditor'
import { CollyEditor } from '@/components/pesanan/CollyEditor'
import { StatusBadge } from '@/components/pesanan/StatusBadge'
import { StatusTransitionButtons } from '@/components/pesanan/StatusTransitionButtons'
import { DocumentButtons } from '@/components/pesanan/DocumentButtons'
import { PaymentModal } from '@/components/pesanan/PaymentModal'
import { DeletePaymentButton } from '@/components/pesanan/DeletePaymentButton'
import { ItemsSection } from '@/components/pesanan/ItemsSection'
import { ResetChecklistButton } from '@/components/pesanan/ResetChecklistButton'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SectionTitle } from '@/components/ui/page-header'
import { Field, MetaList, Panel, PanelHead, PanelLabel, PanelRule } from '@/components/ui/panel'
import { buildInvoiceData, type InvoiceData } from '@/lib/invoice-data'
import { DETAIL_ITEM_COLUMNS, itemsEmbed, pembayaranEmbed } from '@/lib/pesanan-select'
import { formatRupiah, hitungSaldo } from '@/lib/utils'
import type { Pesanan, ItemPesananHelper, ItemPesananOwner, PembayaranOwner, Pelanggan, StatusPesanan } from '@/lib/types'

type HelperItem = Pick<ItemPesananHelper, 'id' | 'nama_barang' | 'qty' | 'diambil_oleh_helper' | 'jumlah_diambil'>
type OwnerItem = ItemPesananOwner

type PesananDetail = Omit<Pesanan, 'pelanggan' | 'items' | 'pembayaran'> & {
  pelanggan: Pelanggan | null
  items: HelperItem[] | OwnerItem[]
  pembayaran: PembayaranOwner[]
}

const statusTransitions: Record<StatusPesanan, StatusPesanan[]> = {
  diproses: ['selesai', 'dibatalkan'],
  // Owner can reopen a completed order back to "diproses" (e.g. to edit items).
  selesai: ['diproses'],
  dibatalkan: [],
}

// These label the status-transition buttons, so each is phrased as the action
// that will happen. "diproses" is only ever a transition target when reopening
// a completed order, so it reads "Buka Kembali" rather than the status name.
const statusLabel: Record<StatusPesanan, string> = {
  diproses: 'Buka Kembali',
  selesai: 'Selesai',
  dibatalkan: 'Batalkan',
}

export default async function PesananDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const isOwner = user.role === 'owner'

  const supabase = await createClient()

  // Helpers never get price/payment data fetched into the RSC payload at all —
  // not just hidden in the UI. requireOwner/RLS still back this up server-side.
  // Source and per-role item columns come from lib/pesanan-select, which is
  // where the "owner reads the views, helper asks for no priced column" rule
  // lives and is tested.
  //
  // Each branch names its own column list rather than sharing a precomputed
  // `itemsSelect`. That variable was the union of both lists, so on the helper
  // branch its type still included the owner's `harga_satuan, subtotal` — the
  // two stayed in step only because `isOwner` happened to be read consistently
  // on both lines. `itemsEmbed`'s helper overload rejects that union outright,
  // which is the guarantee working: the correct pairing is now enforced rather
  // than merely intended.
  //
  // Helpers see nama + alamat but not telepon (owner-only); don't fetch the
  // columns they can't see (defense-in-depth — same rule as the price columns).
  const pesananSelect = isOwner
    ? `*, pelanggan(*), ${itemsEmbed(true, DETAIL_ITEM_COLUMNS.owner)}, ${pembayaranEmbed('*')}`
    : `*, pelanggan(nama, alamat), ${itemsEmbed(false, DETAIL_ITEM_COLUMNS.helper)}`

  // Fetch pesanan and lock setting in parallel.
  const [{ data: pesanan }, pesananLocked] = await Promise.all([
    supabase
      .from('pesanan')
      .select(pesananSelect)
      .eq('id', id)
      .single<PesananDetail>(),
    getPesananLocked(),
  ])

  if (!pesanan) notFound()

  // Without an explicit order, Postgres row order is not guaranteed to stay
  // put across queries — an UPDATE (e.g. toggling a checklist) can shift a
  // row's physical position, making items appear to reorder in the list on
  // every checkbox tick. Sort alphabetically by item name (ascending) for a
  // predictable order; fall back to id as a tiebreaker so duplicate names stay
  // stable and only reorder when items are actually added/removed. This mirrors
  // the ordering used in the PDF/Epson documents (see buildInvoiceData).
  pesanan.items = [...pesanan.items].sort(
    (a, b) =>
      a.nama_barang.localeCompare(b.nama_barang, 'id', { sensitivity: 'base' }) ||
      a.id.localeCompare(b.id),
  )

  const statusLocked = pesanan.status !== 'diproses'
  const isLocked = statusLocked || (!isOwner && pesananLocked)
  const ownerItems = isOwner ? (pesanan.items as OwnerItem[]) : []
  const pembayaranList = pesanan.pembayaran ?? []
  const totalPesanan = ownerItems.reduce((s, i) => s + i.subtotal, 0)
  const totalDibayar = pembayaranList.reduce((s, p) => s + p.jumlah, 0)
  const { sisaTagihan } = hitungSaldo(totalPesanan, totalDibayar)
  const nextStatuses = statusTransitions[pesanan.status] ?? []

  const diambilCount = pesanan.items.filter((i) => i.diambil_oleh_helper).length
  const dicekCount = ownerItems.filter((i) => i.dicek_oleh_owner).length
  const totalItems = pesanan.items.length

  const invoiceData: InvoiceData | null = isOwner
    ? buildInvoiceData({
        kode_pesanan: pesanan.kode_pesanan,
        created_at: pesanan.created_at,
        tanggal_pengiriman: pesanan.tanggal_pengiriman,
        pengiriman: pesanan.pengiriman,
        colly: pesanan.colly,
        nama_pelanggan: pesanan.nama_pelanggan,
        pelanggan: pesanan.pelanggan,
        items: ownerItems,
        pembayaran: pembayaranList,
        catatan: pesanan.catatan,
      })
    : null

  // Items passed to client components — no price data for helpers
  const sectionItems = pesanan.items.map((item) => {
    if (isOwner) {
      const o = item as OwnerItem
      return {
        id: o.id,
        nama_barang: o.nama_barang,
        qty: o.qty,
        jumlah_diambil: o.jumlah_diambil,
        dicek_oleh_owner: o.dicek_oleh_owner,
        harga_satuan: o.harga_satuan,
        subtotal: o.subtotal,
        harga_otomatis: o.harga_otomatis,
      }
    }
    return {
      id: item.id,
      nama_barang: item.nama_barang,
      qty: item.qty,
      jumlah_diambil: item.jumlah_diambil,
    }
  })

  const namaPelanggan = pesanan.pelanggan?.nama ?? pesanan.nama_pelanggan ?? '—'
  const tanggalPesanan = format(new Date(pesanan.created_at), 'd MMMM yyyy', { locale: idLocale })
  // Helpers never receive telepon (it is not in their select), so it can only
  // appear for owners.
  const pelangganMeta = [
    ...(isOwner && pesanan.pelanggan?.telepon
      ? [{ label: 'Telepon', value: pesanan.pelanggan.telepon, mono: true }]
      : []),
    ...(pesanan.pelanggan?.alamat ? [{ label: 'Wilayah', value: pesanan.pelanggan.alamat }] : []),
  ]
  // Same rule the documents use: an item counts as unpriced at harga ≤ 0.
  const hargaBelumDiisiCount = invoiceData
    ? invoiceData.items.filter((item) => item.hargaSatuan <= 0).length
    : 0
  const belumDicekCount = totalItems - dicekCount
  const belumAdaHarga = totalPesanan === 0 && pembayaranList.length === 0

  return (
    <div className="flex flex-col gap-6">
      <RealtimeRefresh table="pesanan" filter={{ column: 'id', value: pesanan.id }} />

      {/* Header — see `.order-head` in globals.css for the responsive grid. */}
      <section className="order-head" aria-label="Ringkasan pesanan">
        <div data-area="title">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-heading-page font-bold tracking-tight wrap-anywhere">
              {pesanan.kode_pesanan}
            </h1>
            <StatusBadge status={pesanan.status} />
          </div>
          <p className="mt-1 text-muted-foreground">{tanggalPesanan}</p>
        </div>

        {/* Tablet/phone: the customer card replaces the order code. */}
        <Panel data-area="customer" aria-label="Pelanggan">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <PanelLabel>Pelanggan</PanelLabel>
            <StatusBadge status={pesanan.status} />
          </div>
          <h1 className="text-heading-section font-medium">{namaPelanggan}</h1>
          <p className="text-muted-foreground">
            <span className="font-mono">{pesanan.kode_pesanan}</span> · {tanggalPesanan}
          </p>
          <MetaList items={pelangganMeta} />
        </Panel>

        {isOwner && (
          <div data-area="shipping" className="flex flex-wrap gap-4">
            <Field label="Tgl. Pengiriman" data-field="date">
              <TanggalPengirimanEditor
                pesananId={pesanan.id}
                initialValue={pesanan.tanggal_pengiriman}
                locked={statusLocked}
              />
            </Field>
            <Field label="Pengiriman" data-field="ship">
              <PengirimanEditor
                pesananId={pesanan.id}
                initialValue={pesanan.pengiriman}
                locked={statusLocked}
              />
            </Field>
            <Field label="Colly" data-field="colly" className="w-field-narrow">
              <CollyEditor pesananId={pesanan.id} initialValue={pesanan.colly} locked={statusLocked} />
            </Field>
          </div>
        )}

        {isOwner && (belumDicekCount > 0 || hargaBelumDiisiCount > 0) && (
          <div data-area="warn" className="flex flex-wrap gap-2" role="status">
            {belumDicekCount > 0 && (
              <Badge variant="warning">
                <AlertTriangle />
                {belumDicekCount} item belum dicek.
              </Badge>
            )}
            {hargaBelumDiisiCount > 0 && (
              <Badge variant="warning">
                <AlertTriangle />
                Ada {hargaBelumDiisiCount} item yang harga satuannya belum diisi.
              </Badge>
            )}
          </div>
        )}

        {isOwner && (
          <div
            data-area="actions"
            className="flex flex-wrap items-center gap-x-3 gap-y-2 [&>button]:max-sm:flex-[1_1_var(--size-field-basis)]"
          >
            {invoiceData && <DocumentButtons pesananId={pesanan.id} data={invoiceData} />}
            <StatusTransitionButtons
              pesananId={pesanan.id}
              nextStatuses={nextStatuses}
              statusLabel={statusLabel}
            />
          </div>
        )}
      </section>

      <div className="grid items-start gap-6 wide:grid-cols-[minmax(0,1fr)_var(--size-side-column)]">
        {/* Line items */}
        <section aria-labelledby="items-title" className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <SectionTitle id="items-title">Item Pesanan</SectionTitle>
            <div className="flex flex-wrap gap-x-6 gap-y-2 max-sm:w-full max-sm:flex-col">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground">
                  {diambilCount}/{totalItems} diambil dari etalase
                </span>
                {!isLocked && (
                  <ResetChecklistButton
                    pesananId={pesanan.id}
                    target="helper"
                    label="Reset Diambil"
                    confirmTitle="Reset checklist pengambilan?"
                    confirmDescription="Semua tanda centang pengambilan dari etalase akan dihapus."
                  />
                )}
              </div>
              {isOwner && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground">
                    {dicekCount}/{totalItems} dicek pemilik
                  </span>
                  {!statusLocked && (
                    <ResetChecklistButton
                      pesananId={pesanan.id}
                      target="owner"
                      label="Reset Dicek"
                      confirmTitle="Reset checklist pemeriksaan pemilik?"
                      confirmDescription="Semua tanda centang pemeriksaan pemilik akan dihapus."
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          <ItemsSection
            pesananId={pesanan.id}
            items={sectionItems}
            isOwner={isOwner}
            isLocked={isLocked}
            priceEditable={isOwner && !statusLocked}
          />
        </section>

        <aside className="flex flex-col gap-4 wide:sticky wide:top-6">
          {/* Wide screens only — below `wide` the header's customer card shows this. */}
          <Panel aria-labelledby="cust-title" className="max-wide:hidden">
            <PanelLabel id="cust-title">Pelanggan</PanelLabel>
            <p className="text-heading-section font-medium">{namaPelanggan}</p>
            <MetaList items={pelangganMeta} />
          </Panel>

          {/* Payment recording — owner only */}
          {isOwner && (
            <Panel aria-labelledby="pay-title">
              <PanelHead>
                <SectionTitle id="pay-title">Pembayaran</SectionTitle>
                {sisaTagihan > 0 && (
                  <PaymentModal pesananId={pesanan.id} sisaTagihan={sisaTagihan} />
                )}
              </PanelHead>
              {pembayaranList.length === 0 ? (
                <p className="text-muted-foreground">Belum ada pembayaran.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {pembayaranList.map((p) => (
                    <li key={p.id} className="flex items-start justify-between gap-3">
                      <span className="min-w-0 text-muted-foreground">
                        {format(new Date(p.dibayar_pada), 'd MMM yyyy', { locale: idLocale })} ·{' '}
                        {p.metode}
                        {p.catatan ? ` · ${p.catatan}` : ''}
                      </span>
                      <span className="flex shrink-0 items-center gap-3">
                        <span className="font-mono">{formatRupiah(p.jumlah)}</span>
                        <DeletePaymentButton pembayaranId={p.id} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <PanelRule>
                <span className="font-medium">Sisa Tagihan</span>
                {/* An order with no prices yet is not "Lunas" — see CLAUDE.md. */}
                {belumAdaHarga ? (
                  <span className="text-muted-foreground">Belum ada harga</span>
                ) : sisaTagihan === 0 ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-success">
                    <Check className="size-4" /> Lunas
                  </span>
                ) : (
                  <span className="font-mono text-heading-section font-semibold">
                    {formatRupiah(sisaTagihan)}
                  </span>
                )}
              </PanelRule>
            </Panel>
          )}

          {pesanan.catatan && (
            <Panel aria-labelledby="note-title">
              <PanelLabel id="note-title">Catatan</PanelLabel>
              <p className="whitespace-pre-line">{pesanan.catatan}</p>
            </Panel>
          )}

          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/pesanan" />}
            className="self-start"
          >
            ← Kembali
          </Button>
        </aside>
      </div>
    </div>
  )
}
