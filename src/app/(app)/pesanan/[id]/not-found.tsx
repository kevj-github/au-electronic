import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { MessageScreen } from '@/components/ui/message-screen'

export default function PesananNotFound() {
  return (
    <MessageScreen
      title="Pesanan tidak ditemukan"
      description="Pesanan ini mungkin sudah dihapus atau tautannya salah."
      actions={
        <Button nativeButton={false} render={<Link href="/pesanan" />}>
          Kembali ke Pesanan
        </Button>
      }
    />
  )
}
