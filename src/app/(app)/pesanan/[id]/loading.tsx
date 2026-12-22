import { Skeleton } from '@/components/ui/skeleton'

export default function PesananDetailLoading() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-5 w-16 rounded-pill" />
          </div>
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="flex gap-2 flex-wrap">
          <Skeleton className="h-control w-24" />
          <Skeleton className="h-control w-24" />
        </div>
      </div>

      {/* Pelanggan */}
      <div className="rounded-card border border-border bg-card p-5 space-y-2">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-5 w-40" />
      </div>

      {/* Items */}
      <div className="rounded-card border border-border bg-card p-5 space-y-3">
        <Skeleton className="h-5 w-24" />
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3 py-2">
              <Skeleton className="h-5 w-5 rounded-sm shrink-0" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-10" />
            </div>
          ))}
        </div>
      </div>

      {/* Pembayaran */}
      <div className="rounded-card border border-border bg-card p-5 space-y-3">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  )
}
