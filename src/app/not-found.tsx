import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { MessageScreen } from '@/components/ui/message-screen'

export default function NotFound() {
  return (
    <MessageScreen
      fullscreen
      title="Halaman tidak ditemukan"
      description="Halaman yang Anda cari tidak ada atau sudah dipindahkan."
      actions={
        <Button nativeButton={false} render={<Link href="/pesanan" />}>
          Kembali ke Pesanan
        </Button>
      }
    />
  )
}
