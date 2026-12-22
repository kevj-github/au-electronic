import { Badge } from '@/components/ui/badge'
import type { StatusPesanan } from '@/lib/types'

const labelMap: Record<StatusPesanan, string> = {
  diproses: 'Diproses',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan',
}

const variantMap: Record<StatusPesanan, 'default' | 'success' | 'destructive'> = {
  diproses: 'default',
  selesai: 'success',
  dibatalkan: 'destructive',
}

export function StatusBadge({ status }: { status: StatusPesanan }) {
  return (
    <Badge variant={variantMap[status]}>
      {labelMap[status]}
    </Badge>
  )
}
