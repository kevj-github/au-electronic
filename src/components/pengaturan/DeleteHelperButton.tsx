'use client'

import { deleteHelper } from '@/app/(app)/pengaturan/actions'
import { ConfirmDeleteButton } from '@/components/ConfirmDeleteButton'
import { Button } from '@/components/ui/button'

interface DeleteHelperButtonProps {
  userId: string
}

export function DeleteHelperButton({ userId }: DeleteHelperButtonProps) {
  return (
    <ConfirmDeleteButton
      renderTrigger={
        <Button type="button" variant="ghost" size="sm" className="text-danger hover:bg-danger-subtle hover:text-danger" />
      }
      triggerLabel="Hapus"
      title="Hapus akun helper ini?"
      description="Tindakan ini tidak dapat dibatalkan."
      action={() => deleteHelper(userId)}
    />
  )
}
