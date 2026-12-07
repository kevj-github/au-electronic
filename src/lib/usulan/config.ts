export const DEFAULT_PAIRS_PER_RUN = 300

export function pairsPerRun(raw = process.env.USULAN_PAIRS_PER_RUN): number {
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_PAIRS_PER_RUN
}
