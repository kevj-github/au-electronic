const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** A real calendar date in YYYY-MM-DD form, else null (empty, garbage, 2026-02-31). */
export function parseDateParam(value: string | undefined): string | null {
  if (!value || !ISO_DATE.test(value)) return null
  const d = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return null
  return value
}

/** Resolve from/to against the defaults; swap when from > to (ISO strings sort). */
export function resolvePeriod(
  from: string | undefined,
  to: string | undefined,
  defaultFrom: string,
  defaultTo: string,
): { from: string; to: string } {
  const f = parseDateParam(from) ?? defaultFrom
  const t = parseDateParam(to) ?? defaultTo
  return f > t ? { from: t, to: f } : { from: f, to: t }
}

export const MAX_PAGE = 1_000_000

/** Positive integer page, clamped so p_offset cannot overflow int4. */
export function parsePage(value: string | undefined): number {
  const n = Math.floor(Number(value))
  if (!Number.isFinite(n) || n < 1) return 1
  return Math.min(n, MAX_PAGE)
}
