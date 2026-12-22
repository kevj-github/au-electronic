import { AlertTriangle } from 'lucide-react'
import { TanggalPengirimanEditor } from '@/components/pesanan/TanggalPengirimanEditor'
import { PengirimanEditor } from '@/components/pesanan/PengirimanEditor'
import { CollyEditor } from '@/components/pesanan/CollyEditor'
import { StatusBadge } from '@/components/pesanan/StatusBadge'
import { StatusTransitionButtons } from '@/components/pesanan/StatusTransitionButtons'
import { DocumentButtons } from '@/components/pesanan/DocumentButtons'
import { Badge } from '@/components/ui/badge'
import { Field, MetaList, Panel, PanelLabel } from '@/components/ui/panel'
import type { InvoiceData } from '@/lib/invoice-data'
import type { StatusPesanan } from '@/lib/types'

export interface OrderHeadProps {
  pesanan: {
    id: string
    kode_pesanan: string
    status: StatusPesanan
    tanggal_pengiriman: string | null
    pengiriman: string | null
    colly: number | null
  }
  namaPelanggan: string
  tanggalPesanan: string
  pelangganMeta: Array<{ label: string; value: string; mono?: boolean }>
  isOwner: boolean
  statusLocked: boolean
  belumDicekCount: number
  hargaBelumDiisiCount: number
  invoiceData: InvoiceData | null
  nextStatuses: StatusPesanan[]
  statusLabel: Record<StatusPesanan, string>
}

/**
 * The pesanan detail header. Layout per breakpoint lives in `.order-head` in
 * globals.css; children opt in with `data-area` / `data-field`. Keep layout
 * utility classes off those elements: `.order-head` is in the components layer,
 * so any utility (`flex`, `grid`, …) on an area silently beats it.
 */
export function OrderHead({
  pesanan,
  namaPelanggan,
  tanggalPesanan,
  pelangganMeta,
  isOwner,
  statusLocked,
  belumDicekCount,
  hargaBelumDiisiCount,
  invoiceData,
  nextStatuses,
  statusLabel,
}: OrderHeadProps) {
  return (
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

      {/* Tablet/phone: the customer card replaces the order code. The area is
          a bare wrapper: `.order-head` toggles its display, and a utility class
          on the same element (Panel's `flex`) would override it. */}
      <div data-area="customer">
      <Panel aria-label="Pelanggan">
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
      </div>

      {isOwner && (
        <div data-area="shipping">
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
          <Field label="Colly" data-field="colly">
            <CollyEditor pesananId={pesanan.id} initialValue={pesanan.colly} locked={statusLocked} />
          </Field>
        </div>
      )}

      {isOwner && (belumDicekCount > 0 || hargaBelumDiisiCount > 0) && (
        <div data-area="warn" role="status">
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
        <div data-area="actions">
          {invoiceData && <DocumentButtons pesananId={pesanan.id} data={invoiceData} />}
          <StatusTransitionButtons
            pesananId={pesanan.id}
            nextStatuses={nextStatuses}
            statusLabel={statusLabel}
          />
        </div>
      )}
    </section>
  )
}
