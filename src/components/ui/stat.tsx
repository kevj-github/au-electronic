import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * A summary figure tile: muted caption over a large value. `tone` colours the
 * value from the semantic tokens, never a raw palette class.
 *
 * The value is `--font-size-stat`, shrunk in narrow tiles (`cqi` is 1% of the
 * tile's content width) so a rupiah figure in the billions stays on one line.
 * Equal-width tiles therefore always share one size.
 */
function Stat({
  label,
  value,
  tone = "default",
  className,
}: {
  label: React.ReactNode
  value: React.ReactNode
  tone?: "default" | "link" | "danger" | "success"
  className?: string
}) {
  return (
    <div
      data-slot="stat"
      className={cn("@container flex min-w-0 flex-col gap-1 rounded-card border border-border bg-card p-5", className)}
    >
      <p className="text-muted-foreground">{label}</p>
      <p
        className={cn(
          "font-mono text-[length:min(var(--font-size-stat),9.5cqi)] leading-[1.2] font-semibold tracking-tight wrap-anywhere",
          tone === "link" && "text-link",
          tone === "danger" && "text-danger",
          tone === "success" && "text-success"
        )}
      >
        {value}
      </p>
    </div>
  )
}

export { Stat }
