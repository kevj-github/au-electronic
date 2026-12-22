'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { registerOwner } from './actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function RegisterPage() {
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const result = await registerOwner(new FormData(e.currentTarget))
    if (result.error) {
      setError(result.error)
      setLoading(false)
      return
    }

    router.push('/pesanan')
    router.refresh()
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-surface-subtle p-4">
      <Card className="w-full max-w-sm shadow-floating">
        <CardHeader>
          <CardTitle className="text-center text-heading-page font-bold tracking-tight">AU Electronic</CardTitle>
          <p className="text-center text-muted-foreground">
            Daftar sebagai pemilik (hanya untuk pengaturan awal)
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="nama">Nama</Label>
              <Input id="nama" name="nama" required autoComplete="name" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" required autoComplete="email" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                placeholder="Minimal 6 karakter"
                required
                autoComplete="new-password"
              />
            </div>
            {error && <p role="alert" className="text-danger">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Mendaftar...' : 'Daftar'}
            </Button>
          </form>
          <p className="mt-4 text-center text-muted-foreground">
            Sudah punya akun?{' '}
            <Link href="/login" className="text-link underline-offset-4 hover:underline">
              Masuk
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
