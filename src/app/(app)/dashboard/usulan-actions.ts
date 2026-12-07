'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/supabase/require-owner'

export async function jawabUsulan(
  id: string,
  jawaban: 'ya' | 'tidak',
): Promise<{ error?: string }> {
  if (jawaban !== 'ya' && jawaban !== 'tidak') return { error: 'Jawaban tidak valid.' }

  const supabase = await createClient()
  const denied = await requireOwner(supabase)
  if (denied) return denied

  const { error } = await supabase.rpc('jawab_usulan', { p_id: id, p_jawaban: jawaban })
  if (error) return { error: error.message }

  revalidatePath('/dashboard')
  return {}
}
