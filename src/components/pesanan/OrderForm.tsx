'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { createPesanan } from '@/app/(app)/pesanan/actions'
import { OrderLineItem, type LineItem } from './OrderLineItem'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { EmptyState } from '@/components/ui/empty-state'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { formatRupiah, parseIntOrZero } from '@/lib/utils'
import type { Pelanggan } from '@/lib/types'
import { NativeSelect } from '@/components/ui/native-select'
import { Panel, PanelLabel } from '@/components/ui/panel'
import { SectionTitle } from '@/components/ui/page-header'
import { Table, TableBody, TableCard, TableHead, TableHeader } from '@/components/ui/table'

interface OrderFormProps {
  pelangganList: Pelanggan[]
  isOwner: boolean
}

export function OrderForm({ pelangganList, isOwner }: OrderFormProps) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const [pelangganId, setPelangganId] = useState<string>('')
  const [namaPelanggan, setNamaPelanggan] = useState('')
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [catatan, setCatatan] = useState('')
  const [tanggalPengiriman, setTanggalPengiriman] = useState('')
  const [items, setItems] = useState<LineItem[]>([])
  const [lastAddedId, setLastAddedId] = useState<string | null>(null)
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false)

  const isDirty =
    items.length > 0 ||
    namaPelanggan.trim() !== '' ||
    pelangganId !== '' ||
    catatan.trim() !== '' ||
    tanggalPengiriman !== ''

  // Warns on tab close / refresh / typed-URL navigation. Client-side
  // navigations (router.push/back, clicking a Link) don't fire `beforeunload`
  // at all — those are handled separately by the Batal confirmation below.
  useEffect(() => {
    if (!isDirty) return
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty])

  function handleBatal() {
    if (isDirty) {
      setShowLeaveConfirm(true)
      return
    }
    router.back()
  }

  function addItem() {
    const newId = crypto.randomUUID()
    setItems((prev) => [
      ...prev,
      {
        id: newId,
        nama_barang: '',
        qty: '',
        harga_satuan: '',
      },
    ])
    setLastAddedId(newId)
  }

  const updateItem = useCallback((id: string, changes: Partial<LineItem>) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...changes } : i)))
  }, [])

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id))
  }, [])

  const grandTotal = items.reduce(
    (sum, i) => sum + parseIntOrZero(i.qty) * parseIntOrZero(i.harga_satuan),
    0
  )

  /**
   * Every line must have a name and a usable qty. qty is checked here as well
   * as in `createPesanan` because `item_pesanan` carries `check (qty > 0)` and
   * a newly added line starts at qty 0 — so the obvious "add a row, type a
   * name, hit Simpan" path used to fail at the database. The action is the real
   * guard; this only stops the button offering an outcome that cannot succeed.
   */
  const hasEmptyName = items.some((i) => i.nama_barang.trim() === '')
  const hasInvalidQty = items.some((i) => parseIntOrZero(i.qty) < 1)
  const canSubmit = items.length > 0 && !hasEmptyName && !hasInvalidQty

  // Surfaced next to the Simpan button so a disabled state isn't a dead end —
  // see canSubmit's rationale above for why qty is checked client-side too.
  const disabledReason =
    items.length === 0
      ? 'Tambahkan minimal satu barang sebelum menyimpan.'
      : hasEmptyName && hasInvalidQty
        ? 'Isi nama dan jumlah (qty) untuk setiap barang.'
        : hasEmptyName
          ? 'Isi nama barang untuk setiap baris.'
          : hasInvalidQty
            ? 'Isi jumlah (qty) minimal 1 untuk setiap baris.'
            : null
  const pelangganSuggestions = useMemo(() => {
    const q = namaPelanggan.trim().toLowerCase()
    if (!q || pelangganId) return []

    return pelangganList
      .filter((p) => p.nama.toLowerCase().includes(q))
      .sort((a, b) => {
        const aStarts = a.nama.toLowerCase().startsWith(q) ? 0 : 1
        const bStarts = b.nama.toLowerCase().startsWith(q) ? 0 : 1
        return aStarts - bStarts || a.nama.localeCompare(b.nama)
      })
      .slice(0, 8)
  }, [namaPelanggan, pelangganId, pelangganList])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const namaInput = namaPelanggan.trim()
    const matchedPelanggan = !pelangganId
      ? pelangganList.find(
          (p) => p.nama.trim().toLowerCase() === namaInput.toLowerCase()
        )
      : null
    const resolvedPelangganId = pelangganId || matchedPelanggan?.id || null

    const result = await createPesanan({
      pelanggan_id: resolvedPelangganId,
      nama_pelanggan: resolvedPelangganId ? null : namaInput || null,
      catatan: catatan || null,
      tanggal_pengiriman: isOwner ? tanggalPengiriman || null : null,
      items: items.map((i) => ({
        nama_barang: i.nama_barang,
        qty: parseIntOrZero(i.qty),
        harga_satuan: i.harga_satuan === '' ? null : parseIntOrZero(i.harga_satuan),
      })),
    })

    if (result.error) {
      setError(result.error)
      setLoading(false)
      return
    }

    router.push(`/pesanan/${result.pesananId}`)
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="max-w-4xl space-y-6">
        {/* Pelanggan */}
        <Panel>
          <PanelLabel>Pelanggan</PanelLabel>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Pilih dari daftar</Label>
              <NativeSelect
                value={pelangganId}
                onChange={(e) => {
                  setPelangganId(e.target.value)
                  if (e.target.value) setNamaPelanggan('')
                }}
              >
                <option value="">— Pilih pelanggan —</option>
                {pelangganList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nama}
                    {p.alamat ? ` — ${p.alamat}` : ''} (
                    {p.tipe === 'grosir' ? 'Grosir' : 'Retail'})
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-2">
              <Label>Atau ketik nama langsung</Label>
              <div className="relative">
                <Input
                  value={namaPelanggan}
                  onChange={(e) => {
                    setNamaPelanggan(e.target.value)
                    if (e.target.value) {
                      setPelangganId('')
                      setShowSuggestions(true)
                    } else {
                      setShowSuggestions(false)
                    }
                  }}
                  onFocus={() => {
                    if (namaPelanggan.trim()) setShowSuggestions(true)
                  }}
                  onBlur={() => setShowSuggestions(false)}
                  placeholder="Nama pelanggan baru..."
                  disabled={!!pelangganId}
                  autoComplete="off"
                />

                {showSuggestions && pelangganSuggestions.length > 0 && (
                  <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-control border border-border bg-popover shadow-floating">
                    <ul className="max-h-56 overflow-auto py-1">
                      {pelangganSuggestions.map((p) => (
                        <li key={p.id}>
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault()
                              setPelangganId(p.id)
                              setNamaPelanggan('')
                              setShowSuggestions(false)
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-surface-subtle focus-visible:bg-surface-subtle"
                          >
                            <span className="block">{p.nama}</span>
                            {p.alamat && (
                              <span className="block text-caption text-muted-foreground">
                                {p.alamat}
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        </Panel>

        {/* Line items */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SectionTitle>Barang</SectionTitle>
            <Button type="button" variant="outline" onClick={addItem}>
              <Plus className="size-4" />
              Tambah Barang
            </Button>
          </div>

          {items.length > 0 && (
            <TableCard>
              <Table head="caps">
                <TableHeader>
                  <tr>
                    <TableHead className="w-input-qty">Qty</TableHead>
                    <TableHead>Nama Barang</TableHead>
                    <TableHead align="end">Harga Satuan</TableHead>
                    <TableHead align="end">Subtotal</TableHead>
                    <TableHead align="end"><span className="sr-only">Aksi</span></TableHead>
                  </tr>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <OrderLineItem
                      key={item.id}
                      item={item}
                      isOwner={isOwner}
                      onChange={updateItem}
                      onRemove={removeItem}
                      autoFocus={item.id === lastAddedId}
                    />
                  ))}
                </TableBody>
              </Table>
              <div className="flex items-baseline justify-between gap-3 border-t border-border bg-surface-subtle p-4">
                <span className="font-medium">Total</span>
                <span className="font-mono font-semibold">{formatRupiah(grandTotal)}</span>
              </div>
            </TableCard>
          )}

          {items.length === 0 && (
            <EmptyState message='Belum ada barang. Klik "Tambah Barang" untuk menambahkan.' />
          )}
        </section>

        <Panel>
          <PanelLabel>Detail</PanelLabel>
        {/* Catatan */}
        <div className="space-y-2">
          <Label htmlFor="catatan">Catatan (opsional)</Label>
          <Input
            id="catatan"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Catatan tambahan..."
          />
        </div>

        {/* Tanggal Pengiriman — owner only */}
        {isOwner && (
          <div className="space-y-2">
            <Label htmlFor="tanggal-pengiriman">Tanggal Pengiriman (opsional)</Label>
            <Input
              id="tanggal-pengiriman"
              type="date"
              value={tanggalPengiriman}
              onChange={(e) => setTanggalPengiriman(e.target.value)}
              className="sm:w-auto"
            />
          </div>
        )}
        </Panel>

        {error && <p role="alert" className="text-danger">{error}</p>}

        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-2 [&>*]:max-sm:flex-1">
            <Button
              type="submit"
              disabled={loading || !canSubmit}
            >
              {loading ? 'Menyimpan...' : 'Simpan Pesanan'}
            </Button>
            <Button type="button" variant="outline" onClick={handleBatal}>
              Batal
            </Button>
          </div>
          {!loading && isDirty && disabledReason && (
            <p className="text-muted-foreground">{disabledReason}</p>
          )}
        </div>
      </form>

      <AlertDialog open={showLeaveConfirm} onOpenChange={setShowLeaveConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Batalkan pesanan ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Data yang sudah diisi akan hilang dan tidak dapat dipulihkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Tetap di Sini</AlertDialogCancel>
            <Button type="button" variant="destructive" onClick={() => router.back()}>
              Ya, Batalkan
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
