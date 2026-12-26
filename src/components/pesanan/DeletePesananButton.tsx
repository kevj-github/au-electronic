'use client'

import { useRouter } from 'next/navigation'
import { Trash2 } from 'lucide-react'
import { deletePesanan } from '@/app/(app)/pesanan/actions'
import { IconButton } from '@/components/ui/button'
import { ConfirmDeleteButton } from '@/components/ConfirmDeleteButton'

interface DeletePesananButtonProps {
  pesananId: string
  /** Order code, so the icon button's accessible name says which order. */
  kode?: string
  /** Called after a successful delete, before the refresh. */
  onDeleted?: (id: string) => void
}

export function DeletePesananButton({ pesananId, kode, onDeleted }: DeletePesananButtonProps) {
  const router = useRouter()

  return (
    <ConfirmDeleteButton
      renderTrigger={
        <IconButton tone="danger" aria-label={kode ? `Hapus pesanan ${kode}` : 'Hapus pesanan'} />
      }
      triggerLabel={<Trash2 />}
      title="Hapus pesanan?"
      description="Semua barang dan pembayaran terkait akan ikut terhapus. Tindakan ini tidak dapat dibatalkan."
      action={() => deletePesanan(pesananId)}
      onSuccess={() => {
        onDeleted?.(pesananId)
        router.refresh()
      }}
    />
  )
}
