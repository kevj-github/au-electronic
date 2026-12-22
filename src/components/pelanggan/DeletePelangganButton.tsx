'use client'

import { useRouter } from 'next/navigation'
import { Trash2 } from 'lucide-react'
import { deletePelanggan } from '@/app/(app)/pelanggan/actions'
import { IconButton } from '@/components/ui/button'
import { ConfirmDeleteButton } from '@/components/ConfirmDeleteButton'

interface DeletePelangganButtonProps {
  pelangganId: string
}

export function DeletePelangganButton({ pelangganId }: DeletePelangganButtonProps) {
  const router = useRouter()

  return (
    <ConfirmDeleteButton
      renderTrigger={
        <IconButton tone="danger" aria-label="Hapus pelanggan" />
      }
      triggerLabel={<Trash2 />}
      title="Hapus pelanggan?"
      description="Data pelanggan akan dihapus. Pesanan yang terkait akan tetap ada dengan nama pelanggan tersimpan."
      action={() => deletePelanggan(pelangganId)}
      onSuccess={() => router.refresh()}
    />
  )
}
