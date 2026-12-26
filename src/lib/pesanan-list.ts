/**
 * Most orders loaded per list. PostgREST silently caps a result set at 1000
 * rows, so stay well under it and say so when a list is cut off.
 */
export const PESANAN_LIST_LIMIT = 500
