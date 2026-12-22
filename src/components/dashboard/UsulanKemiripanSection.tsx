'use client'

import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { SectionTitle } from '@/components/ui/page-header'
import { jawabUsulan } from '@/app/(app)/dashboard/usulan-actions'
import type { Database } from '@/lib/database.types'

export type UsulanRow = Database['public']['Functions']['daftar_usulan']['Returns'][number]

function Kandidat({ nama, ejaan, terjual }: { nama: string; ejaan: number; terjual: number }) {
  return (
    <div className="min-w-0">
      <p className="font-medium break-words">{nama}</p>
      <p className="text-sm text-muted-foreground">
        {ejaan} ejaan · {terjual}× terjual
      </p>
    </div>
  )
}

export function UsulanKemiripanSection({
  usulan,
  total,
  gagal = false,
}: {
  usulan: UsulanRow[]
  total: number
  /** The queue could not be read, which must not look like an empty queue. */
  gagal?: boolean
}) {
  // Rows leave the list the moment they are answered or skipped; a failed
  // answer puts its row back and shows the error inside that card.
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const inFlight = useRef<Set<string>>(new Set())

  if (gagal) {
    return (
      <section>
        <SectionTitle>Barang yang mungkin sama</SectionTitle>
        <p role="alert" className="text-sm text-danger">
          Gagal memuat pertanyaan. Muat ulang halaman.
        </p>
      </section>
    )
  }

  if (total === 0) return null

  const setRowHidden = (id: string, value: boolean) =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (value) next.add(id)
      else next.delete(id)
      return next
    })

  async function jawab(id: string, jawaban: 'ya' | 'tidak') {
    if (inFlight.current.has(id)) return
    inFlight.current.add(id)
    setErrors((prev) => ({ ...prev, [id]: '' }))
    setRowHidden(id, true)
    try {
      const result = await jawabUsulan(id, jawaban)
      if (result.error) {
        setRowHidden(id, false)
        setErrors((prev) => ({ ...prev, [id]: result.error! }))
      }
    } catch {
      setRowHidden(id, false)
      setErrors((prev) => ({ ...prev, [id]: 'Gagal menyimpan. Coba lagi.' }))
    } finally {
      inFlight.current.delete(id)
    }
  }

  const visible = usulan.filter((u) => !hidden.has(u.id))

  return (
    <section>
      <SectionTitle>Barang yang mungkin sama</SectionTitle>
      <p className="text-sm text-muted-foreground mb-3">{total} pertanyaan menunggu</p>
      <div className="space-y-3">
        {visible.map((u) => (
          <div key={u.id} className="space-y-3 rounded-card border border-border bg-card p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Kandidat nama={u.nama_a ?? u.kunci_a} ejaan={u.ejaan_a} terjual={u.terjual_a} />
              <Kandidat nama={u.nama_b ?? u.kunci_b} ejaan={u.ejaan_b} terjual={u.terjual_b} />
            </div>
            {errors[u.id] ? (
              <p role="alert" className="text-sm text-danger">
                {errors[u.id]}
              </p>
            ) : null}
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button className="w-full sm:w-auto" onClick={() => jawab(u.id, 'ya')}>
                Ya
              </Button>
              <Button
                variant="outline"
                className="w-full sm:w-auto"
                onClick={() => jawab(u.id, 'tidak')}
              >
                Tidak
              </Button>
              <Button
                variant="ghost"
                className="w-full sm:w-auto"
                onClick={() => setRowHidden(u.id, true)}
              >
                Lewati
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
