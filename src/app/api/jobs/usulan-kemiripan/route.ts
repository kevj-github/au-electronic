import { handleSchedule } from '@vercel/schedules'
import { runScheduledUsulanJob } from '@/lib/usulan/scheduled'

export const runtime = 'nodejs'
// Up to 6 Claude calls per run; the default function limit is too tight.
export const maxDuration = 300

// Private function target (vercel.json `schedules.usulan-kemiripan`): only Vercel's scheduler can invoke it.
export const POST = handleSchedule(runScheduledUsulanJob)
