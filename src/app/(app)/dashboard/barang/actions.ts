'use server'

import { revalidatePath } from 'next/cache'
import { requireOwner } from '@/lib/supabase/require-owner'
import { createClient } from '@/lib/supabase/server'

export async function ubahNamaBarang(barangId: string, nama: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const denied = await requireOwner(supabase)
  if (denied) return denied

  const { error } = await supabase.rpc('ubah_nama_barang', { p_barang_id: barangId, p_nama: nama })
  if (error) return { error: error.message }

  revalidatePath('/dashboard/barang')
  revalidatePath('/dashboard/barang/detail')
  return {}
}

export async function keluarkanEjaan(kunci: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const denied = await requireOwner(supabase)
  if (denied) return denied

  const { error } = await supabase.rpc('keluarkan_ejaan', { p_kunci: kunci })
  if (error) return { error: error.message }

  revalidatePath('/dashboard/barang')
  return {}
}
