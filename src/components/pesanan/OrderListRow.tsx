'use client'

import { memo, useState, useTransition, type MouseEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'
import { Pencil } from 'lucide-react'
import { formatRupiah } from '@/lib/utils'
import { updateTanggalPengiriman } from '@/app/(app)/pesanan/actions'
import { lunasiPesanan } from '@/app/(app)/pesanan/[id]/payment-actions'
import { IconButton } from '@/components/ui/button'
import { TableCell, TableRow } from '@/components/ui/table'
import { DatePickerButton } from '@/components/ui/date-picker-button'
import { StatusBadge } from './StatusBadge'
import { DeletePesananButton } from './DeletePesananButton'
import type { OrderRow, TagihanState } from './order-row'

const shortDate = (iso: string) => format(new Date(iso), 'd MMM yyyy', { locale: idLocale })

/**
 * Renders a TagihanState. An order with no prices yet says so rather than
 * reading as "Lunas" — see `deriveOrderRow`.
 */
function TagihanText({ tagihan }: { tagihan: TagihanState }) {
  if (tagihan.kind === 'belum-ada-harga') {
    return <span className="font-sans text-xs text-muted-foreground">Belum ada harga</span>
  }
  if (tagihan.kind === 'sisa') return <>{formatRupiah(tagihan.amount)}</>
  return <span className="font-sans font-medium text-success">Lunas</span>
}

/**
 * The "Tgl. Pengiriman" cell with the brief's inline edit: a pencil that shows
 * on row hover (always, on touch/tablet) and opens a calendar. Saves straight through `updateTanggalPengiriman`, which is
 * owner-only and refuses orders that are no longer `diproses`, so the pencil is
 * only offered where that save can succeed.
 */
function DeliveryDateCell({
  pesananId,
  kode,
  value,
  editable,
}: {
  pesananId: string
  kode: string
  value: string | null
  editable: boolean
}) {
  const [pending, setPending] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Drop the optimistic value as soon as the server value moves (our own save
  // revalidating, or another device's save arriving via RealtimeRefresh) — the
  // same render-phase resync the detail page's editors use.
  const [prevValue, setPrevValue] = useState(value)
  if (value !== prevValue) {
    setPrevValue(value)
    setPending(null)
  }

  const shown = pending ?? value

  async function save(next: string) {
    if (next === value) return
    setPending(next)
    setSaving(true)
    setError(null)
    const result = await updateTanggalPengiriman(pesananId, next)
    setSaving(false)
    if (result.error) {
      setPending(null)
      setError(result.error)
    }
  }

  return (
    <TableCell label="Tgl. Pengiriman" className="text-muted-foreground">
      <span className="inline-flex items-center gap-1">
        {shown ? shortDate(shown) : <em>Belum ditentukan</em>}
        {editable && (
          <DatePickerButton
            value={shown}
            onChange={save}
            disabled={saving}
            label={`Ubah tanggal pengiriman ${kode}`}
            className="opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 max-lg:opacity-100 pointer-coarse:opacity-100"
          >
            <Pencil />
          </DatePickerButton>
        )}
      </span>
      {error && (
        <span role="alert" className="block text-xs text-danger">
          {error}
        </span>
      )}
    </TableCell>
  )
}

interface OrderTableRowProps {
  row: OrderRow
  isOwner: boolean
  /** Must keep its identity between renders, or it defeats the memo below. */
  onDeleted?: (id: string) => void
  onPaid?: (order: OrderRow['p']) => void
}

/**
 * One order. A single markup serves every width: the shared `Table` restacks it
 * into a card below the tablet breakpoint.
 *
 * The whole row opens the order (brief: "row-link"), but the real, focusable
 * link is the customer name — it carries the order code in its accessible name,
 * works with middle/ctrl-click and is what keyboard users tab to. The row's
 * click handler is a mouse convenience on top of it.
 */
function OrderTableRowImpl({
  row: {
    p,
    view: { diambilCount, totalItems, totalPesanan, tagihan },
  },
  isOwner,
  onDeleted,
  onPaid,
}: OrderTableRowProps) {
  const router = useRouter()
  const [paying, startPaying] = useTransition()
  const [paymentError, setPaymentError] = useState<string | null>(null)
  const href = `/pesanan/${p.id}`
  const nama = p.pelanggan?.nama ?? p.nama_pelanggan ?? '—'

  function handleRowClick(e: MouseEvent<HTMLTableRowElement>) {
    const target = e.target as HTMLElement
    // Clicks inside portalled popovers/dialogs bubble through React, not the DOM.
    if (!e.currentTarget.contains(target)) return
    if (target.closest('a, button, input, select, label, [data-cell="action"]')) return
    if (e.metaKey || e.ctrlKey) {
      window.open(href, '_blank', 'noopener')
      return
    }
    router.push(href)
  }

  function payBalance() {
    const tanggalBayar = format(new Date(), 'yyyy-MM-dd')
    setPaymentError(null)
    startPaying(async () => {
      try {
        const result = await lunasiPesanan(p.id, tanggalBayar)
        if (result.error) setPaymentError(result.error)
        else onPaid?.(p)
      } catch {
        setPaymentError('Gagal melunasi pesanan.')
      }
    })
  }

  return (
    <TableRow data-href={href} data-kode={p.kode_pesanan} onClick={handleRowClick} className="group/row">
      <TableCell cell="primary">
        <Link
          href={href}
          aria-label={`Buka pesanan ${p.kode_pesanan}, ${nama}`}
          className="font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {nama}
        </Link>
        {p.pelanggan?.alamat && (
          <span className="block text-caption text-muted-foreground">{p.pelanggan.alamat}</span>
        )}
      </TableCell>
      <TableCell label="Tgl. Pesanan" className="text-muted-foreground">
        {shortDate(p.created_at)}
      </TableCell>
      {isOwner && (
        <DeliveryDateCell
          pesananId={p.id}
          kode={p.kode_pesanan}
          value={p.tanggal_pengiriman}
          editable={p.status === 'diproses'}
        />
      )}
      {isOwner ? (
        <>
          <TableCell label="Total" align="end" className="font-mono">
            {formatRupiah(totalPesanan)}
          </TableCell>
          <TableCell label="Sisa" align="end" className="font-mono">
            <TagihanText tagihan={tagihan} />
          </TableCell>
        </>
      ) : (
        <TableCell label="Diambil" align="end" className="text-muted-foreground">
          {diambilCount}/{totalItems}
        </TableCell>
      )}
      <TableCell label="Status">
        <StatusBadge status={p.status} />
      </TableCell>
      {isOwner && (
        <TableCell cell="action" align="end" className="w-field-narrow">
          <div className="inline-flex flex-col items-end">
            <div className="flex items-center gap-1">
              {tagihan.kind === 'sisa' && (
                <IconButton
                  type="button"
                  title="Lunasi via transfer"
                  aria-label={`Lunasi pesanan ${p.kode_pesanan} via transfer`}
                  aria-busy={paying}
                  disabled={paying}
                  onClick={payBalance}
                >
                  <span aria-hidden="true" className="text-sm font-semibold text-success">L</span>
                </IconButton>
              )}
              <DeletePesananButton pesananId={p.id} kode={p.kode_pesanan} onDeleted={onDeleted} />
            </div>
            {tagihan.kind === 'sisa' && paymentError && (
              <span role="alert" className="max-w-field-narrow whitespace-normal wrap-break-word text-xs text-danger">
                {paymentError}
              </span>
            )}
          </div>
        </TableCell>
      )}
    </TableRow>
  )
}

/** Memoised: filter keystrokes re-render the list, not every unchanged row. */
export const OrderTableRow = memo(OrderTableRowImpl)
