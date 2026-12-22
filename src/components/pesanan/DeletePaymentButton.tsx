'use client'

import { deletePembayaran } from '@/app/(app)/pesanan/[id]/payment-actions'
import { ConfirmDeleteButton } from '@/components/ConfirmDeleteButton'
import { Button } from '@/components/ui/button'

interface DeletePaymentButtonProps {
  pembayaranId: string
}

export function DeletePaymentButton({ pembayaranId }: DeletePaymentButtonProps) {
  return (
    <ConfirmDeleteButton
      renderTrigger={
        <Button type="button" variant="ghost" size="sm" className="text-danger hover:bg-danger-subtle hover:text-danger" />
      }
      triggerLabel="Hapus"
      title="Hapus pembayaran ini?"
      description="Tindakan ini tidak dapat dibatalkan."
      action={() => deletePembayaran(pembayaranId)}
    />
  )
}
